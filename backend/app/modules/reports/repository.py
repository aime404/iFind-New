"""Campus-scoped repository for lost & found reports."""

import uuid
from typing import Any

from sqlalchemy import func, or_, select

from app.models.reporting import Report
from app.repositories import BaseCampusScopedRepository
from app.schemas.common import PaginationParams


class ReportRepository(BaseCampusScopedRepository[Report]):
    """Mandatory campus-scoped repository for Report entities."""

    model = Report

    def search_public_paginated(
        self,
        pagination: PaginationParams,
        *,
        campus_id: uuid.UUID | None = None,
        report_type: str | None = None,
        category_id: uuid.UUID | None = None,
        query_text: str | None = None,
    ) -> tuple[list[Report], int]:
        filters: list[Any] = [Report.listing_status == "active", Report.is_frozen_by_suspension.is_(False)]
        if report_type in ("lost", "found"):
            filters.append(Report.report_type == report_type)
        if category_id is not None:
            filters.append(Report.category_id == category_id)
        if query_text and query_text.strip():
            pattern = f"%{query_text.strip()}%"
            filters.append(
                or_(
                    Report.title.ilike(pattern),
                    Report.description.ilike(pattern),
                    Report.approximate_location.ilike(pattern),
                )
            )

        count_stmt = self._apply_campus_scope(
            select(func.count()).select_from(Report).where(*filters),
            campus_id=campus_id,
        )
        total = int(self.db.execute(count_stmt).scalar_one())

        stmt = (
            self._apply_campus_scope(select(Report).where(*filters), campus_id=campus_id)
            .order_by(Report.created_at.desc())
            .limit(pagination.limit)
            .offset(pagination.offset)
        )
        items = list(self.db.execute(stmt).scalars().all())
        return items, total
