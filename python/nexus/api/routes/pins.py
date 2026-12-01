"""Authenticated pin negotiation and byte acquisition."""

from typing import Annotated

from fastapi import APIRouter, Header
from fastapi.responses import JSONResponse, StreamingResponse

from nexus.auth.middleware import ViewerDep
from nexus.db.session import DbSession, RepeatableReadDbSession
from nexus.errors import ApiErrorCode, NotFoundError
from nexus.responses import Data, error_response
from nexus.schemas.episode_download import EpisodeDownloadOut
from nexus.schemas.media import MediaOut
from nexus.schemas.pins import (
    CheckPins,
    Digest,
    MigrationReceipt,
    MigrationRequest,
    PinAnswers,
    PinManifest,
    PinRef,
    Selection,
)
from nexus.schemas.reader import ReaderCursorSnapshot
from nexus.schemas.reader_document import ReaderCaptureDocumentOut, ReaderDocumentResponseOut
from nexus.schemas.reader_document_map import (
    ReaderApparatusDetailOut,
    ReaderCaptureDocumentMapOut,
    ReaderDocumentMapOut,
)
from nexus.services import pins
from nexus.services.media_file_access import parse_single_byte_range
from nexus.storage.client import get_storage_client

router = APIRouter(prefix="/pins", tags=["pins"])


@router.post("/check")
def check(request: CheckPins, viewer: ViewerDep, db: DbSession) -> Data[PinAnswers]:
    rows = pins.check(db, viewer.user_id, request.entries)
    return Data(data=PinAnswers(entries=rows))


@router.get("/manifest")
def manifest(
    ref: PinRef,
    selection: Selection,
    manifest_id: Digest,
    viewer: ViewerDep,
    db: RepeatableReadDbSession,
) -> Data[PinManifest]:
    return Data(data=pins.current_manifest(db, viewer.user_id, ref, selection, manifest_id))


@router.get(
    "/component",
    response_model=None,
    responses={
        200: {
            "description": "A manifest member, with its declared MIME type. Episode JSON uses the ordinary playback capture.",
            "model": ReaderDocumentResponseOut
            | Data[ReaderCaptureDocumentOut]
            | Data[MediaOut]
            | Data[ReaderCursorSnapshot]
            | Data[ReaderDocumentMapOut]
            | Data[ReaderCaptureDocumentMapOut]
            | Data[ReaderApparatusDetailOut]
            | Data[EpisodeDownloadOut],
            "content": {
                "application/octet-stream": {"schema": {"type": "string", "format": "binary"}}
            },
        }
    },
)
def component(
    manifest_id: Digest,
    key: Digest,
    viewer: ViewerDep,
    db: RepeatableReadDbSession,
    range_header: Annotated[str | None, Header(alias="Range")] = None,
    if_range: Annotated[str | None, Header(alias="If-Range")] = None,
):
    member = pins.authorized_member(db, viewer.user_id, manifest_id, key)
    path = member.storage_path
    db.rollback()  # No database snapshot is needed during the byte transfer.
    size = member.byte_count
    # Components are acquisition bytes. They may be addressed through a link, so
    # never expose an executable top-level document on the authenticated origin.
    headers = {
        "Cache-Control": "private, no-store",
        "ETag": f'"{member.digest}"',
        "X-Content-Type-Options": "nosniff",
        "Accept-Ranges": "bytes",
        "Content-Disposition": "attachment",
        "Content-Security-Policy": "default-src 'none'; sandbox",
    }
    selection = None
    if (
        range_header
        and range_header.startswith("bytes=")
        and "," not in range_header
        and if_range in (None, headers["ETag"])
    ):
        try:
            span = parse_single_byte_range(range_header, size_bytes=size)
        except ValueError:
            return JSONResponse(
                error_response(
                    ApiErrorCode.E_INVALID_REQUEST, "Requested range is not satisfiable"
                ),
                status_code=416,
                headers={**headers, "Content-Range": f"bytes */{size}"},
            )
        selection = (span.start, span.end)
        headers["Content-Range"] = f"bytes {span.start}-{span.end}/{size}"
    headers["Content-Length"] = str(selection[1] - selection[0] + 1 if selection else size)
    chunks = get_storage_client().stream_object(path, expected_size=size, byte_range=selection)
    return StreamingResponse(
        chunks, media_type=member.mime, status_code=206 if selection else 200, headers=headers
    )


@router.post("/migration/verify")
def verify(
    request: MigrationRequest, viewer: ViewerDep, db: RepeatableReadDbSession
) -> Data[MigrationReceipt]:
    manifest = pins.authorized_manifest(db, viewer.user_id, request.manifest_id)
    if manifest.ref != request.ref or manifest.selection != request.selection:
        raise NotFoundError()
    members = {
        m.key: (m.digest, m.byte_count) for m in manifest.components if m.coverage == "present"
    }
    verified = []
    unverified = []
    for candidate in request.members:
        (
            verified
            if members.get(candidate.key) == (candidate.digest, candidate.byte_count)
            else unverified
        ).append(candidate.key)
    return Data(
        data=MigrationReceipt(
            scope=manifest.scope,
            manifest_id=manifest.manifest_id,
            verified=verified,
            unverified=unverified,
        )
    )
