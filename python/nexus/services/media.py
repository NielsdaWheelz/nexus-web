"""The stored work as each viewer sees it: one visibility-joined row, projected four ways.

Summaries feed every list, facts the action menu and Imports, the detail the media pane and
overlay, processing and metadata the finite observation; unreadable media is in none
(I1). The displayed processing status is ``suspended`` while the latest source attempt is
repairable and no publication is readable (``publication_readable``), whatever the source:
a readable document stays ready, and downloadable, beside its source remedy. The displayed
retrieval status preserves completed ready/no-text/ocr outcomes ahead of queue
settlement; otherwise a dead current job reads ``suspended`` (I2). Current lexical
publication independently derives ``text_search_ready``. A piece uses its source's
current lexical index and partition; repair remains an action on the source. Capabilities
and metadata eligibility read the persisted status, and a document reads from its
ready reader publication. A summary carries the viewer's verb facts, decided from its row.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Literal
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import Row
from sqlalchemy.orm import Session

from nexus.auth.permissions import (
    feed_catalog_ids_sql,
    personal_media_removal_allowed_sql,
    requested_media_ids_cte_sql,
)
from nexus.db.models import MediaKind, TranscriptState
from nexus.errors import ApiErrorCode, InvalidRequestError, NotFoundError
from nexus.schemas.media import (
    CapabilitiesOut,
    ExtensionItemOut,
    ExtensionSourceAttemptOut,
    ListeningStateOut,
    MediaObservationOut,
    MediaOut,
    MediaProcessingSnapshotOut,
    PartSourceEditionOut,
    PodcastEpisodeChapterOut,
    XQuoteProcessingOut,
)
from nexus.schemas.media_summary import (
    ConsumptionOut,
    MediaDurationOut,
    MediaPartSourceOut,
    MediaProcessingStatus,
    MediaRecoveryOut,
    MediaRefreshAdmittedOut,
    MediaRefreshBlockedOut,
    MediaShowOut,
    MediaSummaryOut,
    MediaVerbsOut,
    PublisherDateOut,
    PublisherTimestampOut,
    RepairSearchOffer,
    RepairSourceOffer,
    RetrySourceOffer,
)
from nexus.schemas.metadata_enrichment import MetadataEnrichmentView
from nexus.schemas.x_source import XArticleContent
from nexus.services import library_entries
from nexus.services.capabilities import (
    SearchRecoveryAnswer,
    SourceRecoveryAnswer,
    SourceRecoveryRestriction,
    media_file_exists_sql,
    publication_readable,
    reading_capabilities,
)
from nexus.services.consumption import projection
from nexus.services.contributor_credits import load_contributor_credits_for_media
from nexus.services.media_text_scope import x_capture_scope_rows_sql
from nexus.services.metadata_operations import metadata_enrichment_views
from nexus.services.pdf_readiness import batch_pdf_quote_text_ready
from nexus.services.playback_source import derive_playback_source, episode_playback_source
from nexus.services.podcasts.episodes import episode_source_rows_sql
from nexus.services.publication_facts import earliest_publisher_fact_sql
from nexus.services.reader_navigation import read_epub_projection_observations
from nexus.services.reader_publication import ready_publication_rows_sql
from nexus.services.reading_time import load_reading_time_estimates
from nexus.services.search_recovery import SearchRecoveryFacts, search_recovery
from nexus.services.source_attempts import (
    SourceRecoveryFacts,
    is_feed_linked_attempt,
    latest_attempt_observation_sql,
    source_recovery,
    source_refresh_authorized,
    source_refreshable,
)
from nexus.services.transcript_navigation import read_transcript_navigation_source
from nexus.services.x_capture_job_hooks import retrieval as quote_retrieval
from nexus.services.x_identity import native_x_article_id
from nexus.services.x_source import (
    readable_x_capture_ids_sql,
    x_article_content_facts,
    x_source_contexts,
)

_DOCUMENT_KINDS = ("web_article", "epub", "pdf", "text_part")
_TRANSCRIPT_KINDS = ("video", "podcast_episode")

# Every fact a projection decides on; the detail's prose and stamps are _DETAIL_SQL's.
_ROWS_SQL = f"""
    WITH visible_media AS ({requested_media_ids_cte_sql()}),
    native_x AS (
        SELECT media_id FROM x_post_media UNION SELECT media_id FROM x_thread_sources
    ), capture_states AS (
        SELECT x.reading_media_id,
            CASE WHEN bool_or(s.status='failed') THEN 'suspended'
                 WHEN bool_and(COALESCE(s.status IN ('ready','no_text'),false))
                 THEN CASE WHEN bool_or(s.status='ready') THEN 'ready' ELSE 'no_text' END
                 WHEN bool_or(s.lexical_revision=s.revision) THEN 'indexing' ELSE 'pending' END AS status,
            COALESCE(bool_and(COALESCE(s.lexical_revision=s.revision OR s.status='no_text',false))
                AND bool_or(s.lexical_revision=s.revision),false) AS lexical_ready
        FROM ({x_capture_scope_rows_sql("SELECT media_id FROM visible_media")}) x
        JOIN native_x ON native_x.media_id=x.reading_media_id
        LEFT JOIN content_index_states s ON s.owner_kind='fragment' AND s.owner_id=x.fragment_id
        WHERE x.capture_id IN ({readable_x_capture_ids_sql()})
        GROUP BY x.reading_media_id
    )
    SELECT m.id, m.kind, m.title, m.original_published_date, m.acquisition_revision,
        original.published_at AS publisher_published_at,
        original.published_on AS publisher_published_on,
        part_definition.version AS part_version,
        part_source.title AS part_source_title,
        CASE WHEN source_visible.media_id IS NOT NULL THEN '/media/' || part_source.id::text END AS part_source_href,
        m.processing_status::text AS persisted_status, m.last_error_code,
        m.canonical_source_url, m.external_playback_url, m.provider, m.provider_id,
        COALESCE(m.created_by_user_id = :viewer_id, false) AS is_creator, rp.generation AS reader_generation,
        {media_file_exists_sql("m.id")} AS has_file,
        EXISTS (SELECT 1 FROM ({ready_publication_rows_sql()}) publication
                WHERE publication.media_id = m.id) AS publication_ready,
        {personal_media_removal_allowed_sql("m.id")} AS can_delete,
        EXISTS(SELECT 1 FROM media_parts pin WHERE pin.source_media_id=m.id) AS source_pinned,
        COALESCE(attempt.repairable, false) AS repairable,
        attempt.id AS attempt_id, attempt.status AS attempt_status,
        attempt.error_code AS attempt_error_code, attempt.source_type,
        attempt.source_payload, rp.content_extent,
        CASE WHEN publication_source.source_type='feed_entry' THEN rp.content_extent END
            AS feed_content_extent,
        EXISTS(SELECT 1 FROM feed_entries e WHERE e.media_id=m.id AND e.entry_url IS NOT NULL
            AND e.feed_id IN ({feed_catalog_ids_sql()})) AS linked_article_access,
        attempt.job_id AS attempt_job_id,
        mcis.revision AS index_revision, COALESCE(capture_state.status,mcis.status) AS index_status,
        CASE WHEN native_x.media_id IS NOT NULL THEN COALESCE(capture_state.lexical_ready,false) ELSE
        COALESCE(mcis.lexical_revision = mcis.revision
            AND (m.kind <> 'text_part' OR
                 (part_definition.source_media_id IS NOT NULL AND mcis.section_bounds_key IS NOT NULL)),
            FALSE) END AS text_search_ready,
        CASE WHEN native_x.media_id IS NULL THEN mcis.status_reason END AS index_reason,
        native_x.media_id IS NOT NULL AS is_x_capture_source,
        (SELECT dead.id FROM background_jobs dead
         WHERE dead.kind = 'media_content_reindex_job' AND dead.status IN ('dead', 'held')
           AND dead.payload @> jsonb_build_object(
               'media_id', COALESCE(part_definition.source_media_id,m.id)::text,
               'revision', mcis.revision)
         ORDER BY dead.id LIMIT 1) AS dead_index_job_id,
        mts.transcript_state, mts.transcript_coverage, mts.transcript_origin,
        pls.position_ms, pls.duration_ms AS listened_ms, pe.duration_seconds AS feed_seconds,
        pe.media_id AS episode_media_id,
        show_row.id AS show_id, show_row.title AS show_title, show_row.image_url AS show_image_url,
        CASE WHEN m.kind <> 'podcast_episode'
                  AND NOT EXISTS (SELECT 1 FROM feed_entries fe WHERE fe.media_id = m.id) THEN 'None'
             WHEN m.id IN ({library_entries.all_membership_rows_sql()}) THEN 'InAll'
             ELSE 'NotInAll' END AS feed_entry
    FROM media m
    JOIN visible_media vm ON vm.media_id = m.id
    JOIN users viewer ON viewer.id=:viewer_id
    LEFT JOIN LATERAL (
        {earliest_publisher_fact_sql(media_id_sql="m.id", time_zone_sql="viewer.calendar_time_zone")}
    ) original ON true
    LEFT JOIN native_x ON native_x.media_id=m.id
    LEFT JOIN capture_states capture_state ON capture_state.reading_media_id=m.id
    LEFT JOIN media_parts part_definition ON part_definition.media_id=m.id
    LEFT JOIN media part_source ON part_source.id=part_definition.source_media_id
    LEFT JOIN visible_media source_visible ON source_visible.media_id=part_source.id
    LEFT JOIN LATERAL ({latest_attempt_observation_sql("m.id")}) attempt ON true
    LEFT JOIN media_transcript_states mts ON mts.media_id = m.id
    LEFT JOIN reader_publications rp ON rp.media_id = m.id
    LEFT JOIN media_source_attempts publication_source ON publication_source.id=rp.source_attempt_id
    LEFT JOIN content_index_states mcis ON mcis.owner_kind = 'media'
        AND mcis.owner_id = COALESCE(part_definition.source_media_id,m.id)
    LEFT JOIN ({episode_source_rows_sql()}) pe ON pe.media_id = m.id
    LEFT JOIN feeds show_row ON show_row.id = pe.podcast_id
    LEFT JOIN podcast_listening_states pls ON pls.media_id = m.id AND pls.user_id = :viewer_id
    WHERE m.id = ANY(:media_ids)
