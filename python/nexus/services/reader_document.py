"""The reader's one publication read: every unit, section and contents entry from one snapshot.

``GET /media/{id}/reader``, the offline reading copy and the public share all
build their document here; the caller supplies the pdf file (signed url, copy
member or public route) and stabilizes the publication with a repeatable-read
snapshot (private/offline) or a media-row FOR SHARE lock (public).
Only lightweight unit identities are collected before body assembly. Fragment
bodies cross a one-row server cursor into their final typed units, so EPUB link
rewriting never retains a second whole publication beside the response.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Callable, Generator, Iterable, Iterator, Mapping, Sequence
from contextlib import closing, contextmanager
from dataclasses import dataclass
from typing import Any, Literal
from urllib.parse import unquote, urlsplit
from uuid import NAMESPACE_URL, UUID, uuid5

from lxml.html import fragment_fromstring
from pydantic import AwareDatetime, TypeAdapter
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.db.models import ProcessingStatus
from nexus.errors import ApiError, ApiErrorCode, NotFoundError
from nexus.schemas.document_embeds import DocumentEmbedOut
from nexus.schemas.reader import (
    MediaNavigationOut,
    NavigationTextPointOut,
    ReaderNavigationSectionOut,
    ReaderNavigationTocNodeOut,
)
from nexus.schemas.reader_document import (
    ReaderCaptureDocumentOut,
    ReaderCitationOccurrenceOut,
    ReaderDocumentOut,
    ReaderPartDocumentOut,
    ReaderPartExtentOut,
    ReaderPartExtentPointOut,
    ReaderPartProvenanceOut,
    ReaderPartUnitOut,
    ReaderPdfDocumentOut,
    ReaderPdfFileOut,
    ReaderSectionOut,
    ReaderTextDocumentOut,
    ReaderTocNodeOut,
    ReaderTranscriptDocumentOut,
    ReaderUnitOut,
    ReaderXCaptureOut,
    ReaderXPostOut,
    ReaderXPostOwnerOut,
    ReaderXReferenceOut,
)
from nexus.schemas.reader_point import ReaderPointOut
from nexus.schemas.x_source import XArticleContent, XSourceAuthor, XSourceCoverage
from nexus.services.canonicalize import canonicalize_structure
from nexus.services.capabilities import is_text_document_ready
from nexus.services.document_embeds import list_document_embeds_for_fragments
from nexus.services.epub_read import read_epub_navigation_proof, rewrite_epub_fragment_links
from nexus.services.html_tree import inner_html
from nexus.services.media_file_access import get_signed_download_url
from nexus.services.media_text_scope import (
    MediaTextScope,
    read_media_text_scope,
    read_scope_fragment,
)
from nexus.services.reader_navigation import (
    epub_part_projection_key,
    read_media_navigation,
    read_media_navigation_proof,
)
from nexus.services.reader_publication import (
    read_publication_source_issues,
    read_ready_publication_generation,
    ready_publication_rows_sql,
)
from nexus.services.reader_structure import NavigationProof
from nexus.services.resource_graph.refs import ResourceRef
from nexus.services.transcript_navigation import (
    project_transcript_navigation,
    read_transcript_navigation_source,
)
from nexus.services.x_source import x_article_content_facts

_MEDIA_SQL = """
    SELECT m.kind, m.title, m.processing_status, m.page_count,
           mts.transcript_state, mts.transcript_coverage
    FROM media m LEFT JOIN media_transcript_states mts ON mts.media_id = m.id
    WHERE m.id = :media_id
"""
_UNIT_ROWS_SQL = """
    FROM fragments f
    LEFT JOIN epub_fragment_sources source
      ON source.media_id = f.media_id AND source.fragment_id = f.id
    WHERE f.media_id = :media_id
    ORDER BY f.t_start_ms ASC NULLS LAST, f.idx ASC
