"""Episode transcripts: admit one request or a whole selection, and run one attempt.

Admission precedence for an episode: a readable transcript only re-requests a stale index;
one in flight writes nothing; otherwise the episode's one job row is reset and a source
attempt is enqueued. The run prefers the publisher's rss sidecar, else Deepgram. Failure
raises to the source-attempt owner, which publishes it (transcription_failure.py).
"""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.engine import Row
from sqlalchemy.orm import Session, sessionmaker

from nexus.auth.permissions import can_read_media
from nexus.db.models import Media
from nexus.db.retries import retry_serializable
from nexus.db.session import transaction
from nexus.errors import ApiError, ApiErrorCode, ConflictError, InvalidRequestError, NotFoundError
from nexus.schemas import podcast as wire
from nexus.schemas.media_summary import MediaProcessingStatus
from nexus.schemas.podcast import TranscriptCoverage, TranscriptRequestOut, TranscriptState
from nexus.services.content_indexing import request_stale_media_content_reindex
from nexus.services.rss_transcript_fetch import fetch_rss_transcript
from nexus.services.source_publication import SourcePublicationFence, run_source_publication_phase
from nexus.services.suggestion_changes import record_input_change
from nexus.services.transcript_segments import TranscriptSegmentInput, normalize_transcript_segments
from nexus.services.transcripts.current import publish_source_transcript, write_current_transcript
from nexus.services.transcripts.request_reason import (
    RecordedTranscriptReason,
    TranscriptRequestReason,
    require_transcript_request_reason,
)
from nexus.services.transcripts.state import TranscriptOrigin, set_media_transcript_state
from nexus.services.youtube import fetch_youtube_transcript

from .episodes import selection_fingerprint, transcribable_ids


@dataclass(frozen=True, slots=True)
class PreparedTranscriptSource:
    """Acquired transcript data; the source runner owns its atomic publication."""

    segments: Sequence[TranscriptSegmentInput]
    origin: TranscriptOrigin
    reason: RecordedTranscriptReason
    diagnostic: str | None


def _out(
    media_id: UUID,
    processing: MediaProcessingStatus,
    state: TranscriptState,
    coverage: TranscriptCoverage,
    reason: TranscriptRequestReason,
    queued: bool = False,
) -> TranscriptRequestOut:
    return TranscriptRequestOut(
        media_id=media_id,
        processing_status=processing,
        transcript_state=state,
        transcript_coverage=coverage,
        request_reason=reason,
        request_enqueued=queued,
    )


def request_transcript(
    db: Session, viewer_id: UUID, media_id: UUID, *, reason: TranscriptRequestReason
) -> TranscriptRequestOut:
    """One explicit request: episodes are admitted, YouTube videos import their captions."""
    if not can_read_media(db, viewer_id, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    media = db.execute(
        text("SELECT kind, provider, provider_id FROM media WHERE id = :id"), {"id": media_id}
    ).one()
    if media.kind == "video":
        return _import_youtube_captions(db, media_id, media, reason)
    if media.kind != "podcast_episode":
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_KIND,
            "Transcript request is only supported for podcast episodes.",
        )
    with transaction(db):
        response = _admit(db, viewer_id, media_id, reason)
        if response.request_enqueued:
            record_input_change(db, owners=(f"media:{media_id}",))
        return response


def forecast(
    db: Session, viewer_id: UUID, target: wire.PodcastEpisodeQueryTranscriptTarget
) -> wire.PodcastEpisodeQueryTranscriptForecastOut:
    """How many episodes "transcribe all ⟨state⟩" would queue, and the selection's name."""
    ids = transcribable_ids(db, viewer_id, target.podcast_id, target.selection.state)
    return wire.PodcastEpisodeQueryTranscriptForecastOut(
        eligible_count=len(ids), selection_fingerprint=selection_fingerprint(ids)
    )


