"""Generation wire: exact selections, route disclosure, readiness, the catalog, chat failures."""

from __future__ import annotations

from datetime import datetime
from typing import Annotated, Literal, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from nexus.config import GenerationApiProvider


class _Frozen(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)


def _aware(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("generation catalog instants must be timezone-aware")
    return value


ModelKey = Annotated[str, Field(min_length=1, max_length=256, pattern=r"^[^\s]+$")]
ReasoningKey = Annotated[str, Field(pattern=r"^[!-~]{1,64}$")]
ReasoningMode = Annotated[str, Field(min_length=1, max_length=64)]
GenerationMaker = Literal["OpenAI", "Anthropic", "Google", "DeepSeek", "xAI"]


class CodexPersonalSelection(_Frozen):
    route: Literal["CodexPersonal"]
    model: ModelKey
    reasoning: ReasoningKey


class AntigravityPersonalSelection(_Frozen):
    route: Literal["AntigravityPersonal"]
    model: ModelKey
    reasoning: ReasoningKey


class ProviderApiSelection(_Frozen):
    route: Literal["ProviderApi"]
    model_ref: ModelKey
    reasoning: ReasoningKey


GenerationSelection = Annotated[
    CodexPersonalSelection | AntigravityPersonalSelection | ProviderApiSelection,
    Field(discriminator="route"),
]


class SubscriptionBilling(_Frozen):
    kind: Literal["Subscription"] = "Subscription"
    label: Literal["Codex subscription", "Antigravity subscription"] = "Codex subscription"


class MeteredApiBilling(_Frozen):
    kind: Literal["MeteredApi"] = "MeteredApi"
    label: Literal["Metered API"] = "Metered API"


class PrivacyDisclosure(_Frozen):
    summary: str = Field(min_length=1, max_length=1_000)
    retention: str = Field(min_length=1, max_length=1_000)
    training: str = Field(min_length=1, max_length=1_000)


class ProcessorChain(_Frozen):
    processors: tuple[str, ...] = Field(min_length=1, max_length=4)


class SelectionPresentation(_Frozen):
    route_label: str = Field(min_length=1, max_length=128)
    model_label: str = Field(min_length=1, max_length=256)
    reasoning_label: str = Field(min_length=1, max_length=256)
    billing: Annotated[SubscriptionBilling | MeteredApiBilling, Field(discriminator="kind")]
    privacy: PrivacyDisclosure
    processor_chain: ProcessorChain


ReadinessCode = Literal[
    "codex_host_unavailable",
    "required_tool_unavailable",
]


class Ready(_Frozen):
    kind: Literal["Ready"] = "Ready"
    last_checked: datetime

    _aware = field_validator("last_checked")(_aware)


class OperatorActionRequired(_Frozen):
    kind: Literal["OperatorActionRequired"] = "OperatorActionRequired"
    code: ReadinessCode
    explanation: str = Field(min_length=1, max_length=1_000)
    action: str = Field(min_length=1, max_length=500)
    last_checked: datetime

    _aware = field_validator("last_checked")(_aware)


class TemporarilyUnavailable(_Frozen):
    kind: Literal["TemporarilyUnavailable"] = "TemporarilyUnavailable"
    code: ReadinessCode
    explanation: str = Field(min_length=1, max_length=1_000)
    action: str = Field(min_length=1, max_length=500)
    last_checked: datetime

    _aware = field_validator("last_checked")(_aware)


Readiness = Annotated[
    Ready | OperatorActionRequired | TemporarilyUnavailable, Field(discriminator="kind")
]


class Selectable(_Frozen):
    kind: Literal["Selectable"] = "Selectable"


class Ineligible(_Frozen):
    kind: Literal["Ineligible"] = "Ineligible"
    code: Literal["unsupported_capability", "selection_not_configured"]
    explanation: str = Field(min_length=1, max_length=1_000)


NonSelectableState = Annotated[
    Ineligible | OperatorActionRequired | TemporarilyUnavailable, Field(discriminator="kind")
]
SelectionState = Annotated[
    Selectable | Ineligible | OperatorActionRequired | TemporarilyUnavailable,
    Field(discriminator="kind"),
]


class CodexPersonalRoute(_Frozen):
    kind: Literal["CodexPersonal"] = "CodexPersonal"


class AntigravityPersonalRoute(_Frozen):
    kind: Literal["AntigravityPersonal"] = "AntigravityPersonal"


class ProviderApiRoute(_Frozen):
    kind: Literal["ProviderApi"] = "ProviderApi"
    provider: GenerationApiProvider


GenerationRoute = Annotated[
    CodexPersonalRoute | AntigravityPersonalRoute | ProviderApiRoute, Field(discriminator="kind")
]


class GenerationReasoningRow(_Frozen):
    key: ReasoningKey
    mode: ReasoningMode | None
    mode_label: str | None = Field(min_length=1, max_length=64)
    effort: str = Field(min_length=1, max_length=64)
    effort_label: str = Field(min_length=1, max_length=64)
    effort_order: int = Field(ge=0)
    chat_default: bool
    readiness: Readiness
    chat_state: SelectionState

    @model_validator(mode="after")
    def _mode_has_label(self) -> Self:
        if (self.mode is None) != (self.mode_label is None):
            raise ValueError("generation mode and its label must be absent together")
        return self


class GenerationFamily(_Frozen):
    key: ModelKey
    label: str = Field(min_length=1, max_length=256)


class GenerationModelRow(_Frozen):
    key: ModelKey
    label: str = Field(min_length=1, max_length=256)
    maker: GenerationMaker
    family: GenerationFamily
    description: str = Field(min_length=1, max_length=1_000)
    source_context_window: int | None
    source_max_output_tokens: int | None
    effective_chat_context_budget_tokens: int = Field(gt=0)
    effective_chat_output_budget_tokens: int = Field(gt=0)
    readiness: Readiness
    input_modalities: tuple[Literal["text", "image"], ...] = Field(min_length=1)
    reasoning: tuple[GenerationReasoningRow, ...] = Field(min_length=1)

    @model_validator(mode="after")
    def _reasoning_rows_valid(self) -> Self:
        keys = [row.key for row in self.reasoning]
        if len(set(keys)) != len(keys):
            raise ValueError("generation reasoning rows must be unique")
        if len({(row.mode, row.effort) for row in self.reasoning}) != len(keys):
            raise ValueError("generation efforts must be unique within each mode")
        if len({(row.mode, row.effort_order) for row in self.reasoning}) != len(keys):
            raise ValueError("generation effort ordinals must be unique within each mode")
        default_modes = [row.mode for row in self.reasoning if row.chat_default]
        if len(set(default_modes)) != len(default_modes):
            raise ValueError("generation chat defaults must be unique within each mode")
        labels: dict[str | None, str | None] = {}
        for row in self.reasoning:
            if labels.setdefault(row.mode, row.mode_label) != row.mode_label:
                raise ValueError("generation mode labels must be consistent")
        return self


class GenerationCatalogRoute(_Frozen):
    route: GenerationRoute
    label: str = Field(min_length=1, max_length=128)
    readiness: Readiness
    billing: Annotated[SubscriptionBilling | MeteredApiBilling, Field(discriminator="kind")]
    privacy: PrivacyDisclosure
    processor_chain: ProcessorChain
    models: tuple[GenerationModelRow, ...]

    @model_validator(mode="after")
    def _families_unique(self) -> Self:
        if len({model.family.key for model in self.models}) != len(self.models):
            raise ValueError("generation model families must be unique within a route")
        return self


class ChatSeed(_Frozen):
    selection: GenerationSelection
    state: SelectionState
    presentation: SelectionPresentation | None


class GenerationCatalog(_Frozen):
    observed_at: datetime
    chat_seed: ChatSeed
    routes: tuple[GenerationCatalogRoute, ...] = Field(min_length=1)

    _aware = field_validator("observed_at")(_aware)

    @model_validator(mode="after")
    def _family_labels_consistent(self) -> Self:
        labels: dict[str, str] = {}
        for route in self.routes:
            for model in route.models:
                family = model.family
                if labels.setdefault(family.key, family.label) != family.label:
                    raise ValueError("generation family labels must be consistent across routes")
        return self


class RunSelectionOut(_Frozen):
    selection: GenerationSelection
    display_at_dispatch: SelectionPresentation


class InvalidGenerationSelection(_Frozen):
    code: Literal["InvalidGenerationSelection"] = "InvalidGenerationSelection"
    field: str | None
    explanation: str = Field(min_length=1, max_length=1_000)


class GenerationSelectionUnavailable(_Frozen):
    code: Literal["GenerationSelectionUnavailable"] = "GenerationSelectionUnavailable"
    selection: GenerationSelection
    state: NonSelectableState
