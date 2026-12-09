"""Authenticated authored replication; snapshot owns its session through cancellation."""

from collections.abc import Callable, Coroutine, Generator
from contextlib import contextmanager
from threading import BoundedSemaphore
from typing import Annotated, Any
from uuid import UUID

from anyio import to_thread
from fastapi import APIRouter, Depends, Header, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import StreamingResponse
from fastapi.routing import APIRoute
from pydantic import UUID4, TypeAdapter
from sqlalchemy.orm import Session

from nexus.api.ndjson import NdjsonResponse
from nexus.auth.middleware import Viewer, ViewerDep
from nexus.config import get_settings
from nexus.db.session import (
    DbSession,
    RepeatableReadDbSession,
    get_repeatable_read_db,
    get_session_factory,
)
from nexus.errors import ApiError, ApiErrorCode, ForbiddenError, InvalidRequestError
from nexus.responses import Data, ErrorEnvelope
from nexus.schemas.authored import (
    AUTHORED_FORMAT_REVISION,
    AcceptedChanges,
    DownloadChanges,
    ProvisionReplica,
    ScopeInputsPage,
    ScopeInputsRequest,
    ScopeTextPage,
    ScopeTextRequest,
    UploadChanges,
)
from nexus.schemas.note_view import NoteView
from nexus.services import authored
from nexus.services.authored import images
from nexus.services.authored import scope as search_scope
from nexus.services.authored.note_view import selected_note
from nexus.services.image_validation import (
    AUTHORED_IMAGE_FORMATS,
    MAX_AUTHORED_IMAGE_BYTES,
    MAX_AUTHORED_IMAGE_DIMENSION,
)


class AuthoredRoute(APIRoute):
    def get_route_handler(self) -> Callable[[Request], Coroutine[Any, Any, Response]]:
        handler = super().get_route_handler()

        async def validated(request: Request) -> Response:
            try:
                return await handler(request)
            except RequestValidationError as exc:
                if any(error["loc"] == ("query", "format_revision") for error in exc.errors()):
                    raise ApiError(ApiErrorCode.E_WIRE_MISMATCH, "Update nexus to sync") from exc
                if any(
                    error["type"] == "missing"
                    and str(error["loc"][-1]).lower() == "x-nexus-account"
                    for error in exc.errors()
                ):
                    raise ForbiddenError(
                        ApiErrorCode.E_FORBIDDEN, "Account binding is required"
                    ) from exc
                raise InvalidRequestError(
                    ApiErrorCode.E_INVALID_REQUEST, "Invalid authored request"
                ) from exc

        return validated


router = APIRouter(prefix="/authored", tags=["authored"], route_class=AuthoredRoute)


def authored_viewer(
    viewer: ViewerDep,
    account_id: Annotated[UUID, Header(alias="X-Nexus-Account")],
) -> Viewer:
    """An asserted local binding is a fence, never another account authority."""
    if account_id != viewer.user_id:
        raise ForbiddenError(
            ApiErrorCode.E_FORBIDDEN, "Sign in to the account saved on this device"
        )
    return viewer


AuthoredViewer = Annotated[Viewer, Depends(authored_viewer)]


_IMAGE_CONTENT = {
    mime: {"schema": {"type": "string", "format": "binary"}}
    for mime in AUTHORED_IMAGE_FORMATS.values()
}
_IMAGE_CACHE = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}


@router.put(
    "/images/{id}",
    status_code=204,
    response_class=Response,
    openapi_extra={"requestBody": {"required": True, "content": _IMAGE_CONTENT}},
    responses={status: {"model": ErrorEnvelope} for status in (409, 413, 415, 422)},
)
async def put_authored_image(
    id: UUID4, viewer: AuthoredViewer, request: Request, db: DbSession
) -> Response:
    mime = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if mime not in AUTHORED_IMAGE_FORMATS.values():
        raise ApiError(
            ApiErrorCode.E_IMAGE_FORMAT_UNSUPPORTED, "Expected a still PNG, JPEG or WebP"
        )
    original = bytearray()
    async for chunk in request.stream():
        if len(original) + len(chunk) > MAX_AUTHORED_IMAGE_BYTES:
            raise ApiError(ApiErrorCode.E_IMAGE_TOO_LARGE, "Image exceeds byte limit")
        original.extend(chunk)
    await to_thread.run_sync(images.put, db, viewer.user_id, id, bytes(original), mime)
    return Response(status_code=204, headers=_IMAGE_CACHE)


