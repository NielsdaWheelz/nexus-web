"""Reader roots are native content, quoted messages and exact neighbors of this media.

Native roots use canonical refs; citation occurrences use their edge identities.
Native owners retain their presentation and placement; graph facts add membership
metadata, never an incoming relationship.
Generic roots use current bounded items and only their own current source target.
This projection is read-only and never inspects a root's descendants.
"""

from __future__ import annotations

import zlib
from dataclasses import dataclass
from itertools import batched
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy.orm import Session

from nexus.db.models import ResourceEdge
from nexus.schemas.document_embeds import DocumentEmbedOut
from nexus.schemas.highlights import FragmentAnchorOut, TypedHighlightOut
from nexus.schemas.reader_document_map import (
    ReaderDirectFactOut,
    ReaderDocumentMapMarkerOut,
    ReaderEvidenceAnchorOut,
    ReaderEvidenceHighlightOut,
    ReaderEvidenceResolutionOut,
    ReaderEvidenceResolvedOut,
    ReaderEvidenceResourceOut,
    ReaderEvidenceRootOut,
    ReaderEvidenceSourceReferenceOut,
    ReaderEvidenceUnavailableOut,
)
from nexus.schemas.resource_items import (
    CitationSourceTargetKey,
    LocatedSourceLocationOut,
    UnavailableSourceLocationOut,
)
from nexus.schemas.retrieval import EpubFragmentOffsetsLocator, WebTextOffsetsLocator
from nexus.services.reader_apparatus import ReaderApparatusResponse, apparatus_resolution, note_mark
from nexus.services.reader_document import AdmittedReading
from nexus.services.reader_evidence_markers import build_markers, evidence_root_key
from nexus.services.reader_locations import (
    highlight_locator,
    locator_is_current_for_media,
    order_key_from_locator,
    timed_fragment_offset,
)
from nexus.services.resource_graph.connections import IncidentConnection, incident_connection
from nexus.services.resource_graph.refs import ResourceRef, assert_resource_ref
from nexus.services.resource_items.evidence import (
    resolve_reader_citation_targets,
    resolve_resource_source_targets,
)
from nexus.services.resource_items.items import passage_link_revision, resource_items_out
from nexus.services.resource_items.locations import media_passages, read_linked_passage_locators
from nexus.services.resource_items.routing import activations_from_resolved_passages

ReaderRootOrder = tuple[int, str, int, str]
ReaderMarkerOrder = tuple[float, str, str]


@dataclass(frozen=True, slots=True)
class ReaderEvidenceProjection:
    roots: list[tuple[ReaderRootOrder, bytes]]
    markers: list[tuple[ReaderMarkerOrder, bytes]]


def _direct_fact(connection: IncidentConnection) -> ReaderDirectFactOut:
    return ReaderDirectFactOut(
        edge_id=connection.edge_id,
        origin=connection.origin,
        ordinal=connection.ordinal,
        rationale=connection.rationale,
    )


def add_direct_fact(root: ReaderEvidenceRootOut, connection: IncidentConnection) -> None:
    """Keep the first exact edge on the root and expose rationale for machine facts."""
    if all(fact.edge_id != connection.edge_id for fact in root.direct_facts):
        root.direct_facts.append(_direct_fact(connection))


