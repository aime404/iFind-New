"""Password hashing, JWT access tokens, refresh tokens, and identifier normalization."""

import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

import bcrypt
import jwt

from app.core.config import get_settings
from app.core.errors import UnauthorizedError, ValidationDomainError

IdentifierType = Literal["email", "registration_number", "phone_number"]


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def normalize_identifier(identifier_type: IdentifierType, raw_value: str) -> str:
    """Normalize login/registration identifiers deterministically by type."""
    cleaned = raw_value.strip()
    if not cleaned:
        raise ValidationDomainError("Identifier cannot be empty.")
    if identifier_type == "email":
        return cleaned.lower()
    if identifier_type == "registration_number":
        return cleaned.upper()
    if identifier_type == "phone_number":
        return cleaned.replace(" ", "").replace("-", "")
    raise ValidationDomainError("Unsupported identifier_type.")


def create_access_token(
    *,
    user_id: uuid.UUID,
    role: str,
    campus_id: uuid.UUID | None,
) -> str:
    """Create a signed JWT access token."""
    settings = get_settings()
    now = datetime.now(UTC)
    exp = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "role": role,
        "campus_id": str(campus_id) if campus_id else None,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired access token.") from exc
    if payload.get("type") != "access" or not payload.get("sub"):
        raise UnauthorizedError("Invalid access token payload.")
    return payload


def generate_refresh_token() -> str:
    """Generate a high-entropy opaque refresh token."""
    return secrets.token_urlsafe(48)


def hash_refresh_token(raw_token: str) -> str:
    """Hash a refresh token with SHA-256 for persistent storage."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
