"""Private, grant-authenticated library routes for Jarvis. Nexus owns every data access."""

from collections.abc import AsyncIterator, Iterator
from contextlib import contextmanager
from datetime import timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.exc import TimeoutError as PoolTimeout
from starlette.responses import JSONResponse

from nexus.api.search_operation import run_search_operation
from nexus.auth.bearer import parse_bearer_token
from nexus.db.retries import DatabaseBusyError, is_transient_database_error
from nexus.db.session import DbSession, RepeatableReadDbSession, open_async_session
from nexus.errors import ApiError, ApiErrorCode
from nexus.responses import Data, error_response
from nexus.schemas import jarvis_library as curation
from nexus.schemas import jarvis_library_reads as wire
from nexus.services import integration_grants, jarvis_library_reads
from nexus.services import jarvis_library_commands as commands
from nexus.services.search.policy import FOREGROUND_SEARCH_SECONDS

router = APIRouter(prefix="/integrations/jarvis/library", tags=["jarvis library"])


@contextmanager
def _library_errors() -> Iterator[None]:
    try:
        yield
    except ApiError as exc:
        if exc.code == ApiErrorCode.E_STORAGE_MISSING:
            exc.status_code = 409
        elif exc.code in (
            ApiErrorCode.E_STORAGE_ERROR,
            ApiErrorCode.E_SIGN_UPLOAD_FAILED,
            ApiErrorCode.E_APP_SEARCH_FAILED,
            ApiErrorCode.E_SEARCH_TIMEOUT,
        ):
            exc.status_code = 503
        elif exc.status_code in (400, 413):
            exc.status_code = 422
        raise
    except (DatabaseBusyError, PoolTimeout) as exc:
        raise ApiError(ApiErrorCode.E_DATABASE_BUSY, "library temporarily unavailable") from exc
    except DBAPIError as exc:
        if is_transient_database_error(exc):
            raise ApiError(ApiErrorCode.E_DATABASE_BUSY, "library temporarily unavailable") from exc
        raise


async def active_grant(request: Request) -> AsyncIterator[integration_grants.Grant]:
    # The read owns its grant through independent search and viewer snapshots. Its
    # request scope closes the transaction. An idle-pool timeout could drop this
    # lock before the standard search deadline, while the read is still running.
    with _library_errors():
        async with open_async_session() as guard:
            await guard.execute(text("SET LOCAL idle_in_transaction_session_timeout = 0"))
            token = parse_bearer_token(request.headers.get("authorization"))
            yield await guard.run_sync(
                integration_grants.resolve, token, integration_grants.LIBRARY
            )


def write_token(request: Request) -> Iterator[str | None]:
    with _library_errors():
        # The effect's own transaction resolves this token. A slow object-store
        # copy does not block revocation or carry stale authority into publication.
        yield parse_bearer_token(request.headers.get("authorization"))


WriteToken = Annotated[str | None, Depends(write_token, scope="function")]
LibraryGrant = Annotated[integration_grants.Grant, Depends(active_grant, scope="function")]


@router.get("/account")
def account(grant: LibraryGrant) -> Data[integration_grants.Grant]:
    return Data(data=grant)


@router.post("/search")
async def search(
    request: Request, body: wire.SearchRequest, grant: LibraryGrant
) -> Data[wire.ReadResult]:
    result = await run_search_operation(
        request,
        phase=body.phase,
        allowance=timedelta(seconds=FOREGROUND_SEARCH_SECONDS),
        read=lambda deadline: jarvis_library_reads.search(
            grant.account_id, body, deadline=deadline
        ),
    )
    return Data(data=result)


@router.post("/inspect")
async def inspect(
    body: wire.InspectRequest, grant: LibraryGrant, db: DbSession
) -> Data[wire.ReadResult]:
    return Data(data=await jarvis_library_reads.dispatch(db, grant.account_id, "inspect", body))


@router.post("/read")
async def read(body: wire.ReadRequest, grant: LibraryGrant, db: DbSession) -> Data[wire.ReadResult]:
    return Data(data=await jarvis_library_reads.dispatch(db, grant.account_id, "read", body))


@router.post("/document-search")
async def document_search(
    body: wire.DocumentSearchRequest, grant: LibraryGrant, db: DbSession
) -> Data[wire.ReadResult]:
    return Data(
        data=await jarvis_library_reads.dispatch(db, grant.account_id, "document-search", body)
    )


@router.post("/relations")
async def relations(
    body: wire.RelationsRequest, grant: LibraryGrant, db: DbSession
) -> Data[wire.ReadResult]:
    return Data(data=await jarvis_library_reads.dispatch(db, grant.account_id, "relations", body))


@router.post("/resolve")
async def resolve(
    body: wire.ResolveRequest, grant: LibraryGrant, db: DbSession
) -> Data[wire.ResolveResult]:
    return Data(data=await jarvis_library_reads.dispatch(db, grant.account_id, "resolve", body))


@router.post("/filing-context")
def filing_context(
    body: curation.FilingContextRequest, grant: LibraryGrant, db: RepeatableReadDbSession
) -> Data[curation.FilingContext]:
    if grant.integration != "jarvis-library-curate" and body.original_command_id is not None:
        body = body.model_copy(update={"original_command_id": None})
    return Data(data=commands.filing_context(db, grant.account_id, body))


@router.get("/imports/{ref}")
def import_status(
    ref: str,
    grant: LibraryGrant,
    db: RepeatableReadDbSession,
    source_attempt_id: UUID | None = None,
) -> Data[curation.ImportStatus]:
    return Data(data=commands.import_status(db, grant.account_id, ref, source_attempt_id))


def _answer(
    status: int, receipt: curation.Receipt, upload: curation.SignedPut | None = None
) -> JSONResponse:
    value = receipt.model_dump(mode="json")
    if isinstance(receipt.outcome, curation.Refusal):
        reason = receipt.outcome
        match reason.code:
            case "quote_ambiguous":
                code = ApiErrorCode.E_QUOTE_AMBIGUOUS
            case "quote_not_found":
                code = ApiErrorCode.E_QUOTE_NOT_FOUND
            case _:
                code = ApiErrorCode(reason.code)
        return JSONResponse(
            error_response(code, reason.message, {"receipt": value}),
            status_code=status,
        )
    if upload is not None:
        value["upload"] = upload.model_dump(mode="json")
    return JSONResponse({"data": value}, status_code=status)


@router.post("/commands", response_model=Data[curation.CommandResult])
def submit(body: curation.LibraryCommand, token: WriteToken, db: DbSession) -> JSONResponse:
    return _answer(*commands.submit(db, token, body))


@router.get("/commands/{command_id}")
def lookup(command_id: UUID, token: WriteToken, db: DbSession) -> Data[curation.Receipt]:
    return Data(data=commands.lookup(db, token, command_id))


@router.post("/commands/{command_id}/confirm", response_model=Data[curation.Receipt])
def confirm(
    command_id: UUID, body: curation.Confirm, token: WriteToken, db: DbSession
) -> JSONResponse:
    return _answer(*commands.confirm(db, token, command_id, body.generation))


@router.post("/commands/{command_id}/abort")
def abort(
    command_id: UUID, body: curation.Abort, token: WriteToken, db: DbSession
) -> Data[curation.Receipt]:
    return Data(data=commands.abort(db, token, command_id, body))
