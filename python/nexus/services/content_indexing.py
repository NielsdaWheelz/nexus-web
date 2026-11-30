"""The content index: each owner's citable text and embedded passages.

An owner is a media (web article, epub, pdf, or a podcast episode or video through its
transcript) or a note block. Its materialization is its evidence spans, content chunks
and embeddings. Text publication replaces chunks and spans atomically and sets
``lexical_revision``. Embedding publication later fills vectors for those exact chunks.
Lexical readers require the current revision; semantic readers also require the active
provider and model. A pending replacement never admits stale rows.

A media's index is fenced by a monotonic ``revision``. Only ``request_media_content_reindex``
creates jobs, and each request raises the revision and leaves exactly one waiting job for
it, so a revision has at most one job. A job snapshots the source and publishes only
while its revision is current and it still holds its queue claim (``fence``, taken at
both ends of the job). Lock order: media row ``FOR NO KEY UPDATE`` (which admits the
``KEY SHARE`` a worker's history insert takes), then the state row, then queue rows.
A note's index is rebuilt by ``authored_text_indexing``. Immutable x capture fragments own
passages once; imported posts and threads own no chunks. Fragment publication
requests the selected parents' existing summary jobs.

A text source (an epub or web article, never an x composition) is indexed once, cut
at its partition: every detected section start/end and accepted piece endpoint. Its
state records ``section_bounds_key`` (generation, sorted partition points, chunker
contract version) for the partition its published index used. Each job freezes
that partition and consumes the installed sections. Section preparation owns its
own job and witness. Every
transaction that changes accepted bounds calls ``reconcile_media_section_bounds``,
which raises the revision unless the partition is already published or requested, and
publication asserts its captured partition under the revision fence: a ``ready`` index
always carries its source's current partition. ``reading_chunks_sql`` is the one
admission of chunks to reading identities; a piece never owns chunks or embeddings.
"""

from __future__ import annotations

import hashlib
import json
from array import array
from bisect import bisect_left, bisect_right
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass
from itertools import pairwise
from pathlib import Path
from typing import Any, Literal
from uuid import UUID

from provider_runtime.errors import CredentialMissing
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.db.models import Media
from nexus.db.retries import retry_serializable
from nexus.db.session import get_session_factory
from nexus.errors import ApiErrorCode, ConflictError, ForbiddenError, NotFoundError
from nexus.jobs import queue
from nexus.schemas.import_history import (
    IndexAccepted,
    IndexExecutionStarted,
    IndexFacts,
    IndexRecoveryAccepted,
    IndexSucceeded,
    IndexSuperseded,
)
from nexus.schemas.media_sources import SearchRepairAdmission
from nexus.services import media_intelligence_lifecycle
from nexus.services.content_chunking import (
    CHUNKER_CONTRACT_VERSION,
    Chunk,
    EnvelopeExceeded,
    IndexableBlock,
    read_embeddings,
    read_spool,
    spool_chunks,
    spool_embeddings,
    spool_published_chunks,
)
from nexus.services.embeddings import (
    EMBEDDING_DIMENSIONS,
    EMBEDDING_PROVIDER,
    embedding_model,
    pgvector_literal,
)
from nexus.services.import_history import append_processing_event
from nexus.services.media_text_scope import text_scope_rows_sql, x_capture_scope_rows_sql
from nexus.services.parser_temp import parser_attempt_directory
from nexus.services.reader_apparatus import read_note_regions
from nexus.services.reader_navigation import read_media_navigation_proof
from nexus.services.reader_publication import read_publication_generation
from nexus.services.resource_graph import cleanup
from nexus.services.resource_graph.refs import ResourceRef
from nexus.services.search import projection
from nexus.services.suggestion_changes import record_input_change
from nexus.services.web_article_structure import (
    add_heading_anchors,
    web_article_outline,
)

JOB_KIND = "media_content_reindex_job"
ReindexReason = Literal[
    "source_success",
    "reconciliation",
    "oracle_corpus_seed",
    "section_bounds",
]
_TRANSCRIPT_KINDS = ("podcast_episode", "video")
_LIVE = ("pending", "failed", "running", "held")


@dataclass(frozen=True)
class IndexOwner:
    kind: Literal["media", "note_block", "highlight", "fragment"]
    id: UUID


@dataclass(frozen=True)
class ContentIndexResult:
    owner: IndexOwner
    status: str  # indexing | ready | no_text | ocr_required
    chunk_count: int


# Materialization: one transaction replaces an owner's whole index.


def _set_state(
    db: Session, owner: IndexOwner, status: str, reason: str | None, *, bump: int = 0
) -> int:
    """Upsert the owner's state, raising its revision by ``bump``; return the revision.

    Only ``ready`` carries the active embedding identity.
    """
    ready = status == "ready"
    return db.execute(
        text(
            """
            INSERT INTO content_index_states (owner_kind, owner_id, status, status_reason,
                active_embedding_provider, active_embedding_model, revision, updated_at,
                created_at)
            VALUES (:kind, :id, :status, :reason, :provider, :model, :bump, now(), now())
            ON CONFLICT ON CONSTRAINT uq_content_index_states_owner DO UPDATE
            SET status = EXCLUDED.status, status_reason = EXCLUDED.status_reason,
                active_embedding_provider = EXCLUDED.active_embedding_provider,
                active_embedding_model = EXCLUDED.active_embedding_model,
                revision = content_index_states.revision + :bump, updated_at = now()
            RETURNING revision
            """
        ),
        {
            "kind": owner.kind,
            "id": owner.id,
            "status": status,
            "reason": reason,
            "provider": EMBEDDING_PROVIDER if ready else None,
            "model": embedding_model() if ready else None,
            "bump": bump,
        },
    ).scalar_one()


