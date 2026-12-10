"""Read state writes: the explicit override, completion, the reader cursor and listening.

The override is one register per viewer and media: ``finished``, ``unread`` or none (a null
status), with a revision every write advances and never reuses; it is the version that finish
undo and the natural-end settle carry. A finish answers what its undo restores; nothing is kept
for it on the server. Every write runs in :func:`viewer_txn`.
"""

from __future__ import annotations

from typing import Literal
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import Row
from sqlalchemy.orm import Session

from nexus.errors import ApiErrorCode, ConflictError, InvalidRequestError, NotFoundError
from nexus.ids import new_uuid7
from nexus.schemas import collection_actions as collection_wire
from nexus.schemas import consumption as wire
from nexus.schemas.reader import CursorWrite, ReaderCursorSnapshot, XReaderResumeState
from nexus.services.consumption import (
    lectern,
    listening,
    observation,
    projection,
    reader_cursor,
    viewer_txn,
)
from nexus.services.library_entries import lock_media_for_reference
from nexus.services.reader_publication import (
    lock_publication_generation,
    read_publication_generation,
)
from nexus.services.suggestion_changes import engagement_gate, record_input_change

_EPISODE = "podcast_episode"
Status = Literal["finished", "unread"] | None


def get_player(db: Session, viewer_id: UUID, media_id: UUID) -> wire.PlayerActivationOut:
    """The descriptor every play starts from; 404 when not playable."""
    descriptor = projection.player_descriptors(db, viewer_id=viewer_id, media_ids=[media_id]).get(
        media_id
    )
    if descriptor is None:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    return wire.PlayerActivationOut(
        descriptor=descriptor, observation=observation.read(db, viewer_id, media_id)
    )


def _check_cursor_identity(
    db: Session, user_id: UUID, media_id: UUID, kind: str, expected: str
) -> None:
    from nexus.services.media_text_scope import read_media_text_scope
    from nexus.services.reader_document import (
        read_reader_text_plan,
        transcript_identity,
        x_document_identity,
    )

    if kind in ("video", "podcast_episode"):
        ids = db.execute(
            text(
                "SELECT id FROM fragments WHERE media_id=:id ORDER BY t_start_ms ASC NULLS LAST, idx ASC"
            ),
            {"id": media_id},
        ).scalars()
        identity = transcript_identity([str(id_) for id_ in ids])
    elif kind == "text_part":
        identity = f"g{read_media_text_scope(db, media_id).body_generation}"
    elif kind == "web_article":
        generation = read_publication_generation(db, media_id=media_id)
        plan = read_reader_text_plan(db, user_id, media_id)
        identity = x_document_identity(generation, plan.units) if generation is not None else None
    else:
        identity = f"g{read_publication_generation(db, media_id=media_id)}"
    if identity != expected:
        raise ConflictError(ApiErrorCode.E_READER_CONTENT_CHANGED, "Reader publication changed")


def get_reader_cursor(
    db: Session, viewer_id: UUID, media_id: UUID, expected_identity: str | None = None
) -> ReaderCursorSnapshot:
    kind = _cursor_kind(db, viewer_id, media_id)
    if expected_identity is not None:
        _check_cursor_identity(db, viewer_id, media_id, kind, expected_identity)
    return reader_cursor.load(db, viewer_id=viewer_id, media_id=media_id)


def put_reader_cursor(viewer_id: UUID, media_id: UUID, write: CursorWrite) -> ReaderCursorSnapshot:
    """Save the cursor, mark engagement and clear unread or finish, in one transaction."""

    def run(db: Session) -> ReaderCursorSnapshot:
        kind = _cursor_kind(db, viewer_id, media_id)
        if kind == "text_part":
            lock_media_for_reference(db, media_id)
        # A web save holds the publication lock, so a source replacement's cursor remap cannot
        # interleave with it.
        expected = write.expected_reader_generation
        if (
            isinstance(write.locator, XReaderResumeState) or kind == "text_part"
        ) and expected is None:
            raise InvalidRequestError(
                message="Source-backed cursor writes require the displayed reader generation"
            )
        generation = (
            lock_publication_generation(db, media_id=media_id)
            if kind == "web_article" or expected is not None
            else None
        )
        if expected is not None and generation != expected:
            raise ConflictError(ApiErrorCode.E_READER_CONTENT_CHANGED, "Reader publication changed")
        if write.expected_identity is not None:
            _check_cursor_identity(db, viewer_id, media_id, kind, write.expected_identity)
        gate = engagement_gate(db, viewer_id=viewer_id, media_id=media_id, listening=False)
        snapshot, accepted = reader_cursor.save(
            db, viewer_id=viewer_id, media_id=media_id, kind=kind, write=write
        )
        if not accepted:
            return snapshot
        db.execute(
            text("""
                INSERT INTO reader_engagement_states (id, user_id, media_id, last_engaged_at)
                VALUES (:id, :viewer_id, :media_id, now())
                ON CONFLICT (user_id, media_id) DO UPDATE SET last_engaged_at = now()
            """),
            {"id": new_uuid7(), "viewer_id": viewer_id, "media_id": media_id},
        )
        if kind != _EPISODE:  # a transcript is not listening
            _resume(db, viewer_id, media_id)
        if gate.moved(db, viewer_id=viewer_id):
            record_input_change(db, owners=(f"consumption:{viewer_id}:{media_id}",))
        return snapshot

    return viewer_txn("reader_cursor_write", viewer_id, run)


