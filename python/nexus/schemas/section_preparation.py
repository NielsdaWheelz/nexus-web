"""Section preparation's independent admission and outcome."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from nexus.schemas.closed import Closed
from nexus.schemas.imports import Classification, WaitingReason


class SectionPreparationAdmission(Closed):
    media_id: UUID
    job_id: UUID


class SectionPreparationOut(Closed):
    job_id: UUID
    classification: Classification
    status: Literal["Queued", "Processing"] | None
    waiting_reason: WaitingReason | None
    next_retry_at: datetime | None
    failure_code: str | None
