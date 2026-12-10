"""Place a quote in its owner's current text using the shared text rule."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from uuid import UUID

from nexus_text import Placed, Source, Span, normalize, quote_context
from nexus_text import place as place_text
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from nexus.db.models import NoteBlock
from nexus.services.media_text_scope import text_scope_rows_sql


class QuoteStatus(str, Enum):
    unique = "unique"
    ambiguous = "ambiguous"
    no_match = "no_match"
    empty_exact = "empty_exact"


@dataclass(frozen=True, slots=True)
class OwnerSource:
    fragment_id: UUID | None
    t_start_ms: int | None
    t_end_ms: int | None
    words: str
    base: int = 0
    start_cut: bool = False
    end_cut: bool = False


@dataclass(frozen=True, slots=True)
class OwnerQuoteMatch:
    status: QuoteStatus
    fragment_id: UUID | None = None
    raw_start: int | None = None
    raw_end: int | None = None
    prefix: str = ""
    suffix: str = ""
    t_start_ms: int | None = None
    t_end_ms: int | None = None


def reads(slice_: str, exact: str) -> bool:
    return normalize(slice_).text == normalize(exact).text


def _place(
    sources: list[OwnerSource],
    *,
    exact: str,
    prefix: str = "",
    suffix: str = "",
    hint: tuple[UUID | None, int, int] | None = None,
) -> tuple[Placed, list[UUID | None]]:
    fragments = list(dict.fromkeys(source.fragment_id for source in sources))
    indexes = {fragment: index for index, fragment in enumerate(fragments)}
    native_hint = (
        Span(fragment=indexes[hint[0]], start=hint[1], end=hint[2])
        if hint is not None and hint[0] in indexes and 0 <= hint[1] < hint[2] <= 2**32 - 1
        else None
    )
    result = place_text(
        [
            Source(
                text=source.words,
                fragment=indexes[source.fragment_id],
                base=source.base,
                start_cut=source.start_cut,
                end_cut=source.end_cut,
            )
            for source in sources
        ],
        native_hint,
        exact,
        prefix,
        suffix,
    )
    return result, fragments


def place(
    sources: list[OwnerSource],
    *,
    exact: str,
    prefix: str = "",
    suffix: str = "",
    hint: tuple[UUID | None, int, int] | None = None,
) -> OwnerQuoteMatch:
    result, fragments = _place(sources, exact=exact, prefix=prefix, suffix=suffix, hint=hint)
    if isinstance(result, Placed.ONE):
        span = result[0]
        fragment = fragments[span.fragment]
        source = next(
            source
            for source in sources
            if source.fragment_id == fragment
            and source.base <= span.start < span.end <= source.base + len(source.words)
        )
        context = quote_context(source.words, span.start - source.base, span.end - source.base)
        return OwnerQuoteMatch(
            QuoteStatus.unique,
            fragment,
            span.start,
            span.end,
            context.prefix,
            context.suffix,
            source.t_start_ms,
            source.t_end_ms,
        )
    if isinstance(result, Placed.MANY):
        return OwnerQuoteMatch(QuoteStatus.ambiguous)
    if isinstance(result, Placed.EMPTY):
        return OwnerQuoteMatch(QuoteStatus.empty_exact)
    return OwnerQuoteMatch(QuoteStatus.no_match)


type AnchorSpan = tuple[UUID, int, int]
type CaptureKey = tuple[UUID, int, int, str, str, str]
type CapturePlaces = dict[CaptureKey, AnchorSpan]


def place_anchor(sources: list[OwnerSource], selection: CaptureKey) -> AnchorSpan:
    fragment, start, end, exact, prefix, suffix = selection
    result, fragments = _place(
        sources, exact=exact, prefix=prefix, suffix=suffix, hint=(fragment, start, end)
    )
    if isinstance(result, Placed.ONE):
        span = result[0]
        found = fragments[span.fragment]
        assert found is not None
        return found, span.start, span.end
    return fragment, start, max(end, start + 1)


def load_media_sources(db: Session, *, media_id: UUID) -> list[OwnerSource]:
    rows = db.execute(
        text(f"""
            SELECT f.id, f.canonical_text, f.t_start_ms, f.t_end_ms, scope.start_offset,
                   scope.end_offset
            FROM ({text_scope_rows_sql("SELECT CAST(:id AS uuid) AS media_id")}) scope
            JOIN fragments f ON f.id = scope.fragment_id
            ORDER BY scope.fragment_idx
        """),
        {"id": media_id},
    ).all()
    return [
        OwnerSource(fragment, t_start, t_end, words[start:end], start, start > 0, end < len(words))
        for fragment, words, t_start, t_end, start, end in rows
    ]


def resolve_owner_quote(
    db: Session,
    *,
    owner_scheme: str,
    owner_id: UUID,
    exact: str,
    prefix: str = "",
    suffix: str = "",
) -> OwnerQuoteMatch:
    if owner_scheme == "note_block":
        body = db.execute(
            select(NoteBlock.body_text).where(NoteBlock.id == owner_id, NoteBlock.authored_visible)
        ).scalar_one_or_none()
        sources = [OwnerSource(None, None, None, body)] if body is not None else []
    else:
        sources = load_media_sources(db, media_id=owner_id)
    return place(sources, exact=exact, prefix=prefix, suffix=suffix)
