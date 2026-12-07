"""Nexus ownership and receipts for one Antigravity prompt.

The librarian's prompt belongs to its attached owner, resumes the owner's native
session and puts native permission requests to that owner. A metadata job's
prompt is fresh and fenced by its queue claim. It grants its published app tools
and declines other native permissions. The app owns tools, the finish contract and
publication; the task's own decode is the finish validator, so a rejected finish is
a tool error the agent can correct on the same turn.
"""

import asyncio
import json
from collections.abc import Callable
from hashlib import sha256
from pathlib import Path
from typing import Annotated, cast
from uuid import UUID, uuid4

from llm_agent_kernel.interactive import (
    FinishRejected,
    InteractiveAppError,
    InteractivePermission,
    InteractiveRequest,
    InteractiveResult,
    InteractiveToolCall,
    run_interactive,
)
from llm_tools import canonical_json_bytes
from provider_runtime.agent_runtime.antigravity_acp import AcpLaunch, AcpSelection
from provider_runtime.tool_adapter import (
    CanonicalToolCall,
    PublishedTools,
    RejectedToolArguments,
    ToolPublication,
    lower_tools,
)
from provider_runtime.types import ToolCall as ProviderToolCall
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from nexus.api.edge import WIRE_REVISION
from nexus.config import get_settings
from nexus.db.models import AgyChatTurn, AgySessionBinding, ChatRun, User
from nexus.db.retries import retry_serializable
from nexus.db.session import get_control_session_factory, get_session_factory
from nexus.jobs.queue import running_job_claim_is_current
from nexus.schemas.chat import ChatPermission, ChatPermissionOption
from nexus.schemas.llm import AntigravityPersonalSelection
from nexus.services.chat import agy, context, events, reads
from nexus.services.generation.catalog import AntigravityTarget
from nexus.services.generation.contract import (
    Decode,
    FailureCode,
    GenerationIntent,
    InvalidOutput,
    JsonSchemaOutput,
    JsonValue,
    RouteResult,
)
from nexus.services.generation.policy import MEMORY_PLANS, policy
from nexus.services.tools.memory import MemoryClientConfig, read_orientation
from nexus.services.tools.run import ArgumentRefusal, ToolRefused, ToolRun, run_tool


class _Host(BaseModel):
    """Operator-installed paths in the interactive worker and its isolated host."""

    model_config = ConfigDict(extra="forbid", frozen=True)
    profile_id: str
    binary: Path
    sha256: Annotated[str, Field(pattern=r"^[0-9a-f]{64}$")]
    profile: Path
    expected_tier: str
    settings: Path
    cwd_root: Path
    bridge_directory: Path
    launcher: Annotated[tuple[str, ...], Field(min_length=1)]
    relay_command: Annotated[tuple[str, ...], Field(min_length=1)]
    bridge_gid: int | None