@router.get(
    "/images/{id}",
    response_class=Response,
    responses={
        200: {
            "content": _IMAGE_CONTENT,
            "headers": {
                header: {
                    "required": True,
                    "schema": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": MAX_AUTHORED_IMAGE_DIMENSION,
                    },
                }
                for header in ("X-Nexus-Image-Width", "X-Nexus-Image-Height")
            },
        },
        404: {"model": ErrorEnvelope},
    },
)
def get_authored_image(id: UUID4, viewer: AuthoredViewer, db: DbSession) -> Response:
    image = images.get(db, viewer.user_id, id)
    return Response(
        image.data,
        media_type=image.content_type,
        headers={
            **_IMAGE_CACHE,
            "ETag": f'"{image.sha256}"',
            "X-Nexus-Image-Width": str(image.width),
            "X-Nexus-Image-Height": str(image.height),
        },
    )


@router.post("/replicas")
def provision(
    request: ProvisionReplica, viewer: AuthoredViewer, db: DbSession
) -> Data[AcceptedChanges]:
    return Data(data=authored.provision(db, viewer.user_id, request))


_REPLICA_ID = TypeAdapter(UUID)


async def require_current_upload_replica(
    request: Request, viewer: AuthoredViewer, db: DbSession
) -> None:
    """Refuse retired producers before FastAPI decodes their change grammar."""
    try:
        value = await request.json()
        revision = value.get("format_revision") if isinstance(value, dict) else None
        if type(revision) is not int or revision != AUTHORED_FORMAT_REVISION:
            raise ApiError(ApiErrorCode.E_WIRE_MISMATCH, "Update nexus to sync")
        replica_id = _REPLICA_ID.validate_python(value["replica_id"])
    except (KeyError, TypeError, ValueError) as exc:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_REQUEST, "Invalid authored replica"
        ) from exc
    await to_thread.run_sync(authored.require_current_replica, db, viewer.user_id, replica_id)


@router.post("/changes", dependencies=[Depends(require_current_upload_replica)])
def upload(request: UploadChanges, viewer: AuthoredViewer, db: DbSession) -> Data[AcceptedChanges]:
    return Data(data=authored.upload(db, viewer.user_id, request))


def require_current_download_format(format_revision: Annotated[str, Query()]) -> None:
    if format_revision != str(AUTHORED_FORMAT_REVISION):
        raise ApiError(ApiErrorCode.E_WIRE_MISMATCH, "Update nexus to sync")


@router.get("/changes", dependencies=[Depends(require_current_download_format)])
def download(
    viewer: AuthoredViewer,
    db: RepeatableReadDbSession,
    after: Annotated[int, Query(ge=0, le=9223372036854775807)] = 0,
) -> Data[DownloadChanges]:
    return Data(data=authored.download(db, viewer.user_id, after))


_SCOPE_READ_PERMIT = BoundedSemaphore(1)


@contextmanager
def _scope_read_db() -> Generator[Session, None, None]:
    """One bulk hydration checkout per process, held through inline session cleanup."""
    if not _SCOPE_READ_PERMIT.acquire(timeout=get_settings().database_pool_timeout_seconds):
        raise ApiError(ApiErrorCode.E_DATABASE_BUSY, "Scope preparation is busy; retry shortly.")
    try:
        with get_session_factory()() as db:
            try:
                get_repeatable_read_db(db)
                yield db
            finally:
                db.rollback()
    finally:
        _SCOPE_READ_PERMIT.release()


@router.post("/scope-inputs")
def scope_inputs(request: ScopeInputsRequest, viewer: AuthoredViewer) -> Data[ScopeInputsPage]:
    with _scope_read_db() as db:
        return Data(data=search_scope.inputs(db, viewer.user_id, request))


@router.post("/scope-text")
def scope_text(request: ScopeTextRequest, viewer: AuthoredViewer) -> Data[ScopeTextPage]:
    with _scope_read_db() as db:
        return Data(data=search_scope.source_text(db, viewer.user_id, request))


@router.get("/note-view/{block_id}")
def note_view(
    block_id: UUID,
    viewer: AuthoredViewer,
    db: RepeatableReadDbSession,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=48)] = 24,
    continuation: Annotated[str | None, Query(max_length=16384)] = None,
) -> Data[NoteView]:
    response.headers["Cache-Control"] = "private, no-store"
    return Data(data=selected_note(db, viewer.user_id, block_id, limit, continuation))


@router.get("/snapshot")
def snapshot(viewer: AuthoredViewer) -> StreamingResponse:
    def frames() -> Generator[str, None, None]:
        with get_session_factory()() as db:
            get_repeatable_read_db(db)
            try:
                yield from authored.snapshot(db, viewer.user_id)
            finally:
                db.rollback()

    stream = frames()
    return NdjsonResponse(stream, lambda: to_thread.run_sync(stream.close))
