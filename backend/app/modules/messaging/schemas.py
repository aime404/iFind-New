"""Pydantic v2 schemas for private 1-to-1 messaging, blocking, moderation, and WS tickets."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class StartConversationRequest(BaseModel):
    report_id: uuid.UUID
    other_user_id: uuid.UUID | None = None


class ConversationOut(BaseModel):
    id: uuid.UUID
    campus_id: uuid.UUID
    report_id: uuid.UUID
    participant_low_id: uuid.UUID
    participant_high_id: uuid.UUID
    other_participant_id: uuid.UUID
    other_participant_name: str
    unread_count: int
    last_message_at: datetime | None
    created_at: datetime


class SendMessageRequest(BaseModel):
    body: str = Field(min_length=1, max_length=2000)
    attachment_url: str | None = Field(default=None, max_length=512)


class MessageOut(BaseModel):
    id: uuid.UUID
    conversation_id: uuid.UUID
    sender_id: uuid.UUID | None
    body: str
    attachment_url: str | None
    is_read: bool
    read_at: datetime | None
    created_at: datetime


class WsTicketOut(BaseModel):
    ticket: str
    expires_in: int


class ReportMessageRequest(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)


class MessageReportOut(BaseModel):
    id: uuid.UUID
    message_id: uuid.UUID
    conversation_id: uuid.UUID
    campus_id: uuid.UUID
    reported_by: uuid.UUID | None
    message_body: str
    reason: str
    moderation_status: str
    reviewed_by: uuid.UUID | None
    created_at: datetime


class DecideMessageReportRequest(BaseModel):
    status: Literal["dismissed", "action_taken"]
    notes: str | None = Field(default=None, max_length=500)
