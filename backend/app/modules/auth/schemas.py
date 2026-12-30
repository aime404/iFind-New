"""Pydantic v2 schemas for student/staff registration, login, and session refresh."""

import uuid
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

from app.core.security import IdentifierType


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    account_type: Literal["student", "staff"]
    campus_id: uuid.UUID
    email: EmailStr
    phone_number: str | None = Field(default=None, max_length=32)
    registration_number: str | None = Field(default=None, max_length=64)
    password: str = Field(min_length=8, max_length=128)
    preferred_language: Literal["en", "rw", "fr"] = "en"


class LoginRequest(BaseModel):
    identifier_type: IdentifierType
    identifier: str = Field(min_length=2, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=16, max_length=512)


class LogoutRequest(BaseModel):
    refresh_token: str = Field(min_length=16, max_length=512)


class AuthUserSummary(BaseModel):
    id: uuid.UUID
    full_name: str
    role: str
    primary_campus_id: uuid.UUID | None
    preferred_language: str
    account_status: str
    eligibility_status: str


class AuthTokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: AuthUserSummary


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=16, max_length=255)


class ResendVerificationRequest(BaseModel):
    email: EmailStr | None = None


class EmailVerificationResult(BaseModel):
    verified: bool
    message: str


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirmRequest(BaseModel):
    token: str = Field(min_length=16, max_length=255)
    new_password: str = Field(min_length=8, max_length=128)
