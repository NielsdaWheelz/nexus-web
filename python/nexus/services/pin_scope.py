"""The durable inventory records exactly which authorities admitted captured data."""

from __future__ import annotations

import json
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from nexus.auth.permissions import requested_media_ids_cte_sql
from nexus.db.models import MediaPart, ResourceEdge
from nexus.services.resource_graph.citations import edge_readable_filter
from nexus.services.resource_graph.liveness import edge_live_sql
from nexus.services.resource_graph.refs import require_ref
from nexus.services.resource_items.items import readable_identity_refs
from nexus.services.x_source import readable_x_capture_ids_sql


def _part_extent(part: MediaPart) -> list:
    # A before edge sorts before all descendants, an after edge after them.
    def point(index: int, offset: int, path: list[int], edge: str):
        return [index, offset, [*path, -1 if edge == "before" else 2**63 - 1]]

    return [
        str(part.source_media_id),
        part.source_generation,
        point(part.start_fragment_idx, part.start_offset, part.start_dom_path, part.start_dom_edge),
        point(part.end_fragment_idx, part.end_offset, part.end_dom_path, part.end_dom_edge),
    ]


def include_piece_extents(db: Session, refs: set[str]) -> None:
    ids = [UUID(r.split(":")[1]) for r in refs if r.startswith("media:")]
    for part in db.scalars(select(MediaPart).where(MediaPart.media_id.in_(ids))):
        refs.add(f"extent:{part.media_id}:" + json.dumps(_part_extent(part), separators=(",", ":")))


def allowed_refs(db: Session, viewer: UUID, refs: set[str]) -> set[str]:
    allowed: set[str] = set()
    extents = {
        r: (UUID(r.split(":", 2)[1]), json.loads(r.split(":", 2)[2]))
        for r in refs
        if r.startswith("extent:")
    }
    for scheme, authority in (
        ("media", requested_media_ids_cte_sql),
        ("x_capture", readable_x_capture_ids_sql),
    ):
        ids = {UUID(ref.split(":")[1]) for ref in refs if ref.startswith(scheme + ":")}
        if scheme == "media":
            ids.update(UUID(old[0]) for _, old in extents.values())
        if ids:
            rows = db.scalars(
                text(
                    f"SELECT id FROM unnest(CAST(:ids AS uuid[])) AS id WHERE id IN ({authority()})"
                ),
                {"viewer_id": viewer, "ids": list(ids)},
            )
            allowed.update(f"{scheme}:{id}" for id in rows)
    if extents:
        parts = {
            p.media_id: _part_extent(p)
            for p in db.scalars(
                select(MediaPart).where(MediaPart.media_id.in_([id for id, _ in extents.values()]))
            )
        }
        for ref, (part_id, old) in extents.items():
            current = parts.get(part_id)
            if f"media:{old[0]}" in allowed or (
                current
                and f"media:{part_id}" in allowed
                and current[:2] == old[:2]
                and current[2] <= old[2]
                and current[3] >= old[3]
            ):
                allowed.add(ref)
    edges = [UUID(r.split(":")[1]) for r in refs if r.startswith("edge:")]
    if edges:
        rows = db.scalars(
            select(ResourceEdge.id).where(
                ResourceEdge.id.in_(edges),
                edge_readable_filter(viewer),
                text(edge_live_sql("resource_edges")),
            )
        )
        allowed.update(f"edge:{id}" for id in rows)
    allowed.update(
        readable_identity_refs(
            db,
            viewer_id=viewer,
            refs=[
                require_ref(ref)
                for ref in refs
                if not ref.startswith(("media:", "x_capture:", "extent:", "edge:"))
            ],
        )
    )
    return refs & allowed
