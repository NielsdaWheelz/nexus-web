"""The imports register.

One CTE classifies every import over three independent obligations (source, search,
metadata) and names the one that speaks for it; the summary, the index and a detail read it
alike, so a count and a row cannot disagree. Recovery answers, readiness and the metadata
view are their owners' (`media_facts`); in-flight progress is ingest's.
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from datetime import datetime
from urllib.parse import urlsplit
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import RowMapping
from sqlalchemy.orm import Session

from nexus.auth.permissions import visible_media_ids_cte_sql
from nexus.db.models import MediaKind
from nexus.db.retries import retry_serializable
from nexus.errors import ApiErrorCode, NotFoundError
from nexus.schemas.collection_index import CollectionIndex
from nexus.schemas.import_history import (
    SAFE_FAILURE_CODES,
    STAGES,
    assume_safe_failure_code,
)
from nexus.schemas.import_refs import ParsedImportRef, format_import_ref
from nexus.schemas.imports import (
    ImportArrival,
    ImportDetail,
    ImportDismissal,
    ImportHistory,
    ImportIndex,
    ImportItem,
    ImportObligation,
    ImportObligations,
    ImportSummary,
    OriginalSource,
    PendingCapture,
    RelatedImport,
    RetryUploadOffer,
    WaitingReason,
)
from nexus.schemas.media_sources import EmailSourcePayload, SourceProgress
from nexus.schemas.source_issues import SOURCE_ISSUES
from nexus.services.feeds import opml
from nexus.services.import_history import read_history
from nexus.services.media import MediaFacts, media_facts
from nexus.services.metadata_operations import metadata_operations_sql
from nexus.services.source_publication import load_source_progress
from nexus.services.source_types import (
    COUNTED_PROGRESS_SOURCE_TYPES,
    EMAIL_MESSAGE,
    LATEST_ORDER_SQL,
    PODCAST_EPISODE_TRANSCRIPT,
)
from nexus.services.upload_session_state import (
    UPLOAD_SESSION_ATTENTION_STATES,
    UPLOAD_SESSION_DERIVED_STATE_SQL,
)

_LIVE = "('pending', 'failed', 'running')"


def _queue_code(column: str) -> str:
    """`queue_failure_code` set-wise: an uncatalogued queue code reads as a handler failure."""
    return f"""CASE WHEN {column} IS NULL THEN NULL
        WHEN {column} = ANY(CAST(:safe_failure_codes AS text[])) THEN {column}
        ELSE 'E_WORKER_HANDLER_FAILED' END"""


_CTE = f"""
WITH visible_media AS (
    {visible_media_ids_cte_sql()}
), metadata_jobs AS (
    SELECT DISTINCT ON (operations.media_id) operations.*,
        min(created_at) OVER by_media AS first_created_at,
        count(*) FILTER (WHERE is_unfinished) OVER by_media AS unfinished_count,
        max(lifecycle_updated_at) OVER by_media AS latest_updated_at
    FROM ({metadata_operations_sql()}) operations
    JOIN visible_media vm ON vm.media_id = operations.media_id
    WINDOW by_media AS (PARTITION BY operations.media_id)
    ORDER BY operations.media_id, created_at DESC, job_id DESC
), acquisitions AS (
    SELECT media_id, min(COALESCE(finished_at, created_at)) AS arrived_at
    FROM media_source_attempts
    WHERE created_by_user_id = :viewer_id AND status = 'succeeded'
      AND source_type <> :transcript_source_type
    GROUP BY media_id
), index_jobs AS (
    SELECT DISTINCT ON (payload->>'media_id', payload->'revision') job.*
    FROM background_jobs job JOIN visible_media vm ON vm.media_id::text = payload->>'media_id'
    WHERE kind = 'media_content_reindex_job'
    ORDER BY payload->>'media_id', payload->'revision', created_at DESC, id DESC
), live_jobs AS (
    SELECT payload->>'media_id' AS media_id,
        count(*) FILTER (WHERE status IN {_LIVE}) AS active_count,
        max(updated_at) AS updated_at
    FROM background_jobs job JOIN visible_media vm ON vm.media_id::text = payload->>'media_id'
    WHERE kind IN ('ingest_media_source', 'media_content_reindex_job', 'enrich_metadata')
      AND status IN ('pending', 'failed', 'running', 'held')
    GROUP BY payload->>'media_id'
), media_work AS (
    SELECT m.id AS media_id, m.kind AS media_kind, m.title, m.requested_url,
        m.processing_status::text AS processing_status, m.updated_at AS media_updated_at,
        rp.source_issues, COALESCE(jsonb_array_length(rp.source_issues), 0) AS source_issue_count,
        msa.id AS attempt_id, msa.status AS attempt_status, msa.error_code AS attempt_error_code,
        (msa.id IS NOT NULL OR metadata_latest.job_id IS NOT NULL) AS has_import_lineage,
        msa.created_at AS attempt_created_at, msa.finished_at AS attempt_finished_at,
        msa.updated_at AS attempt_updated_at, msa.progress_updated_at,
        acquisition.arrived_at,
        CASE WHEN msa.source_type = ANY(CAST(:counted_source_types AS text[]))
            THEN COALESCE(msa.processing_stage, 'Validate') ELSE 'SourceProcessing' END
            AS source_stage,
        source_job.id AS source_job_id, source_job.status AS source_job_status,
        source_job.available_at AS source_job_available_at,
        source_job.finished_at AS source_job_finished_at,
        source_job.updated_at AS source_job_updated_at,
        source_job.error_code AS source_job_error_code,
        cis.status AS index_status, cis.revision AS index_revision,
        COALESCE(cis.lexical_revision = cis.revision, FALSE) AS text_search_ready,
        cis.updated_at AS index_updated_at,
        index_job.id AS index_job_id, index_job.status AS index_job_status,
        index_job.available_at AS index_job_available_at,
        index_job.finished_at AS index_job_finished_at,
        index_job.updated_at AS index_job_updated_at,
        index_job.error_code AS index_job_error_code,
        metadata_latest.needs_attention AS metadata_needs_attention,
        metadata_latest.failure_code AS metadata_failure_code,
        metadata_latest.job_id AS metadata_job_id,
        metadata_latest.status AS metadata_job_status,
        metadata_latest.available_at AS metadata_job_available_at,
        COALESCE(metadata_latest.completed_at, metadata_latest.updated_at) AS metadata_failed_at,
        metadata_latest.first_created_at AS metadata_accepted_at,
        COALESCE(metadata_latest.unfinished_count, 0) AS metadata_unfinished_count,
        metadata_latest.latest_updated_at AS metadata_updated_at,
        COALESCE(live_jobs.active_count, 0) AS active_job_count,
        live_jobs.updated_at AS live_jobs_updated_at,
        capacity.job_id AS capacity_job_id
    FROM media m
    JOIN visible_media vm ON vm.media_id = m.id
    LEFT JOIN reader_publications rp ON rp.media_id = m.id
    LEFT JOIN LATERAL (
        SELECT * FROM media_source_attempts WHERE media_id = m.id
        ORDER BY {LATEST_ORDER_SQL} LIMIT 1
    ) msa ON TRUE
    LEFT JOIN acquisitions acquisition ON acquisition.media_id = m.id
    LEFT JOIN background_jobs source_job ON source_job.id = msa.job_id
    LEFT JOIN content_index_states cis ON cis.owner_kind = 'media' AND cis.owner_id = m.id
    LEFT JOIN index_jobs index_job ON index_job.payload->>'media_id' = m.id::text
        AND index_job.payload->'revision' = COALESCE(to_jsonb(cis.revision), 'null'::jsonb)
    LEFT JOIN metadata_jobs metadata_latest ON metadata_latest.media_id = m.id
    LEFT JOIN live_jobs ON live_jobs.media_id = m.id::text
    LEFT JOIN background_job_capacity_leases capacity ON capacity.resource_class = 'Heavy'
), media_classified AS (
    SELECT media_work.*,
        CASE WHEN attempt_id IS NULL THEN NULL
            WHEN attempt_status <> 'succeeded' AND source_job_status IN ('dead', 'held')
                THEN 'NeedsAttention'
            WHEN attempt_status = 'failed'
                AND (source_job_status IS NULL OR source_job_status NOT IN {_LIVE})
                THEN 'NeedsAttention'
            WHEN attempt_status <> 'succeeded' THEN 'Active'
            ELSE 'Complete' END AS source_classification,
        CASE WHEN index_revision IS NULL OR processing_status <> 'ready_for_reading' THEN NULL
            WHEN index_status IN ('no_text', 'ocr_required')
                OR (index_status = 'ready' AND text_search_ready) THEN 'Complete'
            WHEN index_job_status IN ('dead', 'held') THEN 'NeedsAttention'
            WHEN index_status IN ('pending', 'indexing') OR index_job_status IN {_LIVE}
                THEN 'Active'
            ELSE 'Complete' END AS search_classification,
        CASE WHEN metadata_needs_attention THEN 'NeedsAttention'
            WHEN metadata_unfinished_count > 0 THEN 'Active'
            ELSE 'Complete' END AS metadata_classification
    FROM media_work
), import_media AS (
    SELECT * FROM media_classified WHERE has_import_lineage
), upload_sessions AS (
    SELECT id AS session_id, kind AS upload_kind, filename,
        input_origin->>'kind' AS origin_kind, input_origin->>'source_url' AS capture_url,
        input_origin->'source_binding'->'target'->>'media_id' AS target_media_id,
        input_origin->'source_binding'->'target'->>'expected_source_attempt_id' AS target_attempt_id,
        published_media_id, created_at AS session_created_at,
        updated_at AS session_updated_at, verification_error_code, verification_failed_at,
        upload_url_expires_at, {UPLOAD_SESSION_DERIVED_STATE_SQL} AS derived_state
    FROM media_upload_sessions WHERE created_by_user_id = :viewer_id
), targeted_sessions AS (
    SELECT s.* FROM upload_sessions s
    JOIN media m ON m.id::text = s.target_media_id
    JOIN media_work w ON w.media_id = m.id AND w.attempt_id::text = s.target_attempt_id
    WHERE s.target_media_id IS NOT NULL AND s.derived_state <> 'Published'
), latest_targeted_sessions AS (
    SELECT DISTINCT ON (target_media_id) * FROM targeted_sessions
    ORDER BY target_media_id, session_created_at DESC, session_id DESC
), import_refs AS (
    SELECT 'upload:' || session_id::text AS ref_key, session_id,
        published_media_id AS media_id, upload_kind, filename, origin_kind, capture_url,
        derived_state, session_created_at, session_updated_at, verification_error_code,
        verification_failed_at, upload_url_expires_at
    FROM upload_sessions WHERE origin_kind IN ('LocalFile','JarvisAttachment')
        OR (derived_state <> 'Published' AND target_media_id IS NULL)
    UNION ALL
    SELECT 'media:' || media_id::text, NULL, media_id, NULL, NULL, NULL, NULL, NULL, NULL,
        NULL, NULL, NULL, NULL
    FROM import_media w
    WHERE NOT EXISTS (SELECT 1 FROM upload_sessions s WHERE s.published_media_id = w.media_id
        AND s.origin_kind IN ('LocalFile','JarvisAttachment'))
), import_work AS (
    SELECT r.ref_key, r.session_id, r.media_id, r.derived_state, r.origin_kind,
        pending.derived_state AS pending_state, w.requested_url,
        (SELECT original.source_type FROM media_source_attempts original WHERE original.media_id = w.media_id
            ORDER BY original.attempt_no LIMIT 1) = 'generic_web_url' AS is_ordinary_url,
        COALESCE(w.title, r.filename) AS title, r.filename AS original_filename,
        COALESCE(r.capture_url, w.requested_url) AS pointer_url,
        r.session_updated_at, w.arrived_at, w.media_updated_at,
        w.attempt_id, w.attempt_status, w.progress_updated_at,
        w.metadata_job_id, w.metadata_job_status, w.metadata_job_available_at,
        dismissal.through AS dismissed_through,
        COALESCE(w.media_kind, r.upload_kind) AS media_kind,
        CASE WHEN pending.session_id IS NOT NULL THEN
                CASE WHEN pending.derived_state = 'AwaitingBytes' THEN 'Active' ELSE 'NeedsAttention' END
            WHEN w.media_id IS NOT NULL THEN w.source_classification
            WHEN r.derived_state = ANY(CAST(:attention_states AS text[])) THEN 'NeedsAttention'
            ELSE 'Active' END AS source_classification,
        CASE WHEN pending.session_id IS NOT NULL THEN
                CASE WHEN pending.derived_state = 'VerificationFailed' THEN 'Validate' ELSE 'Upload' END
            WHEN w.media_id IS NOT NULL THEN w.source_stage
            WHEN r.derived_state = 'VerificationFailed' THEN 'Validate'
            ELSE 'Upload' END AS source_stage,
        CASE WHEN pending.derived_state = 'VerificationFailed' THEN pending.verification_error_code
            WHEN pending.derived_state = 'CapabilityExpired' THEN 'E_UPLOAD_CAPABILITY_EXPIRED'
            WHEN pending.session_id IS NOT NULL THEN NULL
            WHEN w.media_id IS NOT NULL THEN
                CASE WHEN w.attempt_status = 'failed' THEN w.attempt_error_code
                    ELSE {_queue_code("w.source_job_error_code")} END
            WHEN r.derived_state = 'VerificationFailed' THEN r.verification_error_code
            WHEN r.derived_state = 'CapabilityExpired' THEN 'E_UPLOAD_CAPABILITY_EXPIRED'
            END AS source_failure_code,
        CASE WHEN pending.session_id IS NOT NULL THEN
                CASE pending.derived_state WHEN 'VerificationFailed' THEN pending.verification_failed_at
                    WHEN 'CapabilityExpired' THEN pending.upload_url_expires_at END
            WHEN w.media_id IS NULL THEN
                CASE r.derived_state WHEN 'VerificationFailed' THEN r.verification_failed_at
                    WHEN 'CapabilityExpired' THEN r.upload_url_expires_at END
            WHEN w.source_job_status IN ('dead', 'held')
                THEN COALESCE(w.source_job_finished_at, w.source_job_updated_at)
            ELSE COALESCE(w.attempt_finished_at, w.attempt_updated_at) END AS source_failed_at,
        CASE WHEN w.media_id IS NULL THEN r.session_created_at
            ELSE COALESCE(w.attempt_created_at, w.metadata_accepted_at) END AS accepted_at,
        COALESCE(w.text_search_ready, FALSE) AS text_search_ready,
        w.search_classification, {_queue_code("w.index_job_error_code")} AS search_failure_code,
        COALESCE(w.index_job_finished_at, w.index_job_updated_at) AS search_failed_at,
        w.metadata_classification, w.metadata_failure_code, w.metadata_failed_at,
        GREATEST(pending.session_updated_at, r.session_updated_at, w.media_updated_at, w.attempt_updated_at,
            w.source_job_updated_at, w.index_updated_at, w.index_job_updated_at,
            w.metadata_updated_at, w.live_jobs_updated_at) AS updated_at,
        COALESCE(w.source_issue_count, 0) AS source_issue_count, w.source_issues,
        w.source_job_id, w.source_job_status, w.source_job_available_at, w.index_job_id,
        w.index_job_status, w.index_job_available_at, w.capacity_job_id, now() AS database_now
    FROM import_refs r LEFT JOIN import_media w ON w.media_id = r.media_id
    LEFT JOIN import_dismissals dismissal
        ON dismissal.user_id = :viewer_id AND dismissal.media_id = r.media_id
    LEFT JOIN latest_targeted_sessions pending ON pending.target_media_id = r.media_id::text
    WHERE r.derived_state IS DISTINCT FROM 'Published' OR w.media_id IS NOT NULL
), obligations AS (
    SELECT ref_key, 'source' AS key, source_classification AS classification,
        source_stage AS stage, source_failure_code AS failure_code, source_failed_at AS failed_at,
        accepted_at, COALESCE(source_job_status IN {_LIVE}, FALSE) AS has_live_job,
        pending_state IS NOT NULL AS is_capture_slot
    FROM import_work WHERE source_classification IN ('Active', 'NeedsAttention')
    UNION ALL
    SELECT ref_key, 'search', search_classification, 'Index', search_failure_code,
        search_failed_at, accepted_at, COALESCE(index_job_status IN {_LIVE}, FALSE), FALSE
    FROM import_work WHERE search_classification IN ('Active', 'NeedsAttention')
    UNION ALL
    SELECT ref_key, 'metadata', metadata_classification, 'Metadata', metadata_failure_code,
        metadata_failed_at, accepted_at, TRUE, FALSE
    FROM import_work WHERE metadata_classification IN ('Active', 'NeedsAttention')
), speaking AS (
    SELECT DISTINCT ON (o.ref_key) o.ref_key, o.key, o.classification,
        max(o.failed_at) FILTER (WHERE o.classification = 'NeedsAttention') OVER (PARTITION BY o.ref_key)
            AS raised_failed_at
    FROM obligations o JOIN import_work i ON i.ref_key = o.ref_key
    WHERE o.classification = 'Active' OR i.dismissed_through IS NULL OR o.failed_at > i.dismissed_through
    ORDER BY o.ref_key, (o.classification = 'NeedsAttention') DESC, array_position(ARRAY{list(STAGES)!r}::text[], o.stage),
        COALESCE(o.failed_at, o.accepted_at), o.key
), imports AS (
    SELECT i.*, COALESCE(speaking.classification, 'Complete') AS classification,
        speaking.key AS primary_key, speaking.raised_failed_at
    FROM import_work i LEFT JOIN speaking ON speaking.ref_key = i.ref_key
)"""


def _params(viewer_id: UUID) -> dict[str, object]:
    return {
        "viewer_id": viewer_id,
        "counted_source_types": sorted(COUNTED_PROGRESS_SOURCE_TYPES),
        "safe_failure_codes": sorted(SAFE_FAILURE_CODES),
        "attention_states": list(UPLOAD_SESSION_ATTENTION_STATES),
        "transcript_source_type": PODCAST_EPISODE_TRANSCRIPT,
    }


def dismiss_imports(
    db: Session, *, viewer_id: UUID, dismissals: Sequence[tuple[ParsedImportRef, datetime]]
) -> None:
    def apply() -> None:
        db.execute(
            text(f"""{_CTE}
                INSERT INTO import_dismissals (user_id, media_id, through)
                SELECT :viewer_id, i.media_id, max(least(request.through, i.raised_failed_at))
                FROM imports i
                JOIN unnest(CAST(:refs AS text[]), CAST(:times AS timestamptz[]))
                    AS request(ref, through) ON request.ref = i.ref_key
                WHERE i.media_id IS NOT NULL AND i.raised_failed_at IS NOT NULL
                    AND (i.dismissed_through IS NULL OR request.through > i.dismissed_through)
                GROUP BY i.media_id ORDER BY i.media_id
                ON CONFLICT (user_id, media_id) DO UPDATE SET through = EXCLUDED.through"""),
            {
                **_params(viewer_id),
                "refs": [format_import_ref(ref) for ref, _ in dismissals],
                "times": [through for _, through in dismissals],
            },
        )

    retry_serializable(db, "dismiss_imports", apply)


def read_import_summary(db: Session, *, viewer_id: UUID) -> ImportSummary:
    """Counts and one digest over the register's facts, without job lease churn."""
    batches = [batch.model_dump(mode="json") for batch in opml.unsettled_imports(db, viewer_id)]
    row = (
        db.execute(
            text(f"""{_CTE}
            SELECT now() AS observed_at,
                count(*) FILTER (WHERE classification = 'NeedsAttention')::integer
                    AS needs_attention_count,
                count(*) FILTER (WHERE classification = 'Active')::integer AS active_count,
                (EXISTS (SELECT 1 FROM import_media WHERE active_job_count > 0)
                    OR EXISTS (SELECT 1 FROM obligations
                       WHERE classification = 'Active' AND NOT has_live_job AND NOT is_capture_slot)
                    OR EXISTS (SELECT 1 FROM targeted_sessions WHERE derived_state = 'AwaitingBytes'))
                    AS work_in_flight,
                md5(COALESCE((SELECT string_agg(jsonb_build_array(
                    ref_key, classification, primary_key,
                    source_classification, source_stage, source_failure_code,
                    search_classification, 'Index', search_failure_code,
                    metadata_classification, 'Metadata', metadata_failure_code,
                    attempt_id, attempt_status, progress_updated_at,
                    source_job_id, source_job_status, source_job_available_at,
                    index_job_id, index_job_status, index_job_available_at,
                    metadata_job_id, metadata_job_status, metadata_job_available_at,
                    arrived_at, text_search_ready, source_issue_count,
                    dismissed_through, raised_failed_at, media_updated_at,
                    session_id, session_updated_at,
                    (SELECT jsonb_agg(jsonb_build_array(s.session_id, s.derived_state,
                        s.session_updated_at, s.verification_error_code, s.upload_url_expires_at)
                        ORDER BY s.session_id)
                     FROM targeted_sessions s WHERE s.target_media_id = imports.media_id::text)
                )::text, '' ORDER BY ref_key) FROM imports), '')
                || COALESCE((SELECT string_agg(jsonb_build_array(
                    batch->'id', batch->'state', batch->'attempt_version',
                    batch->'admitted_count', batch->'remaining_count', batch->'failed_count'
                )::text, '' ORDER BY batch->>'id')
                FROM jsonb_array_elements(CAST(:batches AS jsonb)) batch), '')) AS digest
            FROM imports"""),
            {**_params(viewer_id), "batches": json.dumps(batches)},
        )
        .mappings()
        .one()
    )
    return ImportSummary.model_validate(dict(row))


