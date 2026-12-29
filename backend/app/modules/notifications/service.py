"""Persistent In-App and Resend Email notification service (no SMS)."""

import uuid

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.background import OutboxService
from app.core.errors import NotFoundError
from app.database.base import utc_now
from app.models.communications import Notification, NotificationDelivery, NotificationPreference
from app.models.identity import UserIdentifier
from app.modules.notifications.schemas import (
    NotificationOut,
    NotificationPreferencesOut,
    UpdateNotificationPreferencesRequest,
)
from app.schemas.common import PaginatedResponse, PaginationParams


class NotificationService:
    """Manages in-app notifications, Resend email deliveries, and user preferences."""

    @staticmethod
    def _get_or_create_preferences(db: Session, user_id: uuid.UUID) -> NotificationPreference:
        pref = db.execute(
            select(NotificationPreference).where(NotificationPreference.user_id == user_id)
        ).scalar_one_or_none()
        if pref is None:
            pref = NotificationPreference(user_id=user_id, email_enabled=True, in_app_enabled=True)
            db.add(pref)
            db.flush()
        return pref

    @classmethod
    def notify_user(
        cls,
        db: Session,
        *,
        user_id: uuid.UUID,
        event_type: str,
        title: str,
        body: str,
        is_mandatory: bool = False,
        send_email: bool = True,
    ) -> Notification | None:
        """Create persistent in-app notification & enqueue Resend email (respecting mandatory override)."""
        pref = cls._get_or_create_preferences(db, user_id)
        want_in_app = is_mandatory or pref.in_app_enabled
        want_email = send_email and (is_mandatory or pref.email_enabled)
        if not want_in_app and not want_email:
            return None

        now = utc_now()
        notif = Notification(
            user_id=user_id,
            event_type=event_type,
            is_mandatory=is_mandatory,
            title=title[:200],
            body=body,
        )
        db.add(notif)
        db.flush()

        if want_in_app:
            db.add(
                NotificationDelivery(
                    notification_id=notif.id,
                    channel="in_app",
                    status="delivered",
                    attempt_count=1,
                    provider_name="postgresql",
                    accepted_at=now,
                    delivered_at=now,
                )
            )

        if want_email:
            primary_email = db.execute(
                select(UserIdentifier.identifier_raw).where(
                    UserIdentifier.user_id == user_id,
                    UserIdentifier.identifier_type == "email",
                    UserIdentifier.is_primary.is_(True),
                )
            ).scalar_one_or_none()
            if primary_email:
                delivery = NotificationDelivery(
                    notification_id=notif.id,
                    channel="email",
                    status="pending",
                    attempt_count=0,
                    provider_name="resend",
                )
                db.add(delivery)
                db.flush()
                OutboxService.enqueue_job(
                    db,
                    job_type="notification_email",
                    idempotency_key=f"notif_email:{delivery.id}",
                    payload={
                        "delivery_id": str(delivery.id),
                        "to_email": primary_email,
                        "subject": title[:200],
                        "body": body,
                    },
                )
        db.flush()
        return notif

    @staticmethod
    def list_notifications(
        db: Session,
        *,
        user_id: uuid.UUID,
        pagination: PaginationParams,
    ) -> PaginatedResponse[NotificationOut]:
        total = int(
            db.execute(
                select(func.count()).select_from(Notification).where(Notification.user_id == user_id)
            ).scalar_one()
        )
        rows = (
            db.execute(
                select(Notification)
                .where(Notification.user_id == user_id)
                .order_by(Notification.created_at.desc())
                .limit(pagination.limit)
                .offset(pagination.offset)
            )
            .scalars()
            .all()
        )
        return PaginatedResponse[NotificationOut].create(
            items=[
                NotificationOut(
                    id=n.id,
                    event_type=n.event_type,
                    is_mandatory=n.is_mandatory,
                    title=n.title,
                    body=n.body,
                    read_at=n.read_at,
                    created_at=n.created_at,
                )
                for n in rows
            ],
            total=total,
            pagination=pagination,
        )

    @staticmethod
    def unread_count(db: Session, *, user_id: uuid.UUID) -> int:
        return int(
            db.execute(
                select(func.count())
                .select_from(Notification)
                .where(Notification.user_id == user_id, Notification.read_at.is_(None))
            ).scalar_one()
        )

    @staticmethod
    def mark_read(db: Session, *, user_id: uuid.UUID, notification_id: uuid.UUID) -> NotificationOut:
        notif = db.execute(
            select(Notification).where(Notification.id == notification_id, Notification.user_id == user_id)
        ).scalar_one_or_none()
        if notif is None:
            raise NotFoundError("Notification not found.")
        if notif.read_at is None:
            notif.read_at = utc_now()
            db.flush()
        return NotificationOut(
            id=notif.id,
            event_type=notif.event_type,
            is_mandatory=notif.is_mandatory,
            title=notif.title,
            body=notif.body,
            read_at=notif.read_at,
            created_at=notif.created_at,
        )

    @staticmethod
    def mark_all_read(db: Session, *, user_id: uuid.UUID) -> int:
        res = db.execute(
            update(Notification)
            .where(Notification.user_id == user_id, Notification.read_at.is_(None))
            .values(read_at=utc_now())
        )
        db.flush()
        return int(res.rowcount or 0)

    @classmethod
    def get_preferences(cls, db: Session, *, user_id: uuid.UUID) -> NotificationPreferencesOut:
        pref = cls._get_or_create_preferences(db, user_id)
        return NotificationPreferencesOut(email_enabled=pref.email_enabled, in_app_enabled=pref.in_app_enabled)

    @classmethod
    def update_preferences(
        cls,
        db: Session,
        *,
        user_id: uuid.UUID,
        payload: UpdateNotificationPreferencesRequest,
    ) -> NotificationPreferencesOut:
        pref = cls._get_or_create_preferences(db, user_id)
        if payload.email_enabled is not None:
            pref.email_enabled = payload.email_enabled
        if payload.in_app_enabled is not None:
            pref.in_app_enabled = payload.in_app_enabled
        db.flush()
        return NotificationPreferencesOut(email_enabled=pref.email_enabled, in_app_enabled=pref.in_app_enabled)
