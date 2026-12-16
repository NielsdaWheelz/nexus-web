"""Closed memory client values. The service owns archive policy and normalization."""

from pathlib import Path
from typing import Annotated, Literal, cast
from uuid import UUID

from llm_tools import canonical_json_bytes
from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    JsonValue,
    WithJsonSchema,
)


def canonical_json(value: object) -> str:
    return canonical_json_bytes(cast(JsonValue, value)).decode()


def _absolute(path: Path) -> Path:
    if not path.is_absolute():
        raise ValueError("memory requires an absolute socket path")
    return path


SocketPath = Annotated[Path, AfterValidator(_absolute)]
Generation = Literal[1, 2]
type Store = Literal["source_record", "memory_log", "memory_summary"]


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True, hide_input_in_errors=True)


class RecordReference(Closed):
    kind: Literal["record"] = "record"
    store: Store
    id: UUID


class EventIdentity(Closed):
    conversation_id: UUID
    native_event_id: str = Field(min_length=1, max_length=256)


class RangeReference(Closed):
    kind: Literal["range"] = "range"
    generation: Generation = 1
    start: int = Field(ge=0)
    count: int = Field(gt=0)


type Reference = Annotated[RecordReference | RangeReference, Field(discriminator="kind")]


type SearchKind = Literal[
    "text",
    "tool_call",
    "tool_result",
    "attachment",
    "context",
    "memory_reference",
    "gap",
    "revision",
    "note",
    "summary",
]


class SearchInput(Closed):
    query: str = Field(min_length=1, max_length=2048)
    stores: tuple[Store, ...] = Field(
        default=("source_record", "memory_log", "memory_summary"),
        min_length=1,
        max_length=3,
    )
    kinds: tuple[SearchKind, ...] | None = Field(default=None, max_length=10)
    limit: int = Field(default=10, ge=1, le=20)


class ViewInput(Closed):
    cursor: str | None = Field(default=None, max_length=128)


class ZoomInput(Closed):
    generation: Generation = 1
    start: int = Field(ge=0)
    count: int = Field(gt=0)


class DateInput(Closed):
    generation: Generation = 1
    position: int = Field(ge=0)


class OpenInput(Closed):
    identities: tuple[RecordReference, ...] = Field(default=(), max_length=20)
    event: EventIdentity | None = None
    around: RecordReference | None = None
    cursor: str | None = Field(default=None, max_length=128)


class Submission(Closed):
    kind: Literal["native"]
    provider: str | None
    machine: str | None
    account: str | None
    submission_id: UUID
    native_conversation_id: str | None = None


class NexusSubmission(Closed):
    kind: Literal["nexus"]
    client: Literal["nexus-owner"]
    owner_user_id: UUID
    submission_id: UUID
    native_conversation_id: str | None = Field(default=None, max_length=256)


class TailscaleSubmission(Closed):
    kind: Literal["tailscale"] = "tailscale"
    principal: str
    label: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]{0,63}$")
    submission_id: UUID
    native_conversation_id: str | None = None


type NoteProducer = Annotated[
    Submission | NexusSubmission | TailscaleSubmission, Field(discriminator="kind")
]


class NoteReceipt(Closed):
    store: Literal["memory_log"] = "memory_log"
    id: UUID
    created_at: AwareDatetime
    native_conversation_id: str | None


class Synthesis(Closed):
    generation: Generation = 1
    seed_start: int = Field(ge=0)
    seed_end: int = Field(ge=0)
    references: tuple[Reference, ...] = Field(min_length=1, max_length=16)


class Provenance(Closed):
    provider: str | None = None
    machine: str | None = None
    account: str | None = None
    conversation_id: UUID | None = None
    native_conversation_id: str | None = None
    occurred_at: AwareDatetime | None = None
    received_at: AwareDatetime | None = None
    created_at: AwareDatetime | None = None
    agent_submission: NoteProducer | None = None
    synthesis: Synthesis | None = None


class NavigationNode(Closed):
    start: int = Field(ge=0)
    count: int = Field(gt=0)
    text: str
    generation: Generation


