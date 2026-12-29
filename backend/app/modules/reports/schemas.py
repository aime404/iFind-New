"""Pydantic v2 schemas for lost & found report creation, photo uploads, and public browsing."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl

ALLOWED_IMAGE_MIMES: frozenset[str] = frozenset({"image/jpeg", "image/png", "image/webp"})
MAX_IMAGE_BYTES = 5 * 1024 * 1024


class ReportImageOut(BaseModel):
    id: uuid.UUID
    image_url: str
    moderation_status: str
    display_order: int


class AttachReportImageRequest(BaseModel):
    cloudinary_public_id: str = Field(min_length=3, max_length=255)
    image_url: HttpUrl
    mime_type: str = Field(min_length=5, max_length=64)
    file_size_bytes: int = Field(ge=1, le=MAX_IMAGE_BYTES)
    display_order: int = Field(default=0, ge=0, le=10)


class ModerateReportImageRequest(BaseModel):
    status: Literal["approved", "flagged", "removed"]
    reason: str = Field(min_length=3, max_length=500)


class UploadSignatureResponse(BaseModel):
    configured: bool
    cloud_name: str | None
    api_key: str | None
    timestamp: int
    folder: str
    signature: str | None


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
    images: list[ReportImageOut] = []


class ReportOwnOut(ReportPublicOut):
    """Reporter's own report view including private distinguishing_features."""

    distinguishing_features: str | None = None