def _clear(db: Session, owner: IndexOwner) -> None:
    """Delete index children, then withdraw their known-deleted keyword identities."""
    params = {"kind": owner.kind, "id": owner.id}
    # A note owner's caller holds the note row: the authored projection or the job fence.
    if owner.kind == "media":
        # The media unit's claims cite these spans through a non-cascading key.
        media_intelligence_lifecycle.clear_media_claims_for_reindex(db, media_id=owner.id)
    elif owner.kind == "fragment":
        db.execute(
            text("""
            DELETE FROM media_claims WHERE evidence_span_id IN (
                SELECT id FROM evidence_spans WHERE owner_kind='fragment' AND owner_id=:id)
        """),
            {"id": owner.id},
        )
    # Bare graph edges die with the rows. Citations retain their target identity;
    # live message references become unavailable, while source-owned evidence remains.
    refs = [
        ResourceRef(scheme=scheme, id=row_id)
        for scheme in ("evidence_span", "content_chunk")  # each in its table, <scheme>s
        for row_id in db.scalars(
            text(f"SELECT id FROM {scheme}s WHERE owner_kind = :kind AND owner_id = :id"), params
        )
    ]
    cleanup.delete_edges_for_deleted_resources(db, refs=refs)
    db.execute(
        text(
            "DELETE FROM content_embeddings ce USING content_chunks cc"
            " WHERE ce.chunk_id = cc.id AND cc.owner_kind = :kind AND cc.owner_id = :id"
        ),
        params,
    )
    for table in ("content_chunks", "evidence_spans"):
        db.execute(text(f"DELETE FROM {table} WHERE owner_kind = :kind AND owner_id = :id"), params)
    if owner.kind in ("media", "fragment"):
        projection.withdraw(
            db, "content_chunk", [ref.id for ref in refs if ref.scheme == "content_chunk"]
        )


def _insert_chunk_batch(db: Session, owner: IndexOwner, source_kind: str, rows: list[str]) -> None:
    """Insert paired spans/chunks from one bounded batch, without positional pairing."""
    inserted = db.scalar(
        text(
            """
            WITH input AS MATERIALIZED (
                SELECT gen_random_uuid() AS span_id, item.*
                FROM jsonb_to_recordset(CAST(:chunks AS jsonb)) AS item(
                    chunk_idx integer, chunk_text text, heading_path jsonb,
                    locator jsonb, citation_label text
                )
            ), spans AS (
                INSERT INTO evidence_spans (
                    id, owner_kind, owner_id, span_text, selector, citation_label, resolver_kind
                )
                SELECT span_id, :kind, :id, chunk_text, locator, citation_label, :resolver
                FROM input
                RETURNING id
            ), chunks AS (
                INSERT INTO content_chunks (
                    owner_kind, owner_id, primary_evidence_span_id, chunk_idx,
                    source_kind, chunk_text, heading_path, summary_locator
                )
                SELECT :kind, :id, input.span_id, input.chunk_idx, :source_kind,
                    input.chunk_text, input.heading_path, input.locator
                FROM input JOIN spans ON spans.id = input.span_id
                RETURNING id
            )
            SELECT count(*) FROM chunks
            """
        ),
        {
            "kind": owner.kind,
            "id": owner.id,
            "source_kind": source_kind,
            "resolver": "web" if source_kind == "web_article" else source_kind,
            "chunks": "[" + ",".join(rows) + "]",
        },
    )
    assert inserted == len(rows), "content chunk batch was not fully inserted"


def publish_text_index(
    db: Session,
    *,
    owner: IndexOwner,
    source_kind: str,
    blocks: Sequence[IndexableBlock],
    chunks: Iterable[Chunk],
    reason: str,
) -> ContentIndexResult:
    """Replace spans/chunks atomically, without embeddings; publish lexical readiness.

    No chunks completes as ``ocr_required`` for pdf, otherwise ``no_text``.
    Media callers own serializable source reads and worker fences through commit.
    Paired inserts stream in batches of 128 rows or 512 KiB; a single larger row
    remains valid. Batching does not split the publication transaction.
    """
    _clear(db, owner)
    params: dict[str, Any] = {"kind": owner.kind, "id": owner.id}
    batch: list[str] = []
    size = 2  # JSON array brackets.
    count = 0
    for count, chunk in enumerate(chunks, start=1):
        heading = blocks[chunk.block_idx].heading_path
        encoded = json.dumps(
            {
                "chunk_idx": count - 1,
                "chunk_text": chunk.text,
                "heading_path": list(heading),
                "locator": chunk.locator,
                "citation_label": heading[-1] if heading else "Source",
            }
        )
        row_bytes = len(encoded.encode("utf-8"))
        if batch and (len(batch) == 128 or size + 1 + row_bytes > 512 * 1024):
            _insert_chunk_batch(db, owner, source_kind, batch)
            batch = []
            size = 2
        batch.append(encoded)
        size += row_bytes + (1 if len(batch) > 1 else 0)
    if batch:
        _insert_chunk_batch(db, owner, source_kind, batch)
    status = "indexing" if count else "ocr_required" if source_kind == "pdf" else "no_text"
    state_revision = _set_state(db, owner, status, reason if count else status)
    lexical_state = db.execute(
        text(
            "UPDATE content_index_states SET lexical_revision = CASE WHEN :has_text THEN revision ELSE NULL END"
            " WHERE owner_kind = :kind AND owner_id = :id"
            " RETURNING revision, lexical_revision"
        ),
        params | {"has_text": bool(count)},
    ).one()
    assert lexical_state.revision == state_revision
    assert lexical_state.lexical_revision == (state_revision if count else None)
    if owner.kind in ("media", "fragment"):
        projection.publish_content_chunks(
            db, owner_id=owner.id, revision=state_revision, owner_kind=owner.kind
        )
    if not count:
        _complete_media_effects(db, owner, count)
    return ContentIndexResult(owner, status, count)


