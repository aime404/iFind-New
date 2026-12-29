"""OutboxWorker job handlers for email verification and institutional eligibility notifications."""

from sqlalchemy.orm import Session

from app.background.outbox import ClaimedJob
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
