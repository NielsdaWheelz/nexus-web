"""the canonical text admission owner for sources and source-backed reading identities.

audience authorization belongs to the calling reader/grant owner. resolution never
accepts a client-supplied source id. intervals and durable coordinates stay source
local; only proved rich slices leave a piece. SQL and point checks use the same
half-open range contract. ordinary x/transcript composition retains its own reader.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal, cast
from uuid import UUID

from lxml.html import fragment_fromstring
from pydantic import TypeAdapter
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.db.models import Media, MediaPart
from nexus.errors import ApiError, ApiErrorCode, ConflictError, NotFoundError
from nexus.schemas.retrieval import (
    EpubFragmentOffsetsLocator,
    RetrievalLocator,
    WebTextOffsetsLocator,
)
from nexus.services.reader_publication import read_ready_publication_generation
from nexus.services.reader_structure import DocumentPoint, DomCut
from nexus.services.reader_text_slice import ReaderTextSlice, clip_reader_fragment

if TYPE_CHECKING:
    from nexus.services.media_parts import ProvedPartSelection


@dataclass(frozen=True, slots=True)
class _TextRange:
    start: DocumentPoint
    end: DocumentPoint
    start_cut: DomCut
    end_cut: DomCut


@dataclass(frozen=True, slots=True)
class FragmentInterval:
    fragment_id: UUID
    fragment_idx: int
    start_offset: int
    end_offset: int
    start_cut: DomCut
    end_cut: DomCut
    slice_start_offset: int
    slice_char_count: int

    def contains_caret(self, source_offset: int) -> bool:
        """A caret can sit at either end of the displayed text."""
        return 0 <= source_offset - self.slice_start_offset <= self.slice_char_count

    def clip(self, html: str, canonical: str) -> ReaderTextSlice:
        return clip_reader_fragment(
            html_sanitized=html,
            canonical_text=canonical,
            start_offset=self.start_offset,
            end_offset=self.end_offset,
            start_cut=self.start_cut,
            end_cut=self.end_cut,
        )


@dataclass(frozen=True, slots=True)
class MediaTextScope:
    reading_media_id: UUID
    body_generation: int
    source_media_id: UUID
    source_generation: int
    source_format: Literal["epub", "web_article"]
    fragment_intervals: tuple[FragmentInterval, ...]
    permitted_apparatus: frozenset[UUID]
    permitted_assets: frozenset[str]

    def contains(self, fragment_id: UUID, start_offset: int, end_offset: int) -> bool:
        return 0 <= start_offset < end_offset and any(
            interval.fragment_id == fragment_id
            and interval.start_offset <= start_offset
            and end_offset <= interval.end_offset
            for interval in self.fragment_intervals
        )


def x_capture_scope_rows_sql(reading_ids_sql: str) -> str:
    """Structural selected occurrences and one pinned context level; no audience grant.

    Callers own media authorization and intersect account capture authority when
    exposing context. Repeated placements remain occurrences of one fragment.
    """
    return f"""
        WITH selected AS (
            SELECT xm.media_id AS reading_media_id, xm.capture_id, xm.id::text AS occurrence_id
            FROM x_post_media xm JOIN ({reading_ids_sql}) requested ON requested.media_id=xm.media_id
            UNION ALL
            SELECT tp.thread_media_id, tp.capture_id, tp.id::text
            FROM x_thread_posts tp JOIN ({reading_ids_sql}) requested ON requested.media_id=tp.thread_media_id
            UNION ALL
            SELECT de.media_id, de.target_x_post_capture_id, de.id::text
            FROM document_embeds de JOIN ({reading_ids_sql}) requested ON requested.media_id=de.media_id
            WHERE de.target_x_post_capture_id IS NOT NULL AND de.canonical_end_offset IS NOT NULL
        ), occurrences AS (
            SELECT * FROM selected
            UNION ALL
            SELECT selected.reading_media_id, context.target_capture_id,
                   selected.occurrence_id || ':' || context.id::text
            FROM selected JOIN x_post_capture_contexts context ON context.capture_id=selected.capture_id
            WHERE context.target_capture_id IS NOT NULL
              AND NOT (context.relation='replied_to' AND EXISTS (
                  SELECT 1 FROM x_thread_posts primary_post
                  WHERE primary_post.thread_media_id=selected.reading_media_id
                    AND primary_post.capture_id=context.target_capture_id))
        )
        SELECT occurrences.reading_media_id, occurrences.capture_id, f.id AS fragment_id,
               occurrences.occurrence_id
        FROM occurrences JOIN fragments f ON f.x_post_capture_id=occurrences.capture_id
    """


def text_scope_rows_sql(reading_ids_sql: str) -> str:
    """setwise (reading_media_id,source_media_id,fragment_id,idx,start_offset,end_offset).

    supplied reading ids already carry their audience contract. this relation
    alone owns source indirection and canonical interval admission for consumers.
    """
    return _text_scope_rows_sql(reading_ids_sql, "char_length(f.canonical_text)")


def text_scope_bounds_sql(reading_ids_sql: str) -> str:
    """The same occurrences with a nullable end bound, before reading body lengths.

    A null end means the whole fragment's end; it does not change admission.
    """
    return _text_scope_rows_sql(reading_ids_sql, "NULL::integer")


def _text_scope_rows_sql(reading_ids_sql: str, fragment_end: str) -> str:
    return f"""
        SELECT m.id AS reading_media_id, COALESCE(p.source_media_id,m.id) AS source_media_id,
               f.id AS fragment_id, f.idx AS fragment_idx,
               CASE WHEN p.media_id IS NOT NULL AND f.idx=p.start_fragment_idx
                    THEN p.start_offset ELSE 0 END AS start_offset,
               CASE WHEN p.media_id IS NOT NULL AND f.idx=p.end_fragment_idx
                    THEN p.end_offset ELSE {fragment_end} END AS end_offset
        FROM media m
        JOIN ({reading_ids_sql}) requested ON requested.media_id=m.id
        LEFT JOIN media_parts p ON p.media_id=m.id
        JOIN fragments f ON f.media_id=COALESCE(p.source_media_id,m.id)
        WHERE p.media_id IS NULL OR f.idx BETWEEN p.start_fragment_idx AND p.end_fragment_idx
        UNION ALL
        SELECT x.reading_media_id, NULL::uuid AS source_media_id, f.id, f.idx,
               0, {fragment_end}
        FROM ({x_capture_scope_rows_sql(reading_ids_sql)}) x
        JOIN fragments f ON f.id=x.fragment_id
    """


def incomplete_table_rows_sql(reading_ids_sql: str) -> str:
    """Negative rich-containment facts from publication metadata, never source bodies.

    A cut is inside a table exactly when its element path descends from that table.
    Before/after the table itself are complete boundaries; descendant cuts include
    zero-text rows and cells that scalar coordinates cannot distinguish.
    """
    return f"""
        SELECT DISTINCT p.media_id AS reading_media_id,f.id AS fragment_id,
            GREATEST(t.start_offset,CASE WHEN f.idx=p.start_fragment_idx
                THEN p.start_offset ELSE t.start_offset END) AS start_offset,
            LEAST(t.end_offset,CASE WHEN f.idx=p.end_fragment_idx
                THEN p.end_offset ELSE t.end_offset END) AS end_offset
        FROM ({reading_ids_sql}) requested
        JOIN media_parts p ON p.media_id=requested.media_id
        JOIN reader_publications publication ON publication.media_id=p.source_media_id
            AND publication.generation=p.source_generation
        JOIN fragments f ON f.media_id=p.source_media_id
            AND f.idx IN (p.start_fragment_idx,p.end_fragment_idx)
        JOIN fragment_tables t ON t.fragment_id=f.id
        WHERE (f.idx=p.start_fragment_idx
            AND cardinality(t.dom_path)<cardinality(p.start_dom_path)
            AND p.start_dom_path[1:cardinality(t.dom_path)]=t.dom_path)
           OR (f.idx=p.end_fragment_idx
            AND cardinality(t.dom_path)<cardinality(p.end_dom_path)
            AND p.end_dom_path[1:cardinality(t.dom_path)]=t.dom_path)
    """


def apparatus_scope_rows_sql(reading_ids_sql: str) -> str:
    """setwise (reading_media_id,apparatus_item_id), including direct required notes.

    full sources admit their existing apparatus. pieces admit exact in-body
    items, then one edge from a genuine reference to its matching note kind.
    locators are the writer-validated stored grammar; no ancestor/group/return
    traversal or reverse source authority participates.
    """
    pieces = f"""SELECT requested.media_id FROM ({reading_ids_sql}) requested
        JOIN media reading ON reading.id=requested.media_id AND reading.kind='text_part'"""
    scopes = text_scope_rows_sql(pieces)
    return f"""
        WITH in_body AS (
            SELECT DISTINCT bounded.reading_media_id,item.id,item.kind,item.media_id
            FROM ({scopes}) bounded
            JOIN reader_apparatus_items item ON item.media_id=bounded.source_media_id
              AND item.locator_status='exact'
              AND item.locator->>'type' IN ('epub_fragment_offsets','web_text_offsets')
              AND item.locator->>'media_id'=bounded.source_media_id::text
              AND item.locator->>'fragment_id'=bounded.fragment_id::text
              AND (item.locator->>'start_offset')::integer>=bounded.start_offset
              AND (item.locator->>'end_offset')::integer<=bounded.end_offset
        )
        SELECT requested.media_id AS reading_media_id,item.id AS apparatus_item_id
        FROM ({reading_ids_sql}) requested
        JOIN media m ON m.id=requested.media_id AND m.kind!='text_part'
        JOIN reader_apparatus_items item ON item.media_id=m.id
        UNION
        SELECT reading_media_id,id AS apparatus_item_id FROM in_body
        UNION
        SELECT in_body.reading_media_id,target.id
        FROM in_body JOIN reader_apparatus_edges edge
          ON edge.from_item_id=in_body.id AND edge.media_id=in_body.media_id
        JOIN reader_apparatus_items target ON target.id=edge.to_item_id AND target.media_id=in_body.media_id
        WHERE in_body.kind IN ('footnote_ref','endnote_ref','sidenote_ref','margin_note_ref','bibliography_ref')
          AND ((edge.relation='points_to_note' AND target.kind='footnote')
            OR (edge.relation='points_to_endnote' AND target.kind='endnote')
            OR (edge.relation='points_to_sidenote' AND target.kind='sidenote')
            OR (edge.relation='points_to_margin_note' AND target.kind='margin_note')
            OR (edge.relation='cites_bibliography_entry' AND target.kind='bibliography_entry'))
    """


def passage_scope_rows_sql(reading_ids_sql: str) -> str:
    """Body intervals and each exact permitted note; gaps never become authority.

    A piece may disclose the whole note reached by a retained reference, even
    outside its body. Only note kinds contribute these additional intervals.
    Callers establish audience and current publication before using this relation.
    """
    return f"""
        {text_scope_rows_sql(reading_ids_sql)}
        UNION
        SELECT admitted.reading_media_id,part.source_media_id,f.id,f.idx,
               (item.locator->>'start_offset')::integer,
               (item.locator->>'end_offset')::integer
        FROM ({apparatus_scope_rows_sql(reading_ids_sql)}) admitted
        JOIN media_parts part ON part.media_id=admitted.reading_media_id
        JOIN reader_apparatus_items item ON item.id=admitted.apparatus_item_id
        JOIN fragments f ON f.id=(item.locator->>'fragment_id')::uuid
            AND f.media_id=part.source_media_id
        WHERE item.kind IN ('footnote','endnote','sidenote','margin_note','bibliography_entry')
          AND item.locator_status='exact'
          AND item.locator->>'type' IN ('web_text_offsets','epub_fragment_offsets')
          AND item.locator->>'media_id'=part.source_media_id::text
          AND (item.locator->>'start_offset')::integer<(item.locator->>'end_offset')::integer
    """


def highlight_in_reading_scope_sql(highlight_expr: str, reading_media_expr: str) -> str:
    """all canonical anchors must fit ONE reading identity, never a union of siblings."""
    scopes = text_scope_rows_sql(f"SELECT {reading_media_expr} AS media_id")
    return f"""(
        EXISTS (SELECT 1 FROM highlight_fragment_anchors shfa WHERE shfa.highlight_id={highlight_expr})
        AND NOT EXISTS (
            SELECT 1 FROM highlight_fragment_anchors shfa
            WHERE shfa.highlight_id={highlight_expr} AND NOT EXISTS (
                SELECT 1 FROM ({scopes}) bounded
                WHERE bounded.fragment_id=shfa.fragment_id
                  AND bounded.start_offset<=shfa.start_offset AND bounded.end_offset>=shfa.end_offset
            )
        )
    )"""


def read_scope_fragment(
    db: Session, scope: MediaTextScope, interval: FragmentInterval
) -> ReaderTextSlice:
    """project an admitted fragment using its frozen representation witnesses."""
    row = db.execute(
        text("""
        SELECT html_sanitized,canonical_text FROM fragments
        WHERE id=:id AND media_id=:source
    """),
        {"id": interval.fragment_id, "source": scope.source_media_id},
    ).one()
    return interval.clip(row.html_sanitized, row.canonical_text)


def html_asset_urls(html: str) -> frozenset[str]:
    """exact retained source URLs for img/srcset and SVG image/use dependencies.

    these are URLs, never asset keys or caller-authored locations. consumers map
    them to stored EPUB keys or saved HTML proxy URLs at their own serving edge.
    """
    return rendered_asset_urls(fragment_fromstring(html, create_parent=True))


def rendered_asset_urls(root) -> frozenset[str]:
    from nexus.services.epub_ingest import srcset_candidates

    urls: set[str] = set()
    for node in root.iterdescendants():
        if not isinstance(node.tag, str):
            continue
        tag = node.tag.lower().rsplit("}", 1)[-1]
        if tag in ("img", "source"):
            if node.get("src"):
                urls.add(node.get("src"))
            urls.update(url for url, _ in srcset_candidates(node.get("srcset") or ""))
        elif tag in ("image", "use"):
            for attribute, value in node.attrib.items():
                if attribute.rsplit("}", 1)[-1] in ("href", "xlink:href") and not value.startswith(
                    "#"
                ):
                    urls.add(value)
    return frozenset(urls)


def _publication_bounds(
    db: Session, media_id: UUID
) -> tuple[int, UUID, int, Literal["epub", "web_article"], _TextRange | None]:
    """resolve one already-authorized publication inside the caller's stable snapshot."""
    media = db.get(Media, media_id)
    if media is None:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "media not found")
    generation = read_ready_publication_generation(db, media_id=media_id)
    if generation is None:
        raise ApiError(ApiErrorCode.E_MEDIA_NOT_READY, "media is not ready for reading")
    part = db.get(MediaPart, media_id)
    source_id = media_id if part is None else part.source_media_id
    source = media if part is None else db.get(Media, source_id)
    if source is None or source.kind not in ("epub", "web_article"):
        raise ApiError(ApiErrorCode.E_INVALID_KIND, "media has no ordinary text scope")
    source_generation = generation if part is None else part.source_generation
    if read_ready_publication_generation(db, media_id=source_id) != source_generation:
        raise ConflictError(ApiErrorCode.E_READER_CONTENT_CHANGED, "source publication changed")
    bounds = (
        None
        if part is None
        else _TextRange(
            DocumentPoint(part.start_fragment_idx, part.start_offset),
            DocumentPoint(part.end_fragment_idx, part.end_offset),
            DomCut(tuple(part.start_dom_path), part.start_dom_edge),
            DomCut(tuple(part.end_dom_path), part.end_dom_edge),
        )
    )
    return (
        generation,
        source_id,
        source_generation,
        cast(Literal["epub", "web_article"], source.kind),
        bounds,
    )


