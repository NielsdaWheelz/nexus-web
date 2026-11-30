"""Paired turn order, bounded rich reads and terminal-pair deletion."""

import base64
import hashlib
import json
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from nexus.db.models import AgyChatTurn, ChatRun, Message
from nexus.db.retries import retry_serializable
from nexus.errors import ApiErrorCode, ConflictError, NotFoundError
from nexus.schemas.chat import ChatRunResponse, TimelineOut, TimelineTurnOut
from nexus.services.chat import agy, deletion, events, reads
from nexus.services.generation.ledger import lock_generation_owner
from nexus.services.media_read_map import READ_DOCUMENT_MAX_CHARS
from nexus.services.resource_graph import cleanup
from nexus.services.resource_graph.refs import ResourceRef
from nexus.services.search import projection
from nexus.services.suggestion_changes import record_input_change


def index(db: Session, *, viewer_id: UUID, around_message_id: UUID | None) -> TimelineOut:
    pairs = {
        user_id: (run_id, assistant_id)
        for run_id, user_id, assistant_id in db.execute(
            select(ChatRun.id, ChatRun.user_message_id, ChatRun.assistant_message_id).where(
                ChatRun.owner_user_id == viewer_id
            )
        ).tuples()
    }
    order = []
    for user_id, seq, created_at in db.execute(
        select(Message.id, Message.seq, Message.created_at)
        .where(Message.owner_user_id == viewer_id, Message.role == "user")
        .order_by(Message.seq)
    ).tuples():
        pair = pairs.get(user_id)
        if pair is not None:
            run_id, assistant_id = pair
            order.append(
                TimelineTurnOut(
                    run_id=run_id,
                    user_message_id=user_id,
                    assistant_message_id=assistant_id,
                    user_seq=str(seq),
                    created_at=created_at,
                )
            )
    last_start = max(0, len(order) - 25)
    start = last_start
    if around_message_id is not None:
        anchor = next(
            (
                rank
                for rank, turn in enumerate(order)
                if around_message_id in (turn.user_message_id, turn.assistant_message_id)
            ),
            None,
        )
        if anchor is None:
            raise NotFoundError(ApiErrorCode.E_MESSAGE_NOT_FOUND, "Message not found")
        start = max(0, min(last_start, anchor - 12))
    items = resolve(
        db, viewer_id=viewer_id, run_ids=[turn.run_id for turn in order[start : start + 25]]
    )
    return TimelineOut(order=order, items=items)


def resolve(db: Session, *, viewer_id: UUID, run_ids: list[UUID]) -> list[ChatRunResponse]:
    if not run_ids:
        return []
    runs = {
        run.id: run
        for run in db.scalars(
            select(ChatRun).where(ChatRun.owner_user_id == viewer_id, ChatRun.id.in_(run_ids))
        )
    }
    return reads.turns(db, viewer_id, [runs[run_id] for run_id in run_ids if run_id in runs])


def delete_turn(db: Session, *, viewer_id: UUID, run_id: UUID) -> None:
    """A terminal pair is one removal; later retries and completed effects survive."""

    def attempt() -> None:
        lock_generation_owner(db, kind="chat_run", id=run_id)
        run = events.lock_run(db, run_id)
        if run is None or run.owner_user_id != viewer_id:
            return
        if run.status not in events.TERMINAL:
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT,
                "Cancel this turn and wait for it to settle before deleting it",
            )
        attempt = db.get(AgyChatTurn, run.id)
        if attempt is not None and attempt.state == "unknown" and attempt.reconciled_at is None:
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT,
                "Reconcile the Antigravity turn before deleting it",
            )
        agy.retire(db, viewer_id)
        ids = [run.user_message_id, run.assistant_message_id]
        cleanup.delete_edges_for_deleted_resources(
            db, refs=[ResourceRef("message", identity) for identity in ids]
        )
        db.execute(
            text("UPDATE tool_calls SET assistant_message_id=NULL WHERE assistant_message_id=:id"),
            {"id": run.assistant_message_id},
        )
        db.execute(
            text("DELETE FROM message_retrievals WHERE assistant_message_id=:id"),
            {"id": run.assistant_message_id},
        )
        db.execute(text("DELETE FROM chat_run_events WHERE run_id=:id"), {"id": run.id})
        db.execute(
            text("DELETE FROM background_jobs WHERE kind='chat_run' AND dedupe_key=:key"),
            {"key": f"chat_run:{run.id}"},
        )
        db.execute(text("DELETE FROM chat_runs WHERE id=:id"), {"id": run.id})
        db.execute(text("DELETE FROM messages WHERE id=ANY(:ids)"), {"ids": ids})
        projection.refresh(db, "message", ids)
        record_input_change(db, owners=[f"message:{run.user_message_id}"])
        deletion.advance(db, viewer_id)

    retry_serializable(db, "delete_librarian_turn", attempt)


