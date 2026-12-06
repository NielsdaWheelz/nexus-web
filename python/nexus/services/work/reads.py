"""Grant-scoped live work. All callers hold the account head through the read."""

import hmac
from collections import defaultdict
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.config import get_settings
from nexus.errors import ApiErrorCode, ConflictError
from nexus.services.notes import page_title_sql
from nexus.services.resource_graph.refs import ResourceRef, assert_resource_ref
from nexus.services.resource_items.items import visible_refs
from nexus.services.resource_items.routing import resource_activations_for_refs
from nexus.services.search.query import decode_cursor, encode_cursor
from nexus.services.work import content

STATES = ("backlog", "next_up", "doing_now", "blocked", "done", "cancelled")
BACKLOG = {"state": "backlog", "completed_on": None}

_SELECT = """
    SELECT n.id,n.body_pm_json,n.created_at,n.updated_at,s.kind,s.state AS selection,
        t.state AS todo,h.state AS habit_check,c.state #>> '{answer,value}' AS answer,r.state->'wake_invalidation_vv' AS vector,
        r.state->'touch_vv' AS touch
    FROM authored_work_selections s
    JOIN authored_resources r ON r.account_id=s.account_id AND r.ref=s.ref AND r.visible
    JOIN note_blocks n ON n.user_id=s.account_id AND n.id=cast(substr(s.ref,12) AS uuid)
        AND n.authored_visible
    LEFT JOIN authored_todos t ON t.account_id=s.account_id AND t.ref=s.ref
    LEFT JOIN authored_habit_checks h ON h.account_id=s.account_id AND h.ref=s.ref
        AND h.local_date=cast(:day AS date)
    LEFT JOIN authored_cards c ON c.account_id=s.account_id AND c.ref=s.ref
    WHERE s.account_id=:a AND s.enabled
"""


def clock(db: Session, account: UUID, head: int) -> dict:
    row = db.execute(
        text("""SELECT statement_timestamp() AS instant, calendar_time_zone AS zone,
        (statement_timestamp() AT TIME ZONE calendar_time_zone)::date AS day FROM users WHERE id=:a"""),
        {"a": account},
    ).one()
    return {
        "account_id": str(account),
        "account_revision": head,
        "as_of": row.instant.isoformat(),
        "account_day": str(row.day),
        "zone": row.zone,
    }


def lookup(db: Session, account: UUID, item: UUID, day: str):
    return (
        db.execute(
            text(_SELECT + " AND s.ref=:ref"),
            {"a": account, "ref": f"note_block:{item}", "day": day},
        )
        .mappings()
        .one_or_none()
    )


def required(db: Session, account: UUID, item: UUID, day: str):
    row = lookup(db, account, item, day)
    if row is None:
        raise HTTPException(404, "work item not found")
    return row


def lifecycle(row):
    register = (row["todo"] or {}).get("lifecycle")
    return register["value"] if register else BACKLOG


def checked(row):
    return row["habit_check"]["checked"]["value"] if row["habit_check"] else None


def _addresses(db: Session, account: UUID, refs: list[ResourceRef]):
    visible = visible_refs(db, viewer_id=account, refs=refs) if refs else set()
    return (
        resource_activations_for_refs(
            db, viewer_id=account, refs=[ref for ref in refs if ref.uri in visible]
        )
        if visible
        else {}
    )


def answer_address(db: Session, account: UUID, raw: str) -> dict:
    ref = assert_resource_ref(raw)
    activation = _addresses(db, account, [ref]).get(raw)
    return {"kind": ref.scheme, "href": activation.href if activation is not None else None}


