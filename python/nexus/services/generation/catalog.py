"""Every runnable selection: the Codex host's catalog plus the configured provider rows.

Codex observations remain current for 60 s per process; one Catalog serializes
its due refreshes. A failed fetch keeps the last rows, marks the route unavailable
and is retried after 10 s, so a Codex host restart does not fail a minute of work.
Before the first successful fetch, Codex has no model rows or seed presentation;
its route readiness still explains why the exact developer seed cannot run.
Provider rows are static and ready: settings refuse to boot without their keys,
and no paid probe proves the next call will succeed.
"""

from __future__ import annotations

import asyncio
import tempfile
import time
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import TYPE_CHECKING, Literal
from uuid import UUID

from provider_runtime.agent_runtime import (
    AGENT_BACKEND_CONTRACT_REVISION,
    AgentModelCatalog,
    AgentModelFacts,
    AgentReasoningFacts,
    AgentRuntime,
    AgentRuntimeConfig,
    AgentRuntimeDefect,
    AgentRuntimeError,
    CredentialRef,
    qualify_codex_containment_host,
)
from provider_runtime.agent_runtime.codex_host import (
    CodexHostEndpoint,
    CodexHostResolved,
    CodexHostUnavailable,
    resolve_codex_host,
)
from provider_runtime.registry import api_model_catalog
from provider_runtime.types import ApiModelFacts, ApiReasoningFacts
from provider_runtime.types import Present as RuntimePresent

from nexus.config import GenerationApiProvider, QualifiedAntigravityModel, Settings
from nexus.errors import ApiError, ApiErrorCode
from nexus.schemas.llm import (
    AntigravityPersonalRoute,
    AntigravityPersonalSelection,
    ChatSeed,
    CodexPersonalRoute,
    CodexPersonalSelection,
    GenerationCatalog,
    GenerationCatalogRoute,
    GenerationModelDefault,
    GenerationModelRow,
    GenerationReasoningRow,
    GenerationRoute,
    GenerationSelection,
    Ineligible,
    MeteredApiBilling,
    NonSelectableState,
    OperatorActionRequired,
    PrivacyDisclosure,
    ProcessorChain,
    ProviderApiRoute,
    ProviderApiSelection,
    Readiness,
    Ready,
    Selectable,
    SelectionPresentation,
    SelectionState,
    SubscriptionBilling,
    TemporarilyUnavailable,
)
from nexus.services.generation.policy import (
    CHAT_CONTEXT_BUDGET_TOKENS,
    CHAT_OUTPUT_BUDGET_TOKENS,
    chat_effort_default,
    chat_model_default,
    policy,
)

if TYPE_CHECKING:
    from nexus.services.tools.run import Toolbox

_TTL_SECONDS = 60
_RETRY_SECONDS = 10
# One caller has eight seconds, including contention and transport teardown.
# Native discovery gets five; reserve the client's two-second WebSocket close.
_READ_SECONDS = 8.0
_FETCH_SECONDS = 5.0
_CLEANUP_SECONDS = 2.0
_TIMEOUT_MESSAGE = "model discovery did not finish before its deadline."
_PROVIDERS: dict[GenerationApiProvider, tuple[str, str]] = {
    "openai": ("OpenAI", "OpenAI"),
    "anthropic": ("Anthropic", "Anthropic"),
    "gemini": ("Gemini", "Google"),
    "deepseek": ("DeepSeek", "DeepSeek"),
    "xai": ("xAI", "xAI"),
}


@dataclass(frozen=True, slots=True)
class CodexTarget:
    model_key: str
    definition_revision: str
    backend_contract_revision: str
    row_fingerprint: str


@dataclass(frozen=True, slots=True)
class ProviderTarget:
    provider: GenerationApiProvider
    model_id: str
    supports_tools: bool


@dataclass(frozen=True, slots=True)
class AntigravityTarget:
    native_model: str


@dataclass(frozen=True, slots=True)
class Row:
    selection: GenerationSelection
    route: GenerationRoute
    presentation: SelectionPresentation
    readiness: Readiness
    chat_state: SelectionState
    context_window: int | None
    max_output_tokens: int | None
    target: CodexTarget | AntigravityTarget | ProviderTarget


@dataclass(frozen=True, slots=True)
class CatalogSnapshot:
    wire: GenerationCatalog
    rows: Mapping[GenerationSelection, Row]


class CodexUnavailable(RuntimeError):
    """The authenticated Codex host is not reachable now."""


class CodexContractDefect(AssertionError):
    """The Codex host answers with a contract this build does not speak."""


class InvalidSelection(ValueError):
    """The selection names no catalog row."""


