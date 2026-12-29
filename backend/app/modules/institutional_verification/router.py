"""Institutional verification REST endpoints (student submission & Admin review)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import (
    get_actor_campus_scope,
    get_current_user,
    get_db_session,
    get_pagination_params,
    get_uow,
)
from app.core.scope import CampusScopeContext
from app.database.session import UnitOfWork
from app.models.identity import User
from app.modules.institutional_verification.schemas import (
    CreateVerificationApplicationRequest,
    DecideVerificationApplicationRequest,
    VerificationApplicationAdminOut,
    VerificationApplicationUserOut,
)
from app.modules.institutional_verification.service import InstitutionalVerificationService
from app.schemas.common import PaginatedResponse, PaginationParams

verification_router = APIRouter(tags=["Institutional Verification"])


@verification_router.post(
    "/users/me/verification-applications",
    response_model=VerificationApplicationUserOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_verification_application(
    payload: CreateVerificationApplicationRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> VerificationApplicationUserOut:
    res = InstitutionalVerificationService.submit_application(
        uow.session,
        current_user=current_user,
        payload=payload,
    )
    uow.commit()
    return res


@verification_router.get(
    "/admin/verification-applications",
    response_model=PaginatedResponse[VerificationApplicationAdminOut],
)
def list_verification_applications(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
    status_filter: Annotated[str | None, Query(alias="status")] = None,
) -> PaginatedResponse[VerificationApplicationAdminOut]:
    return InstitutionalVerificationService.list_admin_queue(
        db,
        scope=scope,
        pagination=pagination,
        campus_id=campus_id,
        status_filter=status_filter,
    )


@verification_router.post(
    "/admin/verification-applications/{application_id}/decide",
    response_model=VerificationApplicationAdminOut,
)
def decide_verification_application(
    application_id: uuid.UUID,
    payload: DecideVerificationApplicationRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> VerificationApplicationAdminOut:
    res = InstitutionalVerificationService.decide_application(
        uow.session,
        admin_user=current_user,
        scope=scope,
        application_id=application_id,
        payload=payload,
    )
    uow.commit()
    return res
