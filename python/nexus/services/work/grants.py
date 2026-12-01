"""Each accepted request holds a shared grant lock through its last data access."""

import hashlib
import secrets
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiError, ApiErrorCode

PREFIX = "nx_work_"


def resolve(db: Session, token: str | None) -> UUID:
    account = None
    if token and token.startswith(PREFIX):
        account = db.scalar(
            text("""SELECT account_id FROM integration_grants
                WHERE integration='jarvis' AND token_hash=:hash AND revoked_at IS NULL
                FOR SHARE"""),
            {"hash": hashlib.sha256(token.encode()).hexdigest()},
        )
    if account is None:
        raise ApiError(ApiErrorCode.E_UNAUTHENTICATED, "active work grant required")
    return account


def mint(db: Session, account: UUID) -> tuple[UUID, str]:
    token = PREFIX + secrets.token_urlsafe(32)
    grant = db.execute(
        text("""INSERT INTO integration_grants(account_id,integration,token_hash)
            VALUES (:account,'jarvis',:hash) RETURNING id"""),
        {"account": account, "hash": hashlib.sha256(token.encode()).hexdigest()},
    ).scalar_one()
    db.commit()
    return grant, token


def revoke(db: Session, account: UUID, grant: UUID) -> None:
    found = db.scalar(
        text("""UPDATE integration_grants SET revoked_at=coalesce(revoked_at,now())
            WHERE id=:grant AND account_id=:account AND integration='jarvis' RETURNING id"""),
        {"account": account, "grant": grant},
    )
    if found is None:
        raise ApiError(ApiErrorCode.E_NOT_FOUND, "work grant not found")
    db.commit()