def _graph_links(
    db: Session,
    account: UUID,
    ids: list[UUID],
    *,
    sources_only: bool,
    exclude: str | None = None,
) -> dict:
    if not ids:
        return {}
    extra = "AND scheme IN ('passage_anchor','highlight')" if sources_only else ""
    rows = db.execute(
        text(f"""
        SELECT owner,scheme,other,coalesce(nullif({page_title_sql("p")},''),
            stub.state #>> '{{capture,value,label}}') AS label FROM (
            SELECT source_id AS owner,target_scheme AS scheme,target_id AS other
            FROM resource_edges WHERE source_scheme='note_block' AND source_id=ANY(:ids)
                AND user_id=:a AND authored_visible AND origin='user'
            UNION ALL
            SELECT target_id,source_scheme,source_id FROM resource_edges
            WHERE target_scheme='note_block' AND target_id=ANY(:ids)
                AND user_id=:a AND authored_visible AND origin='user'
        ) edges
        LEFT JOIN authored_source_stubs stub ON stub.account_id=:a
            AND stub.source_ref=edges.scheme||':'||edges.other::text
        LEFT JOIN pages p ON edges.scheme='page' AND p.id=edges.other AND p.user_id=:a AND p.authored_visible
        WHERE (cast(:exclude AS text) IS NULL OR scheme||':'||other::text<>:exclude)
        {extra} ORDER BY owner,scheme,other
    """),
        {"ids": ids, "a": account, "exclude": exclude},
    ).all()
    refs = [ResourceRef(row.scheme, row.other) for row in rows]
    routes = _addresses(db, account, refs)
    result = defaultdict(list)
    for row, ref in zip(rows, refs, strict=True):
        route = routes.get(ref.uri)
        if route is None or route.href is None:
            continue
        exact = ref.scheme in ("passage_anchor", "highlight") and route.href.endswith(
            f"#{'highlight' if ref.scheme == 'highlight' else 'passage'}-{ref.id}"
        )
        if sources_only and not exact:
            continue
        result[row.owner].append(
            {
                "kind": "source" if exact else "link",
                "label": row.label or ref.scheme.replace("_", " "),
                "href": route.href,
            }
        )
    return result


def _summary(row, day, links):
    body = row["body_pm_json"]
    # Stop at the first line or first unrepresentable byte.
    label = bytearray()
    truncated = False
    for node in body.get("content", []):
        first, newline, _ = content.piece(node).partition("\n")
        value = first[:241].encode()
        remaining = 240 - len(label)
        label.extend(value[:remaining])
        if len(value) > remaining:
            truncated = True
            break
        if newline:
            break
    todo = row["kind"] == "todo"
    habit = row["kind"] == "habit"
    deadline = (row["todo"] or {}).get("due_date")
    return {
        "id": str(row["id"]),
        "kind": row["kind"],
        "label": label.decode(errors="ignore"),
        "label_truncated": truncated,
        "href": f"/notes/{row['id']}",
        "source_href": next((link["href"] for link in links if link["kind"] == "source"), None),
        "lifecycle": lifecycle(row) if todo else None,
        "due_date": deadline["value"] if todo and deadline else None,
        "date": day if habit else None,
        "checked": checked(row) if habit else None,
        "created_at": row["selection"]["imported_created_at"] or row["created_at"].isoformat(),
        "updated_at": row["selection"]["imported_updated_at"] or row["updated_at"].isoformat(),
    }


def position(cursor: str | None, bindings: dict, revisions: dict) -> tuple[str, int]:
    if cursor is None:
        return "", 0
    encoded, _, signature = cursor.partition(".")
    if (
        len(cursor) > 1024
        or not signature.isascii()
        or not hmac.compare_digest(_sign(encoded), signature)
    ):
        raise HTTPException(400, "invalid work cursor")
    decoded = decode_cursor(encoded)
    section, offset = decoded.get("section"), decoded.get("offset")
    if (
        not isinstance(section, str)
        or section not in revisions
        or type(offset) is not int
        or not 0 <= offset <= 2**31 - 2
        or decoded.get("scope") != content.digest(bindings)
    ):
        raise HTTPException(400, "cursor does not match this read")
    if decoded.get("revision") != revisions[section]:
        raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "revision changed, restart this read")
    return section, offset


def _sign(encoded: str) -> str:
    return hmac.digest(
        get_settings().handle_key, b"jarvis-work-cursor\0" + encoded.encode(), "sha256"
    ).hex()


def continuation(bindings, revisions, section, offset):
    encoded = encode_cursor(
        {
            "section": section,
            "scope": content.digest(bindings),
            "revision": revisions[section],
            "offset": offset,
        }
    )
    return f"{encoded}.{_sign(encoded)}"


def listing(
    db: Session,
    account: UUID,
    meta: dict,
    kind: str | None,
    state: str,
    date_query: str | None,
    limit: int,
    cursor: str | None,
):
    day = date_query or meta["account_day"]
    scope = {
        "account": str(account),
        "kind": kind,
        "state": state,
        "date": date_query,
        "limit": limit,
    }
    revisions = {"list": [meta["account_revision"], day, meta["zone"], meta["account_day"]]}
    _, offset = position(cursor, scope, revisions)
    conditions = ["s.kind IN ('todo','habit')"]
    if kind:
        conditions.append("s.kind=:kind")
    if state == "open":
        conditions.append(
            "(s.kind='habit' OR coalesce(t.lifecycle_state,'backlog') NOT IN ('done','cancelled'))"
        )
    elif state in STATES:
        conditions.append("s.kind='todo' AND coalesce(t.lifecycle_state,'backlog')=:state")
    elif state != "all":
        raise HTTPException(422, "unknown todo state")
    where = "".join(" AND " + condition for condition in conditions)
    rows = (
        db.execute(
            text(
                _SELECT
                + where
                + " ORDER BY s.captured_lamport,s.captured_replica_id,s.ref LIMIT :limit OFFSET :offset"
            ),
            {
                "a": account,
                "kind": kind,
                "state": state,
                "day": day,
                "limit": limit + 1,
                "offset": offset,
            },
        )
        .mappings()
        .all()
    )
    items = rows[:limit]
    links = _graph_links(db, account, [r["id"] for r in items], sources_only=True)
    return {
        **meta,
        "items": [_summary(r, day, links.get(r["id"], [])) for r in items],
        "next_cursor": continuation(scope, revisions, "list", offset + limit)
        if len(rows) > limit
        else None,
    }


