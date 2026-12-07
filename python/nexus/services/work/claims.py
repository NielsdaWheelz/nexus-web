"""Admission freezes eligibility and writing together. Acknowledgement releases the text."""

import hashlib
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiErrorCode, ConflictError
from nexus.schemas.authored import Vector
from nexus.schemas.closed import Closed
from nexus.services.work import content, reads


class Claim(Closed):
    occurrence_id: UUID
    item_id: UUID
    schedule_id: UUID
    expected_vector: Vector


class Ack(Closed):
    disposition: Literal["published", "discarded"]


def admit(db: Session, account: UUID, request: Claim, day: str) -> dict:
    fingerprint = content.digest(request.model_dump(mode="json"))
    params = {"a": account, "id": request.occurrence_id}
    old = db.execute(
        text("""SELECT digest,outcome FROM integration_work_claims
        WHERE account_id=:a AND integration='jarvis' AND occurrence_id=:id"""),
        params,
    ).one_or_none()
    if old is not None:
        if old.digest != fingerprint:
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT, "occurrence id already binds a different request"
            )
        return old.outcome
    row = reads.lookup(db, account, request.item_id, day)
    outcome = {"occurrence_id": str(request.occurrence_id), "status": "retired"}
    snapshot = None
    if (
        row is not None
        and row["vector"] == request.expected_vector
        and (
            row["kind"] == "habit"
            or (
                row["kind"] == "todo" and reads.lifecycle(row)["state"] not in ("done", "cancelled")
            )
        )
    ):
        snapshot, _ = content.project(row["body_pm_json"])
        raw = snapshot.encode()
        outcome |= {
            "status": "admitted",
            "item_id": str(request.item_id),
            "kind": row["kind"],
            "account_day": day,
            "checked": reads.checked(row) if row["kind"] == "habit" else None,
            "digest": hashlib.sha256(raw).hexdigest(),
            "byte_count": len(raw),
            "text_revision": content.digest(row["body_pm_json"]),
            "disposition": None,
        }
    db.execute(
        text("""INSERT INTO integration_work_claims
        (account_id,integration,occurrence_id,digest,outcome,snapshot)
        VALUES (:a,'jarvis',:id,:digest,cast(:outcome as jsonb),:snapshot)"""),
        {
            **params,
            "digest": fingerprint,
            "outcome": content.canonical(outcome),
            "snapshot": snapshot,
        },
    )
    db.commit()
    return outcome


def read_text(db: Session, account: UUID, occurrence: UUID, cursor: str | None) -> dict:
    scope = {"account": str(account), "occurrence": str(occurrence)}
    revisions = {"claim": str(occurrence)}  # The key binds one immutable snapshot.
    _, start = reads.position(cursor, scope, revisions)
    row = db.execute(
        text("""SELECT substring(snapshot FROM cast(:start AS integer) + 1 FOR 8192) AS part,
        char_length(snapshot) AS total FROM integration_work_claims
        WHERE account_id=:a AND integration='jarvis' AND occurrence_id=:id AND snapshot IS NOT NULL"""),
        {"a": account, "id": occurrence, "start": start},
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "no admitted claim text")
    if start > row.total:
        raise HTTPException(400, "invalid claim text position")
    part = content.chunk(row.part, 0)["text"]
    end = start + len(part)
    return {
        "start": start,
        "end": end,
        "text": part,
        "next_cursor": reads.continuation(scope, revisions, "claim", end)
        if end < row.total
        else None,
    }


def acknowledge(db: Session, account: UUID, occurrence: UUID, ack: Ack) -> dict:
    params = {"a": account, "id": occurrence}
    outcome = db.scalar(
        text("""SELECT outcome FROM integration_work_claims
        WHERE account_id=:a AND integration='jarvis' AND occurrence_id=:id FOR UPDATE"""),
        params,
    )
    if outcome is None or outcome["status"] == "retired":
        raise HTTPException(404, "no admitted claim")
    if outcome["status"] == "settled":
        if outcome["disposition"] != ack.disposition:
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT,
                "occurrence already settled with a different disposition",
            )
        return outcome
    outcome |= {"status": "settled", "disposition": ack.disposition}
    db.execute(
        text("""UPDATE integration_work_claims SET outcome=cast(:outcome as jsonb),snapshot=NULL
        WHERE account_id=:a AND integration='jarvis' AND occurrence_id=:id"""),
        {**params, "outcome": content.canonical(outcome)},
    )
    db.commit()
    return outcome
