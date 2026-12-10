"""Where words land now: the one proof that a frozen or current location still names the
same words in the current publication.

``current_locator`` judges one captured passage target against batched current reads
(I7). ``current_passages`` derives the current extent of evidence spans, content chunks
and oracle passage anchors and proves it the same way, so routing gives such a passage an
href exactly when capture would freeze a passage target for it now (I17). Reads only: a
moved or missing source answers ``None``, never an error. The caller proves visibility.

reading ownership is separate from canonical storage. ``passage_owner_sql`` admits
only the caller-supplied reading audience; an explicit reading owner never widens
to another readable identity. current refs and frozen evidence revalidate complete
extents and permitted note dependencies, bounding incidental context in that owner.
saved highlights retain their stored quote for an authorized source even when the
locator is unavailable; a piece audience still requires every canonical anchor.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field, replace
from typing import Any
from uuid import UUID

from nexus_text import Sources, Span, normalize
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import (
    can_read_media,
    highlight_visibility_sql,
    requested_media_ids_cte_sql,
)
from nexus.schemas.resource_evidence import CapturedPassageTarget, CapturedQuote, LocationQuote
from nexus.schemas.retrieval import (
    EpubFragmentOffsetsLocator,
    PdfPageGeometryLocator,
    PdfPageLocator,
    PlaybackTimeRangeLocator,
    TranscriptTimeRangeLocator,
    WebTextOffsetsLocator,
    XCaptureOffsetsLocator,
)
from nexus.services import locator_resolver, text_quote
from nexus.services.authored.process import session_runner
from nexus.services.media_text_scope import (
    apparatus_scope_rows_sql,
    highlight_in_reading_scope_sql,
    text_scope_rows_sql,
    x_capture_scope_rows_sql,
)
from nexus.services.reader_excerpts import (
    contains_table,
    plain_excerpt,
    read_captures,
    scope_excerpts,
)
from nexus.services.reader_publication import ready_publication_rows_sql
from nexus.services.resource_graph.refs import ResourceRef, assert_resource_ref

# The index writer emits the same native occurrence in both rows.
CHUNK_PRIMARY_SPAN_SQL = """s.id=c.primary_evidence_span_id AND s.owner_kind=c.owner_kind
    AND s.owner_id=c.owner_id AND s.span_text=c.chunk_text AND s.selector=c.summary_locator"""

TIMED_KINDS = ("transcript_time_range", "audio_time_range", "video_time_range")
# Locator kinds whose offsets name their own words; the others borrow the captured quote.
_OFFSET_WORDS = (
    "note_block_offsets",
    "message_offsets",
    "web_text_offsets",
    "epub_fragment_offsets",
    "x_capture_offsets",
)


@dataclass(frozen=True, slots=True)
class CurrentPassage:
    """The resource holding an occurrence's words and its current location, when proved."""

    owner: ResourceRef
    quote: LocationQuote
    locator: dict[str, Any] | None


def canonical_source_quote[Q: LocationQuote](
    quote: Q, locator: dict[str, Any]
) -> tuple[Q, dict[str, Any]] | None:
    """Native text evidence selects literal words, excluding outer source whitespace.

    Canonical block separators have no native text token. Applying this rule before
    either port runs keeps canonical and rich quotes at the same exact coordinates.
    Internal whitespace, including poem line breaks, remains untouched.
    """
    if locator["type"] not in ("web_text_offsets", "epub_fragment_offsets", "x_capture_offsets"):
        return quote, locator
    exact = quote.exact.strip()
    if not exact:
        return None
    before = len(quote.exact) - len(quote.exact.lstrip())
    after = len(quote.exact.rstrip())
    prefix = ((quote.prefix or "") + quote.exact[:before])[-64:] or None
    suffix = (quote.exact[after:] + (quote.suffix or ""))[:64] or None
    fields: dict[str, Any] = {"exact": exact, "prefix": prefix, "suffix": suffix}
    if isinstance(quote, CapturedQuote):
        fields["excerpt"] = plain_excerpt(exact, prefix, suffix)
    return (
        quote.model_copy(update=fields),
        {
            **locator,
            "start_offset": locator["start_offset"] + before,
            "end_offset": locator["start_offset"] + after,
            "text_quote_selector": {"exact": exact, "prefix": prefix, "suffix": suffix},
        },
    )


def reading_owner_sql(candidates_sql: str) -> str:
    """Choose within the supplied audience: root, then smallest canonical extent, then id."""
    intervals = text_scope_rows_sql("SELECT nexus_owner_candidate.reading_media_id AS media_id")
    return f"""
        SELECT nexus_owner_candidate.reading_media_id FROM ({candidates_sql}) nexus_owner_candidate
        LEFT JOIN media_parts nexus_owner_part ON nexus_owner_part.media_id=nexus_owner_candidate.reading_media_id
        CROSS JOIN LATERAL (
            SELECT CASE WHEN nexus_owner_part.media_id IS NULL THEN 0 ELSE (
                SELECT COALESCE(sum(nexus_owner_bound.end_offset-nexus_owner_bound.start_offset),0) FROM ({intervals}) nexus_owner_bound
            ) END AS codepoints
        ) nexus_owner_extent
        ORDER BY (nexus_owner_part.media_id IS NULL) DESC,nexus_owner_extent.codepoints,nexus_owner_candidate.reading_media_id LIMIT 1
    """


def passage_owner_sql(
    admitted_sql: str, *, source: str, fragment: str, start: str, end: str
) -> str:
    """Setwise main-body admission inside the requested identities.

    Full reading evidence, including permitted notes, uses ``scoped_media_passage``.
    """
    scopes = text_scope_rows_sql(admitted_sql)
    candidates = f"""
        SELECT DISTINCT nexus_owner_bound.reading_media_id FROM ({scopes}) nexus_owner_bound
        WHERE nexus_owner_bound.source_media_id={source} AND nexus_owner_bound.fragment_id={fragment}
          AND {start} < {end} AND nexus_owner_bound.start_offset<={start} AND nexus_owner_bound.end_offset>={end}
        UNION
        SELECT nexus_owner_admitted.media_id FROM ({admitted_sql}) nexus_owner_admitted JOIN media nexus_owner_source_kind ON nexus_owner_source_kind.id=nexus_owner_admitted.media_id
        WHERE nexus_owner_admitted.media_id={source} AND {fragment} IS NULL
          AND nexus_owner_source_kind.kind NOT IN ('epub','web_article','text_part')
    """
    return reading_owner_sql(candidates)


@dataclass(frozen=True, slots=True)
class ScopedMediaPassage(CurrentPassage):
    excerpt_scope: dict[str, Any] | None = None
    incomplete_tables: tuple[tuple[int, int], ...] = ()


@dataclass(frozen=True, slots=True)
class MediaPassageContext:
    source_media_id: UUID
    quote: LocationQuote
    locator: dict[str, Any] | None
    reading_media_id: UUID | None = None
    apparatus_item_id: UUID | None = None
    capture_generation: int | None = None


@dataclass(frozen=True, slots=True)
class _PassageScopeReads:
    media: Mapping[UUID, tuple[str, UUID, str]]
    candidates: Mapping[UUID, tuple[UUID, ...]]
    words: Mapping[tuple[UUID, UUID], str]
    priority: Mapping[UUID, int]
    apparatus: Mapping[UUID, frozenset[UUID]]
    sources: locator_resolver.PassageSourceReads
    identities: Mapping[UUID, str]
    partial_tables: Mapping[tuple[UUID, UUID], tuple[tuple[int, int], ...]]
    context_sources: dict[tuple[UUID, int, int], Sources] = field(default_factory=dict)

    def readings(self, source: UUID, reading: UUID | None) -> list[UUID]:
        return [id for id in self.candidates.get(source, ()) if reading is None or id == reading]

    def preferred(self, ids: Sequence[UUID]) -> UUID | None:
        return min(ids, key=lambda id: self.priority[id], default=None)


def _scope_words(
    db: Session, sources: Sequence[UUID], fragments: Sequence[UUID]
) -> dict[tuple[UUID, UUID], str]:
    """Only the raw fragments required to bound the requested locators."""
    if not sources or not fragments:
        return {}
    return {
        (row.media_id, row.id): row.canonical_text
        for row in db.execute(
            text(
                "SELECT id,media_id,canonical_text FROM fragments "
                "WHERE media_id=ANY(:sources) AND id=ANY(:fragments)"
            ),
            {"sources": list(sources), "fragments": list(fragments)},
        )
    }


def _partial_table_reads(
    db: Session, readings: Sequence[UUID], fragments: Sequence[UUID]
) -> dict[tuple[UUID, UUID], tuple[tuple[int, int], ...]]:
    from nexus.services.media_text_scope import incomplete_table_rows_sql

    result: dict[tuple[UUID, UUID], list[tuple[int, int]]] = {}
    if not fragments or not readings:
        return {}
    for row in db.execute(
        text(
            f"SELECT * FROM ({incomplete_table_rows_sql('SELECT unnest(CAST(:readings AS uuid[])) AS media_id')}) cuts WHERE fragment_id=ANY(:fragments)"
        ),
        {"readings": list(readings), "fragments": list(fragments)},
    ):
        result.setdefault((row.reading_media_id, row.fragment_id), []).append(
            (row.start_offset, row.end_offset)
        )
    return {key: tuple(intervals) for key, intervals in result.items()}


