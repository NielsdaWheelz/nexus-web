"""Closed replication envelopes. Counters are decimal signed-64-bit strings."""

from datetime import date, datetime
from typing import Annotated, Literal, Self, TypedDict
from uuid import UUID

from pydantic import AfterValidator, Field, model_validator

from nexus.schemas.closed import Closed
from nexus.schemas.highlight_color import HighlightColor
from nexus.schemas.reader_excerpts import ExcerptView, FrozenExcerpt
from nexus.schemas.retrieval import RetrievalLocator


def _counter(value: str) -> str:
    if str(int(value)) != value or not 0 <= int(value) <= 9223372036854775807:
        raise ValueError("expected a canonical nonnegative int64 decimal")
    return value


Counter = Annotated[str, AfterValidator(_counter)]
AUTHORED_FORMAT_REVISION = 10
PageWorkTime = Annotated[int, Field(strict=True, gt=0, le=253402300799999)]


class PageCredit(TypedDict):
    ref: str
    at_ms: int


def _vector(value: dict[str, str]) -> dict[str, str]:
    if any(str(UUID(key)) != key for key in value):
        raise ValueError("vector replica ids must be canonical uuids")
    return value


Vector = Annotated[dict[str, Counter], AfterValidator(_vector)]


class Stamp(Closed):
    lamport: Counter
    replica_id: UUID


class Register[T](Closed):
    value: T
    stamp: Stamp


def _local_date(value: str) -> str:
    if date.fromisoformat(value).isoformat() != value:
        raise ValueError("expected a YYYY-MM-DD civil date")
    return value


LocalDate = Annotated[str, AfterValidator(_local_date)]


class WorkDesignation(Closed):
    kind: Literal["todo", "habit", "card"]
    enabled: bool = Field(strict=True)


def _utc_instant(value: str) -> str:
    datetime.fromisoformat(value)
    return value


ImportInstant = Annotated[
    str,
    Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$"),
    AfterValidator(_utc_instant),
]
TodoState = Literal["backlog", "next_up", "doing_now", "blocked", "done", "cancelled"]


class TodoLifecycle(Closed):
    state: TodoState
    completed_on: LocalDate | None

    @model_validator(mode="after")
    def only_done_has_a_date(self) -> Self:
        if self.state != "done" and self.completed_on is not None:
            raise ValueError("Only done todos carry a completion date")
        return self


class WorkSelection(Closed):
    ref: str
    captured: Stamp
    designation: Register[WorkDesignation]
    imported_created_at: ImportInstant | None
    imported_updated_at: ImportInstant | None

    @model_validator(mode="after")
    def import_times_are_paired(self) -> Self:
        if (self.imported_created_at is None) != (self.imported_updated_at is None):
            raise ValueError("Import times must be paired")
        return self


class TodoRow(Closed):
    ref: str
    lifecycle: Register[TodoLifecycle] | None
    due_date: Register[LocalDate | None] | None


class HabitRow(Closed):
    ref: str


class HabitCheck(HabitRow):
    local_date: LocalDate
    checked: Register[Annotated[bool, Field(strict=True)]]


class CardRow(Closed):
    ref: str
    answer: Register[str]


class CardReview(Closed):
    ref: str
    id: UUID
    local_date: LocalDate
    at_ms: PageWorkTime
    grade: Register[Annotated[int, Field(strict=True, ge=1, le=4)] | None]


class CardView(Closed):
    answer: str
    due_on: LocalDate | None
    first_on: LocalDate | None
    last_on: LocalDate | None
    last_at_ms: PageWorkTime | None


class WorkRows(Closed):
    work_selections: list[WorkSelection]
    todos: list[TodoRow]
    habits: list[HabitRow]
    habit_checks: list[HabitCheck]
    cards: list[CardRow]
    card_reviews: list[CardReview]


class WorkView(Closed):
    captured: Stamp
    designation: WorkDesignation
    lifecycle: TodoLifecycle | None
    due_date: LocalDate | None
    habit_dates: list[LocalDate]
    card: CardView | None


class ReaderPublication(Closed):
    kind: Literal["reader"]
    generation: int = Field(gt=0)


