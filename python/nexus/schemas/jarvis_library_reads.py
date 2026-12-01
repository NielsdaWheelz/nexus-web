"""The current-view library grant reads bounded observations and reopens a captured place."""

from typing import Annotated, Literal, Self

from pydantic import Field, model_validator

from nexus.schemas.closed import Closed
from nexus.schemas.resource_evidence import ResourceField, validate_resource_field
from nexus.schemas.resource_graph import ConnectionDirection, EdgeKind
from nexus.schemas.retrieval import LocationPrecision, RetrievalLocator
from nexus.schemas.search import SearchPhase, SearchView, SemanticStatus
from nexus.services.contributor_taxonomy import ContributorRole
from nexus.services.search.query import DiscoveryKind, MediaFormat

Ref = Annotated[str, Field(min_length=1, max_length=240)]
Cursor = Annotated[str, Field(min_length=1, max_length=2048)]
Limit = Annotated[int, Field(ge=1, le=32)]
Query = Annotated[str, Field(min_length=1, max_length=500)]


class LibrarySourceTarget(Closed):
    """Persist identity, extent and proof. A retained locator carries no quotation."""

    ref: Ref
    reading_ref: Ref
    field: ResourceField = None
    occurrence_id: Annotated[str, Field(max_length=400)] | None = None
    source_identity: Annotated[str, Field(max_length=512)] | None = None
    locator: RetrievalLocator | None = None
    precision: LocationPrecision | None = None
    content_digest: Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")] | None = None

    @model_validator(mode="after")
    def portable_extent(self) -> Self:
        validate_resource_field(self.reading_ref, self.field)
        if self.locator is not None:
            location = self.locator.model_dump(exclude_none=True)
            if any(
                k in location for k in ("text_quote_selector", "exact", "prefix", "suffix", "url")
            ):
                raise ValueError("Portable targets hold coordinates and proof only")
        return self


class SearchRequest(Closed):
    query: Query
    scope: Ref | None = None
    kinds: list[DiscoveryKind] | None = Field(default=None, max_length=12)
    formats: list[MediaFormat] | None = Field(default=None, max_length=12)
    authors: list[Annotated[str, Field(max_length=160)]] | None = Field(default=None, max_length=12)
    roles: list[ContributorRole] | None = Field(default=None, max_length=16)
    view: SearchView = "resources"
    phase: SearchPhase = "lexical"
    cursor: Cursor | None = None
    limit: Limit = 8


class InspectRequest(Closed):
    ref: Ref
    cursor: Cursor | None = None
    limit: Limit = 16


class ReadRequest(Closed):
    ref: Ref | None = None
    target: LibrarySourceTarget | None = None
    field: ResourceField = None
    cursor: Cursor | None = None
    limit: Limit = 8

    @model_validator(mode="after")
    def one_address(self) -> Self:
        if (self.ref is None) == (self.target is None):
            raise ValueError("supply a ref or a returned target")
        if self.target and self.field is not None and self.target.field != self.field:
            raise ValueError("the requested field differs from the target")
        return self


class DocumentSearchRequest(Closed):
    ref: Ref
    query: Query
    limit: Limit = 8


class RelationsRequest(Closed):
    ref: Ref
    direction: ConnectionDirection = "both"
    kinds: list[EdgeKind] | None = Field(default=None, max_length=20)
    limit: Limit = 8


class ResolveRequest(Closed):
    target: LibrarySourceTarget


class Observation(Closed):
    ref: str
    kind: Literal["verbatim", "preview", "metadata"]
    title: str
    location_label: str | None = None
    text: str | None = None
    target: LibrarySourceTarget | None = None
    filing_media_ref: str | None = None
    occurrence_id: str | None = None
    child_ref: str | None = None


ObservedState = Literal["ready", "processing", "unavailable", "metadata_only", "partial"]


class ReadResult(Closed):
    observations: list[Observation]
    next_cursor: str | None = None
    coverage: Literal["complete", "more", "limited"] = "complete"
    observed_state: ObservedState = "ready"
    semantic_status: SemanticStatus | None = None
    phase: SearchPhase | None = None


class ResolveResult(Closed):
    state: Literal["exact", "whole_source", "unavailable"]
    href: str | None
