"""Per-kind media read access for the inspect and read tools.

Missing, forbidden, or not-ready media yields ``None``; a tool never sees an
expected availability exception from here. X compositions use the reader's one
publication projection and reading order. Metadata identifies each source;
section pointers name its canonical fragment, never a displayed occurrence. A piece
reads exactly its text scope and maps as one section read through the piece itself:
a source fragment pointer would read beyond its bounds.
The caller owns the coherent read snapshot.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from typing import TYPE_CHECKING
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.errors import ApiError, ApiErrorCode
from nexus.schemas.reader_document import ReaderXPostOut
from nexus.services.capabilities import is_text_document_ready
from nexus.services.media_document_metrics import load_media_summary_metrics
from nexus.services.media_text_scope import text_scope_rows_sql
from nexus.services.pdf_readiness import is_pdf_quote_text_ready
from nexus.services.reader_navigation import get_media_navigation_for_viewer
from nexus.services.transcript_navigation import read_transcript_navigation_source

if TYPE_CHECKING:
    from nexus.services.reader_document import ReaderSourceUnit, ReaderTextPlan


READ_DOCUMENT_MAX_CHARS = 50_000  # Full reads refuse before body hydration.
_PAGE_GROUP_CHARS = 6_000  # PDF pages are grouped into read sections up to ~this size
_MAX_MAP_SECTIONS = 200  # cap the read map; the model app_searches for the rest


class DocumentTooLarge(ValueError):
    """A full read exceeds its character allowance; no body was hydrated."""


def _preview_sql(body: str) -> str:
    """Select only the first nonblank line, bounded at its SQL producer."""
    return f"left(btrim((regexp_match({body}, '[^\\n\\r]*[^\\n\\r\\s][^\\n\\r]*'))[1]),160)"


@dataclass(frozen=True)
class MediaReadMapSection:
    label: str
    section_kind: str  # "heading" | "page_range" | "transcript_segment"
    read_uri: str  # fragment:<id> | page_range:<media>:<a>-<b>
    preview: str
    ordinal: int = 0
    fragment_id: UUID | None = None
    page_start: int | None = None
    page_end: int | None = None
    t_start_ms: int | None = None
    t_end_ms: int | None = None
    parent_label: str | None = None


@dataclass(frozen=True)
class MediaReadMap:
    media_id: UUID
    kind: str
    title: str
    sections: list[MediaReadMapSection] = field(default_factory=list)
    total_sections: int = 0  # full count before the _MAX_MAP_SECTIONS cap


@dataclass(frozen=True)
class DocumentRead:
    media_id: UUID
    kind: str
    title: str
    body: str
    char_count: int


@dataclass(frozen=True)
class MediaDocumentSummary:
    section_count: int | None
    word_count: int | None


@dataclass(frozen=True)
class _Readable:
    kind: str
    title: str
    has_x_composition: bool


def _readable(db: Session, viewer_id: UUID, media_id: UUID) -> _Readable | None:
    """The media's kind and title when this viewer may read its current text."""
    if not can_read_media(db, viewer_id, media_id):
        return None
    row = db.execute(
        text(
            "SELECT m.kind, m.title, m.processing_status, mts.transcript_state,"
            " mts.transcript_coverage,"
            " (EXISTS (SELECT 1 FROM x_thread_sources x WHERE x.media_id=m.id)"
            " OR EXISTS (SELECT 1 FROM x_post_media x WHERE x.media_id=m.id)"
            " OR EXISTS (SELECT 1 FROM document_embeds e WHERE e.media_id=m.id"
            " AND e.provider='x')) AS has_x_composition FROM media m"
            " LEFT JOIN media_transcript_states mts ON mts.media_id = m.id WHERE m.id = :id"
        ),
        {"id": media_id},
    ).first()
    if row is None:
        return None
    kind = str(row.kind)
    if not is_text_document_ready(
        kind, row.processing_status, row.transcript_state, row.transcript_coverage
    ):
        return None
    if kind == "pdf" and not is_pdf_quote_text_ready(db, media_id):
        return None
    return _Readable(kind=kind, title=str(row.title), has_x_composition=bool(row.has_x_composition))


