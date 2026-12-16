"""Frozen librarian exports: one local terminal commit, then acknowledged delivery."""

from __future__ import annotations

from collections.abc import Iterator, Mapping
from hashlib import sha256
from itertools import batched
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

import httpx2
from pydantic import Field, TypeAdapter
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from nexus.config import get_settings
from nexus.db.models import (
    ChatRun,
    LibrarianState,
    MemoryExport,
    Message,
    MessageRetrieval,
)
from nexus.db.retries import retry_read_committed
from nexus.db.session import get_session_factory
from nexus.jobs.queue import (
    JobExecutionContext,
    JobFailure,
    lock_running_job_claim,
    running_job_claim_is_current,
)
from nexus.schemas.live_reference import QuestionAttachment, SavedRetrievalTarget
from nexus.schemas.memory import Closed, SocketPath, canonical_json
from nexus.services.chat.deletion import lock_revision
from nexus.services.tools.memory import (
    HTTP_TIMEOUT,
    MemoryClientConfig,
    load_memory_client_config,
)

_EXPORTS_PER_RUN = 64
_PARK = {403: "forbidden", 409: "source_conflict", 413: "event_too_large", 422: "invalid_input"}
_SAVED_TARGET = TypeAdapter(SavedRetrievalTarget)


class MemoryCaptureConfig(Closed):
    owner_user_id: UUID
    capture: bool
    admit: bool
    unix_socket: SocketPath


def load_memory_capture_config(path: Path | None) -> MemoryCaptureConfig | None:
    if path is None:
        return None
    try:
        return TypeAdapter(MemoryCaptureConfig | None).validate_json(path.read_bytes(), strict=True)
    except (OSError, ValueError):
        raise RuntimeError("invalid private memory publisher configuration") from None


def append_turn(db: Session, run: ChatRun) -> None:
    """Freeze fresh canonical rows under the terminal writer's account/run locks."""
    capture_id = run.memory_capture_id
    if capture_id is None:
        return
    db.flush()
    terminal = db.execute(select(ChatRun.__table__).where(ChatRun.id == run.id)).mappings().one()
    messages = {
        row["id"]: row
        for row in db.execute(
            select(Message.__table__).where(
                Message.id.in_((run.user_message_id, run.assistant_message_id))
            )
        ).mappings()
    }
    question, answer = messages[run.user_message_id], messages[run.assistant_message_id]
    assert question["owner_user_id"] == answer["owner_user_id"] == run.owner_user_id
    assert question["role"] == "user" and answer["role"] == "assistant"
    sequence = db.execute(
        text(
            "UPDATE librarian_state SET memory_next_export_seq=memory_next_export_seq+1 "
            "WHERE user_id=:owner AND memory_capture_id=:capture "
            "RETURNING memory_next_export_seq-1"
        ),
        {"owner": run.owner_user_id, "capture": capture_id},
    ).scalar_one()
    payload = {
        "contract_revision": "nexus-turn-capture-v2",
        "capture_id": str(capture_id),
        "owner_user_id": str(run.owner_user_id),
        "run_id": str(run.id),
        "export_seq": str(sequence),
        "retry_of_run_id": str(run.retry_of_run_id) if run.retry_of_run_id is not None else None,
        "question": {
            "message_id": str(question["id"]),
            "message_seq": str(question["seq"]),
            "created_at": question["created_at"].isoformat(),
            "text": question["content"],
        },
        "answer": {
            "message_id": str(answer["id"]),
            "message_seq": str(answer["seq"]),
            "created_at": answer["created_at"].isoformat(),
            "text": answer["content"],
        },
        "settlement": {
            "status": terminal["status"],
            "completed_at": terminal["completed_at"].isoformat(),
            "error_code": terminal["error_code"],
            "publication_warning_code": terminal["publication_warning_code"],
        },
        "attachments": [
            {
                "ordinal": index + 1,
                "snapshot_json": canonical_json(
                    QuestionAttachment.model_validate(value).reference.model_dump(mode="json")
                ),
            }
            for index, value in enumerate(question["attachments"])
        ],
        "citations": [
            {
                "ordinal": row.citation_ordinal,
                "snapshot_json": canonical_json(
                    _SAVED_TARGET.validate_python(row.target).model_dump(mode="json")
                ),
            }
            for row in db.execute(
                select(MessageRetrieval.citation_ordinal, MessageRetrieval.target)
                .where(
                    MessageRetrieval.assistant_message_id == run.assistant_message_id,
                    MessageRetrieval.citation_ordinal.is_not(None),
                )
                .order_by(MessageRetrieval.citation_ordinal)
            )
        ],
    }
    db.add(
        MemoryExport(
            owner_user_id=run.owner_user_id,
            capture_id=capture_id,
            export_seq=sequence,
            run_id=run.id,
            payload=payload,
            payload_sha256=sha256(canonical_json(payload).encode()).hexdigest(),
            parked_code=None,
        )
    )
    db.flush()