def _scope_source_reads(
    db: Session,
    *,
    viewer_id: UUID,
    contexts: Sequence[tuple[UUID, UUID | None]],
    admitted_reading_media_ids: Sequence[UUID] | None,
    fragment_ids: Sequence[UUID],
    source_reads: locator_resolver.PassageSourceReads | None = None,
) -> _PassageScopeReads:
    """One stage's complete scope inputs, shared by every occurrence in its snapshot.

    Audience, canonical intervals and permitted apparatus use their existing SQL
    owners. Singular passage reads retain their ordinary reader validation.
    """
    source_ids = list({source for source, _ in contexts})
    if not source_ids:
        return _PassageScopeReads(
            {}, {}, {}, {}, {}, locator_resolver.read_passage_sources(db, []), {}, {}
        )
    media = (
        {
            row.id: (row.kind, row.source_id, row.source_kind)
            for row in db.execute(
                text("""
                SELECT media.id,media.kind,COALESCE(part.source_media_id,media.id) AS source_id,
                       source.kind AS source_kind
                FROM media LEFT JOIN media_parts part ON part.media_id=media.id
                JOIN media source ON source.id=COALESCE(part.source_media_id,media.id)
                WHERE media.id=ANY(:ids)
            """),
                {"ids": source_ids},
            )
        }
        if source_ids
        else {}
    )
    canonical_ids = list({source for _, source, _ in media.values()})
    candidates: dict[UUID, list[UUID]] = {}
    for source, reading in db.execute(
        text(f"""
            SELECT COALESCE(part.source_media_id,m.id),m.id
            FROM ({requested_media_ids_cte_sql()}) audience
            JOIN media m ON m.id=audience.media_id
            LEFT JOIN media_parts part ON part.media_id=m.id
            WHERE COALESCE(part.source_media_id,m.id)=ANY(:ids)
              AND (CAST(:admitted AS uuid[]) IS NULL OR m.id=ANY(CAST(:admitted AS uuid[])))
        """),
        {
            "viewer_id": viewer_id,
            "ids": canonical_ids,
            "admitted": None
            if admitted_reading_media_ids is None
            else list(admitted_reading_media_ids),
        },
    ):
        candidates.setdefault(source, []).append(reading)
    owners = list({id for ids in candidates.values() for id in ids})
    piece_owners = list(set(owners) - set(canonical_ids))
    # Roots win directly. Only pieces need measured extents and apparatus membership.
    scopes = text_scope_rows_sql("SELECT unnest(CAST(:pieces AS uuid[])) AS media_id")
    priority = (
        {
            row.id: index
            for index, row in enumerate(
                db.execute(
                    text(f"""
                SELECT m.id FROM media m LEFT JOIN media_parts p ON p.media_id=m.id
                LEFT JOIN ({scopes}) bound ON bound.reading_media_id=m.id
                WHERE m.id=ANY(:ids)
                GROUP BY m.id,p.media_id
                ORDER BY (p.media_id IS NULL) DESC,COALESCE(sum(bound.end_offset-bound.start_offset),0),m.id
            """),
                    {"ids": owners, "pieces": piece_owners},
                )
            )
        }
        if piece_owners
        else {id: index for index, id in enumerate(sorted(owners))}
    )
    apparatus: dict[UUID, set[UUID]] = {}
    if piece_owners:
        for owner, item in db.execute(
            text(apparatus_scope_rows_sql("SELECT unnest(CAST(:ids AS uuid[])) AS media_id")),
            {"ids": piece_owners},
        ):
            apparatus.setdefault(owner, set()).add(item)
    words = _scope_words(db, canonical_ids, fragment_ids)
    # Piece text reads retain the reader's publication/required-note validation.
    # Whole sources need only the fragment/interval facts already read above.
    pieces: set[UUID] = set()
    for source, reading in set(contexts):
        metadata = media.get(source)
        if metadata is None:
            continue
        kind, canonical, _ = metadata
        if kind == "text_part":
            pieces.add(source)
            if reading is None and admitted_reading_media_ids is None:
                reading = source
        eligible = [id for id in candidates.get(canonical, []) if reading is None or id == reading]
        if canonical not in eligible:
            pieces.update(eligible)
    sources = (
        source_reads
        if source_reads is not None
        else locator_resolver.read_passage_sources(db, [("media", id) for id in pieces])
    )
    partial_tables = _partial_table_reads(db, list(pieces), fragment_ids)
    return _PassageScopeReads(
        media,
        {source: tuple(ids) for source, ids in candidates.items()},
        words,
        priority,
        {owner: frozenset(ids) for owner, ids in apparatus.items()},
        sources,
        source_identities(db, list(set(canonical_ids + owners))),
        partial_tables,
    )


def scoped_media_passages(
    db: Session,
    *,
    viewer_id: UUID,
    passages: Sequence[MediaPassageContext],
    admitted_reading_media_ids: Sequence[UUID] | None = None,
    source_reads: locator_resolver.PassageSourceReads | None = None,
) -> list[ScopedMediaPassage | None]:
    """Place ordered occurrences through one snapshot's canonical scope proofs.

    Duplicate refs and distinct reading contexts retain separate outputs. A supplied
    source batch must cover the eligible pieces in this snapshot; missing proofs
    stay missing. It supplies text dependencies, never reading authority.
    """
    if not passages:
        return []
    if admitted_reading_media_ids is not None and not admitted_reading_media_ids:
        return [None] * len(passages)
    reads = _scope_source_reads(
        db,
        viewer_id=viewer_id,
        contexts=[(p.source_media_id, p.reading_media_id) for p in passages],
        admitted_reading_media_ids=admitted_reading_media_ids,
        fragment_ids=[
            UUID(str(p.locator["fragment_id"]))
            for p in passages
            if p.locator is not None and p.locator.get("fragment_id") is not None
        ],
        source_reads=source_reads,
    )
    return [
        _resolve_scoped_media_passage(
            reads,
            source_media_id=p.source_media_id,
            quote=p.quote,
            locator=p.locator,
            reading_media_id=p.reading_media_id,
            apparatus_item_id=p.apparatus_item_id,
            admitted_reading_media_ids=admitted_reading_media_ids,
            capture_generation=p.capture_generation,
        )
        for p in passages
    ]


def scoped_media_passage(
    db: Session,
    *,
    viewer_id: UUID,
    source_media_id: UUID,
    quote: LocationQuote,
    locator: dict[str, Any] | None,
    reading_media_id: UUID | None = None,
    apparatus_item_id: UUID | None = None,
    admitted_reading_media_ids: Sequence[UUID] | None = None,
    source_reads: locator_resolver.PassageSourceReads | None = None,
    capture_generation: int | None = None,
) -> ScopedMediaPassage | None:
    return scoped_media_passages(
        db,
        viewer_id=viewer_id,
        passages=[
            MediaPassageContext(
                source_media_id,
                quote,
                locator,
                reading_media_id,
                apparatus_item_id,
                capture_generation,
            )
        ],
        admitted_reading_media_ids=admitted_reading_media_ids,
        source_reads=source_reads,
    )[0]