def get_media_read_map_for_viewer(
    db: Session, viewer_id: UUID, media_id: UUID
) -> MediaReadMap | None:
    readable = _readable(db, viewer_id, media_id)
    if readable is None:
        return None
    total_sections = None
    if readable.has_x_composition:
        document = _composition(db, viewer_id, media_id)
        if document is None:
            return None
        sections = _composed_sections(db, document)
    elif readable.kind in ("web_article", "epub"):
        sections = _heading_sections(db, viewer_id, media_id)
        if sections is None:
            return None
    elif readable.kind == "pdf":
        sections, total_sections = _page_sections(db, media_id)
    elif readable.kind == "text_part":
        sections = [
            MediaReadMapSection(
                label=readable.title,
                section_kind="heading",
                read_uri=f"media:{media_id}",
                preview=_scope_preview(db, media_id),
            )
        ]
    else:
        sections = _transcript_sections(db, media_id)
    numbered = [
        replace(section, ordinal=ordinal)
        for ordinal, section in enumerate(sections[:_MAX_MAP_SECTIONS], 1)
    ]
    return MediaReadMap(
        media_id=media_id,
        kind=readable.kind,
        title=readable.title,
        sections=numbered,
        total_sections=len(sections) if total_sections is None else total_sections,
    )


def load_media_document_summary(
    db: Session, viewer_id: UUID, media_id: UUID
) -> MediaDocumentSummary | None:
    """The same metrics inspect/read report, for the resource-graph pointer summary."""
    readable = _readable(db, viewer_id, media_id)
    if readable is None:
        return None
    metrics = load_media_summary_metrics(db, media_id)
    section_count = metrics.source_section_count
    if readable.has_x_composition:
        document = _composition(db, viewer_id, media_id)
        section_count = None if document is None else len(_composed_sections(db, document))
    elif readable.kind in ("web_article", "epub"):
        try:
            section_count = len(get_media_navigation_for_viewer(db, viewer_id, media_id).sections)
        except ApiError:
            # justify-ignore-error: navigation is not ready; the section count is absent.
            section_count = None
    return MediaDocumentSummary(section_count=section_count, word_count=metrics.word_count)


def load_media_document(db: Session, viewer_id: UUID, media_id: UUID) -> DocumentRead | None:
    readable = _readable(db, viewer_id, media_id)
    if readable is None:
        return None
    if readable.has_x_composition:
        document = _composition(db, viewer_id, media_id)
        if document is None:
            return None
        body = _composed_text(db, document)
    elif readable.kind == "pdf":
        count = db.scalar(
            text("SELECT COALESCE(char_length(plain_text),0) FROM media WHERE id=:id"),
            {"id": media_id},
        )
        if count > READ_DOCUMENT_MAX_CHARS:
            raise DocumentTooLarge(str(media_id))
        body = str(
            db.scalar(text("SELECT plain_text FROM media WHERE id=:id"), {"id": media_id}) or ""
        )
    elif readable.kind == "text_part":
        body = _scope_text(db, media_id)
    else:
        body = _join_fragments(db, media_id)
    return DocumentRead(media_id, readable.kind, readable.title, body, len(body))


def _composition(db: Session, viewer_id: UUID, media_id: UUID) -> ReaderTextPlan | None:
    from nexus.services.reader_document import read_reader_text_plan

    try:
        return read_reader_text_plan(db, viewer_id, media_id)
    except ApiError as exc:
        if exc.code not in (ApiErrorCode.E_MEDIA_NOT_FOUND, ApiErrorCode.E_MEDIA_NOT_READY):
            raise
        # justify-ignore-error: absent or unreadable source composition is unavailable to tools.
        return None


def _post_label(post: ReaderXPostOut) -> str:
    relation = {
        "primary": "post",
        "quoted": "quoted post",
        "replied_to": "replying to",
        "retweeted": "reposted post",
        "embedded": "embedded post",
    }[post.relation]
    if post.author is not None:
        return f"{relation} by {post.author.name} (@{post.author.username})"
    return f"{relation} · {post.attribution_text or 'captured excerpt'}"


