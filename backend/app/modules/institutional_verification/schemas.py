"""Pydantic v2 schemas for institutional verification applications and Admin review."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class CreateVerificationApplicationRequest(BaseModel):
    submitted_data: dict[str, Any] = Field(min_length=1)
    supporting_docs: list[str] = Field(default_factory=list, max_length=5)


class VerificationApplicationUserOut(BaseModel):
    """Returned to applicant on submission only (no progress-tracking endpoint for users)."""

    id: uuid.UUID
    campus_id: uuid.UUID
    status: str
    created_at: datetime


class VerificationApplicationAdminOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID | None
    campus_id: uuid.UUID
    submitted_data: dict[str, Any]
    supporting_docs: list[Any]
    status: str
    reviewed_by: uuid.UUID | None
    reviewed_at: datetime | None
    rejection_reason: str | None
    created_at: datetime


class DecideVerificationApplicationRequest(BaseModel):
    decision: Literal["approve", "reject"]
    reason: str = Field(min_length=3, max_length=1000)
    internal_notes: str | None = Field(default=None, max_length=2000)
