"""Pydantic v2 schemas for lost & found report creation and public-redacted browsing."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class CreateReportRequest(BaseModel):
    campus_id: uuid.UUID
    report_type: Literal["lost", "found"]
    category_id: uuid.UUID
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=10, max_length=2000)
    distinguishing_features: str | None = Field(default=None, max_length=1000)
    approximate_location: str = Field(min_length=2, max_length=200)
    event_date: datetime


class ReportPublicOut(BaseModel):
    """Publicly safe report representation (reporter PII & distinguishing_features redacted)."""

    id: uuid.UUID
    campus_id: uuid.UUID
    report_type: str
    category_id: uuid.UUID
    title: str
    description: str
    approximate_location: str
    event_date: datetime
    listing_status: str
    created_at: datetime


class ReportOwnOut(ReportPublicOut):
    """Reporter's own report view including private distinguishing_features."""

    distinguishing_features: str | None = None
