"""OutboxWorker job handlers for email verification, eligibility decisions, and general notifications."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.background.outbox import ClaimedJob
from app.database.base import utc_now
from app.models.communications import NotificationDelivery
from app.modules.notifications.email import send_resend_email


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
