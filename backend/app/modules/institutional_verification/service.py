"""Institutional verification application & manual Admin review service."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.background import OutboxService
from app.core.errors import ConflictError, ForbiddenError
from app.core.scope import CampusScopeContext
from app.database.base import utc_now
from app.models.identity import InstitutionalVerificationApplication, User, UserIdentifier
from app.modules.audit import AuditService
from app.modules.institutional_verification.schemas import (
    CreateVerificationApplicationRequest,
    DecideVerificationApplicationRequest,
    VerificationApplicationAdminOut,
    VerificationApplicationUserOut,
)
from app.modules.notifications.service import NotificationService
from app.repositories import BaseCampusScopedRepository
from app.schemas.common import PaginatedResponse, PaginationParams


class _VerificationAppRepo(BaseCampusScopedRepository[InstitutionalVerificationApplication]):
    model = InstitutionalVerificationApplication


class InstitutionalVerificationService:
    """Handles unlimited fresh-review institutional eligibility applications and Admin decisions."""

    @staticmethod
    def submit_application(
        db: Session,
        *,
        current_user: User,
        payload: CreateVerificationApplicationRequest,
    ) -> VerificationApplicationUserOut:
        if current_user.primary_campus_id is None:
            raise ForbiddenError("User has no assigned campus.")
        if current_user.account_status != "active":
            raise ForbiddenError("Inactive or suspended accounts cannot submit applications.")

        # Always create a new distinct row (unlimited reapplications, never overwrite prior submissions).
        app_row = InstitutionalVerificationApplication(
            user_id=current_user.id,
            campus_id=current_user.primary_campus_id,
            submitted_data=dict(payload.submitted_data),
            supporting_docs=list(payload.supporting_docs),
            status="pending_review",
        )
        db.add(app_row)
        db.flush()

        AuditService.record_event(
            db,
            action="VERIFICATION_APPLICATION_SUBMITTED",
            entity_type="institutional_verification_application",
            entity_id=app_row.id,
            campus_id=app_row.campus_id,
            actor_id=current_user.id,
        )
        return VerificationApplicationUserOut(
            id=app_row.id,
            campus_id=app_row.campus_id,
            status=app_row.status,
            created_at=app_row.created_at,
        )

    @staticmethod
    def list_admin_queue(
        db: Session,
        *,
        scope: CampusScopeContext,
        pagination: PaginationParams,
        campus_id: uuid.UUID | None = None,
        status_filter: str | None = None,
    ) -> PaginatedResponse[VerificationApplicationAdminOut]:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Administrative privileges required.")
        repo = _VerificationAppRepo(db, scope)
        items, total = repo.list_paginated(
            pagination,
            campus_id=campus_id,
            order_by=InstitutionalVerificationApplication.created_at.desc(),
        )
        if status_filter:
            items = [i for i in items if i.status == status_filter]
            total = len(items)
        return PaginatedResponse[VerificationApplicationAdminOut].create(
            items=[
                VerificationApplicationAdminOut(
                    id=i.id,
                    user_id=i.user_id,
                    campus_id=i.campus_id,
                    submitted_data=i.submitted_data,
                    supporting_docs=i.supporting_docs,
                    status=i.status,
                    reviewed_by=i.reviewed_by,
                    reviewed_at=i.reviewed_at,
                    rejection_reason=i.rejection_reason,
                    created_at=i.created_at,
                )
                for i in items
            ],
            total=total,
            pagination=pagination,
        )

    @staticmethod
    def decide_application(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        application_id: uuid.UUID,
        payload: DecideVerificationApplicationRequest,
    ) -> VerificationApplicationAdminOut:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Administrative privileges required.")
        repo = _VerificationAppRepo(db, scope)
        app_row = repo.get_by_id_or_raise(application_id)
        if app_row.status != "pending_review":
            raise ConflictError("Verification application has already been decided.")

        now = utc_now()
        new_status = "approved" if payload.decision == "approve" else "rejected"
        app_row.status = new_status
        app_row.reviewed_by = admin_user.id
        app_row.reviewed_at = now
        app_row.rejection_reason = payload.reason.strip() if new_status == "rejected" else None
        app_row.internal_notes = payload.internal_notes

        if app_row.user_id is not None:
            applicant = db.execute(select(User).where(User.id == app_row.user_id)).scalar_one_or_none()
            if applicant is not None:
                applicant.eligibility_status = "verified_eligible" if new_status == "approved" else "rejected"
                primary_email = db.execute(
                    select(UserIdentifier.identifier_raw).where(
                        UserIdentifier.user_id == applicant.id,
                        UserIdentifier.identifier_type == "email",
                        UserIdentifier.is_primary.is_(True),
                    )
                ).scalar_one_or_none()
                if primary_email:
                    OutboxService.enqueue_job(
                        db,
                        job_type="eligibility_decision_email",
                        idempotency_key=f"eligibility_decision:{app_row.id}",
                        payload={
                            "to_email": primary_email,
                            "decision": new_status,
                            "reason": payload.reason.strip(),
                        },
                    )
                NotificationService.notify_user(
                    db,
                    user_id=applicant.id,
                    event_type="institutional_verification_decided",
                    title=f"Institutional verification {new_status}",
                    body=f"Your institutional verification application was {new_status}: {payload.reason.strip()}",
                    is_mandatory=True,
                    send_email=False,
                )

        db.flush()
        AuditService.record_event(
            db,
            action="ELIGIBILITY_DECIDED",
            entity_type="institutional_verification_application",
            entity_id=app_row.id,
            campus_id=app_row.campus_id,
            actor_id=admin_user.id,
            metadata={"decision": new_status, "applicant_id": str(app_row.user_id)},
        )
        return VerificationApplicationAdminOut(
            id=app_row.id,
            user_id=app_row.user_id,
            campus_id=app_row.campus_id,
            submitted_data=app_row.submitted_data,
            supporting_docs=app_row.supporting_docs,
            status=app_row.status,
            reviewed_by=app_row.reviewed_by,
            reviewed_at=app_row.reviewed_at,
            rejection_reason=app_row.rejection_reason,
            created_at=app_row.created_at,
        )
