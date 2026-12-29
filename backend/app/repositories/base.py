"""Campus-scoped SQLAlchemy 2.0 base repository with mandatory campus_id isolation."""

import uuid
from typing import Any, Protocol

from sqlalchemy import Select, func, inspect, select
from sqlalchemy.orm import Mapped, Session

from app.core.errors import ForbiddenError, NotFoundError
from app.core.scope import CampusScopeContext
from app.schemas.common import PaginationParams


class CampusScopedModel(Protocol):
    """Protocol for ORM models isolated by campus_id."""

    id: Mapped[uuid.UUID]
    campus_id: Mapped[uuid.UUID]


class BaseCampusScopedRepository[ModelT: CampusScopedModel]:
    """Base repository enforcing mandatory campus_id filtering and cross-campus rejection."""

    model: type[ModelT]

    def __init__(self, db: Session, scope: CampusScopeContext) -> None:
        self.db = db
        self.scope = scope

    def _base_select(self) -> Select[tuple[ModelT]]:
        return self._apply_campus_scope(select(self.model))

    def _apply_campus_scope(self, stmt: Select[Any], *, campus_id: uuid.UUID | None = None) -> Select[Any]:
        if campus_id is not None:
            self.scope.assert_campus_access(campus_id)
            return stmt.where(self.model.campus_id == campus_id)
        if self.scope.institution_wide:
            if self.scope.role != "super_admin":
                raise ForbiddenError("Institution-wide scope is restricted to super_admin.")
            return stmt
        if not self.scope.allowed_campus_ids:
            raise ForbiddenError("No campus scope is assigned for this actor.")
        return stmt.where(self.model.campus_id.in_(self.scope.allowed_campus_ids))

    def get_by_id(self, entity_id: uuid.UUID, *, campus_id: uuid.UUID | None = None) -> ModelT | None:
        """Fetch a single entity strictly within the caller's campus scope."""
        stmt = self._apply_campus_scope(select(self.model), campus_id=campus_id).where(self.model.id == entity_id)
        return self.db.execute(stmt).scalar_one_or_none()

    def get_by_id_or_raise(self, entity_id: uuid.UUID, *, campus_id: uuid.UUID | None = None) -> ModelT:
        """Fetch a single entity within campus scope or raise NotFoundError."""
        entity = self.get_by_id(entity_id, campus_id=campus_id)
        if entity is None:
            raise NotFoundError(f"{self.model.__name__} not found.")
        return entity

    def list_paginated(
        self,
        pagination: PaginationParams,
        *,
        campus_id: uuid.UUID | None = None,
        order_by: Any = None,
    ) -> tuple[list[ModelT], int]:
        """Return (items, total_count) strictly filtered by campus scope."""
        count_stmt = self._apply_campus_scope(select(func.count()).select_from(self.model), campus_id=campus_id)
        total = int(self.db.execute(count_stmt).scalar_one())

        stmt = self._apply_campus_scope(select(self.model), campus_id=campus_id)
        if order_by is not None:
            stmt = stmt.order_by(order_by)
        else:
            stmt = stmt.order_by(self.model.id.asc())
        stmt = stmt.limit(pagination.limit).offset(pagination.offset)
        items = list(self.db.execute(stmt).scalars().all())
        return items, total

    def add_for_campus(self, entity: ModelT) -> ModelT:
        """Validate entity.campus_id against scope, add to session, and flush (never commit)."""
        self.scope.assert_campus_access(entity.campus_id)
        self.db.add(entity)
        self.db.flush()
        return entity

    def update_for_campus(self, entity: ModelT) -> ModelT:
        """Verify both original and current entity.campus_id are within scope, then flush."""
        self.scope.assert_campus_access(entity.campus_id)
        hist = inspect(entity).attrs.campus_id.history
        for old_campus_id in hist.deleted:
            self.scope.assert_campus_access(old_campus_id)
        self.db.flush()
        return entity

    def delete_for_campus(self, entity: ModelT) -> None:
        """Validate entity.campus_id against scope, delete from session, and flush (never commit)."""
        self.scope.assert_campus_access(entity.campus_id)
        hist = inspect(entity).attrs.campus_id.history
        for old_campus_id in hist.deleted:
            self.scope.assert_campus_access(old_campus_id)
        self.db.delete(entity)
        self.db.flush()