"""


@dataclass(frozen=True, slots=True)
class AdmittedReading:
    """One viewer's reading admitted inside the caller's stable snapshot."""

    viewer_id: UUID
    media_id: UUID
    kind: str
    processing_status: ProcessingStatus
    page_count: int | None
    is_x_thread: bool
    scope: MediaTextScope | None

    @property
    def source_media_id(self) -> UUID:
        return self.scope.source_media_id if self.scope is not None else self.media_id


def admit_reading(db: Session, *, viewer_id: UUID, media_id: UUID) -> AdmittedReading:
    if not can_read_media(db, viewer_id, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    media = db.execute(
        text("""
            SELECT kind, page_count, processing_status,
                   EXISTS (SELECT 1 FROM x_thread_sources x WHERE x.media_id=m.id) AS is_x_thread
            FROM media m WHERE id=:media_id
        """),
        {"media_id": media_id},
    ).one_or_none()
    if media is None:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    return AdmittedReading(
        viewer_id,
        media_id,
        media.kind,
        ProcessingStatus(media.processing_status),
        media.page_count,
        media.is_x_thread,
        read_media_text_scope(db, media_id) if media.kind == "text_part" else None,
    )


@dataclass
class ReaderSourceUnit:
    """An unhydrated source occurrence, with the same placement as the native reader."""

    id: str
    idx: int
    fragment_id: UUID
    char_count: int
    x_post: ReaderXPostOut | None


@dataclass(frozen=True)
class ReaderTextPlan:
    title: str
    units: list[ReaderSourceUnit]
    sections: list[ReaderSectionOut]
    x_capture: ReaderXCaptureOut | None
    source_links: list[str]


@dataclass(frozen=True)
class _SourceProjection[UnitT: ReaderUnitOut | ReaderSourceUnit]:
    columns: str
    build: Callable[[Session, Any, ReaderXPostOut, bool], UnitT]


_CREATED_AT = TypeAdapter(AwareDatetime | None)


def _source_unit(
    _db: Session, row: Any, post: ReaderXPostOut, _materialize_assets: bool
) -> ReaderSourceUnit:
    return ReaderSourceUnit(
        id=row.occurrence_id,
        idx=0,
        fragment_id=row.fragment_id,
        char_count=row.char_count,
        x_post=post,
    )


def _rich_source_unit(
    db: Session, row: Any, post: ReaderXPostOut, materialize_assets: bool
) -> ReaderUnitOut:
    from urllib.parse import quote

    from nexus.services.image_placeholder import replace_image_with_placeholder
    from nexus.services.x_rendering import capture_image_urls

    raw = row.html_sanitized
    if "<img" in raw.lower():
        available = set(
            db.scalars(
                text("SELECT asset_key FROM x_post_capture_assets WHERE capture_id=:id"),
                {"id": row.capture_id},
            )
        )
        urls = {
            f"/api/x/captures/{row.capture_id}/assets/{key}": key
            for key in capture_image_urls(row.payload)
        }
        container = fragment_fromstring(raw, create_parent=True)
        for image in list(container.iter("img")):
            key = urls.get(image.get("src"))
            if key is None or key not in available or not materialize_assets:
                alt = image.get("alt") or ""
                parent = image.getparent()
                position = parent.index(image)
                replace_image_with_placeholder(image)
                placeholder = parent[position]
                if placeholder is not None:
                    if key is not None:
                        placeholder.set("data-nexus-x-capture", str(row.capture_id))
                        placeholder.set("data-nexus-x-asset", key)
                        placeholder.set("data-nexus-x-alt", alt)
                    label = (
                        f"image unavailable in saved capture: {alt}"
                        if alt
                        else "image unavailable in saved capture"
                    )
                    placeholder.set("aria-label", label)
                    if len(placeholder):
                        placeholder[0].text = label
            else:
                image.set("src", f"/api/x/captures/{row.capture_id}/assets/{quote(key, safe='')}")
        raw = inner_html(container)
    return ReaderUnitOut(
        id=row.occurrence_id,
        idx=0,
        html_sanitized=raw,
        canonical_text=row.canonical_text,
        char_count=row.char_count,
        href_path=None,
        t_start_ms=None,
        t_end_ms=None,
        speaker_label=None,
        x_post=post,
    )


_RICH_SOURCE = _SourceProjection("f.html_sanitized,f.canonical_text,c.payload", _rich_source_unit)
_CANONICAL_SOURCE = _SourceProjection("NULL AS unused", _source_unit)


def read_reader_text_plan(
    db: Session, viewer_id: UUID, media_id: UUID, *, include_sections: bool = True
) -> ReaderTextPlan:
    """Authorize a canonical composition without loading source bodies or native markup.

    The native reader owns membership, one-hop expansion and ordering. These same
    traversals select only source identities, lengths and attribution here.
    """
    if not can_read_media(db, viewer_id, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    media = db.execute(text(_MEDIA_SQL), {"media_id": media_id}).one()
    generation = read_ready_publication_generation(db, media_id=media_id)
    if media.kind not in ("web_article", "epub") or generation is None:
        raise ApiError(ApiErrorCode.E_MEDIA_NOT_READY, "Media is not ready for reading")
    units, capture = _canonical_text_units(db, viewer_id, media_id, media.kind)
    if capture is not None:
        sections = [
            ReaderSectionOut(
                id=unit.id,
                label=f"post {index + 1}",
                depth=0,
                at=ReaderPointOut(unit_id=unit.id, offset=0),
                anchor_id=None,
            )
            for index, unit in enumerate(
                unit for unit in units if unit.x_post and unit.x_post.relation == "primary"
            )
        ]
        links = _x_article_source_links(db, media_id, units)
    else:
        links = []
        if media.kind == "web_article":
            links = [
                str(url)
                for url in db.scalars(
                    text(
                        "SELECT COALESCE(e.canonical_source_url,e.source_url) FROM document_embeds e JOIN fragments f ON f.id=e.fragment_id WHERE e.media_id=:id AND e.provider='x' AND COALESCE(e.canonical_source_url,e.source_url) IS NOT NULL ORDER BY f.idx,e.ordinal,e.id"
                    ),
                    {"id": media_id},
                )
            ]
        sections = []
        if include_sections:
            navigation = read_media_navigation(
                db, media_id=media_id, kind=media.kind, generation=generation
            )
            sections = [
                ReaderSectionOut(
                    id=section.section_id,
                    label=section.label,
                    depth=0,
                    at=_point(section.target),
                    anchor_id=section.anchor_id,
                )
                for section in navigation.sections
            ]
    return ReaderTextPlan(str(media.title), units, sections, capture, links)


def _canonical_text_units(
    db: Session, viewer_id: UUID, media_id: UUID, kind: str
) -> tuple[list[ReaderSourceUnit], ReaderXCaptureOut | None]:
    if kind == "web_article":
        native = _native_x_units(
            db, media_id=media_id, viewer_id=viewer_id, source_projection=_CANONICAL_SOURCE
        )
        if native is not None:
            return native
    units = [
        ReaderSourceUnit(
            str(row.id), index if kind == "epub" else row.idx, row.id, row.char_count, None
        )
        for index, row in enumerate(
            db.execute(
                text(
                    "SELECT f.id,f.idx,char_length(f.canonical_text) AS char_count "
                    + _UNIT_ROWS_SQL
                ),
                {"media_id": media_id},
            )
        )
    ]
    if kind == "web_article":
        units = _with_x_embeds(
            db,
            media_id=media_id,
            units=units,
            viewer_id=viewer_id,
            source_projection=_CANONICAL_SOURCE,
        )
    return units, None


def admitted_publication_identity(db: Session, reading: AdmittedReading) -> str | None:
    """Identity of an admitted reading in this snapshot, without loading bodies."""
    if reading.scope is not None:
        return f"g{reading.scope.body_generation}"
    generation = read_ready_publication_generation(db, media_id=reading.media_id)
    if generation is None:
        return None
    if reading.kind == "web_article":
        units, _ = _canonical_text_units(db, reading.viewer_id, reading.media_id, reading.kind)
        return x_document_identity(generation, units)
    return f"g{generation}"


def _x_article_source_links(
    db: Session, media_id: UUID, units: Sequence[ReaderUnitOut | ReaderSourceUnit]
) -> list[str]:
    from nexus.services.x_identity import canonical_x_article_url
    from nexus.services.x_source import x_article_link

    links = []
    for unit in units:
        post = unit.x_post
        if post is None or post.relation != "primary" or post.owner is None:
            continue
        link = x_article_link(
            db,
            capture_id=post.owner.capture_id,
            source_revision_id=post.source_revision_id,
            reading_media_id=media_id,
        )
        if link is not None:
            links.append(canonical_x_article_url(link[0]))
    return links


def read_reader_document(
    db: Session, viewer_id: UUID, media_id: UUID
) -> (
    ReaderTextDocumentOut
    | ReaderPartDocumentOut
    | ReaderTranscriptDocumentOut
    | ReaderPdfDocumentOut
):
    if not can_read_media(db, viewer_id, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")

    def signed() -> ReaderPdfFileOut:
        file = get_signed_download_url(db, viewer_id, media_id)
        return ReaderPdfFileOut(url=file["url"], expires_at=file["expires_at"])

    return build_reader_document(db, media_id=media_id, viewer_id=viewer_id, pdf_file=signed)


def write_hosted_reader(
    db: Session,
    viewer_id: UUID,
    media_id: UUID,
    write: Callable[[bytes], int],
    *,
    pin_assets: bool = False,
    observe: Callable[[bytes, bool], None] | None = None,
) -> None:
    """Prepare the authorized document and its navigation key in one snapshot."""
    if not can_read_media(db, viewer_id, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    text_reading = db.execute(
        text("SELECT kind,title FROM media WHERE id=:id AND kind IN ('epub','text_part')"),
        {"id": media_id},
    ).one_or_none()
    write(b'{"data":')
    if text_reading is not None and text_reading.kind == "epub":
        generation = read_ready_publication_generation(db, media_id=media_id)
        if generation is None:
            raise ApiError(ApiErrorCode.E_MEDIA_NOT_READY, "Media is not ready for reading")
        with _epub_reader(db, media_id, viewer_id, text_reading.title, generation) as (
            document,
            key,
            units,
        ):
            _write_document_fields(document, units, write, observe)
    elif text_reading is not None:
        scope = read_media_text_scope(db, media_id)
        document, source_key = build_part_document(db, scope=scope, title=text_reading.title)
        key = (
            epub_part_projection_key(media_id, source_key)
            if scope.source_format == "epub"
            else None
        )
        write_reader_document(document, write, observe)
    else:

        def signed() -> ReaderPdfFileOut:
            if pin_assets:
                return ReaderPdfFileOut(url=f"/api/media/{media_id}/file", expires_at=None)
            file = get_signed_download_url(db, viewer_id, media_id)
            return ReaderPdfFileOut(url=file["url"], expires_at=file["expires_at"])

        document = build_reader_document(
            db,
            media_id=media_id,
            viewer_id=viewer_id,
            pdf_file=signed,
            materialize_x_assets=pin_assets,
        )
        key = None
        write_reader_document(document, write, observe)
    write(b',"navigation_key":')
    write(json.dumps(key).encode())
    write(b"}")


_DOCUMENT_JSON = TypeAdapter[ReaderDocumentOut](ReaderDocumentOut)
_UNIT_JSON = TypeAdapter[ReaderUnitOut | ReaderPartUnitOut](ReaderUnitOut | ReaderPartUnitOut)


def write_reader_document(
    document: ReaderDocumentOut,
    write: Callable[[bytes], int],
    observe: Callable[[bytes, bool], None] | None = None,
) -> None:
    """Encode one mounted document without copying all its units into a second graph."""
    if document.kind == "pdf":
        header = _DOCUMENT_JSON.dump_json(document)
        if observe:
            observe(header, True)
        write(header)
        return
    _write_document_fields(document, document.units, write, observe)


def _write_document_fields(
    document: ReaderDocumentOut,
    units: Iterable[ReaderUnitOut],
    write: Callable[[bytes], int],
    observe: Callable[[bytes, bool], None] | None = None,
) -> None:
    header = _DOCUMENT_JSON.dump_json(document, exclude={"units"})
    if observe:
        observe(header, True)
    write(header[:-1])
    write(b',"units":[')
    for index, unit in enumerate(units):
        if index:
            write(b",")
        body = _UNIT_JSON.dump_json(unit)
        if observe:
            observe(body, False)
        write(body)
    write(b"]}")


@contextmanager
def _epub_reader(
    db: Session,
    media_id: UUID,
    viewer_id: UUID | None,
    title: str,
    generation: int,
    *,
    citations: bool = True,
) -> Iterator[tuple[ReaderTextDocumentOut, str, Iterator[ReaderUnitOut]]]:
    """Capture exact navigation and borrow rich units in source order, one row at a time."""
    proof = read_epub_navigation_proof(db, media_id=media_id, generation=generation)
    identities = db.execute(
        text("SELECT f.id, source.package_href " + _UNIT_ROWS_SQL), {"media_id": media_id}
    ).all()
    lengths = {fragment.fragment_id: fragment.char_count for fragment in proof.navigation.fragments}
    source_units = [
        ReaderSourceUnit(str(fragment_id), index, fragment_id, lengths[fragment_id], None)
        for index, (fragment_id, _) in enumerate(identities)
    ]
    embeds = _reader_embeds(db, viewer_id, [unit.fragment_id for unit in source_units])
    document = _text_document(
        proof.navigation,
        title=title,
        identity=f"g{generation}",
        units=[],
        embeds=embeds,
        citations=(
            reader_citation_occurrences(
                db, viewer_id=viewer_id, media_id=media_id, units=source_units
            )
            if citations
            else []
        ),
        x_article_content=None,
    )
    links = {row.package_href: row.id for row in identities if row.package_href is not None}
    with closing(_rich_fragment_units(db, media_id, epub_links=links)) as units:
        yield document, proof.key, units


def x_document_identity(generation: int, units: Sequence[ReaderUnitOut | ReaderSourceUnit]) -> str:
    """Publication generation and its authorized visible capture manifest."""
    occurrences = [
        f"{unit.id}:{unit.x_post.owner.capture_id}"
        for unit in units
        if unit.x_post is not None and unit.x_post.owner is not None
    ]
    if not occurrences:
        return f"g{generation}"
    digest = hashlib.sha256("\n".join(occurrences).encode()).hexdigest()[:24]
    return f"g{generation}:x{digest}"


def capture_destination(
    db: Session,
    *,
    viewer_id: UUID,
    capture_id: UUID,
    reading_media_id: UUID | None,
    primary_only: bool = False,
) -> tuple[UUID | None, str, str]:
    """Choose a unique admitted occurrence without assembling its reading.

    The occurrence names its immutable capture owner; the complete view identity
    is a separate arrival fence. Membership follows native roots, valid embeds and
    one pinned context hop, including replied-to primary suppression. Only two
    candidate rows cross the boundary; ordering and composition hashes are unused.
    """
    from nexus.services.x_source import readable_x_capture_ids_sql

    fragment = db.scalar(
        text(f"""SELECT f.id FROM fragments f
        WHERE f.x_post_capture_id=:capture
          AND f.x_post_capture_id IN ({readable_x_capture_ids_sql()})"""),
        {"capture": capture_id, "viewer_id": viewer_id},
    )
    if fragment is None:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Source not found")
    selected = None
    unit_id = str(capture_id)
    if reading_media_id is not None and can_read_media(db, viewer_id, reading_media_id):
        matches = db.execute(
            text(f"""WITH reading AS (
            SELECT m.id FROM media m
            JOIN ({ready_publication_rows_sql()}) p ON p.media_id=m.id
            WHERE m.id=:reading AND m.kind='web_article'
        ), roots AS (
            SELECT tp.capture_id,'primary' AS relation,tp.id::text AS unit_id FROM x_thread_posts tp
            JOIN x_thread_sources thread ON thread.media_id=tp.thread_media_id
            JOIN reading ON reading.id=tp.thread_media_id
            UNION ALL
            SELECT xm.capture_id,'primary',xm.media_id::text FROM x_post_media xm
            JOIN reading ON reading.id=xm.media_id
            WHERE NOT EXISTS (SELECT 1 FROM x_thread_sources t WHERE t.media_id=reading.id)
            UNION ALL
            SELECT de.target_x_post_capture_id,'embedded',de.id::text FROM document_embeds de
            JOIN reading ON reading.id=de.media_id
            JOIN fragments f ON f.id=de.fragment_id AND f.media_id=reading.id
            WHERE de.provider='x' AND de.embed_kind='post'
              AND de.target_x_post_capture_id IS NOT NULL
              AND de.canonical_end_offset BETWEEN 0 AND char_length(f.canonical_text)
              AND NOT EXISTS (SELECT 1 FROM x_thread_sources t WHERE t.media_id=reading.id)
              AND NOT EXISTS (SELECT 1 FROM x_post_media xm WHERE xm.media_id=reading.id)
        ), readable AS MATERIALIZED ({readable_x_capture_ids_sql()}), admitted_roots AS (
            SELECT roots.*,c.source_revision_id FROM roots
            JOIN x_post_captures c ON c.id=roots.capture_id
            JOIN fragments f ON f.x_post_capture_id=c.id
            WHERE c.id IN (SELECT capture_id FROM readable)
        ), occurrences AS (
            SELECT capture_id,relation,unit_id,NULL::uuid AS parent_capture_id FROM admitted_roots
            UNION ALL
            SELECT context.target_capture_id,context.relation,root.unit_id,root.capture_id
            FROM admitted_roots root
            JOIN x_post_capture_contexts context ON context.capture_id=root.capture_id
            JOIN fragments f ON f.x_post_capture_id=context.target_capture_id
            WHERE context.target_capture_id IN (SELECT capture_id FROM readable)
              AND NOT (root.relation='primary' AND context.relation='replied_to'
                AND EXISTS (SELECT 1 FROM admitted_roots primary_post
                    WHERE primary_post.relation='primary'
                      AND primary_post.source_revision_id=context.referenced_revision_id))
        ) SELECT unit_id,parent_capture_id,relation FROM occurrences
        WHERE capture_id=:capture AND (NOT :primary_only OR relation='primary')
          AND NOT EXISTS (SELECT 1 FROM roots WHERE roots.relation='primary'
            AND NOT EXISTS (SELECT 1 FROM admitted_roots WHERE admitted_roots.capture_id=roots.capture_id))
        LIMIT 2"""),
            {
                "reading": reading_media_id,
                "capture": capture_id,
                "viewer_id": viewer_id,
                "primary_only": primary_only,
            },
        ).all()
        if len(matches) == 1:
            match = matches[0]
            selected = reading_media_id
            unit_id = (
                x_occurrence_id(
                    match.parent_capture_id,
                    capture_id,
                    parent_unit_id=match.unit_id,
                    relation=match.relation,
                )
                if match.parent_capture_id is not None
                else match.unit_id
            )
    return selected, str(capture_id), unit_id


def citation_source_point(
    db: Session, *, viewer_id: UUID, media_id: UUID, edge_id: UUID
) -> tuple[ReaderPointOut | None, str | None]:
    """One retained source occurrence in canonical publication coordinates."""
    from nexus.services.resource_graph.citations import citation_source_visible_sql
    from nexus.services.resource_graph.liveness import edge_live_sql

    if not can_read_media(db, viewer_id, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    generation = read_ready_publication_generation(db, media_id=media_id)
    if generation is None:
        return None, None
    identity = f"g{generation}"
    rows = db.execute(
        text(f"""SELECT de.fragment_id,de.canonical_end_offset FROM document_embeds de
        JOIN fragments f ON f.id=de.fragment_id AND f.media_id=de.media_id
        JOIN media m ON m.id=de.media_id
        JOIN resource_edges e ON e.id=de.citation_id
        WHERE de.media_id=:media AND e.id=:edge
          AND e.source_scheme='media' AND e.source_id=de.media_id
          AND e.origin='citation' AND e.ordinal IS NOT NULL
          AND {edge_live_sql("e")} AND {citation_source_visible_sql("e")}
          AND m.kind IN ('web_article','epub')
          AND NOT EXISTS (SELECT 1 FROM x_thread_sources t WHERE t.media_id=m.id)
          AND NOT EXISTS (SELECT 1 FROM x_post_media xm WHERE xm.media_id=m.id)
          AND de.canonical_end_offset BETWEEN 0 AND char_length(f.canonical_text)
        LIMIT 2"""),
        {"media": media_id, "edge": edge_id, "viewer_id": viewer_id},
    ).all()
    if len(rows) != 1:
        return None, identity
    row = rows[0]
    return ReaderPointOut(unit_id=str(row.fragment_id), offset=row.canonical_end_offset), identity


def build_reader_document(
    db: Session,
    *,
    media_id: UUID,
    viewer_id: UUID | None,
    pdf_file: Callable[[], ReaderPdfFileOut],
    public_grant_id: UUID | None = None,
    materialize_x_assets: bool = False,
) -> (
    ReaderTextDocumentOut
    | ReaderPartDocumentOut
    | ReaderTranscriptDocumentOut
    | ReaderPdfDocumentOut
):
    """An authorized publication; public reads include its X bodies without child grants."""
    media = db.execute(text(_MEDIA_SQL), {"media_id": media_id}).one()
    title = str(media.title)
    if media.kind == "text_part":
        document, _ = build_part_document(
            db, scope=read_media_text_scope(db, media_id), title=title
        )
        return document
    if media.kind in ("podcast_episode", "video"):
        if not is_text_document_ready(
            media.kind, media.processing_status, media.transcript_state, media.transcript_coverage
        ):
            raise ApiError(ApiErrorCode.E_MEDIA_NOT_READY, "Media is not ready for reading")
        units, embeds = _units(db, media_id=media_id, viewer_id=viewer_id)
        navigation = read_transcript_navigation_source(db, media_id=media_id)
        return ReaderTranscriptDocumentOut(
            kind="transcript",
            identity=transcript_identity([unit.id for unit in units]),
            title=title,
            units=units,
            sections=[],
            toc_nodes=[],
            source_issues=[],
            embeds=embeds,
            citation_occurrences=[],
            x_article_content=None,
            transcript_coverage=media.transcript_coverage,
            transcript_navigation=project_transcript_navigation(navigation, units),
        )
    if media.kind not in ("web_article", "epub", "pdf"):
        error = ApiError(ApiErrorCode.E_INVALID_KIND, "Media has no reader document")
        error.status_code = 409
        raise error
    generation = read_ready_publication_generation(db, media_id=media_id)
    if generation is None:
        raise ApiError(ApiErrorCode.E_MEDIA_NOT_READY, "Media is not ready for reading")
    if media.kind == "pdf":
        return ReaderPdfDocumentOut(
            kind="pdf",
            identity=f"g{generation}",
            publication_generation=generation,
            title=title,
            page_count=media.page_count,
            citation_occurrences=[],
            file=pdf_file(),
        )

    if media.kind == "epub":
        with _epub_reader(db, media_id, viewer_id, title, generation) as (document, _, units):
            document.units = list(units)
        return document

    kind = "web_article"
    native_x = _native_x_units(
        db,
        media_id=media_id,
        viewer_id=viewer_id,
        public_grant_id=public_grant_id,
        materialize_x_assets=materialize_x_assets,
        source_projection=_RICH_SOURCE,
    )
    if native_x is not None:
        units, capture = native_x
        return ReaderTextDocumentOut(
            kind=kind,
            identity=x_document_identity(generation, units),
            publication_generation=None,
            title=title,
            units=units,
            sections=[
                ReaderSectionOut(
                    id=unit.id,
                    label=f"post {index + 1}",
                    depth=0,
                    at=ReaderPointOut(unit_id=unit.id, offset=0),
                    anchor_id=None,
                )
                for index, unit in enumerate(
                    unit for unit in units if unit.x_post and unit.x_post.relation == "primary"
                )
            ],
            toc_nodes=[],
            source_issues=read_publication_source_issues(
                db, media_id=media_id, generation=generation
            ),
            embeds=_x_article_embeds(
                db, units=units, viewer_id=viewer_id, reading_media_id=media_id
            ),
            x_capture=capture,
            citation_occurrences=reader_citation_occurrences(
                db, viewer_id=viewer_id, media_id=media_id, units=units
            ),
            x_article_content=None,
        )
    units, embeds = _units(db, media_id=media_id, viewer_id=viewer_id)
    units = _with_x_embeds(
        db,
        media_id=media_id,
        units=units,
        viewer_id=viewer_id,
        public_grant_id=public_grant_id,
        materialize_x_assets=materialize_x_assets,
        source_projection=_RICH_SOURCE,
    )
    embeds.extend(_x_article_embeds(db, units=units, viewer_id=viewer_id))
    navigation = read_media_navigation(db, media_id=media_id, kind=kind, generation=generation)
    return _text_document(
        navigation,
        title=title,
        identity=x_document_identity(generation, units),
        units=units,
        embeds=embeds,
        citations=reader_citation_occurrences(
            db, viewer_id=viewer_id, media_id=media_id, units=units
        ),
        x_article_content=x_article_content_facts(db, media_ids=[media_id]).get(media_id),
    )


def _text_document(
    navigation: MediaNavigationOut,
    *,
    title: str,
    identity: str,
    units: list[ReaderUnitOut],
    embeds: list[DocumentEmbedOut],
    citations: list[ReaderCitationOccurrenceOut],
    x_article_content: XArticleContent | None,
) -> ReaderTextDocumentOut:
    parents = {section.section_id: section.parent_section_id for section in navigation.sections}

    def depth(section: ReaderNavigationSectionOut) -> int:
        levels, parent = 0, section.parent_section_id
        while parent is not None and parent in parents:
            levels, parent = levels + 1, parents[parent]
        return levels

    def node(toc: ReaderNavigationTocNodeOut) -> ReaderTocNodeOut:
        return ReaderTocNodeOut(
            id=toc.id,
            label=toc.label,
            at=_point(toc.target) if toc.target is not None else None,
            section_id=toc.section_id,
            children=[node(child) for child in toc.children],
        )

    return ReaderTextDocumentOut(
        kind=navigation.kind,
        identity=identity,
        publication_generation=navigation.generation,
        title=title,
        units=units,
        sections=[
            ReaderSectionOut(
                id=section.section_id,
                label=section.label,
                depth=depth(section),
                at=_point(section.target),
                anchor_id=section.anchor_id,
            )
            for section in navigation.sections
        ],
        toc_nodes=[node(toc) for toc in navigation.toc_nodes],
        source_issues=navigation.source_issues,
        embeds=embeds,
        citation_occurrences=citations,
        x_article_content=x_article_content,
    )


def build_part_document(
    db: Session, *, scope: MediaTextScope, title: str, proof: NavigationProof | None = None
) -> tuple[ReaderPartDocumentOut, str]:
    """Build the clipped child document and return the source navigation key used for its sections."""
    media_id = scope.reading_media_id
    paths: dict[UUID, str] = {
        row.fragment_id: row.package_href
        for row in db.execute(
            text("SELECT fragment_id,package_href FROM epub_fragment_sources WHERE media_id=:id"),
            {"id": scope.source_media_id},
        )
    }
    units: list[ReaderPartUnitOut] = []
    for interval in scope.fragment_intervals:
        sliced = read_scope_fragment(db, scope, interval)
        units.append(
            ReaderPartUnitOut(
                id=str(interval.fragment_id),
                idx=len(units),
                html_sanitized=sliced.html_sanitized,
                canonical_text=sliced.canonical_text,
                char_count=len(sliced.canonical_text),
                source_start_offset=sliced.source_start_offset,
                href_path=paths.get(interval.fragment_id),
                t_start_ms=None,
                t_end_ms=None,
                speaker_label=None,
                x_post=None,
            )
        )
    anchors = {unit.id: set(canonicalize_structure(unit.html_sanitized).anchors) for unit in units}
    paths_to_units = {unit.href_path: unit.id for unit in units if unit.href_path is not None}
    for unit in units:
        root = fragment_fromstring(unit.html_sanitized, create_parent=True)
        for node in root.iter():
            for attribute, value in list(node.attrib.items()):
                node.set(
                    attribute,
                    value.replace(
                        f"/media/{scope.source_media_id}/assets/", f"/media/{media_id}/assets/"
                    ),
                )
            raw_href = node.get("href")
            if node.tag != "a" or raw_href is None:
                continue
            if node.get("data-reader-apparatus-item-id") is not None or node.xpath(
                ".//*[@data-reader-apparatus-item-id]"
            ):
                node.set("href", "#")
                continue
            href = urlsplit(raw_href)
            if href.scheme or href.netloc:
                continue
            target_id = (
                paths_to_units.get(href.path or unit.href_path or "")
                if scope.source_format == "epub"
                else unit.id
            )
            target_anchor = unquote(href.fragment)
            if target_id is None or (target_anchor and target_anchor not in anchors[target_id]):
                node.attrib.pop("href", None)
                continue
            node.set("href", "#")
            node.set("data-nexus-fragment-id", target_id)
            if target_anchor:
                node.set("data-nexus-anchor-id", target_anchor)
        unit.html_sanitized = inner_html(root)
    if proof is None:
        proof = read_media_navigation_proof(
            db,
            media_id=scope.source_media_id,
            kind=scope.source_format,
            generation=scope.source_generation,
        )
    by_id = {unit.id: unit for unit in units}
    sections: list[ReaderSectionOut] = []
    for section in proof.navigation.sections:
        unit = by_id.get(str(section.target.fragment_id))
        if (
            unit is not None
            and unit.source_start_offset
            <= section.target.offset
            < unit.source_start_offset + unit.char_count
        ):
            sections.append(
                ReaderSectionOut(
                    id=section.section_id,
                    label=section.label,
                    depth=0,
                    at=ReaderPointOut(
                        unit_id=unit.id, offset=section.target.offset - unit.source_start_offset
                    ),
                    anchor_id=section.anchor_id,
                )
            )
    first, last = scope.fragment_intervals[0], scope.fragment_intervals[-1]
    return ReaderPartDocumentOut(
        citation_occurrences=[],
        kind="text_part",
        source_format=scope.source_format,
        provenance=ReaderPartProvenanceOut(
            source_media_id=scope.source_media_id,
            source_generation=scope.source_generation,
            extent=ReaderPartExtentOut(
                start=ReaderPartExtentPointOut(
                    fragment_id=first.fragment_id, offset=first.start_offset
                ),
                end=ReaderPartExtentPointOut(fragment_id=last.fragment_id, offset=last.end_offset),
            ),
        ),
        identity=f"g{scope.body_generation}",
        title=title,
        units=units,
        sections=sections,
        toc_nodes=[
            ReaderTocNodeOut(
                id=section.id,
                label=section.label,
                at=section.at,
                section_id=section.id,
                children=[],
            )
            for section in sections
        ],
        source_issues=[],
        embeds=[],
        x_capture=None,
        x_article_content=None,
    ), proof.key


def reader_citation_occurrences(
    db: Session,
    *,
    viewer_id: UUID | None,
    media_id: UUID | None,
    units: Sequence[ReaderUnitOut | ReaderSourceUnit],
) -> list[ReaderCitationOccurrenceOut]:
    """Current source membership and exact source points, independent of target capture."""
    from nexus.services.resource_graph.citations import build_citation_outs_for_sources
    from nexus.services.resource_graph.refs import ResourceRef

    if viewer_id is None:
        return []
    source_units: dict[str, list[ReaderUnitOut | ReaderSourceUnit]] = {}
    for unit in units:
        if unit.x_post and unit.x_post.relation == "primary" and unit.x_post.owner:
            source_units.setdefault(f"fragment:{unit.x_post.owner.fragment_id}", []).append(unit)
    sources = [ResourceRef("fragment", UUID(ref.removeprefix("fragment:"))) for ref in source_units]
    if media_id is not None:
        sources.append(ResourceRef("media", media_id))
    citations = build_citation_outs_for_sources(db, viewer_id=viewer_id, sources=sources)
    points: dict[UUID, ReaderPointOut] = {}
    unit_lengths = {unit.id: unit.char_count for unit in units}
    if media_id is not None:
        for row in db.execute(
            text("""
            SELECT citation_id,fragment_id,canonical_end_offset FROM document_embeds
            WHERE media_id=:media AND citation_id IS NOT NULL
        """),
            {"media": media_id},
        ):
            if row.fragment_id is not None and row.canonical_end_offset is not None:
                unit_id = str(row.fragment_id)
                if (
                    unit_id in unit_lengths
                    and 0 <= row.canonical_end_offset <= unit_lengths[unit_id]
                ):
                    points[row.citation_id] = ReaderPointOut(
                        unit_id=unit_id, offset=row.canonical_end_offset
                    )
    result: list[ReaderCitationOccurrenceOut] = []
    for source in sources:
        for citation in citations[source.uri]:
            native = source_units.get(source.uri, [])
            point = (
                ReaderPointOut(unit_id=native[0].id, offset=native[0].char_count)
                if len(native) == 1
                else points.get(citation.edge_id)
            )
            result.append(ReaderCitationOccurrenceOut(citation=citation, at=point))
    return result


def transcript_identity(unit_ids: list[str]) -> str:
    """A transcript's identity: a digest of its segment ids in reading order."""
    return f"t{hashlib.sha256('\n'.join(unit_ids).encode()).hexdigest()[:24]}"


