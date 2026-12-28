"""Campus and official exchange point SQLAlchemy 2.0 models."""

import uuid
from datetime import datetime

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utc_now


class Campus(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "campuses"

    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    exchange_points: Mapped[list[ExchangePoint]] = relationship(back_populates="campus")


class ExchangePoint(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "exchange_points"
    __table_args__ = (
        UniqueConstraint("id", "campus_id", name="uq_exchange_points_id_campus"),
        Index(
            "uq_one_active_official_exchange_point_per_campus",
            "campus_id",
            unique=True,
            postgresql_where=text("point_type = 'official_central' AND status = 'active'"),
        ),
    )

    campus_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("campuses.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    point_type: Mapped[str] = mapped_column(String(32), nullable=False, default="official_central")
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    building_location: Mapped[str] = mapped_column(String(200), nullable=False)
    operating_hours_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    after_hours_facility_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="active")
    replaced_by_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exchange_points.id", ondelete="SET NULL"), nullable=True
    )
    retired_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    campus: Mapped[Campus] = relationship(back_populates="exchange_points")


class ExchangePointTransition(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "exchange_point_transitions"

    campus_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("campuses.id", ondelete="RESTRICT"), nullable=False
    )
    old_exchange_point_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exchange_points.id", ondelete="RESTRICT"), nullable=False
    )
    new_exchange_point_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exchange_points.id", ondelete="RESTRICT"), nullable=False
    )
    authorized_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    outstanding_items_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    transfer_confirmed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending_transfer")
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
