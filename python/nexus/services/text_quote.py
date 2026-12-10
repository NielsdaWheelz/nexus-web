"""Server-side quote anchoring: {exact, prefix?, suffix?} -> (fragment, offsets).

Quote identity is normalized (NFC, whitespace runs to one space, trimmed ends) and
matching is unique-or-nothing: more than one hit is ``ambiguous``, never the first.
A source may be a bounded slice of its fragment: matching and context stay inside it,
and match offsets are canonical (the slice's ``base`` plus the local offset). At a cut
edge the stored context beyond the slice belongs to no reader of its owner, so only its
part inside the slice must agree; the quote itself never leaves the slice.
"""

from __future__ import annotations

import unicodedata
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, replace
from enum import Enum
from uuid import UUID

from nexus_text import normalize, quote_context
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
class NormalizedText:
    """Normalized character ``i`` spans ``[boundaries[i], boundaries[i + 1])`` in the NFC source."""

    text: str
    boundaries: list[int]
    source: str


@dataclass(frozen=True, slots=True)
class QuoteCandidate:
    raw_start: int
    raw_end: int
    normalized_start: int
    normalized_end: int


@dataclass(frozen=True, slots=True)
class NormalizedOwnerSource:
    """``normalized`` text whose first codepoint sits at canonical offset ``base``;
    ``start_cut``/``end_cut``: the slice begins/ends inside its fragment's text."""

    fragment_id: UUID | None
    t_start_ms: int | None
    t_end_ms: int | None
    normalized: NormalizedText
    base: int = 0
    start_cut: bool = False
    end_cut: bool = False


@dataclass(frozen=True, slots=True)
class OwnerQuoteMatch:
    status: QuoteStatus
    fragment_id: UUID | None
    raw_start: int | None
    raw_end: int | None
    prefix: str
    suffix: str
    t_start_ms: int | None
    t_end_ms: int | None


# Request-scoped memo of one media's normalized fragments, keyed by media_id.
MediaSourceCache = dict[UUID, list[NormalizedOwnerSource]]

_NO_MATCH = OwnerQuoteMatch(QuoteStatus.no_match, None, None, None, "", "", None, None)
_EMPTY_EXACT = OwnerQuoteMatch(QuoteStatus.empty_exact, None, None, None, "", "", None, None)


def match_text(text: str) -> NormalizedText:
    # The existing matcher addresses NFC coordinates. Note projection still
    # maps those coordinates to its stored text until placement replaces it.
    nfc = unicodedata.normalize("NFC", text)
    norm = normalize(nfc)
    words, bounds = norm.text, norm.bounds
    # The legacy matcher compares the length of context at cuts before trimming.
    if bounds[0] > 0:
        words = " " + words
        bounds.insert(0, 0)
    if bounds[-1] < len(nfc):
        words += " "
        bounds.append(len(nfc))
    return NormalizedText(words, bounds, nfc)


def find_quote_candidates(
    normalized: NormalizedText,
    *,
    exact: str,
    prefix: str,
    suffix: str,
    start_cut: bool = False,
    end_cut: bool = False,
) -> list[QuoteCandidate]:
    return list(
        _quote_candidates(
            normalized,
            exact=exact,
            prefix=prefix,
            suffix=suffix,
            start_cut=start_cut,
            end_cut=end_cut,
        )
    )


def _quote_candidates(
    normalized: NormalizedText,
    *,
    exact: str,
    prefix: str,
    suffix: str,
    start_cut: bool,
    end_cut: bool,
) -> Iterator[QuoteCandidate]:
    """Occurrences of an already-normalized quote, narrowed by normalized context; at a
    cut edge, context running past the text compares only its part inside it."""
    start = normalized.text.find(exact)
    while start != -1:
        end = start + len(exact)
        before = normalized.text[:start].rstrip() if prefix else ""
        after = normalized.text[end:].lstrip() if suffix else ""
        if (
            not prefix
            or before.endswith(prefix)
            or (start_cut and len(before) < len(prefix) and prefix.endswith(before.lstrip()))
        ) and (
            not suffix
            or after.startswith(suffix)
            or (end_cut and len(after) < len(suffix) and suffix.startswith(after.rstrip()))
        ):
            yield QuoteCandidate(
                normalized.boundaries[start], normalized.boundaries[end], start, end
            )
        start = normalized.text.find(exact, start + 1)


