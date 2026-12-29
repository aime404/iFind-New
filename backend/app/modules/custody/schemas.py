"""Pydantic v2 schemas for custody intake, receiver acknowledgement, QR toggle, and handovers."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class CustodyIntakeRequest(BaseModel):
    report_id: uuid.UUID
    exchange_point_id: uuid.UUID
    physical_receiver_mode: Literal["self", "staff_ack", "handoff_pin"] = "self"
    physically_received_by_staff_id: uuid.UUID | None = None
    responsible_custodian_id: uuid.UUID | None = None
    is_after_hours_deposit: bool = False
    after_hours_facility_ref: str | None = Field(default=None, max_length=128)
    storage_location: str = Field(min_length=2, max_length=150)
    intake_condition: str = Field(min_length=3, max_length=1000)


class CustodyRecordOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID
    report_id: uuid.UUID
    exchange_point_id: uuid.UUID
    item_reference_code: str
    qr_enabled: bool
    intake_registered_by: uuid.UUID | None
    physically_received_by: uuid.UUID | None
    receiver_acknowledgement_status: str
    receiver_acknowledgement_method: str
    current_custodian_id: uuid.UUID | None
    storage_location: str
    custody_status: str
    received_at: datetime
    retention_due_at: datetime | None = None
    is_overdue: bool = False


class AcknowledgeReceiptRequest(BaseModel):
    method: Literal["staff_session_ack", "handoff_pin_verified"]
    handoff_pin: str | None = Field(default=None, min_length=4, max_length=12)


class ToggleQrRequest(BaseModel):
    enabled: bool


class HandoverConfirmationOut(BaseModel):
    id: uuid.UUID
    confirmation_role: str
    actor_pseudonym: str
    confirmed_at: datetime


class HandoverOut(BaseModel):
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
    confirmations: list[HandoverConfirmationOut] = []


class CancelHandoverRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)
