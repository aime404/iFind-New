"""Pydantic v2 schemas for user profile viewing and updates."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class IdentifierOut(BaseModel):
    identifier_type: str
    identifier_raw: str
    is_primary: bool
    is_verified: bool


class UserProfileOut(BaseModel):
    id: uuid.UUID
    full_name: str
    role: str
    primary_campus_id: uuid.UUID | None
    preferred_language: str
    account_status: str
    eligibility_status: str
    deactivation_requested_at: datetime | None = None
    deactivation_effective_at: datetime | None = None
    identifiers: list[IdentifierOut]


class UpdateProfileRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=150)
    preferred_language: Literal["en", "rw", "fr"] | None = None


class DeactivateAccountRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
