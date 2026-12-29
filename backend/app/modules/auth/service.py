"""Authentication, registration, and session rotation service sharing caller UnitOfWork."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    normalize_identifier,
    verify_password,
)
from app.database.base import utc_now
from app.models.campus import Campus
from app.models.communications import NotificationPreference
from app.models.identity import Role, User, UserIdentifier, UserSession
from app.modules.audit import AuditService
from app.modules.auth.schemas import AuthTokenResponse, AuthUserSummary, LoginRequest, RegisterRequest


def _to_user_summary(user: User, role_name: str) -> AuthUserSummary:
    return AuthUserSummary(
        id=user.id,
        full_name=user.full_name,
        role=role_name,
        primary_campus_id=user.primary_campus_id,
        preferred_language=user.preferred_language,
        account_status=user.account_status,
        eligibility_status=user.eligibility_status,
    )


def _issue_session_tokens(
    db: Session,
    *,
    user: User,
    role_name: str,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> AuthTokenResponse:
    settings = get_settings()
    raw_refresh = generate_refresh_token()
    session_row = UserSession(
        user_id=user.id,
        refresh_token_hash=hash_refresh_token(raw_refresh),
        ip_address=ip_address,
        user_agent=user_agent[:512] if user_agent else None,
        expires_at=utc_now() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(session_row)
    db.flush()

    access_token = create_access_token(
        user_id=user.id,
        role=role_name,
        campus_id=user.primary_campus_id,
    )
    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_to_user_summary(user, role_name),
    )


class AuthService:
    """Handles student/staff registration, login, token refresh rotation, and logout."""

    @staticmethod
    def register(
        db: Session,
        payload: RegisterRequest,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> AuthTokenResponse:
        campus = db.execute(
            select(Campus).where(Campus.id == payload.campus_id, Campus.is_active.is_(True))
        ).scalar_one_or_none()
        if campus is None:
            raise NotFoundError("Selected campus was not found or is inactive.")

        role = db.execute(select(Role).where(Role.name == payload.account_type)).scalar_one_or_none()
        if role is None:
            raise NotFoundError("Requested account role is not configured.")

        identifiers_to_create: list[tuple[str, str, str, bool]] = []
        norm_email = normalize_identifier("email", str(payload.email))
        identifiers_to_create.append(("email", str(payload.email).strip(), norm_email, True))

        if payload.phone_number and payload.phone_number.strip():
            norm_phone = normalize_identifier("phone_number", payload.phone_number)
            identifiers_to_create.append(("phone_number", payload.phone_number.strip(), norm_phone, True))

        if payload.registration_number and payload.registration_number.strip():
            norm_reg = normalize_identifier("registration_number", payload.registration_number)
            identifiers_to_create.append(("registration_number", payload.registration_number.strip(), norm_reg, True))

        for id_type, _, id_norm, _ in identifiers_to_create:
            existing = db.execute(
                select(UserIdentifier.id).where(
                    UserIdentifier.identifier_type == id_type,
                    UserIdentifier.identifier_normalized == id_norm,
                )
            ).scalar_one_or_none()
            if existing is not None:
                raise ConflictError(f"An account with this {id_type.replace('_', ' ')} already exists.")

        user = User(
            primary_campus_id=campus.id,
            role_id=role.id,
            is_dedicated_custodian=False,
            full_name=payload.full_name.strip(),
            password_hash=hash_password(payload.password),
            preferred_language=payload.preferred_language,
            account_status="active",
            eligibility_status="pending_eligibility",
        )
        db.add(user)
        db.flush()

        for id_type, id_raw, id_norm, is_primary in identifiers_to_create:
            db.add(
                UserIdentifier(
                    user_id=user.id,
                    identifier_type=id_type,
                    identifier_raw=id_raw,
                    identifier_normalized=id_norm,
                    is_primary=is_primary,
                    is_verified=False,
                )
            )

        db.add(NotificationPreference(user_id=user.id))
        db.flush()

        AuditService.record_event(
            db,
            action="USER_REGISTERED",
            entity_type="user",
            entity_id=user.id,
            campus_id=campus.id,
            actor_id=user.id,
            metadata={"account_type": payload.account_type},
            ip_address=ip_address,
        )
        return _issue_session_tokens(
            db,
            user=user,
            role_name=role.name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    @staticmethod
    def login(
        db: Session,
        payload: LoginRequest,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> AuthTokenResponse:
        norm_id = normalize_identifier(payload.identifier_type, payload.identifier)
        identifier_row = db.execute(
            select(UserIdentifier).where(
                UserIdentifier.identifier_type == payload.identifier_type,
                UserIdentifier.identifier_normalized == norm_id,
            )
        ).scalar_one_or_none()

        if identifier_row is None:
            raise UnauthorizedError("Invalid credentials.")

        user = (
            db.execute(select(User).options(joinedload(User.role)).where(User.id == identifier_row.user_id))
            .unique()
            .scalar_one_or_none()
        )
        if user is None or not verify_password(payload.password, user.password_hash):
            if user is not None:
                AuditService.record_event(
                    db,
                    action="USER_LOGIN_FAILED",
                    entity_type="user",
                    entity_id=user.id,
                    campus_id=user.primary_campus_id,
                    actor_id=user.id,
                    ip_address=ip_address,
                )
            raise UnauthorizedError("Invalid credentials.")

        if user.account_status in ("deactivated", "terminated"):
            raise ForbiddenError("Account is deactivated or terminated.")

        AuditService.record_event(
            db,
            action="USER_LOGIN_SUCCEEDED",
            entity_type="user",
            entity_id=user.id,
            campus_id=user.primary_campus_id,
            actor_id=user.id,
            ip_address=ip_address,
        )
        return _issue_session_tokens(
            db,
            user=user,
            role_name=user.role.name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    @staticmethod
    def refresh(
        db: Session,
        refresh_token: str,
        *,
        ip_address: str | None = None,
        user_agent: str | None = None,
    ) -> AuthTokenResponse:
        token_hash = hash_refresh_token(refresh_token)
        session_row = db.execute(
            select(UserSession).where(UserSession.refresh_token_hash == token_hash)
        ).scalar_one_or_none()
        now = datetime.now(UTC)
        if session_row is None or session_row.revoked_at is not None or session_row.expires_at <= now:
            raise UnauthorizedError("Refresh token is invalid or expired.")

        user = (
            db.execute(select(User).options(joinedload(User.role)).where(User.id == session_row.user_id))
            .unique()
            .scalar_one_or_none()
        )
        if user is None or user.account_status in ("deactivated", "terminated"):
            raise UnauthorizedError("Account is unavailable.")

        session_row.revoked_at = now
        db.flush()
        return _issue_session_tokens(
            db,
            user=user,
            role_name=user.role.name,
            ip_address=ip_address,
            user_agent=user_agent,
        )

    @staticmethod
    def logout(db: Session, refresh_token: str) -> None:
        token_hash = hash_refresh_token(refresh_token)
        session_row = db.execute(
            select(UserSession).where(UserSession.refresh_token_hash == token_hash)
        ).scalar_one_or_none()
        if session_row is not None and session_row.revoked_at is None:
            session_row.revoked_at = utc_now()
            db.flush()
