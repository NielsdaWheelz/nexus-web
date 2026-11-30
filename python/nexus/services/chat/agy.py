"""The librarian's durable Antigravity turn state and owner commands."""

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select, text, update
from sqlalchemy.orm import Session

from nexus.config import get_settings
from nexus.db.models import AgyChatTurn, AgySessionBinding, ChatRun
from nexus.db.retries import retry_serializable
from nexus.db.session import get_control_session_factory
from nexus.errors import ApiErrorCode, ConflictError, NotFoundError
from nexus.schemas.chat import ChatPermission, ReconcileChatTurn
from nexus.schemas.llm import AntigravityPersonalSelection
from nexus.services.chat import events

# The normal SSE stream reads at least every 15 seconds. One missed refresh
# does not cancel any issued turn and leaves a short dispatch window.
_FOREGROUND_SECONDS = 33


def attached(turn: AgyChatTurn) -> bool:
    return turn.attached_until is not None and turn.attached_until > datetime.now(UTC)


def blocked(db: Session, owner_id: UUID) -> bool:
    return bool(
        db.scalar(
            select(AgyChatTurn.run_id)
            .join(ChatRun, ChatRun.id == AgyChatTurn.run_id)
            .where(
                ChatRun.owner_user_id == owner_id,
                AgyChatTurn.state == "unknown",
                AgyChatTurn.reconciled_at.is_(None),
            )
            .limit(1)
        )
    )


def attach(run_id: UUID, owner_id: UUID, stream_id: UUID) -> None:
    """A currently attached chat stream can wake an already accepted input."""
    with get_control_session_factory()() as db:

        def attempt() -> None:
            turn = db.get(AgyChatTurn, run_id)
            if turn is None or turn.state != "prepared":
                return
            run = events.lock_run(db, run_id)
            if run is None or run.owner_user_id != owner_id or run.status in events.TERMINAL:
                return
            db.refresh(turn)
            if turn.state != "prepared":
                return
            if get_settings().antigravity_chat_owner != owner_id:
                if run.status == "queued":
                    events.finalize(
                        db, run, status="error", content="", error_code="runtime_unavailable"
                    )
                return
            turn.attached_stream = stream_id
            turn.attached_until = datetime.now(UTC) + timedelta(seconds=_FOREGROUND_SECONDS)
            db.execute(
                text("""
                    UPDATE background_jobs SET available_at=clock_timestamp()
                    WHERE dedupe_key=:key AND status='pending' AND available_at > now() + interval '1 hour'
                """),
                {"key": f"chat_run:{run_id}"},
            )
            events.enqueue_head(db, owner_id)

        retry_serializable(db, "attach_agy_chat", attempt)


def detach(run_id: UUID, stream_id: UUID) -> None:
    with get_control_session_factory()() as db:
        db.execute(
            update(AgyChatTurn)
            .where(
                AgyChatTurn.run_id == run_id,
                AgyChatTurn.state == "prepared",
                AgyChatTurn.attached_stream == stream_id,
            )
            .values(attached_stream=None, attached_until=None)
        )
        db.commit()


def notify(db: Session, run_id: UUID) -> None:
    db.execute(
        text("SELECT pg_notify(:channel, :run)"), {"channel": events.CHANNEL, "run": str(run_id)}
    )


def pending_permission(turn: AgyChatTurn | None) -> ChatPermission | None:
    if turn is None or turn.state != "possibly_sent":
        return None
    return next(
        (
            ChatPermission.model_validate(row["offer"])
            for row in turn.permissions.values()
            if row["decision"] is None and not row["closed"]
        ),
        None,
    )


def choose(run_id: UUID, owner_id: UUID, permission_id: UUID, option_id: str) -> str:
    with get_control_session_factory()() as db:

        def attempt() -> str:
            run = events.lock_run(db, run_id)
            if run is None or run.owner_user_id != owner_id:
                raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Chat run not found")
            turn = db.get(AgyChatTurn, run_id)
            key = str(permission_id)
            record = turn.permissions.get(key) if turn is not None else None
            if record is not None and record["decision"] == option_id:
                return option_id
            if (
                turn is None
                or get_settings().antigravity_chat_owner != owner_id
                or turn.state != "possibly_sent"
                or run.cancel_requested_at is not None
                or record is None
                or record["closed"]
                or record["decision"] is not None
                or all(option["id"] != option_id for option in record["offer"]["options"])
            ):
                raise ConflictError(
                    ApiErrorCode.E_RESOURCE_CONFLICT, "Permission is stale or conflicting"
                )
            turn.permissions = {**turn.permissions, key: {**record, "decision": option_id}}
            notify(db, run_id)
            return option_id

        return retry_serializable(db, "choose_agy_permission", attempt)


def retire(db: Session, owner_id: UUID) -> None:
    db.execute(
        update(AgySessionBinding)
        .where(AgySessionBinding.owner_user_id == owner_id, AgySessionBinding.retired_at.is_(None))
        .values(retired_at=datetime.now(UTC))
    )


def reconcile(run_id: UUID, owner_id: UUID, request: ReconcileChatTurn) -> None:
    with get_control_session_factory()() as db:

        def attempt() -> None:
            run = events.lock_run(db, run_id)
            if run is None or run.owner_user_id != owner_id:
                raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Chat run not found")
            turn = db.get(AgyChatTurn, run_id)
            if turn is None or turn.state != "unknown" or turn.reconciled_at is not None:
                raise ConflictError(
                    ApiErrorCode.E_RESOURCE_CONFLICT, "No unresolved Antigravity turn"
                )
            if request.decision == "discard":
                pending = list(
                    db.scalars(
                        select(ChatRun)
                        .join(AgyChatTurn, AgyChatTurn.run_id == ChatRun.id)
                        .where(ChatRun.owner_user_id == owner_id, ChatRun.status == "queued")
                        .with_for_update(of=ChatRun)
                    )
                )
                for queued in pending:
                    events.finalize(db, queued, status="cancelled", content="")
            turn.reconciled_at = datetime.now(UTC)
            events.enqueue_head(db, owner_id)

        retry_serializable(db, "reconcile_agy_chat", attempt)


def selected(run: ChatRun) -> bool:
    from nexus.services.chat.reads import spec

    return isinstance(spec(run).selection, AntigravityPersonalSelection)


def unavailable_for_retry(db: Session, run: ChatRun) -> bool:
    if not selected(run):
        return False
    turn = db.get(AgyChatTurn, run.id)
    return turn is not None and turn.state == "unknown"


def start_fresh(run_id: UUID, owner_id: UUID) -> None:
    if get_settings().antigravity_chat_owner != owner_id:
        raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Chat run not found")
    with get_control_session_factory()() as db:

        def attempt() -> None:
            run = events.lock_run(db, run_id)
            if run is None or run.owner_user_id != owner_id or db.get(AgyChatTurn, run_id) is None:
                raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Chat run not found")
            active = db.scalar(
                select(ChatRun.id)
                .join(AgyChatTurn, AgyChatTurn.run_id == ChatRun.id)
                .where(ChatRun.owner_user_id == owner_id, ChatRun.status == "running")
                .limit(1)
            )
            if run.status not in events.TERMINAL or active is not None or blocked(db, owner_id):
                raise ConflictError(
                    ApiErrorCode.E_RESOURCE_CONFLICT, "Settle the current Antigravity work first"
                )
            retire(db, owner_id)

        retry_serializable(db, "start_fresh_agy_chat", attempt)
