"""Account-bound publication checks. Status reads pin indexes, never publication bodies."""

from __future__ import annotations

import time
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.db.retries import retry_serializable
from nexus.db.session import get_session_factory
from nexus.errors import ApiErrorCode, ConflictError, NotFoundError
from nexus.jobs.queue import (
    JobExecutionContext,
    RescheduleRequested,
    enqueue_job,
    lock_running_job_claim,
)
from nexus.schemas.pins import PinAnswer, PinEntry, PinHead, PinManifest, Selection
from nexus.services.pin_publication import Publication, encode
from nexus.services.pin_scope import allowed_refs


def versions(db: Session, refs: set[str], *, lock: bool = False) -> dict[str, int]:
    if lock:
        db.execute(
            text(
                "INSERT INTO pin_input_versions SELECT r,0 FROM unnest(CAST(:refs AS text[])) r ORDER BY r ON CONFLICT DO NOTHING"
            ),
            {"refs": list(refs)},
        )
    rows = db.execute(
        text(
            "SELECT ref,version FROM pin_input_versions WHERE ref=ANY(:refs) ORDER BY ref"
            + (" FOR SHARE" if lock else "")
        ),
        {"refs": list(refs)},
    )
    return dict.fromkeys(refs, 0) | {r.ref: r.version for r in rows}


def check(db: Session, viewer: UUID, entries: list[PinEntry]) -> list[PinAnswer]:
    # One snapshot decides both the incoming scope and current-head authorization.
    return retry_serializable(db, "pins.check", lambda: _check(db, viewer, entries))


def _check(db: Session, viewer: UUID, entries: list[PinEntry]) -> list[PinAnswer]:
    rows = db.execute(
        text("""SELECT h.ref,h.selection,h.manifest_id,h.inputs,h.incomplete,h.recheck_at,h.job_id,j.status AS job_status,j.finished_at,m.edition,m.overlay,m.scope
       FROM pin_heads h LEFT JOIN pin_manifests m USING(account_id,manifest_id)
       LEFT JOIN background_jobs j ON j.id=h.job_id
       WHERE h.account_id=:a AND h.ref=ANY(:refs)"""),
        {"a": viewer, "refs": [e.ref for e in entries]},
    )
    heads = {(r.ref, r.selection): r for r in rows}
    scopes = {s for e in entries if (s := e.installed_scope)} | {
        s for r in heads.values() if (s := r.scope)
    }
    dependencies = {
        r.scope: set(r.dependencies)
        for r in db.execute(
            text(
                "SELECT scope,dependencies FROM pin_scopes WHERE account_id=:a AND scope=ANY(:scopes)"
            ),
            {"a": viewer, "scopes": list(scopes)},
        )
    }
    allowed = allowed_refs(db, viewer, {e.ref for e in entries}.union(*dependencies.values()))
    vector = versions(db, {k for row in heads.values() for k in row.inputs})
    answers = []
    for entry in entries:
        row = heads.get((entry.ref, entry.selection))
        scope = dependencies.get(entry.installed_scope or "")
        verified = scope <= allowed if scope is not None and entry.ref in scope else None
        head = None
        if entry.ref not in allowed:
            status = "withdrawn"
            verified = False
        elif (
            row
            and row.manifest_id
            and not (entry.repair and row.incomplete)
            and row.scope in dependencies
            and dependencies[row.scope] <= allowed
            and row.inputs == {k: vector[k] for k in row.inputs}
            and (row.recheck_at is None or row.recheck_at > datetime.now(UTC))
        ):
            head = PinHead(
                manifest_id=row.manifest_id,
                scope=row.scope,
                edition=row.edition,
                overlay=row.overlay,
            )
            status = (
                "unchanged"
                if head.edition == entry.known_edition
                and head.overlay == entry.known_overlay
                and verified is True
                else "changed"
            )
        else:
            if not row or not row.job_id or row.job_status in (None, "succeeded", "dead", "held"):
                job_id = uuid4()
                scheduled = db.scalar(
                    text("""INSERT INTO pin_heads(account_id,ref,selection,job_id) VALUES(:a,:r,:s,:j)
                      ON CONFLICT(account_id,ref,selection) DO UPDATE SET job_id=excluded.job_id
                      WHERE pin_heads.job_id IS NOT DISTINCT FROM CAST(:before AS uuid)
                      RETURNING job_id"""),
                    {
                        "a": viewer,
                        "r": entry.ref,
                        "s": entry.selection,
                        "j": job_id,
                        "before": row.job_id if row else None,
                    },
                )
                if scheduled:
                    enqueue_job(
                        db,
                        id=job_id,
                        kind="publish_device_pin",
                        available_at=(
                            row.finished_at + timedelta(seconds=30)
                            if row and row.finished_at and row.job_status in ("dead", "held")
                            else None
                        ),
                        payload={
                            "account": str(viewer),
                            "ref": entry.ref,
                            "selection": entry.selection,
                        },
                    )
            status = "pending"
        answers.append(
            PinAnswer.model_validate(
                {
                    "ref": entry.ref,
                    "selection": entry.selection,
                    "installed_scope_allowed": verified,
                    "status": status,
                    "head": head,
                }
            )
        )
    db.execute(
        text("""UPDATE pin_heads SET last_used=now() WHERE account_id=:a AND ref=ANY(:refs)
            AND last_used<now()-interval '1 day'"""),
        {"a": viewer, "refs": [entry.ref for entry in entries]},
    )
    return answers