def load_normalized_media_sources(
    db: Session, *, media_id: UUID, cache: MediaSourceCache | None = None
) -> list[NormalizedOwnerSource]:
    """Fetch and normalize one reading owner's text scope once, memoized by ``cache``: a
    source's fragments whole, a piece's bounded slices (``text_scope_rows_sql``)."""
    if cache is not None and media_id in cache:
        return cache[media_id]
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
    sources = [
        NormalizedOwnerSource(
            fragment_id,
            t_start,
            t_end,
            match_text(words[start:end]),
            start,
            start > 0,
            end < len(words),
        )
        for fragment_id, words, t_start, t_end, start, end in rows
    ]
    if cache is not None:
        cache[media_id] = sources
    return sources


def match_quote_in_sources(
    sources: list[NormalizedOwnerSource], *, exact: str, prefix: str = "", suffix: str = ""
) -> OwnerQuoteMatch:
    """Match one normalized quote against pre-normalized owner sources.

    Overlapping slices can hold one canonical occurrence twice: it counts once, with the
    context of the first slice holding it.
    """
    if not exact:
        return _EMPTY_EXACT
    occurrence = None
    hit = None
    for source in sources:
        for candidate in _quote_candidates(
            source.normalized,
            exact=exact,
            prefix=prefix,
            suffix=suffix,
            start_cut=source.start_cut,
            end_cut=source.end_cut,
        ):
            key = (
                source.fragment_id,
                source.base + candidate.raw_start,
                source.base + candidate.raw_end,
            )
            if occurrence is None:
                occurrence, hit = key, (source, candidate)
            elif key != occurrence:
                return OwnerQuoteMatch(QuoteStatus.ambiguous, None, None, None, "", "", None, None)
    if hit is None:
        return _NO_MATCH
    source, candidate = hit
    context = quote_context(source.normalized.source, candidate.raw_start, candidate.raw_end)
    return OwnerQuoteMatch(
        status=QuoteStatus.unique,
        fragment_id=source.fragment_id,
        raw_start=source.base + candidate.raw_start,
        raw_end=source.base + candidate.raw_end,
        prefix=context.prefix,
        suffix=context.suffix,
        t_start_ms=source.t_start_ms,
        t_end_ms=source.t_end_ms,
    )


def resolve_owner_quote(
    db: Session,
    *,
    owner_scheme: str,
    owner_id: UUID,
    exact: str,
    prefix: str = "",
    suffix: str = "",
    sources_cache: MediaSourceCache | None = None,
) -> OwnerQuoteMatch:
    """Resolve a normalized quote within one owner's current text (media or note block)."""
    if not exact:
        return _EMPTY_EXACT
    if owner_scheme == "note_block":
        body_text = db.execute(
            select(NoteBlock.body_text).where(NoteBlock.id == owner_id, NoteBlock.authored_visible)
        ).scalar_one_or_none()
        if body_text is None:
            return _NO_MATCH
        sources = [NormalizedOwnerSource(None, None, None, match_text(body_text))]
        match = match_quote_in_sources(sources, exact=exact, prefix=prefix, suffix=suffix)
        return project_note_match(body_text, match, exact=exact)
    sources = load_normalized_media_sources(db, media_id=owner_id, cache=sources_cache)
    return match_quote_in_sources(sources, exact=exact, prefix=prefix, suffix=suffix)


def project_note_match(text: str, match: OwnerQuoteMatch, *, exact: str) -> OwnerQuoteMatch:
    """Map a normalized note hit onto the same contiguous interval of the stored text.

    Equal NFD components keep their occurrence order through NFC, so counting the
    selected interval's components and their predecessors locates it without building
    a per-character source map. An interval that cannot be represented contiguously is
    refused rather than widened or moved to another occurrence.
    """
    if match.raw_start is None or match.raw_end is None:
        return match
    nfc = unicodedata.normalize("NFC", text)
    if nfc == text:
        return match
    remaining = Counter(unicodedata.normalize("NFD", nfc[match.raw_start : match.raw_end]))
    preceding = Counter(
        component
        for component in unicodedata.normalize("NFD", nfc[: match.raw_start])
        if component in remaining
    )
    start, end = len(text), 0
    for index, char in enumerate(text):
        for component in unicodedata.normalize("NFD", char):
            if preceding[component]:
                preceding[component] -= 1
            elif remaining[component]:
                remaining[component] -= 1
                start = min(start, index)
                end = index + 1
    if normalize(text[start:end]).text != exact:
        return _NO_MATCH
    return replace(match, raw_start=start, raw_end=end)