class SelectionUnavailable(ValueError):
    """The exact selection cannot run with the current route or chat state."""

    def __init__(self, selection: GenerationSelection, state: NonSelectableState) -> None:
        super().__init__("generation selection is not selectable")
        self.selection = selection
        self.state = state


# One entry per endpoint: the last good catalog, the route's readiness, when observed.
_CODEX: dict[CodexHostEndpoint, tuple[AgentModelCatalog | None, Readiness, float]] = {}


class Catalog:
    def __init__(self, settings: Settings, tools: Toolbox) -> None:
        self._endpoint = settings.codex_host
        configured = settings.generation_api_providers
        self._providers: tuple[GenerationApiProvider, ...] = tuple(
            provider for provider in _PROVIDERS if provider in configured
        )
        self._tools = tools
        self._agy_owner = settings.antigravity_chat_owner
        self._agy_models = settings.antigravity_chat_models
        # Worker attempts have separate event loops; the global map owns data only.
        self._refresh_lock = asyncio.Lock()

    async def read(self, *, viewer_id: UUID) -> CatalogSnapshot:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + _READ_SECONDS
        try:
            async with asyncio.timeout_at(deadline):
                await self._refresh_lock.acquire()
        except TimeoutError as error:
            raise ApiError(ApiErrorCode.E_GENERATION_TIMEOUT, _TIMEOUT_MESSAGE) from error
        try:
            cached = _CODEX.get(self._endpoint)
            if cached is None or time.monotonic() - cached[2] >= (
                _TTL_SECONDS if isinstance(cached[1], Ready) else _RETRY_SECONDS
            ):
                work_deadline = deadline - _CLEANUP_SECONDS
                if work_deadline <= loop.time():
                    raise ApiError(ApiErrorCode.E_GENERATION_TIMEOUT, _TIMEOUT_MESSAGE)
                cached = await _refresh(
                    self._endpoint,
                    None if cached is None else cached[0],
                    deadline=work_deadline,
                )
                _CODEX[self._endpoint] = cached
            codex, readiness, _ = cached
            return _compose(
                codex,
                readiness,
                self._providers,
                self._tools,
                self._agy_models if viewer_id == self._agy_owner else (),
            )
        finally:
            self._refresh_lock.release()


async def _refresh(
    endpoint: CodexHostEndpoint, previous: AgentModelCatalog | None, *, deadline: float
) -> tuple[AgentModelCatalog | None, Readiness, float]:
    """Fetch now; a failed fetch keeps the last catalog and marks the route unavailable."""

    checked = datetime.now(UTC)
    try:
        return (
            await fetch_codex_catalog(endpoint, deadline=deadline),
            Ready(last_checked=checked),
            time.monotonic(),
        )
    except CodexContractDefect:
        readiness: Readiness = OperatorActionRequired(
            code="codex_host_unavailable",
            explanation="The Codex generation host contract does not match this Nexus build.",
            action="Repair or redeploy the pinned Codex generation host before sending.",
            last_checked=checked,
        )
    except CodexUnavailable:
        readiness = TemporarilyUnavailable(
            code="codex_host_unavailable",
            explanation="The authenticated Codex generation host is not currently reachable.",
            action="Retry after the local Codex generation host recovers.",
            last_checked=checked,
        )
    return previous, readiness, time.monotonic()


def selection_row(snapshot: CatalogSnapshot, selection: GenerationSelection) -> Row:
    """Resolve exact source facts; an unread Codex route is unavailable, not invalid."""

    row = snapshot.rows.get(selection)
    if row is not None:
        return row
    if isinstance(selection, CodexPersonalSelection):
        route = next(
            route for route in snapshot.wire.routes if isinstance(route.route, CodexPersonalRoute)
        )
        if not isinstance(route.readiness, Ready):
            raise SelectionUnavailable(selection, route.readiness)
    raise InvalidSelection("selection is not in the configured catalog")


def chat_row(snapshot: CatalogSnapshot, selection: GenerationSelection) -> Row:
    row = selection_row(snapshot, selection)
    if not isinstance(row.chat_state, Selectable):
        raise SelectionUnavailable(selection, row.chat_state)
    return row


def chat_budgets(row: Row) -> tuple[int, int]:
    """The one budget rule: (context, output) chat assembles against and asks for."""

    return _budgets(row.context_window, row.max_output_tokens)


def _budgets(context_window: int | None, max_output_tokens: int | None) -> tuple[int, int]:
    output = min(CHAT_OUTPUT_BUDGET_TOKENS, max_output_tokens or CHAT_OUTPUT_BUDGET_TOKENS)
    context = CHAT_CONTEXT_BUDGET_TOKENS
    if context_window is not None:
        context = min(context, context_window - output)
    if context <= 0 or output <= 0:
        raise ValueError("source capacity cannot satisfy a positive chat budget")
    return context, output