def _x_article_embeds(
    db: Session,
    *,
    units: list[ReaderUnitOut],
    viewer_id: UUID | None,
    reading_media_id: UUID | None = None,
) -> list[DocumentEmbedOut]:
    """Project proved carrier article associations onto their displayed occurrences."""
    from nexus.db.models import Media, ProcessingStatus
    from nexus.services.x_identity import canonical_x_article_url
    from nexus.services.x_source import x_article_link

    result: list[DocumentEmbedOut] = []
    if reading_media_id is None:
        return result
    for unit in units:
        owner = unit.x_post.owner if unit.x_post and unit.x_post.relation == "primary" else None
        if owner is None:
            continue
        assert unit.x_post is not None
        link = x_article_link(
            db,
            capture_id=owner.capture_id,
            source_revision_id=unit.x_post.source_revision_id,
            reading_media_id=reading_media_id,
        )
        if link is None:
            continue
        article_id, article_media_id = link
        url = canonical_x_article_url(article_id)
        readable = (
            article_media_id is not None
            and viewer_id is not None
            and can_read_media(db, viewer_id, article_media_id)
        )
        media = db.get(Media, article_media_id) if readable else None
        ready = media is not None and media.processing_status is ProcessingStatus.ready_for_reading
        slot = f"{unit.id}:article:{article_id}"
        present_url = {"status": "present", "value": url, "error_code": None, "reason": None}
        absent_text = {"kind": "absent", "value": None, "reason": "not_applicable"}
        result.append(
            DocumentEmbedOut.model_validate(
                {
                    "id": uuid5(NAMESPACE_URL, f"nexus:x-article:{slot}"),
                    "media_id": None,
                    "fragment_id": owner.fragment_id,
                    "occurrence_key": slot,
                    "ordinal": len(result),
                    "provider": "x",
                    "kind": "link_preview",
                    "source_shape": "provider_json",
                    "resolution_status": None,
                    "source_url": present_url,
                    "canonical_url": present_url,
                    "provider_target_ref": {
                        "kind": "present",
                        "value": f"article:{article_id}",
                        "reason": None,
                    },
                    "title": absent_text,
                    "description": absent_text,
                    "thumbnail_url": {
                        "status": "absent",
                        "value": None,
                        "error_code": None,
                        "reason": "not_applicable",
                    },
                    "authored_text": absent_text,
                    "error_code": absent_text,
                    "retrieval": None,
                    "locator": {
                        "kind": "unanchored",
                        "unit_id": unit.id,
                        "fragment_id": None,
                        "canonical_start_offset": None,
                        "canonical_end_offset": None,
                        "document_order_key": slot,
                        "placeholder_text": "x article",
                    },
                    "target": {
                        "status": "exact" if ready else "partial" if media else "forbidden",
                        "media_id": article_media_id if media else None,
                        "capture_id": None,
                        "resource_ref": f"media:{article_media_id}" if media else None,
                        "href": f"/media/{article_media_id}" if ready else None,
                        "kind": media.kind if media else None,
                        "title": media.title if ready and media is not None else None,
                        "byline": None,
                        "x_article_content": x_article_content_facts(
                            db, media_ids=[article_media_id]
                        ).get(article_media_id)
                        if ready and article_media_id
                        else None,
                        "thumbnail_url": None,
                        "playback": None,
                    },
                    "display": {
                        "mode": None,
                        "label": "x article",
                        "description": None,
                        "actions": [
                            {
                                "kind": "open_child_media",
                                "label": "open article",
                                "href": f"/media/{article_media_id}",
                            }
                        ]
                        if ready
                        else [{"kind": "open_original", "label": "open on x", "href": url}],
                    },
                }
            )
        )
    return result


