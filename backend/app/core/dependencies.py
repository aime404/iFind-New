"""Shared FastAPI dependencies for settings, DB sessions, UnitOfWork, and pagination."""

from collections.abc import Generator
from typing import Annotated

from fastapi import Depends, Query
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.session import UnitOfWork, get_db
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