"""


def _rows(db: Session, viewer_id: UUID, media_ids: Sequence[UUID]) -> dict[UUID, Row[Any]]:
    """The visible ones among ``media_ids``, in input order."""
    ids = list(dict.fromkeys(media_ids))
    if not ids:
        return {}
    found = {
        row.id: row
        for row in db.execute(text(_ROWS_SQL), {"viewer_id": viewer_id, "media_ids": ids})
    }
    return {media_id: found[media_id] for media_id in ids if media_id in found}


def _status(row: Row[Any]) -> MediaProcessingStatus:
    # Dead source work suspends only a media with nothing readable; a readable publication,
    # an x article's retained copy included, keeps its stored status.
    readable = publication_readable(
        row.kind, has_file=row.has_file, publication_ready=row.publication_ready
    )
    return "suspended" if row.repairable and not readable else row.persisted_status


def _retrieval_status(row: Row[Any]) -> str:
    if row.index_status in ("no_text", "ocr_required") or (
        row.index_status == "ready" and row.text_search_ready
    ):
        return row.index_status
    return "suspended" if row.dead_index_job_id is not None else (row.index_status or "pending")


def _summaries(
    db: Session,
    viewer_id: UUID,
    rows: dict[UUID, Row[Any]],
    states: dict[UUID, projection.ReadState],
) -> dict[UUID, MediaSummaryOut]:
    credits = load_contributor_credits_for_media(db, list(rows))
    documents = [media_id for media_id, row in rows.items() if row.kind in _DOCUMENT_KINDS]
    estimates = load_reading_time_estimates(db, viewer_id=viewer_id, media_ids=documents)
    articles = x_article_content_facts(db, media_ids=list(rows))
    summaries: dict[UUID, MediaSummaryOut] = {}
    for media_id, row in rows.items():
        kind = MediaKind(row.kind)
        duration: MediaDurationOut | None = None
        if kind == MediaKind.podcast_episode:
            duration = projection.listening_duration(
                position_ms=row.position_ms or 0,
                listening_duration_ms=row.listened_ms,
                feed_duration_seconds=row.feed_seconds,
            )
        elif media_id in estimates:
            duration = MediaDurationOut(modality="Read", estimate=estimates[media_id])
        state = states[media_id]
        article = articles.get(media_id)
        source, search, refreshable, refresh_authorized = _recovery(
            row, is_creator=row.is_creator, article_content=article
        )
        creator_source, creator_search = (
            _recovery(row, is_creator=True, article_content=article)[:2]
            if source == "NotOwner" or search == "NotOwner"
            else (None, None)
        )
        recovery: list[MediaRecoveryOut] = []
        for own, creator in ((source, creator_source), (search, creator_search)):
            if own is not None and not isinstance(own, str):
                recovery.append(MediaRecoveryOut(offer=own, blocked=None))
            elif creator is not None and not isinstance(creator, str):
                recovery.append(MediaRecoveryOut(offer=creator, blocked="PermissionDenied"))
        summaries[media_id] = MediaSummaryOut(
            media_id=media_id,
            media_kind=kind,
            title=row.title,
            part_source=None
            if row.part_source_title is None
            else MediaPartSourceOut(title=row.part_source_title, href=row.part_source_href),
            # justify-defect: every episode has a catalogue show; construction rejects a broken join.
            show=MediaShowOut(
                podcast_id=row.show_id, title=row.show_title, image_url=row.show_image_url
            )
            if kind == MediaKind.podcast_episode
            else None,
            contributors=credits[media_id],
            original_published_date=row.original_published_date,
            publisher_publication=PublisherTimestampOut(at=row.publisher_published_at)
            if row.publisher_published_at is not None
            else PublisherDateOut(on=row.publisher_published_on)
            if row.publisher_published_on is not None
            else None,
            processing_status=_status(row),
            consumption=ConsumptionOut(state=state.state, progress=state.progress),
            duration=duration,
            x_article_content=article,
            can_play=episode_playback_source(
                kind=row.kind,
                has_episode=row.episode_media_id is not None,
                external_playback_url=row.external_playback_url,
                canonical_source_url=row.canonical_source_url,
                provider=row.provider,
                provider_id=row.provider_id,
            )
            is not None,
            verbs=MediaVerbsOut(
                can_delete=row.can_delete,
                acquisition_revision=str(row.acquisition_revision),
                progress_resettable=state.resettable,
                has_file=row.has_file,
                source_url=row.canonical_source_url,
                downloadable=(row.external_playback_url or "").startswith("https://")
                if kind == MediaKind.podcast_episode
                else _reading(row, pdf_quote_text_ready=False)[0],
                transcript=TranscriptState(row.transcript_state or "not_requested")
                if row.kind in _TRANSCRIPT_KINDS
                else None,
                feed_entry=row.feed_entry,
                refresh=None
                if row.attempt_id is None
                else MediaRefreshAdmittedOut(expected_attempt_id=row.attempt_id)
                if refreshable
                else MediaRefreshBlockedOut(
                    reason="TemporarilyUnavailable" if refresh_authorized else "PermissionDenied"
                ),
                recovery=recovery,
            ),
        )
    return summaries


def media_summaries(
    db: Session, *, viewer_id: UUID, media_ids: Sequence[UUID]
) -> dict[UUID, MediaSummaryOut]:
    """The summary every list renders, for the visible ones among ``media_ids``, in order."""
    rows = _rows(db, viewer_id, media_ids)
    if not rows:
        return {}
    states = projection.media_read_states(db, viewer_id=viewer_id, media_ids=list(rows))
    return _summaries(db, viewer_id, rows, states)


def get_extension_item(db: Session, viewer_id: UUID, media_id: UUID) -> ExtensionItemOut:
    """One authorized capture receipt; caller owns the read snapshot or admission transaction."""
    rows = _rows(db, viewer_id, [media_id])
    if not rows:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    row = rows[media_id]
    if row.kind not in ("web_article", "pdf", "epub"):
        raise InvalidRequestError(ApiErrorCode.E_INVALID_KIND, "Unsupported extension media")
    states = projection.media_read_states(db, viewer_id=viewer_id, media_ids=[media_id])
    summary = _summaries(db, viewer_id, rows, states)[media_id]
    return ExtensionItemOut(
        summary=summary,
        has_readable_copy=publication_readable(
            row.kind, has_file=row.has_file, publication_ready=row.publication_ready
        ),
        source_attempt=None
        if row.attempt_id is None
        else ExtensionSourceAttemptOut(
            id=row.attempt_id, status=row.attempt_status, error_code=row.attempt_error_code
        ),
        placements=library_entries.list_item_libraries(
            db, viewer_id=viewer_id, target=library_entries.media_target(media_id)
        ),
        acquisition_revision=summary.verbs.acquisition_revision,
    )


def require_extension_media_kind(db: Session, viewer_id: UUID, media_id: UUID) -> None:
    """Scope extension mutations to captured media; canonical commands still own authorization."""
    kind = db.scalar(
        text(
            f"SELECT kind FROM media WHERE id=:target_id AND id IN ({requested_media_ids_cte_sql()})"
        ),
        {"viewer_id": viewer_id, "target_id": media_id},
    )
    if kind is not None and kind not in ("web_article", "pdf", "epub"):
        raise InvalidRequestError(ApiErrorCode.E_INVALID_KIND, "Unsupported extension media")


@dataclass(frozen=True, slots=True)
class CompactMediaTarget:
    summary: MediaSummaryOut
    href: str


def hydrate_compact_media_targets(
    db: Session, *, viewer_id: UUID, media_ids: list[UUID]
) -> dict[UUID, CompactMediaTarget]:
    """Summaries with their activation href (suggestions)."""
    from nexus.services.resource_graph.refs import ResourceRef
    from nexus.services.resource_items.routing import resource_activations_for_refs

    summaries = media_summaries(db, viewer_id=viewer_id, media_ids=media_ids)
    if not summaries:
        return {}
    refs = {media_id: ResourceRef(scheme="media", id=media_id) for media_id in summaries}
    activations = resource_activations_for_refs(db, viewer_id=viewer_id, refs=list(refs.values()))
    return {
        media_id: CompactMediaTarget(
            summary=summary, href=str(activations[refs[media_id].uri].href)
        )
        for media_id, summary in summaries.items()
    }


def _recovery(
    row: Row[Any], *, is_creator: bool, article_content: XArticleContent | None
) -> tuple[SourceRecoveryAnswer, SearchRecoveryAnswer, bool, bool]:
    """Source/search recovery, refresh availability and separate refresh authority."""
    source: SourceRecoveryAnswer = None
    search: SearchRecoveryAnswer = None
    refreshable = False
    refresh_authorized = False
    if row.attempt_id is not None:
        facts = SourceRecoveryFacts(
            attempt_id=row.attempt_id,
            attempt_status=row.attempt_status,
            error_code=row.attempt_error_code,
            source_type=row.source_type,
            processing_status=row.persisted_status,
            job_id=row.attempt_job_id,
            repairable=row.repairable,
            is_creator=is_creator,
            can_acquire_linked_article=row.linked_article_access
            and is_feed_linked_attempt(row.source_type, row.source_payload),
            content_extent=row.content_extent,
            native_article_id=native_x_article_id(
                kind=row.kind, provider=row.provider, provider_id=row.provider_id
            ),
            article_content=article_content,
        )
        source = source_recovery(facts)
        refresh_authorized = source_refresh_authorized(facts)
        refreshable = source_refreshable(facts) and not row.source_pinned
    # A piece inherits its source index; only the source's own media id can repair its job.
    if row.kind != "text_part" and not row.is_x_capture_source and row.index_revision is not None:
        search = search_recovery(
            SearchRecoveryFacts(
                revision=row.index_revision,
                dead_job_id=None
                if _retrieval_status(row) in ("ready", "no_text", "ocr_required")
                else row.dead_index_job_id,
                is_creator=is_creator,
                ready_for_reading=row.persisted_status == "ready_for_reading",
            )
        )
    return source, search, refreshable, refresh_authorized


def _pdf_readiness(db: Session, rows: dict[UUID, Row[Any]]) -> dict[UUID, bool]:
    pdfs = [media_id for media_id, row in rows.items() if row.kind == "pdf"]
    return batch_pdf_quote_text_ready(db, pdfs) if pdfs else {}


def _reading(row: Row[Any], *, pdf_quote_text_ready: bool) -> tuple[bool, bool, bool]:
    return reading_capabilities(
        row.kind,
        has_file=row.has_file,
        publication_ready=row.publication_ready,
        pdf_quote_text_ready=pdf_quote_text_ready,
        transcript_state=row.transcript_state,
        transcript_coverage=row.transcript_coverage,
    )


def _capabilities(
    row: Row[Any], pdf_ready: dict[UUID, bool], article_content: XArticleContent | None
) -> CapabilitiesOut:
    can_read, can_highlight, can_quote = _reading(
        row, pdf_quote_text_ready=pdf_ready.get(row.id, False)
    )
    source, _, _, _ = _recovery(row, is_creator=row.is_creator, article_content=article_content)
    return CapabilitiesOut(
        can_read=can_read,
        can_highlight=can_highlight,
        can_quote=can_quote,
        can_retry=isinstance(source, RetrySourceOffer),
    )


@dataclass(frozen=True, slots=True)
class MediaFacts:
    """What the action menu and Imports decide on, for one visible media. ``creator_*`` is
    what its creator would be offered, so a blocked action stays discoverable."""

    summary: MediaSummaryOut
    canonical_source_url: str | None
    audio_url: str | None
    """A podcast episode's https enclosure: what Android downloads for offline listening."""
    transcript_state: str | None
    has_file: bool
    can_read: bool
    can_play: bool
    can_delete: bool
    progress_resettable: bool
    metadata: MetadataEnrichmentView
    source_offer: RetrySourceOffer | RepairSourceOffer | None
    source_restriction: SourceRecoveryRestriction | None
    """Why the source owner offers this viewer nothing, when it says (Imports reads it)."""
    creator_source_offer: RetrySourceOffer | RepairSourceOffer | None
    search_offer: RepairSearchOffer | None
    search_restriction: Literal["NotOwner"] | None
    creator_search_offer: RepairSearchOffer | None
    source_attempt_id: UUID | None
    """The latest source attempt: what a refresh replaces."""
    refreshable: bool
    refresh_authorized: bool


