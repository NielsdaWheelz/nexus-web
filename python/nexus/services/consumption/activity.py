"""Observed activity: span ingest and session exclusions, the writes behind personal history.

A span's ``capture_key`` is its identity: a resent key stores nothing, a key reused with other
facts is refused. Each span gets its own receipt. Valid reading is credited on its observed day.
Every accepted exclusion id retains a row. Active rows for one exact all-time session
count as one logical exclusion.
"""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.errors import ApiErrorCode, ConflictError, InvalidRequestError, NotFoundError
from nexus.ids import new_uuid7
from nexus.schemas.consumption_activity import (
    ActivityReceiptOut,
    ActivityRecordIn,
    ExcludeSessionIn,
    UnreadableActivitySpan,
)
from nexus.services.consumption import stats, viewer_txn

_SESSION = """media_id = :media_id AND modality = :modality AND device_id = :device_id
    AND started_at = :started_at AND ended_at = :ended_at"""
# The stored facts a resent capture key must match; Viewing spans carry no measurements.
_FACTS = """media_id modality device_id device_class occurred_at duration_ms progress_start
    progress_end word_start word_end media_position_start_ms media_position_end_ms""".split()


def device_binding(viewer_id: UUID, device_id: str) -> str:
    """Compare the original capture device with the admitted device without exposing its cookie."""
    return hashlib.sha256(viewer_id.bytes + device_id.encode()).hexdigest()


def record(viewer_id: UUID, device_id: str, body: ActivityRecordIn) -> list[ActivityReceiptOut]:
    spans = body.batch.spans

    def refused(
        reason: Literal["device_changed", "source_unavailable"],
    ) -> list[ActivityReceiptOut]:
        return [
            ActivityReceiptOut(capture_key=span.capture_key, status="refused", reason=reason)
            for span in spans
        ]

    if body.device_binding != device_binding(viewer_id, device_id):
        return refused("device_changed")
    now = datetime.now(UTC)
    previous_end: datetime | None = None
    rows = []
    reasons: dict[UUID, Literal["clock", "overlap", "changed_facts"]] = {}
    for span in spans:
        if isinstance(span, UnreadableActivitySpan):
            continue
        # Reading history admits any past observed day. Other modalities retain their window.
        if span.occurred_at > now + timedelta(minutes=5) or (
            body.batch.modality != "Reading" and span.occurred_at < now - timedelta(days=30)
        ):
            reasons[span.capture_key] = "clock"
        elif previous_end is not None and span.occurred_at < previous_end:
            reasons[span.capture_key] = "overlap"
        else:
            previous_end = span.occurred_at + timedelta(milliseconds=span.duration_ms)
        rows.append(
            {"id": new_uuid7(), "user_id": viewer_id, "media_id": body.media_id}
            | {
                "modality": body.batch.modality,
                "device_id": device_id,
                "device_class": body.device_class,
            }
            | span.model_dump()
        )

    def run(db: Session) -> list[ActivityReceiptOut]:
        if not can_read_media(db, viewer_id, body.media_id):
            return refused("source_unavailable")
        facts = ", ".join(_FACTS)
        # The viewer transaction serializes ingests. The old join and insert returning
        # deliberately see opposite sides of this statement's snapshot.
        stored = db.execute(
            text(f"""
                WITH submitted AS (
                    SELECT * FROM jsonb_populate_recordset(
                        NULL::consumption_activity_spans, CAST(:rows AS jsonb))
                ), inserted AS (
                    INSERT INTO consumption_activity_spans (id, capture_key, user_id, {facts})
                    SELECT id, capture_key, user_id, {facts} FROM submitted
                    WHERE capture_key != ALL(CAST(:refused AS uuid[]))
                    ON CONFLICT (user_id, capture_key) DO NOTHING
                    RETURNING capture_key
                )
                SELECT s.capture_key, inserted.capture_key IS NOT NULL AS added,
                       stored.capture_key IS NOT NULL AS existed,
                       ({", ".join(f"stored.{f}" for f in _FACTS)})
                       IS NOT DISTINCT FROM ({", ".join(f"s.{f}" for f in _FACTS)}) AS equal
                FROM submitted s LEFT JOIN inserted USING (capture_key)
                LEFT JOIN consumption_activity_spans stored ON
                    stored.user_id=s.user_id AND stored.capture_key=s.capture_key
            """),
            {"rows": json.dumps(rows, default=str), "refused": list(reasons)},
        )
        by_key = {row.capture_key: row for row in stored}
        receipts = []
        for span in spans:
            if isinstance(span, UnreadableActivitySpan):
                receipts.append(
                    ActivityReceiptOut(
                        capture_key=span.capture_key, status="refused", reason="malformed"
                    )
                )
                continue
            row = by_key[span.capture_key]
            if row.added or (row.existed and row.equal):
                receipt = ActivityReceiptOut(
                    capture_key=span.capture_key,
                    status="stored" if row.added else "already_stored",
                    reason=None,
                )
            else:
                receipt = ActivityReceiptOut(
                    capture_key=span.capture_key,
                    status="refused",
                    reason="changed_facts" if row.existed else reasons[span.capture_key],
                )
            receipts.append(receipt)
        return receipts

    return viewer_txn("record_activity", viewer_id, run)


