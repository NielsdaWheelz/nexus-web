"""Account-wide last accepted chat generation identity."""

from typing import Self

from pydantic import BaseModel, ConfigDict, model_validator

from nexus.schemas.collection_order import OrderRevision
from nexus.schemas.llm import GenerationRoute, GenerationSelection


class ChatSelectionChoice(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)

    route: GenerationRoute
    selection: GenerationSelection

    @model_validator(mode="after")
    def _matching_route(self) -> Self:
        if self.route.kind != self.selection.route:
            raise ValueError("chat selection route must match its selection")
        return self


class RememberedChatSelection(ChatSelectionChoice):
    revision: OrderRevision


class ChatSelectionOut(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, strict=True)

    last_used: RememberedChatSelection | None
