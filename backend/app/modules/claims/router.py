"""Ownership claims REST endpoints."""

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
from app.modules.claims.schemas import (
    ClaimAppealOut,
    ClaimDecisionOut,
    ClaimOut,
    DecideClaimAppealRequest,
    DecideClaimRequest,
    SubmitClaimAppealRequest,
    SubmitClaimRequest,
)
from app.modules.claims.service import ClaimService
from app.schemas.common import PaginatedResponse, PaginationParams

claims_router = APIRouter(tags=["Claims & Ownership"])


@claims_router.post(
    "/reports/{report_id}/claims",
    response_model=ClaimOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_claim(
    report_id: uuid.UUID,
    payload: SubmitClaimRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ClaimOut:
    res = ClaimService.submit_claim(
        uow.session,
        current_user=current_user,
        scope=scope,
        report_id=report_id,
        payload=payload,
    )
    uow.commit()
    return res


@claims_router.get("/claims/me", response_model=PaginatedResponse[ClaimOut])
def list_my_claims(
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
) -> PaginatedResponse[ClaimOut]:
    return ClaimService.list_my_claims(
        db,
        current_user=current_user,
        scope=scope,
        pagination=pagination,
    )


@claims_router.get("/admin/claims", response_model=PaginatedResponse[ClaimOut])
def list_admin_claims(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
) -> PaginatedResponse[ClaimOut]:
    return ClaimService.list_admin_claims(db, scope=scope, pagination=pagination, campus_id=campus_id)


@claims_router.get("/claims/{claim_id}", response_model=ClaimOut)
def get_claim(
    claim_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> ClaimOut:
    return ClaimService.get_claim(db, current_user=current_user, scope=scope, claim_id=claim_id)


@claims_router.post("/claims/{claim_id}/decide", response_model=ClaimDecisionOut)
def decide_claim(
    claim_id: uuid.UUID,
    payload: DecideClaimRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ClaimDecisionOut:
    res = ClaimService.decide_claim(
        uow.session,
        admin_user=current_user,
        scope=scope,
        claim_id=claim_id,
        payload=payload,
    )
    uow.commit()
    return res


@claims_router.post(
    "/claims/{claim_id}/appeal",
    response_model=ClaimAppealOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_claim_appeal(
    claim_id: uuid.UUID,
    payload: SubmitClaimAppealRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ClaimAppealOut:
    res = ClaimService.submit_appeal(
        uow.session,
        current_user=current_user,
        scope=scope,
        claim_id=claim_id,
        payload=payload,
    )
    uow.commit()
    return res


@claims_router.get("/admin/claim-appeals", response_model=PaginatedResponse[ClaimAppealOut])
def list_admin_claim_appeals(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
    status_filter: Annotated[str | None, Query(alias="status")] = None,
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
) -> PaginatedResponse[ClaimAppealOut]:
    return ClaimService.list_admin_appeals(
        db,
        scope=scope,
        pagination=pagination,
        status_filter=status_filter,
        campus_id=campus_id,
    )


@claims_router.post("/admin/claim-appeals/{appeal_id}/decide", response_model=ClaimAppealOut)
def decide_claim_appeal(
    appeal_id: uuid.UUID,
    payload: DecideClaimAppealRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ClaimAppealOut:
    res = ClaimService.decide_appeal(
        uow.session,
        admin_user=current_user,
        scope=scope,
        appeal_id=appeal_id,
        payload=payload,
    )
    uow.commit()
    return res
