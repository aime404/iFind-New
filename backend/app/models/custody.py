"""Physical custody, receiver PINs, custody transfers, handovers, and independent confirmations."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class CustodyRecord(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "custody_records"

    campus_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("campuses.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    report_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("reports.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )
    exchange_point_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exchange_points.id", ondelete="RESTRICT"), nullable=False
    )
    item_reference_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    qr_enabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    intake_registered_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    physically_received_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    receiver_acknowledgement_status: Mapped[str] = mapped_column(
        String(32), default="pending_acknowledgement", nullable=False
    )
    receiver_acknowledgement_method: Mapped[str] = mapped_column(String(32), nullable=False)
    receiver_acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    witness_approved_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    witness_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    witness_evidence_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    current_custodian_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    is_after_hours_deposit: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    after_hours_facility_ref: Mapped[str | None] = mapped_column(String(128), nullable=True)

    storage_location: Mapped[str] = mapped_column(String(150), nullable=False)
    intake_condition: Mapped[str] = mapped_column(Text, nullable=False)
    intake_photos: Mapped[list] = mapped_column(JSONB, nullable=False, default=list)
    custody_status: Mapped[str] = mapped_column(String(40), default="in_custody", nullable=False)
    disposition_status: Mapped[str] = mapped_column(String(40), default="not_due", nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    retention_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    disposition_approved_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    disposition_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    disposition_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CustodyReceiverPin(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "custody_receiver_pins"
    __table_args__ = (
        Index(
            "uq_one_active_pin_per_custody",
            "custody_record_id",
            unique=True,
            postgresql_where=text("used_at IS NULL AND invalidated_at IS NULL"),
        ),
    )

    custody_record_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("custody_records.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    target_staff_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    pin_hash: Mapped[str] = mapped_column(String(128), unique=True, nullable=False)
    delivery_channel: Mapped[str] = mapped_column(String(16), nullable=False)
    delivery_status: Mapped[str] = mapped_column(String(24), default="pending", nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    attempt_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    max_attempts: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    invalidated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class CustodyTransfer(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "custody_transfers"

    campus_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("campuses.id", ondelete="RESTRICT"), nullable=False
    )
    custody_record_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("custody_records.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    from_custodian_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    to_custodian_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    authorization_type: Mapped[str] = mapped_column(String(32), nullable=False)
    authorization_ref_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    from_location: Mapped[str] = mapped_column(String(150), nullable=False)
    to_location: Mapped[str] = mapped_column(String(150), nullable=False)
    condition_notes: Mapped[str] = mapped_column(Text, nullable=False)
    transferred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class Handover(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "handovers"
    __table_args__ = (
        CheckConstraint(
            "expected_releaser_id IS DISTINCT FROM expected_recipient_id",
            name="ck_handovers_distinct_participants",
        ),
        CheckConstraint(
            "(status = 'completed' AND receipt_number IS NOT NULL) OR "
            "(status != 'completed' AND receipt_number IS NULL)",
            name="ck_handovers_receipt_only_when_completed",
        ),
    )

    campus_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("campuses.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    report_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("reports.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )
    claim_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("claims.id", ondelete="RESTRICT"),
        unique=True,
        nullable=False,
    )
    pathway: Mapped[str] = mapped_column(String(24), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending_confirmation", nullable=False)
    authorized_by_admin_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    expected_releaser_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    expected_recipient_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    receipt_number: Mapped[str | None] = mapped_column(String(64), unique=True, nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failure_or_cancel_reason: Mapped[str | None] = mapped_column(Text, nullable=True)


class HandoverConfirmation(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "handover_confirmations"
    __table_args__ = (
        UniqueConstraint("handover_id", "confirmation_role", name="uq_handover_confirmation_role"),
        UniqueConstraint("handover_id", "actor_user_id", name="uq_handover_confirmation_actor"),
        CheckConstraint(
            "(pathway = 'direct_handover' AND confirmation_role IN ('finder_given', 'owner_received')) OR "
            "(pathway = 'custodian_handover' AND confirmation_role IN ('custodian_released', 'owner_collected'))",
            name="ck_handover_confirmation_pathway_role",
        ),
    )

    handover_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("handovers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    pathway: Mapped[str] = mapped_column(String(24), nullable=False)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_pseudonym: Mapped[str] = mapped_column(String(64), nullable=False)
    confirmation_role: Mapped[str] = mapped_column(String(32), nullable=False)
    authorization_ref_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    confirmed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
