"""Device-local pin negotiation. Scope identifiers are claims to verify, never grants."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

Digest = Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]
PinRef = Annotated[
    str, Field(pattern=r"^(media|x_capture):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
]
Selection = Literal["publication", "episode", "transcript"]
Role = Literal[
    "reader",
    "document_map",
    "apparatus",
    "detail",
    "pdf",
    "asset",
    "image",
    "episode",
    "audio",
    "artwork",
    "video",
    "cursor",
]


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PinEntry(Closed):
    repair: bool = False
    ref: PinRef
    selection: Selection
    known_edition: Digest | None
    known_overlay: Digest | None
    installed_scope: Digest | None


class CheckPins(Closed):
    entries: list[PinEntry] = Field(min_length=1, max_length=64)


class PinHead(Closed):
    manifest_id: Digest
    edition: Digest
    overlay: Digest
    scope: Digest


class PinAnswer(Closed):
    ref: PinRef
    selection: Selection
    status: Literal["pending", "withdrawn", "changed", "unchanged"]
    installed_scope_allowed: bool | None
    head: PinHead | None


class PinAnswers(Closed):
    entries: list[PinAnswer]


class PinComponent(Closed):
    key: Digest
    role: Role
    source: str
    coverage: Literal["present", "unavailable", "external", "absent"]
    mime: str | None
    byte_count: int | None
    digest: Digest | None


class PinManifest(PinHead):
    format: Literal[1]
    account_id: UUID
    ref: PinRef
    selection: Selection
    publication_identity: str | None
    title: str
    components: list[PinComponent]


class RetainedMember(Closed):
    key: Digest
    digest: Digest
    byte_count: int = Field(ge=0)


class MigrationRequest(Closed):
    ref: PinRef
    selection: Selection
    manifest_id: Digest
    members: list[RetainedMember] = Field(min_length=1, max_length=256)


class MigrationReceipt(Closed):
    manifest_id: Digest
    scope: Digest
    verified: list[Digest]
    unverified: list[Digest]