def _events(row: MemoryExport) -> Iterator[dict[str, Any]]:
    """Expand both message sides in order, with one witness for the entire turn."""
    turn = row.payload
    settlement = turn["settlement"]
    count = 2 + len(turn["attachments"]) + len(turn["citations"])
    for role, name, kind, items, occurred_at in (
        ("owner", "question", "attachment", turn["attachments"], turn["question"]["created_at"]),
        ("assistant", "answer", "citation", turn["citations"], settlement["completed_at"]),
    ):
        message = turn[name]
        source = {
            "capture_id": turn["capture_id"],
            "export_seq": turn["export_seq"],
            "run_id": turn["run_id"],
            "retry_of_run_id": turn["retry_of_run_id"],
            "message_id": message["message_id"],
            "message_seq": message["message_seq"],
            "message_created_at": message["created_at"],
            "turn_status": settlement["status"],
            "completed_at": settlement["completed_at"],
            "error_code": settlement["error_code"],
            "publication_warning_code": settlement["publication_warning_code"],
            "envelope_sha256": row.payload_sha256,
            "event_count": count,
            "tool": None,
        }
        yield {
            "event_id": f"run:{row.run_id}:{name}",
            "role": role,
            "kind": "text",
            "occurred_at": occurred_at,
            "turn_id": str(row.run_id),
            "text": message["text"],
            "attributes": {"nexus": source},
        }
        for item in items:
            event_id = f"run:{row.run_id}:{kind}:{item['ordinal']}"
            yield {
                "event_id": event_id,
                "role": role,
                "kind": "attachment",
                "occurred_at": None,
                "turn_id": str(row.run_id),
                "text": item["snapshot_json"],
                "attributes": {
                    "reference": f"nexus:{row.owner_user_id}:{event_id}",
                    "media_type": "application/json",
                    "text_availability": "full",
                    "nexus": source,
                },
            }


class _EventReceipt(Closed):
    event_id: str
    parts: int = Field(ge=1)


class _Receipt(Closed):
    events: tuple[_EventReceipt, ...]


def _publish(http: httpx2.Client, row: MemoryExport) -> str | None:
    """Return a permanent rejection or None after all receipts. Retry from batch one."""
    owner = str(row.owner_user_id)
    for batch in batched(_events(row), 64):
        response = http.post(
            "/v1/ingest",
            json={
                "stream": f"nexus/{owner}",
                "conversation": {
                    "provider": "nexus",
                    "host": "nexus",
                    "profile": "nexus-owner",
                    "native_id": owner,
                },
                "events": batch,
            },
        )
        if response.status_code in _PARK:
            return _PARK[response.status_code]
        response.raise_for_status()
        if response.status_code != 200:
            raise ValueError("ingest requires a 200 receipt")
        receipt = _Receipt.model_validate_json(response.content)
        if len(receipt.events) != len(batch) or {e.event_id for e in receipt.events} != {
            e["event_id"] for e in batch
        }:
            raise ValueError("ingest receipt does not match batch")
    return None


def _current(db: Session, context: JobExecutionContext) -> None:
    if lock_running_job_claim(db, context=context) is None:
        raise JobFailure(
            "E_WORKER_INTERRUPTED", "The memory publisher lost its job claim.", "retry"
        )