@dataclass(frozen=True, slots=True)
class MessageActionFacts:
    run_id: UUID
    can_retry: bool
    can_delete: bool


def message_action_facts(
    db: Session, *, viewer_id: UUID, message_ids: list[UUID]
) -> dict[UUID, MessageActionFacts]:
    runs = db.scalars(
        select(ChatRun).where(
            ChatRun.owner_user_id == viewer_id,
            (
                ChatRun.user_message_id.in_(message_ids)
                | ChatRun.assistant_message_id.in_(message_ids)
            ),
        )
    )
    result = {}
    for run in runs:
        for identity in (run.user_message_id, run.assistant_message_id):
            if identity in message_ids:
                result[identity] = MessageActionFacts(
                    run.id,
                    reads.can_retry(run) and not agy.unavailable_for_retry(db, run),
                    run.status in events.TERMINAL
                    and (
                        (attempt := db.get(AgyChatTurn, run.id)) is None
                        or attempt.state != "unknown"
                        or attempt.reconciled_at is not None
                    ),
                )
    return result


@dataclass(frozen=True, slots=True)
class MessageReadPage:
    body: str
    next_cursor: str | None


@dataclass(frozen=True, slots=True)
class MessageReadRefusal:
    code: Literal["missing", "invalid_cursor"]


def _cursor_payload(message: Message, offset: int) -> dict[str, object]:
    identity = {
        "after": [offset],
        "binding": {
            "list": "LibrarianMessage",
            "viewer": str(message.owner_user_id),
            "uri": f"message:{message.id}",
            "updated_at": message.updated_at.isoformat(),
        },
        "plan": [["offset", "asc", "int"]],
    }
    canonical = json.dumps(identity, sort_keys=True, separators=(",", ":")).encode()
    return {"after": [offset], "binding": hashlib.sha256(canonical).hexdigest()}


def _cursor_offset(message: Message, cursor: str) -> int | None:
    if len(cursor) > 16_384:
        return None
    padded = cursor + "=" * (-len(cursor) % 4)
    try:
        body = json.loads(base64.b64decode(padded, altchars=b"-_", validate=True))
    except (ValueError, RecursionError):
        return None
    match body:
        case {"after": [int() as offset]} if type(offset) is int and 0 <= offset < len(
            message.content
        ):
            if body == _cursor_payload(message, offset):
                return offset
    return None


def read_message_page(
    db: Session,
    *,
    viewer_id: UUID,
    ref: ResourceRef,
    cursor: str | None,
) -> MessageReadPage | MessageReadRefusal:
    """Read one owned settled message; foreground tools enforce their run horizon first."""
    message = db.scalar(
        select(Message).where(
            Message.id == ref.id, Message.owner_user_id == viewer_id, Message.status != "pending"
        )
    )
    if message is None or ref.scheme != "message":
        return MessageReadRefusal("missing")
    offset = 0 if cursor is None else _cursor_offset(message, cursor)
    if offset is None:
        return MessageReadRefusal("invalid_cursor")
    header = f"message:{message.id} role={message.role} status={message.status}\n"
    end = min(len(message.content), offset + READ_DOCUMENT_MAX_CHARS - len(header))
    continuation = None
    if end < len(message.content):
        raw = json.dumps(_cursor_payload(message, end), separators=(",", ":")).encode()
        continuation = base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")
    return MessageReadPage(header + message.content[offset:end], continuation)


def message_visible(db: Session, viewer_id: UUID, message_id: UUID, horizon_seq: int) -> bool:
    """Current question or an earlier terminal pair, never a later queued request."""
    return bool(
        db.scalar(
            text("""SELECT EXISTS (
        SELECT 1 FROM messages m JOIN chat_runs r ON m.id IN (r.user_message_id,r.assistant_message_id)
        WHERE m.id=:id AND m.owner_user_id=:viewer AND
            ((m.seq=:horizon AND m.role='user') OR (m.seq<:horizon AND r.status IN ('complete','error','cancelled'))))"""),
            {"id": message_id, "viewer": viewer_id, "horizon": horizon_seq},
        )
    )