def x_occurrence_id(
    media_id: UUID,
    capture_id: UUID,
    *,
    parent_unit_id: str | None = None,
    relation: str = "primary",
    embed_occurrence_key: str | None = None,
) -> str:
    return str(
        uuid5(
            NAMESPACE_URL,
            f"nexus:x:{media_id}:{parent_unit_id or ''}:{capture_id}:{relation}:{embed_occurrence_key or ''}",
        )
    )


def _capture_units[UnitT: ReaderUnitOut | ReaderSourceUnit](
    db: Session,
    *,
    capture_id: UUID,
    occurrence_id: str,
    relation: Literal["primary", "quoted", "replied_to", "retweeted", "embedded"],
    parent_unit_id: str | None,
    insertion_offset: int | None,
    embed_occurrence_key: str | None,
    viewer_id: UUID | None,
    expand: bool = True,
    public_grant_id: UUID | None = None,
    materialize_x_assets: bool = False,
    source_projection: _SourceProjection[UnitT],
) -> list[UnitT]:
    from nexus.services.x_source import readable_x_capture_ids_sql, x_evidence_capture_match_sql

    visible = "" if viewer_id is None else f"AND c.id IN ({readable_x_capture_ids_sql()})"
    if public_grant_id is not None:
        visible += " AND c.id IN (SELECT capture_id FROM resource_grant_captures WHERE grant_id=:public_grant_id)"
    row = db.execute(
        text(f"""
        SELECT c.id AS capture_id,c.source_revision_id,c.captured_at,
               c.payload->>'kind' AS capture_kind,c.payload #> '{{content,author}}' AS author,
               c.payload #>> '{{content,created_at}}' AS created_at,
               c.payload->>'attribution_text' AS attribution_text,
               c.payload->>'parent_source_url' AS parent_source_url,
               c.payload->>'parent_title' AS parent_title,
               p.edit_history_ids->>0 AS logical_post_id,p.edit_history_ids,f.id AS fragment_id,
               char_length(f.canonical_text) AS char_count,
               CAST(:occurrence_id AS text) AS occurrence_id,
               {source_projection.columns},a.availability,a.checked_at
        FROM x_post_captures c JOIN x_post_sources p ON p.id=c.post_id
        JOIN fragments f ON f.x_post_capture_id=c.id
        LEFT JOIN x_post_aliases a ON a.revision_id=c.source_revision_id AND a.post_id=c.post_id
        WHERE c.id=:capture_id {visible}
    """),
        {
            "capture_id": capture_id,
            "viewer_id": viewer_id,
            "public_grant_id": public_grant_id,
            "occurrence_id": occurrence_id,
        },
    ).one_or_none()
    if row is None:
        return []
    complete = row.capture_kind == "complete_post"
    author = XSourceAuthor.model_validate(row.author) if complete else None
    created_at = _CREATED_AT.validate_python(row.created_at) if complete else None
    attribution = None if complete else row.attribution_text
    parent_source_url = None if complete else row.parent_source_url
    parent_title = None if complete else row.parent_title
    contexts = db.execute(
        text(f"""
        SELECT context.*, c.id IS NOT NULL AS body_available
        FROM x_post_capture_contexts context
        LEFT JOIN resource_edges e ON e.id=context.citation_id
        LEFT JOIN fragments evidence_body
            ON {x_evidence_capture_match_sql("e.snapshot->'evidence'", "evidence_body")}
        LEFT JOIN x_post_captures c
            ON c.id=COALESCE(context.target_capture_id,evidence_body.x_post_capture_id)
            AND c.source_revision_id=context.referenced_revision_id {visible}
        WHERE context.capture_id=:id ORDER BY context.ordinal
    """),
        {"id": capture_id, "viewer_id": viewer_id, "public_grant_id": public_grant_id},
    ).all()
    children: list[UnitT] = []
    references: list[ReaderXReferenceOut] = []
    for context in contexts:
        child_id = (
            x_occurrence_id(
                capture_id,
                context.target_capture_id,
                parent_unit_id=occurrence_id,
                relation=context.relation,
            )
            if context.target_capture_id
            else None
        )
        child = (
            _capture_units(
                db,
                capture_id=context.target_capture_id,
                occurrence_id=child_id,
                relation=context.relation,
                parent_unit_id=occurrence_id,
                insertion_offset=row.char_count,
                embed_occurrence_key=None,
                viewer_id=viewer_id,
                expand=False,
                public_grant_id=public_grant_id,
                materialize_x_assets=materialize_x_assets,
                source_projection=source_projection,
            )
            if child_id and expand
            else []
        )
        # Context expansion is one hop; children retain links to their own references.
        children.extend(child)
        references.append(
            ReaderXReferenceOut(
                relation=context.relation,
                referenced_revision_id=context.referenced_revision_id,
                source_url=f"https://x.com/i/status/{context.referenced_revision_id}",
                target_unit_id=child_id if child else None,
                availability="available"
                if context.body_available
                else ("unavailable" if context.outcome == "unavailable" else "not_captured"),
            )
        )
    metadata = ReaderXPostOut(
        logical_post_id=row.logical_post_id,
        source_revision_id=row.source_revision_id,
        relation=relation,
        parent_unit_id=parent_unit_id,
        embed_occurrence_key=embed_occurrence_key,
        insertion_offset=insertion_offset,
        referenced_revision_id=None,
        checked_in_capture=None,
        source_url=f"https://x.com/i/status/{row.source_revision_id}",
        author=author,
        attribution_text=attribution,
        parent_source_url=parent_source_url,
        parent_title=parent_title,
        capture_kind=row.capture_kind,
        created_at=created_at,
        is_edited=row.edit_history_ids is not None and len(row.edit_history_ids) > 1,
        availability=row.availability,
        body_captured_at=row.captured_at,
        checked_at=row.checked_at,
        references=references,
        owner=ReaderXPostOwnerOut(capture_id=capture_id, fragment_id=row.fragment_id),
    )
    unit = source_projection.build(db, row, metadata, materialize_x_assets)
    return [unit, *children]