def _resolve_scoped_media_passage(
    reads: _PassageScopeReads,
    *,
    source_media_id: UUID,
    quote: LocationQuote,
    locator: dict[str, Any] | None,
    reading_media_id: UUID | None = None,
    apparatus_item_id: UUID | None = None,
    admitted_reading_media_ids: Sequence[UUID] | None = None,
    capture_generation: int | None = None,
    unplaced: bool = False,
) -> ScopedMediaPassage | None:
    """Resolve only from explicit snapshot proofs; no database reads or authority fallback."""
    metadata = reads.media.get(source_media_id)
    if metadata is None:
        return None
    kind, canonical, source_kind = metadata
    if kind == "text_part":
        if reading_media_id is None and admitted_reading_media_ids is None:
            reading_media_id = source_media_id
        source_media_id, kind = canonical, source_kind
    if kind not in ("epub", "web_article"):
        if (
            reading_media_id not in (None, source_media_id)
            or admitted_reading_media_ids is not None
            and source_media_id not in admitted_reading_media_ids
            or source_media_id not in reads.candidates.get(source_media_id, ())
        ):
            return None
        return ScopedMediaPassage(
            ResourceRef("media", source_media_id), quote, None if unplaced else locator
        )
    candidates = [
        id
        for id in reads.readings(source_media_id, reading_media_id)
        if admitted_reading_media_ids is None or id in admitted_reading_media_ids
    ]
    owner_id = None
    words: str | None = None
    if apparatus_item_id is not None:
        permitted = (
            [source_media_id]
            if source_media_id in candidates
            else [
                id for id in candidates if apparatus_item_id in reads.apparatus.get(id, frozenset())
            ]
        )
        owner_id = reads.preferred(permitted)
    elif locator is not None and locator.get("type") in (
        "web_text_offsets",
        "epub_fragment_offsets",
    ):
        fragment_id = UUID(str(locator["fragment_id"]))
        start, end = locator["start_offset"], locator["end_offset"]
        words = reads.words.get((source_media_id, fragment_id))
        if words is None or not 0 <= start < end <= len(words):
            return None
        if source_media_id in candidates:
            owner_id = source_media_id
        else:
            owner_id = reads.preferred(
                [
                    id
                    for id in candidates
                    if reads.sources.canonical_media.get(id) == source_media_id
                    and locator_resolver.admits_passage(reads.sources, id, fragment_id, start, end)
                ]
            )
    elif source_media_id in candidates:
        owner_id = source_media_id
    if owner_id is None:
        return None
    excerpt_scope: dict[str, Any] = (
        {"kind": "capture"} if owner_id == source_media_id else {"kind": "selection"}
    )
    if unplaced:
        if owner_id != source_media_id:
            quote = quote.model_copy(update={"prefix": None, "suffix": None})
        return ScopedMediaPassage(ResourceRef("media", owner_id), quote, None, excerpt_scope)
    incomplete_tables: tuple[tuple[int, int], ...] = ()
    if locator is not None and locator.get("type") in ("web_text_offsets", "epub_fragment_offsets"):
        fragment_id = UUID(str(locator["fragment_id"]))
        incomplete_tables = reads.partial_tables.get((owner_id, fragment_id), ())
        start, end = locator["start_offset"], locator["end_offset"]
        if words is None:
            words = reads.words.get((source_media_id, fragment_id))
        bounds = (0, len(words)) if owner_id == source_media_id and words is not None else None
        if owner_id != source_media_id:
            bounds = max(
                (
                    (left, right)
                    for id, left, right in reads.sources.ranges.get(owner_id, [])
                    if id == fragment_id and left <= start and end <= right
                ),
                key=lambda interval: interval[1] - interval[0],
                default=None,
            )
        extent = quote.excerpt.source_extent if isinstance(quote, CapturedQuote) else None
        proved = (
            extent is not None
            and capture_generation is not None
            and reads.identities.get(source_media_id) == f"g{capture_generation}"
            and extent.reading_ref in (f"media:{source_media_id}", f"media:{owner_id}")
            and extent.document_identity
            == reads.identities.get(assert_resource_ref(extent.reading_ref).id)
            and extent.fragment_id == str(fragment_id)
        )

        if (
            owner_id != source_media_id
            and isinstance(quote, CapturedQuote)
            and contains_table(quote.excerpt)
            and not proved
        ):
            return None
        if owner_id != source_media_id and proved and bounds is not None:
            excerpt_scope = {"kind": "interval", "start_offset": bounds[0], "end_offset": bounds[1]}
        prefix_limit = (
            len(quote.prefix or "")
            if owner_id == source_media_id
            else max(0, start - bounds[0])
            if proved and bounds is not None
            else 0
        )
        suffix_limit = (
            len(quote.suffix or "")
            if owner_id == source_media_id
            else max(0, bounds[1] - end)
            if proved and bounds is not None
            else 0
        )
        if isinstance(quote, CapturedQuote):
            quote = quote.model_copy(
                update={
                    "prefix": quote.prefix[-prefix_limit:]
                    if quote.prefix and prefix_limit
                    else None,
                    "suffix": quote.suffix[:suffix_limit]
                    if quote.suffix and suffix_limit
                    else None,
                }
            )
        else:
            # Current source matching evidence is not a historical capture. Its proved
            # publication supplies canonical affixes inside this exact reading.
            context = None
            if words is not None and bounds is not None:
                left, right = bounds
                key = (fragment_id, left, right)
                prepared = reads.context_sources.get(key)
                if prepared is None:
                    prepared = text_quote.OwnerSources.literal(words[left:right]).prepared
                    reads.context_sources[key] = prepared
                context = prepared.context(Span(fragment=0, start=start - left, end=end - left))
            quote = quote.model_copy(
                update={
                    "prefix": context.prefix if context else None,
                    "suffix": context.suffix if context else None,
                }
            )
        locator = {
            **locator,
            "media_id": str(source_media_id),
            "media_kind": kind,
            "text_quote_selector": {
                "exact": quote.exact,
                "prefix": quote.prefix or "",
                "suffix": quote.suffix or "",
            },
        }
    return ScopedMediaPassage(
        ResourceRef("media", owner_id), quote, locator, excerpt_scope, incomplete_tables
    )


def presentation_passages(
    db: Session,
    *,
    viewer_id: UUID,
    refs: Sequence[ResourceRef],
    reading_media_ids: Mapping[str, UUID] | None,
    include_excerpts: bool,
    include_apparatus_quote: bool = True,
) -> tuple[dict[str, CurrentPassage], dict[str, ScopedMediaPassage]]:
    """All proved placements for routing, and their reading-scoped media captures."""
    current = current_passages(
        db, viewer_id=viewer_id, refs=refs, reading_media_ids=reading_media_ids
    )
    media = media_passages(
        db,
        viewer_id=viewer_id,
        refs=refs,
        reading_media_ids=reading_media_ids,
        include_excerpts=include_excerpts,
        include_apparatus_quote=include_apparatus_quote,
        current_passage_reads=current,
    )
    return {
        uri: p for uri, p in current.items() if p.owner.scheme in ("note_block", "highlight")
    } | media, media