def _composed_text(db: Session, document: ReaderTextPlan) -> str:
    from nexus.services.reader_document import reading_source_ranges

    parts: list[tuple[str, ReaderSourceUnit | None, int, int]] = []
    emitted_posts: set[str] = set()
    if capture := document.x_capture:
        coverage: list[str] = []
        if capture.limits:
            coverage.append("capture limit reached")
        if capture.unresolved_parent_count:
            coverage.append("some reply connections could not be checked")
        if capture.unchecked_post_count:
            coverage.append(f"{capture.unchecked_post_count} saved posts were not checked")
        if coverage:
            parts.append(("capture: " + "; ".join(coverage), None, 0, 0))
    for unit, start, end in reading_source_ranges(document.units):
        post = unit.x_post
        if post is None:
            if end > start:
                parts.append(("", unit, start, end))
            continue
        if unit.id in emitted_posts:
            continue
        emitted_posts.add(unit.id)
        if post.owner is None:
            # justify-defect: private reader projections bind every displayed source.
            raise AssertionError("Tool read has no canonical X source owner")
        lines = [
            _post_label(post),
            f"source: {post.source_url}",
            f"read: fragment:{post.owner.fragment_id}",
        ]
        if post.is_edited:
            lines.append("edited on x")
        if post.availability == "unavailable":
            lines.append("unavailable on x; showing the saved body")
        if post.checked_in_capture is False:
            lines.append("not checked in this capture")
        for reference in post.references:
            relation = {
                "quoted": "quotes",
                "replied_to": "replies to",
                "retweeted": "reposts",
            }[reference.relation]
            availability = (
                " (unavailable on x)"
                if reference.availability == "unavailable"
                else " (not captured)"
                if reference.availability == "not_captured"
                else ""
            )
            lines.append(f"{relation}: {reference.source_url}{availability}")
        parts.append(("\n".join(lines) + "\n\n", unit, start, end))
    if document.source_links:
        parts.append(
            (
                "source links:\n"
                + "\n".join(f"embedded post: {url}" for url in document.source_links),
                None,
                0,
                0,
            )
        )
    size = (
        sum(len(header) + end - start for header, _, start, end in parts)
        + max(0, len(parts) - 1) * 2
    )
    if size > READ_DOCUMENT_MAX_CHARS:
        raise DocumentTooLarge("reader composition")
    bodies = []
    for header, unit, start, end in parts:
        body = (
            ""
            if unit is None
            else db.scalar(
                text(
                    "SELECT substring(canonical_text FROM :start+1 FOR :size) FROM fragments WHERE id=:id"
                ),
                {"id": unit.fragment_id, "start": start, "size": end - start},
            )
        )
        assert body is not None
        bodies.append(header + body)
    return "\n\n".join(bodies)


def _composed_sections(db: Session, document: ReaderTextPlan) -> list[MediaReadMapSection]:
    from nexus.services.reader_document import reading_source_ranges

    previews = _fragment_previews(db, [unit.fragment_id for unit in document.units])
    sections: list[MediaReadMapSection] = []
    emitted_posts: set[str] = set()
    for unit, start, end in reading_source_ranges(document.units):
        post = unit.x_post
        if post is not None:
            if unit.id in emitted_posts:
                continue
            emitted_posts.add(unit.id)
            if post.owner is None:
                # justify-defect: private reader projections bind every displayed source.
                raise AssertionError("Tool section has no canonical X source owner")
            sections.append(
                MediaReadMapSection(
                    label=_post_label(post),
                    section_kind="heading",
                    read_uri=f"fragment:{post.owner.fragment_id}",
                    preview=f"{post.source_url}\n{previews.get(unit.fragment_id, '')}",
                    fragment_id=post.owner.fragment_id,
                )
            )
            continue
        headings = [section for section in document.sections if section.at.unit_id == unit.id]
        for section in headings:
            if start <= section.at.offset < end or (
                section.at.offset == unit.char_count == end and end > start
            ):
                sections.append(
                    MediaReadMapSection(
                        label=section.label or "(section)",
                        section_kind="heading",
                        read_uri=f"fragment:{unit.id}",
                        preview=previews.get(unit.fragment_id, ""),
                        fragment_id=UUID(unit.id),
                    )
                )
        if not headings and start == 0 and end > start:
            sections.append(
                MediaReadMapSection(
                    label=document.title,
                    section_kind="heading",
                    read_uri=f"fragment:{unit.id}",
                    preview=previews.get(unit.fragment_id, ""),
                    fragment_id=UUID(unit.id),
                )
            )
    return sections


def read_page_range(
    db: Session, viewer_id: UUID, media_id: UUID, page_start: int, page_end: int
) -> str | None:
    readable = _readable(db, viewer_id, media_id)
    if readable is None or readable.kind != "pdf":
        return None
    bounds = db.execute(
        text(
            "SELECT MIN(start_offset), MAX(end_offset) FROM pdf_page_text_spans"
            " WHERE media_id = :id AND page_number BETWEEN :a AND :b"
        ),
        {"id": media_id, "a": page_start, "b": page_end},
    ).first()
    if bounds is None or bounds[0] is None:
        return None
    start, end = int(bounds[0]), int(bounds[1])
    if end - start > READ_DOCUMENT_MAX_CHARS:
        raise DocumentTooLarge(str(media_id))
    return _pdf_words(db, media_id, start, end)