def _complete_media_effects(db: Session, owner: IndexOwner, count: int) -> None:
    if owner.kind == "media":
        if count:
            media_intelligence_lifecycle.ensure_media_unit_in_tx(db, media_id=owner.id)
    elif owner.kind == "fragment":
        for media_id in db.scalars(
            text(f"""
            SELECT DISTINCT x.reading_media_id
            FROM ({x_capture_scope_rows_sql("SELECT id AS media_id FROM media")}) x
            WHERE x.fragment_id=:id ORDER BY x.reading_media_id
        """),
            {"id": owner.id},
        ):
            media_intelligence_lifecycle.ensure_media_unit_in_tx(db, media_id=media_id)


def completed_content_index(
    db: Session, owner: IndexOwner, state: Row[Any]
) -> ContentIndexResult | None:
    """Completed current outcomes replay without changing ids, timestamps or effects."""
    if state.status in ("no_text", "ocr_required") or (
        state.lexical_revision == state.revision
        and (state.status, state.provider, state.model)
        == ("ready", EMBEDDING_PROVIDER, embedding_model())
    ):
        count = db.scalar(
            text("SELECT count(*) FROM content_chunks WHERE owner_kind = :kind AND owner_id = :id"),
            {"kind": owner.kind, "id": owner.id},
        )
        return ContentIndexResult(owner, state.status, count)
    return None


def snapshot_published_chunks(db: Session, owner: IndexOwner, path: Path) -> None:
    """The fenced current publication as a bounded private spool; no provider work."""
    rows = db.execute(
        text(
            "SELECT id, chunk_text FROM content_chunks WHERE owner_kind = :kind AND owner_id = :id ORDER BY chunk_idx, id"
        ),
        {"kind": owner.kind, "id": owner.id},
        execution_options={"yield_per": 1},
    )
    spool_published_chunks(((row.id, row.chunk_text) for row in rows), path)


def publish_embeddings(
    db: Session, *, owner: IndexOwner, embeddings: Iterable[tuple[UUID, bytes]], reason: str
) -> ContentIndexResult:
    """Install complete vectors on existing ids; caller holds claim/revision/lexical fences."""
    params = {"kind": owner.kind, "id": owner.id}
    db.execute(
        text(
            "DELETE FROM content_embeddings ce USING content_chunks cc"
            " WHERE ce.chunk_id = cc.id AND cc.owner_kind = :kind AND cc.owner_id = :id"
        ),
        params,
    )
    current_ids = db.scalars(
        text(
            "SELECT id FROM content_chunks WHERE owner_kind = :kind AND owner_id = :id ORDER BY chunk_idx, id"
        ),
        params,
        execution_options={"stream_results": True},
    )
    model = embedding_model()
    count = 0
    for current_id, (chunk_id, embedding_f32) in zip(current_ids, embeddings, strict=True):
        # justify-service-invariant-check: ordered exact ids prove coverage without an unbounded id set.
        if chunk_id != current_id:
            raise AssertionError("embedding spool differs from the current publication")
        count += 1
        vector = array("f")
        vector.frombytes(embedding_f32)
        # justify-service-invariant-check: validate the actual serialized vector before its insert.
        inserted = db.scalar(
            text(
                "INSERT INTO content_embeddings (chunk_id, embedding_provider, embedding_model, embedding_dimensions, embedding_vector)"
                f" SELECT :chunk, :provider, :model, :dimensions, CAST(:vector AS vector({EMBEDDING_DIMENSIONS}))"
                f" WHERE (CAST(:vector AS vector({EMBEDDING_DIMENSIONS})) <=> CAST(:vector AS vector({EMBEDDING_DIMENSIONS})) BETWEEN 0 AND 2) IS TRUE"
                " RETURNING chunk_id"
            ),
            {
                "chunk": chunk_id,
                "provider": EMBEDDING_PROVIDER,
                "model": model,
                "dimensions": EMBEDDING_DIMENSIONS,
                "vector": pgvector_literal(vector),
            },
        )
        if inserted is None:
            raise ValueError("published embedding is not representable for cosine distance")
    # justify-service-invariant-check: a ready publication must cover every current chunk exactly once.
    if not count:
        raise AssertionError("embedding spool does not cover the current publication")
    _set_state(db, owner, "ready", reason)
    _complete_media_effects(db, owner, count)
    return ContentIndexResult(owner, "ready", count)


def mark_content_index_pending(db: Session, *, owner: IndexOwner, reason: str) -> int:
    """Raise revision and withdraw capability, retaining rows until text replacement."""
    return _set_state(db, owner, "pending", reason, bump=1)


def delete_content_index(db: Session, *, owner: IndexOwner) -> None:
    """The owner is going away: its materialization and its state row go first."""
    _clear(db, owner)
    db.execute(
        text("DELETE FROM content_index_states WHERE owner_kind = :kind AND owner_id = :id"),
        {"kind": owner.kind, "id": owner.id},
    )


