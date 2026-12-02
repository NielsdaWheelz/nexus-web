"""One account-head transaction encloses replay, authored publication and the receipt."""

import re
from datetime import date
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import Field, StrictBool, StrictInt, ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiError, ApiErrorCode, ConflictError
from nexus.schemas.authored import LocalDate, PageCredit, TodoLifecycle
from nexus.schemas.closed import Closed
from nexus.services import authored, integration_receipts
from nexus.services.work import content, reads


class Command(Closed):
    command_id: UUID
    operation: Literal["create", "edit_text", "set_todo", "set_check", "stop_tracking", "delete"]
    arguments: dict[str, Any]


class Address(Closed):
    id: UUID


class TodoFields(Closed):
    lifecycle: TodoLifecycle | None = None
    due_date: LocalDate | None = None


class SetTodo(Address, TodoFields):
    pass


class Check(Address):
    date: LocalDate
    checked: StrictBool


class Edit(Address):
    text_revision: Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]
    start: StrictInt
    end: StrictInt
    replacement: str


class Page(Closed):
    page_id: UUID


class Daily(Closed):
    daily: LocalDate


class Create(Closed):
    kind: Literal["todo", "habit"]
    title: str
    body: str = ""
    placement: Page | Daily | None = None
    initial_todo_fields: TodoFields | None = None


def _todo(ref: str, fields: TodoFields, today: str) -> dict:
    supplied = fields.model_fields_set - {"id"}
    if not supplied:
        raise HTTPException(422, "supply a lifecycle or deadline")
    if "lifecycle" in supplied:
        life = fields.lifecycle
        if life is None:
            raise HTTPException(422, "supply a lifecycle state")
        if life.completed_on is not None and life.completed_on > today:
            raise HTTPException(422, "completion date cannot be in the future")
    intent = {"kind": "set_todo", "ref": ref, "today": today, "lifecycle": None}
    return intent | fields.model_dump(mode="json", include=supplied)


def _create(db: Session, account: UUID, item: UUID, ref: str, args: Create, today: str):
    if (
        not args.title.strip()
        or len(args.title.encode()) > 240
        or re.search(r"[\r\n\v\f\x1c-\x1e\x85\u2028\u2029]", args.title)
    ):
        raise HTTPException(422, "supply a single-line title within 240 bytes")
    if args.initial_todo_fields is not None and args.kind != "todo":
        raise HTTPException(422, "only a todo has lifecycle and deadline fields")
    if db.scalar(text("SELECT 1 FROM note_blocks WHERE id=:id"), {"id": item}):
        raise HTTPException(409, "work identity unavailable")
    value = args.title + ("\n" + args.body if args.body else "")
    intents = [
        {
            "kind": "create_note",
            "ref": ref,
            "body_pm_json": {"type": "body", "content": content.lines(value)},
        },
        {
            "kind": "set_work_designation",
            "ref": ref,
            "designation": {"kind": args.kind, "enabled": True},
        },
    ]
    if args.initial_todo_fields is not None and args.initial_todo_fields.model_fields_set:
        intents.append(_todo(ref, args.initial_todo_fields, today))
    place = args.placement
    credit: PageCredit | None = None
    if place is not None:
        if isinstance(place, Daily):
            page = authored.daily_page_ref(db, account, date.fromisoformat(place.daily))
        else:
            page = f"page:{place.page_id}"
        visible = db.scalar(
            text("SELECT visible FROM authored_resources WHERE account_id=:a AND ref=:r"),
            {"a": account, "r": page},
        )
        if visible is False or (visible is None and isinstance(place, Page)):
            raise HTTPException(404, "page not found")
        if visible is None and isinstance(place, Daily):
            intents.insert(
                0, {"kind": "create_page", "ref": page, "title": "", "local_date": place.daily}
            )
        a, b = sorted((ref, page))
        intents.append(
            {
                "kind": "add_link",
                "endpoint_a": a,
                "endpoint_b": b,
                "link_id": None,
                "position_a": None,
                "position_b": None,
            }
        )
        if isinstance(place, Page):
            credit = {
                "ref": page,
                "at_ms": db.execute(
                    text("SELECT floor(extract(epoch FROM now())*1000)::bigint")
                ).scalar_one(),
            }
    return intents, credit


def _registers(row):
    if row is None:
        return {}
    return {
        "designation": row["selection"]["designation"],
        **(row["todo"] or {}),
        "checked": row["habit_check"]["checked"] if row["habit_check"] else None,
    }


