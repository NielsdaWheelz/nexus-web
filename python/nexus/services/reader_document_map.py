"""One media's local annotations, apparatus and connections.

X thread composition owns no source fragments or apparatus. Its canonical post
maps own those facts and are loaded separately, once per source.
"""

from __future__ import annotations

import json
import zlib
from collections.abc import Callable
from contextlib import nullcontext
from io import BufferedIOBase
from operator import itemgetter
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiError, ApiErrorCode
from nexus.schemas.reader_document_map import (
    ReaderCaptureDocumentMapOut,
    ReaderDocumentMapOut,
    ReaderDocumentMapStatus,
)
from nexus.services import (
    document_embeds,
    highlights,
    reader_apparatus,
    reader_evidence,
)
from nexus.services.capabilities import is_document_status_ready
from nexus.services.reader_document import admit_reading, transcript_identity
from nexus.services.reader_publication import read_publication_generation
from nexus.services.resource_graph.connections import read_incident_connections
from nexus.services.resource_graph.refs import ResourceRef
from nexus.services.resource_items.versions import versions_for_ref


def write_reader_document_map(
    db: Session,
    *,
    viewer_id: UUID,
    media_id: UUID,
    output: BufferedIOBase,
    observe: Callable[[dict], None] | None = None,
) -> None:
    """Write one complete map while borrowing its caller's read-only snapshot."""
    reading = admit_reading(db, viewer_id=viewer_id, media_id=media_id)
    scope = reading.scope
    media_kind = reading.kind
    source_media_id = reading.source_media_id
    intervals = (
        {interval.fragment_id: interval for interval in scope.fragment_intervals}
        if scope is not None
        else None
    )

    # Reading order, as the reader document mounts it (transcripts by time).
    fragments = (
        db.execute(
            text(
                """
                SELECT id, idx, t_start_ms, t_end_ms,
                       CASE WHEN CAST(:admitted AS uuid[]) IS NULL
                            THEN COALESCE(length(canonical_text), 0) ELSE 0 END AS char_count
                FROM fragments
                WHERE media_id = :media_id
                  AND (CAST(:admitted AS uuid[]) IS NULL OR id = ANY(:admitted))
                ORDER BY t_start_ms ASC NULLS LAST, idx ASC
                """
            ),
            {
                "media_id": source_media_id,
                "admitted": list(intervals) if intervals is not None else None,
            },
        )
        .mappings()
        .all()
    )
    fragment_indexes = {str(row["id"]): index for index, row in enumerate(fragments)}
    fragment_ranges: dict[str, tuple[int, int]] = {}
    fragment_times = {
        str(row["id"]): (int(row["t_start_ms"]), int(row["t_end_ms"]))
        for row in fragments
        if row["t_start_ms"] is not None
        and row["t_end_ms"] is not None
        and row["t_end_ms"] > row["t_start_ms"]
    }
    total_fragment_chars = 0
    for row in fragments:
        if intervals is None:
            char_count = int(row["char_count"] or 0)
            fragment_ranges[str(row["id"])] = (total_fragment_chars, char_count)
        else:
            interval = intervals[row["id"]]
            char_count = interval.slice_char_count
            fragment_ranges[str(row["id"])] = (
                total_fragment_chars - interval.slice_start_offset,
                interval.slice_start_offset + char_count,
            )
        total_fragment_chars += char_count

    generation = None
    document = None
    if media_kind in ("epub", "web_article", "pdf", "text_part"):
        generation = (
            scope.body_generation
            if scope is not None
            else read_publication_generation(db, media_id=media_id)
        )
        if generation is None:
            if is_document_status_ready(reading.processing_status):
                # justify-defect: ready canonical content is installed by the publication owner.
                raise AssertionError("Readable document has no reader publication")
            raise ApiError(ApiErrorCode.E_MEDIA_NOT_READY, "Media has no reader publication")
        identity = f"g{generation}"
        if media_kind == "web_article":
            from nexus.services.reader_document import build_reader_document

            document = build_reader_document(
                db,
                media_id=media_id,
                viewer_id=viewer_id,
                pdf_file=lambda: (_ for _ in ()).throw(AssertionError("web document has no pdf")),
            )
            identity = document.identity
    else:
        identity = transcript_identity([str(row["id"]) for row in fragments])

    pdf_page_heights: dict[int, float] = {}
    if media_kind == "pdf":
        pdf_page_heights = {
            int(row["page_number"]): float(row["page_height"])
            for row in db.execute(
                text(
                    """
                    SELECT page_number, max(page_height) AS page_height
                    FROM pdf_page_text_spans
                    WHERE media_id = :media_id AND page_height IS NOT NULL
                    GROUP BY page_number
                    """
                ),
                {"media_id": media_id},
            )
            .mappings()
            .all()
        }

    embed_rows = (
        document_embeds.list_document_embeds_for_media(db, viewer_id=viewer_id, media_id=media_id)
        if media_kind == "web_article"
        else []
    )
    # X source bodies/relations belong to the document projection. Annotation maps
    # remain canonical-source-local and never duplicate child annotation stores.
    embed_rows = [embed for embed in embed_rows if embed.provider != "x"]
    with (
        nullcontext(reader_apparatus.ReaderApparatusResponse(status="empty", items=()))
        if reading.is_x_thread
        else reader_apparatus.read_media_apparatus(db, reading)
    ) as apparatus:
        projection = reader_evidence.build_reader_evidence(
            db,
            reading=reading,
            embeds=embed_rows,
            highlights=highlights.list_highlights_for_media(db, reading),
            apparatus=apparatus,
            connections=read_incident_connections(
                db, viewer_id=viewer_id, endpoint=ResourceRef("media", media_id)
            ),
            fragment_indexes=fragment_indexes,
            fragment_ranges=fragment_ranges,
            fragment_times=fragment_times,
            total_fragment_chars=total_fragment_chars,
            pdf_page_heights=pdf_page_heights,
        )
    if document is not None and document.kind != "pdf":
        from nexus.services.reader_evidence_markers import citation_point_markers

        points = citation_point_markers(
            occurrences=document.citation_occurrences, units=document.units
        )
        point_ids = {marker.item_id for marker in points}
        projection.markers[:] = [
            record for record in projection.markers if record[0][2] not in point_ids
        ]
        projection.markers.extend(
            (
                (marker.position, marker.kind, marker.item_id),
                zlib.compress(marker.model_dump_json().encode(), level=1),
            )
            for marker in points
        )
    status: ReaderDocumentMapStatus = (
        "partial"
        if apparatus.status in ("partial", "failed")
        else ("ready" if projection.roots or embed_rows else "empty")
    )
    model = ReaderDocumentMapOut(
        media_id=media_id,
        publication_generation=generation,
        evidence_version=versions_for_ref(
            db, viewer_id=viewer_id, ref=ResourceRef("media", media_id)
        ).get("evidence", 1),
        identity=identity,
        status=status,
        embeds=embed_rows,
        evidence=projection.evidence,
        markers=[],
    )
    metadata = model.model_dump(mode="json", exclude={"markers": True, "evidence": {"roots"}})
    if observe:
        observe(metadata)
    evidence = metadata.pop("evidence")
    output.write(b'{"data":')
    output.write(
        json.dumps(metadata, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()[
            :-1
        ]
    )
    output.write(b',"evidence":')
    output.write(
        json.dumps(evidence, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()[
            :-1
        ]
    )
    output.write(b',"roots":')
    _write_map_array(output, projection.roots, observe)
    output.write(b'},"markers":')
    _write_map_array(output, projection.markers, observe)
    output.write(b"}}")


def _write_map_array[K](
    output: BufferedIOBase, records: list[tuple[K, bytes]], observe: Callable[[dict], None] | None
) -> None:
    records.sort(key=itemgetter(0))
    output.write(b"[")
    for index, (_, packed) in enumerate(records):
        if index:
            output.write(b",")
        body = zlib.decompress(packed)
        if observe:
            observe(json.loads(body))
        output.write(body)
    output.write(b"]")


def get_capture_document_map(
    db: Session, *, viewer_id: UUID, capture_id: UUID
) -> ReaderCaptureDocumentMapOut:
    """Evidence on exactly the readable capture and its admitted direct context."""
    from sqlalchemy import select

    from nexus.auth.permissions import highlight_visibility_filter
    from nexus.db.models import Fragment, Highlight, HighlightFragmentAnchor
    from nexus.schemas.reader_document_map import (
        ReaderDocumentMapMarkerOut,
        ReaderEvidenceAnchorOut,
        ReaderEvidenceCountsOut,
        ReaderEvidenceHighlightOut,
        ReaderEvidenceOut,
        ReaderEvidenceResolvedOut,
        ReaderEvidenceResourceOut,
        ReaderEvidenceRootOut,
        ReaderEvidenceUnavailableOut,
    )
    from nexus.schemas.retrieval import XCaptureOffsetsLocator
    from nexus.services.reader_document import read_capture_document, reading_source_ranges
    from nexus.services.reader_evidence_markers import build_markers
    from nexus.services.resource_items.items import resource_items_out
    from nexus.services.text_quote import reads

    document = read_capture_document(db, viewer_id, capture_id)
    owners = {
        unit.x_post.owner.fragment_id: unit.x_post.owner.capture_id
        for unit in document.units
        if unit.x_post and unit.x_post.owner
    }
    ranges: dict[str, tuple[int, int]] = {}
    total = 0
    for unit, start, end in reading_source_ranges(document.units):
        if unit.x_post and unit.x_post.owner:
            fragment = str(unit.x_post.owner.fragment_id)
            ranges.setdefault(fragment, (total - start, len(unit.canonical_text)))
        total += end - start
    indexes = {key: index for index, key in enumerate(ranges)}
    rows = db.execute(
        select(Highlight, HighlightFragmentAnchor, highlights.fragment_anchor_slice)
        .join(HighlightFragmentAnchor, HighlightFragmentAnchor.highlight_id == Highlight.id)
        .join(Fragment, Fragment.id == HighlightFragmentAnchor.fragment_id)
        .where(
            HighlightFragmentAnchor.fragment_id.in_(owners), highlight_visibility_filter(viewer_id)
        )
        .order_by(Highlight.created_at, Highlight.id)
    ).all()
    refs = [ResourceRef("highlight", highlight.id) for highlight, _, _ in rows]
    items = {item.ref: item for item in resource_items_out(db, viewer_id=viewer_id, refs=refs)}
    roots: dict[str, ReaderEvidenceRootOut] = {}
    for highlight, anchor, words in rows:
        ref = f"highlight:{highlight.id}"
        if ref not in items or anchor.fragment_id not in owners:
            continue
        order_key = f"fragment:{indexes[str(anchor.fragment_id)]:010d}:{anchor.start_offset:010d}"
        resolution: ReaderEvidenceResolvedOut | ReaderEvidenceUnavailableOut
        if words is not None and reads(words, highlight.exact):
            locator = XCaptureOffsetsLocator(
                type="x_capture_offsets",
                capture_id=owners[anchor.fragment_id],
                fragment_id=anchor.fragment_id,
                start_offset=anchor.start_offset,
                end_offset=anchor.end_offset,
                text_quote_selector={
                    "exact": highlight.exact,
                    "prefix": highlight.prefix,
                    "suffix": highlight.suffix,
                },
            )
            resolution = ReaderEvidenceResolvedOut(
                anchor=ReaderEvidenceAnchorOut(locator=locator), order_key=order_key
            )
        else:
            resolution = ReaderEvidenceUnavailableOut(reason="Stale", sort_order_key=order_key)
        roots[ref] = ReaderEvidenceRootOut(
            ref=ref,
            content=ReaderEvidenceHighlightOut(
                item=items[ref],
                highlight_id=highlight.id,
                quote=highlight.exact,
                prefix=highlight.prefix,
                suffix=highlight.suffix,
                color=highlight.color,
                created_at=highlight.created_at,
                updated_at=highlight.updated_at,
                author_user_id=highlight.user_id,
                is_owner=highlight.user_id == viewer_id,
            ),
            resolution=resolution,
        )
    for fragment_id in owners:
        endpoint = ResourceRef("fragment", fragment_id)
        connections = read_incident_connections(db, viewer_id=viewer_id, endpoint=endpoint)
        for connection in connections:
            cited = connection.origin == "citation" and connection.ordinal is not None
            if cited and owners[fragment_id] != capture_id:
                continue
            ref = connection.other.ref
            key = str(connection.edge_id) if cited else ref
            root = roots.get(key)
            if root is None:
                root = ReaderEvidenceRootOut(
                    ref=ref,
                    content=ReaderEvidenceResourceOut(item=connection.other),
                    resolution=None,
                )
                roots[key] = root
            reader_evidence.add_direct_fact(root, connection)
    values = list(roots.values())
    counts = ReaderEvidenceCountsOut(
        highlights=len(rows),
        citations=sum(
            any(f.origin == "citation" and f.ordinal is not None for f in root.direct_facts)
            for root in values
        ),
        links=sum(
            any(f.origin not in ("citation", "assistant", "discovery") for f in root.direct_facts)
            for root in values
        ),
        machine_links=sum(
            any(f.origin in ("assistant", "discovery") for f in root.direct_facts)
            for root in values
        ),
    )
    markers: list[ReaderDocumentMapMarkerOut] = build_markers(
        media_id=capture_id,
        embeds=[],
        roots=values,
        fragment_ranges=ranges,
        fragment_times={},
        total_fragment_chars=total,
        page_count=None,
        pdf_page_heights={},
    )
    from nexus.services.reader_evidence_markers import citation_point_markers

    markers.extend(
        citation_point_markers(occurrences=document.citation_occurrences, units=document.units)
    )
    markers.sort(key=lambda marker: (marker.position, marker.kind, marker.item_id))
    return ReaderCaptureDocumentMapOut(
        capture_id=capture_id,
        publication_generation=None,
        evidence_version=sum(
            versions_for_ref(db, viewer_id=viewer_id, ref=ResourceRef("fragment", fragment)).get(
                "evidence", 1
            )
            for fragment in owners
        ),
        identity=document.identity,
        status="ready" if values else "empty",
        embeds=[],
        evidence=ReaderEvidenceOut(apparatus_source=None, roots=values, counts=counts),
        markers=markers,
    )
