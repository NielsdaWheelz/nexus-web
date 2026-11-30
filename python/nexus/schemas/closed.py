"""Shared field policy for closed pydantic models."""

from pydantic import BaseModel


class Closed(BaseModel, extra="forbid"):
    """Reject fields outside the declared model."""
