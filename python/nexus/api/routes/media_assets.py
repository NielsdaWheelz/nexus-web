"""External image proxy and private EPUB asset serving.

Both own static ``/media/<literal>`` prefixes, so this router is registered
before the media router (see mount_api_routes).
"""

from collections.abc import AsyncIterator
from contextlib import AsyncExitStack
from tempfile import TemporaryFile
from typing import Annotated
from uuid import UUID

from anyio import CapacityLimiter, to_thread
from fastapi import APIRouter, Depends
from fastapi.responses import Response, StreamingResponse

from nexus.auth.middleware import ViewerDep
from nexus.db.session import get_session_factory
from nexus.services import epub_assets
from nexus.services.image_validation import fetch_validated_image

router = APIRouter(tags=["media"])

_image_fetch_slots = CapacityLimiter(2)
_WRITE_CHUNK_BYTES = 64 * 1024


async def _transfer_lifetime() -> AsyncIterator[AsyncExitStack]:
    async with AsyncExitStack() as transfer:
        yield transfer


Transfer = Annotated[AsyncExitStack, Depends(_transfer_lifetime, scope="request")]


@router.get("/media/image")
async def get_proxied_image(url: str, viewer: ViewerDep, transfer: Transfer) -> Response:
    """Proxy one external image behind SSRF validation; the browser caches it for a day."""
    await transfer.enter_async_context(_image_fetch_slots)
    image = await to_thread.run_sync(fetch_validated_image, url)

    async def chunks() -> AsyncIterator[bytes]:
        for offset in range(0, len(image.data), _WRITE_CHUNK_BYTES):
            yield image.data[offset : offset + _WRITE_CHUNK_BYTES]

    return StreamingResponse(
        chunks(),
        media_type=image.content_type,
        headers={"Cache-Control": "private, max-age=86400", "Content-Length": str(len(image.data))},
    )


@router.get("/media/{media_id}/assets/{asset_key:path}")
async def get_epub_asset(
    media_id: UUID, asset_key: str, viewer: ViewerDep, transfer: Transfer
) -> Response:
    """Serve one private EPUB image asset; the service owns every policy decision."""
    await transfer.enter_async_context(_image_fetch_slots)
    output = transfer.enter_context(TemporaryFile())

    def fetch() -> epub_assets.EpubAssetOut:
        result = epub_assets.get_epub_asset_for_viewer(
            session_factory=get_session_factory(),
            viewer_id=viewer.user_id,
            media_id=media_id,
            asset_key=asset_key,
            output=output,
        )
        output.seek(0)
        return result

    result = await to_thread.run_sync(fetch)
    headers = {
        "Cache-Control": result.cache_control,
        "Content-Length": str(result.size_bytes),
        "X-Content-Type-Options": "nosniff",
    }
    if result.content_security_policy:
        headers["Content-Security-Policy"] = result.content_security_policy

    def read_chunk() -> bytes:
        try:
            return output.read(_WRITE_CHUNK_BYTES)
        except OSError as exc:
            # StreamingResponse interprets OSError as a disconnected client.
            raise RuntimeError("Could not read the staged EPUB asset") from exc

    return StreamingResponse(
        iter(read_chunk, b""),
        media_type=result.content_type,
        headers=headers,
    )
