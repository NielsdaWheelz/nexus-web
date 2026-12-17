"""owner-only shared memory over the configured unix socket."""

from __future__ import annotations

import asyncio
from pathlib import Path
from typing import TYPE_CHECKING, Any
from uuid import UUID
from xml.sax.saxutils import escape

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
    prompt_json_text,
)
from pydantic import BaseModel, JsonValue, TypeAdapter

from nexus.schemas.memory import Closed, MemoryToolFailure, SocketPath, ViewResult
from nexus.services.tools.memory_specs import (
    MEMORY_READ_SPECS,
    MEMORY_SAVE_NOTE_SPEC,
    MEMORY_VIEW_SPEC,
)

if TYPE_CHECKING:
    from nexus.services.tools.run import Call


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


async def _call_memory[T: BaseModel](
    config: MemoryClientConfig,
    spec: ToolSpec[Any, T, Any],
    arguments: dict[str, JsonValue],
    deadline: float | None = None,
) -> T:
    endpoint = "notes" if spec is MEMORY_SAVE_NOTE_SPEC else spec.id.removeprefix("memory.")
    timeout = 10.0
    if deadline is not None:
        # The fence consumed part of the tool budget. Reserve time to report a lost receipt.
        remaining = deadline - asyncio.get_running_loop().time()
        if remaining <= 0:
            raise TimeoutError
        timeout = min(timeout, remaining * 0.9)
    try:
        async with (
            asyncio.timeout(timeout),
            httpx2.AsyncClient(
                transport=httpx2.AsyncHTTPTransport(uds=str(config.unix_socket), trust_env=False),
                timeout=timeout,
                trust_env=False,
            ) as http,
        ):
            response = await http.post(f"http://memory.local/v1/{endpoint}", json=arguments)
        if response.status_code == 200:
            value = spec.success_type.model_validate_json(response.content)
            # SQL integers and expanded defaults must fit the tool ledger's canonical JSON.
            result = canonical_json_bytes(
                {"type": "Success", "value": value.model_dump(mode="json")}
            )
            if len(result) > spec.limits.max_output_bytes:
                raise ValueError("memory result exceeds tool limit")
            return value
        failure = MemoryToolFailure.model_validate_json(response.content)
    except (httpx2.HTTPError, TimeoutError):
        failure = MemoryToolFailure(code="unavailable")
    except ValueError:
        failure = MemoryToolFailure(code="unsupported")
    if spec is MEMORY_SAVE_NOTE_SPEC and failure.code in ("unavailable", "timeout", "unsupported"):
        failure = MemoryToolFailure(
            code=failure.code, notice="no success receipt; this save may already have committed."
        )
    raise DeclaredToolFailure(failure, actual_attempts=0) from None


def render_view(view: ViewResult) -> str:
    body = prompt_json_text(view.model_dump(mode="json", exclude_unset=True))
    return (
        '<shared_memory status="ready">\n'
        "backlog counts do not establish capture freshness.\n"
        f"{escape(body)}\n</shared_memory>"
    )


def unavailable_orientation(code: str) -> str:
    return (
        f'<shared_memory status="unavailable" code="{escape(code)}">'
        "Historical orientation is unavailable for this turn. Continue with the exact current "
        "context; disclose this limitation when the answer needs remembered context. "
        "Do not infer that missing history never existed.</shared_memory>"
    )


async def read_orientation(config: MemoryClientConfig) -> str:
    try:
        return render_view(await _call_memory(config, MEMORY_VIEW_SPEC, {}))
    except DeclaredToolFailure as error:
        assert isinstance(error.error, MemoryToolFailure)
        return unavailable_orientation(error.error.code)


def _handler(spec: ToolSpec[Any, Any, Any], config: MemoryClientConfig) -> Any:
    async def handler(value: BaseModel, call: Call) -> Any:
        chat = await call.database.run_sync(lambda _: call.fence())
        await call.database.commit()  # a live chat; its locks release before the call
        if chat is None or call.principal != config.owner_user_id:
            raise DeclaredToolFailure(MemoryToolFailure(code="forbidden"), actual_attempts=0)
        arguments: dict[str, JsonValue] = value.model_dump(mode="json", exclude_none=True)
        if spec is MEMORY_SAVE_NOTE_SPEC:
            arguments |= {
                "submission_id": str(call.id),
                "native_conversation_id": str(call.principal),
            }
        return await _call_memory(config, spec, arguments, call.deadline)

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
                implementation_revision="nexus-memory-uds-v2",
                policy_epoch=PolicyEpoch("nexus-shared-memory-v1"),
                policy_inputs={},
            )
        )
    return ToolFamily("memory", specs, tuple(bindings))
