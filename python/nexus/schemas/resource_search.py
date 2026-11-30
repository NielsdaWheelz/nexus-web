"""Wire for link target search. Passage captures bind quote and location to the selected reading."""

from __future__ import annotations

from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from nexus.errors import ApiErrorCode
from nexus.schemas.authored import PassageCapture
from nexus.schemas.closed import Closed
from nexus.schemas.resource_evidence import CapturedPassageTarget
from nexus.schemas.resource_items import ResourceItemOut


class ResourceTargetSearchRequest(Closed):
    q: str
    reading_media_id: UUID | None = None
    source_ref: str | None = None
    exclude_refs: list[str] = Field(default_factory=list, max_length=200)
    cursor: str | None = None


class ResourceTargetResourceOut(BaseModel):
    kind: Literal["resource"] = "resource"
    item: ResourceItemOut
    existing_link_id: UUID | None


class ResourceTargetPassageOut(BaseModel):
    kind: Literal["passage"] = "passage"
    candidate_ref: str
    target: CapturedPassageTarget
    capture: PassageCapture
    item: ResourceItemOut
    existing_link_id: UUID | None


ResourceTargetOut = Annotated[
    ResourceTargetResourceOut | ResourceTargetPassageOut, Field(discriminator="kind")
]


class ResourceTargetSearchResponse(BaseModel):
    targets: list[ResourceTargetOut]
    next_cursor: str | None


class TargetPageComplete(Closed):
    kind: Literal["complete"] = "complete"
    next_cursor: str | None


class TargetPageFailure(Closed):
    kind: Literal["failure"] = "failure"
    status: int
    code: ApiErrorCode
    message: str
    item_local: bool
