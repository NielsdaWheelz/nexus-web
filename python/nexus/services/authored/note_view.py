"""The selected note reads the same committed body and edge projections as account reads.

The caller holds one repeatable-read transaction through membership, cursor validation
and presentation. Only its bounded edge slice is hydrated. No local-writing admission
or server replica registration occurs here.
"""

from typing import Literal
from uuid import UUID

from pydantic import Field, ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiErrorCode, InvalidRequestError
from nexus.schemas.authored import Counter, LinkState
from nexus.schemas.closed import Closed
from nexus.schemas.note_view import (
    NoteView,
    NoteViewBody,
    NoteViewChanged,
    NoteViewMissing,
    NoteViewReady,
    NoteViewRow,
    NoteViewWindow,
)
from nexus.services.authored import head
from nexus.services.resource_graph.refs import require_ref
from nexus.services.resource_items.items import resource_items_out
from nexus.services.search.query import decode_cursor, encode_cursor


class Position(Closed):
    viewer: UUID
    block: UUID
    via: UUID | None
    head: Counter
    direction: Literal["before", "after"]
    position: str = Field(max_length=8192)
    edge: UUID
    restart: bool = False
    inclusive: bool = False


# PostgreSQL can merge the two ordered endpoint indexes. Sorting a computed
# CASE across every adjacent edge makes a small page depend on the note's degree.
_EDGES = " UNION ALL ".join(
    f"""
    SELECT l.link_id AS id,(l.state #>> '{{position_{side},value}}') COLLATE "C" AS position,
        l.state->>'endpoint_{other}' AS peer,l.state
    FROM authored_links l
    WHERE l.account_id=:viewer AND l.state->>'endpoint_{side}'=:ref
      AND l.link_id IS DISTINCT FROM CAST(:via AS text)
      AND EXISTS (SELECT 1 FROM resource_edges e WHERE e.id=l.link_id::uuid
        AND e.user_id=l.account_id AND e.origin='user' AND e.authored_visible)
    """
    for side, other in (("a", "b"), ("b", "a"))
)


def selected_note(
    db: Session, viewer: UUID, block: UUID, via: UUID | None, limit: int, continuation: str | None
) -> NoteView:
    ref = f"note_block:{block}"
    # Match the outline's bounded rich body. A large body is explicit; a missing
    # or hidden root returns the same viewer-wide watermark without target details.
    note = db.execute(
        text("""
        SELECT CASE WHEN octet_length(body_pm_json::text)+octet_length(body_text)<=16770000
            THEN jsonb_build_object('body_pm_json',body_pm_json,'body_text',body_text) END AS body
        FROM note_blocks WHERE id=:block AND user_id=:viewer AND authored_visible
          AND (CAST(:via AS uuid) IS NULL OR EXISTS (
              SELECT 1 FROM resource_edges e
              WHERE e.user_id=:viewer AND e.id=CAST(:via AS uuid) AND e.origin='user' AND e.authored_visible
                AND ((e.source_scheme='note_block' AND e.source_id=:block)
                  OR (e.target_scheme='note_block' AND e.target_id=:block))))
    """),
        {"block": block, "viewer": viewer, "via": via},
    ).one_or_none()
    current = str(head(db, viewer))
    if note is None:
        return NoteViewMissing(head_cursor=current)
    position = None
    if continuation is not None:
        try:
            position = Position.model_validate(decode_cursor(continuation))
        except ValidationError as error:
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_CURSOR, "Invalid note position"
            ) from error
        if (position.viewer, position.block, position.via) != (viewer, block, via):
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_CURSOR, "Note position belongs to another view"
            )
        if not position.restart and position.head != current:
            # A restart replaces the complete window at the next transaction's
            # actual head. An unrelated write between requests cannot starve it.
            restart = position.model_copy(update={"head": current, "restart": True})
            return NoteViewChanged(restart=encode_cursor(restart.model_dump(mode="json")))

    params = {
        "viewer": viewer,
        "block": block,
        "ref": ref,
        "via": str(via) if via else None,
        "limit": limit,
    }
    descending = position is not None and position.direction == "before"
    order = "position DESC NULLS LAST,id DESC" if descending else "position ASC NULLS FIRST,id ASC"
    where = ""
    if position:
        comparison = "<" if position.direction == "before" else ">"
        if position.inclusive:
            comparison += "="
        where = f"WHERE (coalesce(position,''),id) {comparison} (:position,:edge)"
        params.update(position=position.position, edge=str(position.edge))
    # Include the nearest exterior edges and the tail in this same snapshot.
    # Empty pages after an edit retain an anchor, so the user can still page back.
    page = db.execute(
        text(f"""
        WITH edges AS NOT MATERIALIZED ({_EDGES}), selected AS MATERIALIZED (
            SELECT * FROM edges {where} ORDER BY {order} LIMIT :limit
        ), first_edge AS (SELECT position,id FROM selected ORDER BY position ASC NULLS FIRST,id LIMIT 1),
        last_edge AS (SELECT position,id FROM selected ORDER BY position DESC NULLS LAST,id DESC LIMIT 1)
        SELECT 'row' AS part,* FROM selected
        UNION ALL (SELECT 'before',* FROM edges WHERE (coalesce(position,''),id)<(SELECT coalesce(position,''),id FROM first_edge)
            ORDER BY position DESC NULLS LAST,id DESC LIMIT 1)
        UNION ALL (SELECT 'after',* FROM edges WHERE (coalesce(position,''),id)>(SELECT coalesce(position,''),id FROM last_edge)
            ORDER BY position ASC NULLS FIRST,id LIMIT 1)
        UNION ALL (SELECT 'tail',* FROM edges ORDER BY position DESC NULLS LAST,id DESC LIMIT 1)
        ORDER BY position ASC NULLS FIRST,id
    """),
        params,
    ).all()
    rows = [r for r in page if r.part == "row"]
    bounds = {r.part: LinkState.model_validate(r.state) for r in page if r.part != "row"}
    items = resource_items_out(db, viewer_id=viewer, refs=[require_ref(r.peer) for r in rows])

    def cursor(direction: Literal["before", "after"], index: int) -> str | None:
        if not rows:
            if (
                position is not None
                and bounds.get("tail") is not None
                and position.direction != direction
            ):
                return encode_cursor(
                    position.model_copy(
                        update={
                            "direction": direction,
                            "inclusive": True,
                            "restart": False,
                            "head": current,
                        }
                    ).model_dump(mode="json")
                )
            return None
        if direction not in bounds:
            return None
        row = rows[index]
        key = Position(
            viewer=viewer,
            block=block,
            via=via,
            head=current,
            direction=direction,
            position=row.position or "",
            edge=row.id,
        )
        return encode_cursor(key.model_dump(mode="json"))

    return NoteViewReady(
        ref=ref,
        head_cursor=current,
        body=NoteViewBody.model_validate(note.body) if note.body is not None else None,
        window=NoteViewWindow(
            rows=[
                NoteViewRow(link_id=r.id, item=item) for r, item in zip(rows, items, strict=True)
            ],
            before=bounds.get("before"),
            after=bounds.get("after"),
            tail=bounds.get("tail"),
            oversized_refs=[ref] if note.body is None else [],
            previous_cursor=cursor("before", 0),
            next_cursor=cursor("after", -1),
        ),
    )
