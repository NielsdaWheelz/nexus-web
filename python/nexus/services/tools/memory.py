"""Owner-only shared memory: the private client config, the MCP call and the tool bindings.

Without a config (``null``), every memory tool is unavailable and no
plan grants one. Generation core grants a memory plan only to the config's owner, in a
chat, on a processor chain the config allows; the handler re-checks the owner.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import UUID
from xml.sax.saxutils import escape

import anyio
import httpx2
from llm_tools import (
    Available,
    DeclaredToolFailure,
    PolicyEpoch,
    ReplayPolicy,
    ToolBinding,
    ToolFamily,
    ToolSpec,
    Unavailable,
    canonical_json_bytes,
)
from mcp import ClientSession
from mcp.client.streamable_http import StreamableHTTPError, streamable_http_client
from mcp.shared.exceptions import MCPError
from mcp.types import (
    CONNECTION_CLOSED,
    INTERNAL_ERROR,
    REQUEST_TIMEOUT,
    CallToolRequest,
    CallToolRequestParams,
    CallToolResult,
    Implementation,
    JSONRPCError,
    JSONRPCRequest,
    JSONRPCResponse,
    TextContent,
    jsonrpc_message_adapter,
)
from pydantic import BaseModel, JsonValue, TypeAdapter, ValidationError

from nexus.schemas.memory import Closed, SocketPath, ViewPage
from nexus.services.tools.memory_specs import (
    MEMORY_READ_SPECS,
    MEMORY_SAVE_NOTE_SPEC,
    MEMORY_VIEW_SPEC,
    RESULT_BYTES,
    MemoryToolFailure,
)
from nexus.services.tools.memory_view import render_view

if TYPE_CHECKING:
    from nexus.services.tools.run import Call

HTTP_TIMEOUT_SECONDS = 20.0
HTTP_TIMEOUT = httpx2.Timeout(HTTP_TIMEOUT_SECONDS, connect=10.0)


class MemoryClientConfig(Closed):
    owner_user_id: UUID
    unix_socket: SocketPath
    connect: bool
    admit: bool
    capture: bool
    processors: tuple[str, ...]

    def allows(self, owner_user_id: UUID, processors: tuple[str, ...]) -> bool:
        return (
            self.connect
            and owner_user_id == self.owner_user_id
            and set(processors) <= set(self.processors)
        )


def load_memory_client_config(path: Path | None) -> MemoryClientConfig | None:
    if path is None:
        return None
    try:
        return TypeAdapter(MemoryClientConfig | None).validate_json(path.read_bytes(), strict=True)
    except (OSError, ValueError):
        # an explicitly configured private declaration must be valid.
        raise RuntimeError("invalid private memory client configuration") from None


class _UnsupportedReply(Exception): ...


async def _check_response(response: httpx2.Response) -> None:
    # The SDK follows same-origin redirects independently of httpx.
    if not response.is_success:
        raise _UnsupportedReply
    content_type = response.headers.get("content-type", "").partition(";")[0].strip().lower()
    if "mcp-session-id" in response.headers or content_type == "text/event-stream":
        raise _UnsupportedReply
    sent = jsonrpc_message_adapter.validate_json(response.request.content, by_name=False)
    if not isinstance(sent, JSONRPCRequest):
        return  # notifications carry no result
    if response.status_code != 200 or content_type != "application/json":
        raise _UnsupportedReply
    received = jsonrpc_message_adapter.validate_json(await response.aread(), by_name=False)
    if not isinstance(received, (JSONRPCResponse, JSONRPCError)) or received.id != sent.id:
        raise _UnsupportedReply


def _http_failure(status: int) -> MemoryToolFailure:
    if status == 403:
        return MemoryToolFailure(code="forbidden")
    if status == 429:
        return MemoryToolFailure(code="rate_limited")
    return MemoryToolFailure(code="unavailable" if status >= 500 else "unsupported")


def _boundary_failure(error: Exception) -> MemoryToolFailure | None:
    # The MCP transport runs in an anyio task group. Keep unrelated defects visible.
    if isinstance(error, ExceptionGroup):
        failures = tuple(_boundary_failure(child) for child in error.exceptions)
        if None in failures:
            return None
        return failures[0] if len(set(failures)) == 1 else MemoryToolFailure(code="unavailable")
    if isinstance(error, httpx2.HTTPStatusError):
        return _http_failure(error.response.status_code)
    if isinstance(error, MCPError):
        return MemoryToolFailure(
            code="unavailable"
            if error.code in (CONNECTION_CLOSED, REQUEST_TIMEOUT, INTERNAL_ERROR)
            else "unsupported"
        )
    if isinstance(
        error,
        (
            httpx2.HTTPError,
            StreamableHTTPError,
            anyio.EndOfStream,
            anyio.BrokenResourceError,
            anyio.ClosedResourceError,
        ),
    ):
        return MemoryToolFailure(code="unavailable")
    if isinstance(error, (_UnsupportedReply, ValidationError)) or (
        isinstance(error, RuntimeError)
        and str(error).startswith("Unsupported protocol version from the server:")
    ):
        return MemoryToolFailure(code="unsupported")
    return None


def _check_size(envelope: dict[str, JsonValue]) -> None:
    try:
        size = len(canonical_json_bytes(envelope))
    except ValueError as error:
        raise _UnsupportedReply from error
    if size > RESULT_BYTES:
        raise _UnsupportedReply


async def _call_memory[T: BaseModel](
    config: MemoryClientConfig, spec: ToolSpec[Any, T, Any], arguments: dict[str, JsonValue]
) -> T:
    """One protocol session per call; a call is never resent."""

    submitted = False
    hook_failure: MemoryToolFailure | None = None

    async def track_submission(request: httpx2.Request) -> None:
        nonlocal submitted
        sent = jsonrpc_message_adapter.validate_json(request.content, by_name=False)
        if isinstance(sent, JSONRPCRequest) and sent.method == "tools/call":
            submitted = True

    async def check_response(response: httpx2.Response) -> None:
        # The SDK can swallow notification errors and report only a closed stream.
        nonlocal hook_failure
        if response.status_code >= 400:
            hook_failure = _http_failure(response.status_code)
            response.raise_for_status()
        try:
            await _check_response(response)
        except (_UnsupportedReply, ValidationError):
            hook_failure = MemoryToolFailure(code="unsupported")
            raise

    try:
        async with (
            httpx2.AsyncClient(
                transport=httpx2.AsyncHTTPTransport(uds=str(config.unix_socket), trust_env=False),
                timeout=HTTP_TIMEOUT,
                follow_redirects=False,
                trust_env=False,
                event_hooks={"request": [track_submission], "response": [check_response]},
            ) as http,
            streamable_http_client("http://memory.local/v1/mcp/", http_client=http) as (
                read,
                write,
            ),
            ClientSession(
                read,
                write,
                client_info=Implementation(name="nexus-owner", version="1"),
                read_timeout_seconds=HTTP_TIMEOUT_SECONDS,
            ) as client,
        ):
            await client.initialize()
            # call_tool implicitly fetches the remote schema. Our local spec owns decoding.
            result = await client.send_request(
                CallToolRequest(
                    params=CallToolRequestParams(
                        name=str(spec.id).replace(".", "_"), arguments=arguments
                    )
                ),
                CallToolResult,
            )
        _check_size(result.model_dump(mode="json", exclude_none=True, by_alias=True))
        if len(result.content) != 1 or not isinstance(result.content[0], TextContent):
            raise _UnsupportedReply
        body = result.content[0].text
        # Match run._complete after decoding has filled in any omitted defaults.
        if result.is_error:
            failure = MemoryToolFailure.model_validate_json(body)
            _check_size({"type": "Failure", "error": failure.model_dump(mode="json")})
            raise DeclaredToolFailure(failure, actual_attempts=0)
        value = spec.success_type.model_validate_json(body, strict=True)
        _check_size({"type": "Success", "value": value.model_dump(mode="json")})
        return value
    except Exception as error:
        failure = hook_failure if hook_failure is not None else _boundary_failure(error)
        if failure is None:
            raise
        if submitted and spec is MEMORY_SAVE_NOTE_SPEC and failure.code == "unavailable":
            failure = failure.model_copy(
                update={
                    "notice": failure.notice
                    + " no success receipt; this save may already have committed."
                }
            )
        raise DeclaredToolFailure(failure, actual_attempts=0) from None


def unavailable_orientation(code: str) -> str:
    return (
        f'<shared_memory status="unavailable" code="{escape(code)}">'
        "Historical orientation is unavailable for this turn. Continue with the exact current "
        "context; disclose this limitation when the answer needs remembered context. "
        "Do not infer that missing history never existed.</shared_memory>"
    )


async def _view_pages(config: MemoryClientConfig) -> AsyncIterator[ViewPage]:
    page = await _call_memory(config, MEMORY_VIEW_SPEC, {})
    yield page
    while page.cursor is not None:
        page = await _call_memory(config, MEMORY_VIEW_SPEC, {"cursor": page.cursor})
        yield page


async def read_orientation(config: MemoryClientConfig) -> str:
    """Read one complete bounded snapshot; the caller owns the chat/processor grant."""

    try:
        async with asyncio.timeout(HTTP_TIMEOUT_SECONDS):
            try:
                return await render_view(_view_pages(config))
            except DeclaredToolFailure as error:
                if (
                    not isinstance(error.error, MemoryToolFailure)
                    or error.error.code != "stale_view"
                ):
                    raise
                return await render_view(_view_pages(config))
    except DeclaredToolFailure as error:
        assert isinstance(error.error, MemoryToolFailure)
        return unavailable_orientation(error.error.code)
    except ValueError:
        return unavailable_orientation("unsupported")
    except TimeoutError:
        return unavailable_orientation("unavailable")


def _handler(spec: ToolSpec[Any, Any, Any], config: MemoryClientConfig) -> Any:
    async def handler(value: BaseModel, call: Call) -> Any:
        chat = await call.database.run_sync(lambda _: call.fence())
        await call.database.commit()  # a live chat; its locks release before the call
        if chat is None or call.principal != config.owner_user_id:
            raise DeclaredToolFailure(MemoryToolFailure(code="forbidden"), actual_attempts=0)
        arguments: dict[str, JsonValue] = value.model_dump(mode="json")
        if spec is MEMORY_SAVE_NOTE_SPEC:
            arguments |= {
                "submission_id": str(call.id),
                "native_conversation_id": str(call.principal),
            }
        return await _call_memory(config, spec, arguments)

    return handler


def family(config: MemoryClientConfig | None) -> ToolFamily:
    """The memory bindings: available when configured and connected; saves when admitted."""

    specs = (*MEMORY_READ_SPECS, MEMORY_SAVE_NOTE_SPEC)
    bindings = []
    for spec in specs:
        if (
            config is None
            or not config.connect
            or (spec is MEMORY_SAVE_NOTE_SPEC and not config.admit)
        ):
            execute: Any = Unavailable("shared memory is not connected or admitted")
        else:
            execute = Available(_handler(spec, config))
        bindings.append(
            ToolBinding(
                spec=spec,
                execute=execute,
                replay_policy=ReplayPolicy.ReDispatchable,
                implementation_revision="nexus-memory-uds-v1",
                policy_epoch=PolicyEpoch("nexus-shared-memory-v1"),
                policy_inputs={},
            )
        )
    return ToolFamily("memory", specs, tuple(bindings))
