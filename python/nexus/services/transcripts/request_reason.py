"""The canonical transcript request-reason vocabulary and its strict decoder."""

from __future__ import annotations

from typing import Literal, cast, get_args

BatchTranscriptRequestReason = Literal["search", "highlight", "quote"]
TranscriptRequestReason = Literal[
    "episode_open", BatchTranscriptRequestReason, "background_warming", "operator_requeue"
]
RecordedTranscriptReason = Literal[TranscriptRequestReason, "rss_feed"]

_REASONS = frozenset(get_args(RecordedTranscriptReason))


def require_transcript_request_reason(value: object) -> RecordedTranscriptReason:
    """Decode one same-system request reason; anything else is corruption."""
    if not isinstance(value, str) or value not in _REASONS:
        raise AssertionError(f"invalid transcript request reason {value!r}")
    return cast(RecordedTranscriptReason, value)
