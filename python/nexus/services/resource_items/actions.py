"""The verbs one viewer has on one resource right now.

Facts only: which verbs exist and whether the server blocks them. Inapplicable verbs
are omitted; applicable but forbidden ones are present with ``blocked``. Labels,
order, confirmation and client state belong to the web catalog. Visibility, label and
activation are the item read's, so the two reads agree (I2); each scheme's facts come
from its owner.
"""

from __future__ import annotations

from typing import assert_never, cast
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import NotFoundError
from nexus.schemas.metadata_enrichment import MetadataRetryAllowed
from nexus.schemas.resource_items import (
    BlockReason,
    ConsumptionAction,
    DownloadAction,
    DownloadKind,
    LecternMembershipAction,
    OpenFeedAction,
    OpenSourceAction,
    PlaybackAction,
    RecoveryAction,
    RefreshSourceAction,
    ResourceActionOut,
    ResourceActionsOut,
    RetryMetadataAction,
    SimpleAction,
    SimpleActionKind,
    TranscriptAction,
    TranscriptState,
    TurnAction,
)
from nexus.services import highlights, libraries, library_entries
from nexus.services.chat import timeline
from nexus.services.consumption import lectern, projection
from nexus.services.feeds.queries import feed_states
from nexus.services.media import MediaFacts, media_facts
from nexus.services.resource_graph.refs import ResourceRef
from nexus.services.resource_items.capabilities import capability
from nexus.services.resource_items.items import RESOURCE_UNAVAILABLE_LABEL, resource_item_out
from nexus.services.resource_items.routing import resource_activation_for_ref

_METADATA_BLOCKED: dict[str, BlockReason] = {
    "not_creator": "PermissionDenied",
    "not_eligible": "TemporarilyUnavailable",
    "active": "Processing",
    "source_context_missing": "TemporarilyUnavailable",
}


def resource_actions(db: Session, *, viewer_id: UUID, ref: ResourceRef) -> ResourceActionsOut:
    specific: list[ResourceActionOut] = []
    if ref.scheme == "media":
        media = media_facts(db, viewer_id=viewer_id, media_ids=[ref.id]).get(ref.id)
        missing = media is None
        activation = resource_activation_for_ref(db, viewer_id=viewer_id, ref=ref, missing=missing)
        label = RESOURCE_UNAVAILABLE_LABEL if media is None else media.summary.title
        if media is not None:
            specific = _media(db, viewer_id, media)
    else:
        item = resource_item_out(db, viewer_id=viewer_id, ref=ref)
        missing, activation, label = item.missing, item.activation, item.label
        if not missing:
            match ref.scheme:
                case "library":
                    specific = _library(db, viewer_id, ref.id)
                case "podcast" | "feed":
                    specific = _feed(db, viewer_id, ref.id)
                case "highlight":
                    specific = _highlight(db, viewer_id, ref.id)
                case "message":
                    specific = _message(db, viewer_id, ref.id)
                case "page":
                    specific = [_simple("EditPageTitle"), _simple("DeletePage")]
                case "note_block":
                    specific = [_simple("EditNoteBody")]
                case (
                    "evidence_span"
                    | "content_chunk"
                    | "fragment"
                    | "oracle_reading"
                    | "oracle_passage_anchor"
                    | "external_snapshot"
                    | "contributor"
                    | "reader_apparatus_item"
                    | "passage_anchor"
                ):
                    pass
                case _ as unreachable:
                    assert_never(unreachable)
    actions: list[ResourceActionOut] = []
    if not missing:
        policy = capability(ref.scheme)
        if activation.kind != "none":
            actions.append(_simple("Open"))
        if activation.kind == "route":
            actions.append(_simple("OpenInNewPane"))
            if policy.sharing != "None":
                actions.append(_simple("Share"))
        if policy.link_mode != "none" and policy.chat_subject:
            actions.append(_simple("Chat"))
    return ResourceActionsOut(
        ref=ref.uri, label=label, activation=activation, missing=missing, actions=actions + specific
    )


