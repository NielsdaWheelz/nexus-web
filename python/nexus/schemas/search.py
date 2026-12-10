"""Browser discovery: resources with evidence, or individual passage occurrences."""

from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from nexus.schemas.closed import Closed
from nexus.schemas.library import LibraryOut
from nexus.schemas.media_summary import MediaSummaryOut
from nexus.schemas.resource_items import ExcerptOut, ResourceItemOut
from nexus.schemas.search_types import SearchPageInfo

SemanticStatus = Literal["not_requested", "used"]
MatchMethod = Literal["lexical", "semantic"]
NameMatch = Literal["exact", "prefix", "substring"]
SearchView = Literal["resources", "passages"]
SearchPhase = Literal["lexical", "hybrid"]
PreviewPhase = Literal["direct", "lexical", "hybrid"]


class SearchMatchRangeOut(Closed):
    start: int
    end: int


class SearchMatchOut(Closed):
    excerpt: ExcerptOut
    ranges: list[SearchMatchRangeOut]


class SearchMediaActionOwnerOut(Closed):
    kind: Literal["Media"]
    summary: MediaSummaryOut


class SearchLibraryActionOwnerOut(Closed):
    kind: Literal["Library"]
    library: LibraryOut


class SearchMessageActionOwnerOut(Closed):
    kind: Literal["Message"]
    run_id: UUID
    user_message_id: UUID
    can_retry: bool
    can_delete: bool


SearchActionOwnerOut = Annotated[
    SearchMediaActionOwnerOut | SearchLibraryActionOwnerOut | SearchMessageActionOwnerOut,
    Field(discriminator="kind"),
]


class SearchOccurrenceOut(Closed):
    item: ResourceItemOut
    action_owner: SearchActionOwnerOut | None
    match: SearchMatchOut | None
    match_method: MatchMethod
    matched_field: Literal["quote", "annotation"] | None


class SearchResourceOut(Closed):
    section: Literal["primary", "saved", "inside"]
    item: ResourceItemOut
    action_owner: SearchActionOwnerOut | None
    name_match: NameMatch | None
    match: SearchMatchOut | None
    match_method: MatchMethod | None
    matched_field: Literal["quote", "annotation"] | None
    matching_passage: SearchOccurrenceOut | None


class SearchPreviewResponse(Closed):
    phase: PreviewPhase
    resources: list[SearchResourceOut] = Field(max_length=8)
    saved: list[SearchResourceOut] = Field(max_length=8)
    passages: list[SearchOccurrenceOut] = Field(max_length=8)
    semantic_status: SemanticStatus


class SearchResourcesResponse(Closed):
    phase: SearchPhase
    view: Literal["resources"] = "resources"
    results: list[SearchResourceOut]
    page: SearchPageInfo
    semantic_status: SemanticStatus


class SearchPassagesResponse(Closed):
    phase: SearchPhase
    view: Literal["passages"] = "passages"
    results: list[SearchOccurrenceOut]
    page: SearchPageInfo
    semantic_status: SemanticStatus


SearchResponse = Annotated[
    SearchResourcesResponse | SearchPassagesResponse, Field(discriminator="view")
]
