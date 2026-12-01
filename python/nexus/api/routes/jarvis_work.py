"""The sole HTTP consumer of the jarvis work grant."""

from collections.abc import Iterator
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session
from starlette.responses import JSONResponse

from nexus.auth.bearer import parse_bearer_token
from nexus.db.retries import DatabaseBusyError, is_transient_database_error
from nexus.db.session import DbSession
from nexus.errors import ApiError, ApiErrorCode
from nexus.schemas.authored import LocalDate
from nexus.services import authored, integration_grants
from nexus.services.work import claims, commands, reads

router = APIRouter(prefix="/integrations/jarvis/work", tags=["jarvis work"])


def owner(request: Request, db: DbSession) -> Iterator[UUID]:
    try:
        yield integration_grants.resolve(
            db, parse_bearer_token(request.headers.get("authorization")), integration_grants.WORK
        ).account_id
    except (DBAPIError, DatabaseBusyError) as error:
        if is_transient_database_error(error):
            raise ApiError(ApiErrorCode.E_DATABASE_BUSY, "work temporarily unavailable") from error
        raise


Owner = Annotated[UUID, Depends(owner, scope="function")]


def _clock(db: Session, account: UUID) -> dict:
    return reads.clock(db, account, authored.lock_account(db, account))


@router.get("/items")
def items(
    account: Owner,
    db: DbSession,
    kind: Literal["todo", "habit"] | None = None,
    state: str = "open",
    date: LocalDate | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    cursor: str | None = None,
) -> dict:
    meta = _clock(db, account)
    return reads.listing(db, account, meta, kind, state, date, limit, cursor)


@router.get("/items/{item_id}")
def item(
    item_id: UUID,
    account: Owner,
    db: DbSession,
    date: LocalDate | None = None,
    cursor: str | None = None,
) -> dict:
    return reads.detail(db, account, item_id, _clock(db, account), date, cursor)


@router.post("/commands")
def command(body: commands.Command, account: Owner, db: DbSession) -> JSONResponse:
    status, outcome = commands.execute(db, account, body, _clock(db, account)["account_day"])
    return JSONResponse(outcome, status_code=status)


@router.post("/claims")
def claim(body: claims.Claim, account: Owner, db: DbSession) -> dict:
    return claims.admit(db, account, body, _clock(db, account)["account_day"])


@router.get("/claims/{occurrence_id}/text")
def claim_text(
    occurrence_id: UUID, account: Owner, db: DbSession, cursor: str | None = None
) -> dict:
    return claims.read_text(db, account, occurrence_id, cursor)


@router.post("/claims/{occurrence_id}/ack")
def ack(occurrence_id: UUID, body: claims.Ack, account: Owner, db: DbSession) -> dict:
    authored.lock_account(db, account)
    return claims.acknowledge(db, account, occurrence_id, body)
