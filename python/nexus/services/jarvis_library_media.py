"""Current reader occurrences and their exact, publication-bound text windows.

The manifest contains identifiers, labels and offsets. Only a requested window is
hydrated. Source offsets stay absolute; a clip's reader uses its local origin.
"""

from collections import defaultdict
from dataclasses import dataclass
from hashlib import sha256
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.errors import ApiErrorCode, NotFoundError
from nexus.schemas.jarvis_library_reads import LibrarySourceTarget, ObservedState
from nexus.schemas.retrieval import (
    EpubFragmentOffsetsLocator,
    PdfPageLocator,
    WebTextOffsetsLocator,
)
from nexus.services import reader_document as reader
from nexus.services.capabilities import is_text_document_ready
from nexus.services.media_text_scope import read_published_text_intervals
from nexus.services.pdf_readiness import is_pdf_quote_text_ready
from nexus.services.reader_publication import read_ready_publication_generation


@dataclass(frozen=True)
class Unit:
    id: str
    fragment: UUID | None
    label: str
    start: int
    end: int
    origin: int = 0
    page: int | None = None
    article_headings: bool = False

    @property
    def occurrence(self) -> str:
        return f"{self.id}@{self.start}:{self.end}"


@dataclass
class Manifest:
    media_id: UUID
    source_id: UUID
    title: str
    kind: str
    identity: str | None
    units: list[Unit]
    state: ObservedState

    @property
    def ref(self) -> str:
        return f"media:{self.media_id}"

    def target(
        self, unit: Unit, start: int, end: int, words: str | None = None
    ) -> LibrarySourceTarget:
        locator = None
        if unit.page:
            locator = PdfPageLocator(media_id=str(self.media_id), page_number=unit.page)
        elif start < end:
            if self.kind == "epub":
                locator = EpubFragmentOffsetsLocator(
                    type="epub_fragment_offsets",
                    media_id=str(self.source_id),
                    fragment_id=str(unit.fragment),
                    start_offset=start,
                    end_offset=end,
                )
            else:
                locator = WebTextOffsetsLocator(
                    type="web_text_offsets",
                    media_id=str(self.source_id),
                    fragment_id=str(unit.fragment),
                    start_offset=start,
                    end_offset=end,
                )
        return LibrarySourceTarget(
            ref=self.ref if unit.page else f"fragment:{unit.fragment}",
            reading_ref=self.ref,
            occurrence_id=f"{unit.occurrence}/{start}:{end}" if unit.page else unit.occurrence,
            source_identity=self.identity,
            locator=locator,
            precision="page" if unit.page else "exact",
            content_digest=sha256(words.encode()).hexdigest() if words is not None else None,
        )

    def address(self, target: LibrarySourceTarget) -> tuple[Unit, int, int] | None:
        if (
            target.source_identity != self.identity
            or target.reading_ref != self.ref
            or target.field is not None
        ):
            return None
        for unit in self.units:
            occurrence, _, span = (target.occurrence_id or "").partition("/")
            if occurrence != unit.occurrence:
                continue
            locator = target.locator
            if unit.page:
                first, _, last = span.partition(":")
                if (
                    not first.isascii()
                    or not last.isascii()
                    or not first.isdecimal()
                    or not last.isdecimal()
                ):
                    return None
                start, end = int(first), int(last)
            elif isinstance(locator, (EpubFragmentOffsetsLocator, WebTextOffsetsLocator)):
                start, end = locator.start_offset, locator.end_offset
            else:
                start, end = unit.start, unit.end
            if not unit.start <= start <= end <= unit.end:
                return None
            expected = self.target(unit, start, end)
            if expected.model_dump(mode="json", exclude={"content_digest"}) == target.model_dump(
                mode="json", exclude={"content_digest"}
            ):
                return unit, start, end
        return None


