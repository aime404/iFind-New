"""Pydantic v2 schemas for ownership claims, evidence, decisions, and appeals."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

EvidenceType = Literal[
    "description",
    "hidden_feature",
    "photograph",
    "receipt",
    "serial_number",
    "purchase_record",
    "identifying_mark",
]


class ClaimEvidenceIn(BaseModel):
    evidence_type: EvidenceType
    description: str = Field(min_length=3, max_length=2000)
    cloudinary_public_id: str | None = Field(default=None, max_length=255)
    mime_type: str | None = Field(default=None, max_length=64)
    file_size_bytes: int | None = Field(default=None, ge=1, le=10 * 1024 * 1024)


class ClaimEvidenceOut(BaseModel):
    id: uuid.UUID
    evidence_type: str
    description: str
    cloudinary_public_id: str | None
    created_at: datetime


class SubmitClaimRequest(BaseModel):
    evidence: list[ClaimEvidenceIn] = Field(min_length=1, max_length=10)


class ClaimOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID
    report_id: uuid.UUID
    claimant_id: uuid.UUID | None
    status: str
    release_authorized: bool
    created_at: datetime
    evidence: list[ClaimEvidenceOut] = []
    handover_id: uuid.UUID | None = None


class DecideClaimRequest(BaseModel):
    decision: Literal["approved", "rejected", "disputed", "inconclusive_held"]
    reason: str = Field(min_length=3, max_length=1000)


class ClaimDecisionOut(BaseModel):
    id: uuid.UUID
    claim_id: uuid.UUID
    decision: str
    decider_pseudonym: str
    reason: str
    created_at: datetime
    handover_id: uuid.UUID | None = None


class SubmitClaimAppealRequest(BaseModel):
    reason: str = Field(min_length=5, max_length=2000)


class DecideClaimAppealRequest(BaseModel):
    decision: Literal["upheld", "overturned", "dismissed"]
    decision_notes: str = Field(min_length=3, max_length=2000)


class ClaimAppealOut(BaseModel):
    id: uuid.UUID
    claim_id: uuid.UUID
    campus_id: uuid.UUID | None = None
    appellant_id: uuid.UUID | None = None
    status: str
    reason: str
    assigned_reviewer_id: uuid.UUID | None = None
    decision_notes: str | None = None
    created_at: datetime
    decided_at: datetime | None = None