def media_passages(
    db: Session,
    *,
    viewer_id: UUID,
    refs: Sequence[ResourceRef],
    reading_media_ids: Mapping[str, UUID] | None = None,
    admitted_reading_media_ids: Sequence[UUID] | None = None,
    current_passage_reads: Mapping[str, CurrentPassage] | None = None,
    include_excerpts: bool = True,
    include_apparatus_quote: bool = True,
) -> dict[str, ScopedMediaPassage]:
    """Current canonical media refs, with one authorized bounded reading owner each.

    A supplied audience limits owner choice before quote resolution; ``None``
    keeps ordinary visibility, while an empty sequence admits no media passage.
    The per-ref reading map batches distinct occurrences with explicit contexts;
    a canonical ref has only one context per invocation. An absent map entry uses
    its authorized preferred owner. The map chooses within visibility and the
    separate admitted audience; it never grants authority.
    A composing caller may supply current passage proofs already read in this
    exact viewer, reading context and snapshot; those replace this stage's read.
    Activation-only consumers can omit apparatus quote text and affixes.
    """
    out: dict[str, ScopedMediaPassage] = {}
    reading_owners = reading_media_ids or {}
    if admitted_reading_media_ids is not None and not admitted_reading_media_ids:
        return out
    ids = {
        scheme: [ref.id for ref in refs if ref.scheme == scheme]
        for scheme in (
            "highlight",
            "fragment",
            "reader_apparatus_item",
            "passage_anchor",
            "content_chunk",
            "evidence_span",
        )
    }
    from nexus.services.x_source import readable_x_capture_ids_sql

    capture_rows = (
        db.execute(
            text(f"""
                WITH readable AS ({readable_x_capture_ids_sql()}), capture_candidates AS (
                    SELECT 'fragment' AS scheme,f.id,f.id AS fragment_id,f.x_post_capture_id AS capture_id,
                        f.canonical_text AS exact,''::text AS prefix,''::text AS suffix,NULL::text AS color,
                        0 AS lo,char_length(f.canonical_text) AS hi,
                        NULL::uuid AS highlight_author,NULL::jsonb AS passage_capture
                    FROM fragments f WHERE f.id=ANY(:fragments) AND f.x_post_capture_id IS NOT NULL
                    UNION ALL
                    SELECT 'highlight',h.id,f.id,f.x_post_capture_id,h.exact,h.prefix,h.suffix,h.color,
                        a.start_offset,a.end_offset,h.user_id,NULL::jsonb
                    FROM highlights h JOIN highlight_fragment_anchors a ON a.highlight_id=h.id
                    JOIN fragments f ON f.id=a.fragment_id
                    WHERE h.id=ANY(:highlights) AND f.x_post_capture_id IS NOT NULL
                      AND {highlight_visibility_sql("h")}
                    UNION ALL
                    SELECT 'passage_anchor',p.anchor_id::uuid,f.id,f.x_post_capture_id,
                        p.state #>> '{{capture,value,quote_exact}}',p.state->>'prefix',p.state->>'suffix',NULL::text,
                        (p.state #>> '{{capture,value,locator,start_offset}}')::integer,
                        (p.state #>> '{{capture,value,locator,end_offset}}')::integer,NULL::uuid,
                        CASE WHEN EXISTS (SELECT 1 FROM passage_anchors a
                            WHERE a.id=p.anchor_id::uuid AND a.id::text=p.anchor_id AND a.user_id=p.account_id)
                            THEN jsonb_build_object('value',p.state #> '{{capture,value}}') END
                    FROM authored_passages p JOIN fragments f ON p.state->>'source_ref'='fragment:'||f.id::text
                    WHERE p.account_id=:viewer_id AND p.anchor_id=ANY(CAST(:passages AS text[]))
                      AND p.state #>> '{{capture,value,locator,type}}'='x_capture_offsets'
                      AND p.state #>> '{{capture,value,locator,capture_id}}'=f.x_post_capture_id::text
                      AND p.state #>> '{{capture,value,locator,fragment_id}}'=f.id::text
                    UNION ALL
                    SELECT 'content_chunk',cc.id,f.id,f.x_post_capture_id,cc.chunk_text,
                        ''::text,''::text,NULL::text,
                        (cc.summary_locator->>'start_offset')::integer,(cc.summary_locator->>'end_offset')::integer,
                        NULL::uuid,NULL::jsonb
                    FROM content_chunks cc JOIN fragments f ON f.id=cc.owner_id AND cc.owner_kind='fragment'
                    JOIN content_index_states state ON state.owner_kind='fragment' AND state.owner_id=f.id
                        AND state.lexical_revision=state.revision
                    WHERE cc.id=ANY(:chunks) AND cc.summary_locator->>'type'='x_capture_offsets'
                      AND cc.summary_locator->>'capture_id'=f.x_post_capture_id::text
                      AND cc.summary_locator->>'fragment_id'=f.id::text
                    UNION ALL
                    SELECT 'evidence_span',es.id,f.id,f.x_post_capture_id,es.span_text,
                        COALESCE(es.selector #>> '{{text_quote,prefix}}',''),
                        COALESCE(es.selector #>> '{{text_quote,suffix}}',''),NULL::text,
                        (es.selector->>'start_offset')::integer,(es.selector->>'end_offset')::integer,
                        NULL::uuid,NULL::jsonb
                    FROM evidence_spans es JOIN fragments f ON f.id=es.owner_id AND es.owner_kind='fragment'
                    JOIN content_index_states state ON state.owner_kind='fragment' AND state.owner_id=f.id
                        AND state.lexical_revision=state.revision
                    WHERE es.id=ANY(:spans) AND es.selector->>'type'='x_capture_offsets'
                      AND es.selector->>'capture_id'=f.x_post_capture_id::text
                      AND es.selector->>'fragment_id'=f.id::text
                )
                SELECT scheme,capture_candidates.id,fragment_id,capture_candidates.capture_id,exact,prefix,suffix,color,lo,hi,
                    CASE WHEN scheme='highlight' AND lo>=0 AND lo<hi AND hi<=char_length(retained.canonical_text)
                        THEN substring(retained.canonical_text FROM lo+1 FOR hi-lo) END AS span_text,
                    CASE WHEN scheme='highlight' THEN (SELECT jsonb_build_object('value',r.state #> '{{selection,value}}')
                        FROM authored_resources r WHERE r.account_id=highlight_author
                          AND r.ref='highlight:'||capture_candidates.id::text AND r.state->>'kind'='highlight')
                    ELSE passage_capture END AS authored_capture
                FROM capture_candidates JOIN readable ON readable.capture_id=capture_candidates.capture_id
                JOIN fragments retained ON retained.id=capture_candidates.fragment_id
                WHERE (scheme='highlight' OR (
                    lo>=0 AND lo<hi AND hi<=char_length(retained.canonical_text)
                    AND substring(retained.canonical_text FROM lo+1 FOR hi-lo)=capture_candidates.exact
                ))
                  AND (CAST(:audience AS uuid[]) IS NULL OR EXISTS (
                    SELECT 1 FROM ({x_capture_scope_rows_sql("SELECT unnest(CAST(:audience AS uuid[])) AS media_id")}) audience_occurrence
                    WHERE audience_occurrence.capture_id=capture_candidates.capture_id
                  ))
                  AND (CAST(:owners AS jsonb)->>(capture_candidates.scheme||':'||capture_candidates.id::text) IS NULL OR EXISTS (
                    SELECT 1 FROM ({x_capture_scope_rows_sql("SELECT (CAST(:owners AS jsonb)->>(capture_candidates.scheme||':'||capture_candidates.id::text))::uuid AS media_id")}) occurrence
                    WHERE occurrence.capture_id=capture_candidates.capture_id
                ))
            """),
            {
                "viewer_id": viewer_id,
                "fragments": ids["fragment"],
                "highlights": ids["highlight"],
                "passages": [str(value) for value in ids["passage_anchor"]],
                "chunks": ids["content_chunk"],
                "spans": ids["evidence_span"],
                "owners": json.dumps(reading_owners, default=str),
                "audience": list(admitted_reading_media_ids)
                if admitted_reading_media_ids is not None
                else None,
            },
        ).mappings()
        if any(
            ids[scheme]
            for scheme in (
                "fragment",
                "highlight",
                "passage_anchor",
                "content_chunk",
                "evidence_span",
            )
        )
        else ()
    )
    for row in capture_rows:
        uri = f"{row['scheme']}:{row['id']}"
        fields = {
            "exact": row["exact"],
            "prefix": row["prefix"],
            "suffix": row["suffix"],
            "color": row["color"],
        }
        if row["scheme"] in ("highlight", "passage_anchor"):
            captured = row["authored_capture"]
            if captured is None:
                raise AssertionError(
                    "Canonical authored capture is missing"
                )  # justify-defect: authored x passages retain their immutable canonical capture.
            quote = CapturedQuote.model_validate(
                {**fields, "excerpt": captured["value"]["excerpt"]}
            )
        else:
            quote = LocationQuote.model_validate(fields)
        selector = {"exact": quote.exact, "prefix": quote.prefix, "suffix": quote.suffix}
        locator = {
            "type": "x_capture_offsets",
            "capture_id": str(row["capture_id"]),
            "fragment_id": str(row["fragment_id"]),
            "start_offset": row["lo"],
            "end_offset": row["hi"],
            "text_quote_selector": selector,
        }
        placed = row["scheme"] != "highlight" or (
            row["span_text"] is not None and text_quote.reads(row["span_text"], quote.exact)
        )
        out[uri] = ScopedMediaPassage(
            ResourceRef("fragment", row["fragment_id"]), quote, locator if placed else None
        )

    highlights = (
        {
            row.id: row.reading_media_ids
            for row in db.execute(
                text(f"""SELECT h.id,array_agg(reading.media_id) AS reading_media_ids
                    FROM highlights h
                    LEFT JOIN media_parts anchor_part ON anchor_part.media_id=h.anchor_media_id
                    JOIN (
                        SELECT requested.media_id,
                               COALESCE(reading_part.source_media_id,requested.media_id) AS source_media_id
                        FROM ({requested_media_ids_cte_sql()}) requested
                        LEFT JOIN media_parts reading_part ON reading_part.media_id=requested.media_id
                    ) reading
                      ON reading.source_media_id=COALESCE(anchor_part.source_media_id,h.anchor_media_id)
                        AND (reading.media_id=h.anchor_media_id
                          OR (h.anchor_kind='fragment_offsets'
                              AND {highlight_in_reading_scope_sql("h.id", "reading.media_id")}))
                    WHERE h.id=ANY(:ids) AND {highlight_visibility_sql("h")}
                      AND (CAST(:reading_owners AS jsonb)->>('highlight:' || h.id::text) IS NULL
                        OR reading.media_id=CAST(CAST(:reading_owners AS jsonb)->>('highlight:' || h.id::text) AS uuid))
                      AND (CAST(:audience AS uuid[]) IS NULL
                        OR reading.media_id=ANY(CAST(:audience AS uuid[])))
                    GROUP BY h.id"""),
                {
                    "ids": ids["highlight"],
                    "viewer_id": viewer_id,
                    "reading_owners": json.dumps(reading_owners, default=str),
                    "audience": list(admitted_reading_media_ids)
                    if admitted_reading_media_ids is not None
                    else None,
                },
            )
        }
        if ids["highlight"]
        else {}
    )
    highlight_rows = locator_resolver.read_highlight_reader_sources(
        db, highlight_ids=list(highlights)
    )
    captures = read_captures(
        db,
        [
            f"highlight:{id}"
            for id, row in highlight_rows.items()
            if include_excerpts
            or row.media_id not in highlights[id]
            or reading_owners.get(f"highlight:{id}") not in (None, row.media_id)
        ],
    )
    highlight_scopes = _scope_source_reads(
        db,
        viewer_id=viewer_id,
        contexts=[
            (row.media_id, reading_owners.get(f"highlight:{id}"))
            for id, row in highlight_rows.items()
        ],
        admitted_reading_media_ids=admitted_reading_media_ids,
        fragment_ids=[row.span[0] for row in highlight_rows.values() if row.span is not None],
    )
    for id, row in highlight_rows.items():
        fields = {
            "exact": row.exact,
            "prefix": row.prefix,
            "suffix": row.suffix,
            "color": row.color,
        }
        quote = (
            CapturedQuote.model_validate(
                {**fields, "excerpt": captures[f"highlight:{id}"]["capture"]["value"]["excerpt"]}
            )
            if f"highlight:{id}" in captures
            else LocationQuote.model_validate(fields)
        )
        raw = row.target.model_dump(mode="json") if row.target is not None else None
        locator = None
        if raw is not None:
            if raw["kind"] == "PdfPageGeometry":
                locator = {
                    "type": "pdf_page_geometry",
                    "media_id": str(row.media_id),
                    "page_number": raw["page_number"],
                    "quads": raw["quads"],
                    "exact": quote.exact,
                    "prefix": quote.prefix or "",
                    "suffix": quote.suffix or "",
                }
            elif raw["kind"] == "TranscriptTextOffsets" and raw["time_range"] is not None:
                locator = {
                    "type": "transcript_time_range",
                    "media_id": str(row.media_id),
                    "t_start_ms": raw["time_range"]["start_ms"],
                    "t_end_ms": raw["time_range"]["end_ms"],
                }
            else:
                locator = {
                    "type": "epub_fragment_offsets"
                    if row.media_kind == "epub"
                    else "web_text_offsets",
                    "media_id": str(row.media_id),
                    "media_kind": row.media_kind,
                    "fragment_id": raw["fragment_id"],
                    "start_offset": raw["start_offset"],
                    "end_offset": raw["end_offset"],
                }
        unplaced = raw is None
        if unplaced and row.span is not None:
            fragment_id, start, end = row.span
            words = highlight_scopes.words.get((row.media_id, fragment_id))
            if words is not None and 0 <= start < end <= len(words):
                locator = {
                    "type": "epub_fragment_offsets"
                    if row.media_kind == "epub"
                    else "web_text_offsets",
                    "fragment_id": str(fragment_id),
                    "start_offset": start,
                    "end_offset": end,
                }
        scoped = _resolve_scoped_media_passage(
            highlight_scopes,
            source_media_id=row.media_id,
            quote=quote,
            locator=locator,
            reading_media_id=reading_owners.get(f"highlight:{id}"),
            admitted_reading_media_ids=highlights[id],
            capture_generation=(
                captures.get(f"highlight:{id}", {})
                .get("capture", {})
                .get("value", {})
                .get("publication")
                or {}
            ).get("generation"),
            unplaced=unplaced,
        )
        if scoped is not None:
            if scoped.owner.id == row.media_id:
                locator = scoped.locator
                if locator is not None:
                    locator = {
                        **locator,
                        "text_quote_selector": {
                            "exact": quote.exact,
                            "prefix": quote.prefix or "",
                            "suffix": quote.suffix or "",
                        },
                    }
                scoped = ScopedMediaPassage(
                    scoped.owner, scoped.quote, locator, scoped.excerpt_scope
                )
            out[f"highlight:{id}"] = scoped
    fragments = (
        list(
            db.execute(
                text(
                    "SELECT f.id,f.media_id,f.canonical_text,f.t_start_ms,f.t_end_ms,m.kind FROM fragments f JOIN media m ON m.id=f.media_id WHERE f.id=ANY(:ids)"
                ),
                {"ids": ids["fragment"]},
            )
        )
        if ids["fragment"]
        else []
    )
    apparatus = (
        list(
            db.execute(
                text("""
                    SELECT item.id, item.media_id,
                           CASE WHEN :include_apparatus_quote THEN item.body_text END AS body_text,
                           item.label, item.locator
                    FROM reader_apparatus_items item
                    JOIN reader_apparatus_states state ON state.id=item.state_id
                    WHERE item.id=ANY(:ids) AND state.status IN ('ready','partial')
                """),
                {
                    "ids": ids["reader_apparatus_item"],
                    "include_apparatus_quote": include_apparatus_quote,
                },
            )
        )
        if ids["reader_apparatus_item"]
        else []
    )
    scope_sources = _scope_source_reads(
        db,
        viewer_id=viewer_id,
        contexts=[(row.media_id, reading_owners.get(f"fragment:{row.id}")) for row in fragments]
        + [
            (row.media_id, reading_owners.get(f"reader_apparatus_item:{row.id}"))
            for row in apparatus
        ],
        admitted_reading_media_ids=admitted_reading_media_ids,
        fragment_ids=[row.id for row in fragments]
        + [
            UUID(str(row.locator["fragment_id"]))
            for row in apparatus
            if include_apparatus_quote
            and row.locator is not None
            and row.locator.get("fragment_id") is not None
        ],
    )
    for row in fragments:
        quote = LocationQuote(exact=row.canonical_text, prefix=None, suffix=None, color=None)
        locator = None
        if (
            row.kind in ("video", "podcast_episode")
            and row.t_start_ms is not None
            and row.t_end_ms is not None
        ):
            locator = {
                "type": "transcript_time_range",
                "media_id": str(row.media_id),
                "t_start_ms": row.t_start_ms,
                "t_end_ms": row.t_end_ms,
            }
        elif row.canonical_text:
            locator = {
                "type": "epub_fragment_offsets" if row.kind == "epub" else "web_text_offsets",
                "media_id": str(row.media_id),
                "media_kind": row.kind,
                "fragment_id": str(row.id),
                "start_offset": 0,
                "end_offset": len(row.canonical_text),
            }
        scoped = _resolve_scoped_media_passage(
            scope_sources,
            source_media_id=row.media_id,
            quote=quote,
            locator=locator,
            reading_media_id=reading_owners.get(f"fragment:{row.id}"),
            admitted_reading_media_ids=admitted_reading_media_ids,
        )
        if scoped is not None:
            out[f"fragment:{row.id}"] = scoped
    for row in apparatus:
        scoped = _resolve_scoped_media_passage(
            scope_sources,
            source_media_id=row.media_id,
            quote=LocationQuote(
                exact=row.body_text or row.label or "", prefix=None, suffix=None, color=None
            ),
            locator=row.locator,
            reading_media_id=reading_owners.get(f"reader_apparatus_item:{row.id}"),
            apparatus_item_id=row.id,
            admitted_reading_media_ids=admitted_reading_media_ids,
        )
        if scoped is not None:
            out[f"reader_apparatus_item:{row.id}"] = scoped
    anchors = (
        list(
            db.execute(
                text(
                    "SELECT a.id,a.owner_scheme,a.owner_id,a.selector,p.state #>> '{capture,value,quote_exact}' AS quote_exact FROM passage_anchors a JOIN authored_passages p ON p.account_id=a.user_id AND p.anchor_id=a.id::text WHERE a.id=ANY(:ids) AND a.user_id=:viewer_id AND a.owner_scheme='media'"
                ),
                {"ids": ids["passage_anchor"], "viewer_id": viewer_id},
            )
        )
        if ids["passage_anchor"]
        else []
    )
    anchor_scopes = _scope_source_reads(
        db,
        viewer_id=viewer_id,
        contexts=[
            (row.owner_id, reading_owners.get(f"passage_anchor:{row.id}")) for row in anchors
        ],
        admitted_reading_media_ids=admitted_reading_media_ids,
        fragment_ids=[],
    )
    captures.update(
        read_captures(
            db,
            [
                f"passage_anchor:{row.id}"
                for row in anchors
                if include_excerpts
                or row.owner_id not in anchor_scopes.candidates.get(row.owner_id, ())
                or reading_owners.get(f"passage_anchor:{row.id}") not in (None, row.owner_id)
            ],
        )
    )
    anchor_owners: dict[UUID, list[ResourceRef]] = {}
    for row in anchors:
        requested = reading_owners.get(f"passage_anchor:{row.id}")
        owners = [ResourceRef("media", requested or row.owner_id)]
        if admitted_reading_media_ids is not None:
            metadata = anchor_scopes.media.get(row.owner_id)
            owners = (
                []
                if metadata is None
                else [
                    ResourceRef("media", id)
                    for id in anchor_scopes.readings(metadata[1], requested)
                ]
            )
        anchor_owners[row.id] = owners
    anchor_sources = locator_resolver.read_passage_sources(
        db,
        list({(owner.scheme, owner.id) for owners in anchor_owners.values() for owner in owners}),
        viewer_id=viewer_id,
    )
    located_anchors: list[
        tuple[Any, LocationQuote, UUID | None, list[tuple[ResourceRef, dict[str, Any] | None]]]
    ] = []
    needed_fragments: set[UUID] = set()
    for row in anchors:
        words = row.selector["quote"]
        fields = {
            "exact": row.quote_exact,
            "prefix": words.get("prefix"),
            "suffix": words.get("suffix"),
            "color": None,
        }
        quote = (
            CapturedQuote(
                excerpt=captures[f"passage_anchor:{row.id}"]["capture"]["value"]["excerpt"],
                **fields,
            )
            if f"passage_anchor:{row.id}" in captures
            else LocationQuote.model_validate(fields)
        )
        located = []
        for owner in anchor_owners[row.id]:
            locator = resolve_quote(
                db, owner, quote, row.selector.get("locator_hint"), anchor_sources
            )
            if (
                admitted_reading_media_ids is not None
                and locator is None
                and anchor_sources.canonical_media.get(owner.id, owner.id) != owner.id
            ):
                continue
            located.append((owner, locator))
            if locator is not None and locator.get("fragment_id") is not None:
                needed_fragments.add(UUID(str(locator["fragment_id"])))
        located_anchors.append(
            (row, quote, reading_owners.get(f"passage_anchor:{row.id}"), located)
        )
    anchor_scopes = replace(
        anchor_scopes,
        partial_tables=_partial_table_reads(
            db, list(anchor_scopes.sources.canonical_media), list(needed_fragments)
        ),
        words=_scope_words(
            db,
            list({source for _, source, _ in anchor_scopes.media.values()}),
            list(needed_fragments),
        ),
    )
    for row, quote, requested_reading, located in located_anchors:
        proved: dict[UUID, ScopedMediaPassage] = {}
        for owner, locator in located:
            scoped = _resolve_scoped_media_passage(
                anchor_scopes,
                source_media_id=row.owner_id,
                quote=quote,
                locator=locator,
                reading_media_id=owner.id
                if admitted_reading_media_ids is not None
                else requested_reading,
                admitted_reading_media_ids=admitted_reading_media_ids,
                capture_generation=(
                    captures.get(f"passage_anchor:{row.id}", {})
                    .get("capture", {})
                    .get("value", {})
                    .get("publication")
                    or {}
                ).get("generation"),
            )
            if scoped is not None:
                proved[scoped.owner.id] = scoped
        chosen = anchor_scopes.preferred(list(proved))
        if chosen is not None:
            out[f"passage_anchor:{row.id}"] = proved[chosen]
    current = (
        current_passage_reads
        if current_passage_reads is not None
        else current_passages(
            db,
            viewer_id=viewer_id,
            refs=refs,
            reading_media_ids=reading_media_ids,
            admitted_reading_media_ids=admitted_reading_media_ids,
        )
    )
    for uri, passage in current.items():
        if passage.owner.scheme == "media":
            out[uri] = ScopedMediaPassage(passage.owner, passage.quote, passage.locator)
    # Authored captures are already validated. Clip only scoped readings, retaining
    # any table-cut rejection obligation even when the capture itself is unchanged.
    subjects = [
        uri
        for uri, passage in out.items()
        if isinstance(passage.quote, CapturedQuote)
        and (
            passage.excerpt_scope is not None
            and passage.excerpt_scope["kind"] != "capture"
            or passage.incomplete_tables
        )
    ]
    scoped_excerpts = scope_excerpts(
        [
            {
                "excerpt": quote.excerpt.model_dump(mode="json"),
                "scope": out[uri].excerpt_scope or {"kind": "capture"},
            }
            for uri in subjects
            if isinstance((quote := out[uri].quote), CapturedQuote)
        ],
        incomplete_tables=[out[uri].incomplete_tables for uri in subjects],
        run=session_runner(db),
    )
    for uri, frozen in zip(subjects, scoped_excerpts, strict=True):
        if frozen is None:
            del out[uri]
        else:
            passage = out[uri]
            out[uri] = replace(passage, quote=passage.quote.model_copy(update={"excerpt": frozen}))
    return out


