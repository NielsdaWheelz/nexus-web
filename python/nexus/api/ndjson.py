"""Finite response frames whose owner must close even when a send is cancelled."""

from collections.abc import AsyncIterable, Awaitable, Callable, Iterable

from anyio import CancelScope
from fastapi.responses import StreamingResponse
from starlette.types import Receive, Scope, Send


class NdjsonResponse(StreamingResponse):
    def __init__(
        self,
        frames: Iterable[str] | AsyncIterable[str],
        close: Callable[[], Awaitable[None]],
        receive: Receive | None = None,
    ) -> None:
        self.close_frames = close
        self.receive_disconnect = receive
        super().__init__(
            frames,
            media_type="application/x-ndjson",
            headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"},
        )

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        try:
            await super().__call__(scope, self.receive_disconnect or receive, send)
        finally:
            with CancelScope(shield=True):
                await self.close_frames()
