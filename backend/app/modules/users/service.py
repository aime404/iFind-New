"""User profile and account deactivation lifecycle service sharing caller UnitOfWork."""

import uuid
from datetime import timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.background import OutboxService
from app.core.errors import ConflictError, UnauthorizedError
from app.core.security import verify_password
from app.database.base import utc_now
from app.models.claims import Claim
from app.models.custody import CustodyRecord, Handover
from app.models.identity import User, UserIdentifier
from app.modules.audit import AuditService
from app.modules.users.schemas import (
    DeactivateAccountRequest,
    IdentifierOut,
    UpdateProfileRequest,
    UserProfileOut,
)


class UserService:
    """Profile retrieval and updates for authenticated users."""

    @staticmethod
    def get_profile(db: Session, user: User) -> UserProfileOut:
        identifiers = (
            db.execute(select(UserIdentifier).where(UserIdentifier.user_id == user.id))
            .scalars()
            .all()
        )
        return UserProfileOut(
            id=user.id,
            full_name=user.full_name,
            role=user.role.name,
            primary_campus_id=user.primary_campus_id,
            preferred_language=user.preferred_language,
            account_status=user.account_status,
            eligibility_status=user.eligibility_status,
            deactivation_requested_at=user.deactivation_requested_at,
            deactivation_effective_at=user.deactivation_effective_at,
            identifiers=[
                IdentifierOut(
                    identifier_type=i.identifier_type,
                    identifier_raw=i.identifier_raw,
                    is_primary=i.is_primary,
                    is_verified=i.is_verified,
                )
                for i in identifiers
            ],
        )

    @staticmethod
    def update_profile(db: Session, user: User, payload: UpdateProfileRequest) -> UserProfileOut:
        managed_user = db.execute(select(User).where(User.id == user.id)).scalar_one()
        changed_fields: list[str] = []
        if payload.full_name is not None:
            managed_user.full_name = payload.full_name.strip()
            changed_fields.append("full_name")
        if payload.preferred_language is not None:
            managed_user.preferred_language = payload.preferred_language
            changed_fields.append("preferred_language")

        if changed_fields:
            db.flush()
            AuditService.record_event(
                db,
                action="USER_PROFILE_UPDATED",
                entity_type="user",
                entity_id=managed_user.id,
                campus_id=managed_user.primary_campus_id,
                actor_id=managed_user.id,
                metadata={"fields": changed_fields},
            )
        return UserService.get_profile(db, user=managed_user if managed_user.role else user)

    @staticmethod
    def find_unresolved_obligations(db: Session, user_id: uuid.UUID) -> list[str]:
        """Return machine-readable obligation codes blocking account deletion."""
        obligations: list[str] = []
        active_custody = db.execute(
            select(CustodyRecord.id).where(
                CustodyRecord.current_custodian_id == user_id,
                CustodyRecord.custody_status == "in_custody",
            ).limit(1)
        ).scalar_one_or_none()
        if active_custody is not None:
            obligations.append("active_custody_obligation")

        open_handover = db.execute(
            select(Handover.id).where(
                or_(Handover.expected_releaser_id == user_id, Handover.expected_recipient_id == user_id),
                Handover.status.in_(("pending_confirmation", "pending_confirmations", "partially_confirmed")),
            ).limit(1)
        ).scalar_one_or_none()
        if open_handover is not None:
            obligations.append("open_handover")

        active_claim = db.execute(
            select(Claim.id).where(
                Claim.claimant_id == user_id,
                Claim.status.in_(("submitted", "under_review", "disputed", "inconclusive_held")),
            ).limit(1)
        ).scalar_one_or_none()
        if active_claim is not None:
            obligations.append("active_claim")

        return obligations

    @staticmethod
    def request_deactivation(db: Session, user: User, payload: DeactivateAccountRequest) -> UserProfileOut:
        managed_user = db.execute(
            select(User).where(User.id == user.id).with_for_update()
        ).scalar_one()

        if not verify_password(payload.current_password, managed_user.password_hash):
            raise UnauthorizedError("Current password is incorrect.")
        if managed_user.account_status == "deactivation_pending":
            raise ConflictError("Account deactivation is already pending.")

        obligations = UserService.find_unresolved_obligations(db, managed_user.id)
        if obligations:
            raise ConflictError(
                f"Cannot deactivate account with unresolved obligations: {', '.join(obligations)}."
            )

        now = utc_now()
        effective_at = now + timedelta(days=7)
        managed_user.account_status = "deactivation_pending"
        managed_user.deactivation_requested_at = now
        managed_user.deactivation_effective_at = effective_at
        db.flush()

        OutboxService.enqueue_job(
            db,
            job_type="deactivation_finalize",
            idempotency_key=f"deactivation_finalize:{managed_user.id}:{int(effective_at.timestamp())}",
            payload={"user_id": str(managed_user.id)},
            scheduled_for=effective_at,
        )
        AuditService.record_event(
            db,
            action="ACCOUNT_DEACTIVATION_REQUESTED",
            entity_type="user",
            entity_id=managed_user.id,
            campus_id=managed_user.primary_campus_id,
            actor_id=managed_user.id,
            metadata={"deactivation_effective_at": effective_at.isoformat()},
        )
        return UserService.get_profile(db, user=managed_user)

    @staticmethod
    def cancel_deactivation(db: Session, user: User) -> UserProfileOut:
        managed_user = db.execute(
            select(User).where(User.id == user.id).with_for_update()
        ).scalar_one()

        if managed_user.account_status != "deactivation_pending":
            raise ConflictError("Account does not have a pending deactivation request.")

        managed_user.account_status = "active"
        managed_user.deactivation_requested_at = None
        managed_user.deactivation_effective_at = None
        db.flush()

        AuditService.record_event(
            db,
            action="ACCOUNT_DEACTIVATION_CANCELLED",
            entity_type="user",
            entity_id=managed_user.id,
            campus_id=managed_user.primary_campus_id,
            actor_id=managed_user.id,
            metadata={"restored_immediately": True},
        )
        return UserService.get_profile(db, user=managed_user)
