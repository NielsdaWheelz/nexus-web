"""memory v2 json. keep timestamps as strings to preserve go's nanoseconds."""

from pathlib import Path
from typing import Annotated, Literal, cast
from uuid import UUID

from llm_tools import canonical_json_bytes
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, JsonValue, WithJsonSchema


def canonical_json(value: object) -> str:
    return canonical_json_bytes(cast(JsonValue, value)).decode()


def _absolute(path: Path) -> Path:
    if not path.is_absolute():
        raise ValueError("memory requires an absolute socket path")
    return path


SocketPath = Annotated[Path, AfterValidator(_absolute)]


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True, hide_input_in_errors=True)


class ViewInput(Closed): ...


class ZoomInput(Closed):
    topic_id: str | None = None
    episode_id: int | None = None
    offset: int = Field(default=0, ge=0)


class OpenInput(Closed):
    ids: tuple[UUID, ...] | None = Field(default=None, min_length=1, max_length=20)
    event: UUID | None = None
    episode_id: int | None = None
    around: UUID | None = None
    offset: int = Field(default=0, ge=0)


class SearchInput(Closed):
    sql: str


class NoteInput(Closed):
    text: str = Field(min_length=1, max_length=8000)


class NoteReceipt(Closed):
    id: UUID
    created_at: str
    native_conversation_id: str | None


class Origin(Closed):
    provider: str
    host: str | None
    profile: str | None
    native_id: str | None


class Event(Closed):
    role: str
    kind: str
    text: str
    native_parent_id: str | None
    occurred_at: str | None
    received_at: str


class Record(Event, Origin):
    id: UUID
    conversation_id: UUID
    sequence: int
    native_event_id: str
    part: int
    part_count: int
    native_digest: str
    turn_id: str | None
    # llm-tools only compiles closed objects. producer attributes are arbitrary json.
    attributes: Annotated[dict[str, JsonValue], WithJsonSchema({})]


class Preview(Event):
    event_ref: UUID
    secret_omissions: int
    omitted_characters: int
    omitted_bytes: int


class Side(Closed):
    stop: str
    skipped: int
    unsupported_gaps: int


class Window(Origin):
    conversation_id: UUID
    anchor: Preview
    before: Side
    after: Side
    preceding: tuple[Preview, ...] = ()
    following: tuple[Preview, ...] = ()


class Exchange(Window):
    uncertain_clock: bool


class Topic(Closed):
    topic_id: str
    is_leaf: bool
    title: str
    summary: str
    received_to: str | None
    omitted_bytes: int = 0


class Episode(Closed):
    episode_id: int
    conversation_id: UUID
    summary: str
    received_to: str
    omitted_bytes: int = 0


class Coverage(Closed):
    compacted_episodes: int
    unepisoded_records: int
    oldest_unepisoded_at: str | None
    unrouted_episodes: int
    oldest_unrouted_at: str | None


class ViewResult(Closed):
    notice: str
    coverage: Coverage
    topics: tuple[Topic, ...]
    omitted_topics: int
    recent_exchanges: tuple[Exchange, ...]


class Page(Closed):
    notice: str
    offset: int
    next_offset: int | None
    remaining: int


class ZoomResult(Page):
    children: tuple[Topic, ...] = ()
    episodes: tuple[Episode, ...] = ()
    events: tuple[Preview, ...] = ()
    conversation_id: UUID | None = None
    origin: Origin | None = None


class OpenResult(Page):
    records: tuple[Record, ...] = ()
    window: Window | None = None


class SearchResult(Closed):
    notice: str
    columns: tuple[str, ...]
    rows: tuple[tuple[Annotated[str | int | float | None, WithJsonSchema({})], ...], ...]
    truncated: bool


class MemoryToolFailure(Closed):
    type: Literal["MemoryFailure"] = "MemoryFailure"
    code: Literal[
        "invalid_input",
        "forbidden",
        "event_too_large",
        "source_conflict",
        "not_found",
        "timeout",
        "unavailable",
        "unsupported",
    ]
    notice: str = ""