def _pdf_words(db: Session, media_id: UUID, start: int, end: int) -> str | None:
    return db.scalar(
        text("SELECT substring(plain_text FROM :start+1 FOR :size) FROM media WHERE id=:id"),
        {"id": media_id, "start": start, "size": end - start},
    )


def _heading_sections(
    db: Session, viewer_id: UUID, media_id: UUID
) -> list[MediaReadMapSection] | None:
    try:
        nav = get_media_navigation_for_viewer(db, viewer_id, media_id)
    except ApiError:
        # justify-ignore-error: navigation is not ready, so there is no map to serve.
        return None
    previews = _fragment_previews(db, [s.target.fragment_id for s in nav.sections])
    return [
        MediaReadMapSection(
            label=section.label or "(section)",
            section_kind="heading",
            read_uri=f"fragment:{section.target.fragment_id}",
            preview=previews.get(section.target.fragment_id, ""),
            fragment_id=section.target.fragment_id,
        )
        for section in nav.sections
    ]


def _page_sections(db: Session, media_id: UUID) -> tuple[list[MediaReadMapSection], int]:
    groups = []
    first = last = None
    for row in db.execute(
        text(
            "SELECT page_number, page_label, start_offset, end_offset FROM pdf_page_text_spans"
            " WHERE media_id = :id ORDER BY page_number ASC"
        ),
        {"id": media_id},
    ):
        if first is None:
            first = row
        last = row
        if row.end_offset - first.start_offset >= _PAGE_GROUP_CHARS:
            groups.append((first, row))
            first = None
    if first is not None:
        groups.append((first, last))

    visible = groups[:_MAX_MAP_SECTIONS]
    if not visible:
        return [], 0
    previews = db.scalars(
        text(f"""
            SELECT {_preview_sql("substring(m.plain_text FROM span.start + 1 FOR span.size)")}
            FROM unnest(CAST(:starts AS integer[]), CAST(:sizes AS integer[]))
                WITH ORDINALITY AS span(start, size, ordinal)
            LEFT JOIN media m ON m.id=:id
            ORDER BY span.ordinal
        """),
        {
            "id": media_id,
            "starts": [start.start_offset for start, _ in visible],
            "sizes": [end.end_offset - start.start_offset for start, end in visible],
        },
    )
    return [
        MediaReadMapSection(
            label=f"Page {start.page_label or start.page_number}"
            if start.page_number == end.page_number
            else f"Pages {start.page_label or start.page_number}-{end.page_label or end.page_number}",
            section_kind="page_range",
            read_uri=f"page_range:{media_id}:{start.page_number}-{end.page_number}",
            preview=preview or "",
            page_start=start.page_number,
            page_end=end.page_number,
        )
        for (start, end), preview in zip(visible, previews, strict=True)
    ], len(groups)


def _transcript_sections(db: Session, media_id: UUID) -> list[MediaReadMapSection]:
    chapters = read_transcript_navigation_source(db, media_id=media_id).chapters
    sections: list[MediaReadMapSection] = []
    for row in db.execute(
        text(
            f"SELECT id, {_preview_sql('canonical_text')}, t_start_ms, t_end_ms FROM fragments"
            " WHERE media_id = :id ORDER BY t_start_ms ASC NULLS LAST, idx ASC"
        ),
        {"id": media_id},
    ):
        preview = str(row[1] or "")
        t_start_ms = int(row[2]) if row[2] is not None else None
        t_end_ms = int(row[3]) if row[3] is not None else None
        containing = [
            chapter
            for chapter in chapters
            if t_start_ms is not None
            and t_end_ms is not None
            and chapter.end_ms is not None
            and chapter.start_ms <= t_start_ms < t_end_ms <= chapter.end_ms
        ]
        sections.append(
            MediaReadMapSection(
                label=preview or "(segment)",
                section_kind="transcript_segment",
                read_uri=f"fragment:{row[0]}",
                preview=preview,
                t_start_ms=t_start_ms,
                t_end_ms=t_end_ms,
                parent_label=containing[0].label if len(containing) == 1 else None,
            )
        )
    return sections


def _join_fragments(db: Session, media_id: UUID) -> str:
    count = db.scalar(
        text(
            "SELECT COALESCE(sum(char_length(canonical_text)),0)+GREATEST(count(*)-1,0)*2 FROM fragments WHERE media_id=:id"
        ),
        {"id": media_id},
    )
    if count > READ_DOCUMENT_MAX_CHARS:
        raise DocumentTooLarge(str(media_id))
    return db.scalar(
        text(
            "SELECT COALESCE(string_agg(canonical_text,E'\\n\\n' ORDER BY t_start_ms NULLS LAST,idx),'') FROM fragments WHERE media_id=:id"
        ),
        {"id": media_id},
    )