class Fragment(Closed):
    ref: RecordReference
    part: int = Field(ge=0)
    byte_offset: int = Field(ge=0)
    text: str = Field(min_length=1)


class Excerpt(Closed):
    event: EventIdentity
    first_position: int = Field(ge=0)
    part_count: int = Field(gt=0)
    role: Literal["owner", "user", "assistant", "peer"]
    provider: str | None
    machine: str | None
    account: str | None
    occurred_at: AwareDatetime | None
    received_at: AwareDatetime
    fragments: tuple[Fragment, ...] = Field(min_length=1)
    omitted_bytes: int = Field(ge=0)


class Exchange(Closed):
    owner: tuple[Excerpt, ...] = Field(min_length=1)
    omitted_owner_events: int = Field(ge=0)
    preceding: Excerpt | None
    following: Excerpt | None


class ViewPage(Closed):
    notice: str
    nodes: tuple[NavigationNode, ...]
    through: int
    admitted_through: int
    recent: tuple[Exchange, ...] = Field(max_length=4)
    cursor: str | None = Field(max_length=128)


class Origin(Closed):
    native_conversation_id: str
    native_event_id: str
    native_digest: str


class NexusToolAttributes(Closed):
    generation_seq: str
    position: int = Field(gt=0)
    status: Literal["complete", "error", "cancelled"]
    created_at: str
    reverted_at: str | None


class NexusAttributes(Closed):
    capture_id: UUID
    export_seq: str
    run_id: UUID
    retry_of_run_id: UUID | None
    message_id: UUID | None
    message_seq: str | None
    message_created_at: str | None
    turn_status: Literal["complete", "error", "cancelled"]
    completed_at: str
    error_code: str | None
    publication_warning_code: str | None
    envelope_sha256: str
    event_count: int = Field(ge=2)
    tool: NexusToolAttributes | None


class TextAttributes(Closed):
    secret_omissions: int = Field(ge=0)
    inherited_origin: Origin | None = None
    nexus: NexusAttributes | None = None


class Delivery(Closed):
    kind: Literal["question", "answer", "answer_note", "report"]
    carrier_event_id: str
    call_id: str | None = None
    delivery_id: str | None = None
    question_id: str | None = None
    sender_id: str | None = None
    ordinal: int = Field(ge=0)


class SpeechAttributes(TextAttributes):
    delivery: Delivery | None = None


class CallAttributes(TextAttributes):
    native_call_id: str
    tool_name: str
    omitted_characters: int | None = None


class SourceOutput(Closed):
    state: Literal["reported", "absent", "truncated"]
    omitted_characters: int | None = Field(ge=0)


class ResultAttributes(TextAttributes):
    native_call_id: str
    outcome: Literal["ok", "error", "unknown"]
    child_native_id: str | None = None
    omitted_characters: int = Field(ge=0)
    source_output: SourceOutput | None = None
    exit_code: int | None = None


class AttachmentAttributes(TextAttributes):
    reference: str
    media_type: str
    text_availability: Literal["full", "partial", "none"]
    byte_size: int | None = Field(default=None, ge=0, exclude_if=lambda value: value is None)
    sha256: str | None = Field(default=None, exclude_if=lambda value: value is None)


class ContextAttributes(TextAttributes):
    context_kind: Literal["instructions", "environment", "compaction", "other"]
    native_name: str | None = None
    native_source_reference: str | None = None
    body_retention: Literal["reference_only"]


class MemoryAttributes(Closed):
    tool_name: str
    references: tuple[Reference, ...] = Field(max_length=100)
    omitted_reference_count: int = Field(ge=0)
    submission_id: UUID | None = None
    inherited_origin: Origin | None = None
    nexus: NexusAttributes | None = None


class GapAttributes(Closed):
    reason: Literal["unreadable", "unsupported"]
    inherited_origin: Origin | None = None


class RevisionAttributes(Closed):
    reason: Literal["branch"]
    inherited_origin: Origin | None = None