class NotePublication(Closed):
    kind: Literal["note_text"]
    sha256: str = Field(pattern="^[0-9a-f]{64}$")


class XCapturePublication(Closed):
    kind: Literal["x_capture"]
    capture_id: UUID


Publication = Annotated[
    ReaderPublication | NotePublication | XCapturePublication, Field(discriminator="kind")
]


class SelectionLocation(Closed):
    publication: Publication | None
    locator: RetrievalLocator
    quote_exact: str
    prefix: str | None
    suffix: str | None
    passage_ref: str | None


class SelectionCapture(SelectionLocation):
    excerpt: FrozenExcerpt


class Causality(Closed):
    ref: str
    touch_vv: Vector
    delete_vv: Vector


class NotePatch(Causality):
    kind: Literal["note"]
    body_update: str | None
    wake_invalidation_vv: Vector


class PageCausality(Causality):
    kind: Literal["page"]
    local_date: str | None
    last_work_at_ms: PageWorkTime | None

    @model_validator(mode="after")
    def work_time_is_undated(self) -> Self:
        if self.local_date is not None and self.last_work_at_ms is not None:
            raise ValueError("Only an undated page can carry a work time")
        return self


class PagePatch(PageCausality):
    title_update: str | None

    def is_work_marker(self) -> bool:
        return (
            self.last_work_at_ms is not None
            and self.local_date is None
            and self.title_update is None
            and not self.touch_vv
            and not self.delete_vv
        )


class HighlightPatch(Causality):
    kind: Literal["highlight"]
    source_ref: str
    selection: Register[SelectionCapture]
    color: Register[HighlightColor]
    body_update: str | None


ResourcePatch = Annotated[NotePatch | PagePatch | HighlightPatch, Field(discriminator="kind")]


class NoteState(Causality):
    kind: Literal["note"]
    body_state: str
    wake_invalidation_vv: Vector


class PageState(PageCausality):
    title_state: str


class HighlightState(Causality):
    kind: Literal["highlight"]
    source_ref: str
    selection: Register[SelectionCapture]
    color: Register[HighlightColor]
    body_state: str


ResourceState = Annotated[NoteState | PageState | HighlightState, Field(discriminator="kind")]


class LinkState(Closed):
    link_id: UUID
    endpoint_a: str
    endpoint_b: str
    add_vv: Vector
    remove_vv: Vector
    position_a: Register[str] | None
    position_b: Register[str] | None


class PassageCapture(Closed):
    excerpt: FrozenExcerpt
    quote_exact: str
    publication: Publication | None
    locator: RetrievalLocator | None


class PassageState(Closed):
    anchor_id: UUID
    source_ref: str
    normalized_exact: str
    prefix: str
    suffix: str
    capture: Register[PassageCapture]


class SourceCapture(Closed):
    kind: str
    label: str
    publication: Publication | None


class SourceStub(Closed):
    source_ref: str
    capture: Register[SourceCapture]


class Change(WorkRows):
    command_seq: Counter
    lamport: Counter
    resources: list[ResourcePatch]
    links: list[LinkState]
    passages: list[PassageState]
    source_stubs: list[SourceStub]


class Corpus(WorkRows):
    resources: list[ResourceState]
    links: list[LinkState]
    passages: list[PassageState]
    source_stubs: list[SourceStub]


class ResourceProjection(Closed):
    authored_by_viewer: bool
    ref: str
    kind: Literal["note", "page", "highlight", "source"]
    visible: bool
    body_pm_json: dict[str, object] | None
    body_text: str | None
    title: str | None
    local_date: str | None
    last_work_at_ms: PageWorkTime | None
    source_ref: str | None
    source_publication: Publication | None
    selection: SelectionLocation | None
    color: HighlightColor | None
    embedded_refs: list[str]
    excerpt: ExcerptView | None
    capture_revision: str | None
    work: WorkView | None


class MergeResult(Corpus):
    projections: list[ResourceProjection]


class ProvisionReplica(Closed):
    replica_id: UUID
    format_revision: int = Field(strict=True)


class UploadChanges(Closed):
    format_revision: Literal[10]
    replica_id: UUID
    changes: list[Change] = Field(min_length=1, max_length=64)


