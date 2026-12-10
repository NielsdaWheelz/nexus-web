"""Reader routes: document, deep-link targets, map, state, file.

The document response prepares its complete JSON in a temporary file before
headers, releasing its snapshot and model before bounded body transfer.
"""

import gzip
import tempfile
from collections.abc import Callable
from io import BufferedIOBase
from uuid import UUID

from anyio import to_thread
from fastapi import APIRouter, Request, Response
from sqlalchemy.orm import Session
from starlette.types import Receive, Scope, Send

from nexus.auth.middleware import ViewerDep
from nexus.db.session import (
    DbSession,
    RepeatableReadDbSession,
    get_repeatable_read_db,
    get_session_factory,
)
from nexus.errors import ApiErrorCode, InvalidRequestError
from nexus.responses import Data
from nexus.schemas.reader import (
    CursorWrite,
    MediaFileOut,
    ReaderCursorSnapshot,
)
from nexus.schemas.reader_document import ReaderDocumentResponseOut
from nexus.schemas.reader_document_map import ReaderApparatusDetailOut, ReaderDocumentMapOut
from nexus.services import (
    media_file_access,
    reader_apparatus,
    reader_document,
    reader_document_map,
)
from nexus.services.consumption import state

router = APIRouter(tags=["media"])
_WRITE_CHUNK_BYTES = 64 * 1024


class _ReaderJsonResponse(Response):
    """Own preparation and file transfer; worker calls finish before cancellation propagates."""

    def __init__(self, write: Callable[[Session, BufferedIOBase], None]) -> None:
        super().__init__()
        self.write = write

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        with tempfile.TemporaryFile() as output:

            def prepare() -> int:
                with (
                    get_session_factory()() as db,
                    gzip.GzipFile(fileobj=output, mode="wb", compresslevel=1) as staged,
                ):
                    self.write(get_repeatable_read_db(db), staged)
                    size_bytes = staged.tell()
                output.seek(0)
                return size_bytes

            size_bytes = await to_thread.run_sync(prepare)
            response = Response(
                media_type="application/json", headers={"Content-Length": str(size_bytes)}
            )
            await send(
                {
                    "type": "http.response.start",
                    "status": response.status_code,
                    "headers": response.raw_headers,
                }
            )
            with gzip.GzipFile(fileobj=output, mode="rb") as staged:
                while chunk := await to_thread.run_sync(staged.read, _WRITE_CHUNK_BYTES):
                    await send({"type": "http.response.body", "body": chunk, "more_body": True})
            await send({"type": "http.response.body", "body": b"", "more_body": False})


@router.get("/media/{media_id}/reader", response_model=ReaderDocumentResponseOut)
def get_reader_document(
    media_id: UUID,
    viewer: ViewerDep,
) -> Response:
    """The whole publication the reader mounts, from one snapshot."""

    return _ReaderJsonResponse(
        lambda db, output: reader_document.write_hosted_reader(
            db, viewer.user_id, media_id, output.write
        )
    )


@router.get("/media/{media_id}/document-map", response_model=Data[ReaderDocumentMapOut])
def get_reader_document_map(
    request: Request,
    media_id: UUID,
    viewer: ViewerDep,
) -> Response:
    unsupported_params = sorted(request.query_params)
    if unsupported_params:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_REQUEST,
            f"Unsupported Document Map params: {', '.join(unsupported_params)}",
        )
    return _ReaderJsonResponse(
        lambda db, output: reader_document_map.write_reader_document_map(
            db, viewer_id=viewer.user_id, media_id=media_id, output=output
        ),
    )


@router.get("/media/{media_id}/reader-notes")
def get_reader_notes(
    media_id: UUID,
    expected_identity: str,
    ids: str,
    viewer: ViewerDep,
    db: RepeatableReadDbSession,
) -> Data[list[ReaderApparatusDetailOut]]:
    """Read complete source-note targets for 1 to 32 comma-separated owner ids."""
    owners = ids.split(",")
    if not 1 <= len(owners) <= reader_apparatus.NOTE_BATCH_LIMIT:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_REQUEST,
            f"Expected 1 to {reader_apparatus.NOTE_BATCH_LIMIT} note owners",
        )
    try:
        owner_ids = [UUID(owner.strip()) for owner in owners]
    except ValueError as error:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_REQUEST, "Invalid note owner id"
        ) from error
    return Data(
        data=reader_apparatus.get_reader_notes(
            db,
            viewer_id=viewer.user_id,
            media_id=media_id,
            ids=owner_ids,
            expected_identity=expected_identity,
        )
    )


@router.get("/media/{media_id}/reader-state")
def get_reader_state(
    media_id: UUID,
    viewer: ViewerDep,
    db: RepeatableReadDbSession,
    expected_identity: str | None = None,
) -> Data[ReaderCursorSnapshot]:
    return Data(data=state.get_reader_cursor(db, viewer.user_id, media_id, expected_identity))


@router.put("/media/{media_id}/reader-state")
def put_reader_state(
    media_id: UUID, payload: CursorWrite, viewer: ViewerDep
) -> Data[ReaderCursorSnapshot]:
    return Data(data=state.put_reader_cursor(viewer.user_id, media_id, payload))


@router.get("/media/{media_id}/file")
def get_media_file(
    media_id: UUID,
    viewer: ViewerDep,
    db: DbSession,
) -> Data[MediaFileOut]:
    """A short-lived signed download URL: url and expires_at."""
    return Data(
        data=MediaFileOut.model_validate(
            media_file_access.get_signed_download_url(
                db=db, viewer_id=viewer.user_id, media_id=media_id
            )
        )
    )
