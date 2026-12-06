"""Lower an agent's question and answer to one authored command."""

from datetime import date
from uuid import UUID, uuid5

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiError, ApiErrorCode
from nexus.schemas.authored import PageCredit
from nexus.services import authored, note_bodies
from nexus.services.quote_capture import Citation


def create(
    db: Session,
    account: UUID,
    *,
    item: UUID,
    question: str,
    question_cite: Citation | None,
    answer_text: str | None,
    answer_cite: Citation | None,
    reverse: bool,
    page_uri: str | None,
    daily: date | None,
    citations: list[dict],
) -> tuple[str, str, str]:
    """Return card, answer and page references. The caller owns its receipt."""
    if (
        (not question.strip() and question_cite is None)
        or (answer_text is None) == (answer_cite is None)
        or (answer_text is not None and not answer_text.strip())
        or (reverse and answer_cite is not None)
        or "\x00" in question
        or "\x00" in (answer_text or "")
    ):
        raise ApiError(ApiErrorCode.E_INVALID_REQUEST, "invalid card question or answer")
    assert (page_uri is None) != (daily is None)
    authored.lock_account(db, account)
    page = authored.daily_page_ref(db, account, daily) if daily is not None else page_uri
    assert page is not None
    visible = db.scalar(
        text("SELECT visible FROM authored_resources WHERE account_id=:a AND ref=:r"),
        {"a": account, "r": page},
    )
    intents = list(citations)
    credit: PageCredit | None = None
    if daily is None:
        if not visible:
            raise ApiError(ApiErrorCode.E_NOT_FOUND, "page not found")
        credit = {
            "ref": page,
            "at_ms": db.scalar(text("SELECT floor(extract(epoch FROM now()) * 1000)::bigint")),
        }
    elif visible is None:
        intents.append({"kind": "create_page", "ref": page, "title": "", "local_date": str(daily)})
    elif not visible:
        intents.append({"kind": "restore_resource", "ref": page})

    answer_id = None if answer_cite is not None else uuid5(item, "card-answer")
    if db.scalar(
        text("SELECT EXISTS(SELECT 1 FROM note_blocks WHERE id=ANY(:ids))"),
        {"ids": [item] if answer_id is None else [item, answer_id]},
    ):
        raise ApiError(ApiErrorCode.E_RESOURCE_CONFLICT, "work identity unavailable")
    card = f"note_block:{item}"
    question_body = note_bodies.markdown_body(
        question,
        quote_ref=question_cite.ref if question_cite else None,
        quote=question_cite.exact if question_cite else "",
    )
    intents.append({"kind": "create_note", "ref": card, "body_pm_json": question_body})
    if answer_cite:
        answer = answer_cite.ref
    else:
        assert answer_text is not None and answer_id is not None
        answer = f"note_block:{answer_id}"
        intents.append(
            {
                "kind": "create_note",
                "ref": answer,
                "body_pm_json": note_bodies.markdown_body(answer_text),
            }
        )
    intents.extend(
        [
            authored.append_link(page, card),
            authored.append_link(card, answer),
            {
                "kind": "set_work_designation",
                "ref": card,
                "answer": answer,
                "designation": {"kind": "card", "enabled": True},
            },
        ]
    )
    if reverse:
        intents.append(
            {
                "kind": "set_work_designation",
                "ref": answer,
                "answer": card,
                "designation": {"kind": "card", "enabled": True},
            }
        )
    authored.server_command(
        db,
        account,
        command={"kind": "batch", "intents": intents},
        resource_refs=[],
        link_ids=[],
        page_credit=credit,
    )
    return card, answer, page
