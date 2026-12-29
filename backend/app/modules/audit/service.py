"""Append-only transactional AuditService sharing the caller's UnitOfWork."""

import re
import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.scope import CampusScopeContext
from app.models.system import AuditLog
from app.schemas.common import PaginationParams

_SENSITIVE_KEY_TOKENS: tuple[str, ...] = (
    "password",
    "token",
    "secret",
    "pin",
    "authorization",
    "apikey",
    "credential",
    "privatekey",
)


def _is_sensitive_key(key: str) -> bool:
    normalized = re.sub(r"[^a-z0-9]", "", key.lower())
    return any(tok in normalized for tok in _SENSITIVE_KEY_TOKENS)


def _sanitize_value(value: Any) -> Any:
    """Recursively sanitize dicts, lists, and tuples."""
    if isinstance(value, dict):
        return _sanitize_metadata(value)
    if isinstance(value, list):
        return [_sanitize_value(item) for item in value]
    if isinstance(value, tuple):
        return [_sanitize_value(item) for item in value]
    return value


def _sanitize_metadata(metadata: dict[str, Any] | None) -> dict[str, Any]:
    """Strip sensitive keys recursively (case/separator-insensitive) before persisting audit metadata."""
    if not metadata:
        return {}
    sanitized: dict[str, Any] = {}
    for key, value in metadata.items():
        if _is_sensitive_key(str(key)):
            sanitized[key] = "[REDACTED]"
        else:
            sanitized[key] = _sanitize_value(value)
    return sanitized


class AuditService:
    """Shared-transaction append-only audit log service (flush-only, never commits)."""

    @staticmethod
    def derive_pseudonym(actor_id: uuid.UUID | None, explicit_pseudonym: str | None = None) -> str:
        if explicit_pseudonym:
            return explicit_pseudonym[:64]
        if actor_id is None:
            return "system"
        return f"actor:{str(actor_id)[:8]}"

    @classmethod
    def record_event(
        cls,
        db: Session,
        *,
        action: str,
        entity_type: str,
        entity_id: uuid.UUID | None = None,
        campus_id: uuid.UUID | None = None,
        actor_id: uuid.UUID | None = None,
        actor_pseudonym: str | None = None,
        metadata: dict[str, Any] | None = None,
        ip_address: str | None = None,
    ) -> AuditLog:
        """Append an AuditLog row in the active transaction and flush (never commit)."""
        entry = AuditLog(
            campus_id=campus_id,
            actor_id=actor_id,
            actor_pseudonym=cls.derive_pseudonym(actor_id, actor_pseudonym),
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata_json=_sanitize_metadata(metadata),
            ip_address=ip_address,
        )
        db.add(entry)
        db.flush()
        return entry

    @staticmethod
    def list_events(
        db: Session,
        scope: CampusScopeContext,
        pagination: PaginationParams,
        *,
        campus_id: uuid.UUID | None = None,
        action: str | None = None,
    ) -> list[AuditLog]:
        """List audit events strictly filtered by CampusScopeContext."""
        stmt = select(AuditLog)
        if campus_id is not None:
            scope.assert_campus_access(campus_id)
            stmt = stmt.where(AuditLog.campus_id == campus_id)
        elif not scope.institution_wide:
            stmt = stmt.where(AuditLog.campus_id.in_(scope.allowed_campus_ids))
        if action is not None:
            stmt = stmt.where(AuditLog.action == action)
        stmt = stmt.order_by(AuditLog.created_at.desc()).limit(pagination.limit).offset(pagination.offset)
        return list(db.execute(stmt).scalars().all())