async def fetch_codex_catalog(
    host: CodexHostEndpoint, *, deadline: float | None = None
) -> AgentModelCatalog:
    """Read the authenticated host's model catalog; also the host's health probe."""

    native_deadline = asyncio.get_running_loop().time() + _FETCH_SECONDS
    timeout = asyncio.timeout_at(
        native_deadline if deadline is None else min(deadline, native_deadline)
    )
    try:
        async with timeout:
            resolved = await resolve_codex_host(host)
            if isinstance(resolved, CodexHostUnavailable):
                if resolved.reason in {
                    "protocol_mismatch",
                    "invalid_state",
                    "unknown_host",
                    "unknown_incarnation",
                }:
                    raise CodexContractDefect("the Codex host control contract is invalid")
                raise CodexUnavailable("the authenticated Codex host is unavailable")
            if not isinstance(resolved, CodexHostResolved):
                raise CodexContractDefect("the Codex host retired an unspecified target")
            endpoint = resolved.endpoint
            await qualify_codex_containment_host(endpoint)
            with tempfile.TemporaryDirectory(prefix="nexus-native-catalog-") as state:
                async with AgentRuntime(
                    AgentRuntimeConfig(
                        state_root_base=Path(state), codex_endpoints={"codex-personal": endpoint}
                    )
                ) as runtime:
                    catalog = await runtime.model_catalog(
                        backend="codex",
                        transport="sdk",
                        auth=CredentialRef("local_account", "codex-personal"),
                    )
    except AgentRuntimeDefect as error:
        raise CodexContractDefect("the Codex catalog contract is invalid") from error
    except TimeoutError as error:
        if timeout.expired() and deadline is not None and deadline < native_deadline:
            # Contention spent this caller's allowance; it says nothing about the host.
            raise ApiError(ApiErrorCode.E_GENERATION_TIMEOUT, _TIMEOUT_MESSAGE) from error
        raise CodexUnavailable("the authenticated Codex host is unavailable") from error
    except AgentRuntimeError as error:
        raise CodexUnavailable("the authenticated Codex host is unavailable") from error
    if catalog.backend_contract_revision != AGENT_BACKEND_CONTRACT_REVISION or not catalog.models:
        raise CodexContractDefect("the Codex catalog differs from this build's contract")
    return catalog


@dataclass(frozen=True, slots=True)
class _Model:
    key: str
    label: str
    description: str
    context_window: int | None
    max_output_tokens: int | None
    input_modalities: tuple[Literal["text", "image"], ...]
    reasoning: tuple[AgentReasoningFacts | ApiReasoningFacts, ...]
    target: CodexTarget | AntigravityTarget | ProviderTarget
    chat_capable: bool


def _chat_defaults(provider: GenerationApiProvider | None, model: _Model) -> set[str]:
    defaults: set[str] = set()
    for mode in dict.fromkeys(row.mode for row in model.reasoning):
        choices = [row for row in model.reasoning if row.mode == mode]
        effort = chat_effort_default(provider, model.key, mode)
        if effort is not None:
            default = next((row for row in choices if row.effort == effort), None)
        elif len(choices) == 1:
            default = choices[0]
        elif len(choices) == 2:
            default = max(choices, key=lambda row: row.effort_order)
        else:
            default = None
        if default is not None:
            defaults.add(default.key)
    return defaults


def _reasoning_labels(
    row: AgentReasoningFacts | ApiReasoningFacts,
) -> tuple[str | None, str, str]:
    if row.mode is None and row.effort == "default":
        return None, "default", row.label
    mode = (
        {
            "standard": "Standard",
            "pro": "Pro",
            "adaptive": "Adaptive",
            "between_tools": "Between tools",
            "disabled": "Thinking Off",
        }.get(row.mode, row.mode)
        if row.mode is not None
        else None
    )
    effort = {
        "none": "None",
        "minimal": "Minimal",
        "low": "Low",
        "medium": "Medium",
        "high": "High",
        "xhigh": "Extra High",
        "max": "Max",
        "ultra": "Ultra",
    }.get(row.effort, row.effort)
    return mode, effort, effort if mode is None else f"{mode} · {effort}"