def request_batch(
    db: Session, viewer_id: UUID, body: wire.PodcastEpisodeQueryTranscriptRequest
) -> wire.PodcastEpisodeQueryTranscriptRequestOut:
    """Queue the whole forecast selection or nothing: a moved selection is 409."""
    target = body.target
    with transaction(db):
        ids = transcribable_ids(db, viewer_id, target.podcast_id, target.selection.state)
        if selection_fingerprint(ids) != body.selection_fingerprint:
            raise ConflictError(
                ApiErrorCode.E_SELECTION_CHANGED, "Episode selection changed before the request"
            )
        queued_ids = [
            media_id
            for media_id in ids
            if _admit(db, viewer_id, media_id, target.reason).request_enqueued
        ]
        if queued_ids:
            record_input_change(db, owners=(f"media:{media_id}" for media_id in queued_ids))
        return wire.PodcastEpisodeQueryTranscriptRequestOut(
            matched_count=len(ids), queued_count=len(queued_ids)
        )


def _admit(
    db: Session, viewer_id: UUID, media_id: UUID, reason: TranscriptRequestReason
) -> TranscriptRequestOut:
    from nexus.services.media_source_ingest import (
        enqueue_podcast_episode_transcript_source_attempt,
    )

    # A joined read that waits on the media lock can retain pre-wait job facts.
    media = db.scalar(select(Media).where(Media.id == media_id).with_for_update(key_share=True))
    if media is None:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    row = db.execute(
        text("""
            SELECT j.status, s.transcript_state, s.transcript_coverage
            FROM media m
            LEFT JOIN podcast_transcription_jobs j ON j.media_id = m.id
            LEFT JOIN media_transcript_states s ON s.media_id = m.id
            WHERE m.id = :id
        """),
        {"id": media_id},
    ).one()
    readable = row.transcript_state in ("ready", "partial")
    if readable and row.transcript_coverage in ("partial", "full"):
        queued = request_stale_media_content_reindex(db, media_id=media_id, reason="reconciliation")
        return _out(
            media_id,
            "ready_for_reading",
            row.transcript_state,
            row.transcript_coverage,
            reason,
            queued=queued,
        )
    if row.transcript_state in ("queued", "running") or row.status in ("pending", "running"):
        state = row.transcript_state or "queued"
        coverage = row.transcript_coverage or "none"
        return _out(media_id, "extracting", state, coverage, reason)
    queued = enqueue_podcast_episode_transcript_source_attempt(
        db=db, media=media, viewer_id=viewer_id, request_reason=reason
    )
    if queued:
        reset_podcast_transcription_job(db, media_id=media_id, request_reason=reason)
        _set_state(db, media_id, "queued", reason)
    return _out(media_id, "extracting", "queued", "none", reason, queued=queued)


def _set_state(db: Session, media_id: UUID, state: str, reason: RecordedTranscriptReason) -> None:
    set_media_transcript_state(
        db,
        media_id=media_id,
        transcript_state=state,
        transcript_coverage="none",
        last_request_reason=reason,
        last_error_code=None,
        now=datetime.now(UTC),
    )


def reset_podcast_transcription_job(
    db: Session, *, media_id: UUID, request_reason: TranscriptRequestReason
) -> None:
    """The episode's one job row back to pending; the caller holds the media row lock,
    which is what keeps at most one queued job per episode."""
    db.execute(
        text("""
            INSERT INTO podcast_transcription_jobs (media_id, request_reason, status)
            VALUES (:media_id, :reason, 'pending')
            ON CONFLICT (media_id) DO UPDATE
            SET request_reason = EXCLUDED.request_reason, status = 'pending', error_code = NULL,
                started_at = NULL, completed_at = NULL, updated_at = now()
        """),
        {"media_id": media_id, "reason": request_reason},
    )