def record_listening(
    viewer_id: UUID, media_id: UUID, body: wire.ListeningIn
) -> wire.EpisodeConsumptionObservation:
    """Store one sample under its epoch; a stale epoch answers 409 with the current fences."""

    def run(db: Session) -> wire.EpisodeConsumptionObservation:
        _episode(db, viewer_id, media_id)
        gate = engagement_gate(db, viewer_id=viewer_id, media_id=media_id, listening=True)
        heard = listening.write(db, viewer_id=viewer_id, media_id=media_id, sample=body)
        if heard is None:
            raise ConflictError(
                ApiErrorCode.E_STALE_LISTENING_REVISION,
                "Listening progress was reset",
                details={
                    "current": observation.read(db, viewer_id, media_id).model_dump(mode="json")
                },
            )
        _resume(db, viewer_id, media_id)
        result = observation.read(db, viewer_id, media_id)
        if gate.moved(db, viewer_id=viewer_id):
            record_input_change(db, owners=(f"consumption:{viewer_id}:{media_id}",))
        return result

    return viewer_txn("record_listening", viewer_id, run)


def finish(viewer_id: UUID, media_id: UUID, body: wire.FinishIn) -> wire.Finish:
    """Mark finished, record the first completion and optionally leave the lectern.

    Shown Finished means a finished override, so finish checks the register directly.
    Unread checks the projection because an item can be unread without an override.
    """

    def run(db: Session) -> wire.Finish:
        _kind(db, viewer_id, media_id)
        prior = _override(db, viewer_id, media_id)
        result = (
            wire.Finish(
                revision=prior.revision, prior_status="finished", completion_id=None, removed=None
            )
            if prior is not None and prior.status == "finished"
            else _finish(db, viewer_id, media_id, prior)
        )
        if body.leave_lectern:
            result.removed = lectern.remove_media_in_txn(db, viewer_id=viewer_id, media_id=media_id)
        if result.prior_status != "finished" or result.removed is not None:
            record_input_change(db, owners=(f"consumption:{viewer_id}:{media_id}",))
        return result

    return viewer_txn("finish", viewer_id, run)


def undo_finish(viewer_id: UUID, media_id: UUID, body: wire.Finish) -> wire.ConsumptionOverrideOut:
    """While the override still holds the finish's revision, put back its prior status, drop the
    completion it recorded and the row it removed. A prior status of finished is already held,
    so only the row goes back. A resend that already landed succeeds."""

    def run(db: Session) -> wire.ConsumptionOverrideOut:
        kind = _kind(db, viewer_id, media_id)
        current = _override(db, viewer_id, media_id)
        params = {"viewer_id": viewer_id, "media_id": media_id, "id": body.completion_id}
        if current is not None and current.revision == body.revision:
            revision = current.revision
            if current.status != body.prior_status:
                revision = _set_override(db, viewer_id, media_id, body.prior_status)
                db.execute(
                    text("""DELETE FROM consumption_completion_facts
                            WHERE id = :id AND user_id = :viewer_id AND media_id = :media_id"""),
                    params,
                )
                _fence(db, viewer_id, media_id, kind)
        elif (
            current is None
            or body.prior_status == "finished"
            or current.revision != body.revision + 1
            or current.status != body.prior_status
            or db.scalar(
                text("SELECT EXISTS (SELECT 1 FROM consumption_completion_facts WHERE id = :id)"),
                params,
            )
        ):
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT, "Completion is no longer undoable"
            )
        else:
            revision = current.revision
        if body.removed is not None:
            lectern.restore_in_txn(db, viewer_id=viewer_id, media_id=media_id, removed=body.removed)
        if revision != body.revision or body.removed is not None:
            record_input_change(db, owners=(f"consumption:{viewer_id}:{media_id}",))
        return wire.ConsumptionOverrideOut(override_revision=revision)

    return viewer_txn("undo_finish", viewer_id, run)