def detail(
    db: Session, account: UUID, item: UUID, meta: dict, date_query: str | None, cursor: str | None
):
    day = date_query or meta["account_day"]
    row = required(db, account, item, day)
    body = row["body_pm_json"]
    revision = content.digest(body)
    scope = {"account": str(account), "item": str(item), "date": date_query}
    revisions = {
        "text": revision,
        "links": meta["account_revision"],
        "checks": meta["account_revision"],
    }
    section, offset = position(cursor, scope, revisions)
    value, atoms = content.project(body)
    part = content.chunk(value, offset if section == "text" else 0)
    part["atoms"] = [a for a in atoms if part["start"] <= a["offset"] < part["end"]]
    part["next_cursor"] = (
        continuation(scope, revisions, "text", part["end"]) if part["end"] < len(value) else None
    )
    answer_ref = row["answer"] if row["kind"] == "card" else None
    links = _graph_links(db, account, [item], sources_only=False, exclude=answer_ref).get(item, [])
    answer = {}
    if answer_ref is not None:
        address = answer_address(db, account, answer_ref)
        if not db.scalar(
            text("""SELECT EXISTS(SELECT 1 FROM resource_edges
            WHERE user_id=:a AND authored_visible AND origin='user' AND (
              (source_scheme='note_block' AND source_id=:item AND target_scheme||':'||target_id::text=:ref)
              OR (target_scheme='note_block' AND target_id=:item AND source_scheme||':'||source_id::text=:ref)
            ))"""),
            {"a": account, "item": item, "ref": answer_ref},
        ):
            address["href"] = None
        answer["answer"] = address
    summary = _summary(row, day, links)
    # Marks and embed labels belong to the designated writing itself.
    nodes = body.get("content", [])
    embedded = [
        assert_resource_ref(node["attrs"]["resource_ref"])
        for node in nodes
        if node["type"] == "resource_embed"
    ]
    addresses = _addresses(db, account, embedded)
    for node in nodes:
        if node["type"] == "resource_embed":
            attrs = node["attrs"]
            route = addresses.get(attrs["resource_ref"])
            if route is not None and route.href is not None:
                href = (
                    f"/highlights/{assert_resource_ref(attrs['resource_ref']).id}#annotation"
                    if attrs.get("field") == "annotation"
                    else route.href
                )
                links.append(
                    {
                        "kind": "link",
                        "label": attrs.get("label") or attrs["resource_ref"],
                        "href": href,
                    }
                )
        for mark in node.get("marks", []):
            if mark["type"] == "link":
                links.append(
                    {
                        "kind": "link",
                        "label": node.get("text") or mark["attrs"]["href"],
                        "href": mark["attrs"]["href"],
                    }
                )
    start = offset if section == "links" else 0
    link_page = {
        "items": links[start : start + 100],
        "next_cursor": continuation(scope, revisions, "links", start + 100)
        if len(links) > start + 100
        else None,
    }
    start = offset if section == "checks" else 0
    checks = (
        db.execute(
            text("""SELECT local_date, checked FROM authored_habit_checks
        WHERE account_id=:a AND ref=:ref ORDER BY local_date DESC LIMIT 101 OFFSET :start"""),
            {"a": account, "ref": f"note_block:{item}", "start": start},
        ).all()
        if row["kind"] == "habit"
        else []
    )
    check_page = {
        "items": [{"date": str(c.local_date), "checked": c.checked} for c in checks[:100]],
        "next_cursor": continuation(scope, revisions, "checks", start + 100)
        if len(checks) > 100
        else None,
    }
    return {
        **meta,
        "item": summary,
        **answer,
        "text_revision": revision,
        "title_end": len(value.partition("\n")[0]),
        "wake_invalidation_vv": row["vector"],
        "text": part,
        "links": link_page,
        "checks": check_page,
    }