def read_capture_document(
    db: Session, viewer_id: UUID, capture_id: UUID, *, materialize_x_assets: bool = False
) -> ReaderCaptureDocumentOut:
    units = _capture_units(
        db,
        capture_id=capture_id,
        occurrence_id=str(capture_id),
        relation="primary",
        parent_unit_id=None,
        insertion_offset=None,
        embed_occurrence_key=None,
        viewer_id=viewer_id,
        source_projection=_RICH_SOURCE,
        materialize_x_assets=materialize_x_assets,
    )
    if not units:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Source not found")
    for index, unit in enumerate(units):
        unit.idx = index
    return ReaderCaptureDocumentOut(
        kind="x_capture",
        capture_id=capture_id,
        publication_generation=None,
        identity=f"capture:{capture_id}:"
        + hashlib.sha256(
            "\n".join(
                f"{unit.id}:{unit.x_post.owner.capture_id}"
                for unit in units
                if unit.x_post is not None and unit.x_post.owner is not None
            ).encode()
        ).hexdigest()[:24],
        title="post",
        citation_occurrences=reader_citation_occurrences(
            db, viewer_id=viewer_id, media_id=None, units=units
        ),
        units=units,
        sections=[],
        toc_nodes=[],
        source_issues=[],
        embeds=_x_article_embeds(db, units=units, viewer_id=viewer_id),
        x_capture=None,
        x_article_content=None,
    )


