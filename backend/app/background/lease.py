"""PostgreSQL lease-fenced outbox state transitions using FOR UPDATE + clock_timestamp()."""

import uuid

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.errors import StaleLeaseError

_LOCK_JOB_SQL = text(
    """
    SELECT id
    FROM background_jobs
    WHERE id = :job_id
    FOR UPDATE
    """
)

_VALIDATE_LOCKED_LEASE_SQL = text(
    """
    SELECT (
        status = 'processing'
        AND lease_token = :lease_token
        AND lease_expires_at IS NOT NULL
        AND lease_expires_at > clock_timestamp()
    ) AS lease_valid
    FROM background_jobs
    WHERE id = :job_id
    """
)

_COMPLETE_JOB_SQL = text(
    """
    UPDATE background_jobs
    SET
        status = 'completed',
        completed_at = clock_timestamp(),
        updated_at = clock_timestamp(),
        locked_at = NULL,
        locked_by = NULL,
        lease_token = NULL,
        lease_expires_at = NULL
    WHERE id = :job_id
      AND status = 'processing'
      AND lease_token = :lease_token
      AND lease_expires_at IS NOT NULL
      AND lease_expires_at > clock_timestamp()
    """
)

_FAIL_JOB_SQL = text(
    """
    UPDATE background_jobs
    SET
        status = 'failed',
        last_error = :error_message,
        scheduled_for = clock_timestamp() + make_interval(secs => :retry_delay_seconds),
        updated_at = clock_timestamp(),
        locked_at = NULL,
        locked_by = NULL,
        lease_token = NULL,
        lease_expires_at = NULL
    WHERE id = :job_id
      AND status = 'processing'
      AND lease_token = :lease_token
      AND lease_expires_at IS NOT NULL
      AND lease_expires_at > clock_timestamp()
    """
)

_DEAD_LETTER_JOB_SQL = text(
    """
    UPDATE background_jobs
    SET
        status = 'dead_letter',
        last_error = :error_message,
        updated_at = clock_timestamp(),
        locked_at = NULL,
        locked_by = NULL,
        lease_token = NULL,
        lease_expires_at = NULL
    WHERE id = :job_id
      AND status = 'processing'
      AND lease_token = :lease_token
      AND lease_expires_at IS NOT NULL
      AND lease_expires_at > clock_timestamp()
    """
)

_RENEW_LEASE_SQL = text(
    """
    UPDATE background_jobs
    SET
        lease_expires_at = clock_timestamp() + make_interval(secs => :extend_seconds),
        updated_at = clock_timestamp()
    WHERE id = :job_id
      AND status = 'processing'
      AND lease_token = :lease_token
      AND lease_expires_at IS NOT NULL
      AND lease_expires_at > clock_timestamp()
    """
)


def acquire_locked_lease_check(db: Session, job_id: uuid.UUID, lease_token: uuid.UUID) -> None:
    """Acquire row lock first, then evaluate lease token & clock_timestamp() validity."""
    locked = db.execute(_LOCK_JOB_SQL, {"job_id": job_id}).scalar_one_or_none()
    if locked is None:
        raise StaleLeaseError(f"Outbox job {job_id} was not found.")
    is_valid = db.execute(
        _VALIDATE_LOCKED_LEASE_SQL,
        {"job_id": job_id, "lease_token": lease_token},
    ).scalar_one_or_none()
    if not is_valid:
        raise StaleLeaseError(f"Outbox lease is stale or expired for job {job_id}.")


def complete_job_fenced(db: Session, job_id: uuid.UUID, lease_token: uuid.UUID) -> None:
    """Mark job completed only after acquiring row lock and verifying active lease via clock_timestamp()."""
    acquire_locked_lease_check(db, job_id, lease_token)
    res = db.execute(_COMPLETE_JOB_SQL, {"job_id": job_id, "lease_token": lease_token})
    if res.rowcount != 1:
        raise StaleLeaseError(f"Outbox lease rejected during completion for job {job_id}.")
    db.flush()


def fail_job_fenced(
    db: Session,
    job_id: uuid.UUID,
    lease_token: uuid.UUID,
    error_message: str,
    retry_delay_seconds: int = 30,
) -> None:
    """Schedule retry only after acquiring row lock and verifying active lease via clock_timestamp()."""
    acquire_locked_lease_check(db, job_id, lease_token)
    res = db.execute(
        _FAIL_JOB_SQL,
        {
            "job_id": job_id,
            "lease_token": lease_token,
            "error_message": error_message,
            "retry_delay_seconds": retry_delay_seconds,
        },
    )
    if res.rowcount != 1:
        raise StaleLeaseError(f"Outbox lease rejected during failure update for job {job_id}.")
    db.flush()


def dead_letter_job_fenced(
    db: Session,
    job_id: uuid.UUID,
    lease_token: uuid.UUID,
    error_message: str,
) -> None:
    """Move job to dead_letter only after acquiring row lock and verifying active lease via clock_timestamp()."""
    acquire_locked_lease_check(db, job_id, lease_token)
    res = db.execute(
        _DEAD_LETTER_JOB_SQL,
        {"job_id": job_id, "lease_token": lease_token, "error_message": error_message},
    )
    if res.rowcount != 1:
        raise StaleLeaseError(f"Outbox lease rejected during dead-letter update for job {job_id}.")
    db.flush()


def renew_lease_fenced(
    db: Session,
    job_id: uuid.UUID,
    lease_token: uuid.UUID,
    extend_seconds: int = 300,
) -> None:
    """Extend lease_expires_at only after acquiring row lock and verifying active lease via clock_timestamp()."""
    acquire_locked_lease_check(db, job_id, lease_token)
    res = db.execute(
        _RENEW_LEASE_SQL,
        {"job_id": job_id, "lease_token": lease_token, "extend_seconds": extend_seconds},
    )
    if res.rowcount != 1:
        raise StaleLeaseError(f"Outbox lease rejected during renewal for job {job_id}.")
    db.flush()