def read_import_index(db: Session, *, viewer_id: UUID, arrived_from: datetime) -> ImportIndex:
    """All unsettled work and arrivals since the reader's fixed cutoff."""
    rows = (
        db.execute(
            text(f"""{_CTE}
            SELECT i.* FROM imports i
            WHERE i.classification <> 'Complete' OR i.arrived_at >= :arrived_from
            ORDER BY CASE i.classification WHEN 'NeedsAttention' THEN 0 WHEN 'Active' THEN 1 ELSE 2 END,
                CASE i.classification WHEN 'NeedsAttention' THEN i.raised_failed_at
                    WHEN 'Active' THEN i.accepted_at ELSE i.arrived_at END DESC,
                i.ref_key"""),
            _params(viewer_id) | {"arrived_from": arrived_from},
        )
        .mappings()
        .all()
    )
    media = _hydrate(db, viewer_id, [row for row in rows if row["classification"] != "Complete"])
    return ImportIndex(
        items=[
            ImportArrival(
                ref=row["ref_key"],
                media_id=row["media_id"],
                title=row["title"],
                media_kind=MediaKind(row["media_kind"]),
                arrived_at=row["arrived_at"],
                classification="Complete",
            )
            if row["classification"] == "Complete"
            else _item(row, media)
            for row in rows
        ],
        batches=opml.unsettled_imports(db, viewer_id),
    )


