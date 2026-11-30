"""Resource-item routes: parse the ref, delegate, envelope the result.

The static paths are registered before ``/{resource_ref}…`` so the ref parameter does
not swallow them.
"""

import asyncio
from collections.abc import AsyncIterator
from datetime import timedelta
from uuid import UUID

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from starlette.types import Message

from nexus.api.ndjson import NdjsonResponse
from nexus.api.search_operation import run_search_operation
from nexus.auth.middleware import ViewerDep
from nexus.db.session import RepeatableReadDbSession
from nexus.errors import ApiError, ApiErrorCode
from nexus.responses import Data
from nexus.schemas.reader_excerpts import ExcerptMode
from nexus.schemas.resource_items import (
    ResolveSourceTargetRequest,
    ResourceActionsOut,
    ResourceItemOut,
    SourceTargetOut,
)
from nexus.schemas.resource_search import (
    ResourceTargetOut,
    ResourceTargetSearchRequest,
    ResourceTargetSearchResponse,
    TargetPageComplete,
    TargetPageFailure,
)
from nexus.services.resource_graph.refs import require_ref
from nexus.services.resource_items import actions, evidence, items
from nexus.services.search import pickers
from nexus.services.search.policy import FOREGROUND_SEARCH_SECONDS
from nexus.services.source_excerpt import SourceExcerptFormatLimit

router = APIRouter(prefix="/resource-items", tags=["resource-items"])


@router.post("/targets/search")
async def search_resource_targets(
    request: ResourceTargetSearchRequest, viewer: ViewerDep, http_request: Request
) -> Data[ResourceTargetSearchResponse]:
    result = await run_search_operation(
        http_request,
        phase="picker",
        allowance=timedelta(seconds=FOREGROUND_SEARCH_SECONDS),
        read=lambda deadline: pickers.search_targets(
            viewer_id=viewer.user_id, request=request, deadline=deadline
        ),
    )
    return Data(data=result)


@router.post("/targets/ranked")
async def ranked_resource_targets(
    request: ResourceTargetSearchRequest, viewer: ViewerDep, http_request: Request
) -> StreamingResponse:
    # A slow consumer can buffer only one page and its terminal frame. The producer
    # never waits for a send while holding the admitted search backend.
    frames: asyncio.Queue[ResourceTargetOut | TargetPageComplete | Exception] = asyncio.Queue(
        pickers.TARGET_PAGE + 1
    )

    async def produce() -> bool:
        try:
            page = await run_search_operation(
                http_request,
                phase="picker",
                allowance=timedelta(seconds=FOREGROUND_SEARCH_SECONDS),
                read=lambda deadline: pickers.search_targets(
                    viewer_id=viewer.user_id,
                    request=request,
                    deadline=deadline,
                    on_target=frames.put_nowait,
                ),
            )
            frames.put_nowait(TargetPageComplete(next_cursor=page.next_cursor))
        except Exception as exc:
            frames.put_nowait(exc)
            return isinstance(exc, ApiError) and exc.code == ApiErrorCode.E_CLIENT_DISCONNECT
        return False

    producer = asyncio.create_task(produce())

    async def close() -> None:
        producer.cancel()
        await asyncio.gather(producer, return_exceptions=True)

    try:
        first = await frames.get()
        if isinstance(first, Exception):
            raise first
    except BaseException:
        await close()
        raise

    async def body() -> AsyncIterator[str]:
        frame = first
        while True:
            yield frame.model_dump_json() + "\n"
            if isinstance(frame, TargetPageComplete):
                return
            next_frame = await frames.get()
            if isinstance(next_frame, ApiError):
                yield (
                    TargetPageFailure(
                        status=next_frame.status_code,
                        code=next_frame.code,
                        message=next_frame.message,
                        item_local=isinstance(next_frame, SourceExcerptFormatLimit),
                    ).model_dump_json()
                    + "\n"
                )
                return
            if isinstance(next_frame, Exception):
                raise next_frame
            frame = next_frame

    async def receive() -> Message:
        # The admitted search owns the raw disconnect until it joins. The response
        # then watches any remaining buffered send, with exactly one ASGI receiver.
        if await asyncio.shield(producer):
            return {"type": "http.disconnect"}
        return await http_request.receive()

    return NdjsonResponse(body(), close, receive)


@router.post("/source-targets/resolve")
def resolve_source_target(
    request: ResolveSourceTargetRequest, viewer: ViewerDep, db: RepeatableReadDbSession
) -> Data[SourceTargetOut]:
    return Data(
        data=evidence.resolve_source_target(
            db,
            viewer_id=viewer.user_id,
            target=request.target,
            reading_media_id=request.reading_media_id,
        )
    )


@router.get("/{resource_ref}")
def get_resource_item(
    resource_ref: str,
    viewer: ViewerDep,
    db: RepeatableReadDbSession,
    excerpt_mode: ExcerptMode = "compact",
    reading_media_id: UUID | None = None,
    expected_capture_revision: str | None = None,
) -> Data[ResourceItemOut]:
    """An invisible ref answers 200 with ``missing: true``."""
    ref = require_ref(resource_ref)
    return Data(
        data=items.resource_item_out(
            db,
            viewer_id=viewer.user_id,
            ref=ref,
            excerpt_mode=excerpt_mode,
            reading_media_id=reading_media_id,
            expected_capture_revision=expected_capture_revision,
        )
    )


@router.get("/{resource_ref}/actions")
def get_resource_actions(
    resource_ref: str, viewer: ViewerDep, db: RepeatableReadDbSession
) -> Data[ResourceActionsOut]:
    """The viewer's verbs on one ref now; an invisible ref has none."""
    ref = require_ref(resource_ref)
    return Data(data=actions.resource_actions(db, viewer_id=viewer.user_id, ref=ref))
