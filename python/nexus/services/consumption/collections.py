"""Frozen collection consumption snapshots and absolute writes.

Prepare captures full readable source membership under the caller's repeatable-read
snapshot. Apply validates every frozen id against unfiltered source membership, then
preflights all differing overrides under viewer_txn. Desired explicit states are inert
retries and return no old inverse. Only an acknowledged changed set carries exact undo.
Undo depends on current readability, never survival of the original collection.
"""

from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiErrorCode, ConflictError
from nexus.schemas import collection_actions as wire
from nexus.services import library_listing
from nexus.services.consumption import projection, state, viewer_txn
from nexus.services.feeds import entries, queries
from nexus.services.suggestion_changes import record_input_change


def ordered_source_ids(
    db: Session, viewer_id: UUID, target: wire.CollectionTarget
) -> tuple[str, list[UUID]]:
    """Known show catalogue or physical library contents, in the owner's fixed order."""
    if isinstance(target, wire.FeedCollectionTarget):
        return _feed_selection(db, viewer_id, target, state="all")
    return library_listing.ordered_selection_ids(
        db, viewer_id, target.library_id, library_listing.EntryView(None, None, None)
    )


def _feed_selection(
    db: Session, viewer_id: UUID, target: wire.FeedCollectionTarget, *, state: str
) -> tuple[str, list[UUID]]:
    queries.require_feed_access(db, viewer_id, target.feed_id)
    feed = db.execute(
        text("SELECT title,kind FROM feeds WHERE id=:id"), {"id": target.feed_id}
    ).one()
    if feed.kind != target.feed_kind:
        raise ConflictError(ApiErrorCode.E_SELECTION_CHANGED, "Source kind changed")
    media_ids = list(
        db.scalars(
            text(f"""
        SELECT media_id FROM ({entries.entry_rows_sql()}) e WHERE feed_id=:feed
        AND (:state='all' OR entry_state=:state)
        ORDER BY publication_order ASC NULLS LAST,media_id
    """),
            {"viewer_id": viewer_id, "feed": target.feed_id, "state": state},
        )
    )
    return feed.title, media_ids


def require_source_members(
    db: Session, viewer_id: UUID, target: wire.CollectionTarget, media_ids: list[UUID]
) -> dict[UUID, str]:
    """Mask unreadable media; refuse readable media that left the reviewed source."""
    kinds = projection.readable_kinds(db, viewer_id, media_ids)
    _, members = ordered_source_ids(db, viewer_id, target)
    if not set(media_ids) <= set(members):
        raise ConflictError(ApiErrorCode.E_SELECTION_CHANGED, "Items left the collection")
    return kinds


def prepare(
    db: Session, viewer_id: UUID, selection: wire.CollectionSelection
) -> wire.CollectionConsumptionPreparedOut:
    if isinstance(selection, wire.FeedCollectionSelection):
        label, media_ids = _feed_selection(db, viewer_id, selection, state=selection.state)
    else:
        label, media_ids = ordered_source_ids(db, viewer_id, selection)
    overrides = state.overrides(db, viewer_id, media_ids)
    return wire.CollectionConsumptionPreparedOut(
        label=label,
        items=[
            wire.StateItem(
                media_id=m,
                expected_override_revision=overrides[m].revision if m in overrides else None,
            )
            for m in media_ids
        ],
    )


def apply(
    viewer_id: UUID, body: wire.CollectionConsumptionRequest
) -> wire.CollectionConsumptionOut:
    def run(db: Session) -> wire.CollectionConsumptionOut:
        media_ids = [item.media_id for item in body.items]
        kinds = require_source_members(db, viewer_id, body.target, media_ids)
        undo = state.set_states_in_txn(
            db, viewer_id=viewer_id, items=body.items, desired_state=body.desired_state, kinds=kinds
        )
        if undo is not None:
            record_input_change(
                db, owners=(f"consumption:{viewer_id}:{item.media_id}" for item in body.items)
            )
        return wire.CollectionConsumptionOut(
            matched_count=len(media_ids), changed_count=len(undo.items) if undo else 0, undo=undo
        )

    return viewer_txn("set_collection_consumption", viewer_id, run)


def undo(
    viewer_id: UUID, receipt: wire.CollectionConsumptionUndoReceipt
) -> wire.CollectionConsumptionUndoOut:
    def run(db: Session) -> wire.CollectionConsumptionUndoOut:
        if state.undo_states_in_txn(db, viewer_id=viewer_id, receipt=receipt):
            record_input_change(
                db, owners=(f"consumption:{viewer_id}:{item.media_id}" for item in receipt.items)
            )
        return wire.CollectionConsumptionUndoOut(restored_count=len(receipt.items))

    return viewer_txn("undo_collection_consumption", viewer_id, run)