def mark_unread(viewer_id: UUID, media_id: UUID) -> wire.UnreadOut:
    """Unread, and retire every earlier cursor save and listening sample. Already shown unread,
    it writes nothing and answers the current revision, if any."""

    def run(db: Session) -> wire.UnreadOut:
        kind = _kind(db, viewer_id, media_id)
        shown = projection.media_read_states(db, viewer_id=viewer_id, media_ids=[media_id])[
            media_id
        ]
        if shown.state == "Unread":
            current = _override(db, viewer_id, media_id)
            return wire.UnreadOut(override_revision=None if current is None else current.revision)
        revision = _set_override(db, viewer_id, media_id, "unread")
        _fence(db, viewer_id, media_id, kind)
        record_input_change(db, owners=(f"consumption:{viewer_id}:{media_id}",))
        return wire.UnreadOut(override_revision=revision)

    return viewer_txn("mark_unread", viewer_id, run)


def reset_progress(viewer_id: UUID, media_id: UUID) -> wire.ConsumptionOverrideOut:
    """Empty cursor, listening at zero, no override and no engagement; history stays."""

    def run(db: Session) -> wire.ConsumptionOverrideOut:
        kind = _cursor_kind(db, viewer_id, media_id)
        reader_cursor.reset(db, viewer_id=viewer_id, media_id=media_id)
        db.execute(
            text("""DELETE FROM reader_engagement_states
                    WHERE user_id = :viewer_id AND media_id = :media_id"""),
            {"viewer_id": viewer_id, "media_id": media_id},
        )
        revision = _set_override(db, viewer_id, media_id, None)
        if kind == _EPISODE:
            listening.reset(db, viewer_id=viewer_id, media_id=media_id)
        record_input_change(db, owners=(f"consumption:{viewer_id}:{media_id}",))
        return wire.ConsumptionOverrideOut(override_revision=revision)

    return viewer_txn("reset_progress", viewer_id, run)


def settle_natural_end(
    viewer_id: UUID, media_id: UUID, body: wire.NaturalEndIn
) -> wire.EpisodeConsumptionObservation:
    """Finish an episode its device heard end and leave the Lectern, fenced on the override
    revision the device last saw and the terminal sample's epoch. 409 when superseded; a resend
    that already landed (the next revision, finished, same epoch) succeeds."""

    def run(db: Session) -> wire.EpisodeConsumptionObservation:
        settle_natural_end_in_txn(db, viewer_id, media_id, body)
        result = observation.read(db, viewer_id, media_id)
        return result

    return viewer_txn("settle_natural_end", viewer_id, run)


def natural_end_is_settled(
    db: Session, viewer_id: UUID, media_id: UUID, body: wire.NaturalEndIn
) -> bool:
    """Inspect the full retry postcondition under the caller's viewer lock."""
    current = _override(db, viewer_id, media_id)
    return (
        current is not None
        and current.status == "finished"
        and current.revision == (body.expected_override_revision or 0) + 1
        and observation.read(db, viewer_id, media_id).state.reset_epoch
        == body.terminal_listening.expected_reset_epoch
        and not db.scalar(
            text(
                f"SELECT EXISTS (SELECT 1 FROM ({lectern.membership_rows_sql()}) members "
                "WHERE media_id = :media_id)"
            ),
            {"viewer_id": viewer_id, "media_id": media_id},
        )
    )


def settle_natural_end_in_txn(
    db: Session, viewer_id: UUID, media_id: UUID, body: wire.NaturalEndIn
) -> None:
    """Complete and leave lectern atomically in the caller's viewer-locked transaction.

    A landed retry only inspects the joint postcondition. Later reset, unread or
    lectern re-add refuses; no retry may erase a newer consumption decision.
    """
    _episode(db, viewer_id, media_id)
    current = _override(db, viewer_id, media_id)
    if (
        current.revision if current else None
    ) == body.expected_override_revision and listening.write(
        db, viewer_id=viewer_id, media_id=media_id, sample=body.terminal_listening
    ):
        _finish(db, viewer_id, media_id, current)
        lectern.remove_media_in_txn(db, viewer_id=viewer_id, media_id=media_id)
        record_input_change(db, owners=(f"consumption:{viewer_id}:{media_id}",))
    elif not natural_end_is_settled(db, viewer_id, media_id, body):
        raise ConflictError(
            ApiErrorCode.E_RESOURCE_CONFLICT,
            "The natural end was superseded",
            details={"current": observation.read(db, viewer_id, media_id).model_dump(mode="json")},
        )