def _compose(
    codex: AgentModelCatalog | None,
    codex_readiness: Readiness,
    providers: tuple[GenerationApiProvider, ...],
    tools: Toolbox,
    antigravity: tuple[QualifiedAntigravityModel, ...] = (),
) -> CatalogSnapshot:
    now = datetime.now(UTC)
    missing = tools.plans["ChatReadAdditiveWrite"].unavailable()
    tool_block = (
        OperatorActionRequired(
            code="required_tool_unavailable",
            explanation=f"Chat requires unavailable tools: {', '.join(missing)}.",
            action="Configure the required tool dependencies and restart Nexus.",
            last_checked=now,
        )
        if missing
        else None
    )
    api = api_model_catalog()
    sources: list[tuple[GenerationRoute, Readiness, list[_Model]]] = [
        (
            CodexPersonalRoute(),
            codex_readiness,
            []
            if codex is None
            else [_codex_model(codex, row) for row in codex.models if row.offered],
        ),
        *(
            (
                ProviderApiRoute(provider=provider),
                Ready(last_checked=now),
                [_api_model(row) for row in api.models if row.offered and row.provider == provider],
            )
            for provider in providers
        ),
    ]
    if antigravity:
        sources.append(
            (
                AntigravityPersonalRoute(),
                Ready(last_checked=now),
                [
                    _Model(
                        key=row.model,
                        label={
                            "gemini-4-carbon": "Gemini 4 Carbon",
                            "gemini-4-hydrogen": "Gemini 4 Hydrogen",
                            "gemini-4-neon": "Gemini 4 Neon",
                        }[row.model],
                        description="Through your Antigravity subscription.",
                        context_window=None,
                        max_output_tokens=None,
                        input_modalities=("text",),
                        reasoning=tuple(
                            AgentReasoningFacts(
                                key=effort,
                                label=effort,
                                native_wire_value=effort,
                                mode=None,
                                effort=effort,
                                effort_order=index,
                            )
                            for index, effort in enumerate(row.efforts)
                        ),
                        target=AntigravityTarget(native_model=row.native_model),
                        chat_capable=True,
                    )
                    for row in antigravity
                ],
            )
        )
    rows: dict[GenerationSelection, Row] = {}
    routes: list[GenerationCatalogRoute] = []
    for route, readiness, models in sources:
        provider = route.provider if isinstance(route, ProviderApiRoute) else None
        label, billing, privacy, chain = _disclosure(route)
        model_rows: list[GenerationModelRow] = []
        for model in models:
            state: SelectionState = Selectable()
            if not model.chat_capable:
                state = Ineligible(
                    code="unsupported_capability",
                    explanation="this route cannot run chat with its required tools.",
                )
            elif not isinstance(readiness, Ready):
                state = readiness
            elif tool_block is not None:
                state = tool_block
            defaults = (
                {model.reasoning[0].key}
                if isinstance(route, AntigravityPersonalRoute)
                else _chat_defaults(provider, model)
            )
            reasoning_rows: list[GenerationReasoningRow] = []
            for reasoning in model.reasoning:
                mode_label, effort_label, reasoning_label = _reasoning_labels(reasoning)
                selection: GenerationSelection
                match route:
                    case ProviderApiRoute():
                        selection = ProviderApiSelection(
                            route="ProviderApi", model_ref=model.key, reasoning=reasoning.key
                        )
                    case CodexPersonalRoute():
                        selection = CodexPersonalSelection(
                            route="CodexPersonal", model=model.key, reasoning=reasoning.key
                        )
                    case AntigravityPersonalRoute():
                        selection = AntigravityPersonalSelection(
                            route="AntigravityPersonal", model=model.key, reasoning=reasoning.key
                        )
                rows[selection] = Row(
                    selection=selection,
                    route=route,
                    presentation=SelectionPresentation(
                        route_label=label,
                        model_label=model.label,
                        reasoning_label=reasoning_label,
                        billing=billing,
                        privacy=privacy,
                        processor_chain=chain,
                    ),
                    readiness=readiness,
                    chat_state=state,
                    context_window=model.context_window,
                    max_output_tokens=model.max_output_tokens,
                    target=model.target,
                )
                reasoning_rows.append(
                    GenerationReasoningRow(
                        key=reasoning.key,
                        mode=reasoning.mode,
                        mode_label=mode_label,
                        effort=reasoning.effort,
                        effort_label=effort_label,
                        effort_order=reasoning.effort_order,
                        chat_default=reasoning.key in defaults,
                        readiness=readiness,
                        chat_state=state,
                    )
                )
            context, output = _budgets(model.context_window, model.max_output_tokens)
            model_rows.append(
                GenerationModelRow(
                    key=model.key,
                    label=model.label,
                    description=model.description,
                    source_context_window=model.context_window,
                    source_max_output_tokens=model.max_output_tokens,
                    effective_chat_context_budget_tokens=context,
                    effective_chat_output_budget_tokens=output,
                    readiness=readiness,
                    input_modalities=model.input_modalities,
                    reasoning=tuple(reasoning_rows),
                )
            )
        routes.append(
            GenerationCatalogRoute(
                route=route,
                label=label,
                readiness=readiness,
                billing=billing,
                privacy=privacy,
                processor_chain=chain,
                default_model=(
                    GenerationModelDefault(model_key=models[0].key, mode=None)
                    if isinstance(route, AntigravityPersonalRoute)
                    else chat_model_default(provider)
                ),
                models=tuple(model_rows),
            )
        )
    seed_selection = policy("chat").selection
    seed = rows.get(seed_selection)
    seed_state: SelectionState
    if seed is not None:
        seed_state = seed.chat_state
    elif not isinstance(codex_readiness, Ready):
        seed_state = codex_readiness
    else:
        seed_state = Ineligible(
            code="selection_not_configured",
            explanation="The developer chat seed is not in the current catalog.",
        )
    wire = GenerationCatalog(
        observed_at=now,
        chat_seed=ChatSeed(
            selection=seed_selection,
            state=seed_state,
            presentation=None if seed is None else seed.presentation,
        ),
        routes=tuple(routes),
    )
    return CatalogSnapshot(wire=wire, rows=rows)