def publish_job(*, payload: Mapping[str, Any], context: JobExecutionContext):
    viewer = UUID(payload["account"])
    factory = get_session_factory()
    with factory() as owner:
        if not owner.scalar(
            text("SELECT pg_try_advisory_xact_lock(hashtextextended(:a,9371))"), {"a": str(viewer)}
        ):
            return RescheduleRequested(datetime.now(UTC) + timedelta(seconds=2))
        owner.execute(text("SET LOCAL idle_in_transaction_session_timeout='155s'"))
        args = {"a": viewer, "r": payload["ref"], "s": payload["selection"], "j": context.job_id}
        if not owner.scalar(
            text(
                "SELECT 1 FROM pin_heads WHERE account_id=:a AND ref=:r AND selection=:s AND job_id=:j"
            ),
            args,
        ):
            return {"status": "superseded"}
        try:
            with factory() as db:
                db.connection(execution_options={"isolation_level": "REPEATABLE READ"})
                db.execute(text("SET LOCAL idle_in_transaction_session_timeout='155s'"))
                db.execute(text("SET LOCAL statement_timeout='45s'"))
                builder = Publication(
                    db, viewer, payload["ref"], payload["selection"], time.monotonic() + 135
                )
                manifest = builder.build()
                deps = builder.scope
                if allowed_refs(db, viewer, deps) != deps:
                    raise ConflictError(
                        ApiErrorCode.E_READER_CONTENT_CHANGED, "Dependencies changed"
                    )
                inputs = builder.watch | {r for r in deps if not r.startswith("extent:")}
                inputs.update(
                    f"evidence:{viewer}:{r}" for r in deps if r.startswith(("media:", "x_capture:"))
                )
                vector = versions(db, inputs)
                # Commit staged object index and external acquisition cache before taking
                # publication locks. Unreferenced objects are sweepable after a failed CAS.
                db.commit()
            if not lock_running_job_claim(owner, context=context):
                return {"status": "superseded"}
            if (
                versions(owner, set(vector), lock=True) != vector
                or allowed_refs(owner, viewer, deps) != deps
            ):
                raise ConflictError(
                    ApiErrorCode.E_READER_CONTENT_CHANGED, "Publication inputs changed"
                )
            args.update(
                scope=manifest.scope,
                mid=manifest.manifest_id,
                body=manifest.model_dump_json(),
                deps=encode(sorted(deps)).decode(),
                v=encode(vector).decode(),
                external=builder.external,
                incomplete=any(c.coverage == "unavailable" for c in manifest.components),
            )
            owner.execute(
                text(
                    """INSERT INTO pin_scopes VALUES(:a,:scope,cast(:deps AS jsonb)) ON CONFLICT DO NOTHING"""
                ),
                args,
            )
            owner.execute(
                text(
                    """INSERT INTO pin_manifests(account_id,manifest_id,scope,body) VALUES(:a,:mid,:scope,cast(:body AS jsonb)) ON CONFLICT DO NOTHING"""
                ),
                args,
            )
            owner.execute(
                text(
                    """INSERT INTO pin_members(account_id,manifest_id,member_key,digest,byte_count,mime)
                    SELECT account_id,manifest_id,c.key,c.digest,c.byte_count,c.mime
                    FROM pin_manifests m CROSS JOIN LATERAL jsonb_to_recordset(m.body->'components')
                        AS c(key text,digest text,byte_count bigint,mime text)
                    WHERE account_id=:a AND manifest_id=:mid AND c.digest IS NOT NULL ON CONFLICT DO NOTHING"""
                ),
                args,
            )

            owner.execute(
                text("""UPDATE pin_heads SET manifest_id=:mid,incomplete=:incomplete,inputs=cast(:v AS jsonb),job_id=NULL,
                recheck_at=CASE WHEN :external THEN now()+interval '1 day' ELSE NULL END WHERE account_id=:a AND ref=:r AND selection=:s AND job_id=:j"""),
                args,
            )
            owner.commit()
        except ConflictError:
            owner.rollback()
            return RescheduleRequested(datetime.now(UTC) + timedelta(seconds=3))
        return {"status": "published"}


def authorized_member(db: Session, viewer: UUID, manifest_id: str, key: str):
    """An immutable member lookup never loads the rest of a large manifest."""
    row = db.execute(
        text("""SELECT c.byte_count,c.mime,c.digest,o.storage_path,s.dependencies
        FROM pin_members c JOIN pin_manifests m USING(account_id,manifest_id)
        JOIN pin_scopes s USING(account_id,scope) JOIN pin_objects o USING(account_id,digest)
        WHERE c.account_id=:a AND c.manifest_id=:m AND c.member_key=:k"""),
        {"a": viewer, "m": manifest_id, "k": key},
    ).one_or_none()
    if row is None or allowed_refs(db, viewer, set(row.dependencies)) != set(row.dependencies):
        raise NotFoundError()
    return row


def authorized_manifest(db: Session, viewer: UUID, manifest_id: str) -> PinManifest:
    row = db.execute(
        text("""SELECT m.body,s.dependencies FROM pin_manifests m JOIN pin_scopes s USING(account_id,scope)
       WHERE m.account_id=:a AND m.manifest_id=:id"""),
        {"a": viewer, "id": manifest_id},
    ).one_or_none()
    if row is None or allowed_refs(db, viewer, set(row.dependencies)) != set(row.dependencies):
        raise NotFoundError()
    return PinManifest.model_validate(row.body)


def current_manifest(
    db: Session, viewer: UUID, ref: str, selection: Selection, id: str
) -> PinManifest:
    manifest = authorized_manifest(db, viewer, id)
    if manifest.ref != ref or manifest.selection != selection:
        raise NotFoundError()
    current = db.scalar(
        text("SELECT manifest_id FROM pin_heads WHERE account_id=:a AND ref=:r AND selection=:s"),
        {"a": viewer, "r": ref, "s": selection},
    )
    if current != id:
        raise ConflictError(ApiErrorCode.E_READER_CONTENT_CHANGED, "Pin head changed")
    return manifest
