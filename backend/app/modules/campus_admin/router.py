"""Admin and Super Admin governance REST endpoints."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import select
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
from app.models.governance import AdminCampusAssignment, CustodianAssignment, LegalHold, TemporaryCustodyAuthorization
from app.models.identity import User
from app.modules.audit import AuditService
from app.modules.campus_admin.schemas import (
    AdminAssignmentOut,
    AdminAssignmentRequest,
    AdminHandoverOut,
    AdminReportOut,
    AdminUserSummaryOut,
    AuditLogOut,
    CreateCampusRequest,
    CustodianAssignmentOut,
    CustodianAssignmentRequest,
    DashboardMetricsOut,
    DecideDisciplinaryAppealRequest,
    DisciplinaryActionOut,
    DisciplinaryAppealOut,
    IssueDisciplineRequest,
    LegalHoldOut,
    PlaceLegalHoldRequest,
    ReinstateUserRequest,
    ReleaseLegalHoldRequest,
    RevokeRequest,
    SubmitDisciplinaryAppealRequest,
    SuperAdminOverviewOut,
    TempCustodyAuthOut,
    TempCustodyAuthRequest,
    UpdateCampusRequest,
)
from app.modules.campus_admin.service import CampusAdminService, _require_admin, _require_super_admin
from app.schemas.common import PaginationParams

campus_admin_router = APIRouter(tags=["Admin & Super Admin Governance"])


@campus_admin_router.get("/admin/dashboard/metrics", response_model=DashboardMetricsOut)
def get_dashboard_metrics(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> DashboardMetricsOut:
    return CampusAdminService.get_dashboard_metrics(db, scope=scope)


@campus_admin_router.get("/super-admin/overview", response_model=SuperAdminOverviewOut)
def get_super_admin_overview(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> SuperAdminOverviewOut:
    return CampusAdminService.get_super_admin_overview(db, scope=scope)


@campus_admin_router.get("/admin/reports", response_model=list[AdminReportOut])
def list_admin_reports(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[AdminReportOut]:
    return CampusAdminService.list_admin_reports(db, scope=scope, campus_id=campus_id, limit=limit)


@campus_admin_router.get("/admin/handovers", response_model=list[AdminHandoverOut])
def list_admin_handovers(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[AdminHandoverOut]:
    return CampusAdminService.list_admin_handovers(db, scope=scope, campus_id=campus_id, limit=limit)


@campus_admin_router.get("/admin/users", response_model=list[AdminUserSummaryOut])
def list_admin_users(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[AdminUserSummaryOut]:
    return CampusAdminService.list_admin_users(db, scope=scope, campus_id=campus_id, limit=limit)


@campus_admin_router.get("/admin/disciplinary-actions", response_model=list[DisciplinaryActionOut])
def list_disciplinary_actions(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[DisciplinaryActionOut]:
    return CampusAdminService.list_disciplinary_actions(db, scope=scope, limit=limit)


@campus_admin_router.get("/admin/disciplinary-appeals", response_model=list[DisciplinaryAppealOut])
def list_disciplinary_appeals(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[DisciplinaryAppealOut]:
    return CampusAdminService.list_disciplinary_appeals(db, scope=scope, limit=limit)


@campus_admin_router.get("/super-admin/campuses")
def list_all_campuses(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[dict[str, object]]:
    rows = CampusAdminService.list_all_campuses(db, scope=scope)
    return [{"id": str(c.id), "code": c.code, "name": c.name, "city": c.city, "is_active": c.is_active} for c in rows]


@campus_admin_router.post("/super-admin/campuses", status_code=status.HTTP_201_CREATED)
def create_campus(
    payload: CreateCampusRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> dict[str, object]:
    c = CampusAdminService.create_campus(uow.session, actor=current_user, scope=scope, payload=payload)
    uow.commit()
    return {"id": str(c.id), "code": c.code, "name": c.name, "city": c.city, "is_active": c.is_active}


@campus_admin_router.patch("/super-admin/campuses/{campus_id}")
def update_campus(
    campus_id: uuid.UUID,
    payload: UpdateCampusRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> dict[str, object]:
    c = CampusAdminService.update_campus(
        uow.session, actor=current_user, scope=scope, campus_id=campus_id, payload=payload
    )
    uow.commit()
    return {"id": str(c.id), "code": c.code, "name": c.name, "city": c.city, "is_active": c.is_active}


@campus_admin_router.get("/super-admin/admin-assignments", response_model=list[AdminAssignmentOut])
def list_admin_assignments(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[AdminAssignmentOut]:
    _require_super_admin(scope)
    rows = db.execute(select(AdminCampusAssignment).order_by(AdminCampusAssignment.granted_at.desc())).scalars().all()
    return [
        AdminAssignmentOut(
            id=r.id,
            admin_user_id=r.admin_user_id,
            campus_id=r.campus_id,
            status=r.status,
            granted_at=r.granted_at,
            revoked_at=r.revoked_at,
            notes=r.notes,
        )
        for r in rows
    ]


@campus_admin_router.post(
    "/super-admin/admin-assignments",
    response_model=AdminAssignmentOut,
    status_code=status.HTTP_201_CREATED,
)
def grant_admin_assignment(
    payload: AdminAssignmentRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> AdminAssignmentOut:
    res = CampusAdminService.grant_admin_assignment(uow.session, actor=current_user, scope=scope, payload=payload)
    uow.commit()
    return res


@campus_admin_router.post("/super-admin/admin-assignments/{assignment_id}/revoke", response_model=AdminAssignmentOut)
def revoke_admin_assignment(
    assignment_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> AdminAssignmentOut:
    res = CampusAdminService.revoke_admin_assignment(
        uow.session, actor=current_user, scope=scope, assignment_id=assignment_id
    )
    uow.commit()
    return res


@campus_admin_router.get("/admin/custodian-assignments", response_model=list[CustodianAssignmentOut])
def list_custodian_assignments(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[CustodianAssignmentOut]:
    _require_admin(scope)
    stmt = select(CustodianAssignment)
    if not scope.institution_wide:
        stmt = stmt.where(CustodianAssignment.campus_id.in_(scope.allowed_campus_ids))
    rows = db.execute(stmt.order_by(CustodianAssignment.granted_at.desc())).scalars().all()
    return [
        CustodianAssignmentOut(
            id=r.id,
            user_id=r.user_id,
            campus_id=r.campus_id,
            exchange_point_id=r.exchange_point_id,
            status=r.status,
            valid_from=r.valid_from,
            valid_until=r.valid_until,
            granted_at=r.granted_at,
            revoked_at=r.revoked_at,
        )
        for r in rows
    ]


@campus_admin_router.post(
    "/admin/custodian-assignments",
    response_model=CustodianAssignmentOut,
    status_code=status.HTTP_201_CREATED,
)
def grant_custodian_assignment(
    payload: CustodianAssignmentRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> CustodianAssignmentOut:
    res = CampusAdminService.grant_custodian_assignment(uow.session, actor=current_user, scope=scope, payload=payload)
    uow.commit()
    return res


@campus_admin_router.post("/admin/custodian-assignments/{assignment_id}/revoke", response_model=CustodianAssignmentOut)
def revoke_custodian_assignment(
    assignment_id: uuid.UUID,
    payload: RevokeRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> CustodianAssignmentOut:
    res = CampusAdminService.revoke_custodian_assignment(
        uow.session, actor=current_user, scope=scope, assignment_id=assignment_id, payload=payload
    )
    uow.commit()
    return res


@campus_admin_router.get("/admin/temporary-custody-authorizations", response_model=list[TempCustodyAuthOut])
def list_temp_custody_auths(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[TempCustodyAuthOut]:
    _require_admin(scope)
    stmt = select(TemporaryCustodyAuthorization)
    if not scope.institution_wide:
        stmt = stmt.where(TemporaryCustodyAuthorization.campus_id.in_(scope.allowed_campus_ids))
    rows = db.execute(stmt.order_by(TemporaryCustodyAuthorization.created_at.desc())).scalars().all()
    return [
        TempCustodyAuthOut(
            id=r.id,
            staff_user_id=r.staff_user_id,
            campus_id=r.campus_id,
            exchange_point_id=r.exchange_point_id,
            effective_start_at=r.effective_start_at,
            expires_at=r.expires_at,
            status=r.status,
            grant_reason=r.grant_reason,
            revoked_at=r.revoked_at,
        )
        for r in rows
    ]


@campus_admin_router.post(
    "/admin/temporary-custody-authorizations",
    response_model=TempCustodyAuthOut,
    status_code=status.HTTP_201_CREATED,
)
def grant_temp_custody_auth(
    payload: TempCustodyAuthRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> TempCustodyAuthOut:
    res = CampusAdminService.grant_temp_custody_auth(uow.session, actor=current_user, scope=scope, payload=payload)
    uow.commit()
    return res


@campus_admin_router.post(
    "/admin/temporary-custody-authorizations/{auth_id}/revoke",
    response_model=TempCustodyAuthOut,
)
def revoke_temp_custody_auth(
    auth_id: uuid.UUID,
    payload: RevokeRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> TempCustodyAuthOut:
    res = CampusAdminService.revoke_temp_custody_auth(
        uow.session, actor=current_user, scope=scope, auth_id=auth_id, payload=payload
    )
    uow.commit()
    return res


@campus_admin_router.post(
    "/admin/users/{user_id}/discipline",
    response_model=DisciplinaryActionOut,
    status_code=status.HTTP_201_CREATED,
)
def issue_discipline(
    user_id: uuid.UUID,
    payload: IssueDisciplineRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> DisciplinaryActionOut:
    res = CampusAdminService.issue_discipline(
        uow.session, admin_user=current_user, scope=scope, target_user_id=user_id, payload=payload
    )
    uow.commit()
    return res


@campus_admin_router.post("/admin/users/{user_id}/reinstate")
def reinstate_user(
    user_id: uuid.UUID,
    payload: ReinstateUserRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> dict[str, str]:
    CampusAdminService.reinstate_user(
        uow.session, admin_user=current_user, scope=scope, target_user_id=user_id, payload=payload
    )
    uow.commit()
    return {"status": "reinstated"}


@campus_admin_router.post(
    "/users/me/disciplinary-appeals",
    response_model=DisciplinaryAppealOut,
    status_code=status.HTTP_201_CREATED,
)
def submit_disciplinary_appeal(
    payload: SubmitDisciplinaryAppealRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> DisciplinaryAppealOut:
    res = CampusAdminService.submit_disciplinary_appeal(uow.session, current_user=current_user, payload=payload)
    uow.commit()
    return res


@campus_admin_router.post("/admin/disciplinary-appeals/{appeal_id}/decide", response_model=DisciplinaryAppealOut)
def decide_disciplinary_appeal(
    appeal_id: uuid.UUID,
    payload: DecideDisciplinaryAppealRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> DisciplinaryAppealOut:
    res = CampusAdminService.decide_disciplinary_appeal(
        uow.session, admin_user=current_user, scope=scope, appeal_id=appeal_id, payload=payload
    )
    uow.commit()
    return res


@campus_admin_router.get("/admin/legal-holds", response_model=list[LegalHoldOut])
def list_legal_holds(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[LegalHoldOut]:
    _require_admin(scope)
    stmt = select(LegalHold)
    if not scope.institution_wide:
        stmt = stmt.where(LegalHold.campus_id.in_(scope.allowed_campus_ids))
    rows = db.execute(stmt.order_by(LegalHold.placed_at.desc())).scalars().all()
    return [
        LegalHoldOut(
            id=r.id,
            campus_id=r.campus_id,
            status=r.status,
            authority=r.authority,
            reason=r.reason,
            placed_at=r.placed_at,
            released_at=r.released_at,
            release_reason=r.release_reason,
        )
        for r in rows
    ]


@campus_admin_router.post("/admin/legal-holds", response_model=LegalHoldOut, status_code=status.HTTP_201_CREATED)
def place_legal_hold(
    payload: PlaceLegalHoldRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> LegalHoldOut:
    res = CampusAdminService.place_legal_hold(uow.session, actor=current_user, scope=scope, payload=payload)
    uow.commit()
    return res


@campus_admin_router.post("/admin/legal-holds/{hold_id}/release", response_model=LegalHoldOut)
def release_legal_hold(
    hold_id: uuid.UUID,
    payload: ReleaseLegalHoldRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> LegalHoldOut:
    res = CampusAdminService.release_legal_hold(
        uow.session, actor=current_user, scope=scope, hold_id=hold_id, payload=payload
    )
    uow.commit()
    return res


@campus_admin_router.get("/admin/audit-logs", response_model=list[AuditLogOut])
def list_audit_logs(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[AuditLogOut]:
    _require_admin(scope)
    rows = AuditService.list_events(db, scope, pagination)
    return [
        AuditLogOut(
            id=r.id,
            campus_id=r.campus_id,
            actor_pseudonym=r.actor_pseudonym,
            action=r.action,
            entity_type=r.entity_type,
            entity_id=r.entity_id,
            metadata=r.metadata_json,
            created_at=r.created_at,
        )
        for r in rows
    ]