def _media(db: Session, viewer_id: UUID, media: MediaFacts) -> list[ResourceActionOut]:
    media_id = media.summary.media_id
    kind = media.summary.media_kind.value
    actions: list[ResourceActionOut] = [_simple("Metadata")]
    if media.canonical_source_url:
        actions.append(OpenSourceAction(blocked=None, href=media.canonical_source_url))
    descriptors = projection.player_descriptors(db, viewer_id=viewer_id, media_ids=[media_id])
    if media_id in descriptors:
        actions.append(PlaybackAction(blocked=None, player_descriptor=descriptors[media_id]))
        actions.append(_simple("PlayNext"))
        actions.append(_simple("AddToQueue"))
    if media.has_file:
        actions.append(_simple("DownloadOriginal"))
    # Each obligation's own offer is actionable; a creator's stays discoverable but blocked.
    for own, applicable in (
        (media.source_offer, media.creator_source_offer),
        (media.search_offer, media.creator_search_offer),
    ):
        if own is not None:
            actions.append(RecoveryAction(blocked=None, offer=own))
        elif applicable is not None:
            actions.append(RecoveryAction(blocked="PermissionDenied", offer=applicable))
    # Applicable while a source exists, so a lost refresh's "confirm request" stays reachable
    # during its run; only current availability admits a fresh one.
    if media.source_attempt_id is not None:
        actions.append(
            RefreshSourceAction(
                blocked="PermissionDenied"
                if not media.refresh_authorized
                else None
                if media.refreshable
                else "TemporarilyUnavailable",
                expected_attempt_id=media.source_attempt_id if media.refreshable else None,
            )
        )
    retry = media.metadata.retry
    blocked = None if isinstance(retry, MetadataRetryAllowed) else _METADATA_BLOCKED[retry.reason]
    actions.append(RetryMetadataAction(blocked=blocked, retry=retry))
    retained_entry = kind == "podcast_episode" or bool(
        db.scalar(
            text("SELECT EXISTS(SELECT 1 FROM feed_entries WHERE media_id=:id)"), {"id": media_id}
        )
    )
    if retained_entry:
        membership = library_entries.list_item_libraries(
            db, viewer_id=viewer_id, target=library_entries.media_target(media_id)
        ).all_membership
        if membership.included:
            blocked = membership.remove_blocked
            actions.append(
                _simple(
                    "RemoveFeedEntry",
                    "PermissionDenied" if blocked == "RequiresAdmin" else blocked,
                )
            )
        elif kind == "podcast_episode":
            actions.append(_simple("AddEpisodeToAll"))
    else:
        actions.append(_simple("RemoveMedia", _owner(media.can_delete)))
    if media.progress_resettable:
        actions.append(_simple("ResetProgress"))
    actions.append(
        ConsumptionAction(
            blocked=None,
            finished=media.summary.consumption.state == "Finished",
            episode=kind == "podcast_episode",
        )
    )
    if kind in ("podcast_episode", "video"):
        state = cast(TranscriptState, media.transcript_state or "not_requested")
        actions.append(TranscriptAction(blocked=None, state=state))
    item_ids = lectern.item_ids_for_media(db, viewer_id=viewer_id, media_ids=[media_id])
    actions.append(LecternMembershipAction(blocked=None, lectern_item_id=item_ids.get(media_id)))
    actions.append(_simple("LibraryPlacement"))
    # A document's copy is its readable publication, the one the reading copy builds from.
    readable_copy = kind in ("web_article", "epub", "pdf") and media.can_read
    if media.audio_url is not None or readable_copy:
        actions.append(
            DownloadAction(
                blocked=None,
                media_kind=cast(DownloadKind, kind),
                title=media.summary.title,
            )
        )
    return actions


def _library(db: Session, viewer_id: UUID, library_id: UUID) -> list[ResourceActionOut]:
    try:
        library = libraries.access(db, viewer_id, library_id, lock=False)
    except NotFoundError:
        return []
    actions: list[ResourceActionOut] = [
        _simple("Metadata"),
        _simple("MarkCollectionFinished"),
        _simple("MarkCollectionUnread"),
        _simple("AddUnfinishedToLectern"),
    ]
    out = library.out(viewer_id)
    if out.can_leave:
        actions.append(_simple("LeaveLibrary"))
    if library.mutable:
        actions.extend(
            [
                _simple("LibrarySettings", _owner(out.can_manage)),
                _simple("DeleteLibrary", _owner(out.can_delete)),
            ]
        )
    return actions


def _feed(db: Session, viewer_id: UUID, feed_id: UUID) -> list[ResourceActionOut]:
    state = feed_states(db, viewer_id=viewer_id, feed_ids=[feed_id]).get(feed_id)
    if state is None:
        return []
    actions: list[ResourceActionOut] = [
        _simple("Metadata"),
        _simple("MarkCollectionFinished"),
        _simple("MarkCollectionUnread"),
        _simple("AddUnfinishedToLectern"),
    ]
    if state.feed_url is not None:
        actions.append(OpenFeedAction(blocked=None, href=state.feed_url))
    if state.website_url is not None:
        actions.append(OpenSourceAction(blocked=None, href=state.website_url))
    actions.append(_simple("UnsubscribeFeed" if state.subscribed else "SubscribeFeed"))
    actions.append(_simple("FeedLibraries"))
    if state.kind == "podcast":
        actions.extend([_simple("PodcastSettings"), _simple("TranscribePodcastEpisodes")])
    actions.append(_simple("RefreshFeed"))
    if state.has_entries:
        actions.append(_simple("RemoveFeedItems"))
    return actions


def _highlight(db: Session, viewer_id: UUID, highlight_id: UUID) -> list[ResourceActionOut]:
    facts = highlights.highlight_action_facts(
        db, viewer_id=viewer_id, highlight_ids=[highlight_id]
    ).get(highlight_id)
    if facts is None:
        return []
    owner = _owner(facts.is_owner)
    actions: list[ResourceActionOut] = [
        _simple("EditHighlight", owner),
    ]
    if facts.is_owner:
        actions.append(_simple("EditHighlightAnnotation"))
    if facts.edit_bounds_applicable:
        actions.append(_simple("EditHighlightBounds", owner))
    actions.append(_simple("DeleteHighlight", owner))
    return actions


def _message(db: Session, viewer_id: UUID, message_id: UUID) -> list[ResourceActionOut]:
    facts = timeline.message_action_facts(db, viewer_id=viewer_id, message_ids=[message_id]).get(
        message_id
    )
    if facts is None:
        return []
    actions: list[ResourceActionOut] = []
    if facts.can_retry:
        actions.append(TurnAction(kind="RetryTurn", run_id=facts.run_id, blocked=None))
    if facts.can_delete:
        actions.append(TurnAction(kind="DeleteTurn", run_id=facts.run_id, blocked=None))
    return actions


def _simple(kind: SimpleActionKind, blocked: BlockReason | None = None) -> SimpleAction:
    return SimpleAction(kind=kind, blocked=blocked)


def _owner(allowed: bool) -> BlockReason | None:
    return None if allowed else "PermissionDenied"
