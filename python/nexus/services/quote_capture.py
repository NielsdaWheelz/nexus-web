"""The authorized reader quote and its canonical capture, shared by authored writes."""

from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.db.models import Fragment, Media
from nexus.errors import ApiError, ApiErrorCode
from nexus.services import library_entries, text_quote
from nexus.services.capabilities import is_text_document_ready
from nexus.services.media_text_scope import read_media_text_scope
from nexus.services.passage_anchors import normalize_quote_text
from nexus.services.reader_publication import lock_publication_generation
from nexus.services.resource_graph.refs import ResourceRef
from nexus.services.resource_graph.resolve import assert_ref_visible
from nexus.services.source_excerpt import SourceExcerptRequest, source_excerpts


@dataclass(frozen=True, slots=True)
class ResolvedQuote:
    source_ref: str
    exact: str
    prefix: str
    suffix: str
    capture: dict[str, Any]
    source_intent: dict[str, Any]


def resolve_quote(
    db: Session,
    viewer: UUID,
    media: ResourceRef,
    exact: str,
    prefix: str | None,
    suffix: str | None,
) -> ResolvedQuote:
    """Resolve against a locked, readable publication. Caller holds the authored head."""
    library_entries.lock_media_for_reference(db, media.id)
    assert_ref_visible(db, viewer_id=viewer, ref=media)
    generation = lock_publication_generation(db, media_id=media.id)
    match = text_quote.resolve_owner_quote(
        db,
        owner_scheme="media",
        owner_id=media.id,
        exact=normalize_quote_text(exact),
        prefix=normalize_quote_text(prefix or ""),
        suffix=normalize_quote_text(suffix or ""),
    )
    if match.status is not text_quote.QuoteStatus.unique:
        code, message = {
            text_quote.QuoteStatus.ambiguous: (
                ApiErrorCode.E_QUOTE_AMBIGUOUS,
                "quote is ambiguous",
            ),
            text_quote.QuoteStatus.no_match: (
                ApiErrorCode.E_QUOTE_NOT_FOUND,
                "quote not found in readable text",
            ),
            text_quote.QuoteStatus.empty_exact: (ApiErrorCode.E_INVALID_REQUEST, "quote is blank"),
        }[match.status]
        raise ApiError(code, message)
    assert match.fragment_id is not None and match.raw_start is not None
    assert match.raw_end is not None
    start, end = match.raw_start, match.raw_end
    fragment = db.get(Fragment, match.fragment_id)
    reading = db.get(Media, media.id)
    if fragment is None or reading is None:
        raise ApiError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    bounds = (0, len(fragment.canonical_text))
    if fragment.x_post_capture_id is not None:
        from nexus.services.x_source import require_readable_x_capture

        require_readable_x_capture(db, viewer_id=viewer, capture_id=fragment.x_post_capture_id)
        source_ref = f"fragment:{fragment.id}"
        source_label, source_kind = reading.title, "x_capture"
        publication = {"kind": "x_capture", "capture_id": str(fragment.x_post_capture_id)}
        locator: dict[str, Any] = {
            "type": "x_capture_offsets",
            "capture_id": str(fragment.x_post_capture_id),
            "fragment_id": str(fragment.id),
            "start_offset": start,
            "end_offset": end,
        }
    else:
        if reading.kind == "text_part":
            scope = read_media_text_scope(db, media.id)
            if not scope.contains(fragment.id, start, end):
                raise ApiError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
            interval = next(i for i in scope.fragment_intervals if i.fragment_id == fragment.id)
            bounds, generation = (
                (interval.start_offset, interval.end_offset),
                scope.source_generation,
            )
        elif fragment.media_id != media.id:
            raise ApiError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
        source = db.get(Media, fragment.media_id)
        if source is None:
            raise ApiError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
        readiness = db.execute(
            text(
                "SELECT m.processing_status, t.transcript_state, t.transcript_coverage FROM media m"
                " LEFT JOIN media_transcript_states t ON t.media_id = m.id WHERE m.id = :id"
            ),
            {"id": source.id},
        ).one()
        if not is_text_document_ready(
            source.kind,
            str(readiness.processing_status),
            None if readiness.transcript_state is None else str(readiness.transcript_state),
            None if readiness.transcript_coverage is None else str(readiness.transcript_coverage),
        ):
            raise ApiError(ApiErrorCode.E_MEDIA_NOT_READY, "Media not ready")
        source_ref = f"media:{source.id}"
        source_label, source_kind = source.title, "media"
        publication = None if generation is None else {"kind": "reader", "generation": generation}
        locator = {
            "type": "epub_fragment_offsets" if source.kind == "epub" else "web_text_offsets",
            "media_id": str(source.id),
            "fragment_id": str(fragment.id),
            "start_offset": start,
            "end_offset": end,
            "media_kind": source.kind,
        }
        if source.kind == "epub":
            locator["section_id"] = None
    words = fragment.canonical_text[start:end]
    prefix = fragment.canonical_text[
        max(bounds[0], start - text_quote.PREFIX_SUFFIX_WINDOW) : start
    ]
    suffix = fragment.canonical_text[end : min(bounds[1], end + text_quote.PREFIX_SUFFIX_WINDOW)]
    locator["text_quote_selector"] = {"exact": words, "prefix": prefix, "suffix": suffix}
    frozen = source_excerpts(
        db,
        [
            SourceExcerptRequest(
                reading_id=fragment.id if fragment.x_post_capture_id is not None else media.id,
                fragment_id=fragment.id,
                start=start,
                end=end,
            )
        ],
    )[0]
    return ResolvedQuote(
        source_ref,
        words,
        prefix,
        suffix,
        {
            "quote_exact": words,
            "publication": publication,
            "locator": locator,
            "excerpt": frozen.model_dump(mode="json"),
        },
        {
            "kind": "capture_source",
            "source_ref": source_ref,
            "capture": {"kind": source_kind, "label": source_label, "publication": publication},
        },
    )


@dataclass(frozen=True, slots=True)
class Citation:
    ref: str
    exact: str


def prepare_citation(
    db: Session,
    viewer: UUID,
    media: ResourceRef,
    exact: str,
    prefix: str | None,
    suffix: str | None,
) -> tuple[Citation, list[dict]]:
    from nexus.services.authored import passage_ref

    quote = resolve_quote(db, viewer, media, exact, prefix, suffix)
    ref, binding, absent = passage_ref(
        db,
        viewer,
        quote.source_ref,
        quote.exact,
        quote.prefix,
        quote.suffix,
    )
    citation = Citation(ref, quote.exact)
    if not absent:
        return citation, []
    return citation, [
        quote.source_intent,
        {
            "kind": "capture_passage",
            "source_ref": quote.source_ref,
            **binding,
            "capture": quote.capture,
        },
    ]