def run_job(*, payload: Mapping[str, Any], context: JobExecutionContext) -> Mapping[str, Any]:
    del payload
    config = load_memory_capture_config(get_settings().memory_capture_config_path)
    if config is None or not config.capture or not config.admit:
        return {"status": "disabled"}

    sessions = get_session_factory()
    with sessions() as db:

        def activate() -> None:
            lock_revision(db, config.owner_user_id)
            _current(db, context)
            state = db.get_one(LibrarianState, config.owner_user_id)
            if state.memory_capture_id is None:
                state.memory_capture_id = uuid4()
                state.memory_capture_after_message_seq = state.next_seq

        retry_read_committed(db, "memory_capture_activation", activate)

    with httpx2.Client(
        base_url="http://memory.local",
        transport=httpx2.HTTPTransport(uds=str(config.unix_socket), trust_env=False),
        timeout=HTTP_TIMEOUT,
        follow_redirects=False,
        trust_env=False,
    ) as http:
        for _ in range(_EXPORTS_PER_RUN):
            with sessions() as db:
                if not running_job_claim_is_current(db, context=context):
                    return {"status": "superseded"}
                pending = db.scalar(
                    select(MemoryExport)
                    .where(MemoryExport.owner_user_id == config.owner_user_id)
                    .order_by(MemoryExport.export_seq)
                    .limit(1)
                )
                if pending is None:
                    return {"status": "caught_up"}
                if pending.parked_code is not None:
                    return {"status": "parked", "code": pending.parked_code}

            try:
                code = _publish(http, pending)
            except httpx2.HTTPError:
                return {"status": "unavailable"}
            except ValueError:
                return {"status": "invalid_response"}

            with sessions() as db:
                row = db.get(
                    MemoryExport,
                    (config.owner_user_id, pending.capture_id, pending.export_seq),
                    with_for_update=True,
                )
                _current(db, context)
                if row is not None:
                    if code is None:
                        db.delete(row)
                    else:
                        row.parked_code = code
                db.commit()
            if code is not None:
                return {"status": code}
    return {"status": "pending"}


def _operator_config() -> MemoryCaptureConfig | MemoryClientConfig | None:
    settings = get_settings()
    capture = load_memory_capture_config(settings.memory_capture_config_path)
    client = load_memory_client_config(settings.memory_client_config_path)
    if (
        capture is not None
        and client is not None
        and (capture.owner_user_id, capture.capture, capture.admit)
        != (client.owner_user_id, client.capture, client.admit)
    ):
        raise ValueError("memory client and publisher declarations disagree")
    return capture or client


def status() -> dict[str, Any]:
    config = _operator_config()
    if config is None:
        return {"configured": False}
    with get_session_factory()() as db:
        db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        state = db.get_one(LibrarianState, config.owner_user_id)
        count, oldest = db.execute(
            select(func.count(), func.min(MemoryExport.created_at)).where(
                MemoryExport.owner_user_id == config.owner_user_id
            )
        ).one()
        parked = db.scalar(
            select(MemoryExport.parked_code)
            .where(MemoryExport.owner_user_id == config.owner_user_id)
            .order_by(MemoryExport.export_seq)
            .limit(1)
        )
        return {
            "configured": True,
            "capture": config.capture,
            "admit": config.admit,
            "capture_id": str(state.memory_capture_id) if state.memory_capture_id else None,
            "capture_after_message_seq": str(state.memory_capture_after_message_seq)
            if state.memory_capture_after_message_seq is not None
            else None,
            "pending_count": count,
            "oldest_pending_at": oldest.isoformat() if oldest else None,
            "parked_code": parked,
        }


def retry(capture_id: UUID, export_seq: int) -> None:
    config = _operator_config()
    if config is None:
        raise ValueError("memory capture is not configured")
    with get_session_factory()() as db:
        row = db.get(
            MemoryExport, (config.owner_user_id, capture_id, export_seq), with_for_update=True
        )
        if row is None:
            raise ValueError("pending memory export not found")
        row.parked_code = None
        db.commit()