def media_facts(
    db: Session, *, viewer_id: UUID, media_ids: Sequence[UUID]
) -> dict[UUID, MediaFacts]:
    """The facts of the visible ones among ``media_ids``, in order."""
    rows = _rows(db, viewer_id, media_ids)
    if not rows:
        return {}
    states = projection.media_read_states(db, viewer_id=viewer_id, media_ids=list(rows))
    summaries = _summaries(db, viewer_id, rows, states)
    metadata = metadata_enrichment_views(db, viewer_id=viewer_id, media_ids=list(rows))
    facts: dict[UUID, MediaFacts] = {}
    for media_id, row in rows.items():
        article_content = summaries[media_id].x_article_content
        source, search, refreshable, refresh_authorized = _recovery(
            row, is_creator=row.is_creator, article_content=article_content
        )
        creator_source, creator_search, _, _ = _recovery(
            row, is_creator=True, article_content=article_content
        )
        enclosure = row.external_playback_url if row.kind == "podcast_episode" else None
        facts[media_id] = MediaFacts(
            summary=summaries[media_id],
            canonical_source_url=row.canonical_source_url,
            audio_url=enclosure if enclosure and enclosure.startswith("https://") else None,
            transcript_state=row.transcript_state,
            has_file=row.has_file,
            can_read=_reading(row, pdf_quote_text_ready=False)[0],
            can_play=row.external_playback_url is not None
            and (row.kind in _TRANSCRIPT_KINDS or row.persisted_status == "ready_for_reading"),
            can_delete=row.can_delete,
            progress_resettable=states[media_id].resettable,
            metadata=metadata[media_id],
            source_offer=None if isinstance(source, str) else source,
            source_restriction=source if isinstance(source, str) else None,
            creator_source_offer=None if isinstance(creator_source, str) else creator_source,
            search_offer=None if isinstance(search, str) else search,
            search_restriction=search if isinstance(search, str) else None,
            creator_search_offer=None if isinstance(creator_search, str) else creator_search,
            source_attempt_id=row.attempt_id,
            refreshable=refreshable,
            refresh_authorized=refresh_authorized,
        )
    return facts


