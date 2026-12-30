"""Pydantic v2 schemas for Admin/Super Admin dashboard, governance, discipline, and legal holds."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class DashboardMetricsOut(BaseModel):
    active_reports: int
    open_claims: int
    pending_verifications: int
    custody_inventory: int
    overdue_custody_items: int
    pending_handovers: int
    pending_claim_appeals: int
    pending_disciplinary_appeals: int
    pending_message_reports: int


class CreateCampusRequest(BaseModel):
    code: str = Field(min_length=2, max_length=32)
    name: str = Field(min_length=3, max_length=150)
    city: str = Field(min_length=2, max_length=100)


class UpdateCampusRequest(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=150)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    is_active: bool | None = None


class AdminAssignmentRequest(BaseModel):
    admin_user_id: uuid.UUID
    campus_id: uuid.UUID
    notes: str | None = Field(default=None, max_length=500)


class AdminAssignmentOut(BaseModel):
    id: uuid.UUID
    admin_user_id: uuid.UUID
    campus_id: uuid.UUID
    status: str
    granted_at: datetime
    revoked_at: datetime | None
    notes: str | None


class CustodianAssignmentRequest(BaseModel):
    user_id: uuid.UUID
    campus_id: uuid.UUID
    exchange_point_id: uuid.UUID | None = None
    valid_until: datetime | None = None
    notes: str | None = Field(default=None, max_length=500)


class RevokeRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class CustodianAssignmentOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    campus_id: uuid.UUID
    exchange_point_id: uuid.UUID | None
    status: str
    valid_from: datetime
    valid_until: datetime | None
    granted_at: datetime
    revoked_at: datetime | None


class TempCustodyAuthRequest(BaseModel):
    staff_user_id: uuid.UUID
    campus_id: uuid.UUID
    exchange_point_id: uuid.UUID | None = None
    effective_start_at: datetime
    expires_at: datetime
    grant_reason: str = Field(min_length=3, max_length=1000)


class TempCustodyAuthOut(BaseModel):
    id: uuid.UUID
    staff_user_id: uuid.UUID
    campus_id: uuid.UUID
    exchange_point_id: uuid.UUID | None
    effective_start_at: datetime
    expires_at: datetime
    status: str
    grant_reason: str
    revoked_at: datetime | None


class IssueDisciplineRequest(BaseModel):
    campus_id: uuid.UUID
    action_type: Literal["warning", "temporary_restriction", "suspension", "termination"]
    restricted_features: list[str] | None = None
    ends_at: datetime | None = None
    reason: str = Field(min_length=3, max_length=1000)


class DisciplinaryActionOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID | None
    user_id: uuid.UUID | None
    issued_by: uuid.UUID | None
    action_type: str
    status: str
    reason: str
    starts_at: datetime
    ends_at: datetime | None


class ReinstateUserRequest(BaseModel):
    campus_id: uuid.UUID
    reason: str = Field(min_length=3, max_length=500)


class SubmitDisciplinaryAppealRequest(BaseModel):
    disciplinary_action_id: uuid.UUID
    reason: str = Field(min_length=5, max_length=2000)


class DecideDisciplinaryAppealRequest(BaseModel):
    decision: Literal["upheld", "overturned"]
    decision_notes: str = Field(min_length=3, max_length=1000)


class DisciplinaryAppealOut(BaseModel):
    id: uuid.UUID
    disciplinary_action_id: uuid.UUID
    appellant_id: uuid.UUID | None
    decision: str
    reason: str
    decision_notes: str | None
    created_at: datetime
    decided_at: datetime | None


class LegalHoldTargetIn(BaseModel):
    data_category: Literal[
        "account_auth",
        "institutional_verification",
        "reports_images",
        "claims_evidence",
        "messaging_attachments",
        "custody_handovers_audit",
        "notifications_outbox",
    ]
    entity_type: Literal[
        "user",
        "report",
        "claim",
        "custody_record",
        "handover",
        "conversation",
        "message",
    ]
    entity_id: uuid.UUID
    expansion_mode: Literal["exact_only", "include_children_and_assets"] = "include_children_and_assets"


class PlaceLegalHoldRequest(BaseModel):
    campus_id: uuid.UUID
    scope_targets: list[LegalHoldTargetIn] = Field(min_length=1)
    external_asset_refs: list[str] = Field(default_factory=list)
    reason: str = Field(min_length=5, max_length=1000)
    authority: str = Field(min_length=3, max_length=150)
    scope_description: str = Field(min_length=5, max_length=1000)


class ReleaseLegalHoldRequest(BaseModel):
    release_reason: str = Field(min_length=3, max_length=1000)


class LegalHoldOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID
    status: str
    authority: str
    reason: str
    placed_at: datetime
    released_at: datetime | None
    release_reason: str | None


class AuditLogOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID | None
    actor_pseudonym: str
    action: str
    entity_type: str
    entity_id: uuid.UUID | None
    metadata: dict[str, Any]
    created_at: datetime


class AdminReportOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID
    report_type: str
    title: str
    approximate_location: str
    listing_status: str
    is_frozen_by_suspension: bool
    created_at: datetime


class AdminHandoverOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID
    report_id: uuid.UUID
    claim_id: uuid.UUID
    pathway: str
    status: str
    expected_releaser_id: uuid.UUID | None
    expected_recipient_id: uuid.UUID | None
    receipt_number: str | None
    completed_at: datetime | None


class AdminUserSummaryOut(BaseModel):
    id: uuid.UUID
    full_name: str
    role: str
    primary_campus_id: uuid.UUID | None
    account_status: str
    eligibility_status: str
    deactivation_effective_at: datetime | None
    created_at: datetime


class CampusMetricsRowOut(BaseModel):
    campus_id: uuid.UUID
    campus_code: str
    campus_name: str
    is_active: bool
    active_reports: int
    open_claims: int
    custody_inventory: int
    overdue_custody_items: int
    active_admins: int


class SuperAdminOverviewOut(BaseModel):
    totals: DashboardMetricsOut
    campuses: list[CampusMetricsRowOut]