def source_identities(db: Session, media_ids: Sequence[UUID]) -> dict[UUID, str]:
    """A media's publication identity: its reader generation, else a transcript's unit
    identity; a document without a publication has none."""
    if not media_ids:
        return {}
    rows = db.execute(
        text("""
        SELECT m.id, CASE WHEN r.generation IS NOT NULL THEN 'g' || r.generation::text
          ELSE 't' || left(encode(sha256(convert_to(COALESCE((
            SELECT string_agg(f.id::text,E'\n' ORDER BY f.t_start_ms NULLS LAST,f.idx)
            FROM fragments f WHERE f.media_id=m.id
          ),''),'UTF8')),'hex'),24) END AS identity
        FROM media m LEFT JOIN reader_publications r ON r.media_id = m.id
        WHERE m.id = ANY(:ids)
          AND (r.generation IS NOT NULL OR m.kind IN ('podcast_episode','video'))
        """),
        {"ids": list(media_ids)},
    )
    # The transcript digest is reader_document.transcript_identity's exact UTF-8
    # encoding. Only the digest crosses this boundary, never the complete unit list.
    return {row.id: row.identity for row in rows}


@dataclass(frozen=True, slots=True)
class LocationReads:
    """What ``current_locator`` reads; ``changed``: media whose publication moved meanwhile."""

    changed: set[UUID]
    identities: dict[UUID, str]
    fragments: list[Any]
    pdfs: dict[UUID, tuple[int | None, text_quote.OwnerSources | None]]
    pages: list[Any]
    notes: dict[UUID, text_quote.OwnerSources]
    annotations: dict[UUID, text_quote.OwnerSources]
    messages: dict[UUID, Any]
    passages: locator_resolver.PassageSourceReads