def manifest(db: Session, viewer: UUID, media_id: UUID) -> Manifest:
    if not can_read_media(db, viewer, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    row = db.execute(
        text("""SELECT m.title,m.kind,m.processing_status,m.page_count,t.transcript_state,t.transcript_coverage FROM media m
        LEFT JOIN media_transcript_states t ON t.media_id=m.id WHERE m.id=:id"""),
        {"id": media_id},
    ).one()
    kind = row.kind
    doc = Manifest(media_id, media_id, row.title, kind, None, [], "ready")
    if not is_text_document_ready(
        kind, row.processing_status, row.transcript_state, row.transcript_coverage
    ):
        if row.processing_status in ("pending", "extracting") or row.transcript_state in (
            "queued",
            "running",
        ):
            doc.state = "processing"
        elif row.processing_status == "failed" or row.transcript_state in (
            "failed_provider",
            "unavailable",
        ):
            doc.state = "unavailable"
        else:
            doc.state = "metadata_only"
        return doc
    if kind == "text_part":
        generation, doc.source_id, doc.kind, intervals = read_published_text_intervals(db, media_id)
        doc.identity = f"g{generation}"
        doc.units = [
            Unit(
                str(u.fragment_id),
                u.fragment_id,
                doc.title,
                max(u.start_offset, u.slice_start_offset),
                min(u.end_offset, u.slice_start_offset + u.slice_char_count),
                u.slice_start_offset,
            )
            for u in intervals
        ]
    elif kind in ("podcast_episode", "video"):
        rows = db.execute(
            text("""SELECT id,idx,t_start_ms,char_length(canonical_text) AS size FROM fragments
            WHERE media_id=:id ORDER BY t_start_ms NULLS LAST,idx,id"""),
            {"id": media_id},
        )
        for r in rows:
            seconds = (r.t_start_ms or 0) // 1000
            doc.units.append(
                Unit(
                    str(r.id),
                    r.id,
                    f"{seconds // 60}:{seconds % 60:02d}"
                    if r.t_start_ms is not None
                    else f"segment {r.idx + 1}",
                    0,
                    r.size,
                )
            )
        doc.identity = reader.transcript_identity([u.id for u in doc.units])
        if row.transcript_state == "partial" or row.transcript_coverage == "partial":
            doc.state = "partial"
    else:
        generation = read_ready_publication_generation(db, media_id=media_id)
        if generation is None:
            doc.state = "metadata_only"
            return doc
        doc.identity = f"g{generation}"
        if kind == "pdf":
            if not is_pdf_quote_text_ready(db, media_id):
                doc.state = "metadata_only"
                doc.units = [
                    Unit(str(n), None, f"p. {n}", 0, 0, page=n)
                    for n in range(1, (row.page_count or 0) + 1)
                ]
                return doc
            for r in db.execute(
                text("""SELECT page_number,page_label,start_offset,end_offset FROM pdf_page_text_spans
                WHERE media_id=:id ORDER BY page_number"""),
                {"id": media_id},
            ):
                doc.units.append(
                    Unit(
                        str(r.page_number),
                        None,
                        f"p. {r.page_label or r.page_number}",
                        r.start_offset,
                        r.end_offset,
                        page=r.page_number,
                    )
                )
        else:
            plan = reader.read_reader_text_plan(
                db, viewer, media_id, include_sections=kind == "epub"
            )
            doc.identity = reader.x_document_identity(generation, plan.units)
            headings = defaultdict(list)
            for section in plan.sections:
                headings[section.at.unit_id].append((section.at.offset, section.label))
            for u, start, end in reader.reading_source_ranges(plan.units):
                if start == end:
                    continue
                marks = {offset: label for offset, label in headings[u.id] if start <= offset < end}
                marks.setdefault(
                    start, doc.title if len(plan.units) == 1 else f"section {u.idx + 1}"
                )
                ordered = sorted(marks)
                for a, b in zip(ordered, [*ordered[1:], end], strict=True):
                    doc.units.append(
                        Unit(
                            u.id,
                            u.fragment_id,
                            marks[a],
                            a,
                            b,
                            article_headings=kind == "web_article" and u.x_post is None,
                        )
                    )
    return doc


def headings(db: Session, doc: Manifest, unit: Unit) -> list[tuple[int, int, str]]:
    """Web headings are derived from markup. Inspect only the current native unit."""
    from nexus.services.reader_apparatus import read_note_regions
    from nexus.services.web_article_structure import web_article_outline

    row = db.execute(
        text(
            "SELECT idx,canonical_text,html_sanitized FROM fragments WHERE id=:id AND media_id=:media"
        ),
        {"id": unit.fragment, "media": doc.media_id},
    ).one()
    assert unit.fragment is not None
    found = web_article_outline(
        fragment_id=unit.fragment,
        fragment_idx=row.idx,
        canonical_text=row.canonical_text,
        html_sanitized=row.html_sanitized,
        note_regions=read_note_regions(db, doc.media_id),
    )
    labels = {a: h.label for a, h in found.items() if h.routine and unit.start <= a < unit.end}
    labels.setdefault(unit.start, unit.label)
    starts = sorted(labels)
    return [(a, b, labels[a]) for a, b in zip(starts, [*starts[1:], unit.end], strict=True)]


def words_at(db: Session, doc: Manifest, unit: Unit, start: int, end: int) -> str:
    column, table = ("plain_text", "media") if unit.page else ("canonical_text", "fragments")
    return (
        db.scalar(
            text(f"SELECT substring({column} FROM :start FOR :length) FROM {table} WHERE id=:id"),
            {
                "id": doc.media_id if unit.page else unit.fragment,
                "start": start + 1,
                "length": end - start,
            },
        )
        or ""
    )


def matches(db: Session, doc: Manifest, query: str, limit: int) -> list[tuple[Unit, int, int, str]]:
    """Literal case-insensitive occurrences, in native order, inside admitted intervals."""
    if not doc.units:
        return []
    # PostgreSQL's quoted regexp mode treats every character in the query literally.
    body = "m.plain_text" if doc.kind == "pdf" else "f.canonical_text"
    join = (
        "JOIN media m ON m.id=:media"
        if doc.kind == "pdf"
        else "JOIN fragments f ON f.id=r.fragment"
    )
    result = db.execute(
        text(f"""
      WITH visible AS MATERIALIZED (
        SELECT r.n,r.a,substring({body} FROM r.a+1 FOR r.b-r.a) AS body
        FROM unnest(CAST(:ids AS uuid[]),CAST(:starts AS integer[]),CAST(:ends AS integer[]))
          WITH ORDINALITY AS r(fragment,a,b,n) {join}
      )
      SELECT n,a+offsets.first-1 AS first,a+offsets.last-1 AS last,
        substring(body FROM offsets.first FOR offsets.last-offsets.first) AS words
      FROM visible CROSS JOIN LATERAL generate_series(1,least(:lim,regexp_count(body,:q,1,'iq'))) occurrence
      CROSS JOIN LATERAL (SELECT regexp_instr(body,:q,1,occurrence,0,'iq') AS first,
        regexp_instr(body,:q,1,occurrence,1,'iq') AS last) offsets
      ORDER BY n,occurrence LIMIT :lim"""),
        {
            "media": doc.media_id,
            "ids": [u.fragment for u in doc.units],
            "starts": [u.start for u in doc.units],
            "ends": [u.end for u in doc.units],
            "q": query,
            "lim": limit,
        },
    )
    return [(doc.units[r.n - 1], r.first, r.last, r.words) for r in result]
