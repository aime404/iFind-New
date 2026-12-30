"""Campus Admin and Super Admin governance, dashboard metrics, discipline, and legal holds."""

import uuid

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload

from app.background import OutboxService
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationDomainError
from app.core.scope import CampusScopeContext
from app.database.base import utc_now
from app.models.campus import Campus, ExchangePoint
from app.models.claims import Claim, ClaimAppeal
from app.models.communications import Message, MessageReport
from app.models.custody import CustodyRecord, Handover
from app.models.governance import (
    AdminCampusAssignment,
    CustodianAssignment,
    DisciplinaryAction,
    DisciplinaryAppeal,
    LegalHold,
    LegalHoldScopeTarget,
    TemporaryCustodyAuthorization,
)
from app.models.identity import InstitutionalVerificationApplication, User
from app.models.reporting import Report
from app.modules.audit import AuditService
from app.modules.campus_admin.schemas import (
    AdminAssignmentOut,
    AdminAssignmentRequest,
    AdminHandoverOut,
    AdminReportOut,
    AdminUserSummaryOut,
    CampusMetricsRowOut,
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
from app.modules.notifications.service import NotificationService


def _require_super_admin(scope: CampusScopeContext) -> None:
    if scope.role != "super_admin":
        raise ForbiddenError("Super Admin privileges are required.")


def _require_admin(scope: CampusScopeContext) -> None:
    if scope.role not in ("admin", "super_admin"):
        raise ForbiddenError("Administrative privileges are required.")


def _campus_filter(stmt, model_cls, scope: CampusScopeContext):
    if scope.institution_wide:
        return stmt
    return stmt.where(model_cls.campus_id.in_(scope.allowed_campus_ids))


class CampusAdminService:
    """Dashboard metrics, campus/admin/custodian management, discipline, and legal holds."""

    @staticmethod
    def get_dashboard_metrics(db: Session, *, scope: CampusScopeContext) -> DashboardMetricsOut:
        _require_admin(scope)
        now = utc_now()

        def _count(stmt) -> int:
            return int(db.execute(stmt).scalar_one())

        active_reports = _count(
            _campus_filter(
                select(func.count()).select_from(Report).where(Report.listing_status == "active"),
                Report,
                scope,
            )
        )
        open_claims = _count(
            _campus_filter(
                select(func.count()).select_from(Claim).where(
                    Claim.status.in_(("submitted", "under_review", "disputed", "inconclusive_held"))
                ),
                Claim,
                scope,
            )
        )
        pending_verifications = _count(
            _campus_filter(
                select(func.count())
                .select_from(InstitutionalVerificationApplication)
                .where(InstitutionalVerificationApplication.status == "pending_review"),
                InstitutionalVerificationApplication,
                scope,
            )
        )
        custody_inventory = _count(
            _campus_filter(
                select(func.count()).select_from(CustodyRecord).where(CustodyRecord.custody_status == "in_custody"),
                CustodyRecord,
                scope,
            )
        )
        overdue_custody = _count(
            _campus_filter(
                select(func.count())
                .select_from(CustodyRecord)
                .where(
                    CustodyRecord.custody_status == "in_custody",
                    CustodyRecord.retention_due_at.is_not(None),
                    CustodyRecord.retention_due_at <= now,
                ),
                CustodyRecord,
                scope,
            )
        )
        pending_handovers = _count(
            _campus_filter(
                select(func.count())
                .select_from(Handover)
                .where(Handover.status.in_(("pending_confirmation", "partially_confirmed"))),
                Handover,
                scope,
            )
        )

        ca_stmt = (
            select(func.count())
            .select_from(ClaimAppeal)
            .join(Claim, Claim.id == ClaimAppeal.claim_id)
            .where(ClaimAppeal.status == "pending")
        )
        if not scope.institution_wide:
            ca_stmt = ca_stmt.where(Claim.campus_id.in_(scope.allowed_campus_ids))
        pending_claim_appeals = _count(ca_stmt)

        da_stmt = (
            select(func.count())
            .select_from(DisciplinaryAppeal)
            .join(DisciplinaryAction, DisciplinaryAction.id == DisciplinaryAppeal.disciplinary_action_id)
            .where(DisciplinaryAppeal.decision == "pending")
        )
        if not scope.institution_wide:
            da_stmt = da_stmt.where(DisciplinaryAction.campus_id.in_(scope.allowed_campus_ids))
        pending_disc_appeals = _count(da_stmt)

        mr_stmt = (
            select(func.count())
            .select_from(MessageReport)
            .join(Message, Message.id == MessageReport.message_id)
            .where(MessageReport.moderation_status == "pending")
        )
        pending_msg_reports = _count(mr_stmt)

        return DashboardMetricsOut(
            active_reports=active_reports,
            open_claims=open_claims,
            pending_verifications=pending_verifications,
            custody_inventory=custody_inventory,
            overdue_custody_items=overdue_custody,
            pending_handovers=pending_handovers,
            pending_claim_appeals=pending_claim_appeals,
            pending_disciplinary_appeals=pending_disc_appeals,
            pending_message_reports=pending_msg_reports,
        )

    @staticmethod
    def list_all_campuses(db: Session, *, scope: CampusScopeContext) -> list[Campus]:
        _require_super_admin(scope)
        return list(db.execute(select(Campus).order_by(Campus.name.asc())).scalars().all())

    @staticmethod
    def create_campus(db: Session, *, actor: User, scope: CampusScopeContext, payload: CreateCampusRequest) -> Campus:
        _require_super_admin(scope)
        code = payload.code.strip().upper()
        if db.execute(select(Campus.id).where(Campus.code == code)).scalar_one_or_none() is not None:
            raise ConflictError("Campus code already exists.")
        campus = Campus(code=code, name=payload.name.strip(), city=payload.city.strip(), is_active=True)
        db.add(campus)
        db.flush()
        AuditService.record_event(
            db,
            action="CAMPUS_CREATED",
            entity_type="campus",
            entity_id=campus.id,
            campus_id=campus.id,
            actor_id=actor.id,
        )
        return campus

    @staticmethod
    def update_campus(
        db: Session, *, actor: User, scope: CampusScopeContext, campus_id: uuid.UUID, payload: UpdateCampusRequest
    ) -> Campus:
        _require_super_admin(scope)
        campus = db.execute(select(Campus).where(Campus.id == campus_id)).scalar_one_or_none()
        if campus is None:
            raise NotFoundError("Campus not found.")
        if payload.name is not None:
            campus.name = payload.name.strip()
        if payload.city is not None:
            campus.city = payload.city.strip()
        if payload.is_active is not None:
            campus.is_active = payload.is_active
        db.flush()
        AuditService.record_event(
            db,
            action="CAMPUS_UPDATED",
            entity_type="campus",
            entity_id=campus.id,
            campus_id=campus.id,
            actor_id=actor.id,
        )
        return campus

    @staticmethod
    def grant_admin_assignment(
        db: Session, *, actor: User, scope: CampusScopeContext, payload: AdminAssignmentRequest
    ) -> AdminAssignmentOut:
        _require_super_admin(scope)
        target = (
            db.execute(select(User).options(joinedload(User.role)).where(User.id == payload.admin_user_id))
            .unique()
            .scalar_one_or_none()
        )
        if target is None or target.role.name != "admin":
            raise ValidationDomainError("Target user must hold the 'admin' role.")
        existing = db.execute(
            select(AdminCampusAssignment.id).where(
                AdminCampusAssignment.admin_user_id == payload.admin_user_id,
                AdminCampusAssignment.campus_id == payload.campus_id,
                AdminCampusAssignment.status == "active",
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError("Active admin assignment already exists for this campus.")
        row = AdminCampusAssignment(
            admin_user_id=payload.admin_user_id,
            campus_id=payload.campus_id,
            status="active",
            granted_by=actor.id,
            notes=payload.notes,
        )
        db.add(row)
        db.flush()
        AuditService.record_event(
            db,
            action="ADMIN_CAMPUS_GRANTED",
            entity_type="admin_campus_assignment",
            entity_id=row.id,
            campus_id=row.campus_id,
            actor_id=actor.id,
        )
        return AdminAssignmentOut(
            id=row.id,
            admin_user_id=row.admin_user_id,
            campus_id=row.campus_id,
            status=row.status,
            granted_at=row.granted_at,
            revoked_at=row.revoked_at,
            notes=row.notes,
        )

    @staticmethod
    def revoke_admin_assignment(
        db: Session, *, actor: User, scope: CampusScopeContext, assignment_id: uuid.UUID
    ) -> AdminAssignmentOut:
        _require_super_admin(scope)
        row = db.execute(
            select(AdminCampusAssignment).where(AdminCampusAssignment.id == assignment_id)
        ).scalar_one_or_none()
        if row is None:
            raise NotFoundError("Admin assignment not found.")
        if row.status != "active":
            raise ConflictError("Assignment is already revoked.")
        row.status = "revoked"
        row.revoked_by = actor.id
        row.revoked_at = utc_now()
        db.flush()
        AuditService.record_event(
            db,
            action="ADMIN_CAMPUS_REVOKED",
            entity_type="admin_campus_assignment",
            entity_id=row.id,
            campus_id=row.campus_id,
            actor_id=actor.id,
        )
        return AdminAssignmentOut(
            id=row.id,
            admin_user_id=row.admin_user_id,
            campus_id=row.campus_id,
            status=row.status,
            granted_at=row.granted_at,
            revoked_at=row.revoked_at,
            notes=row.notes,
        )

    @staticmethod
    def grant_custodian_assignment(
        db: Session, *, actor: User, scope: CampusScopeContext, payload: CustodianAssignmentRequest
    ) -> CustodianAssignmentOut:
        _require_admin(scope)
        scope.assert_campus_access(payload.campus_id)
        if payload.exchange_point_id is not None:
            ep = db.execute(
                select(ExchangePoint.id).where(
                    ExchangePoint.id == payload.exchange_point_id,
                    ExchangePoint.campus_id == payload.campus_id,
                )
            ).scalar_one_or_none()
            if ep is None:
                raise NotFoundError("Exchange point not found for this campus.")
        row = CustodianAssignment(
            user_id=payload.user_id,
            campus_id=payload.campus_id,
            exchange_point_id=payload.exchange_point_id,
            status="active",
            valid_until=payload.valid_until,
            granted_by=actor.id,
            notes=payload.notes,
        )
        db.add(row)
        db.flush()
        AuditService.record_event(
            db,
            action="CUSTODIAN_AUTHORIZED",
            entity_type="custodian_assignment",
            entity_id=row.id,
            campus_id=row.campus_id,
            actor_id=actor.id,
        )
        return CustodianAssignmentOut(
            id=row.id,
            user_id=row.user_id,
            campus_id=row.campus_id,
            exchange_point_id=row.exchange_point_id,
            status=row.status,
            valid_from=row.valid_from,
            valid_until=row.valid_until,
            granted_at=row.granted_at,
            revoked_at=row.revoked_at,
        )

    @staticmethod
    def revoke_custodian_assignment(
        db: Session, *, actor: User, scope: CampusScopeContext, assignment_id: uuid.UUID, payload: RevokeRequest
    ) -> CustodianAssignmentOut:
        _require_admin(scope)
        row = db.execute(
            select(CustodianAssignment).where(CustodianAssignment.id == assignment_id)
        ).scalar_one_or_none()
        if row is None:
            raise NotFoundError("Custodian assignment not found.")
        scope.assert_campus_access(row.campus_id)
        if row.status != "active":
            raise ConflictError("Custodian assignment is already revoked.")
        row.status = "revoked"
        row.revoked_by = actor.id
        row.revoked_at = utc_now()
        row.revocation_reason = payload.reason.strip()
        db.flush()
        AuditService.record_event(
            db,
            action="CUSTODIAN_REVOKED",
            entity_type="custodian_assignment",
            entity_id=row.id,
            campus_id=row.campus_id,
            actor_id=actor.id,
            metadata={"reason": row.revocation_reason},
        )
        return CustodianAssignmentOut(
            id=row.id,
            user_id=row.user_id,
            campus_id=row.campus_id,
            exchange_point_id=row.exchange_point_id,
            status=row.status,
            valid_from=row.valid_from,
            valid_until=row.valid_until,
            granted_at=row.granted_at,
            revoked_at=row.revoked_at,
        )

    @staticmethod
    def grant_temp_custody_auth(
        db: Session, *, actor: User, scope: CampusScopeContext, payload: TempCustodyAuthRequest
    ) -> TempCustodyAuthOut:
        _require_admin(scope)
        scope.assert_campus_access(payload.campus_id)
        if payload.expires_at <= payload.effective_start_at:
            raise ValidationDomainError("expires_at must be after effective_start_at.")
        staff = (
            db.execute(select(User).options(joinedload(User.role)).where(User.id == payload.staff_user_id))
            .unique()
            .scalar_one_or_none()
        )
        if staff is None or staff.account_status != "active" or staff.role.name not in ("staff", "admin"):
            raise ValidationDomainError("Target user must be an active eligible university staff member.")
        row = TemporaryCustodyAuthorization(
            staff_user_id=payload.staff_user_id,
            granted_by=actor.id,
            campus_id=payload.campus_id,
            exchange_point_id=payload.exchange_point_id,
            effective_start_at=payload.effective_start_at,
            expires_at=payload.expires_at,
            status="active",
            grant_reason=payload.grant_reason.strip(),
        )
        db.add(row)
        db.flush()
        AuditService.record_event(
            db,
            action="TEMP_CUSTODY_AUTH_GRANTED",
            entity_type="temporary_custody_authorization",
            entity_id=row.id,
            campus_id=row.campus_id,
            actor_id=actor.id,
        )
        return TempCustodyAuthOut(
            id=row.id,
            staff_user_id=row.staff_user_id,
            campus_id=row.campus_id,
            exchange_point_id=row.exchange_point_id,
            effective_start_at=row.effective_start_at,
            expires_at=row.expires_at,
            status=row.status,
            grant_reason=row.grant_reason,
            revoked_at=row.revoked_at,
        )

    @staticmethod
    def revoke_temp_custody_auth(
        db: Session, *, actor: User, scope: CampusScopeContext, auth_id: uuid.UUID, payload: RevokeRequest
    ) -> TempCustodyAuthOut:
        _require_admin(scope)
        row = db.execute(
            select(TemporaryCustodyAuthorization).where(TemporaryCustodyAuthorization.id == auth_id)
        ).scalar_one_or_none()
        if row is None:
            raise NotFoundError("Temporary custody authorization not found.")
        scope.assert_campus_access(row.campus_id)
        row.status = "revoked"
        row.revoked_by = actor.id
        row.revoked_at = utc_now()
        row.revocation_reason = payload.reason.strip()
        db.flush()
        AuditService.record_event(
            db,
            action="TEMP_CUSTODY_AUTH_REVOKED",
            entity_type="temporary_custody_authorization",
            entity_id=row.id,
            campus_id=row.campus_id,
            actor_id=actor.id,
        )
        return TempCustodyAuthOut(
            id=row.id,
            staff_user_id=row.staff_user_id,
            campus_id=row.campus_id,
            exchange_point_id=row.exchange_point_id,
            effective_start_at=row.effective_start_at,
            expires_at=row.expires_at,
            status=row.status,
            grant_reason=row.grant_reason,
            revoked_at=row.revoked_at,
        )

    @staticmethod
    def issue_discipline(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        target_user_id: uuid.UUID,
        payload: IssueDisciplineRequest,
    ) -> DisciplinaryActionOut:
        _require_admin(scope)
        scope.assert_campus_access(payload.campus_id)
        target = db.execute(select(User).where(User.id == target_user_id)).scalar_one_or_none()
        if target is None:
            raise NotFoundError("Target user not found.")

        action = DisciplinaryAction(
            campus_id=payload.campus_id,
            user_id=target.id,
            issued_by=admin_user.id,
            action_type=payload.action_type,
            restricted_features=payload.restricted_features,
            reason=payload.reason.strip(),
            ends_at=payload.ends_at,
            status="active",
        )
        db.add(action)
        if payload.action_type == "suspension":
            target.account_status = "suspended"
            db.execute(
                update(Report).where(Report.reporter_id == target.id).values(is_frozen_by_suspension=True)
            )
        elif payload.action_type == "termination":
            target.account_status = "terminated"
        db.flush()

        AuditService.record_event(
            db,
            action="DISCIPLINARY_ACTION_ISSUED",
            entity_type="disciplinary_action",
            entity_id=action.id,
            campus_id=payload.campus_id,
            actor_id=admin_user.id,
            metadata={"action_type": payload.action_type, "target_user_id": str(target.id)},
        )
        NotificationService.notify_user(
            db,
            user_id=target.id,
            event_type="disciplinary_action_issued",
            title=f"Account disciplinary notice: {payload.action_type}",
            body=f"Reason: {payload.reason.strip()}. You may submit a disciplinary appeal.",
            is_mandatory=True,
        )
        return DisciplinaryActionOut(
            id=action.id,
            campus_id=action.campus_id,
            user_id=action.user_id,
            issued_by=action.issued_by,
            action_type=action.action_type,
            status=action.status,
            reason=action.reason,
            starts_at=action.starts_at,
            ends_at=action.ends_at,
        )

    @staticmethod
    def reinstate_user(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        target_user_id: uuid.UUID,
        payload: ReinstateUserRequest,
    ) -> None:
        _require_admin(scope)
        scope.assert_campus_access(payload.campus_id)
        target = db.execute(select(User).where(User.id == target_user_id)).scalar_one_or_none()
        if target is None:
            raise NotFoundError("Target user not found.")
        target.account_status = "active"
        db.execute(
            update(Report).where(Report.reporter_id == target.id).values(is_frozen_by_suspension=False)
        )
        db.execute(
            update(DisciplinaryAction)
            .where(DisciplinaryAction.user_id == target.id, DisciplinaryAction.status == "active")
            .values(status="lifted", lifted_by=admin_user.id, lifted_at=utc_now())
        )
        db.flush()
        AuditService.record_event(
            db,
            action="USER_REINSTATED",
            entity_type="user",
            entity_id=target.id,
            campus_id=payload.campus_id,
            actor_id=admin_user.id,
            metadata={"reason": payload.reason.strip()},
        )

    @staticmethod
    def submit_disciplinary_appeal(
        db: Session, *, current_user: User, payload: SubmitDisciplinaryAppealRequest
    ) -> DisciplinaryAppealOut:
        action = db.execute(
            select(DisciplinaryAction).where(DisciplinaryAction.id == payload.disciplinary_action_id)
        ).scalar_one_or_none()
        if action is None or action.user_id != current_user.id:
            raise ForbiddenError("You can only appeal your own disciplinary actions.")
        appeal = DisciplinaryAppeal(
            disciplinary_action_id=action.id,
            appellant_id=current_user.id,
            reason=payload.reason.strip(),
            decision="pending",
        )
        db.add(appeal)
        db.flush()
        AuditService.record_event(
            db,
            action="DISCIPLINARY_APPEAL_FILED",
            entity_type="disciplinary_appeal",
            entity_id=appeal.id,
            campus_id=action.campus_id,
            actor_id=current_user.id,
        )
        return DisciplinaryAppealOut(
            id=appeal.id,
            disciplinary_action_id=appeal.disciplinary_action_id,
            appellant_id=appeal.appellant_id,
            decision=appeal.decision,
            reason=appeal.reason,
            decision_notes=appeal.decision_notes,
            created_at=appeal.created_at,
            decided_at=appeal.decided_at,
        )

    @staticmethod
    def decide_disciplinary_appeal(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        appeal_id: uuid.UUID,
        payload: DecideDisciplinaryAppealRequest,
    ) -> DisciplinaryAppealOut:
        _require_admin(scope)
        row = db.execute(
            select(DisciplinaryAppeal, DisciplinaryAction)
            .join(DisciplinaryAction, DisciplinaryAction.id == DisciplinaryAppeal.disciplinary_action_id)
            .where(DisciplinaryAppeal.id == appeal_id)
        ).one_or_none()
        if row is None:
            raise NotFoundError("Disciplinary appeal not found.")
        appeal, action = row
        if action.campus_id is not None:
            scope.assert_campus_access(action.campus_id)
        # Approved rule: original Admin reviews disciplinary appeals (Super Admin may also oversee)
        if scope.role != "super_admin" and action.issued_by != admin_user.id:
            raise ForbiddenError("Disciplinary appeals must be reviewed by the original issuing Admin.")

        appeal.decision = payload.decision
        appeal.decision_notes = payload.decision_notes.strip()
        appeal.reviewed_by = admin_user.id
        appeal.decided_at = utc_now()
        if payload.decision == "overturned" and action.user_id is not None and action.campus_id is not None:
            CampusAdminService.reinstate_user(
                db,
                admin_user=admin_user,
                scope=scope,
                target_user_id=action.user_id,
                payload=ReinstateUserRequest(campus_id=action.campus_id, reason=payload.decision_notes),
            )
        db.flush()
        return DisciplinaryAppealOut(
            id=appeal.id,
            disciplinary_action_id=appeal.disciplinary_action_id,
            appellant_id=appeal.appellant_id,
            decision=appeal.decision,
            reason=appeal.reason,
            decision_notes=appeal.decision_notes,
            created_at=appeal.created_at,
            decided_at=appeal.decided_at,
        )

    @staticmethod
    def place_legal_hold(
        db: Session, *, actor: User, scope: CampusScopeContext, payload: PlaceLegalHoldRequest
    ) -> LegalHoldOut:
        _require_admin(scope)
        scope.assert_campus_access(payload.campus_id)
        hold = LegalHold(
            campus_id=payload.campus_id,
            reason=payload.reason.strip(),
            authority=payload.authority.strip(),
            scope_description=payload.scope_description.strip(),
            external_asset_refs=list(payload.external_asset_refs),
            placed_by=actor.id,
            status="active",
        )
        db.add(hold)
        db.flush()
        for tgt in payload.scope_targets:
            db.add(
                LegalHoldScopeTarget(
                    legal_hold_id=hold.id,
                    data_category=tgt.data_category,
                    entity_type=tgt.entity_type,
                    entity_id=tgt.entity_id,
                    expansion_mode=tgt.expansion_mode,
                )
            )
        db.flush()
        AuditService.record_event(
            db,
            action="LEGAL_HOLD_PLACED",
            entity_type="legal_hold",
            entity_id=hold.id,
            campus_id=hold.campus_id,
            actor_id=actor.id,
        )
        return LegalHoldOut(
            id=hold.id,
            campus_id=hold.campus_id,
            status=hold.status,
            authority=hold.authority,
            reason=hold.reason,
            placed_at=hold.placed_at,
            released_at=hold.released_at,
            release_reason=hold.release_reason,
        )

    @staticmethod
    def release_legal_hold(
        db: Session,
        *,
        actor: User,
        scope: CampusScopeContext,
        hold_id: uuid.UUID,
        payload: ReleaseLegalHoldRequest,
    ) -> LegalHoldOut:
        _require_admin(scope)
        hold = db.execute(select(LegalHold).where(LegalHold.id == hold_id).with_for_update()).scalar_one_or_none()
        if hold is None:
            raise NotFoundError("Legal hold not found.")
        scope.assert_campus_access(hold.campus_id)
        if hold.status != "active":
            raise ConflictError("Legal hold has already been released.")
        hold.status = "released"
        hold.released_by = actor.id
        hold.released_at = utc_now()
        hold.release_reason = payload.release_reason.strip()
        db.flush()
        OutboxService.enqueue_job(
            db,
            job_type="legal_hold_resumption",
            idempotency_key=f"legal_hold_resumption:{hold.id}",
            payload={"legal_hold_id": str(hold.id), "campus_id": str(hold.campus_id)},
        )
        AuditService.record_event(
            db,
            action="LEGAL_HOLD_RELEASED",
            entity_type="legal_hold",
            entity_id=hold.id,
            campus_id=hold.campus_id,
            actor_id=actor.id,
            metadata={"release_reason": hold.release_reason},
        )
        return LegalHoldOut(
            id=hold.id,
            campus_id=hold.campus_id,
            status=hold.status,
            authority=hold.authority,
            reason=hold.reason,
            placed_at=hold.placed_at,
            released_at=hold.released_at,
            release_reason=hold.release_reason,
        )

    @staticmethod
    def list_admin_reports(
        db: Session, *, scope: CampusScopeContext, campus_id: uuid.UUID | None = None, limit: int = 50
    ) -> list[AdminReportOut]:
        _require_admin(scope)
        stmt = _campus_filter(select(Report), Report, scope)
        if campus_id is not None:
            scope.assert_campus_access(campus_id)
            stmt = stmt.where(Report.campus_id == campus_id)
        rows = db.execute(stmt.order_by(Report.created_at.desc()).limit(limit)).scalars().all()
        return [
            AdminReportOut(
                id=r.id,
                campus_id=r.campus_id,
                report_type=r.report_type,
                title=r.title,
                approximate_location=r.approximate_location,
                listing_status=r.listing_status,
                is_frozen_by_suspension=r.is_frozen_by_suspension,
                created_at=r.created_at,
            )
            for r in rows
        ]

    @staticmethod
    def list_admin_handovers(
        db: Session, *, scope: CampusScopeContext, campus_id: uuid.UUID | None = None, limit: int = 50
    ) -> list[AdminHandoverOut]:
        _require_admin(scope)
        stmt = _campus_filter(select(Handover), Handover, scope)
        if campus_id is not None:
            scope.assert_campus_access(campus_id)
            stmt = stmt.where(Handover.campus_id == campus_id)
        rows = db.execute(stmt.order_by(Handover.id.desc()).limit(limit)).scalars().all()
        return [
            AdminHandoverOut(
                id=h.id,
                campus_id=h.campus_id,
                report_id=h.report_id,
                claim_id=h.claim_id,
                pathway=h.pathway,
                status=h.status,
                expected_releaser_id=h.expected_releaser_id,
                expected_recipient_id=h.expected_recipient_id,
                receipt_number=h.receipt_number,
                completed_at=h.completed_at,
            )
            for h in rows
        ]

    @staticmethod
    def list_admin_users(
        db: Session, *, scope: CampusScopeContext, campus_id: uuid.UUID | None = None, limit: int = 50
    ) -> list[AdminUserSummaryOut]:
        _require_admin(scope)
        stmt = select(User).options(joinedload(User.role))
        if not scope.institution_wide:
            stmt = stmt.where(User.primary_campus_id.in_(scope.allowed_campus_ids))
        if campus_id is not None:
            scope.assert_campus_access(campus_id)
            stmt = stmt.where(User.primary_campus_id == campus_id)
        rows = db.execute(stmt.order_by(User.created_at.desc()).limit(limit)).scalars().all()
        return [
            AdminUserSummaryOut(
                id=u.id,
                full_name=u.full_name,
                role=u.role.name,
                primary_campus_id=u.primary_campus_id,
                account_status=u.account_status,
                eligibility_status=u.eligibility_status,
                deactivation_effective_at=u.deactivation_effective_at,
                created_at=u.created_at,
            )
            for u in rows
        ]

    @staticmethod
    def list_disciplinary_actions(
        db: Session, *, scope: CampusScopeContext, limit: int = 50
    ) -> list[DisciplinaryActionOut]:
        _require_admin(scope)
        stmt = _campus_filter(select(DisciplinaryAction), DisciplinaryAction, scope)
        rows = db.execute(stmt.order_by(DisciplinaryAction.starts_at.desc()).limit(limit)).scalars().all()
        return [
            DisciplinaryActionOut(
                id=d.id,
                campus_id=d.campus_id,
                user_id=d.user_id,
                issued_by=d.issued_by,
                action_type=d.action_type,
                status=d.status,
                reason=d.reason,
                starts_at=d.starts_at,
                ends_at=d.ends_at,
            )
            for d in rows
        ]

    @staticmethod
    def list_disciplinary_appeals(
        db: Session, *, scope: CampusScopeContext, limit: int = 50
    ) -> list[DisciplinaryAppealOut]:
        _require_admin(scope)
        stmt = select(DisciplinaryAppeal).join(
            DisciplinaryAction, DisciplinaryAction.id == DisciplinaryAppeal.disciplinary_action_id
        )
        if not scope.institution_wide:
            stmt = stmt.where(DisciplinaryAction.campus_id.in_(scope.allowed_campus_ids))
        rows = db.execute(stmt.order_by(DisciplinaryAppeal.created_at.desc()).limit(limit)).scalars().all()
        return [
            DisciplinaryAppealOut(
                id=a.id,
                disciplinary_action_id=a.disciplinary_action_id,
                appellant_id=a.appellant_id,
                decision=a.decision,
                reason=a.reason,
                decision_notes=a.decision_notes,
                created_at=a.created_at,
                decided_at=a.decided_at,
            )
            for a in rows
        ]

    @staticmethod
    def get_super_admin_overview(db: Session, *, scope: CampusScopeContext) -> SuperAdminOverviewOut:
        _require_super_admin(scope)
        totals = CampusAdminService.get_dashboard_metrics(db, scope=scope)
        now = utc_now()
        campuses = db.execute(select(Campus).order_by(Campus.name.asc())).scalars().all()
        rows: list[CampusMetricsRowOut] = []
        for c in campuses:
            active_reports = int(
                db.execute(
                    select(func.count())
                    .select_from(Report)
                    .where(Report.campus_id == c.id, Report.listing_status == "active")
                ).scalar_one()
            )
            open_claims = int(
                db.execute(
                    select(func.count())
                    .select_from(Claim)
                    .where(
                        Claim.campus_id == c.id,
                        Claim.status.in_(("submitted", "under_review", "disputed", "inconclusive_held")),
                    )
                ).scalar_one()
            )
            custody_inv = int(
                db.execute(
                    select(func.count())
                    .select_from(CustodyRecord)
                    .where(CustodyRecord.campus_id == c.id, CustodyRecord.custody_status == "in_custody")
                ).scalar_one()
            )
            overdue_cust = int(
                db.execute(
                    select(func.count())
                    .select_from(CustodyRecord)
                    .where(
                        CustodyRecord.campus_id == c.id,
                        CustodyRecord.custody_status == "in_custody",
                        CustodyRecord.retention_due_at.is_not(None),
                        CustodyRecord.retention_due_at <= now,
                    )
                ).scalar_one()
            )
            active_admins = int(
                db.execute(
                    select(func.count())
                    .select_from(AdminCampusAssignment)
                    .where(AdminCampusAssignment.campus_id == c.id, AdminCampusAssignment.status == "active")
                ).scalar_one()
            )
            rows.append(
                CampusMetricsRowOut(
                    campus_id=c.id,
                    campus_code=c.code,
                    campus_name=c.name,
                    is_active=c.is_active,
                    active_reports=active_reports,
                    open_claims=open_claims,
                    custody_inventory=custody_inv,
                    overdue_custody_items=overdue_cust,
                    active_admins=active_admins,
                )
            )
        return SuperAdminOverviewOut(totals=totals, campuses=rows)
