"""Shared source, subscription, finite-addition and OPML wire contracts."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from nexus.db.models import MediaKind
from nexus.db.models import TranscriptState as MediaTranscriptState
from nexus.schemas.closed import Closed
from nexus.schemas.collection_index import CollectionIndex
from nexus.schemas.collection_order import OrderRevision
from nexus.schemas.contributor_credit import ContributorCreditOut
from nexus.schemas.media_summary import MediaProcessingStatus
from nexus.schemas.podcast import PodcastPlaybackSettingsOut
from nexus.services.sealed_handles import DiscoveryTargetHandle

FeedKind = Literal["podcast", "article"]
EntryState = Literal["all", "unread", "in_progress", "finished"]
EntrySort = Literal["newest", "oldest", "duration_asc", "duration_desc"]


class FeedDiscoveryCommitTarget(Closed):
    kind: Literal["Discovery"]
    target: DiscoveryTargetHandle


class FeedCanonicalCommitTarget(Closed):
    kind: Literal["Canonical"]
    feed_id: UUID


class FeedListItemOut(BaseModel):
    id: UUID
    kind: FeedKind
    provider: str | None
    provider_podcast_id: str | None
    title: str
    contributors: list[ContributorCreditOut] = Field(default_factory=list)
    feed_url: str | None
    website_url: str | None = None
    image_url: str | None = None
    description: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(json_schema_serialization_defaults_required=True)


class FeedVerbsOut(Closed):
    """The facts the viewer's verbs on a feed decide on: an active subscription, entries in
    their All, and its links (the feed's own only where they may export it)."""

    subscribed: bool
    has_entries: bool
    feed_url: str | None
    website_url: str | None


class FeedIndexItemOut(Closed):
    id: UUID
    kind: FeedKind
    title: str
    contributors: list[ContributorCreditOut]
    image_url: str | None
    verbs: FeedVerbsOut


class FeedEntryCountsOut(Closed):
    known_count: int = Field(ge=0)
    unfinished_count: int = Field(ge=0)

    @model_validator(mode="after")
    def require_subset(self) -> "FeedEntryCountsOut":
        if self.unfinished_count > self.known_count:
            raise ValueError("Unfinished entries exceed known entries")
        return self


type FeedImportState = Literal["pending", "running", "complete", "failed", "cancelled"]


type FeedCommitTarget = Annotated[
    FeedDiscoveryCommitTarget | FeedCanonicalCommitTarget, Field(discriminator="kind")
]


class FeedActionFactsResolveRequest(Closed):
    targets: list[FeedCommitTarget] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def require_unique_targets(self) -> "FeedActionFactsResolveRequest":
        keys = [
            (target.kind, target.feed_id)
            if isinstance(target, FeedCanonicalCommitTarget)
            else (target.kind, target.target)
            for target in self.targets
        ]
        if len(set(keys)) != len(keys):
            raise ValueError("Duplicate feed targets")
        return self


class FeedActionCanonicalResolutionOut(Closed):
    kind: Literal["Canonical"] = "Canonical"
    feed_id: UUID
    feed_kind: FeedKind
    title: str
    verbs: FeedVerbsOut


class FeedActionDiscoveryResolutionOut(Closed):
    kind: Literal["Discovery"] = "Discovery"


class FeedActionUnavailableResolutionOut(Closed):
    kind: Literal["Unavailable"] = "Unavailable"
    reason: Literal["NotFound", "InvalidDiscoveryTarget"]


class FeedActionResultOut(Closed):
    target: FeedCommitTarget
    resolution: Annotated[
        FeedActionCanonicalResolutionOut
        | FeedActionDiscoveryResolutionOut
        | FeedActionUnavailableResolutionOut,
        Field(discriminator="kind"),
    ]


class FeedActionFactsOut(Closed):
    items: list[FeedActionResultOut]


class FeedImportOut(Closed):
    library_name: str
    library_is_default: bool
    feed_title: str
    feed_kind: FeedKind
    id: UUID
    library_id: UUID
    feed_id: UUID
    run_id: UUID
    subscription_id: UUID | None
    state: FeedImportState
    work_in_flight: bool
    attempt_version: int
    added_count: int = Field(ge=0)
    already_present_count: int = Field(ge=0)
    error_code: str | None
    error_detail: str | None
    created_at: datetime
    updated_at: datetime
    can_cancel: bool
    can_retry: bool


class FeedSubscriptionOut(Closed):
    id: UUID
    library_id: UUID
    feed_id: UUID
    initial_import_id: UUID
    created_at: datetime


class FeedSubscriptionCreateRequest(Closed):
    id: UUID
    import_id: UUID
    target: FeedCommitTarget
    expected_removal_revision: OrderRevision


class FeedImportCreateRequest(Closed):
    id: UUID
    target: FeedCommitTarget
    expected_removal_revision: OrderRevision


class FeedImportCancelRequest(Closed):
    expected_attempt_version: int = Field(strict=True, ge=1)


class FeedImportRetryRequest(FeedImportCancelRequest):
    """Retry compares only the frozen attempt: an addition depends on no library order."""


class FeedAdmissionOut(Closed):
    feed_id: UUID
    href: str
    subscription: FeedSubscriptionOut | None
    operation: FeedImportOut
    order_revision: OrderRevision
    removal_revision: OrderRevision


class FeedDestinationOut(Closed):
    library_id: UUID
    name: str
    is_default: bool
    subscription_id: UUID
    can_add_content: bool


class FeedHistoryOut(Closed):
    work_in_flight: bool
    last_checked_at: datetime | None
    had_coverage_gaps: bool | None
    error_code: str | None
    error_detail: str | None


class FeedRecurringOut(Closed):
    state: Literal["pending", "running", "idle"]
    work_in_flight: bool
    last_checked_at: datetime | None
    had_coverage_gaps: bool | None
    error_code: str | None
    error_detail: str | None
    next_sync_at: datetime | None
    history: FeedHistoryOut


class FeedLibrarySourceOut(Closed):
    feed: FeedListItemOut
    destinations: list[FeedDestinationOut]
    recurring: FeedRecurringOut
    imports: list[FeedImportOut]


class LibraryFeedsOut(Closed):
    order_revision: OrderRevision
    removal_revision: OrderRevision
    can_add_content: bool
    subscriptions: list[FeedLibrarySourceOut]
    imports: list[FeedImportOut]


class LibraryFeedIndexSourceOut(Closed):
    feed: FeedIndexItemOut
    destinations: list[FeedDestinationOut]
    recurring: FeedRecurringOut
    imports: list[FeedImportOut]


class LibraryFeedIndexOut(Closed):
    order_revision: OrderRevision
    removal_revision: OrderRevision
    can_add_content: bool
    subscriptions: list[LibraryFeedIndexSourceOut]
    imports: list[FeedImportOut]


class FeedDiscoveryReviewOut(Closed):
    kind: Literal["Discovery"] = "Discovery"


class FeedCanonicalReviewOut(Closed):
    kind: Literal["Canonical"] = "Canonical"
    subscribed: bool
    operation: FeedImportOut | None


class FeedAdmissionReviewOut(Closed):
    library_id: UUID
    name: str
    is_default: bool
    removal_revision: OrderRevision
    can_add_content: bool
    admission: Annotated[
        FeedDiscoveryReviewOut | FeedCanonicalReviewOut, Field(discriminator="kind")
    ]


class FeedDetailOut(Closed):
    feed: FeedListItemOut
    verbs: FeedVerbsOut
    destinations: list[FeedDestinationOut]
    recurring: FeedRecurringOut
    imports: list[FeedImportOut]
    playback_settings: PodcastPlaybackSettingsOut | None
    entry_counts: FeedEntryCountsOut


class FeedRemovalDestinationOut(Closed):
    library_id: UUID
    name: str
    is_default: bool
    is_shared: bool
    subscription_id: UUID | None
    import_id: UUID | None
    import_attempt_version: int | None
    order_revision: OrderRevision
    entry_count: int = Field(ge=0)
    can_add_content: bool


class FeedRemovalSourceOut(Closed):
    id: UUID
    title: str


class FeedRemovalBlockedOut(Closed):
    library_id: UUID
    name: str
    reason: Literal["requires_admin", "subscription_active"]
    feeds: list[FeedRemovalSourceOut]


class FeedRemovalPreviewOut(Closed):
    scope: Literal["all", "library"]
    items: Literal["keep", "remove"]
    feed_id: UUID
    removal_revision: OrderRevision
    entry_count: int = Field(ge=0)
    destinations: list[FeedRemovalDestinationOut]
    can_execute: bool
    blocked: list[FeedRemovalBlockedOut]


class FeedStopDestinationRequest(Closed):
    library_id: UUID
    expected_subscription_id: UUID | None
    expected_import_id: UUID | None
    expected_import_attempt_version: int | None = Field(strict=True, ge=1)
    expected_order_revision: OrderRevision | None


class FeedEntryImportGuardIn(Closed):
    import_id: UUID
    expected_attempt_version: int = Field(strict=True, ge=1)


class FeedEntryImportGuardOut(Closed):
    import_id: UUID
    attempt_version: int = Field(ge=1)


class FeedEntryRemovalDestinationRequest(Closed):
    library_id: UUID
    expected_order_revision: OrderRevision
    imports: list[FeedEntryImportGuardIn]

    @model_validator(mode="after")
    def unique_imports(self) -> "FeedEntryRemovalDestinationRequest":
        if len({item.import_id for item in self.imports}) != len(self.imports):
            raise ValueError("Duplicate imports")
        return self


class FeedEntryRemovalDestinationOut(Closed):
    library_id: UUID
    name: str
    is_default: bool
    is_shared: bool
    order_revision: OrderRevision
    item_count: int = Field(ge=0)
    can_add_content: bool
    subscriptions: list[UUID]
    imports: list[FeedEntryImportGuardOut]


class FeedEntryRemovalRequest(Closed):
    expected_removal_revision: OrderRevision
    destinations: list[FeedEntryRemovalDestinationRequest]

    @model_validator(mode="after")
    def unique_destinations(self) -> "FeedEntryRemovalRequest":
        if len({d.library_id for d in self.destinations}) != len(self.destinations):
            raise ValueError("Duplicate destinations")
        return self


class FeedEntryRemovalPreviewOut(Closed):
    media_id: UUID
    removal_revision: OrderRevision
    destinations: list[FeedEntryRemovalDestinationOut]
    can_execute: bool
    blocked: list[FeedRemovalBlockedOut]


class FeedEntryRemovalOut(Closed):
    media_id: UUID
    removal_revision: OrderRevision


class FeedStopRequest(Closed):
    scope: Literal["all", "library"]
    items: Literal["keep", "remove"]
    expected_removal_revision: OrderRevision
    destinations: list[FeedStopDestinationRequest]

    @model_validator(mode="after")
    def require_guards(self) -> "FeedStopRequest":
        if len({d.library_id for d in self.destinations}) != len(self.destinations):
            raise ValueError("Duplicate destinations")
        if self.scope == "library" and len(self.destinations) != 1:
            raise ValueError("Library scope requires exactly one destination")
        for destination in self.destinations:
            if (destination.expected_import_id is None) != (
                destination.expected_import_attempt_version is None
            ):
                raise ValueError("Import identity and attempt must be supplied together")
            if (destination.expected_order_revision is None) != (self.items == "keep"):
                raise ValueError("Keep requires null revisions; remove requires exact revisions")
        return self


class FeedStoppedDestinationOut(Closed):
    library_id: UUID
    order_revision: OrderRevision


class FeedStopOut(Closed):
    feed_id: UUID
    removal_revision: OrderRevision
    destinations: list[FeedStoppedDestinationOut]


class FeedEntryListItemOut(Closed):
    id: UUID
    title: str
    media_kind: MediaKind
    other_filter_fields: list[str]
    processing_status: MediaProcessingStatus
    can_play: bool
    transcript_state: MediaTranscriptState | None


class FeedEntryIndexOut(CollectionIndex[FeedEntryListItemOut]):
    feed: FeedDetailOut


class FeedRefreshFeedScope(Closed):
    kind: Literal["Feed"] = "Feed"
    feed_id: UUID


class FeedRefreshFeedsScope(Closed):
    kind: Literal["Feeds"] = "Feeds"


class FeedRefreshLibraryScope(Closed):
    kind: Literal["Library"] = "Library"
    library_id: UUID


FeedRefreshManualScope = Annotated[
    FeedRefreshFeedScope | FeedRefreshFeedsScope | FeedRefreshLibraryScope,
    Field(discriminator="kind"),
]


class FeedRefreshAcceptedOut(Closed):
    requested_count: int = Field(ge=0)


class FeedUrlResolveRequest(Closed):
    kind: Literal["Url"]
    url: str = Field(min_length=1, max_length=8192)
    selected_kind: FeedKind | None


class FeedDiscoveryResolveRequest(Closed):
    kind: Literal["Discovery"]
    target: DiscoveryTargetHandle


type FeedResolveRequest = Annotated[
    FeedUrlResolveRequest | FeedDiscoveryResolveRequest, Field(discriminator="kind")
]


class FeedResolvedOut(Closed):
    state: Literal["resolved"] = "resolved"
    feed_id: UUID
    kind: FeedKind
    href: str


class FeedUrlChoiceOut(Closed):
    title: str
    url: str


class FeedChooseUrlOut(Closed):
    state: Literal["choose_url"] = "choose_url"
    choices: list[FeedUrlChoiceOut]


class FeedChooseKindOut(Closed):
    state: Literal["choose_kind"] = "choose_kind"
    url: str
    choices: list[FeedKind]


type FeedResolveOut = Annotated[
    FeedResolvedOut | FeedChooseUrlOut | FeedChooseKindOut, Field(discriminator="state")
]


class OpmlPreviewRequest(Closed):
    xml: str = Field(min_length=1, max_length=1024 * 1024)


class OpmlPreviewRow(Closed):
    ordinal: int = Field(ge=0)
    title: str
    url: str | None
    folder_path: list[str]
    duplicate_of: int | None
    error: str | None


class OpmlPreviewOut(Closed):
    rows: list[OpmlPreviewRow]


class OpmlImportItemRequest(Closed):
    id: UUID
    url: str = Field(min_length=1, max_length=8192)
    selected_kind: FeedKind | None
    library_id: UUID
    subscription_id: UUID
    initial_import_id: UUID


class OpmlImportCreateRequest(Closed):
    id: UUID
    expected_removal_revision: OrderRevision
    items: list[OpmlImportItemRequest] = Field(min_length=1, max_length=1000)

    @model_validator(mode="after")
    def require_distinct_ids(self) -> "OpmlImportCreateRequest":
        for name in ("id", "subscription_id", "initial_import_id"):
            ids = [getattr(item, name) for item in self.items]
            if len(ids) != len(set(ids)):
                raise ValueError(f"Duplicate OPML {name}")
        return self


class OpmlImportMutationRequest(Closed):
    expected_attempt_version: int = Field(strict=True, ge=1)


class OpmlImportItemOut(Closed):
    id: UUID
    ordinal: int
    url: str
    selected_kind: FeedKind | None
    library_id: UUID
    feed_id: UUID | None
    subscription_id: UUID | None
    import_id: UUID | None
    state: Literal["pending", "subscribed", "already_subscribed", "failed", "cancelled"]
    error_code: str | None
    error_detail: str | None
    can_retry: bool


class OpmlImportOut(Closed):
    id: UUID
    attempt_version: int
    state: Literal["pending", "running", "complete", "needs_attention", "cancelled"]
    items: list[OpmlImportItemOut]
    created_at: datetime
    updated_at: datetime
    can_cancel: bool
    can_retry: bool


class OpmlImportSummaryOut(Closed):
    id: UUID
    attempt_version: int = Field(ge=1)
    state: Literal["pending", "running", "complete", "needs_attention", "cancelled"]
    created_at: datetime
    updated_at: datetime
    admitted_count: int = Field(ge=0)
    remaining_count: int = Field(ge=0)
    failed_count: int = Field(ge=0)
    can_cancel: bool
    can_retry: bool
