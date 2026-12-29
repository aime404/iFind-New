"""OutboxWorker job handlers for email verification, eligibility decisions, and general notifications."""

import uuid

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.background.outbox import ClaimedJob
from app.database.base import utc_now
from app.models.communications import Conversation, NotificationDelivery
from app.models.governance import LegalHold, LegalHoldScopeTarget
from app.models.identity import User
from app.modules.audit import AuditService
from app.modules.notifications.email import send_resend_email
from app.modules.users.service import UserService


def handle_email_verification_job(db: Session, job: ClaimedJob) -> None:
    to_email = str(job.payload.get("to_email", ""))
    token = str(job.payload.get("verification_token", ""))
    if not to_email or not token:
        return
    send_resend_email(
        to_email=to_email,
        subject="Verify your iFind email address",
        html_body=f"<p>Use this verification token in iFind: <code>{token}</code></p>",
        idempotency_key=job.idempotency_key,
    )


def handle_eligibility_decision_email_job(db: Session, job: ClaimedJob) -> None:
    to_email = str(job.payload.get("to_email", ""))
    decision = str(job.payload.get("decision", ""))
    reason = str(job.payload.get("reason", ""))
    if not to_email:
        return
    send_resend_email(
        to_email=to_email,
        subject=f"iFind Institutional Verification: {decision.title()}",
        html_body=f"<p>Your institutional verification was <strong>{decision}</strong>.</p><p>{reason}</p>",
        idempotency_key=job.idempotency_key,
    )


def handle_notification_email_job(db: Session, job: ClaimedJob) -> None:
    to_email = str(job.payload.get("to_email", ""))
    subject = str(job.payload.get("subject", "iFind Notification"))
    body = str(job.payload.get("body", ""))
    raw_delivery_id = job.payload.get("delivery_id")
    if not to_email:
        return

    res = send_resend_email(
        to_email=to_email,
        subject=subject,
        html_body=f"<p>{body}</p>",
        idempotency_key=job.idempotency_key,
    )
    if raw_delivery_id:
        delivery = db.execute(
            select(NotificationDelivery).where(NotificationDelivery.id == uuid.UUID(str(raw_delivery_id)))
        ).scalar_one_or_none()
        if delivery is not None:
            now = utc_now()
            delivery.attempt_count += 1
            delivery.status = "delivered" if res.get("status") != "skipped_unconfigured" else "accepted"
            delivery.provider_message_id = str(res.get("id")) if res.get("id") else None
            delivery.accepted_at = now
            if delivery.status == "delivered":
                delivery.delivered_at = now
            db.flush()


def handle_deactivation_finalize_job(db: Session, job: ClaimedJob) -> None:
    """Finalize account deletion after 7-day grace, serializing on User FOR UPDATE and honoring legal holds."""
    raw_user_id = job.payload.get("user_id")
    if not raw_user_id:
        return
    user_id = uuid.UUID(str(raw_user_id))
    user = db.execute(select(User).where(User.id == user_id).with_for_update()).scalar_one_or_none()
    if user is None:
        return

    now = utc_now()
    if (
        user.account_status != "deactivation_pending"
        or user.deactivation_effective_at is None
        or user.deactivation_effective_at > now
    ):
        return

    obligations = UserService.find_unresolved_obligations(db, user.id)
    if obligations:
        AuditService.record_event(
            db,
            action="ACCOUNT_DEACTIVATION_BLOCKED_OBLIGATIONS",
            entity_type="user",
            entity_id=user.id,
            campus_id=user.primary_campus_id,
            actor_id=None,
            metadata={"obligations": obligations},
        )
        return

    active_hold = db.execute(
        select(LegalHoldScopeTarget.id)
        .join(LegalHold, LegalHold.id == LegalHoldScopeTarget.legal_hold_id)
        .where(
            LegalHold.status == "active",
            LegalHoldScopeTarget.entity_type == "user",
            LegalHoldScopeTarget.entity_id == user.id,
        )
        .limit(1)
    ).scalar_one_or_none()
    if active_hold is not None:
        AuditService.record_event(
            db,
            action="ACCOUNT_DEACTIVATION_HELD_BY_LEGAL_HOLD",
            entity_type="user",
            entity_id=user.id,
            campus_id=user.primary_campus_id,
            actor_id=None,
            metadata={"legal_hold_target_id": str(active_hold)},
        )
        return

    campus_id = user.primary_campus_id
    AuditService.record_event(
        db,
        action="ACCOUNT_DEACTIVATION_FINALIZED",
        entity_type="user",
        entity_id=user.id,
        campus_id=campus_id,
        actor_id=None,
        metadata={"pseudonymized_user_id": str(user.id)},
    )
    db.execute(
        delete(Conversation).where(
            or_(Conversation.participant_low_id == user.id, Conversation.participant_high_id == user.id)
        )
    )
    db.delete(user)
    db.flush()