def location_reads(
    db: Session, viewer_id: UUID, targets: Sequence[CapturedPassageTarget]
) -> LocationReads:
    """What ``current_locator`` reads for ``targets``, one batch per kind, between two
    identity reads: a publication that moves in between reads as changed."""
    owners = [assert_resource_ref(target.owner_ref) for target in targets]
    locators = [target.locator for target in targets]
    media_ids = list({ref.id for ref in owners if ref.scheme == "media"})
    before = source_identities(db, media_ids)
    passages = locator_resolver.read_passage_sources(
        db,
        [
            ("media", id)
            for id in db.scalars(
                text("SELECT id FROM media WHERE id=ANY(:ids) AND kind='text_part'"),
                {"ids": media_ids},
            )
        ]
        if media_ids
        else [],
    )
    fragment_ids = list(
        {
            UUID(str(locator.fragment_id))
            for locator in locators
            if isinstance(
                locator, (WebTextOffsetsLocator, EpubFragmentOffsetsLocator, XCaptureOffsetsLocator)
            )
        }
    )
    timed_ids = list(
        {
            UUID(str(locator.media_id))
            for locator in locators
            if isinstance(locator, (TranscriptTimeRangeLocator, PlaybackTimeRangeLocator))
        }
    )
    pdf_ids = list(
        {
            UUID(str(locator.media_id))
            for locator in locators
            if isinstance(locator, (PdfPageGeometryLocator, PdfPageLocator))
        }
    )
    message_ids = list(
        {UUID(str(locator.message_id)) for locator in locators if locator.type == "message_offsets"}
    )
    note_ids = list({ref.id for ref in owners if ref.scheme == "note_block"})
    from nexus.services.x_source import readable_x_capture_ids_sql

    fragments = (
        list(
            db.execute(
                text(f"""SELECT id, media_id, x_post_capture_id, canonical_text, t_start_ms, t_end_ms FROM fragments
                    WHERE (id = ANY(:ids) OR media_id = ANY(:timed))
                      AND (x_post_capture_id IS NULL OR x_post_capture_id IN ({readable_x_capture_ids_sql()}))
                    ORDER BY t_start_ms NULLS LAST, idx"""),
                {
                    "ids": fragment_ids,
                    "timed": timed_ids,
                    "viewer_id": viewer_id,
                },
            ).mappings()
        )
        if fragment_ids or timed_ids
        else []
    )
    relocation_ids = [
        owner.id
        for owner, target in zip(owners, targets, strict=True)
        if isinstance(target.locator, (PdfPageGeometryLocator, PdfPageLocator))
        and (target.source_identity is None or target.source_identity != before.get(owner.id))
    ]
    pdfs = (
        {
            row.id: (
                row.page_count,
                text_quote.OwnerSources.literal(row.plain_text) if row.plain_text else None,
            )
            for row in db.execute(
                text(
                    "SELECT id, page_count, CASE WHEN id=ANY(:relocate) THEN plain_text END AS plain_text FROM media WHERE id = ANY(:ids)"
                ),
                {"ids": pdf_ids, "relocate": relocation_ids},
            )
        }
        if pdf_ids
        else {}
    )
    pages = (
        list(
            db.execute(
                text(
                    "SELECT media_id, page_number, start_offset, end_offset"
                    " FROM pdf_page_text_spans WHERE media_id = ANY(:ids)"
                ),
                {"ids": pdf_ids},
            ).mappings()
        )
        if pdf_ids
        else []
    )
    from nexus.services.note_bodies import read_notes

    notes = {
        id_: text_quote.OwnerSources.literal(row.body_text)
        for id_, row in read_notes(db, viewer_id=viewer_id, note_ids=note_ids).items()
    }
    from nexus.services.highlights import read_highlight_annotations

    annotations = {
        id_: text_quote.OwnerSources.literal(row.body_text)
        for id_, row in read_highlight_annotations(
            db,
            viewer_id=viewer_id,
            highlight_ids=[ref.id for ref in owners if ref.scheme == "highlight"],
        ).items()
    }

    messages = (
        {
            row.id: row
            for row in db.execute(
                text("SELECT id, content FROM messages WHERE id = ANY(:ids)"),
                {"ids": message_ids},
            )
        }
        if message_ids
        else {}
    )
    after = source_identities(db, media_ids)
    return LocationReads(
        changed={id_ for id_ in media_ids if before.get(id_) != after.get(id_)},
        identities=after,
        fragments=fragments,
        pdfs=pdfs,
        pages=pages,
        notes=notes,
        annotations=annotations,
        messages=messages,
        passages=passages,
    )


def _normal(words: str) -> str:
    return normalize(words).text


def _with_words(raw: dict[str, Any], words: str) -> dict[str, Any]:
    return {
        **raw,
        "text_quote_selector": {**(raw.get("text_quote_selector") or {}), "exact": words},
    }


