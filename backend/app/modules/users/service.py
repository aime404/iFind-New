"""User profile service sharing caller UnitOfWork."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.identity import User, UserIdentifier
from app.modules.audit import AuditService
from app.modules.users.schemas import IdentifierOut, UpdateProfileRequest, UserProfileOut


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