def exclude(viewer_id: UUID, exclusion_id: UUID, body: ExcludeSessionIn) -> None:
    """Stop counting one exact current session, retaining every accepted create id.

    Retry answers its row; another viewer's id is 409. Active duplicates count once.
    """

    def run(db: Session) -> None:
        if body.started_at >= body.ended_at:
            raise InvalidRequestError(message="Excluded session has an invalid interval")
        owner = db.scalar(
            text("SELECT user_id FROM consumption_activity_exclusions WHERE id = :id"),
            {"id": exclusion_id},
        )
        if owner is not None:
            if owner != viewer_id:
                raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Exclusion id is taken")
            return
        if not can_read_media(db, viewer_id, body.media_id):
            raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
        params = {"id": exclusion_id, "viewer_id": viewer_id} | body.model_dump()
        # The viewer lock serializes admission; active identical rows are one logical sitting.
        already_excluded = db.scalar(
            text(f"""SELECT 1 FROM consumption_activity_exclusions
                     WHERE user_id = :viewer_id AND {_SESSION} AND restored_at IS NULL"""),
            params,
        )
        if not already_excluded and not stats.exact_session_exists(
            db, viewer_id=viewer_id, **body.model_dump()
        ):
            raise InvalidRequestError(message="Exclusion must name one exact current session")
        db.execute(
            text("""
                INSERT INTO consumption_activity_exclusions
                    (id, user_id, media_id, modality, device_id, started_at, ended_at)
                VALUES (:id, :viewer_id, :media_id, :modality, :device_id, :started_at, :ended_at)
            """),
            params,
        )

    viewer_txn("exclude_session", viewer_id, run)


def restore(viewer_id: UUID, exclusion_id: UUID) -> None:
    """Count one logical sitting again, restoring its active exclusion rows.

    An already restored id succeeds without touching later exclusions; unknown is 404.
    """

    def run(db: Session) -> None:
        params = {"id": exclusion_id, "viewer_id": viewer_id}
        session = db.execute(
            text("""SELECT media_id, modality, device_id, started_at, ended_at, restored_at
                    FROM consumption_activity_exclusions WHERE id = :id AND user_id = :viewer_id"""),
            params,
        ).one_or_none()
        if session is None:
            raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Exclusion not found")
        if session.restored_at is not None:
            return
        db.execute(
            text(f"""UPDATE consumption_activity_exclusions SET restored_at = now()
                     WHERE user_id = :viewer_id AND {_SESSION} AND restored_at IS NULL"""),
            params | session._asdict(),
        )

    viewer_txn("restore_session", viewer_id, run)
