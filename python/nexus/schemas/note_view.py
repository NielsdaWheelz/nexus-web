"""One selected note and one bounded, read-only neighborhood at an account feed head."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from nexus.schemas.authored import Counter, LinkState
from nexus.schemas.closed import Closed
from nexus.schemas.resource_items import ResourceItemOut


class NoteViewBody(Closed):
    body_pm_json: dict[str, object]
    body_text: str


class NoteViewRow(Closed):
    link_id: UUID
    item: ResourceItemOut


class NoteViewWindow(Closed):
    rows: list[NoteViewRow]
    before: LinkState | None
    after: LinkState | None
    tail: LinkState | None
    oversized_refs: list[str]
    previous_cursor: str | None
    next_cursor: str | None


class NoteViewReady(Closed):
    kind: Literal["ready"] = "ready"
    ref: str
    head_cursor: Counter
    body: NoteViewBody | None
    window: NoteViewWindow


class NoteViewMissing(Closed):
    kind: Literal["missing"] = "missing"
    head_cursor: Counter


class NoteViewChanged(Closed):
    kind: Literal["changed"] = "changed"
    restart: str


type NoteView = Annotated[
    NoteViewReady | NoteViewMissing | NoteViewChanged, Field(discriminator="kind")
]