def _native_x_units[UnitT: ReaderUnitOut | ReaderSourceUnit](
    db: Session,
    *,
    media_id: UUID,
    viewer_id: UUID | None,
    public_grant_id: UUID | None = None,
    materialize_x_assets: bool = False,
    source_projection: _SourceProjection[UnitT],
) -> tuple[list[UnitT], ReaderXCaptureOut] | None:
    thread = db.execute(
        text("SELECT * FROM x_thread_sources WHERE media_id=:id"), {"id": media_id}
    ).one_or_none()
    binding = db.execute(
        text("SELECT capture_id FROM x_post_media WHERE media_id=:id"), {"id": media_id}
    ).one_or_none()
    if thread is None and binding is None:
        return None
    members: list[tuple[UUID, UUID]]
    if thread is not None:
        members = [
            (row.id, row.capture_id)
            for row in db.execute(
                text(
                    "SELECT id, capture_id FROM x_thread_posts WHERE thread_media_id=:id ORDER BY ordinal"
                ),
                {"id": media_id},
            )
        ]
    else:
        assert binding is not None
        members = [(media_id, binding.capture_id)]
    coverage = XSourceCoverage.model_validate_json(json.dumps(thread.coverage)) if thread else None
    post_ids = dict(
        db.execute(
            text("SELECT id, post_id FROM x_post_captures WHERE id=ANY(:ids)"),
            {"ids": [capture for _, capture in members]},
        )
        .tuples()
        .all()
    )
    units: list[UnitT] = []
    for occurrence, capture in members:
        selected = _capture_units(
            db,
            capture_id=capture,
            occurrence_id=str(occurrence),
            relation="primary",
            parent_unit_id=None,
            insertion_offset=None,
            embed_occurrence_key=None,
            viewer_id=viewer_id,
            public_grant_id=public_grant_id,
            materialize_x_assets=materialize_x_assets,
            source_projection=source_projection,
        )
        if not selected:
            raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Source post unavailable")
        if coverage is not None and thread is not None and thread.membership_checked_at is not None:
            assert selected[0].x_post is not None
            selected[0].x_post.checked_in_capture = (
                post_ids[capture] not in coverage.unchecked_primary_post_ids
            )
        units.extend(selected)
    primary_by_revision = {
        unit.x_post.source_revision_id: unit.id
        for unit in units
        if unit.x_post is not None and unit.x_post.relation == "primary"
    }
    redundant: set[str] = set()
    for unit in units:
        if unit.x_post is None or unit.x_post.relation != "primary":
            continue
        references = []
        for ref in unit.x_post.references:
            target = (
                primary_by_revision.get(ref.referenced_revision_id)
                if ref.relation == "replied_to"
                else None
            )
            if target is not None:
                if ref.target_unit_id is not None:
                    redundant.add(ref.target_unit_id)
                ref = ref.model_copy(update={"target_unit_id": target, "availability": "available"})
            references.append(ref)
        unit.x_post = unit.x_post.model_copy(update={"references": references})
    units = [unit for unit in units if unit.id not in redundant]
    for index, unit in enumerate(units):
        unit.idx = index
    root = (
        db.scalar(
            text("SELECT source_revision_id FROM x_post_captures WHERE id=:id"),
            {"id": thread.root_capture_id},
        )
        if thread and thread.root_capture_id
        else None
    )
    refs = [
        ref
        for unit in units
        if unit.x_post and unit.x_post.relation == "primary"
        for ref in unit.x_post.references
    ]
    if thread is not None:
        saved_at = thread.published_at
    else:
        assert binding is not None
        saved_at = db.scalar(
            text("SELECT captured_at FROM x_post_captures WHERE id=:id"), {"id": binding.capture_id}
        )
    return units, ReaderXCaptureOut(
        scope="author_thread" if thread else "post",
        saved_at=saved_at,
        primary_post_count=len(members),
        root_revision_id=root,
        search_exhausted=coverage.search_exhausted if coverage else None,
        limits=list(coverage.limits) if coverage else [],
        unresolved_parent_count=len(coverage.unresolved_parent_revision_ids) if coverage else 0,
        unchecked_post_count=len(coverage.unchecked_primary_post_ids) if coverage else 0,
        unavailable_context_count=sum(ref.availability == "unavailable" for ref in refs),
        uncaptured_context_count=sum(ref.availability == "not_captured" for ref in refs),
    )


