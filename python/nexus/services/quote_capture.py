"""The authorized reader quote and its canonical capture, shared by authored writes."""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from nexus_text import normalize
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.db.models import Fragment, Media
from nexus.errors import ApiError, ApiErrorCode
from nexus.services import library_entries, text_quote
from nexus.services.capabilities import is_text_document_ready
from nexus.services.media_text_scope import read_media_text_scope
from nexus.services.reader_publication import lock_publication_generation
from nexus.services.resource_graph.refs import ResourceRef, ResourceRefParseFailure
from nexus.services.resource_graph.resolve import assert_ref_visible
from nexus.services.source_excerpt import SourceExcerptRequest, source_excerpts


@dataclass(frozen=True, slots=True)
class QuoteRequest:
    media: ResourceRef | ResourceRefParseFailure
    exact: str
    prefix: str | None
    suffix: str | None


@dataclass(frozen=True, slots=True)
class _LocatedQuote:
    source_ref: str
    exact: str
    prefix: str
    suffix: str
    capture: dict[str, Any]
    source_intent: dict[str, Any]
    request: SourceExcerptRequest


@dataclass(frozen=True, slots=True)
class ResolvedQuote:
    source_ref: str
    exact: str
    prefix: str
    suffix: str
    capture: dict[str, Any]
    source_intent: dict[str, Any]


def _locate_quote(
    db: Session,
    viewer: UUID,
    request: QuoteRequest,
) -> _LocatedQuote:
    media = request.media
    if isinstance(media, ResourceRefParseFailure) or media.scheme != "media":
        raise ApiError(ApiErrorCode.E_INVALID_REQUEST, "Expected a media reference")
    library_entries.lock_media_for_reference(db, media.id)
    assert_ref_visible(db, viewer_id=viewer, ref=media)
    reading = db.get(Media, media.id)
    if reading is None:
        raise ApiError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    if reading.kind == "pdf":
        raise ApiError(ApiErrorCode.E_QUOTE_NOT_FOUND, "PDF text cannot be quoted yet")
    generation = lock_publication_generation(db, media_id=media.id)
    try:
        exact, prefix, suffix = (
            normalize(request.exact).text,
            normalize(request.prefix or "").text,
            normalize(request.suffix or "").text,
        )
    except UnicodeEncodeError as error:
        raise ApiError(ApiErrorCode.E_INVALID_REQUEST, "Quote contains a lone surrogate") from error
    sources = text_quote.load_media_sources(db, media_id=media.id)
    match = text_quote.place(sources, exact=exact, prefix=prefix, suffix=suffix)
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
    assert match.fragment_id is not None and match.span is not None
    start, end = match.span.start, match.span.end
    fragment = db.get(Fragment, match.fragment_id)
    if fragment is None:
        raise ApiError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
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
            generation = scope.source_generation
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
        source_ref = f"media:{media.id}"
        source_label, source_kind = reading.title, "media"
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
    context = sources.prepared.context(match.span)
    prefix, suffix = context.prefix, context.suffix
    locator["text_quote_selector"] = {"exact": words, "prefix": prefix, "suffix": suffix}
    return _LocatedQuote(
        source_ref,
        words,
        prefix,
        suffix,
        {"quote_exact": words, "publication": publication, "locator": locator},
        {
            "kind": "capture_source",
            "source_ref": source_ref,
            "capture": {"kind": source_kind, "label": source_label, "publication": publication},
        },
        SourceExcerptRequest(
            reading_id=fragment.id if fragment.x_post_capture_id is not None else media.id,
            fragment_id=fragment.id,
            start=start,
            end=end,
        ),
    )


def _resolve_quotes(
    db: Session,
    viewer: UUID,
    requests: Sequence[QuoteRequest],
    *,
    allow_x_capture: bool,
) -> list[ResolvedQuote]:
    # The publication and authored head stay locked from resolution through commit.
    located = []
    refusal = None
    for request in requests:
        try:
            quote = _locate_quote(db, viewer, request)
            if not allow_x_capture and quote.source_ref.startswith("fragment:"):
                raise ApiError(
                    ApiErrorCode.E_QUOTE_NOT_FOUND, "X text cannot be quoted for a link yet"
                )
            located.append(quote)
        except ApiError as error:
            # A prior source's richer admission can still be its first refusal.
            refusal = error
            break
    excerpts = source_excerpts(db, [quote.request for quote in located])
    if refusal is not None:
        raise refusal
    return [
        ResolvedQuote(
            quote.source_ref,
            quote.exact,
            quote.prefix,
            quote.suffix,
            {**quote.capture, "excerpt": frozen.model_dump(mode="json")},
            quote.source_intent,
        )
        for quote, frozen in zip(located, excerpts, strict=True)
    ]


def resolve_quote(
    db: Session,
    viewer: UUID,
    media: ResourceRef,
    exact: str,
    prefix: str | None,
    suffix: str | None,
) -> ResolvedQuote:
    """Resolve and freeze against a locked, readable publication."""
    [quote] = _resolve_quotes(
        db, viewer, [QuoteRequest(media, exact, prefix, suffix)], allow_x_capture=True
    )
    return quote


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
    *,
    allow_x_capture: bool = True,
) -> tuple[Citation, list[dict]]:
    [citation], intents = prepare_citations(
        db, viewer, [QuoteRequest(media, exact, prefix, suffix)], allow_x_capture=allow_x_capture
    )
    return citation, intents


def prepare_citations(
    db: Session,
    viewer: UUID,
    requests: Sequence[QuoteRequest],
    *,
    allow_x_capture: bool = True,
) -> tuple[list[Citation], list[dict[str, Any]]]:
    """Prepare canonical citation refs and the new authored intents under the caller's lock."""
    from nexus.services.authored import passage_ref

    citations = []
    intents: dict[str, dict[str, Any]] = {}
    for quote in _resolve_quotes(db, viewer, requests, allow_x_capture=allow_x_capture):
        ref, binding, absent = passage_ref(
            db, viewer, quote.source_ref, quote.exact, quote.prefix, quote.suffix
        )
        citations.append(Citation(ref, quote.exact))
        if absent:
            intents[quote.source_ref] = quote.source_intent
            intents[binding["anchor_id"]] = {
                "kind": "capture_passage",
                "source_ref": quote.source_ref,
                **binding,
                "capture": quote.capture,
            }
    return citations, list(intents.values())
