"""Developer-owned operation bounds and chat editor preferences.

No tier, fallback or substitution: a background operation runs only its listed
Codex selection, except that the operator may put metadata research on the
Antigravity subscriber's qualified tuple for that subscriber's own jobs; chat runs
the user's selection and keeps its exact initial seed. The route is fixed before
dispatch, and a failure on it never retries elsewhere.
Route and effort defaults affect editor choices, never eligibility.
Budgets that no route enforces are not recorded.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, Final, Literal, get_args
from uuid import UUID

from nexus.config import GenerationApiProvider, get_settings
from nexus.schemas.llm import (
    AntigravityPersonalSelection,
    CodexPersonalSelection,
    GenerationModelDefault,
    GenerationSelection,
)
from nexus.services.generation.contract import BackgroundOperation, Operation, OwnerKind

if TYPE_CHECKING:
    from nexus.services.tools.memory import MemoryClientConfig


@dataclass(frozen=True, slots=True)
class OperationPolicy:
    owner_kind: OwnerKind
    selection: GenerationSelection
    output: Literal["Text", "StrictJson"]
    timeout_seconds: int
    input_max_bytes: int
    tool_plans: frozenset[str]


CHAT_CONTEXT_BUDGET_TOKENS: Final = 400_000
CHAT_OUTPUT_BUDGET_TOKENS: Final = 32_000
# One provider generation may take this many model turns (D3); none was bounded before.
PROVIDER_MAX_TURNS: Final = 24
MEMORY_PLANS: Final = frozenset({"ChatMemoryRead", "ChatMemoryReadSave"})

_CHAT_SEED_MODEL = GenerationModelDefault(model_key="gpt-6.2-sol", mode=None)
_CHAT_SEED_EFFORT = "xhigh"

_CHAT_MODEL_DEFAULTS: dict[GenerationApiProvider | None, GenerationModelDefault] = {
    None: _CHAT_SEED_MODEL,
    "openai": GenerationModelDefault(model_key="openai:gpt-6.2-sol", mode="standard"),
    "anthropic": GenerationModelDefault(model_key="anthropic:claude-sonnet-5-5", mode="adaptive"),
    "gemini": GenerationModelDefault(model_key="gemini:gemini-4-hydrogen", mode=None),
    "deepseek": GenerationModelDefault(model_key="deepseek:deepseek-flash", mode=None),
    "xai": GenerationModelDefault(model_key="xai:grok-4.7", mode=None),
}
_CHAT_EFFORT_DEFAULTS: dict[tuple[GenerationApiProvider | None, str, str | None], str] = {
    (None, "gpt-6.2-astra", None): "xhigh",
    (None, _CHAT_SEED_MODEL.model_key, _CHAT_SEED_MODEL.mode): _CHAT_SEED_EFFORT,
    (None, "gpt-6.1-terra", None): "low",
    (None, "gpt-6-luna", None): "xhigh",
    ("openai", "openai:gpt-6.2-astra", "standard"): "xhigh",
    ("openai", "openai:gpt-6.2-astra", "pro"): "xhigh",
    ("openai", "openai:gpt-6.2-sol", "standard"): "xhigh",
    ("openai", "openai:gpt-6.2-sol", "pro"): "xhigh",
    ("openai", "openai:gpt-6.1-terra", "standard"): "medium",
    ("openai", "openai:gpt-6-luna", "standard"): "xhigh",
    ("openai", "openai:gpt-6-luna", "pro"): "xhigh",
    ("anthropic", "anthropic:claude-fable-5-2", "adaptive"): "xhigh",
    ("anthropic", "anthropic:claude-opus-5-5", "adaptive"): "xhigh",
    ("anthropic", "anthropic:claude-sonnet-5-5", "adaptive"): "xhigh",
    ("anthropic", "anthropic:claude-haiku-5-5", "adaptive"): "medium",
    ("gemini", "gemini:gemini-4-carbon", None): "medium",
    ("gemini", "gemini:gemini-4-neon", None): "high",
    ("gemini", "gemini:gemini-4-hydrogen", None): "high",
    ("gemini", "gemini:gemini-3.5-flash-lite", None): "minimal",
    ("deepseek", "deepseek:deepseek-flash", None): "high",
    ("deepseek", "deepseek:deepseek-v4-pro", None): "high",
    ("xai", "xai:grok-4.7", None): "high",
}

# operation, owner, model, reasoning, whole-generation timeout s, input KiB.
# every background operation is strict JSON over Codex Personal.
_BACKGROUND: tuple[tuple[BackgroundOperation, OwnerKind, str, str, int, int], ...] = (
    ("metadata_enrichment", "media_enrichment", "gpt-6-luna", "xhigh", 300, 32),
    ("part_discovery", "part_discovery", "gpt-6.2-sol", "xhigh", 300, 256),
    ("media_title", "media_enrichment", "gpt-6-luna", "low", 120, 256),
    ("media_summary", "media_summary", "gpt-6-luna", "low", 120, 256),
    ("connection_discovery", "connection_discovery_scan", "gpt-6-luna", "low", 120, 256),
    ("oracle", "oracle_reading", "gpt-6.2-sol", "medium", 180, 256),
    ("selection_curation", "suggestion_feed", "gpt-6.2-sol", "medium", 180, 256),
)


def _codex(model: str, reasoning: str) -> CodexPersonalSelection:
    return CodexPersonalSelection(route="CodexPersonal", model=model, reasoning=reasoning)


_TABLE: dict[Operation, OperationPolicy] = {
    "chat": OperationPolicy(
        owner_kind="chat_run",
        selection=_codex(_CHAT_SEED_MODEL.model_key, _CHAT_SEED_EFFORT),
        output="Text",
        timeout_seconds=900,
        input_max_bytes=512 * 1024,
        tool_plans=frozenset({"ChatReadAdditiveWrite", *MEMORY_PLANS}),
    ),
    **{
        operation: OperationPolicy(
            owner_kind=owner,
            selection=_codex(model, reasoning),
            output="StrictJson",
            timeout_seconds=timeout,
            input_max_bytes=kib * 1024,
            tool_plans=frozenset(
                {"MetadataResearch"}
                if operation == "metadata_enrichment"
                else {"SelectionRead"}
                if operation == "selection_curation"
                else ()
            ),
        )
        for operation, owner, model, reasoning, timeout, kib in _BACKGROUND
    },
}


def policy(operation: Operation) -> OperationPolicy:
    return _TABLE[operation]


def policy_selection(operation: Operation, requester: UUID) -> GenerationSelection:
    """The route ``operation`` runs for ``requester`` when its caller names none."""

    settings = get_settings()
    chosen = settings.antigravity_metadata_model
    if (
        operation == "metadata_enrichment"
        and chosen is not None
        and requester == settings.antigravity_chat_owner
    ):
        return AntigravityPersonalSelection(
            route="AntigravityPersonal", model=chosen.model, reasoning=chosen.effort
        )
    return _TABLE[operation].selection


def chat_model_default(provider: GenerationApiProvider | None) -> GenerationModelDefault:
    return _CHAT_MODEL_DEFAULTS[provider]


def chat_effort_default(
    provider: GenerationApiProvider | None, model_key: str, mode: str | None
) -> str | None:
    return _CHAT_EFFORT_DEFAULTS.get((provider, model_key, mode))


def chat_tool_plan(
    memory: MemoryClientConfig | None, *, user_id: UUID, processors: tuple[str, ...]
) -> str:
    """The chat plan: shared memory only for its owner on a route its config allows."""

    if memory is not None and memory.allows(user_id, processors):
        return "ChatMemoryReadSave" if memory.admit else "ChatMemoryRead"
    return "ChatReadAdditiveWrite"


def validate_policy() -> None:
    """Fail startup when the table is not total or names a plan that does not exist."""

    # The tool contract loads only during full composition; workers import the table alone.
    from nexus.services.tools.contract import PLANS

    if set(_TABLE) != {"chat", *get_args(BackgroundOperation.__value__)}:
        raise AssertionError("the generation operation table is not total")
    if set(_CHAT_MODEL_DEFAULTS) != {None, *get_args(GenerationApiProvider.__value__)}:
        raise AssertionError("the chat route preference table is not total")
    for operation, entry in _TABLE.items():
        if not entry.tool_plans <= PLANS.keys():
            raise AssertionError(f"{operation} names a tool plan that does not exist")
