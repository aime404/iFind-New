"""Custody and independent handover REST endpoints."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.dependencies import (
    get_actor_campus_scope,
    get_current_user,
    get_db_session,
    get_uow,
)
from app.core.scope import CampusScopeContext
from app.database.session import UnitOfWork
from app.models.identity import User
from app.modules.custody.schemas import (
    AcknowledgeReceiptRequest,
    CancelHandoverRequest,
    CustodyIntakeRequest,
    CustodyRecordOut,
    HandoverOut,
    ToggleQrRequest,
)
from app.modules.custody.service import CustodyService

custody_router = APIRouter(tags=["Custody & Handovers"])


@custody_router.get("/custody", response_model=list[CustodyRecordOut])
def list_custody_inventory(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
    status_filter: Annotated[str | None, Query(alias="status")] = None,
    overdue_only: Annotated[bool, Query()] = False,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[CustodyRecordOut]:
    return CustodyService.list_custody_records(
        db,
        scope=scope,
        campus_id=campus_id,
        status_filter=status_filter,
        overdue_only=overdue_only,
        limit=limit,
        offset=offset,
    )


@custody_router.post(
    "/custody/intake",
    response_model=CustodyRecordOut,
    status_code=status.HTTP_201_CREATED,
)
def register_custody_intake(
    payload: CustodyIntakeRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> CustodyRecordOut:
    res = CustodyService.register_intake(
        uow.session,
        current_user=current_user,
        scope=scope,
        payload=payload,
    )
    uow.commit()
    return res


@custody_router.post("/custody/{custody_id}/acknowledge-receipt", response_model=CustodyRecordOut)
def acknowledge_custody_receipt(
    custody_id: uuid.UUID,
    payload: AcknowledgeReceiptRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> CustodyRecordOut:
    res = CustodyService.acknowledge_receipt(
        uow.session,
        current_user=current_user,
        scope=scope,
        custody_id=custody_id,
        payload=payload,
    )
    uow.commit()
    return res


@custody_router.post("/custody/{custody_id}/qr-code", response_model=CustodyRecordOut)
def toggle_custody_qr(
    custody_id: uuid.UUID,
    payload: ToggleQrRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> CustodyRecordOut:
    res = CustodyService.toggle_qr(
        uow.session,
        admin_user=current_user,
        scope=scope,
        custody_id=custody_id,
        payload=payload,
    )
    uow.commit()
    return res


@custody_router.get("/handovers/me", response_model=list[HandoverOut])
def list_my_handovers(
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[HandoverOut]:
    return CustodyService.list_my_handovers(db, current_user=current_user, scope=scope)


@custody_router.post("/handovers/{handover_id}/confirm-release", response_model=HandoverOut)
def confirm_handover_release(
    handover_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> HandoverOut:
    res = CustodyService.confirm_handover_step(
        uow.session,
        current_user=current_user,
        scope=scope,
        handover_id=handover_id,
        step="release",
    )
    uow.commit()
    return res


@custody_router.post("/handovers/{handover_id}/confirm-receipt", response_model=HandoverOut)
def confirm_handover_receipt(
    handover_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> HandoverOut:
    res = CustodyService.confirm_handover_step(
        uow.session,
        current_user=current_user,
        scope=scope,
        handover_id=handover_id,
        step="receipt",
    )
    uow.commit()
    return res


@custody_router.post("/handovers/{handover_id}/cancel", response_model=HandoverOut)
def cancel_handover(
    handover_id: uuid.UUID,
    payload: CancelHandoverRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> HandoverOut:
    res = CustodyService.cancel_handover(
        uow.session,
        current_user=current_user,
        scope=scope,
        handover_id=handover_id,
        reason=payload.reason,
    )
    uow.commit()
    return res