# A text source's sections and partition, read under the media lock.


@dataclass(frozen=True)
class _Sections:
    """Detected sections and the index partition at the source's current publication."""

    bounds_key: str
    points: list[tuple[int, int]]  # sorted unique (fragment_idx, offset)


def _read_sections(db: Session, media_id: UUID) -> _Sections | None:
    """None unless the media is a ready, published piece source (``media_parts`` owns
    that eligibility). Titles, candidates and rich cuts never enter the partition."""
    from nexus.services.media_parts import part_source_block_reason

    media = db.get(Media, media_id)
    if media is None or part_source_block_reason(db, media=media) is not None:
        return None
    generation = read_publication_generation(db, media_id=media_id)
    if generation is None:
        return None
    proof = read_media_navigation_proof(
        db,
        media_id=media_id,
        kind="epub" if media.kind == "epub" else "web_article",
        generation=generation,
    )
    points = {(s.start.fragment_idx, s.start.offset) for s in proof.sections}
    points |= {(s.end.fragment_idx, s.end.offset) for s in proof.sections if s.end is not None}
    for start_idx, start, end_idx, end in db.execute(
        text(
            "SELECT start_fragment_idx, start_offset, end_fragment_idx, end_offset"
            " FROM media_parts WHERE source_media_id = :id"
        ),
        {"id": media_id},
    ):
        points |= {(start_idx, start), (end_idx, end)}
    ordered = sorted(points)
    bounds_key = hashlib.sha256(
        json.dumps([generation, ordered, CHUNKER_CONTRACT_VERSION], separators=(",", ":")).encode()
    ).hexdigest()
    return _Sections(bounds_key, ordered)


def _partitioned(
    blocks: Sequence[IndexableBlock], points: Sequence[tuple[int, int]]
) -> list[IndexableBlock]:
    """Cut each fragment block at the partition points inside it; a block's partition is
    the number of points at or before its start, so chunks never join across a point."""
    out: list[IndexableBlock] = []
    for block in blocks:
        idx = int(str(block.locator["fragment_idx"]))
        start, end = int(str(block.locator["start_offset"])), int(str(block.locator["end_offset"]))
        inside = points[bisect_right(points, (idx, start)) : bisect_left(points, (idx, end))]
        for lo, hi in pairwise([start, *(offset for _, offset in inside), end]):
            out.append(
                IndexableBlock(
                    block.text[lo - start : hi - start],
                    block.start + lo - start,
                    block.locator | {"start_offset": lo, "end_offset": hi},
                    block.heading_path,
                    bisect_right(points, (idx, lo)),
                )
            )
    return out


def reading_chunks_sql(reading_ids_sql: str, *, readable_captures: str | None = None) -> str:
    """``(reading_media_id, chunk_id)``: current lexical chunks each reading identity
    admits; the one chunk admission for search, reads and similarity.

    ``reading_ids_sql`` yields ``media_id`` and already carries its audience. A media
    admits its own current text index whole. A piece admits the chunks of its source's
    partitioned index lying wholly inside its frozen range, so text beyond its bounds
    never enters; exact partition currency is the reconcile protocol's invariant above.
    A supplied capture set is the full readable capture relation for this viewer and snapshot.
    Embedding identity (provider/model) stays with vector consumers.
    """
    return f"""
        SELECT chunk_reader.media_id AS reading_media_id, admitted_chunk.id AS chunk_id
        FROM ({reading_ids_sql}) chunk_reader
        JOIN content_chunks admitted_chunk ON admitted_chunk.owner_kind = 'media'
            AND admitted_chunk.owner_id = chunk_reader.media_id
        JOIN content_index_states admitted_state ON admitted_state.owner_kind = 'media'
            AND admitted_state.owner_id = admitted_chunk.owner_id
            AND (admitted_state.lexical_revision = admitted_state.revision) IS TRUE
        UNION
        SELECT bounded.reading_media_id, admitted_chunk.id
        FROM ({text_scope_rows_sql(reading_ids_sql)}) bounded
        JOIN content_index_states admitted_state ON admitted_state.owner_kind = 'media'
            AND admitted_state.owner_id = bounded.source_media_id
            AND (admitted_state.lexical_revision = admitted_state.revision) IS TRUE
            AND admitted_state.section_bounds_key IS NOT NULL
        JOIN content_chunks admitted_chunk ON admitted_chunk.owner_kind = 'media'
            AND admitted_chunk.owner_id = bounded.source_media_id
            AND admitted_chunk.summary_locator ->> 'fragment_id' = CAST(bounded.fragment_id AS text)
            AND bounded.start_offset
                <= CAST(admitted_chunk.summary_locator ->> 'start_offset' AS integer)
            AND CAST(admitted_chunk.summary_locator ->> 'end_offset' AS integer)
                <= bounded.end_offset
        WHERE bounded.reading_media_id <> bounded.source_media_id
        UNION
        {fragment_reading_chunks_sql(reading_ids_sql, readable_captures=readable_captures)}
    """