_DETAIL_SQL = """
    SELECT m.requested_url, m.canonical_url, m.edition_published_date, m.edition_isbn,
        m.publisher, m.language, m.description,
        m.metadata_enriched_at, m.created_at, m.updated_at,
        pe.description_html, pe.description_text,
        source.edition_published_date AS source_edition_published_date,
        source.edition_isbn AS source_edition_isbn, source.publisher AS source_publisher
    FROM media m LEFT JOIN podcast_episodes pe ON pe.media_id = m.id
    LEFT JOIN media_parts part ON part.media_id = m.id
    LEFT JOIN media source ON source.id = part.source_media_id
    WHERE m.id = :media_id
"""


def get_media_for_viewer(db: Session, viewer_id: UUID, media_id: UUID) -> MediaOut:
    """One media's detail; ``E_MEDIA_NOT_FOUND`` for anything the viewer cannot read (I1)."""
    rows = _rows(db, viewer_id, [media_id])
    if not rows:
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    row = rows[media_id]
    detail = db.execute(text(_DETAIL_SQL), {"media_id": media_id}).one()
    states = projection.media_read_states(db, viewer_id=viewer_id, media_ids=[media_id])
    summary = _summaries(db, viewer_id, rows, states)[media_id]
    chapters = db.execute(
        text("""
            SELECT chapter_idx, title, t_start_ms, t_end_ms, url, image_url
            FROM podcast_episode_chapters WHERE media_id = :media_id ORDER BY chapter_idx
        """),
        {"media_id": media_id},
    ).mappings()
    return MediaOut(
        part_version=row.part_version,
        id=media_id,
        kind=summary.media_kind,
        title=row.title,
        part_source=None
        if row.part_source_title is None
        else MediaPartSourceOut(title=row.part_source_title, href=row.part_source_href),
        show=summary.show,
        part_source_edition=None
        if row.part_version is None
        else PartSourceEditionOut(
            published_date=detail.source_edition_published_date,
            isbn=detail.source_edition_isbn,
            publisher=detail.source_publisher,
        ),
        canonical_source_url=row.canonical_source_url,
        provider=row.provider,
        provider_id=row.provider_id,
        requested_url=detail.requested_url,
        canonical_url=detail.canonical_url,
        processing_status=summary.processing_status,
        transcript_state=row.transcript_state,
        transcript_coverage=row.transcript_coverage,
        transcript_origin=row.transcript_origin,
        retrieval_status=_retrieval_status(row),
        retrieval_status_reason=row.index_reason,
        text_search_ready=row.text_search_ready,
        last_error_code=row.last_error_code,
        playback_source=derive_playback_source(
            kind=row.kind,
            external_playback_url=row.external_playback_url,
            canonical_source_url=row.canonical_source_url,
            provider=row.provider,
            provider_id=row.provider_id,
        ),
        listening_state=None
        if row.position_ms is None
        else ListeningStateOut(position_ms=row.position_ms, duration_ms=row.listened_ms),
        chapters=[PodcastEpisodeChapterOut.model_validate(dict(chapter)) for chapter in chapters],
        capabilities=_capabilities(row, _pdf_readiness(db, rows), summary.x_article_content),
        contributors=summary.contributors,
        original_published_date=row.original_published_date,
        publisher_publication=summary.publisher_publication,
        edition_published_date=detail.edition_published_date,
        edition_isbn=detail.edition_isbn,
        duration=summary.duration,
        publisher=detail.publisher,
        language=detail.language,
        description=detail.description,
        description_html=detail.description_html,
        description_text=detail.description_text,
        metadata_enriched_at=detail.metadata_enriched_at,
        metadata_enrichment=metadata_enrichment_views(
            db, viewer_id=viewer_id, media_ids=[media_id]
        )[media_id],
        x_source_context=x_source_contexts(db, media_ids=[media_id]).get(media_id),
        x_article_content=summary.x_article_content,
        reader_generation=row.reader_generation,
        feed_content_extent=row.feed_content_extent,
        consumption=summary.consumption,
        verbs=summary.verbs,
        last_engaged_at=projection.engagement_recency(
            db, viewer_id=viewer_id, media_ids=[media_id]
        ).get(media_id),
        player_descriptor=projection.player_descriptors(
            db, viewer_id=viewer_id, media_ids=[media_id]
        ).get(media_id),
        created_at=detail.created_at,
        updated_at=detail.updated_at,
    )


