"""Lost & found report REST endpoints (/api/v1/reports/* and image moderation)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import (
    get_actor_campus_scope,
    get_current_user,
    get_db_session,
    get_optional_current_user,
    get_pagination_params,
    get_uow,
)
from app.core.scope import CampusScopeContext, RoleName
from app.database.session import UnitOfWork
from app.models.identity import User
from app.modules.reports.schemas import (
    AttachReportImageRequest,
    CreateReportRequest,
    ModerateReportImageRequest,
    ReportImageOut,
    ReportOwnOut,
    ReportPublicOut,
    UploadSignatureResponse,
)
from app.modules.reports.service import ReportService
from app.schemas.common import PaginatedResponse, PaginationParams

reports_router = APIRouter(tags=["Reports"])


def _scope_for_public_or_user(
    db: Session,
    current_user: User | None,
    campus_id: uuid.UUID | None,
) -> CampusScopeContext:
    if current_user is not None and current_user.primary_campus_id is not None:
        role_name: RoleName = current_user.role.name  # type: ignore[assignment]
        if role_name == "super_admin":
            return CampusScopeContext.for_super_admin(actor_id=current_user.id, campus_id=campus_id)
        return CampusScopeContext.for_single_campus(
            actor_id=current_user.id,
            role=role_name,
            campus_id=current_user.primary_campus_id,
        )
    return ReportService.resolve_public_scope(db, campus_id=campus_id)


@reports_router.post("/reports/upload-signature", response_model=UploadSignatureResponse)
def get_upload_signature(
    current_user: Annotated[User, Depends(get_current_user)],
) -> UploadSignatureResponse:
    return ReportService.build_upload_signature()


@reports_router.post("/reports", response_model=ReportOwnOut, status_code=status.HTTP_201_CREATED)
def create_report(
    payload: CreateReportRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ReportOwnOut:
    res = ReportService.create_report(
        uow.session,
        current_user=current_user,
        scope=scope,
        payload=payload,
    )
    uow.commit()
    return res


@reports_router.post(
    "/reports/{report_id}/images",
    response_model=ReportImageOut,
    status_code=status.HTTP_201_CREATED,
)
def attach_report_image(
    report_id: uuid.UUID,
    payload: AttachReportImageRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ReportImageOut:
    res = ReportService.attach_report_image(
        uow.session,
        current_user=current_user,
        scope=scope,
        report_id=report_id,
        payload=payload,
    )
    uow.commit()
    return res


@reports_router.post("/admin/report-images/{image_id}/moderate", response_model=ReportImageOut)
def moderate_report_image(
    image_id: uuid.UUID,
    payload: ModerateReportImageRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ReportImageOut:
    res = ReportService.moderate_report_image(
        uow.session,
        admin_user=current_user,
        scope=scope,
        image_id=image_id,
        payload=payload,
    )
    uow.commit()
    return res


@reports_router.get("/reports/me", response_model=PaginatedResponse[ReportOwnOut])
def list_my_reports(
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
) -> PaginatedResponse[ReportOwnOut]:
    return ReportService.list_my_reports(
        db,
        current_user=current_user,
        scope=scope,
        pagination=pagination,
    )


@reports_router.get("/reports", response_model=PaginatedResponse[ReportPublicOut])
def list_reports(
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
    current_user: Annotated[User | None, Depends(get_optional_current_user)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
    report_type: Annotated[str | None, Query()] = None,
    category_id: Annotated[uuid.UUID | None, Query()] = None,
    q: Annotated[str | None, Query()] = None,
) -> PaginatedResponse[ReportPublicOut]:
    scope = _scope_for_public_or_user(db, current_user, campus_id)
    return ReportService.list_public_reports(
        db,
        scope=scope,
        pagination=pagination,
        campus_id=campus_id,
        report_type=report_type,
        category_id=category_id,
        query_text=q,
    )


@reports_router.get("/reports/{report_id}", response_model=ReportPublicOut)
def get_report(
    report_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db_session)],
    current_user: Annotated[User | None, Depends(get_optional_current_user)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
) -> ReportPublicOut:
    scope = _scope_for_public_or_user(db, current_user, campus_id)
    return ReportService.get_public_report(db, scope=scope, report_id=report_id)