class _Finish(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    text: Annotated[str, Field(min_length=1, max_length=128_000, pattern=r"\S")]


async def run_antigravity(
    *,
    intent: GenerationIntent,
    selection: AntigravityPersonalSelection,
    target: AntigravityTarget,
    tools: ToolRun,
    memory_config: MemoryClientConfig | None,
    context_budget: int | None,
    decode: Decode[object],
    stopped: asyncio.Event,
) -> RouteResult:
    settings = get_settings()
    manifest = settings.antigravity_host_manifest
    if settings.antigravity_chat_owner != tools.owner.user_id or manifest is None:
        return RouteResult(
            "failed", None, None, "invalid_configuration", "Antigravity is disabled", {}, sent=False
        )
    host = _Host.model_validate_json(manifest.read_bytes())
    publication = lower_tools(ToolPublication(plan=tools.plan.tools, revealed_targets=()))
    cwd = host.cwd_root / str(tools.owner.user_id)
    pieces = (intent.input, *intent.attachments)
    instructions = intent.instructions
    output = intent.output
    app: _App | _JobApp
    if tools.owner.kind == "chat_run":
        app = _App(tools, target, host.profile_id, cwd, publication)
        binding, brief, admitted_budget = await app.transaction(
            "read_agy_binding", app.read_binding
        )
        session_id = binding.native_session_id if binding else None
        app.binding_id = binding.id if binding else None
        if tools.plan.id in MEMORY_PLANS:
            instructions += context.MEMORY_INSTRUCTIONS
        if session_id is None:
            opening: list[str] = []
            if tools.plan.id in MEMORY_PLANS:
                # Generation resolution already checked this exact owner and processor chain.
                assert memory_config is not None
                opening.append(await read_orientation(memory_config))
            if brief:
                opening.append(context.reading_brief(brief))
            pieces = (*pieces, *opening)
        assert context_budget is not None
        if (
            context.tokens(instructions) + sum(context.tokens(piece) for piece in pieces)
            > min(context_budget, admitted_budget)
            or len(instructions.encode()) + sum(len(piece.encode()) + 2 for piece in pieces)
            > policy("chat").input_max_bytes
        ):
            return RouteResult(
                "failed",
                None,
                None,
                "context_too_large",
                "The turn exceeds the chat input budget.",
                {},
                sent=False,
            )
    else:
        # Only the librarian's turn ledger makes a write's effect recoverable.
        if tools.plan.writes:
            raise AssertionError("A background Antigravity prompt runs only read-only tools")
        app = _JobApp(tools, publication, decode)
        session_id = None
    content: tuple[dict[str, object], ...] = tuple(
        {"type": "text", "text": piece} for piece in pieces
    )
    if isinstance(app, _App):
        app.request_digest = sha256(
            json.dumps(content, separators=(",", ":"), sort_keys=True).encode()
        ).hexdigest()
    evidence: dict[str, JsonValue] = {}
    try:
        result = await run_interactive(
            AcpLaunch(
                host.binary,
                host.sha256,
                host.profile,
                host.launcher,
                host.expected_tier,
                host.settings,
            ),
            InteractiveRequest(
                turn_id=str(tools.generation_id),
                session_id=session_id,
                cwd=cwd,
                selection=AcpSelection(target.native_model, selection.reasoning),
                content=content,
                instructions=instructions,
                client_name="nexus",
                client_version=str(WIRE_REVISION),
                bridge_directory=host.bridge_directory,
                relay_command=host.relay_command,
                tools=tuple(
                    {
                        "name": tool.name,
                        "description": tool.description,
                        "inputSchema": dict(tool.parameters),
                    }
                    for tool in publication.tools
                ),
                finish_schema=dict[str, object](output.schema_)
                if isinstance(output, JsonSchemaOutput)
                else _Finish.model_json_schema(),
                permission_seconds=120,
                bridge_gid=host.bridge_gid,
                preapprove_published_tools=tools.owner.kind == "media_enrichment",
            ),
            app,
            stopped,
        )
    except InteractiveAppError as error:
        cause = error.__cause__ or error
        if app.session_id is None:
            if isinstance(cause, ToolRefused):
                return RouteResult("failed", None, None, "interrupted", str(cause), {}, sent=False)
            raise
        evidence["app_error_type"] = f"{type(cause).__module__}.{type(cause).__name__}"
        if isinstance(cause, ToolRefused):
            evidence["app_refusal"] = str(cause)
            failure = "app_refused"
        else:
            failure = "app_callback_failed"
        result = InteractiveResult("unknown", failure=failure)
    evidence.update(
        native_session_id=app.session_id, stop_reason=result.stop_reason, failure=result.failure
    )
    if isinstance(app, _JobApp):
        evidence["tool_invocations"] = list(app.invocations)
        evidence["declined_permissions"] = app.declined
    match result.status:
        case "completed":
            return RouteResult("succeeded", cast(JsonValue, result.value), None, None, "", evidence)
        case "cancelled":
            return RouteResult(
                "cancelled", None, None, None, "", evidence, sent=app.session_id is not None
            )
        case "unknown" if tools.plan.writes:
            return RouteResult(
                "failed", None, None, "uncertain_effect", "Antigravity may have acted.", evidence
            )
        case "unknown":
            # A read-only plan has no effect to be uncertain about.
            detail = {
                "app_refused": "Nexus refused the requested operation.",
                "app_callback_failed": "Nexus could not complete its part of this turn.",
            }.get(result.failure or "", "Antigravity stopped answering.")
            return RouteResult("failed", None, None, "interrupted", detail, evidence)
        case "failed":
            code: FailureCode = (
                "invalid_output"
                if result.failure == "missing_final_answer"
                else "runtime_unavailable"
            )
            return RouteResult(
                "failed",
                None,
                None,
                code,
                result.failure or "Antigravity stopped",
                evidence,
                sent=app.session_id is not None,
            )


class _App:
    def __init__(
        self,
        tools: ToolRun,
        target: AntigravityTarget,
        profile_id: str,
        cwd: Path,
        publication: PublishedTools,
    ) -> None:
        self.tools = tools
        self.owner = tools.owner
        self.target = target
        self.profile_id = profile_id
        self.cwd = cwd
        self.publication = publication
        self.request_digest: str
        self.session_id: str | None = None
        self.binding_id: UUID | None = None

    async def transaction[T](self, label: str, fn: Callable[[Session], T]) -> T:
        def apply() -> T:
            with get_control_session_factory()() as db:
                return retry_serializable(db, label, lambda: fn(db))

        return await run_in_threadpool(apply)

    def _turn(self, db: Session, *, stopping: bool = False) -> AgyChatTurn:
        run = events.lock_run(db, self.owner.id)
        if (
            run is None
            or run.owner_user_id != self.owner.user_id
            or get_settings().antigravity_chat_owner != run.owner_user_id
            or run.status != "running"
            or (run.cancel_requested_at is not None and not stopping)
        ):
            raise ToolRefused("Antigravity no longer owns this chat")
        events.fence(db, self.owner.job)
        turn = db.get_one(AgyChatTurn, run.id)
        if turn.native_model != self.target.native_model:
            raise ToolRefused("The qualified Antigravity selection changed after admission")
        if turn.binding_id is not None:
            binding = db.get_one(AgySessionBinding, turn.binding_id)
            if binding.retired_at is not None:
                raise ToolRefused("The Antigravity session was retired")
        return turn

    def read_binding(self, db: Session) -> tuple[AgySessionBinding | None, str | None, int]:
        self._turn(db)
        budget = reads.spec(db.get_one(ChatRun, self.owner.id)).context_budget_tokens
        assert budget is not None
        saved = db.scalar(
            select(AgySessionBinding).where(
                AgySessionBinding.owner_user_id == self.owner.user_id,
                AgySessionBinding.retired_at.is_(None),
            )
        )
        if saved is not None:
            if saved.host_profile == self.profile_id and saved.cwd == str(self.cwd):
                return saved, None, budget
            agy.retire(db, self.owner.user_id)
        return None, db.get_one(User, self.owner.user_id).reading_brief, budget

    async def arm(self, session_id: str) -> None:
        def enter(db: Session) -> UUID:
            turn = self._turn(db)
            if (
                turn.state != "prepared"
                or not agy.attached(turn)
                or agy.blocked(db, self.owner.user_id)
            ):
                raise ToolRefused("An attached owner and an unsent turn are required")
            binding = db.scalar(
                select(AgySessionBinding).where(
                    AgySessionBinding.owner_user_id == self.owner.user_id,
                    AgySessionBinding.retired_at.is_(None),
                )
            )
            if (binding.id if binding else None) != self.binding_id:
                raise ToolRefused("The Antigravity binding changed during preparation")
            if binding is None:
                binding = AgySessionBinding(
                    id=uuid4(),
                    owner_user_id=self.owner.user_id,
                    host_profile=self.profile_id,
                    cwd=str(self.cwd),
                    native_session_id=session_id,
                )
                db.add(binding)
                db.flush()
            if binding.native_session_id != session_id:
                raise ToolRefused("The Antigravity session changed before dispatch")
            turn.binding_id = binding.id
            turn.request_digest = self.request_digest
            turn.state = "possibly_sent"
            return binding.id

        self.binding_id = await self.transaction("arm_agy_prompt", enter)
        self.session_id = session_id

    def _require_binding(self, db: Session) -> None:
        turn = self._turn(db)
        if turn.state != "possibly_sent" or turn.binding_id != self.binding_id:
            raise ToolRefused("The Antigravity tool grant expired")

    async def require_current(self) -> None:
        await self.transaction("require_agy_prompt", self._require_binding)

    async def call_tool(self, call: InteractiveToolCall) -> dict[str, object]:
        invocation_id = uuid4()
        identity = {
            "run": self.owner.id,
            "bridge": call.bridge_id,
            "rpc": canonical_json_bytes(call.request_id).decode(),
            "digest": call.argument_digest,
            "call": invocation_id,
        }

        def start(db: Session) -> None:
            turn = self._turn(db)
            if turn.state != "possibly_sent" or turn.binding_id != self.binding_id:
                raise ToolRefused("The Antigravity tool grant expired")
            db.execute(
                text("""
                INSERT INTO agy_tool_invocations
                    (run_id,bridge_id,rpc_id,argument_digest,call_id,status)
                VALUES (:run,:bridge,CAST(:rpc AS jsonb),:digest,:call,'started')
            """),
                identity,
            )

        await self.transaction("start_agy_tool", start)
        text_value, is_error, call_id = await _dispatch_tool(
            self.tools, self.publication, call, invocation_id, self._require_binding
        )

        def complete(db: Session) -> None:
            self._turn(db, stopping=True)
            db.execute(
                text("""
                UPDATE agy_tool_invocations SET status='complete',call_id=:call
                WHERE run_id=:run AND bridge_id=:bridge AND rpc_id=CAST(:rpc AS jsonb)
            """),
                {**identity, "call": call_id},
            )

        await self.transaction("complete_agy_tool", complete)
        return {"content": [{"type": "text", "text": text_value}], "isError": is_error}

    async def validate_finish(self, arguments: dict[str, object]) -> str:
        await self.require_current()
        value = _Finish.model_validate(arguments).text
        if "\x00" in value or len(value.encode()) > 256_000:
            raise ValueError("Antigravity answer exceeds the publication contract")
        return value

    async def choose_permission(self, permission: InteractivePermission) -> str | None:
        key = str(UUID(permission.id))
        offer = ChatPermission(
            id=UUID(permission.id),
            action=permission.action,
            target=permission.target,
            options=[
                ChatPermissionOption(id=option, label=label) for option, label in permission.options
            ],
        )

        def publish(db: Session) -> None:
            turn = self._turn(db)
            turn.permissions = {
                **turn.permissions,
                key: {"offer": offer.model_dump(mode="json"), "decision": None, "closed": False},
            }
            agy.notify(db, turn.run_id)

        def read(db: Session) -> str | None:
            turn = self._turn(db, stopping=True)
            return cast(str | None, turn.permissions[key]["decision"])

        def clear(db: Session) -> None:
            turn = db.get(AgyChatTurn, self.owner.id)
            if turn is not None and key in turn.permissions:
                turn = self._turn(db, stopping=True)
                record = turn.permissions[key]
                turn.permissions = {**turn.permissions, key: {**record, "closed": True}}
                agy.notify(db, turn.run_id)

        await self.transaction("offer_agy_permission", publish)
        try:
            while (decision := await self.transaction("read_agy_permission", read)) is None:
                await asyncio.sleep(0.25)
            return decision
        finally:
            await self.transaction("clear_agy_permission", clear)

    async def observe(self, session_id: str, update: dict[str, object]) -> None:
        kind = update.get("sessionUpdate")
        activity = update.get("title") if kind in {"tool_call", "subagent_update"} else None
        if not isinstance(activity, str) or not activity.strip():
            return

        def record(db: Session) -> None:
            turn = self._turn(db)
            value = activity.encode("utf-8", errors="replace")[:512].decode(errors="ignore")
            turn.activity = value if session_id == self.session_id else f"subagent · {value}"
            agy.notify(db, turn.run_id)

        await self.transaction("record_agy_progress", record)


async def _dispatch_tool(
    tools: ToolRun,
    publication: PublishedTools,
    call: InteractiveToolCall,
    invocation_id: UUID,
    require_grant: Callable[[Session], None],
) -> tuple[str, bool, UUID | None]:
    """One published call through the app's tool runtime: (text, is_error, tool_call id)."""

    decoded = publication.decode_tool_call(
        ProviderToolCall(id=str(call.request_id), name=call.name, arguments=call.arguments)
    )
    if not isinstance(decoded, (CanonicalToolCall, RejectedToolArguments)):
        return "This tool is unavailable here.", True, None
    # Restore frozen arrays to JSON lists while preserving strict scalar types.
    arguments: dict[str, object] | ArgumentRefusal = (
        json.loads(json.dumps(decoded.arguments))
        if isinstance(decoded, CanonicalToolCall)
        else decoded.reason
    )
    output = await run_tool(
        tools,
        str(decoded.tool_id),
        arguments,
        invocation_id=invocation_id,
        require_grant=require_grant,
    )
    return output.text, output.is_error, output.call_id


class _JobApp:
    """A background job's prompt: its queue claim is the live grant; nobody answers."""

    def __init__(self, tools: ToolRun, publication: PublishedTools, decode: Decode[object]) -> None:
        self.tools = tools
        self.publication = publication
        self.decode = decode
        self.session_id: str | None = None
        self.invocations: list[JsonValue] = []
        self.declined = 0

    def _require_claim(self, db: Session) -> None:
        if not running_job_claim_is_current(db, context=self.tools.owner.job):
            raise ToolRefused("The job claim was replaced")

    async def require_current(self) -> None:
        # The watcher and the tool each have one async slot. Neither owns this read.
        def check() -> None:
            with get_session_factory()() as db:
                self._require_claim(db)

        await run_in_threadpool(check)

    async def arm(self, session_id: str) -> None:
        # The open generation row already records a possibly sent attempt.
        await self.require_current()
        self.session_id = session_id

    async def call_tool(self, call: InteractiveToolCall) -> dict[str, object]:
        invocation_id = uuid4()
        text_value, is_error, call_id = await _dispatch_tool(
            self.tools, self.publication, call, invocation_id, self._require_claim
        )
        self.invocations.append(
            {
                "bridge": call.bridge_id,
                "rpc": call.request_id,
                "digest": call.argument_digest,
                "call": None if call_id is None else str(call_id),
            }
        )
        return {"content": [{"type": "text", "text": text_value}], "isError": is_error}

    async def validate_finish(self, arguments: dict[str, object]) -> object:
        await self.require_current()
        try:
            self.decode(cast(JsonValue, arguments))
        except InvalidOutput as error:
            raise FinishRejected(str(error)) from None
        return arguments

    async def choose_permission(self, permission: InteractivePermission) -> str | None:
        self.declined += 1
        return None

    async def observe(self, session_id: str, update: dict[str, object]) -> None:
        return None
