"""Shared FastAPI dependencies for settings, DB sessions, UnitOfWork, pagination, and auth."""

import uuid
from collections.abc import Generator
from typing import Annotated

from fastapi import Depends, Header, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import Settings, get_settings
from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.scope import CampusScopeContext, RoleName
from app.core.security import decode_access_token
from app.database.session import UnitOfWork, get_db
from app.models.governance import AdminCampusAssignment
from app.models.identity import User
from app.schemas.common import PaginationParams


def get_app_settings() -> Settings:
    """Provide validated application settings."""
    return get_settings()


def get_db_session(db: Annotated[Session, Depends(get_db)]) -> Generator[Session]:
    """Provide request-scoped SQLAlchemy 2.0 session."""
    yield db


def get_uow(db: Annotated[Session, Depends(get_db)]) -> Generator[UnitOfWork]:
    """Provide an explicit UnitOfWork boundary; rolls back on exit unless committed."""
    with UnitOfWork(db) as uow:
        yield uow


def get_pagination_params(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> PaginationParams:
    """Provide validated pagination query parameters."""
    return PaginationParams(limit=limit, offset=offset)


def _load_active_user_from_token(db: Session, token: str) -> User:
    payload = decode_access_token(token)
    try:
        user_id = uuid.UUID(str(payload["sub"]))
    except ValueError as exc:
        raise UnauthorizedError("Malformed token subject.") from exc

    user = (
        db.execute(select(User).options(joinedload(User.role)).where(User.id == user_id))
        .unique()
        .scalar_one_or_none()
    )
    if user is None or user.account_status in ("deactivated", "terminated"):
        raise UnauthorizedError("Account is unavailable.")
    return user


def get_current_user(
    db: Annotated[Session, Depends(get_db_session)],
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    """Authenticate Bearer JWT and return the active User."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise UnauthorizedError("Authentication required.")
    token = authorization.split(" ", 1)[1].strip()
    return _load_active_user_from_token(db, token)


def get_optional_current_user(
    db: Annotated[Session, Depends(get_db_session)],
    authorization: Annotated[str | None, Header()] = None,
) -> User | None:
    """Optionally authenticate Bearer JWT; returns None if Authorization header is absent."""
    if not authorization:
        return None
    if not authorization.lower().startswith("bearer "):
        raise UnauthorizedError("Invalid authorization header.")
    token = authorization.split(" ", 1)[1].strip()
    return _load_active_user_from_token(db, token)


def get_actor_campus_scope(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db_session)],
) -> CampusScopeContext:
    """Build authoritative CampusScopeContext from the authenticated User."""
    role_name: RoleName = current_user.role.name  # type: ignore[assignment]
    if role_name == "super_admin":
        return CampusScopeContext.for_super_admin(actor_id=current_user.id)
    if role_name == "admin":
        assigned_ids = set(
            db.execute(
                select(AdminCampusAssignment.campus_id).where(
                    AdminCampusAssignment.admin_user_id == current_user.id,
                    AdminCampusAssignment.status == "active",
                )
            )
            .scalars()
            .all()
        )
        if not assigned_ids and current_user.primary_campus_id is not None:
            assigned_ids.add(current_user.primary_campus_id)
        return CampusScopeContext.for_admin_campuses(actor_id=current_user.id, campus_ids=assigned_ids)
    if current_user.primary_campus_id is None:
        raise ForbiddenError("User has no assigned primary campus.")
    return CampusScopeContext.for_single_campus(
        actor_id=current_user.id,
        role=role_name,
        campus_id=current_user.primary_campus_id,
    )