def _codex_model(catalog: AgentModelCatalog, row: AgentModelFacts) -> _Model:
    return _Model(
        key=row.key,
        label=row.label,
        description=f"{row.label} through your authenticated Codex subscription.",
        context_window=_value(row.source_context_window),
        max_output_tokens=_value(row.source_max_output_tokens),
        input_modalities=tuple(
            modality for modality in row.input_modalities if modality != "audio"
        ),
        reasoning=row.reasoning,
        target=CodexTarget(
            model_key=row.key,
            definition_revision=catalog.definition_revision,
            backend_contract_revision=catalog.backend_contract_revision,
            row_fingerprint=row.row_fingerprint,
        ),
        chat_capable=True,
    )


def _api_model(row: ApiModelFacts) -> _Model:
    capable = row.streaming and row.tools and bool(row.continuation_codec)
    return _Model(
        key=row.model_ref,
        label=row.label,
        description=f"{row.label} through the configured {_PROVIDERS[row.provider][0]} route.",
        context_window=row.context_window,
        max_output_tokens=_value(row.max_output_tokens),
        input_modalities=row.input_modalities,
        reasoning=row.reasoning,
        target=ProviderTarget(
            provider=row.provider, model_id=row.dispatch.model_id, supports_tools=capable
        ),
        chat_capable=capable,
    )


def _disclosure(
    route: GenerationRoute,
) -> tuple[str, SubscriptionBilling | MeteredApiBilling, PrivacyDisclosure, ProcessorChain]:
    if isinstance(route, AntigravityPersonalRoute):
        return (
            "Antigravity subscription",
            SubscriptionBilling(label="Antigravity subscription"),
            PrivacyDisclosure(
                summary="Google receives the current question, its attachments and approved tool results. "
                "A new librarian session also receives your reading brief and, when authorized, "
                "your shared-memory opening.",
                retention="Your Antigravity account settings and terms govern Google’s retention.",
                training="Your Antigravity account settings and terms govern Google’s use for training.",
            ),
            ProcessorChain(processors=("Nexus", "Google Antigravity")),
        )
    if isinstance(route, CodexPersonalRoute):
        return (
            "Codex",
            SubscriptionBilling(),
            PrivacyDisclosure(
                summary=(
                    "Uses your Codex subscription. Nexus shares task context with Codex and limits "
                    "the agent to declared application tools. These can read permitted library "
                    "content, search and read public web pages, and create additive content when "
                    "the task permits it."
                ),
                retention="OpenAI Codex account retention applies.",
                training="Nexus does not opt your content into model training.",
            ),
            ProcessorChain(processors=("Nexus", "OpenAI Codex")),
        )
    provider = route.provider
    label, processor = _PROVIDERS[provider]
    return (
        label,
        MeteredApiBilling(),
        PrivacyDisclosure(
            summary="Requests use the operator-managed API credential for this route.",
            retention=(
                "Fable requires 30-day retention unless Anthropic expressly authorizes zero "
                "retention. Other Claude models use the operator account's retention terms."
                if provider == "anthropic"
                else "The configured provider account's retention terms apply."
            ),
            training="Nexus requests no provider training use where the route supports it.",
        ),
        ProcessorChain(processors=("Nexus", processor)),
    )


def _value[T](value: RuntimePresent[T] | object) -> T | None:
    return value.value if isinstance(value, RuntimePresent) else None