def read_recent_imports(db: Session, *, viewer_id: UUID) -> CollectionIndex[ImportItem]:
    """Five most recently accepted acquisitions owned by the viewer."""
    rows = (
        db.execute(
            text(f"""{_CTE}
            SELECT i.* FROM imports i WHERE i.session_id IS NOT NULL OR EXISTS (
                SELECT 1 FROM media_source_attempts a
                WHERE a.media_id = i.media_id AND a.created_by_user_id = :viewer_id
                  AND a.source_type <> :transcript_source_type
            ) OR EXISTS (
                SELECT 1 FROM media_source_supersessions s
                WHERE s.media_id = i.media_id AND s.created_by_user_id = :viewer_id
            ) ORDER BY i.accepted_at DESC, i.ref_key LIMIT 5"""),
            _params(viewer_id),
        )
        .mappings()
        .all()
    )
    media = _hydrate(db, viewer_id, rows)
    return CollectionIndex(items=[_item(row, media) for row in rows])


def _import_row(db: Session, viewer_id: UUID, ref: ParsedImportRef) -> RowMapping:
    row = (
        db.execute(
            text(f"{_CTE} SELECT * FROM imports WHERE ref_key = :ref"),
            {**_params(viewer_id), "ref": format_import_ref(ref)},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise NotFoundError(ApiErrorCode.E_IMPORT_NOT_FOUND, "Import not found")
    return row


def read_import_detail(db: Session, *, viewer_id: UUID, ref: ParsedImportRef) -> ImportDetail:
    """Current source/search state with visible one-hop article/thread relations."""
    row = _import_row(db, viewer_id, ref)
    related = (
        db.execute(
            text(f"""{_CTE}
            SELECT imports.*, related.relation
            FROM imports JOIN (
                SELECT DISTINCT article_media_id AS media_id, 'article' AS relation
                FROM x_article_inspections WHERE thread_media_id = :media_id
                UNION
                SELECT DISTINCT thread_media_id AS media_id, 'thread' AS relation
                FROM x_article_inspections WHERE article_media_id = :media_id
            ) related ON related.media_id = imports.media_id
            WHERE imports.media_id <> :media_id ORDER BY imports.ref_key
        """),
            {**_params(viewer_id), "media_id": row["media_id"]},
        )
        .mappings()
        .all()
    )
    hydrated = _hydrate(db, viewer_id, [row, *related])
    pending = (
        db.execute(
            text(f"""{_CTE} SELECT session_id, derived_state AS state,
            session_created_at AS accepted_at, upload_url_expires_at AS expires_at,
            CASE WHEN derived_state = 'VerificationFailed' THEN verification_error_code
                WHEN derived_state = 'CapabilityExpired' THEN 'E_UPLOAD_CAPABILITY_EXPIRED'
                ELSE NULL END AS failure_code
            FROM targeted_sessions WHERE target_media_id = CAST(:media_id AS text)
            ORDER BY session_created_at DESC, session_id DESC"""),
            {**_params(viewer_id), "media_id": row["media_id"]},
        )
        .mappings()
        .all()
    )
    requested_url = row["requested_url"] if row["is_ordinary_url"] else None
    original_source = None
    if requested_url is not None:
        parsed = urlsplit(requested_url)
        original_source = OriginalSource(
            source_url=requested_url, source_label=f"{parsed.hostname}{parsed.path}"
        )
    email_source = None
    if row["media_id"] is not None:
        original_attempt = (
            db.execute(
                text("""SELECT source_type, created_by_user_id, source_payload
                FROM media_source_attempts WHERE media_id = :media_id
                ORDER BY attempt_no LIMIT 1"""),
                {"media_id": row["media_id"]},
            )
            .mappings()
            .one_or_none()
        )
        if (
            original_attempt is not None
            and original_attempt["source_type"] == EMAIL_MESSAGE
            and original_attempt["created_by_user_id"] == viewer_id
        ):
            # justify-defect: email admission owns this stored closed JSON contract.
            email_source = EmailSourcePayload.model_validate_json(
                json.dumps(original_attempt["source_payload"])
            ).provenance
    return ImportDetail(
        pending_captures=[PendingCapture.model_validate(dict(item)) for item in pending],
        original_source=original_source,
        email_source=email_source,
        item=_item(row, hydrated),
        source_issues=SOURCE_ISSUES.validate_python(row["source_issues"] or []),
        related_imports=[
            RelatedImport(relation=item["relation"], item=_item(item, hydrated)) for item in related
        ],
    )


def read_media_source_obligations(
    db: Session, *, viewer_id: UUID, media_ids: Sequence[UUID]
) -> dict[UUID, tuple[UUID, ImportObligation]]:
    """current unresolved source work and its attempt, in the caller's snapshot.

    read permission suffices; physical holdings and the Recent list's ownership
    filter do not control source feedback. recovery still uses the owner's policy.
    """
    if not media_ids:
        return {}
    rows = (
        db.execute(
            text(f"""{_CTE}
                SELECT i.*, w.attempt_id AS source_attempt_id
                FROM import_work i JOIN media_work w ON w.media_id = i.media_id
                WHERE i.media_id = ANY(:media_ids) AND w.attempt_id IS NOT NULL
                  AND i.source_classification IN ('Active', 'NeedsAttention')"""),
            {**_params(viewer_id), "media_ids": list(media_ids)},
        )
        .mappings()
        .all()
    )
    hydrated = _hydrate(db, viewer_id, rows)
    result = {}
    for row in rows:
        facts, progress = hydrated[row["media_id"]]
        obligation = _obligation(row, "source", facts, progress)
        assert obligation is not None
        result[row["media_id"]] = (row["source_attempt_id"], obligation)
    return result


def read_import_history(db: Session, *, viewer_id: UUID, ref: ParsedImportRef) -> ImportHistory:
    """The complete account-visible dossier."""
    row = _import_row(db, viewer_id, ref)
    return ImportHistory(
        entries=read_history(
            db,
            viewer_id=viewer_id,
            session_id=row["session_id"],
            media_id=row["media_id"],
        )
    )


def _hydrate(
    db: Session, viewer_id: UUID, rows: Sequence[RowMapping]
) -> dict[UUID, tuple[MediaFacts, SourceProgress | None]]:
    """Each linked media's owner facts and in-flight source progress."""
    facts = media_facts(
        db, viewer_id=viewer_id, media_ids=[row["media_id"] for row in rows if row["media_id"]]
    )
    progress = load_source_progress(db, tuple(facts))
    return {media_id: (fact, progress.get(media_id)) for media_id, fact in facts.items()}


def _waiting(row: RowMapping, job: str) -> WaitingReason | None:
    if row[f"{job}_id"] is None or row[f"{job}_status"] not in ("pending", "failed"):
        return None
    if row[f"{job}_available_at"] > row["database_now"]:
        return "RetryBackoff"
    if row["capacity_job_id"] not in (None, row[f"{job}_id"]):
        return "Capacity"
    return "Queue"


def _obligation(
    row: RowMapping, key: str, facts: MediaFacts | None, progress: SourceProgress | None
) -> ImportObligation | None:
    """The source or search obligation; an unpublished upload (no media) answers for itself."""
    classification = row[f"{key}_classification"]
    if classification is None:
        return None
    job = "source_job" if key == "source" else "index_job"
    active = classification == "Active"
    code = row[f"{key}_failure_code"] if classification == "NeedsAttention" else None
    if key == "source" and row["pending_state"] is not None:
        offer = None
        restriction = None
        waiting = "AwaitingUploadConfirmation" if active else None
        status = "Queued" if active else None
    elif facts is None:
        rejected = row["derived_state"] == "VerificationFailed"
        offer = None if rejected or row["origin_kind"] != "LocalFile" else RetryUploadOffer()
        restriction = "UploadRejected" if rejected else None
        waiting = "AwaitingUploadConfirmation" if active else None
        status = "Queued" if active else None
    else:
        recovery = facts.source if key == "source" else facts.search
        offer = None if isinstance(recovery, str) else recovery
        restriction = recovery if isinstance(recovery, str) else None
        waiting = _waiting(row, job) if active else None
        status = (
            None if not active else "Processing" if row[f"{job}_status"] == "running" else "Queued"
        )
    return ImportObligation(
        classification=classification,
        stage=row["source_stage"] if key == "source" else "Index",
        status=status,
        waiting_reason=waiting,
        progress=progress if active and key == "source" and row["pending_state"] is None else None,
        next_retry_at=row[f"{job}_available_at"] if waiting == "RetryBackoff" else None,
        failure_code=None if code is None else assume_safe_failure_code(code),
        recovery=offer,
        unavailable_reason=restriction,
    )


def _item(
    row: RowMapping,
    media: dict[UUID, tuple[MediaFacts, SourceProgress | None]],
) -> ImportItem:
    facts, progress = media.get(row["media_id"], (None, None))
    # justify-defect: a visible linked media always has the owner's summary in this snapshot.
    assert row["media_id"] is None or facts is not None
    pointer = row["original_filename"]
    if row["pointer_url"] is not None:
        parsed = urlsplit(row["pointer_url"])
        pointer = f"{parsed.hostname}{parsed.path}"
    return ImportItem(
        ref=row["ref_key"],
        media_id=row["media_id"],
        title=row["title"],
        original_filename=row["original_filename"],
        media_kind=MediaKind(row["media_kind"]),
        summary=None if facts is None else facts.summary,
        pointer=pointer,
        arrived_at=row["arrived_at"],
        dismissal=None
        if row["media_id"] is None or row["raised_failed_at"] is None
        else ImportDismissal(through=row["raised_failed_at"]),
        dismissed=[
            key
            for key in ("source", "search", "metadata")
            if row[f"{key}_classification"] == "NeedsAttention"
            and row["dismissed_through"] is not None
            and row[f"{key}_failed_at"] <= row["dismissed_through"]
        ],
        can_read=facts is not None and facts.can_read,
        can_play=facts is not None and facts.can_play,
        text_search_ready=row["text_search_ready"],
        classification=row["classification"],
        primary=row["primary_key"],
        accepted_at=row["accepted_at"],
        updated_at=row["updated_at"],
        obligations=ImportObligations(
            source=_obligation(row, "source", facts, progress),
            search=_obligation(row, "search", facts, progress),
            metadata=None if facts is None else facts.metadata,
        ),
        source_issue_count=row["source_issue_count"],
    )