def _with_x_embeds[UnitT: ReaderUnitOut | ReaderSourceUnit](
    db: Session,
    *,
    media_id: UUID,
    units: list[UnitT],
    viewer_id: UUID | None,
    public_grant_id: UUID | None = None,
    materialize_x_assets: bool = False,
    source_projection: _SourceProjection[UnitT],
) -> list[UnitT]:
    rows = db.execute(
        text("""SELECT id,fragment_id,canonical_end_offset,target_x_post_capture_id,occurrence_key FROM document_embeds WHERE media_id=:id AND provider='x'
        AND embed_kind='post' AND target_x_post_capture_id IS NOT NULL
        AND canonical_end_offset IS NOT NULL ORDER BY canonical_end_offset, document_order_key"""),
        {"id": media_id},
    ).all()
    result: list[UnitT] = []
    for unit in units:
        result.append(unit)
        for row in rows:
            if (
                str(row.fragment_id) != unit.id
                or not 0 <= row.canonical_end_offset <= unit.char_count
            ):
                continue
            result.extend(
                _capture_units(
                    db,
                    capture_id=row.target_x_post_capture_id,
                    occurrence_id=str(row.id),
                    relation="embedded",
                    parent_unit_id=unit.id,
                    insertion_offset=row.canonical_end_offset,
                    embed_occurrence_key=row.occurrence_key,
                    viewer_id=viewer_id,
                    public_grant_id=public_grant_id,
                    materialize_x_assets=materialize_x_assets,
                    source_projection=source_projection,
                )
            )
    for index, unit in enumerate(result):
        unit.idx = index
    return result