def _apply(db, account, request, today):
    operation = request.operation
    model = {
        "create": Create,
        "edit_text": Edit,
        "set_todo": SetTodo,
        "set_check": Check,
        "delete": Address,
        "stop_tracking": Address,
    }[operation]
    try:
        args = model.model_validate(request.arguments)
    except ValidationError:
        raise HTTPException(422, "invalid work arguments") from None
    item = request.command_id if isinstance(args, Create) else args.id
    ref = f"note_block:{item}"
    day = args.date if isinstance(args, Check) else today
    before = None
    credit = None
    if isinstance(args, Create):
        intents, credit = _create(db, account, item, ref, args, today)
    else:
        before = reads.required(db, account, item, day)
        if isinstance(args, Edit):
            if args.text_revision != content.digest(before["body_pm_json"]):
                raise HTTPException(409, "text revision changed")
            intents = [
                {
                    "kind": "edit_work_text",
                    "ref": ref,
                    **content.replacement(
                        before["body_pm_json"], args.start, args.end, args.replacement
                    ),
                }
            ]
        elif isinstance(args, SetTodo):
            if before["kind"] != "todo":
                raise HTTPException(422, "work item is a habit")
            intents = [_todo(ref, args, today)]
        elif isinstance(args, Check):
            if before["kind"] != "habit" or day > today:
                raise HTTPException(422, "choose an enabled habit and a day through today")
            intents = [
                {
                    "kind": "set_habit_completion",
                    "ref": ref,
                    "today": today,
                    "local_date": day,
                    "completed": args.checked,
                }
            ]
        elif operation == "stop_tracking":
            intents = [
                {
                    "kind": "set_work_designation",
                    "ref": ref,
                    "designation": {"kind": before["kind"], "enabled": False},
                }
            ]
        else:
            intents = [{"kind": "delete_resource", "ref": ref, "observed_touch": before["touch"]}]
    authored.server_command(
        db,
        account,
        command={"kind": "batch", "intents": intents},
        resource_refs=[ref],
        link_ids=[],
        page_credit=credit,
    )
    # The scope gate intentionally closes for stop/delete. Read only their committed
    # causal facts; later calls must repeat authorization for the addressed item.
    vector = db.execute(
        text(
            """SELECT state->'wake_invalidation_vv' FROM authored_resources WHERE account_id=:a AND ref=:ref"""
        ),
        {"a": account, "ref": ref},
    ).scalar_one()
    prior = _registers(before)
    after = reads.lookup(db, account, item, day)
    current = _registers(after)
    if operation == "stop_tracking":
        current["designation"] = db.scalar(
            text("""SELECT state->'designation'
            FROM authored_work_selections WHERE account_id=:a AND ref=:ref"""),
            {"a": account, "ref": ref},
        )
    facts, stamps = {}, {}
    for field in ("designation", "lifecycle", "due_date", "checked"):
        register = current.get(field)
        old = prior.get(field)
        if not register or register == old:
            continue
        facts[field] = register["value"]
        stamps[field] = register["stamp"]
    if isinstance(args, Create):
        facts["kind"] = args.kind
        if args.kind == "todo":
            facts |= {"lifecycle": reads.lifecycle(after), "due_date": facts.get("due_date")}
    elif operation == "delete":
        facts["deleted"] = True
    if "checked" in facts:
        facts["date"] = day
    return {
        "command_id": str(request.command_id),
        "id": str(item),
        "operation": operation,
        "stamps": stamps,
        "wake_invalidation_vv": vector,
        "facts": facts,
    }


def execute(db: Session, account: UUID, command: Command, today: str) -> tuple[int, dict]:
    try:
        fingerprint = integration_receipts.request_digest(command.operation, command.arguments)
    except (UnicodeError, ValueError):
        raise HTTPException(400, "invalid JSON scalar") from None
    old = integration_receipts.find(db, account, "jarvis", command.command_id)
    if old is not None:
        if old.digest != fingerprint:
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT, "command id already binds a different request"
            )
        return old.status, old.outcome
    try:
        with db.begin_nested():
            outcome = _apply(db, account, command, today)
        status = 200
    except (HTTPException, ApiError) as exc:
        status = exc.status_code
        if status not in (400, 404, 409, 413, 422):
            raise
        status = 422 if status in (400, 413) else status
        message = exc.detail if isinstance(exc, HTTPException) else "authored change refused"
        outcome = {
            "error": {
                "code": {404: "E_NOT_FOUND", 409: "E_RESOURCE_CONFLICT", 422: "E_INVALID_CHANGE"}[
                    status
                ],
                "message": message,
            }
        }
    integration_receipts.save(
        db, account, "jarvis", command.command_id, fingerprint, status, outcome
    )
    db.commit()
    return status, outcome
