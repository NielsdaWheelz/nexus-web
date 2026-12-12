"""Wire schemas for resource identity, presentation and source targets.

Every key is snake_case on the wire.
"""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from nexus.db.models import MediaKind
from nexus.schemas.closed import Closed
from nexus.schemas.contributor_credit import ContributorCreditOut
from nexus.schemas.highlight_color import HighlightColor
from nexus.schemas.live_reference import LiveLocator, SavedReference
from nexus.schemas.media_summary import MediaSummaryOut
from nexus.schemas.reader_excerpts import ExcerptView
from nexus.schemas.reader_point import ReaderPointOut
from nexus.schemas.resource_evidence import ResourceField, validate_resource_field
from nexus.schemas.retrieval import LocationPrecision, RetrievalLocator
from nexus.schemas.x_source import RevisionId


class _Out(BaseModel):
    model_config = ConfigDict(extra="forbid", json_schema_serialization_defaults_required=True)


class ResourceSourceTargetKey(_Out):
    kind: Literal["resource"] = "resource"
    resource_ref: str
    field: ResourceField

    @model_validator(mode="after")
    def validate_field(self):
        validate_resource_field(self.resource_ref, self.field)
        return self


class CitationSourceTargetKey(_Out):
    kind: Literal["citation"] = "citation"
    edge_id: UUID
    side: Literal["source", "target"]


class LiveReferenceSourceTargetKey(_Out):
    """A source and place, with saved words when this reference quotes a passage."""

    kind: Literal["live_reference"] = "live_reference"
    reference: SavedReference


class XPostSourceTargetKey(_Out):
    kind: Literal["x_post"] = "x_post"
    revision_id: RevisionId


SourceTargetKey = Annotated[
    ResourceSourceTargetKey
    | CitationSourceTargetKey
    | LiveReferenceSourceTargetKey
    | XPostSourceTargetKey,
    Field(discriminator="kind"),
]
LocationUnavailableReason = Literal["source_unavailable", "location_unavailable"]


class ResourceActivationOut(_Out):
    """Where opening a ref goes; ``href`` is null exactly when ``kind`` is none."""

    resource_ref: str
    field: ResourceField

    @model_validator(mode="after")
    def validate_field(self):
        validate_resource_field(self.resource_ref, self.field)
        return self

    kind: Literal["route", "external", "none"]
    href: str | None
    unavailable_reason: LocationUnavailableReason | None = None


class ExcerptOut(_Out):
    text: str
    truncated_before: bool
    truncated_after: bool


class NamedResourceBodyOut(_Out):
    kind: Literal["named"] = "named"
    title: str
    image_url: str | None
    media_kind: MediaKind | None
    contributors: list[ContributorCreditOut] | None


class MediaResourceBodyOut(_Out):
    """A live stored identity; captured evidence retains its frozen named/passage body."""

    kind: Literal["media"] = "media"
    media_summary: MediaSummaryOut


class PassageResourceBodyOut(_Out):
    kind: Literal["passage"] = "passage"
    excerpt: ExcerptView
    capture_revision: str | None
    link_revision: str | None
    reading_ref: str | None
    color: HighlightColor | None


class MessageMetadataOut(_Out):
    role: Literal["user", "assistant"]
    created_at: datetime
    status: Literal["complete", "error", "cancelled"]


class ProseResourceBodyOut(_Out):
    kind: Literal["prose"] = "prose"
    excerpt: ExcerptOut
    message: MessageMetadataOut | None
    format: Literal["plain", "code"]
    image_count: int


class ImagesResourceBodyOut(_Out):
    kind: Literal["images"] = "images"
    count: int
    alts: list[ExcerptOut | None]


class ReferenceResourceBodyOut(_Out):
    kind: Literal["reference"] = "reference"
    target_ref: str
    field: ResourceField
    label: ExcerptOut | None

    @model_validator(mode="after")
    def validate_field(self):
        validate_resource_field(self.target_ref, self.field)
        return self


ResourceBodyOut = Annotated[
    NamedResourceBodyOut
    | MediaResourceBodyOut
    | PassageResourceBodyOut
    | ProseResourceBodyOut
    | ImagesResourceBodyOut
    | ReferenceResourceBodyOut,
    Field(discriminator="kind"),
]


class SourceAttributionOut(_Out):
    ref: str | None
    title: str | None
    media_kind: MediaKind | None
    contributors: list[ContributorCreditOut] | None
    attribution_text: str | None
    location_label: str | None
    activation: ResourceActivationOut | None


class ResourcePreviewOut(_Out):
    body: ResourceBodyOut
    source: SourceAttributionOut | None


class ResourceItemOut(_Out):
    authored_by_viewer: bool
    ref: str
    action_ref: str
    label: str
    preview: ResourcePreviewOut
    activation: ResourceActivationOut
    missing: bool


class WholeSourceLocationOut(_Out):
    kind: Literal["resource"] = "resource"


class LocatedSourceLocationOut(_Out):
    kind: Literal["located"] = "located"
    locator: RetrievalLocator
    precision: LocationPrecision
    source_identity: str | None
    apparatus_reference_id: UUID | None


class LiveSourceLocationOut(_Out):
    """A live reference's own coordinates, proven to lie inside the source as it is now.
    No words travel with them; ``source_identity`` names a media's current publication."""

    kind: Literal["live"] = "live"
    locator: LiveLocator
    source_identity: str | None


class PointSourceLocationOut(_Out):
    kind: Literal["point"] = "point"
    point: ReaderPointOut
    source_identity: str


class UnavailableSourceLocationOut(_Out):
    kind: Literal["unavailable"] = "unavailable"
    reason: LocationUnavailableReason


class XPostSourceLocationOut(_Out):
    kind: Literal["x_post"] = "x_post"
    capture_id: UUID


class SourceTargetOut(_Out):
    source_activation: ResourceActivationOut | None
    location: Annotated[
        WholeSourceLocationOut
        | LocatedSourceLocationOut
        | LiveSourceLocationOut
        | PointSourceLocationOut
        | UnavailableSourceLocationOut
        | XPostSourceLocationOut,
        Field(discriminator="kind"),
    ]


class ResolveSourceTargetRequest(Closed):
    target: SourceTargetKey
    reading_media_id: UUID | None

    @model_validator(mode="after")
    def require_post_reading_media(self):
        if isinstance(self.target, XPostSourceTargetKey) and self.reading_media_id is None:
            raise ValueError("x_post targets require reading_media_id")
        return self