def set_states_in_txn(
    db: Session,
    *,
    viewer_id: UUID,
    items: list[collection_wire.StateItem],
    kinds: dict[UUID, str],
    desired_state: Literal["finished", "unread"],
) -> collection_wire.CollectionConsumptionUndoReceipt | None:
    """Preflight every override, then change only differing explicit states.

    The caller validates source membership. Current = desired is inert before
    revision comparison. The inverse names only this transaction's actual changes
    and completion insertions; a replay cannot reconstruct an earlier receipt.
    """
    current_by_media = overrides(db, viewer_id, list(kinds))
    changes: list[tuple[UUID, Row | None]] = []
    for item in items:
        current = current_by_media.get(item.media_id)
        if current is not None and current.status == desired_state:
            continue
        if (current.revision if current else None) != item.expected_override_revision:
            raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Item state changed")
        changes.append((item.media_id, current))
    inverse = []
    for media_id, current in changes:
        prior_status = current.status if current else None
        completion_id = None
        if desired_state == "finished":
            finished = _finish(db, viewer_id, media_id, current)
            revision = finished.revision
            completion_id = finished.completion_id
        else:
            revision = _set_override(db, viewer_id, media_id, "unread")
            _fence(db, viewer_id, media_id, kinds[media_id])
        inverse.append(
            collection_wire.UndoItem(
                media_id=media_id,
                applied_override_revision=revision,
                prior_status=prior_status,
                created_completion_id=completion_id,
            )
        )
    return (
        collection_wire.CollectionConsumptionUndoReceipt(
            applied_status=desired_state, items=inverse
        )
        if inverse
        else None
    )


def undo_states_in_txn(
    db: Session, *, viewer_id: UUID, receipt: collection_wire.CollectionConsumptionUndoReceipt
) -> bool:
    """Restore every applied register or accept an entirely exact inert replay.

    Preflight all readability, revisions, statuses and completion identities before
    any write. Mixed/superseded receipts refuse atomically. Restore advances epochs
    and revisions, preserves progress/history, and deletes only named owned facts.
    """
    applied = True
    restored = True
    media_ids = [item.media_id for item in receipt.items]
    kinds = projection.readable_kinds(db, viewer_id, media_ids)
    current_by_media = overrides(db, viewer_id, media_ids)
    completion_ids = [
        item.created_completion_id for item in receipt.items if item.created_completion_id
    ]
    completions = (
        {
            row.id: (row.user_id, row.media_id)
            for row in db.execute(
                text(
                    "SELECT id, user_id, media_id FROM consumption_completion_facts WHERE id=ANY(:ids)"
                ),
                {"ids": completion_ids},
            )
        }
        if completion_ids
        else {}
    )
    for item in receipt.items:
        current = current_by_media.get(item.media_id)
        completion = completions.get(item.created_completion_id)
        owns_completion = item.created_completion_id is None or completion == (
            viewer_id,
            item.media_id,
        )
        applied = applied and (
            current is not None
            and current.revision == item.applied_override_revision
            and current.status == receipt.applied_status
            and owns_completion
        )
        restored = restored and (
            current is not None
            and current.revision == item.applied_override_revision + 1
            and current.status == item.prior_status
            and completion is None
        )
    if restored:
        return False
    if not applied:
        raise ConflictError(
            ApiErrorCode.E_RESOURCE_CONFLICT, "These items changed; this attempt changed nothing"
        )
    for item in receipt.items:
        _set_override(db, viewer_id, item.media_id, item.prior_status)
        if item.created_completion_id is not None:
            db.execute(
                text(
                    "DELETE FROM consumption_completion_facts "
                    "WHERE id = :id AND user_id = :viewer_id AND media_id = :media_id"
                ),
                {
                    "id": item.created_completion_id,
                    "viewer_id": viewer_id,
                    "media_id": item.media_id,
                },
            )
        _fence(db, viewer_id, item.media_id, kinds[item.media_id])
    return True