def reading_source_ranges[UnitT: ReaderUnitOut | ReaderSourceUnit](
    units: list[UnitT],
) -> list[tuple[UnitT, int, int]]:
    """The bounded direct-X reading order; all offsets remain source-local."""
    result: list[tuple[UnitT, int, int]] = []
    children: dict[str, list[UnitT]] = {}
    for unit in units:
        if unit.x_post is not None and unit.x_post.parent_unit_id is not None:
            children.setdefault(unit.x_post.parent_unit_id, []).append(unit)

    def append(unit: UnitT) -> None:
        start = 0
        for child in children.get(unit.id, []):
            slot = child.x_post.insertion_offset if child.x_post is not None else None
            if slot is None or not start <= slot <= unit.char_count:
                raise AssertionError("X occurrence has invalid source placement")
            result.append((unit, start, slot))
            append(child)
            start = slot
        result.append((unit, start, unit.char_count))

    for unit in units:
        if unit.x_post is None or unit.x_post.parent_unit_id is None:
            append(unit)
    return result


def _units(
    db: Session, *, media_id: UUID, viewer_id: UUID | None
) -> tuple[list[ReaderUnitOut], list[DocumentEmbedOut]]:
    """Build the unit list for text sources that compose native occurrences."""
    units = list(_rich_fragment_units(db, media_id, epub_links=None))
    return units, _reader_embeds(db, viewer_id, [UUID(unit.id) for unit in units])


def _reader_embeds(
    db: Session, viewer_id: UUID | None, fragment_ids: list[UUID]
) -> list[DocumentEmbedOut]:
    if viewer_id is None:
        return []
    by_fragment = list_document_embeds_for_fragments(
        db, viewer_id=viewer_id, fragment_ids=fragment_ids
    )
    return [embed for fragment_id in fragment_ids for embed in by_fragment.get(fragment_id, [])]


def _rich_fragment_units(
    db: Session, media_id: UUID, *, epub_links: Mapping[str, UUID] | None
) -> Generator[ReaderUnitOut]:
    with db.execute(
        text(
            "SELECT f.id, f.idx, f.html_sanitized, f.canonical_text, f.t_start_ms, f.t_end_ms,"
            " f.speaker_label, source.package_href " + _UNIT_ROWS_SQL
        ),
        {"media_id": media_id},
        execution_options={"yield_per": 1},
    ).mappings() as rows:
        for index, row in enumerate(rows):
            yield ReaderUnitOut(
                id=str(row["id"]),
                idx=index if epub_links is not None else row["idx"],
                html_sanitized=rewrite_epub_fragment_links(
                    row["html_sanitized"],
                    href_path=row["package_href"],
                    fragment_ids_by_path=epub_links,
                )
                if epub_links is not None
                else row["html_sanitized"],
                canonical_text=row["canonical_text"],
                char_count=len(row["canonical_text"]),
                href_path=row["package_href"],
                t_start_ms=row["t_start_ms"],
                t_end_ms=row["t_end_ms"],
                speaker_label=row["speaker_label"],
            )


def _point(point: NavigationTextPointOut) -> ReaderPointOut:
    return ReaderPointOut(unit_id=str(point.fragment_id), offset=point.offset)


def ask_fragment_context(
    db: Session,
    *,
    viewer_id: UUID,
    reading: ResourceRef,
    fragment_id: UUID,
    start: int,
    end: int,
    exact: str,
) -> list[tuple[str, str]]:
    """Read only the words on either side of a proved interval in this reading."""
    from nexus.services.media_text_scope import passage_scope_rows_sql
    from nexus.services.resource_items.items import ref_visible
    from nexus.services.x_source import readable_x_capture_ids_sql

    if reading.scheme not in ("media", "fragment") or not ref_visible(
        db, viewer_id=viewer_id, ref=reading
    ):
        return []
    if reading.scheme == "media":
        scopes = passage_scope_rows_sql("SELECT CAST(:reading AS uuid) AS media_id")
    elif reading.id == fragment_id:
        scopes = """SELECT id AS fragment_id,0 AS start_offset,char_length(canonical_text) AS end_offset
            FROM fragments WHERE id=:reading AND x_post_capture_id IS NOT NULL"""
    else:
        return []
    row = db.execute(
        text(f"""
        SELECT f.idx,f.t_start_ms,f.t_end_ms,f.x_post_capture_id,
            substring(f.canonical_text FROM greatest(s.start_offset,:lo-512)+1 FOR least(512,:lo-s.start_offset)) AS before,
            substring(f.canonical_text FROM :hi+1 FOR least(512,s.end_offset-:hi)) AS after,
            :lo-s.start_offset>512 AS cut_before,s.end_offset-:hi>512 AS cut_after,
            char_length(f.canonical_text) AS length
        FROM ({scopes}) s JOIN fragments f ON f.id=s.fragment_id
        WHERE f.id=:fragment AND s.start_offset<=:lo AND :hi<=s.end_offset
          AND substring(f.canonical_text FROM :lo+1 FOR :hi-:lo)=:exact
          AND (f.x_post_capture_id IS NULL OR f.x_post_capture_id IN ({readable_x_capture_ids_sql()}))
          AND NOT EXISTS (SELECT 1 FROM media_parts p LEFT JOIN reader_publications rp ON rp.media_id=p.source_media_id
                          WHERE p.media_id=:reading AND p.source_generation IS DISTINCT FROM rp.generation)
        ORDER BY s.end_offset-s.start_offset,s.start_offset LIMIT 1
    """),
        {
            "viewer_id": viewer_id,
            "reading": reading.id,
            "fragment": fragment_id,
            "lo": start,
            "hi": end,
            "exact": exact,
        },
    ).first()
    if row is None:
        return []
    place = f"section {row.idx + 1} · fragment:{fragment_id} · characters {start}–{end}"
    if row.t_start_ms is not None and row.t_end_ms is not None:
        place += f" · {row.t_start_ms}–{row.t_end_ms} ms"
    result = [("location", place)]
    if row.before:
        result.append(("before selection", ("[…] " if row.cut_before else "") + row.before))
    if row.after:
        result.append(("after selection", row.after + (" […]" if row.cut_after else "")))

    # Document embeds are placed after the source character that carries them.
    # A quoted post is attached to the end of its primary capture.
    from nexus.services.resource_graph.citations import citation_source_visible_sql
    from nexus.services.resource_graph.liveness import edge_live_sql
    from nexus.services.resource_items.evidence import publisher_prompt_evidence

    rows = db.execute(
        text(f"""
        WITH occurrence AS (
            SELECT citation_id,canonical_end_offset AS point,'media' AS scheme,media_id AS owner
            FROM document_embeds WHERE media_id=:reading AND fragment_id=:fragment AND citation_id IS NOT NULL
              AND canonical_end_offset>:lo AND canonical_end_offset<=:hi
            UNION ALL
            SELECT citation_id,:length,'fragment',CAST(:fragment AS uuid)
            FROM x_post_capture_contexts WHERE capture_id=:capture AND citation_id IS NOT NULL
              AND :hi=:length AND (:direct OR EXISTS (SELECT 1 FROM x_post_media
                      WHERE media_id=:reading AND capture_id=:capture)
                  OR EXISTS (SELECT 1 FROM x_thread_posts WHERE thread_media_id=:reading AND capture_id=:capture))
        )
        SELECT e.id,e.ordinal,e.snapshot FROM occurrence o JOIN resource_edges e
            ON e.id=o.citation_id AND e.source_id=o.owner AND e.source_scheme=o.scheme
        WHERE e.origin='citation' AND e.ordinal IS NOT NULL AND {citation_source_visible_sql("e")}
            AND {edge_live_sql("e")} ORDER BY o.point,e.ordinal,e.id
    """),
        {
            "viewer_id": viewer_id,
            "reading": reading.id,
            "fragment": fragment_id,
            "capture": row.x_post_capture_id,
            "lo": start,
            "hi": end,
            "length": row.length,
            "direct": reading.scheme == "fragment",
        },
    ).all()
    for citation in rows:
        retained = publisher_prompt_evidence(
            db, viewer_id=viewer_id, edge_id=citation.id, snapshot=citation.snapshot
        )
        if retained:
            result.append((f"publisher citation {citation.ordinal}", retained))
    return result
