"""The player capture carried as a typed member of a device edition."""

from __future__ import annotations

import hashlib
import html
import json
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.schemas import episode_download as wire
from nexus.schemas.media import MediaOut
from nexus.schemas.pins import PinComponent
from nexus.services.consumption import state


def capture(
    db: Session, viewer_id: UUID, detail: MediaOut, reader: PinComponent
) -> wire.EpisodeDownloadOut:
    activation = state.get_player(db, viewer_id, detail.id)
    descriptor = activation.descriptor
    duration_seconds = db.scalar(
        text("SELECT duration_seconds FROM podcast_episodes WHERE media_id=:id"), {"id": detail.id}
    )
    rendition = wire.EpisodeRenditionOut(
        title=descriptor.title,
        subtitle=descriptor.subtitle,
        podcast_id=descriptor.podcast_id,
        stream_url=descriptor.stream_url,
        artwork_url=descriptor.artwork_url,
        duration_ms=duration_seconds * 1000 if duration_seconds is not None else None,
        chapters=descriptor.chapters,
    )
    notes: wire.EpisodeShowNotesAvailable | wire.EpisodeContentAbsent
    markup = detail.description_html or (
        f"<p>{html.escape(detail.description_text)}</p>" if detail.description_text else None
    )
    notes = (
        wire.EpisodeShowNotesAvailable(kind="Available", html=markup)
        if markup
        else wire.EpisodeContentAbsent(kind="Absent")
    )
    source = json.dumps(
        {
            "rendition": rendition.model_dump(mode="json"),
            "show_notes": notes.model_dump(mode="json"),
        },
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode()
    transcript: (
        wire.EpisodeContentAbsent | wire.EpisodeContentUnavailable | wire.EpisodeTranscriptAvailable
    )
    if reader.digest and reader.byte_count and detail.transcript_coverage in ("partial", "full"):
        transcript = wire.EpisodeTranscriptAvailable(
            kind="Available",
            sha256=reader.digest,
            byte_count=reader.byte_count,
            coverage="full" if detail.transcript_coverage == "full" else "partial",
        )
    elif reader.coverage == "absent":
        transcript = wire.EpisodeContentAbsent(kind="Absent")
    else:
        transcript = wire.EpisodeContentUnavailable(kind="Unavailable", reason="E_MEDIA_NOT_READY")
    return wire.EpisodeDownloadOut(
        format_version=1,
        media_id=detail.id,
        captured_at=detail.updated_at,
        source_key=hashlib.sha256(source).hexdigest(),
        rendition=rendition,
        playback_baseline=wire.EpisodePlaybackBaselineOut(
            observation=activation.observation,
            playback_rate=descriptor.playback_rate,
            pause_shortening_mode=descriptor.pause_shortening_mode,
        ),
        show_notes=notes,
        transcript=transcript,
    )