def fragment_reading_chunks_sql(
    reading_ids_sql: str, *, readable_captures: str | None = None
) -> str:
    """Current capture-owned chunk pairs, without traversing media or piece indexes."""
    from nexus.services.x_source import readable_x_capture_ids_sql

    return f"""
        SELECT DISTINCT x.reading_media_id, admitted_chunk.id AS chunk_id
        FROM ({x_capture_scope_rows_sql(reading_ids_sql)}) x
        JOIN content_chunks admitted_chunk ON admitted_chunk.owner_kind='fragment'
          AND admitted_chunk.owner_id=x.fragment_id
        JOIN content_index_states admitted_state ON admitted_state.owner_kind='fragment'
          AND admitted_state.owner_id=x.fragment_id
          AND admitted_state.lexical_revision=admitted_state.revision
        WHERE x.capture_id IN ({readable_captures if readable_captures is not None else readable_x_capture_ids_sql()})
    """


# A media's blocks, read inside the job's snapshot transaction.


def _media_blocks(
    db: Session, media_id: UUID, kind: str, plain_text: str, points: Sequence[tuple[int, int]]
) -> list[IndexableBlock]:
    """Canonical body passages only, cut at ``points``; a thread owns no duplicated post
    chunks."""
    params = {"media_id": media_id}
    if db.scalar(text("SELECT 1 FROM x_thread_sources WHERE media_id = :media_id"), params):
        return []
    if db.scalar(text("SELECT 1 FROM x_post_media WHERE media_id = :media_id"), params):
        return []
    if kind == "pdf":
        return _pdf_blocks(db, media_id, plain_text)
    if kind in _TRANSCRIPT_KINDS:
        blocks: list[IndexableBlock] = []
        offset = 0  # segments sit two characters apart, so no chunk crosses one
        for raw, t_start, t_end in db.execute(
            text(
                "SELECT canonical_text, t_start_ms, t_end_ms FROM podcast_transcript_segments"
                " WHERE media_id = :media_id ORDER BY segment_idx"
            ),
            params,
        ):
            if segment := raw.strip():
                locator = {"kind": "transcript_time_text", "t_start_ms": t_start, "t_end_ms": t_end}
                blocks.append(IndexableBlock(segment, offset, locator))
                offset += len(segment) + 2
        return blocks
    fragments = db.execute(
        text(
            "SELECT id, idx, canonical_text, html_sanitized FROM fragments"
            " WHERE media_id = :media_id ORDER BY idx, id"
        ),
        params,
    ).all()
    spans: dict[UUID, list[tuple[int, int]]] = {}
    if kind == "epub":
        for fragment_id, start, end in db.execute(
            text(
                "SELECT fragment_id, start_offset, end_offset FROM fragment_blocks"
                " WHERE fragment_id = ANY(:ids) ORDER BY fragment_id, block_idx"
            ),
            {"ids": [fragment.id for fragment in fragments]},
        ):
            spans.setdefault(fragment_id, []).append((start, end))
    note_regions = read_note_regions(db, media_id) if kind == "web_article" else []
    blocks = []
    base = 0  # fragments sit two characters apart, so no chunk crosses one
    for fragment_id, idx, source, html in fragments:
        source = source or ""
        anchor: dict[str, object] = {"fragment_id": str(fragment_id), "fragment_idx": idx}
        if kind == "epub":
            for start, end in spans.get(fragment_id) or [(0, len(source))]:
                locator = {"kind": "epub_text", **anchor, "start_offset": start, "end_offset": end}
                blocks.append(IndexableBlock(source[start:end], base + start, locator))
        else:
            html = html or ""
            if add_heading_anchors(html, fragment_idx=idx) != html:
                # Publication owns heading normalization: a fragment without
                # anchors is a defect, and this job dies so the repair offer shows it.
                raise AssertionError("web source fragment is missing Nexus heading anchors")
            outline = web_article_outline(
                html_sanitized=html,
                canonical_text=source,
                fragment_idx=idx,
                fragment_id=fragment_id,
                note_regions=note_regions,
            )
            stack: list[tuple[int, str]] = []
            path: tuple[str, ...] = ()
            end = 0
            for line in source.splitlines(keepends=True):
                start = end
                end += len(line)
                if not line.strip():
                    continue
                locator = {
                    "type": "web_text_offsets",
                    "kind": "web_text",
                    **anchor,
                    "start_offset": start,
                    "end_offset": end,
                }
                if heading := outline.get(start):
                    while stack and stack[-1][0] >= heading.level:
                        stack.pop()
                    if heading.routine:
                        stack.append((heading.level, heading.label))
                        locator.update(
                            section_id=heading.id,
                            parent_section_id=heading.section_parent_id,
                            owns_container=heading.owns_container,
                        )
                    path = tuple(label for _, label in stack)
                    locator["heading_level"] = heading.level
                    if heading.anchor_id is not None:
                        locator["anchor_id"] = heading.anchor_id
                    if heading.container_end_offset is not None:
                        locator["container_end_offset"] = heading.container_end_offset
                blocks.append(IndexableBlock(line, base + start, locator, path))
        base += len(source) + 2
    return _partitioned(blocks, points)


def _pdf_blocks(db: Session, media_id: UUID, plain_text: str) -> list[IndexableBlock]:
    """One block per page span of the extracted text; one whole-text page without spans."""
    pages = db.execute(
        text(
            "SELECT page_number, start_offset, end_offset, page_label, page_width,"
            " page_height, page_rotation_degrees FROM pdf_page_text_spans"
            " WHERE media_id = :media_id ORDER BY page_number"
        ),
        {"media_id": media_id},
    ).all()
    if not pages and plain_text:
        pages = [(1, 0, len(plain_text), None, None, None, None)]
    blocks: list[IndexableBlock] = []
    for number, start, end, label, width, height, rotation in pages:
        page_text = plain_text[start:end]
        locator: dict[str, object] = {
            "kind": "pdf_text",
            "page_number": number,
            "physical_page_number": number,
            "page_label": label or None,
            "plain_text_start_offset": start,
            "plain_text_end_offset": end,
            "page_text_start_offset": 0,
            "page_text_end_offset": len(page_text),
        }
        if width is not None and height is not None:
            locator["geometry"] = {
                "coordinate_space": "pdf_points",
                "page_width": float(width),
                "page_height": float(height),
                "page_rotation_degrees": int(rotation or 0),
                "page_box": "crop",
                "quads": [],
            }
        blocks.append(IndexableBlock(page_text, start, locator, (f"p. {label or number}",)))
    return blocks