def _scope_text(db: Session, media_id: UUID) -> str:
    """A piece's bounded canonical words, sliced by SQL before body hydration."""
    scope = text_scope_rows_sql("SELECT CAST(:id AS uuid) AS media_id")
    count = db.scalar(
        text(
            f"SELECT COALESCE(sum(end_offset-start_offset),0)+GREATEST(count(*)-1,0)*2 FROM ({scope}) scope"
        ),
        {"id": media_id},
    )
    if count > READ_DOCUMENT_MAX_CHARS:
        raise DocumentTooLarge(str(media_id))
    return db.scalar(
        text(
            f"SELECT COALESCE(string_agg(substring(f.canonical_text FROM scope.start_offset+1 FOR scope.end_offset-scope.start_offset),E'\\n\\n' ORDER BY scope.fragment_idx),'') FROM ({scope}) scope JOIN fragments f ON f.id=scope.fragment_id"
        ),
        {"id": media_id},
    )


def _scope_preview(db: Session, media_id: UUID) -> str:
    scope = text_scope_rows_sql("SELECT CAST(:id AS uuid) AS media_id")
    return str(
        db.scalar(
            text(
                f"SELECT preview FROM (SELECT scope.fragment_idx,{_preview_sql('substring(f.canonical_text FROM scope.start_offset+1 FOR scope.end_offset-scope.start_offset)')} AS preview FROM ({scope}) scope JOIN fragments f ON f.id=scope.fragment_id) previews WHERE preview IS NOT NULL AND preview<>'' ORDER BY fragment_idx LIMIT 1"
            ),
            {"id": media_id},
        )
        or ""
    )


def _fragment_previews(db: Session, fragment_ids: list[UUID]) -> dict[UUID, str]:
    if not fragment_ids:
        return {}
    rows = db.execute(
        text(f"SELECT id,{_preview_sql('canonical_text')} FROM fragments WHERE id=ANY(:ids)"),
        {"ids": fragment_ids},
    )
    return {row[0]: str(row[1] or "") for row in rows}


def ask_page_context(
    db: Session,
    viewer_id: UUID,
    media_id: UUID,
    captured_page: int,
    source_identity: str | None,
    exact: str,
) -> list[tuple[str, str]]:
    """A captured page is historical until its edition or unique current words place it."""
    from nexus.schemas.resource_evidence import CapturedPassageTarget, LocationQuote
    from nexus.schemas.retrieval import PdfPageLocator
    from nexus.services import text_quote
    from nexus.services.resource_items.locations import current_locator, location_reads

    target = CapturedPassageTarget(
        field=None,
        owner_ref=f"media:{media_id}",
        source_identity=source_identity,
        precision="page",
        locator=PdfPageLocator(media_id=media_id, page_number=captured_page),
    )
    quote = LocationQuote(exact=exact, prefix=None, suffix=None, color=None)
    reads = location_reads(db, viewer_id, [target])
    located = current_locator(target, quote, reads)
    if located is None:
        return [("location", f"captured page {captured_page}")]
    page = located["page_number"]
    result = [("location", f"page {page} · page_range:{media_id}:{page}-{page}")]
    span = next((span for span in reads.pages if span["page_number"] == page), None)
    readable = _readable(db, viewer_id, media_id)
    if span is None or readable is None or readable.kind != "pdf":
        return result
    # Uniqueness requires the whole proved page. Only bounded slices enter the prompt.
    words = _pdf_words(db, media_id, span["start_offset"], span["end_offset"])
    if not words:
        return result
    normalized = text_quote.normalize_for_match(exact).text.strip()
    match = text_quote.match_quote_in_sources(
        [text_quote.NormalizedOwnerSource(None, None, None, text_quote.normalize_for_match(words))],
        exact=normalized,
    )
    match = text_quote.project_note_match(words, match, exact=normalized)
    if match.raw_start is None or match.raw_end is None:
        if len(words) <= 1024:
            result.append(("page text", words))
        return result
    before, after = match.raw_start, match.raw_end
    if before:
        result.append(
            (
                "before selection",
                ("[…] " if before > 512 else "") + words[max(0, before - 512) : before],
            )
        )
    if after < len(words):
        result.append(
            (
                "after selection",
                words[after : after + 512] + (" […]" if len(words) - after > 512 else ""),
            )
        )
    return result
