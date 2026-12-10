"""One stored-media identity, read state, duration, descriptor eligibility and verb facts wire.

``can_play`` names an episode's application source, independent of its transcript and
processing readiness. It promises neither remote delivery nor audible playback.
"""

from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AwareDatetime, BaseModel, Field, model_validator

from nexus.db.models import MediaKind, TranscriptState
from nexus.schemas.closed import Closed
from nexus.schemas.collection_order import OrderRevision
from nexus.schemas.contributor_credit import ContributorCreditOut
from nexus.schemas.publication_dates import PublicationDate
from nexus.schemas.reading_time import ReadingTimeEstimateOut
from nexus.schemas.x_source import XArticleContent

MediaProcessingStatus = Literal["pending", "extracting", "ready_for_reading", "failed", "suspended"]
ConsumptionState = Literal["Unread", "InProgress", "Finished"]
SourceRecoveryInput = Literal["StoredSource", "RefetchSource"]


class ConsumptionOut(Closed):
    """The viewer's read state of the media: the override, else progress, else engagement."""

    state: ConsumptionState
    progress: Annotated[float, Field(ge=0, le=1)] | None


class MediaDurationOut(Closed):
    modality: Literal["Read", "Listen"]
    estimate: ReadingTimeEstimateOut


class MediaPartSourceOut(BaseModel):
    title: str
    href: str | None


class MediaShowOut(Closed):
    """The canonical show of an episode. ``MediaSummaryOut.show`` is non-null exactly
    when ``media_kind`` is ``podcast_episode``; missing episode identity is a defect."""

    podcast_id: UUID
    title: str
    image_url: str | None


class PublisherTimestampOut(Closed):
    kind: Literal["Timestamp"] = "Timestamp"
    at: AwareDatetime


class PublisherDateOut(Closed):
    kind: Literal["Date"] = "Date"
    on: date


PublisherPublicationOut = Annotated[
    PublisherTimestampOut | PublisherDateOut, Field(discriminator="kind")
]


# Recovery offers: the summary's verbs and Imports' obligations carry the same ones.
class RetrySourceOffer(Closed):
    kind: Literal["RetrySource"] = "RetrySource"
    expected_attempt_id: UUID
    input: SourceRecoveryInput


class RepairSourceOffer(Closed):
    kind: Literal["RepairSource"] = "RepairSource"
    expected_attempt_id: UUID
    expected_job_id: UUID
    input: SourceRecoveryInput


class RepairSearchOffer(Closed):
    kind: Literal["RepairSearch"] = "RepairSearch"
    expected_revision: int = Field(ge=0)
    expected_job_id: UUID
    input: Literal["PublishedContent"] = "PublishedContent"


class MediaRefreshAdmittedOut(Closed):
    kind: Literal["Admitted"] = "Admitted"
    expected_attempt_id: UUID


class MediaRefreshBlockedOut(Closed):
    kind: Literal["Blocked"] = "Blocked"
    reason: Literal["PermissionDenied", "TemporarilyUnavailable"]


MediaRefreshOut = Annotated[
    MediaRefreshAdmittedOut | MediaRefreshBlockedOut, Field(discriminator="kind")
]


class MediaRecoveryOut(Closed):
    """One obligation's offer, source then search. A creator's offer the viewer cannot act
    on is blocked."""

    offer: Annotated[
        RetrySourceOffer | RepairSourceOffer | RepairSearchOffer, Field(discriminator="kind")
    ]
    blocked: Literal["PermissionDenied"] | None


class MediaVerbsOut(Closed):
    """The facts the viewer's verbs on the media decide on. ``transcript`` is an episode's or
    a video's. A feed entry is an episode or media a feed carries; ``InAll`` means the
    viewer's All includes it."""

    can_delete: bool
    acquisition_revision: OrderRevision
    progress_resettable: bool
    has_file: bool
    source_url: str | None
    downloadable: bool
    transcript: TranscriptState | None
    feed_entry: Literal["None", "InAll", "NotInAll"]
    refresh: MediaRefreshOut | None
    recovery: list[MediaRecoveryOut]


class MediaSummaryOut(Closed):
    media_id: UUID
    media_kind: MediaKind
    title: str
    part_source: MediaPartSourceOut | None
    show: MediaShowOut | None
    contributors: list[ContributorCreditOut]
    original_published_date: PublicationDate | None
    publisher_publication: PublisherPublicationOut | None
    processing_status: MediaProcessingStatus
    consumption: ConsumptionOut
    duration: MediaDurationOut | None
    x_article_content: XArticleContent | None
    can_play: bool
    verbs: MediaVerbsOut


class ResolveMediaSummariesIn(Closed):
    media_ids: list[UUID] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def validate_unique_ids(self) -> "ResolveMediaSummariesIn":
        if len(set(self.media_ids)) != len(self.media_ids):
            raise ValueError("media_ids must not contain duplicates")
        return self


class MediaSummaryResolutionOut(Closed):
    media_id: UUID
    summary: MediaSummaryOut | None


class ResolvedMediaSummariesOut(Closed):
    items: list[MediaSummaryResolutionOut]