def read_published_text_intervals(
    db: Session, media_id: UUID
) -> tuple[int, UUID, Literal["epub", "web_article"], list[FragmentInterval]]:
    """The current reader's source and text intervals, without loading assets or apparatus."""
    generation, source_id, _, kind, bounds = _publication_bounds(db, media_id)
    return generation, source_id, kind, _fragment_intervals(db, source_id, bounds, assets=None)


def read_media_text_scope(db: Session, media_id: UUID) -> MediaTextScope:
    generation, source_id, source_generation, kind, bounds = _publication_bounds(db, media_id)
    return _resolve_scope(
        db,
        reading_media_id=media_id,
        generation=generation,
        source_id=source_id,
        source_generation=source_generation,
        source_format=kind,
        bounds=bounds,
    )


def read_part_preview_scope(db: Session, *, selection: ProvedPartSelection) -> MediaTextScope:
    """the creator-authorized preview uses source asset routes and no reading identity."""
    source = db.get(Media, selection.source_media_id)
    assert source is not None
    return _resolve_scope(
        db,
        reading_media_id=source.id,
        generation=selection.source_generation,
        source_id=source.id,
        source_generation=selection.source_generation,
        source_format=cast(Literal["epub", "web_article"], source.kind),
        bounds=_TextRange(selection.start, selection.end, selection.start_cut, selection.end_cut),
    )


