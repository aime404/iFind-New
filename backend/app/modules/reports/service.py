"""Lost & found reporting service sharing caller UnitOfWork."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.background import OutboxService
from app.core.errors import ForbiddenError, NotFoundError
from app.core.scope import CampusScopeContext
from app.models.campus import Campus
from app.models.identity import User
from app.models.reporting import Category, Report
from app.modules.audit import AuditService
from app.modules.reports.repository import ReportRepository
from app.modules.reports.schemas import CreateReportRequest, ReportOwnOut, ReportPublicOut
from app.schemas.common import PaginatedResponse, PaginationParams


def to_public_out(report: Report) -> ReportPublicOut:
    """Project Report to public DTO without PII or distinguishing_features."""
    return ReportPublicOut(
        id=report.id,
        campus_id=report.campus_id,
        report_type=report.report_type,
        category_id=report.category_id,
        title=report.title,
        description=report.description,
        approximate_location=report.approximate_location,
        event_date=report.event_date,
        listing_status=report.listing_status,
        created_at=report.created_at,
    )


def to_own_out(report: Report) -> ReportOwnOut:
    return ReportOwnOut(
        **to_public_out(report).model_dump(),
        distinguishing_features=report.distinguishing_features,
    )


class ReportService:
    """Handles lost/found report creation, public browsing, and personal report listing."""

    @staticmethod
    def create_report(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        payload: CreateReportRequest,
    ) -> ReportOwnOut:
        if current_user.account_status != "active":
            raise ForbiddenError("Suspended or inactive accounts cannot submit reports.")

        scope.assert_campus_access(payload.campus_id)

        category = db.execute(
            select(Category).where(Category.id == payload.category_id, Category.is_active.is_(True))
        ).scalar_one_or_none()
        if category is None:
            raise NotFoundError("Selected category was not found.")

        repo = ReportRepository(db, scope)
        report = Report(
            campus_id=payload.campus_id,
            reporter_id=current_user.id,
            report_type=payload.report_type,
            category_id=payload.category_id,
            title=payload.title.strip(),
            description=payload.description.strip(),
            distinguishing_features=(
                payload.distinguishing_features.strip() if payload.distinguishing_features else None
            ),
            approximate_location=payload.approximate_location.strip(),
            event_date=payload.event_date,
            listing_status="active",
        )
        repo.add_for_campus(report)

        AuditService.record_event(
            db,
            action="REPORT_CREATED",
            entity_type="report",
            entity_id=report.id,
            campus_id=report.campus_id,
            actor_id=current_user.id,
            metadata={"report_type": report.report_type, "category_id": str(report.category_id)},
        )
        OutboxService.enqueue_job(
            db,
            job_type="smart_matching",
            idempotency_key=f"smart_matching:{report.id}",
            payload={"report_id": str(report.id), "campus_id": str(report.campus_id)},
        )
        return to_own_out(report)

    @staticmethod
    def resolve_public_scope(db: Session, *, campus_id: uuid.UUID | None) -> CampusScopeContext:
        if campus_id is not None:
            campus = db.execute(
                select(Campus).where(Campus.id == campus_id, Campus.is_active.is_(True))
            ).scalar_one_or_none()
            if campus is None:
                raise NotFoundError("Campus not found.")
            return CampusScopeContext.for_single_campus(actor_id=None, role="student", campus_id=campus.id)

        first_campus = db.execute(
            select(Campus).where(Campus.is_active.is_(True)).order_by(Campus.created_at.asc())
        ).scalars().first()
        if first_campus is None:
            raise NotFoundError("No active campus is configured.")
        return CampusScopeContext.for_single_campus(actor_id=None, role="student", campus_id=first_campus.id)

    @staticmethod
    def list_public_reports(
        db: Session,
        *,
        scope: CampusScopeContext,
        pagination: PaginationParams,
        campus_id: uuid.UUID | None = None,
        report_type: str | None = None,
        category_id: uuid.UUID | None = None,
        query_text: str | None = None,
    ) -> PaginatedResponse[ReportPublicOut]:
        repo = ReportRepository(db, scope)
        items, total = repo.search_public_paginated(
            pagination,
            campus_id=campus_id,
            report_type=report_type,
            category_id=category_id,
            query_text=query_text,
        )
        return PaginatedResponse[ReportPublicOut].create(
            items=[to_public_out(r) for r in items],
            total=total,
            pagination=pagination,
        )

    @staticmethod
    def get_public_report(
        db: Session,
        *,
        scope: CampusScopeContext,
        report_id: uuid.UUID,
    ) -> ReportPublicOut:
        repo = ReportRepository(db, scope)
        report = repo.get_by_id_or_raise(report_id)
        if report.listing_status != "active" or report.is_frozen_by_suspension:
            raise NotFoundError("Report not found.")
        return to_public_out(report)

    @staticmethod
    def list_my_reports(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        pagination: PaginationParams,
    ) -> PaginatedResponse[ReportOwnOut]:
        repo = ReportRepository(db, scope)
        stmt = (
            repo._base_select()
            .where(Report.reporter_id == current_user.id)
            .order_by(Report.created_at.desc())
            .limit(pagination.limit)
            .offset(pagination.offset)
        )
        items = list(db.execute(stmt).scalars().all())
        all_own = list(
            db.execute(repo._base_select().where(Report.reporter_id == current_user.id)).scalars().all()
        )
        return PaginatedResponse[ReportOwnOut].create(
            items=[to_own_out(r) for r in items],
            total=len(all_own),
            pagination=pagination,
        )
