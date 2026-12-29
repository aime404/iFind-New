"""Pydantic v2 schemas for persistent notifications and delivery preferences."""

import uuid
from datetime import datetime

from pydantic import BaseModel


class NotificationOut(BaseModel):
    id: uuid.UUID
    event_type: str
    is_mandatory: bool
    title: str
    body: str
    read_at: datetime | None
    created_at: datetime


class UnreadCountOut(BaseModel):
    unread_count: int


class NotificationPreferencesOut(BaseModel):
    email_enabled: bool
    in_app_enabled: bool


class UpdateNotificationPreferencesRequest(BaseModel):
    email_enabled: bool | None = None
    in_app_enabled: bool | None = None