class AcceptedChanges(Closed):
    accepted_command_seq: Counter
    head_cursor: Counter


class FeedChange(Closed):
    server_seq: Counter
    replica_id: UUID
    change: Change


class DownloadChanges(Closed):
    evidence_revision: str
    changes: list[FeedChange]
    next_cursor: Counter
    head_cursor: Counter


class SnapshotHeader(Closed):
    type: Literal["header"]
    format_revision: Literal[10]
    head_cursor: Counter
    lamport: Counter


class SnapshotResource(WorkRows):
    type: Literal["resource"]
    state: ResourceState


class SnapshotLink(Closed):
    type: Literal["link"]
    state: LinkState


class SnapshotPassage(Closed):
    type: Literal["passage"]
    state: PassageState


class SnapshotSourceStub(Closed):
    type: Literal["source_stub"]
    state: SourceStub


class SnapshotCounts(Closed):
    resources: int
    links: int
    passages: int
    source_stubs: int
    work_selections: int
    todos: int
    habits: int
    habit_checks: int
    cards: int
    card_reviews: int


class SnapshotFooter(Closed):
    type: Literal["footer"]
    format_revision: Literal[10]
    head_cursor: Counter
    lamport: Counter
    counts: SnapshotCounts


class ScopeStatus(Closed):
    kind: Literal["status"]
    revision: str | None
    active_refs: list[str] = Field(max_length=100)


class ScopeMetadata(Closed):
    kind: Literal["metadata"]
    revision: str | None
    cursor: str | None


class ScopeFinish(Closed):
    kind: Literal["finish"]
    revision: str


ScopeInputsRequest = Annotated[
    ScopeStatus | ScopeMetadata | ScopeFinish, Field(discriminator="kind")
]


class ScopeIdentity(Closed):
    kind: Literal["scope"]
    scope_ref: str


class ScopeWorkspaceMember(Closed):
    kind: Literal["workspace_member"]
    reading_ref: str


class ScopeMediaMember(Closed):
    kind: Literal["media_member"]
    root_ref: str
    reading_ref: str


class ScopeLibraryMember(Closed):
    kind: Literal["library_member"]
    library_ref: str
    reading_ref: str


class ScopeSourceAlias(Closed):
    kind: Literal["source_alias"]
    reading_ref: str
    source_ref: str


class ScopeHighlightMember(Closed):
    kind: Literal["highlight_member"]
    highlight_ref: str
    reading_ref: str


class ScopeReading(Closed):
    kind: Literal["reading"]
    reading_ref: str
    source_ref: str
    source_kind: str
    body_generation: int | None
    source_generation: int | None


class ScopeInterval(Closed):
    kind: Literal["interval"]
    interval_key: str
    reading_ref: str
    fragment_id: UUID
    fragment_idx: int
    start_offset: int
    end_offset: int
    purpose: Literal["body", "required_note"]
    start_cut: bool
    end_cut: bool


class ScopeIncompleteTable(Closed):
    kind: Literal["incomplete_table"]
    reading_ref: str
    fragment_id: UUID
    start_offset: int
    end_offset: int


ScopeInput = Annotated[
    ScopeIdentity
    | ScopeWorkspaceMember
    | ScopeMediaMember
    | ScopeLibraryMember
    | ScopeSourceAlias
    | ScopeHighlightMember
    | ScopeReading
    | ScopeInterval
    | ScopeIncompleteTable,
    Field(discriminator="kind"),
]


class ScopeInputsPage(Closed):
    revision: str
    restart: bool
    revoked_refs: list[str]
    records: list[ScopeInput]
    next_cursor: str | None


class ScopeTextRequest(Closed):
    revision: str
    reading_ref: str
    cursor: str | None


class ScopeTextChunk(Closed):
    interval_key: str
    fragment_id: UUID
    fragment_idx: int
    start_offset: int
    text: str


class ScopeTextPage(Closed):
    revision: str
    restart: bool
    revoked_refs: list[str]
    reading_ref: str
    chunks: list[ScopeTextChunk]
    next_cursor: str | None
