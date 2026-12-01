"""Account-bound integration credentials. A resolver holds the grant until transaction end."""

import hashlib
import secrets
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiError, ApiErrorCode
from nexus.schemas.closed import Closed

WORK = ("jarvis",)
LIBRARY = ("jarvis-library-read", "jarvis-library-curate")


class Grant(Closed):
    account_id: UUID
    grant_id: UUID
    integration: str


def _prefix(family: tuple[str, ...]) -> str:
    return "nx_work_" if family == WORK else "nx_lib_"


def resolve(db: Session, token: str | None, family: tuple[str, ...]) -> Grant:
    row = None
    if token and token.startswith(_prefix(family)):
        row = (
            db.execute(
                text("""SELECT account_id, id AS grant_id, integration FROM integration_grants
                WHERE integration=ANY(:family) AND token_hash=:hash AND revoked_at IS NULL
                FOR SHARE"""),
                {"family": list(family), "hash": hashlib.sha256(token.encode()).hexdigest()},
            )
            .mappings()
            .one_or_none()
        )
    if row is None:
        raise ApiError(
            ApiErrorCode.E_UNAUTHENTICATED,
            "active work grant required" if family == WORK else "active library grant required",
        )
    return Grant.model_validate(row)


def require_curator(grant: Grant) -> Grant:
    if grant.integration != "jarvis-library-curate":
        raise ApiError(ApiErrorCode.E_FORBIDDEN, "Library curation grant required")
    return grant


def mint(db: Session, account: UUID, integration: str) -> tuple[UUID, str]:
    if integration not in (*WORK, *LIBRARY):
        raise ValueError("unknown grant integration")
    token = _prefix(WORK if integration in WORK else LIBRARY) + secrets.token_urlsafe(32)
    grant = db.execute(
        text("""INSERT INTO integration_grants(account_id,integration,token_hash)
            VALUES (:account,:integration,:hash) RETURNING id"""),
        {
            "account": account,
            "integration": integration,
            "hash": hashlib.sha256(token.encode()).hexdigest(),
        },
    ).scalar_one()
    db.commit()
    return grant, token


def revoke(db: Session, account: UUID, grant: UUID, family: tuple[str, ...]) -> None:
    found = db.scalar(
        text("""UPDATE integration_grants SET revoked_at=coalesce(revoked_at,now())
            WHERE id=:grant AND account_id=:account AND integration=ANY(:family) RETURNING id"""),
        {"account": account, "grant": grant, "family": list(family)},
    )
    if found is None:
        raise ApiError(
            ApiErrorCode.E_NOT_FOUND,
            "work grant not found" if family == WORK else "library grant not found",
        )
    db.commit()