def _fragment_intervals(
    db: Session, source_id: UUID, bounds: _TextRange | None, *, assets: set[str] | None
) -> list[FragmentInterval]:
    # Only boundary fragments need DOM cuts. A rich reader also collects each unit's assets.
    rows = db.execute(
        text("""
        SELECT id,idx,char_length(canonical_text) AS size,
            CASE WHEN :rich OR idx IN (:first,:last) THEN canonical_text END AS canonical_text,
            CASE WHEN :rich OR idx IN (:first,:last) THEN html_sanitized END AS html_sanitized
        FROM fragments
        WHERE media_id=:source
          AND (CAST(:first AS integer) IS NULL OR idx BETWEEN :first AND :last) ORDER BY idx
    """),
        {
            "source": source_id,
            "rich": assets is not None,
            "first": None if bounds is None else bounds.start.fragment_idx,
            "last": None if bounds is None else bounds.end.fragment_idx,
        },
    ).all()
    intervals: list[FragmentInterval] = []
    for row in rows:
        if (
            bounds is not None
            and not bounds.start.fragment_idx <= row.idx <= bounds.end.fragment_idx
        ):
            continue
        start = (
            bounds.start.offset
            if bounds is not None and row.idx == bounds.start.fragment_idx
            else 0
        )
        end = (
            bounds.end.offset
            if bounds is not None and row.idx == bounds.end.fragment_idx
            else row.size
        )
        start_cut = (
            bounds.start_cut
            if bounds is not None and row.idx == bounds.start.fragment_idx
            else DomCut((), "before")
        )
        end_cut = (
            bounds.end_cut
            if bounds is not None and row.idx == bounds.end.fragment_idx
            else DomCut((), "after")
        )
        clipped_html = row.html_sanitized
        slice_start, slice_length = start, end - start
        if bounds is not None and row.html_sanitized is not None:
            clipped = clip_reader_fragment(
                html_sanitized=row.html_sanitized,
                canonical_text=row.canonical_text,
                start_offset=start,
                end_offset=end,
                start_cut=start_cut,
                end_cut=end_cut,
            )
            clipped_html = clipped.html_sanitized
            slice_start, slice_length = clipped.source_start_offset, len(clipped.canonical_text)
        intervals.append(
            FragmentInterval(
                row.id, row.idx, start, end, start_cut, end_cut, slice_start, slice_length
            )
        )
        if assets is not None:
            assets.update(html_asset_urls(clipped_html))
    return intervals