def current_locator(
    target: CapturedPassageTarget, quote: LocationQuote | None, reads: LocationReads
) -> dict[str, Any] | None:
    """The target's locator if it still names the same normalized words now (I7): text
    offsets by their words (an X post by a unique requote); a note only by a unique
    requote, since merged edits move its offsets; a message whole only; pdf boxes by
    publication identity, else a unique quote recovers the page; a time range by identity
    or exact unit bounds and words. ``None`` otherwise."""
    raw = target.locator.model_dump(mode="json")
    owner = assert_resource_ref(target.owner_ref)
    kind = raw["type"]
    selector = raw.get("text_quote_selector") or {}
    exact = selector.get("exact")
    if kind not in _OFFSET_WORDS:
        exact = exact or (quote.exact if quote else None)
    prefix = selector.get("prefix") or (quote.prefix if quote else None) or ""
    suffix = selector.get("suffix") or (quote.suffix if quote else None) or ""
    if owner.id in reads.changed:
        return None
    if kind == "x_capture_offsets":
        exact = exact or (quote.exact if quote else None)
        fragment = next(
            (
                f
                for f in reads.fragments
                if str(f["id"]) == raw["fragment_id"]
                and str(f["x_post_capture_id"]) == raw["capture_id"]
            ),
            None,
        )
        if (
            fragment is None
            or owner.scheme != "fragment"
            or str(owner.id) != raw["fragment_id"]
            or exact is None
        ):
            return None
        start, end = raw["start_offset"], raw["end_offset"]
        if (
            not 0 <= start < end <= len(fragment["canonical_text"])
            or fragment["canonical_text"][start:end] != exact
            or (quote is not None and quote.exact != exact)
        ):
            return None
        return raw
    if kind in ("web_text_offsets", "epub_fragment_offsets"):
        fragment = next(
            (
                f
                for f in reads.fragments
                if str(f["id"]) == raw["fragment_id"]
                and f["media_id"] == reads.passages.canonical_media.get(owner.id, owner.id)
            ),
            None,
        )
        if fragment is None or exact is None:
            return None
        start, end = raw["start_offset"], raw["end_offset"]
        words = fragment["canonical_text"][start:end]
        if owner.id in reads.passages.canonical_media and not locator_resolver.admits_passage(
            reads.passages, owner.id, fragment["id"], start, end
        ):
            return None
        if not 0 <= start < end <= len(fragment["canonical_text"]) or not text_quote.reads(
            words, exact
        ):
            return None
        return _with_words(raw, words)
    if kind == "highlight_annotation_offsets":
        sources = reads.annotations.get(owner.id)
        if (
            owner.scheme != "highlight"
            or target.field != "annotation"
            or str(owner.id) != raw["highlight_id"]
            or sources is None
            or exact is None
        ):
            return None
        words = sources.entries[0].words
        digest = hashlib.sha256(words.encode("utf-8")).hexdigest()
        start, end = raw["start_offset"], raw["end_offset"]
        if (
            raw["body_sha256"] == digest
            and 0 <= start < end <= len(words)
            and words[start:end] == exact
        ):
            return raw
        span = text_quote.place(
            sources,
            exact=exact,
            prefix=prefix,
            suffix=suffix,
            hint=(None, start, end),
        ).span
        if span is None:
            return None
        return _with_words(
            {
                **raw,
                "start_offset": span.start,
                "end_offset": span.end,
                "body_sha256": digest,
            },
            words[span.start : span.end],
        )
    if kind == "note_block_offsets":
        sources = reads.notes.get(owner.id)
        if sources is None or exact is None:
            return None
        span = text_quote.place(
            sources,
            exact=exact,
            prefix=prefix,
            suffix=suffix,
            hint=(None, raw["start_offset"], raw["end_offset"]),
        ).span
        if span is None:
            return None
        located = {
            **raw,
            "start_offset": span.start,
            "end_offset": span.end,
            "body_version": None,
        }
        return _with_words(located, sources.entries[0].words[span.start : span.end])
    if kind == "message_offsets":
        message = reads.messages.get(UUID(raw["message_id"]))
        if (
            message is None
            or owner != ResourceRef("message", message.id)
            or exact is None
            or raw["start_offset"] != 0
            or raw["end_offset"] != len(message.content)
            or not text_quote.reads(message.content, exact)
        ):
            return None
        return _with_words(raw, message.content)
    identity = reads.identities.get(owner.id)
    if kind in ("pdf_page_geometry", "pdf_page"):
        media = reads.pdfs.get(owner.id)
        if media is None:
            return None
        page_count, sources = media
        if (
            target.source_identity is not None
            and identity == target.source_identity
            and page_count
            and raw["page_number"] <= page_count
        ):
            return raw
        if not exact or sources is None:
            return None
        # Historical geometry has no publication proof: a unique current quote can recover
        # its page, never the old boxes.
        span = text_quote.place(
            sources,
            exact=exact,
            prefix=prefix,
            suffix=suffix,
        ).span
        if span is None:
            return None
        pages = [
            page
            for page in reads.pages
            if page["media_id"] == owner.id
            and page["start_offset"] <= span.start < page["end_offset"]
            and span.end <= page["end_offset"]
        ]
        if len(pages) != 1:
            return None
        return {
            "type": "pdf_page",
            "media_id": str(owner.id),
            "page_number": pages[0]["page_number"],
        }
    if kind in TIMED_KINDS:
        units = [
            f
            for f in reads.fragments
            if f["media_id"] == owner.id
            and f["t_start_ms"] is not None
            and f["t_end_ms"] is not None
            and f["t_end_ms"] > raw["t_start_ms"]
            and f["t_start_ms"] < raw["t_end_ms"]
        ]
        words = "\n".join(f["canonical_text"] for f in units)
        proven = (target.source_identity is not None and identity == target.source_identity) or (
            bool(units)
            and units[0]["t_start_ms"] == raw["t_start_ms"]
            and units[-1]["t_end_ms"] == raw["t_end_ms"]
            and exact is not None
            and text_quote.reads(words, exact)
        )
        if not proven:
            return None
        return _with_words(raw, words) if kind == "transcript_time_range" and units else raw
    return raw if kind == "external_url" else None


def resolve_quote(
    db: Session,
    owner: ResourceRef,
    quote: LocationQuote,
    hint: dict[str, Any] | None,
    source_reads: locator_resolver.PassageSourceReads | None = None,
) -> dict[str, Any] | None:
    """Where ``quote`` occurs uniquely in its owner now, as a locator; ``None`` otherwise.
    A list read passes one ``source_reads`` batch for all its owners."""
    reads = source_reads or locator_resolver.read_passage_sources(db, [(owner.scheme, owner.id)])
    found = locator_resolver.resolve_passage_selector(
        db,
        owner_scheme=owner.scheme,
        owner_id=owner.id,
        exact=_normal(quote.exact),
        prefix=_normal(quote.prefix or ""),
        suffix=_normal(quote.suffix or ""),
        locator_hint=hint,
        source_reads=reads,
    ).locator
    if found is None:
        return None
    selector = {"exact": quote.exact, "prefix": quote.prefix or "", "suffix": quote.suffix or ""}
    if owner.scheme == "highlight":
        return {
            "type": "highlight_annotation_offsets",
            "highlight_id": str(owner.id),
            "start_offset": found["start_offset"],
            "end_offset": found["end_offset"],
            "text_quote_selector": selector,
            "body_sha256": found["body_sha256"],
        }
    if owner.scheme == "note_block":
        return {
            "type": "note_block_offsets",
            "block_id": str(owner.id),
            "start_offset": found["start_offset"],
            "end_offset": found["end_offset"],
            "text_quote_selector": selector,
        }
    if found["kind"] == "text":
        kind = reads.media_kinds.get(owner.id)
        return {
            "type": "epub_fragment_offsets" if kind == "epub" else "web_text_offsets",
            "media_id": str(reads.canonical_media.get(owner.id, owner.id)),
            "media_kind": kind,
            "fragment_id": found["fragment_id"],
            "start_offset": found["start_offset"],
            "end_offset": found["end_offset"],
            "text_quote_selector": selector,
        }
    if found["kind"] == "time":
        return {
            "type": "transcript_time_range",
            "media_id": str(owner.id),
            "t_start_ms": found["t_start_ms"],
            "t_end_ms": found["t_end_ms"],
            "text_quote_selector": selector,
        }
    if found["kind"] == "pdf":
        return {
            "type": "pdf_page",
            "media_id": str(owner.id),
            "page_number": found["page_number"],
            "text_quote_selector": selector,
        }
    return None


