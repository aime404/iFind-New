"""Lost & found reporting service sharing caller UnitOfWork (including photo uploads & moderation)."""

import hashlib
import time
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.background import OutboxService
from app.core.config import get_settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationDomainError
from app.core.scope import CampusScopeContext
from app.database.base import utc_now
from app.models.campus import Campus
from app.models.identity import User
from app.models.reporting import Category, Report, ReportImage
from app.modules.audit import AuditService
from app.modules.reports.repository import ReportRepository
from app.modules.reports.schemas import (
    ALLOWED_IMAGE_MIMES,
    AttachReportImageRequest,
    CreateReportRequest,
    ModerateReportImageRequest,
    ReportImageOut,
    ReportOwnOut,
    ReportPublicOut,
    UploadSignatureResponse,
)
from app.schemas.common import PaginatedResponse, PaginationParams

MAX_IMAGES_PER_REPORT = 5


def _to_image_out(img: ReportImage) -> ReportImageOut:
    return ReportImageOut(
        id=img.id,
        image_url=img.image_url,
        moderation_status=img.moderation_status,
        display_order=img.display_order,
    )


def to_public_out(report: Report) -> ReportPublicOut:
    """Project Report to public DTO without PII or distinguishing_features; approved images only."""
    approved_imgs = sorted(
        (img for img in report.images if img.moderation_status == "approved"),
        key=lambda i: i.display_order,
    )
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
        images=[_to_image_out(img) for img in approved_imgs],
    )


def to_own_out(report: Report) -> ReportOwnOut:
    visible_imgs = sorted(
        (img for img in report.images if img.moderation_status != "removed"),
        key=lambda i: i.display_order,
    )
    base = to_public_out(report).model_dump()
    base["images"] = [_to_image_out(img).model_dump() for img in visible_imgs]
    return ReportOwnOut(
        **base,
        distinguishing_features=report.distinguishing_features,
    )


def _auto_check_image(image_url: str, mime_type: str, file_size_bytes: int) -> tuple[str, dict[str, object]]:
    """Automated baseline image privacy/safety check before Admin moderation."""
    flags: dict[str, object] = {"mime_type": mime_type, "file_size_bytes": file_size_bytes}
    lower_url = image_url.lower()
    if any(term in lower_url for term in ("id_card", "passport", "national_id")):
        flags["possible_sensitive_document"] = True
        return "flagged", flags
    flags["auto_check_passed"] = True
    return "approved", flags


class ReportService:
    """Handles lost/found report creation, photo uploads/moderation, public browsing, and personal reports."""

    @staticmethod
    def build_upload_signature(*, folder: str = "ifind/reports") -> UploadSignatureResponse:
        settings = get_settings()
        ts = int(time.time())
        cloud_name = settings.CLOUDINARY_CLOUD_NAME
        api_key = settings.CLOUDINARY_API_KEY
        api_secret = settings.CLOUDINARY_API_SECRET
        if (
            not cloud_name
            or not api_key
            or not api_secret
            or cloud_name == "your_cloud_name"
            or api_secret == "your_api_secret"
        ):
            return UploadSignatureResponse(
                configured=False,
                cloud_name=None,
                api_key=None,
                timestamp=ts,
                folder=folder,
                signature=None,
            )
        to_sign = f"folder={folder}&timestamp={ts}{api_secret}"
        sig = hashlib.sha1(to_sign.encode("utf-8")).hexdigest()
        return UploadSignatureResponse(
            configured=True,
            cloud_name=cloud_name,
            api_key=api_key,
            timestamp=ts,
            folder=folder,
            signature=sig,
        )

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
    def attach_report_image(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        report_id: uuid.UUID,
        payload: AttachReportImageRequest,
    ) -> ReportImageOut:
        if payload.mime_type.lower() not in ALLOWED_IMAGE_MIMES:
            raise ValidationDomainError("Unsupported image MIME type. Allowed: image/jpeg, image/png, image/webp.")

        repo = ReportRepository(db, scope)
        report = repo.get_by_id_or_raise(report_id)
        if report.reporter_id != current_user.id and scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Only the report owner or an authorized Admin can attach photos.")

        existing_count = len(
            db.execute(select(ReportImage.id).where(ReportImage.report_id == report.id)).scalars().all()
        )
        if existing_count >= MAX_IMAGES_PER_REPORT:
            raise ConflictError(f"Maximum of {MAX_IMAGES_PER_REPORT} photos per report exceeded.")

        mod_status, flags = _auto_check_image(
            str(payload.image_url),
            payload.mime_type.lower(),
            payload.file_size_bytes,
        )
        img = ReportImage(
            report_id=report.id,
            cloudinary_public_id=payload.cloudinary_public_id.strip(),
            image_url=str(payload.image_url),
            moderation_status=mod_status,
            auto_check_flags=flags,
            display_order=payload.display_order,
        )
        db.add(img)
        db.flush()

        AuditService.record_event(
            db,
            action="REPORT_IMAGE_ATTACHED",
            entity_type="report_image",
            entity_id=img.id,
            campus_id=report.campus_id,
            actor_id=current_user.id,
            metadata={"report_id": str(report.id), "moderation_status": mod_status},
        )
        return _to_image_out(img)

    @staticmethod
    def moderate_report_image(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        image_id: uuid.UUID,
        payload: ModerateReportImageRequest,
    ) -> ReportImageOut:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Administrative privileges required.")
        img = db.execute(select(ReportImage).where(ReportImage.id == image_id)).scalar_one_or_none()
        if img is None:
            raise NotFoundError("Report image not found.")

        repo = ReportRepository(db, scope)
        report = repo.get_by_id_or_raise(img.report_id)

        img.moderation_status = payload.status
        img.moderated_by = admin_user.id
        img.moderated_at = utc_now()
        db.flush()

        AuditService.record_event(
            db,
            action="REPORT_IMAGE_MODERATED",
            entity_type="report_image",
            entity_id=img.id,
            campus_id=report.campus_id,
            actor_id=admin_user.id,
            metadata={"status": payload.status, "reason": payload.reason},
        )
        return _to_image_out(img)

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
        if items:
            ids = [r.id for r in items]
            loaded = (
                db.execute(select(Report).options(selectinload(Report.images)).where(Report.id.in_(ids)))
                .scalars()
                .all()
            )
            by_id = {r.id: r for r in loaded}
            items = [by_id[r.id] for r in items]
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
        db.refresh(report, attribute_names=["images"])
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
            .options(selectinload(Report.images))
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