def _resolve_scope(
    db: Session,
    *,
    reading_media_id: UUID,
    generation: int,
    source_id: UUID,
    source_generation: int,
    source_format: Literal["epub", "web_article"],
    bounds: _TextRange | None,
) -> MediaTextScope:
    assets: set[str] = set()
    intervals = _fragment_intervals(db, source_id, bounds, assets=assets)
    scope = MediaTextScope(
        reading_media_id,
        generation,
        source_id,
        source_generation,
        source_format,
        tuple(intervals),
        frozenset(),
        frozenset(),
    )
    items = db.execute(
        text("""
        SELECT id,kind,locator,locator_status,body_html_sanitized
        FROM reader_apparatus_items WHERE media_id=:source
    """),
        {"source": source_id},
    ).all()
    permitted: set[UUID] = set()
    in_body_references: set[UUID] = set()
    locator_decoder = TypeAdapter(RetrievalLocator)
    for row in items:
        locator = None if row.locator is None else locator_decoder.validate_python(row.locator)
        inside = bounds is None or (
            row.locator_status == "exact"
            and isinstance(locator, (WebTextOffsetsLocator, EpubFragmentOffsetsLocator))
            and str(locator.media_id) == str(source_id)
            and scope.contains(
                UUID(str(locator.fragment_id)), locator.start_offset, locator.end_offset
            )
        )
        if inside:
            permitted.add(row.id)
            if row.kind in (
                "footnote_ref",
                "endnote_ref",
                "sidenote_ref",
                "margin_note_ref",
                "bibliography_ref",
            ):
                in_body_references.add(row.id)
    # Expand once from genuine in-body references to their direct note targets.
    if in_body_references:
        permitted.update(
            db.scalars(
                text("""
            SELECT edge.to_item_id FROM reader_apparatus_edges edge
            JOIN reader_apparatus_items target ON target.id=edge.to_item_id
            WHERE edge.media_id=:source AND edge.from_item_id=ANY(:ids)
              AND ((edge.relation='points_to_note' AND target.kind='footnote')
                OR (edge.relation='points_to_endnote' AND target.kind='endnote')
                OR (edge.relation='points_to_sidenote' AND target.kind='sidenote')
                OR (edge.relation='points_to_margin_note' AND target.kind='margin_note')
                OR (edge.relation='cites_bibliography_entry' AND target.kind='bibliography_entry'))
        """),
                {"source": source_id, "ids": list(in_body_references)},
            )
        )
    for row in items:
        if row.id in permitted and row.body_html_sanitized is not None:
            assets.update(html_asset_urls(row.body_html_sanitized))
    return MediaTextScope(
        reading_media_id,
        generation,
        source_id,
        source_generation,
        source_format,
        tuple(intervals),
        frozenset(permitted),
        frozenset(assets),
    )