def read_linked_passage_locators(
    db: Session, *, viewer_id: UUID, anchors: set[UUID]
) -> dict[UUID, tuple[UUID, dict[str, Any] | None]]:
    """Place an owned passage in its canonical source before any reading clips it."""
    ready = ready_publication_rows_sql()
    locators: dict[UUID, tuple[UUID, dict[str, Any] | None]] = {}
    stale = []
    for row in db.execute(
        text(f"""WITH ready AS ({ready})
                SELECT p.id, p.owner_id, p.selector, src.generation,
                    a.state #>> '{{capture,value,publication,generation}}' AS captured,
                    a.state #> '{{capture,value,locator}}' AS locator,
                    COALESCE(piece.source_media_id, p.owner_id) AS source_id,
                    (piece.media_id IS NULL OR (own.generation IS NOT NULL
                      AND piece.source_generation=src.generation)) AS current_owner
                FROM passage_anchors p LEFT JOIN authored_passages a
                  ON a.account_id=p.user_id AND a.anchor_id=p.id::text
                LEFT JOIN media_parts piece ON piece.media_id=p.owner_id
                LEFT JOIN ready src ON src.media_id=COALESCE(piece.source_media_id, p.owner_id)
                LEFT JOIN ready own ON own.media_id=piece.media_id
                WHERE p.id=ANY(:anchors) AND p.user_id=:viewer AND p.owner_scheme='media'"""),
        {"anchors": list(anchors), "viewer": viewer_id},
    ):
        location = row.locator
        if row.current_owner and (
            row.generation is not None
            and row.captured == str(row.generation)
            and location is not None
            and location["type"] in ("epub_fragment_offsets", "web_text_offsets")
            and location["media_id"] == str(row.source_id)
        ):
            # The same publication owns these offsets, including copies whose surrounding
            # context a part would clip. Re-matching in that part could move the passage.
            location.pop("text_quote_selector", None)
            locators[row.id] = (row.owner_id, location)
        else:
            locators[row.id] = (row.owner_id, None)
            if row.current_owner:
                stale.append(row)
    owners = {
        owner for owner in {row.owner_id for row in stale} if can_read_media(db, viewer_id, owner)
    }
    if owners:
        sources = locator_resolver.read_passage_sources(
            db, [("media", owner) for owner in owners], viewer_id=viewer_id
        )
        for row in stale:
            if row.owner_id not in owners:
                continue
            location = resolve_quote(
                db,
                ResourceRef("media", row.owner_id),
                LocationQuote.model_validate({"color": None, **row.selector["quote"]}),
                row.selector.get("locator_hint"),
                sources,
            )
            if location is not None:
                location.pop("text_quote_selector", None)
                locators[row.id] = (row.owner_id, location)
    return locators


def current_passages(
    db: Session,
    *,
    viewer_id: UUID,
    refs: Sequence[ResourceRef],
    reading_media_ids: Mapping[str, UUID] | None = None,
    admitted_reading_media_ids: Sequence[UUID] | None = None,
) -> dict[str, CurrentPassage]:
    """The spans, chunks and oracle anchors among ``refs`` that exist, keyed by uri. A span
    lands where its selector resolves and its words still match; a chunk where its primary
    span lands, when their words match and an authored primary identifies the same occurrence;
    an oracle anchor (resolved onto a span,
    else a chunk) where its quote resolves uniquely, while that span or chunk lands.

    Per-ref readings select within the separately admitted audience and visibility;
    missing entries use the authorized preferred owner, never additional authority.
    """
    reading_owners = reading_media_ids or {}
    ids = {
        scheme: [ref.id for ref in refs if ref.scheme == scheme]
        for scheme in ("evidence_span", "content_chunk", "oracle_passage_anchor")
    }
    anchors = (
        db.execute(
            text("""
            SELECT a.id, a.quote, s.media_id,
              CASE WHEN a.resolution_status = 'resolved' THEN a.current_evidence_span_id END
                AS span_id,
              CASE WHEN a.resolution_status = 'resolved' THEN a.current_content_chunk_id END
                AS chunk_id
            FROM oracle_passage_anchors a
            JOIN oracle_corpus_sources s ON s.id = a.corpus_source_id
            WHERE a.id = ANY(:ids)
            """),
            {"ids": ids["oracle_passage_anchor"]},
        ).all()
        if ids["oracle_passage_anchor"]
        else []
    )
    chunk_ids = {*ids["content_chunk"], *(a.chunk_id for a in anchors if a.chunk_id)}
    chunks = (
        db.execute(
            text(f"""
                SELECT c.id, c.owner_kind, c.owner_id, c.chunk_text,
                       CASE WHEN c.owner_kind IN ('note_block','highlight')
                            THEN (SELECT s.id FROM evidence_spans s WHERE {CHUNK_PRIMARY_SPAN_SQL})
                            ELSE c.primary_evidence_span_id END AS primary_evidence_span_id
                FROM content_chunks c WHERE c.id = ANY(:ids)
            """),
            {"ids": list(chunk_ids)},
        ).all()
        if chunk_ids
        else []
    )
    span_ids = {
        *ids["evidence_span"],
        *(a.span_id for a in anchors if a.span_id),
        *(c.primary_evidence_span_id for c in chunks if c.primary_evidence_span_id),
    }
    spans = (
        db.execute(
            text(
                "SELECT es.id, es.owner_kind, es.owner_id, es.span_text, es.selector,"
                " es.resolver_kind, m.kind AS media_kind FROM evidence_spans es"
                " LEFT JOIN media m ON es.owner_kind = 'media' AND m.id = es.owner_id"
                " WHERE es.id = ANY(:ids) AND (es.owner_kind != 'highlight' OR EXISTS ("
                " SELECT FROM content_index_states st WHERE st.owner_kind='highlight'"
                " AND st.owner_id=es.owner_id AND st.lexical_revision=st.revision))"
            ),
            {"ids": list(span_ids)},
        ).all()
        if span_ids
        else []
    )
    identities = source_identities(db, list({s.owner_id for s in spans if s.owner_kind == "media"}))
    derived: list[tuple[UUID, ResourceRef, LocationQuote, CapturedPassageTarget | None]] = []
    for span in spans:
        owner = assert_resource_ref(f"{span.owner_kind}:{span.owner_id}")
        context = span.selector.get("text_quote", {})
        quote = LocationQuote(
            exact=span.span_text,
            prefix=context.get("prefix"),
            suffix=context.get("suffix"),
            color=None,
        )
        locator = locator_resolver.locator_from_resolution(
            locator_resolver.evidence_resolution(
                evidence_span_id=span.id,
                owner=owner,
                span_text=span.span_text,
                selector=span.selector,
                resolver_kind=span.resolver_kind,
            ),
            media_id=span.owner_id,
            media_kind=span.media_kind or "note",
        )
        target = (
            CapturedPassageTarget.model_validate(
                {
                    "field": "annotation" if owner.scheme == "highlight" else None,
                    "owner_ref": owner.uri,
                    "locator": locator,
                    "precision": "exact",
                    "source_identity": identities.get(span.owner_id),
                }
            )
            if locator is not None
            else None
        )
        derived.append((span.id, owner, quote, target))
    reads = location_reads(db, viewer_id, [t for _, _, _, t in derived if t is not None])
    span_passages = {
        id_: CurrentPassage(owner, quote, current_locator(target, quote, reads) if target else None)
        for id_, owner, quote, target in derived
    }
    chunk_passages = {}
    for chunk in chunks:
        primary = span_passages.get(chunk.primary_evidence_span_id)
        chunk_passages[chunk.id] = CurrentPassage(
            assert_resource_ref(f"{chunk.owner_kind}:{chunk.owner_id}"),
            LocationQuote(exact=chunk.chunk_text, prefix=None, suffix=None, color=None),
            primary.locator if primary and primary.quote.exact == chunk.chunk_text else None,
        )
    out = {
        f"evidence_span:{id_}": span_passages[id_]
        for id_ in ids["evidence_span"]
        if id_ in span_passages
    }
    out |= {
        f"content_chunk:{id_}": chunk_passages[id_]
        for id_ in ids["content_chunk"]
        if id_ in chunk_passages
    }
    sources = (
        locator_resolver.read_passage_sources(db, [("media", a.media_id) for a in anchors])
        if anchors
        else None
    )
    for anchor in anchors:
        owner = ResourceRef("media", anchor.media_id)
        quote = LocationQuote(exact=anchor.quote, prefix=None, suffix=None, color=None)
        # Resolved onto a span, else a chunk; a span pointer that dangles lands nowhere.
        current = (
            span_passages.get(anchor.span_id)
            if anchor.span_id
            else chunk_passages.get(anchor.chunk_id)
        )
        lands = current is not None and current.locator is not None
        locator = resolve_quote(db, owner, quote, None, sources) if lands else None
        out[f"oracle_passage_anchor:{anchor.id}"] = CurrentPassage(owner, quote, locator)
    scope_sources = _scope_source_reads(
        db,
        viewer_id=viewer_id,
        contexts=[
            (passage.owner.id, reading_owners.get(uri))
            for uri, passage in out.items()
            if passage.owner.scheme == "media"
        ],
        admitted_reading_media_ids=admitted_reading_media_ids,
        fragment_ids=[
            UUID(str(passage.locator["fragment_id"]))
            for passage in out.values()
            if passage.locator is not None and passage.locator.get("fragment_id") is not None
        ],
    )
    for uri, passage in list(out.items()):
        if passage.owner.scheme != "media":
            continue
        scoped = _resolve_scoped_media_passage(
            scope_sources,
            source_media_id=passage.owner.id,
            quote=passage.quote,
            locator=passage.locator,
            reading_media_id=reading_owners.get(uri),
            admitted_reading_media_ids=admitted_reading_media_ids,
        )
        if scoped is None:
            del out[uri]
        else:
            out[uri] = CurrentPassage(scoped.owner, scoped.quote, scoped.locator)
    return out


def captured_quote(passage: CurrentPassage) -> CapturedQuote:
    if not isinstance(passage.quote, CapturedQuote):
        raise AssertionError(
            "Full passage capture was not requested"
        )  # justify-defect: capture callers use the full media_passages read contract.
    return passage.quote
