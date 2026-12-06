"""User-related Pydantic schemas.

Contains request and response models for user endpoints.
"""

from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from nexus.schemas.collection_order import OrderRevision

DISPLAY_NAME_MAX_LENGTH = 100
READING_BRIEF_MAX_LENGTH = 8000


class UserSearchOut(BaseModel):
    """One person found by people search; `email` only when the query was it exactly."""

    user_id: UUID
    email: str | None
    display_name: str | None


class UserProfileOut(BaseModel):
    """Authenticated account profile returned by GET and PATCH /me."""

    user_id: UUID
    default_library_id: UUID
    email: str | None
    display_name: str | None
    display_name_version: OrderRevision
    calendar_time_zone: str
    calendar_time_zone_version: OrderRevision
    cards_new_per_day: int
    cards_new_per_day_version: OrderRevision
    created_at: datetime
    chat_deletion_revision: OrderRevision
    reading_brief: str | None
    reading_brief_version: OrderRevision
    email_ingest_address: str | None = None

    model_config = ConfigDict(json_schema_serialization_defaults_required=True)


class UpdateProfileRequest(BaseModel):
    """Request body for PATCH /me."""

    display_name: str | None = Field(
        default=None,
        max_length=DISPLAY_NAME_MAX_LENGTH,
        description="Display name (1-100 chars, or null to clear)",
    )
    calendar_time_zone: str | None = Field(
        default=None,
        min_length=1,
        max_length=100,
        description="IANA timezone used to resolve account-local calendar dates",
    )

    cards_new_per_day: int | None = Field(default=None, strict=True, ge=0, le=100)

    reading_brief: str | None = Field(default=None, max_length=READING_BRIEF_MAX_LENGTH)
    expected_display_name_version: OrderRevision | None = None
    expected_calendar_time_zone_version: OrderRevision | None = None
    expected_cards_new_per_day_version: OrderRevision | None = None
    expected_reading_brief_version: OrderRevision | None = None

    @field_validator("reading_brief")
    @classmethod
    def blank_brief_is_absent(cls, value: str | None) -> str | None:
        return value if value is not None and value.strip() else None

    @field_validator("calendar_time_zone", mode="before")
    @classmethod
    def validate_calendar_time_zone(cls, value: object) -> object:
        if value is None:
            raise ValueError("calendar_time_zone cannot be null")
        if not isinstance(value, str):
            return value
        try:
            ZoneInfo(value)
        except (ValueError, ZoneInfoNotFoundError) as exc:
            raise ValueError("calendar_time_zone must be an IANA timezone") from exc
        return value

    @model_validator(mode="after")
    def require_profile_field(self) -> "UpdateProfileRequest":
        if not self.model_fields_set:
            raise ValueError("At least one profile field is required")
        if "cards_new_per_day" in self.model_fields_set and self.cards_new_per_day is None:
            raise ValueError("cards_new_per_day cannot be null")
        for field, expected in (
            ("display_name", self.expected_display_name_version),
            ("calendar_time_zone", self.expected_calendar_time_zone_version),
            ("cards_new_per_day", self.expected_cards_new_per_day_version),
            ("reading_brief", self.expected_reading_brief_version),
        ):
            guard = f"expected_{field}_version"
            supplied = field in self.model_fields_set
            if supplied != (guard in self.model_fields_set) or (supplied and expected is None):
                raise ValueError(f"{field} and its expected version are required together")
        return self