# The media revision protocol.


def _lock_media_and_summary_parents(db: Session, media_id: UUID) -> bool:
    """Source/index publication and summary publication share the parent media lock."""
    ids = db.scalars(
        text("""
        SELECT id FROM media WHERE id = :id FOR NO KEY UPDATE
    """),
        {"id": media_id},
    ).all()
    return media_id in ids


def _lock(db: Session, media_id: UUID) -> Row[Any] | None:
    """Lock the media row, then its state row: ``(revision, lexical_revision, status, provider, model,
    section_bounds_key)``.

    None when either row is missing.
    """
    if _lock_media_and_summary_parents(db, media_id):
        return db.execute(
            text(
                "SELECT revision, lexical_revision, status, active_embedding_provider AS provider,"
                " active_embedding_model AS model, section_bounds_key"
                " FROM content_index_states"
                " WHERE owner_kind = 'media' AND owner_id = :id FOR UPDATE"
            ),
            {"id": media_id},
        ).one_or_none()
    return None


def _current_job(db: Session, media_id: UUID, revision: int) -> queue.JobRow | None:
    """The revision's newest job, locked."""
    match = {"media_id": str(media_id), "revision": revision}
    jobs = queue.jobs_for_payload(db, kind=JOB_KIND, match=match, lock=True)
    return jobs[-1] if jobs else None


def _event(db: Session, media_id: UUID, facts: IndexFacts) -> None:
    append_processing_event(db, media_id=media_id, facts=facts, stage="Index", failure_code=None)


