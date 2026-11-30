"""Client-defect report schema.

Validated at the route edge and logged, never persisted. Keys are snake_case so
the BFF can forward them without aliases.
"""

from typing import Annotated

from pydantic import Field

from nexus.schemas.closed import Closed


class ClientDefectRequest(Closed):
    """One bounded structural failure report; no exception or request payload."""

    release: str = Field(min_length=1, max_length=128)
    pane_id: str = Field(min_length=1, max_length=128)
    visit_id: str = Field(min_length=1, max_length=128)
    error_code: str = Field(pattern=r"^[A-Za-z][A-Za-z0-9_.:-]{0,127}$")
    request_id: Annotated[str, Field(min_length=1, max_length=200)] | None
    component_stack: str = Field(max_length=8000)


class ClientDefectAccepted(Closed):
    """The accepted beacon has no response fields."""
