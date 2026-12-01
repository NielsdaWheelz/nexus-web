"""The one reclaimer of objects under ``media/`` that no row names.

Writers store bytes first and commit the row that names them after, and nothing reserves
a path, so a failed commit, a superseded candidate, a reading copy or a write after a
teardown leaves an unowned object. One listing page per run, resumed by its continuation
token; an object younger than the min age (24 h) waits, so no write on its way is raced.
Runs every six hours (jobs/registry.py), so an orphan lives at most min age + 6 h.
"""

from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.config import get_settings
from nexus.db.session import get_session_factory
from nexus.jobs.queue import JobExecutionContext, RescheduleRequested
from nexus.logging import get_logger
from nexus.services.source_types import stored_artifact_path
from nexus.storage.client import get_storage_client

logger = get_logger(__name__)


def storage_orphan_sweep(
    *, payload: Mapping[str, Any], context: JobExecutionContext
) -> Mapping[str, Any] | RescheduleRequested:
    storage = get_storage_client()
    objects, token = storage.list_objects(
        "media/", continuation_token=payload.get("continuation_token")
    )
    min_age = timedelta(seconds=get_settings().storage_orphan_sweep_min_age_seconds)
    with get_session_factory()() as db:
        cutoff = db.scalar(text("SELECT now()")) - min_age
        # Device pinning is a local decision. Inactive server heads are a rebuildable
        # cache. Scope records outlive all cached editions to recheck returning devices.
        db.execute(text("DELETE FROM pin_heads WHERE last_used < now()-interval '30 days'"))
        db.execute(
            text("""DELETE FROM pin_manifests m WHERE m.created_at<:cutoff AND NOT EXISTS(
            SELECT 1 FROM pin_heads h WHERE (h.account_id,h.manifest_id)=(m.account_id,m.manifest_id))"""),
            {"cutoff": cutoff},
        )
        db.execute(
            text("DELETE FROM pin_external_objects WHERE checked_at<now()-interval '30 days'")
        )
        db.execute(
            text("""DELETE FROM pin_objects o WHERE created_at<:cutoff
            AND NOT EXISTS(SELECT 1 FROM pin_members m WHERE (m.account_id,m.digest)=(o.account_id,o.digest))
            AND NOT EXISTS(SELECT 1 FROM pin_external_objects e WHERE (e.account_id,e.digest)=(o.account_id,o.digest))"""),
            {"cutoff": cutoff},
        )
        db.commit()
        old = [path for path, modified in objects if modified < cutoff]
        owned = _owned(db, old)
    orphans = [path for path in old if path not in owned]
    for path in orphans:
        storage.delete_object(path)
    if orphans:
        logger.warning(
            "storage_orphan_sweep_reclaimed_objects",
            deleted=len(orphans),
            scanned=len(objects),
            execution_id=str(context.execution_id),
        )
    if token is not None:
        return RescheduleRequested(datetime.now(UTC), payload={"continuation_token": token})
    return {"disposition": "SweepComplete", "deleted": len(orphans), "scanned": len(objects)}


def _owned(db: Session, paths: list[str]) -> set[str]:
    """Committed media objects and permanently retained capture assets.

    Unpublished x uploads have no asset row and remain ordinary sweep candidates.
    Attempts are read by the media id in their object keys.
    """
    named = db.scalars(
        text("""
            SELECT storage_path FROM pin_objects WHERE storage_path = ANY(:paths)
            UNION SELECT storage_path FROM media_file WHERE storage_path = ANY(:paths)
            UNION SELECT storage_path FROM epub_resources WHERE storage_path = ANY(:paths)
            UNION SELECT storage_path FROM x_post_capture_assets WHERE storage_path = ANY(:paths)
        """),
        {"paths": paths},
    )
    media_ids = set()
    for path in paths:
        try:
            media_ids.add(UUID(path.split("/")[1]))
        except (IndexError, ValueError):
            continue
    payloads = db.scalars(
        text("SELECT source_payload FROM media_source_attempts WHERE media_id = ANY(:ids)"),
        {"ids": list(media_ids)},
    )
    return {*named, *filter(None, map(stored_artifact_path, payloads))}