def delete_media_consumption_state_in_txn(db: Session, *, media_id: UUID) -> None:
    """Media teardown: state, progress and history. Lectern owns its separate fenced cleanup."""
    viewers = db.scalars(
        text(
            "SELECT user_id FROM podcast_listening_states WHERE media_id = :media UNION SELECT user_id FROM consumption_overrides WHERE media_id = :media"
        ),
        {"media": media_id},
    )
    for viewer_id in viewers:
        observation.advance(db, viewer_id)
    for table in (
        "podcast_listening_states",
        "consumption_overrides",
        "reader_engagement_states",
        "reader_media_state",
        "consumption_activity_exclusions",
        "consumption_activity_spans",
        "consumption_completion_facts",
    ):
        db.execute(text(f"DELETE FROM {table} WHERE media_id = :media_id"), {"media_id": media_id})


def _finish(db: Session, viewer_id: UUID, media_id: UUID, prior: Row | None) -> wire.Finish:
    """Finished, and the first completion fact when this is a transition to finished."""
    prior_status = prior.status if prior else None
    revision = _set_override(db, viewer_id, media_id, "finished")
    completion = None if prior_status == "finished" else _record_completion(db, viewer_id, media_id)
    return wire.Finish(
        revision=revision, prior_status=prior_status, completion_id=completion, removed=None
    )


def _resume(db: Session, viewer_id: UUID, media_id: UUID) -> None:
    """Accepted progress clears unread; known progress at 0.95 or more finishes (I7)."""
    current = _override(db, viewer_id, media_id)
    if current is not None and current.status == "unread":
        _set_override(db, viewer_id, media_id, None)
    state = projection.media_read_states(db, viewer_id=viewer_id, media_ids=[media_id])[media_id]
    if state.state != "Finished" and (state.progress or 0) >= projection.FINISHED_PROGRESSION:
        _finish(db, viewer_id, media_id, _override(db, viewer_id, media_id))


def overrides(db: Session, viewer_id: UUID, media_ids: list[UUID]) -> dict[UUID, Row]:
    return {
        row.media_id: row
        for row in db.execute(
            text("""SELECT media_id, status, revision FROM consumption_overrides
                    WHERE user_id = :viewer_id AND media_id = ANY(:ids)"""),
            {"viewer_id": viewer_id, "ids": media_ids},
        )
    }


def _override(db: Session, viewer_id: UUID, media_id: UUID) -> Row | None:
    return overrides(db, viewer_id, [media_id]).get(media_id)


def _set_override(db: Session, viewer_id: UUID, media_id: UUID, status: Status) -> int:
    """Write the register; every write advances the revision (I4)."""
    observation.advance(db, viewer_id)
    return db.scalar(
        text("""
            INSERT INTO consumption_overrides (user_id, media_id, status, revision)
            VALUES (:viewer_id, :media_id, :status, 1)
            ON CONFLICT (user_id, media_id) DO UPDATE
            SET status = EXCLUDED.status, revision = consumption_overrides.revision + 1
            RETURNING revision
        """),
        {"viewer_id": viewer_id, "media_id": media_id, "status": status},
    )


def _record_completion(db: Session, viewer_id: UUID, media_id: UUID) -> UUID | None:
    """The one completion fact per viewer and media, with the modality its kind implies (I8)."""
    return db.scalar(
        text("""
            INSERT INTO consumption_completion_facts (id, user_id, media_id, modality)
            SELECT :id, :viewer_id, m.id,
                   CASE m.kind WHEN 'podcast_episode' THEN 'Listening'
                               WHEN 'video' THEN 'Viewing' ELSE 'Reading' END
            FROM media m WHERE m.id = :media_id
            ON CONFLICT (user_id, media_id) DO NOTHING
            RETURNING id
        """),
        {"id": new_uuid7(), "viewer_id": viewer_id, "media_id": media_id},
    )


def _fence(db: Session, viewer_id: UUID, media_id: UUID, kind: str) -> None:
    """Retire earlier cursor saves and listening samples without moving either."""
    reader_cursor.fence(db, viewer_id=viewer_id, media_id=media_id)
    if kind == _EPISODE:
        listening.fence(db, viewer_id=viewer_id, media_id=media_id)


def _kind(db: Session, viewer_id: UUID, media_id: UUID) -> str:
    """The media's kind; 404 unless the viewer can read it."""
    return projection.readable_kinds(db, viewer_id, [media_id])[media_id]


def _episode(db: Session, viewer_id: UUID, media_id: UUID) -> None:
    if _kind(db, viewer_id, media_id) != _EPISODE:
        raise InvalidRequestError(ApiErrorCode.E_INVALID_KIND, "Podcast episodes only")


def _cursor_kind(db: Session, viewer_id: UUID, media_id: UUID) -> str:
    kind = _kind(db, viewer_id, media_id)
    if not reader_cursor.supports(kind):
        raise InvalidRequestError(message=f"Reader state is not supported for media kind '{kind}'")
    return kind