def request_media_content_reindex(db: Session, *, media_id: UUID, reason: ReindexReason) -> int:
    """Raise the revision and freeze the installed partition for the new index job.

    A waiting server job can be retargeted; a running job retains its old revision.
    """
    if not _lock_media_and_summary_parents(db, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    sections = _read_sections(db, media_id)
    revision = _set_state(db, IndexOwner("media", media_id), "pending", reason, bump=1)
    payload = {
        "media_id": str(media_id),
        "revision": revision,
        "reason": reason,
        "section_bounds_key": None if sections is None else sections.bounds_key,
    }
    waiting = [
        job
        for job in queue.jobs_for_payload(
            db, kind=JOB_KIND, match={"media_id": str(media_id)}, lock=True
        )
        if job.status in ("pending", "failed", "held")
    ]
    reused = next((job for job in waiting if job.status != "held"), None)
    for obsolete in waiting:
        if obsolete != reused:
            queue.supersede_unclaimed_job(db, job_id=obsolete.id, kind=JOB_KIND)
    if reused is None:
        queue.enqueue_job(db, kind=JOB_KIND, payload=payload)
    else:
        queue.reset_unclaimed_job(db, job_id=reused.id, kind=JOB_KIND, payload=payload)
    _event(db, media_id, IndexAccepted(revision=revision))
    return revision


def record_section_witness(db: Session, *, media_id: UUID, witness_key: str) -> None:
    """Record the installed preparation proof without changing the search revision."""
    db.execute(
        text(
            "UPDATE content_index_states SET section_witness_key = :key, updated_at = now()"
            " WHERE owner_kind = 'media' AND owner_id = :id RETURNING id"
        ),
        {"key": witness_key, "id": media_id},
    ).one()


def request_stale_media_content_reindex(
    db: Session, *, media_id: UUID, reason: ReindexReason
) -> bool:
    """Request a revision unless the index is current or its job is live; whether it did.

    Current: ``ready`` on the active embedding identity, or ``no_text``/``ocr_required``.
    A dead current job is retried by the new revision: the caller asked explicitly.
    """
    state = _lock(db, media_id)
    if state is not None:
        sections = _read_sections(db, media_id)
        current_bounds = None if sections is None else sections.bounds_key
        if state.section_bounds_key == current_bounds and (
            state.status in ("no_text", "ocr_required")
            or (
                state.lexical_revision == state.revision
                and (state.status, state.provider, state.model)
                == ("ready", EMBEDDING_PROVIDER, embedding_model())
            )
        ):
            return False
        job = _current_job(db, media_id, state.revision)
        if job is not None and job.status in _LIVE:
            return False
    request_media_content_reindex(db, media_id=media_id, reason=reason)
    return True


def reconcile_media_section_bounds(db: Session, *, media_id: UUID) -> bool:
    """Request a reindex unless the source's current partition is already published or
    requested by its live job; whether it did.

    Runs in the caller's transaction that created, corrected or physically removed
    accepted piece bounds, under its source barrier. An unchanged partition costs no
    reindex; a changed one moves the index to ``pending`` in this same transaction.
    """
    state = _lock(db, media_id)
    sections = _read_sections(db, media_id)
    current = None if sections is None else sections.bounds_key
    if state is not None:
        job = _current_job(db, media_id, state.revision)
        target = (
            job.payload["section_bounds_key"]
            if job is not None and job.status in _LIVE
            else state.section_bounds_key
        )
        if target == current:
            return False
    request_media_content_reindex(db, media_id=media_id, reason="section_bounds")
    return True


def retract_media_content_index(db: Session, *, media_id: UUID) -> None:
    """The media's text is being replaced: drop its passages now and raise the revision.

    Raising the revision supersedes every job of the old text at its fence. The
    transaction that makes the new text readable requests the next revision.
    """
    if not _lock_media_and_summary_parents(db, media_id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    owner = IndexOwner("media", media_id)
    _clear(db, owner)
    _set_state(db, owner, "pending", "transcript_replacement", bump=1)


# The job snapshots the installed partition, spools outside the transaction and
# publishes under its revision and queue claim.


@dataclass(frozen=True)
class _Work:
    source_kind: str
    blocks: list[IndexableBlock]
    lexical_ready: bool


def publish_prepared_index[Witness](
    *,
    execution_id: UUID,
    owner: IndexOwner,
    phase: Literal["media", "note", "x_capture"],
    result: dict[str, object],
    blocks_for_publication: Callable[[], Sequence[IndexableBlock]] | None,
    publish_text: Callable[
        [Session, Sequence[IndexableBlock], Iterable[Chunk]], ContentIndexResult | None
    ],
    fence_lexical: Callable[[Session], Witness | None],
    publish_vectors: Callable[[Session, Witness, Iterable[tuple[UUID, bytes]]], ContentIndexResult],
) -> queue.JobResult:
    """Advance a prepared index. The producer owns its fences and transactional effects.

    A missing block builder means the lexical publication already exists. Snapshot
    its exact chunk ids under the producer's fence, then embed outside the transaction.
    The same fence protects vector publication. Each transaction attempt gets a fresh
    spool iterator.
    """
    superseded = result | {"status": "superseded"}
    with parser_attempt_directory(execution_id) as directory:
        chunks = directory / "chunks.jsonl"
        embeddings = directory / "embeddings.jsonl"
        try:
            if blocks_for_publication is not None:
                blocks = blocks_for_publication()
                spool_chunks(blocks, chunks)
                published = index_phase(
                    f"publish_{phase}_text",
                    lambda db: publish_text(db, blocks, read_spool(chunks)),
                )
                if published is None:
                    return superseded
                if published.status != "indexing":
                    return result | {
                        "status": published.status,
                        "chunk_count": published.chunk_count,
                    }

            # The text transaction consumed its spool. The snapshot replaces it.
            def snapshot(db: Session) -> bool:
                if fence_lexical(db) is None:
                    return False
                snapshot_published_chunks(db, owner, chunks)
                return True

            if not index_phase(f"snapshot_{phase}_chunks", snapshot):
                return superseded
            spool_embeddings(chunks, embeddings)
        except CredentialMissing as error:
            raise queue.JobFailure(
                ApiErrorCode.E_EMBEDDING_NOT_CONFIGURED.value,
                "No embedding provider credential is configured.",
                "hold",
                result_payload=result | {"status": "embedding_not_configured"},
            ) from error
        except EnvelopeExceeded:
            return queue.TerminalJobFailure(
                result_payload=result | {"status": "too_large"},
                error_code=ApiErrorCode.E_SOURCE_TOO_LARGE.value,
                error_message="Document content exceeds the bounded indexing envelope.",
            )

        def finish(db: Session) -> ContentIndexResult | None:
            witness = fence_lexical(db)
            if witness is None:
                return None
            return publish_vectors(db, witness, read_embeddings(embeddings))

        published = index_phase(f"publish_{phase}_embeddings", finish)
    if published is None:
        return superseded
    return result | {"status": published.status, "chunk_count": published.chunk_count}


def run_media_reindex_job(
    *, payload: Mapping[str, Any], context: queue.JobExecutionContext
) -> queue.JobResult:
    media_id, revision = UUID(payload["media_id"]), int(payload["revision"])
    reason = payload["reason"]
    frozen = payload["section_bounds_key"]
    result: dict[str, object] = {
        "status": "superseded",
        "media_id": str(media_id),
        "revision": revision,
    }

    def record(db: Session, facts: Callable[..., IndexFacts]) -> None:
        _event(db, media_id, facts(revision=revision))

    def fence(db: Session) -> Row[Any] | None:
        """The locked state while the claim holds and ``revision`` is current; a newer one
        is recorded."""
        state = _lock(db, media_id)
        job = None if state is None else queue.lock_running_job_claim(db, context=context)
        if state is None or job is None:
            return None
        if state.revision != revision:
            record(db, IndexSuperseded)
            return None
        return state

    def check_sections(db: Session) -> None:
        sections = _read_sections(db, media_id)
        if (None if sections is None else sections.bounds_key) != frozen:
            raise AssertionError("section bounds changed without a new index revision")

    owner = IndexOwner("media", media_id)

    def prepare(db: Session) -> _Work | ContentIndexResult | None:
        state = fence(db)
        if state is None:
            return None
        kind, status, plain_text = db.execute(
            text("SELECT kind, processing_status, plain_text FROM media WHERE id = :id"),
            {"id": media_id},
        ).one()
        if status != "ready_for_reading":
            # A refresh owns the source now; its success requests the next revision.
            record(db, IndexSuperseded)
            return None
        sections = _read_sections(db, media_id)
        if (None if sections is None else sections.bounds_key) != frozen:
            # A changed chunker contract moves a target under one
            # revision: a fresh revision freezes the current target.
            record(db, IndexSuperseded)
            request_media_content_reindex(db, media_id=media_id, reason=reason)
            return None
        if state.section_bounds_key == frozen:
            completed = completed_content_index(db, owner, state)
            if completed is not None:
                return completed
        record(db, IndexExecutionStarted)
        _set_state(db, owner, "indexing", reason)
        lexical_ready = state.lexical_revision == revision and state.section_bounds_key == frozen
        blocks = (
            []
            if lexical_ready
            else _media_blocks(
                db, media_id, kind, plain_text or "", [] if sections is None else sections.points
            )
        )
        record_input_change(db, owners=(f"media:{media_id}",))
        source_kind = "transcript" if kind in _TRANSCRIPT_KINDS else kind
        return _Work(source_kind, blocks, lexical_ready)

    work = index_phase("prepare_media_content_reindex", prepare)
    if work is None:
        return result
    if isinstance(work, ContentIndexResult):
        return result | {"status": work.status, "chunk_count": work.chunk_count}

    def publish_text(
        db: Session, blocks: Sequence[IndexableBlock], chunks: Iterable[Chunk]
    ) -> ContentIndexResult | None:
        state = fence(db)
        if state is None:
            return None
        check_sections(db)
        if state.lexical_revision == revision and state.section_bounds_key == frozen:
            count = db.scalar(
                text(
                    "SELECT count(*) FROM content_chunks WHERE owner_kind='media' AND owner_id=:id"
                ),
                {"id": media_id},
            )
            return ContentIndexResult(owner, "indexing", count)
        published = publish_text_index(
            db,
            owner=owner,
            source_kind=work.source_kind,
            blocks=blocks,
            chunks=chunks,
            reason=reason,
        )
        db.execute(
            text(
                "UPDATE content_index_states SET section_bounds_key = :key"
                " WHERE owner_kind = 'media' AND owner_id = :id RETURNING id"
            ),
            {"key": frozen, "id": media_id},
        ).one()
        queue.record_job_checkpoint(db, context=context)
        if published.status != "indexing":
            record(db, IndexSucceeded)
        record_input_change(db, owners=(f"media:{media_id}",))
        return published

    def fence_lexical(db: Session) -> Row[Any] | None:
        state = fence(db)
        if state is None:
            return None
        check_sections(db)
        if state.lexical_revision != revision or state.section_bounds_key != frozen:
            return None
        return state

    def publish_vectors(
        db: Session, _state: Row[Any], embeddings: Iterable[tuple[UUID, bytes]]
    ) -> ContentIndexResult:
        published = publish_embeddings(db, owner=owner, embeddings=embeddings, reason=reason)
        record(db, IndexSucceeded)
        return published

    return publish_prepared_index(
        execution_id=context.execution_id,
        owner=owner,
        phase="media",
        result=result,
        blocks_for_publication=None if work.lexical_ready else lambda: work.blocks,
        publish_text=publish_text,
        fence_lexical=fence_lexical,
        publish_vectors=publish_vectors,
    )


def index_phase[T](label: str, operation: Callable[[Session], T]) -> T:
    """One serializable transaction on a fresh session, retried on conflict."""
    with get_session_factory()() as db:
        return retry_serializable(db, label, lambda: operation(db))


# Recovery of a dead reindex execution.


def repair_dead_media_reindex(
    db: Session,
    *,
    viewer_id: UUID,
    media_id: UUID,
    expected_revision: int,
    expected_job_id: UUID,
) -> SearchRepairAdmission:
    """Requeue the exact dead job of the current revision.

    Retry rule: the same revision and job, no longer dead, is the repair that landed.
    Never touches the source or the materialization: a ``ready`` index keeps serving
    search until the rerun marks it ``indexing``.
    """

    def admit() -> SearchRepairAdmission:
        if not can_read_media(db, viewer_id, media_id):
            raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
        creator = db.scalar(
            text("SELECT created_by_user_id FROM media WHERE id = :id"), {"id": media_id}
        )
        if creator is None:
            raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
        if creator != viewer_id:
            raise ForbiddenError(ApiErrorCode.E_OWNER_REQUIRED, "Media owner required")
        state = _lock(db, media_id)
        if (
            db.scalar(
                text("SELECT processing_status::text FROM media WHERE id = :id"), {"id": media_id}
            )
            != "ready_for_reading"
        ):
            raise ConflictError(
                ApiErrorCode.E_REPAIR_NOT_ALLOWED, "Media is not ready for search indexing."
            )
        if state is None:
            raise ConflictError(
                ApiErrorCode.E_REPAIR_NOT_ALLOWED, "Media has no search index to repair."
            )
        job = _current_job(db, media_id, state.revision)
        if job is None or (state.revision, job.id) != (expected_revision, expected_job_id):
            current: dict[str, object] = {"revision": state.revision}
            if job is not None and job.status in ("dead", "held"):
                current["job_id"] = str(job.id)
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT,
                "The inspected search index execution is no longer current.",
                details={"current": current},
            )
        if job.status in ("dead", "held"):
            if job.status == "held":
                queue.resume_held_job(db, job_id=job.id)
            else:
                queue.requeue_dead_job(db, job_id=job.id)
            _event(db, media_id, IndexRecoveryAccepted(revision=state.revision))
        return SearchRepairAdmission(media_id=media_id, revision=state.revision, job_id=job.id)

    return retry_serializable(db, "repair_dead_media_reindex", admit)