def _in_flight(row: Row[Any], status: str, retrieval: str) -> bool:
    """Source work, a requested transcript or a readable media's index is running (I15); an
    episode or video waiting on a transcript nobody requested is not. An unsettled latest
    attempt is source work whatever the status: a refresh keeps a retained publication
    readable, and its end commits the title job the pane follows next."""
    if status == "extracting":
        return True
    if row.attempt_status in ("accepted", "queued", "running") and not row.repairable:
        return True
    if status == "pending":
        return row.kind not in _TRANSCRIPT_KINDS or row.transcript_state in ("queued", "running")
    return (
        status == "ready_for_reading"
        and row.index_status in ("pending", "indexing")
        and retrieval != "suspended"
    )


def media_observations(
    db: Session, *, viewer_id: UUID, media_ids: Sequence[UUID]
) -> dict[UUID, MediaObservationOut]:
    """Authorized processing and metadata in the caller's repeatable-read snapshot."""
    rows = _rows(db, viewer_id, media_ids)
    if not rows:
        return {}
    ids = list(rows)
    pdf_ready = _pdf_readiness(db, rows)
    articles = x_article_content_facts(db, media_ids=ids)
    metadata = metadata_enrichment_views(db, viewer_id=viewer_id, media_ids=ids)
    occurrences = db.execute(
        text("""
            SELECT media_id,id,capture_job_id FROM document_embeds
            WHERE media_id=ANY(:ids) AND capture_job_id IS NOT NULL ORDER BY media_id,id
        """),
        {"ids": ids},
    ).all()
    jobs = {
        job_id: quote_retrieval(db, job_id)
        for job_id in dict.fromkeys(occurrence.capture_job_id for occurrence in occurrences)
    }
    quotes: dict[UUID, list[XQuoteProcessingOut]] = {media_id: [] for media_id in ids}
    for occurrence in occurrences:
        quotes[occurrence.media_id].append(
            XQuoteProcessingOut(
                occurrence_id=occurrence.id, retrieval=jobs[occurrence.capture_job_id]
            )
        )
    from nexus.services.section_preparation import read_preparation_observations

    epub_projections = read_epub_projection_observations(db, authorized_media_ids=ids)
    preparations = read_preparation_observations(
        db,
        sources={
            media_id: (row.kind, row.reader_generation)
            for media_id, row in rows.items()
            if row.is_creator and row.kind in ("epub", "web_article") and row.publication_ready
        },
    )
    observations: dict[UUID, MediaObservationOut] = {}
    for media_id, row in rows.items():
        status, retrieval = _status(row), _retrieval_status(row)
        navigation_key, apparatus_changed_at = epub_projections.get(media_id, (None, None))
        prep_key, prep_active = preparations.get(media_id, (None, False))
        observations[media_id] = MediaObservationOut(
            processing=MediaProcessingSnapshotOut(
                linked_article_attempt_id=(
                    row.attempt_id
                    if row.source_type == "feed_entry"
                    and row.attempt_status in ("succeeded", "failed")
                    and row.linked_article_access
                    and row.content_extent != "complete"
                    else None
                ),
                processing_status=status,
                last_error_code=row.last_error_code,
                retrieval_status=retrieval,
                retrieval_status_reason=row.index_reason,
                text_search_ready=row.text_search_ready,
                capabilities=_capabilities(row, pdf_ready, articles.get(media_id)),
                transcript_state=row.transcript_state,
                transcript_coverage=row.transcript_coverage,
                reader_generation=row.reader_generation,
                transcript_reader_key=read_transcript_navigation_source(db, media_id=media_id).key
                if row.kind in _TRANSCRIPT_KINDS
                and row.transcript_state in ("ready", "partial")
                and row.transcript_coverage in ("full", "partial")
                else None,
                quote_retrievals=quotes[media_id],
                navigation_key=navigation_key,
                apparatus_changed_at=apparatus_changed_at,
                section_preparation_key=prep_key,
                work_in_flight=_in_flight(row, status, retrieval)
                or prep_active
                or any(
                    quote.retrieval is not None
                    and quote.retrieval.status in ("queued", "running", "recovering")
                    for quote in quotes[media_id]
                ),
            ),
            metadata_enrichment=metadata[media_id],
        )
    return observations