class RecordBase(Closed):
    store: Literal["source_record", "memory_log"]
    id: UUID
    role: Literal["owner", "user", "assistant", "peer", "tool", "host", "unknown", "agent"]
    text: str
    provenance: Provenance
    native_event_id: str | None = None
    native_digest: str | None = None
    turn_id: str | None = None
    native_parent_id: str | None = None
    part: int | None = None
    part_count: int | None = None
    clipped: bool = False


class TextRecord(RecordBase):
    kind: Literal["text"]
    attributes: SpeechAttributes


class CallRecord(RecordBase):
    kind: Literal["tool_call"]
    attributes: CallAttributes


class ResultRecord(RecordBase):
    kind: Literal["tool_result"]
    attributes: ResultAttributes


class AttachmentRecord(RecordBase):
    kind: Literal["attachment"]
    # llm-tools makes every declared key mandatory, even keys absent in historical
    # attachments. Pydantic alone validates this sparse object.
    attributes: Annotated[AttachmentAttributes, WithJsonSchema({})]


class ContextRecord(RecordBase):
    kind: Literal["context"]
    attributes: ContextAttributes


class MemoryRecord(RecordBase):
    kind: Literal["memory_reference"]
    attributes: MemoryAttributes


class GapRecord(RecordBase):
    kind: Literal["gap"]
    attributes: GapAttributes


class RevisionRecord(RecordBase):
    kind: Literal["revision"]
    attributes: RevisionAttributes


class NoteRecord(RecordBase):
    kind: Literal["note"]
    attributes: None = None


type Record = Annotated[
    TextRecord
    | CallRecord
    | ResultRecord
    | AttachmentRecord
    | ContextRecord
    | MemoryRecord
    | GapRecord
    | RevisionRecord
    | NoteRecord,
    Field(discriminator="kind"),
]


class PreviewFields(RecordBase):
    ref: RecordReference
    full_event: EventIdentity | None


class TextPreview(TextRecord, PreviewFields): ...


class CallPreview(CallRecord, PreviewFields): ...


class ResultPreview(ResultRecord, PreviewFields): ...


class AttachmentPreview(AttachmentRecord, PreviewFields): ...


class ContextPreview(ContextRecord, PreviewFields): ...


class MemoryPreview(MemoryRecord, PreviewFields): ...


class GapPreview(GapRecord, PreviewFields): ...


class RevisionPreview(RevisionRecord, PreviewFields): ...


class NotePreview(NoteRecord, PreviewFields): ...


type Preview = Annotated[
    TextPreview
    | CallPreview
    | ResultPreview
    | AttachmentPreview
    | ContextPreview
    | MemoryPreview
    | GapPreview
    | RevisionPreview
    | NotePreview,
    Field(discriminator="kind"),
]


class Missing(Closed):
    kind: Literal["missing"] = "missing"
    store: Store
    id: UUID
    error: Literal["not_found", "retired"] = "not_found"


type OpenRecord = Annotated[Record | Missing, Field(discriminator="kind")]


type WindowStop = Literal[
    "limit", "archive_edge", "scan_limit", "inherited", "revision", "unreadable"
]


class OpenWindowSide(Closed):
    stop: WindowStop
    skipped: int = Field(ge=0)
    unsupported_gaps: int = Field(ge=0)
    frontier: RecordReference | None


class OpenWindow(Closed):
    anchor: RecordReference
    before: OpenWindowSide
    after: OpenWindowSide
    records: tuple[Preview, ...] = Field(min_length=1, max_length=5)


class OpenPage(Closed):
    notice: str
    records: tuple[OpenRecord, ...]
    cursor: str | None
    remaining: int
    window: OpenWindow | None


class SearchResult(Closed):
    notice: str
    records: tuple[Preview, ...]


class ZoomResult(Closed):
    notice: str
    nodes: tuple[NavigationNode, ...] = ()
    record: Record | None = None
    full_event: EventIdentity | None = None


class DateResult(Closed):
    notice: str
    position: int
    occurred_at: AwareDatetime | None
    received_at: AwareDatetime
    note_created_at: bool