def prepare_podcast_transcript(
    session_factory: sessionmaker[Session],
    *,
    media_id: UUID,
    publication_fence: SourcePublicationFence,
) -> PreparedTranscriptSource:
    """One source attempt: the publisher's sidecar if it yields text, else Deepgram in the
    episode's language. Failure raises; the source-attempt owner publishes it."""
    from .deepgram_adapter import get_deepgram_client

    with session_factory() as db:
        job = db.execute(
            text("""
                SELECT e.rss_transcript_url, e.duration_seconds, j.request_reason,
                       m.external_playback_url, m.language
                FROM podcast_episodes e
                JOIN podcast_transcription_jobs j ON j.media_id = e.media_id
                JOIN media m ON m.id = e.media_id
                WHERE e.media_id = :id
            """),
            {"id": media_id},
        ).one()
    reason = require_transcript_request_reason(job.request_reason)
    duration_ms = None if job.duration_seconds is None else job.duration_seconds * 1000
    segments = (
        normalize_transcript_segments(
            fetch_rss_transcript(job.rss_transcript_url, episode_duration_ms=duration_ms)
        )
        if job.rss_transcript_url
        else []
    )
    origin: TranscriptOrigin = "Publisher"
    diagnostic = None
    if not segments:
        origin = "Generated"
        run_source_publication_phase(
            session_factory=session_factory,
            label="publish_podcast_transcription_running",
            fence=publication_fence,
            media_ids=(media_id,),
            mutate=lambda db, _: _mark_running(db, media_id, reason),
        )
        raw, diagnostic = get_deepgram_client().transcribe(job.external_playback_url, job.language)
        segments = normalize_transcript_segments(raw)
        if not segments:
            raise ApiError(ApiErrorCode.E_TRANSCRIPT_UNAVAILABLE, "Transcript unavailable")
    return PreparedTranscriptSource(tuple(segments), origin, reason, diagnostic)


def publish_prepared_transcript(
    db: Session, *, media_id: UUID, prepared: PreparedTranscriptSource
) -> None:
    """Publish acquired rows and status in the source runner's fenced transaction."""
    publish_source_transcript(
        db,
        media_id=media_id,
        request_reason=prepared.reason,
        transcript_coverage="full",
        transcript_segments=prepared.segments,
        transcript_origin=prepared.origin,
        now=datetime.now(UTC),
    )
    db.execute(
        text("""
            UPDATE podcast_transcription_jobs
            SET status = 'completed', error_code = :diagnostic, completed_at = now(),
                started_at = COALESCE(started_at, now()), updated_at = now(),
                attempts = attempts + CASE WHEN :publisher THEN 1 ELSE 0 END
            WHERE media_id = :id RETURNING media_id
        """),
        {
            "id": media_id,
            "diagnostic": prepared.diagnostic,
            "publisher": prepared.origin == "Publisher",
        },
    ).one()


def _mark_running(db: Session, media_id: UUID, reason: RecordedTranscriptReason) -> None:
    db.execute(
        text("""
            UPDATE podcast_transcription_jobs
            SET status = 'running', error_code = NULL, attempts = attempts + 1,
                started_at = now(), completed_at = NULL, updated_at = now()
            WHERE media_id = :id
        """),
        {"id": media_id},
    )
    _set_state(db, media_id, "running", reason)


def _import_youtube_captions(
    db: Session, media_id: UUID, media: Row, reason: TranscriptRequestReason
) -> TranscriptRequestOut:
    """A YouTube video's published captions become its current transcript."""
    if media.provider != "youtube" or media.provider_id is None:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_KIND,
            "Explicit imported captions require canonical YouTube Media.",
        )
    db.rollback()  # no transaction open across the provider call
    captions = fetch_youtube_transcript(str(media.provider_id))
    segments = normalize_transcript_segments(captions.get("segments"))
    if captions.get("status") != "completed" or not segments:
        raise ApiError(ApiErrorCode.E_TRANSCRIPT_UNAVAILABLE, "YouTube captions are unavailable")

    def publish() -> TranscriptRequestOut:
        current = db.execute(
            text("SELECT provider, provider_id FROM media WHERE id = :id FOR NO KEY UPDATE"),
            {"id": media_id},
        ).one_or_none()
        if current is None or (current.provider, current.provider_id) != (
            media.provider,
            media.provider_id,
        ):
            raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Video source changed.")
        write_current_transcript(
            db,
            media_id=media_id,
            request_reason=reason,
            transcript_coverage="full",
            transcript_segments=segments,
            transcript_origin="Imported",
            now=datetime.now(UTC),
        )
        record_input_change(db, owners=(f"media:{media_id}",))
        return _out(media_id, "ready_for_reading", "ready", "full", reason)

    return retry_serializable(db, "youtube.import_captions", publish)