def build_reader_evidence(
    db: Session,
    *,
    reading: AdmittedReading,
    embeds: list[DocumentEmbedOut],
    highlights: list[TypedHighlightOut],
    apparatus: ReaderApparatusResponse,
    connections: list[IncidentConnection],
    passage_connections: list[tuple[ResourceEdge, ResourceRef, ResourceRef]],
    fragment_indexes: dict[str, int],
    fragment_ranges: dict[str, tuple[int, int]],
    fragment_times: dict[str, tuple[int, int]],
    total_fragment_chars: int,
    pdf_page_heights: dict[int, float],
) -> ReaderEvidenceProjection:
    """Merge direct facts by exact far ref after constructing domain-owned roots."""
    viewer_id, media_id = reading.viewer_id, reading.media_id
    media_kind = reading.scope.source_format if reading.scope is not None else reading.kind
    canonical_media_id, page_count = reading.source_media_id, reading.page_count

    def is_current(locator: dict[str, object]) -> bool:
        return locator_is_current_for_media(
            locator,
            media_id=canonical_media_id,
            fragment_indexes=fragment_indexes,
            page_count=page_count,
        )

    def placed(
        locator: dict[str, object], ref: str, timed: tuple[str, float] | None
    ) -> ReaderEvidenceResolvedOut:
        parsed = assert_resource_ref(ref)
        order = (
            locator if timed is None else {"fragment_id": timed[0], "start_offset": int(timed[1])}
        )
        return ReaderEvidenceResolvedOut(
            anchor=ReaderEvidenceAnchorOut.model_validate(
                {
                    "locator": locator,
                    "passage_anchor_id": parsed.id if parsed.scheme == "passage_anchor" else None,
                }
            ),
            order_key=order_key_from_locator(order, fragment_indexes) or ref,
        )

    def resolve_locator(locator: dict[str, object], ref: str) -> ReaderEvidenceResolutionOut:
        if not is_current(locator):
            return ReaderEvidenceUnavailableOut(reason="Stale")
        timed = timed_fragment_offset(locator, fragment_ranges, fragment_times)
        if timed is None and locator.get("type") in (
            "transcript_time_range",
            "audio_time_range",
            "video_time_range",
        ):
            return ReaderEvidenceUnavailableOut(reason="Unanchorable")
        try:
            return placed(locator, ref, timed)
        except ValidationError:
            # justify-ignore-error: a local locator outside reader grammar is explicitly stale.
            return ReaderEvidenceUnavailableOut(reason="Stale")

    highlight_refs = {f"highlight:{highlight.id}" for highlight in highlights}
    direct_refs = {
        connection.other.ref
        for connection in connections
        if not (connection.origin == "citation" and connection.ordinal is not None)
    }

    def markers_for(
        local_embeds: list[DocumentEmbedOut], local_roots: list[ReaderEvidenceRootOut]
    ) -> list[ReaderDocumentMapMarkerOut]:
        return build_markers(
            media_id=media_id,
            embeds=local_embeds,
            roots=local_roots,
            fragment_ranges=fragment_ranges,
            fragment_times=fragment_times,
            total_fragment_chars=total_fragment_chars,
            page_count=page_count,
            pdf_page_heights=pdf_page_heights,
        )

    # Source references with authored facts stay live until those facts are merged.
    # The rest are complete. Keep their encoded wire values and ordering keys only.
    packed_roots: list[tuple[ReaderRootOrder, bytes]] = []
    packed_markers: list[tuple[ReaderMarkerOrder, bytes]] = []
    connected_apparatus: dict[str, ReaderEvidenceRootOut] = {}
    connected_order: dict[str, int] = {}
    source_count = 0
    if apparatus.status in ("ready", "partial"):
        owner = ResourceRef("media", media_id)
        for batch in batched(apparatus.items, 128):
            refs = [ResourceRef("reader_apparatus_item", item.id) for item in batch]
            passages = media_passages(
                db,
                viewer_id=viewer_id,
                refs=refs,
                reading_media_ids={ref.uri: media_id for ref in refs},
                include_excerpts=False,
            )
            activations = activations_from_resolved_passages(
                db,
                viewer_id=viewer_id,
                refs=refs,
                missing_ref_uris=frozenset(),
                passages=passages,
            )
            standalone: list[ReaderEvidenceRootOut] = []
            for item in batch:
                resolution = apparatus_resolution(
                    item,
                    media_id=canonical_media_id,
                    fragment_indexes=fragment_indexes,
                    page_count=page_count,
                )
                marker_anchor_id = item.source_ref.get("marker_id")
                mark = note_mark(item, media_kind)
                passage = passages.get(item.resource_ref)
                root = ReaderEvidenceRootOut(
                    ref=item.resource_ref,
                    content=ReaderEvidenceSourceReferenceOut(
                        resource_ref=item.resource_ref,
                        action_ref=owner.uri,
                        label=f"footnote {mark}" if mark else "footnote",
                        activation=activations[item.resource_ref],
                        mark=mark,
                        stable_key=item.stable_key,
                        apparatus_kind=item.kind,
                        confidence=item.confidence,
                        link_revision=passage_link_revision(
                            passage.owner, passage.quote, passage.locator
                        )
                        if passage is not None
                        else None,
                        marker_anchor_id=marker_anchor_id
                        if isinstance(marker_anchor_id, str) and marker_anchor_id.strip()
                        else None,
                    ),
                    resolution=resolution,
                )
                slot = len(highlight_refs) + source_count
                source_count += 1
                if item.resource_ref in direct_refs:
                    connected_apparatus[item.resource_ref] = root
                    connected_order[item.resource_ref] = slot
                else:
                    standalone.append(root)
                    packed_roots.append(
                        (
                            _root_sort_key(root, {}, slot),
                            zlib.compress(root.model_dump_json().encode(), level=1),
                        )
                    )
            packed_markers.extend(
                (
                    (marker.position, marker.kind, marker.item_id),
                    zlib.compress(marker.model_dump_json().encode(), level=1),
                )
                for marker in markers_for([], standalone)
            )

    generic_refs = direct_refs - highlight_refs - connected_apparatus.keys()
    targets = resolve_resource_source_targets(
        db,
        viewer_id=viewer_id,
        refs=[assert_resource_ref(ref) for ref in sorted(generic_refs)],
        reading_media_id=media_id,
    )
    reading_media_ids = {ref: media_id for ref in highlight_refs}
    for ref, target in targets.items():
        if (
            target.source_activation is not None
            and target.source_activation.resource_ref == f"media:{media_id}"
            and isinstance(target.location, LocatedSourceLocationOut)
        ):
            reading_media_ids[ref] = media_id
    items = {
        item.ref: item
        for item in resource_items_out(
            db,
            viewer_id=viewer_id,
            refs=[assert_resource_ref(ref) for ref in sorted(highlight_refs | generic_refs)],
            reading_media_ids=reading_media_ids,
            excerpt_mode="full",
        )
    }
    roots: dict[str, ReaderEvidenceRootOut] = {}
    for highlight in highlights:
        ref = f"highlight:{highlight.id}"
        locator = highlight_locator(
            highlight.anchor.model_dump(mode="json"),
            media_kind=media_kind,
            exact=highlight.exact,
            prefix=highlight.prefix,
            suffix=highlight.suffix,
        )
        unresolved = (
            isinstance(highlight.anchor, FragmentAnchorOut)
            and highlight.anchor.start_offset is None
        )
        resolution = (
            ReaderEvidenceUnavailableOut(reason="Stale")
            if unresolved or not is_current(locator)
            else placed(locator, ref, None)
        )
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
                author_user_id=highlight.author_user_id,
                is_owner=highlight.is_owner,
            ),
            resolution=resolution,
        )

    roots.update(connected_apparatus)

    citation_targets = resolve_reader_citation_targets(
        db,
        reading=reading,
        targets=[
            CitationSourceTargetKey(
                edge_id=connection.edge_id,
                side="target" if connection.incoming else "source",
            )
            for connection in connections
            if connection.origin == "citation" and connection.ordinal is not None
        ],
    )
    first_facts: dict[str, int] = {}
    for index, connection in enumerate(connections):
        ref = connection.other.ref
        cited = connection.origin == "citation" and connection.ordinal is not None
        key = str(connection.edge_id) if cited else ref
        first_facts.setdefault(key, index)
        root = roots.get(key)
        if root is None:
            item = connection.other if cited else items[ref]
            target = citation_targets.get(connection.edge_id) if cited else targets.get(ref)
            resolution = None
            if (
                target is not None
                and target.source_activation is not None
                and target.source_activation.resource_ref == f"media:{media_id}"
            ):
                location = target.location
                if isinstance(location, UnavailableSourceLocationOut):
                    resolution = ReaderEvidenceUnavailableOut(
                        reason="Missing" if item.missing else "Unanchorable"
                    )
                elif isinstance(location, LocatedSourceLocationOut):
                    resolution = resolve_locator(location.locator.model_dump(mode="json"), item.ref)
            root = ReaderEvidenceRootOut(
                ref=ref,
                content=ReaderEvidenceResourceOut(item=item),
                resolution=resolution,
            )
            roots[key] = root
        add_direct_fact(root, connection)

    if passage_connections:
        placements = {
            anchor_id: resolve_locator(locator, f"passage_anchor:{anchor_id}")
            for anchor_id, (_, locator) in read_linked_passage_locators(
                db, viewer_id=viewer_id, anchors={near.id for _, near, _ in passage_connections}
            ).items()
            if locator is not None
        }
        occurrences = []
        for edge, near, other in passage_connections:
            resolution = placements.get(near.id) or ReaderEvidenceUnavailableOut(
                reason="Unanchorable"
            )
            if reading.scope is not None:
                if not isinstance(resolution, ReaderEvidenceResolvedOut):
                    continue
                locator = resolution.anchor.locator
                if not isinstance(
                    locator, (EpubFragmentOffsetsLocator, WebTextOffsetsLocator)
                ) or not reading.scope.contains(
                    UUID(str(locator.fragment_id)), locator.start_offset, locator.end_offset
                ):
                    continue
            occurrences.append((edge, near, other, resolution))
        far_items = items | {
            item.ref: item
            for item in resource_items_out(
                db,
                viewer_id=viewer_id,
                refs=list(
                    dict.fromkeys(other for _, _, other, _ in occurrences if other.uri not in items)
                ),
            )
        }
        for edge, near, other, resolution in occurrences:
            item = far_items[other.uri]
            incoming = edge.target_scheme == "passage_anchor" and edge.target_id == near.id
            root = ReaderEvidenceRootOut(
                ref=other.uri,
                near=near.uri,
                content=ReaderEvidenceResourceOut(item=item),
                resolution=resolution,
                direct_facts=[_direct_fact(incident_connection(edge, item, incoming))],
            )
            key = evidence_root_key(root)
            first_facts[key] = len(first_facts)
            roots[key] = root

    standalone_count = len(packed_roots)
    roots_out = list(roots.values())
    for index, (key, root) in enumerate(roots.items()):
        slot = connected_order.get(
            key, index if key in highlight_refs else index + standalone_count
        )
        packed_roots.append(
            (
                _root_sort_key(root, first_facts, slot),
                zlib.compress(root.model_dump_json().encode(), level=1),
            )
        )
    packed_markers.extend(
        (
            (marker.position, marker.kind, marker.item_id),
            zlib.compress(marker.model_dump_json().encode(), level=1),
        )
        for marker in markers_for(embeds, roots_out)
    )
    return ReaderEvidenceProjection(roots=packed_roots, markers=packed_markers)


def _root_sort_key(
    root: ReaderEvidenceRootOut, first_facts: dict[str, int], owner_slot: int
) -> ReaderRootOrder:
    key = evidence_root_key(root)
    if isinstance(root.resolution, ReaderEvidenceResolvedOut):
        return (0, root.resolution.order_key, 0, root.ref if root.near is None else key)
    if root.resolution is None:
        return (1, "", first_facts[key], key)
    return (2, root.resolution.sort_order_key or "", owner_slot, key)
