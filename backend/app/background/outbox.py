"""PostgreSQL-backed durable outbox service with SKIP LOCKED claiming, lease fencing, retries, and crash recovery."""

import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.background.lease import (
    acquire_locked_lease_check,
    complete_job_fenced,
    dead_letter_job_fenced,
    fail_job_fenced,
    renew_lease_fenced,
)
from app.core.config import get_settings
from app.models.system import BackgroundJob
from app.modules.audit import AuditService

_CLAIM_JOBS_SQL = text(
    """
    WITH next_jobs AS (
        SELECT id
        FROM background_jobs
        WHERE status IN ('pending', 'failed')
          AND scheduled_for <= clock_timestamp()
          AND attempts < max_attempts
        ORDER BY scheduled_for ASC, created_at ASC
        LIMIT :batch_size
        FOR UPDATE SKIP LOCKED
    )
    UPDATE background_jobs AS bj
    SET
        status = 'processing',
        attempts = bj.attempts + 1,
        locked_at = clock_timestamp(),
        locked_by = :worker_id,
        lease_token = gen_random_uuid(),
        lease_expires_at = clock_timestamp() + make_interval(secs => :lease_seconds),
        updated_at = clock_timestamp()
    FROM next_jobs
    WHERE bj.id = next_jobs.id
    RETURNING bj.id
    """
)

_RECLAIM_STALE_SQL = text(
    """
    SELECT id, attempts, max_attempts, locked_by
    FROM background_jobs
    WHERE status = 'processing'
      AND lease_expires_at IS NOT NULL
      AND lease_expires_at <= clock_timestamp()
    ORDER BY lease_expires_at ASC
    LIMIT :batch_size
    FOR UPDATE SKIP LOCKED
    """
)


def compute_backoff_seconds(
    attempt: int,
    *,
    base_seconds: int = 30,
    max_seconds: int = 3600,
) -> int:
    """Compute bounded exponential backoff delay in seconds for a failed attempt."""
    exponent = max(0, attempt - 1)
    return min(max_seconds, base_seconds * (2**exponent))


@dataclass(frozen=True)
class ClaimedJob:
    """Session-independent snapshot of a claimed outbox job with its fencing lease_token."""

    id: uuid.UUID
    job_type: str
    idempotency_key: str
    payload: dict[str, Any]
    status: str
    attempts: int
    max_attempts: int
    lease_token: uuid.UUID
    lease_expires_at: datetime | None
    locked_by: str | None


class OutboxService:
    """Durable transactional outbox service (flush-only within caller UnitOfWork)."""

    @staticmethod
    def enqueue_job(
        db: Session,
        *,
        job_type: str,
        idempotency_key: str,
        payload: dict[str, Any] | None = None,
        max_attempts: int = 5,
        scheduled_for: datetime | None = None,
    ) -> tuple[BackgroundJob, bool]:
        """Insert a job idempotently within the active transaction; returns (job, created)."""
        values: dict[str, Any] = {
            "id": uuid.uuid4(),
            "job_type": job_type,
            "idempotency_key": idempotency_key,
            "payload": payload or {},
            "status": "pending",
            "attempts": 0,
            "max_attempts": max_attempts,
        }
        if scheduled_for is not None:
            values["scheduled_for"] = scheduled_for

        stmt = (
            pg_insert(BackgroundJob)
            .values(**values)
            .on_conflict_do_nothing(index_elements=["idempotency_key"])
            .returning(BackgroundJob.id)
        )
        inserted_id = db.execute(stmt).scalar_one_or_none()
        if inserted_id is not None:
            job = db.execute(select(BackgroundJob).where(BackgroundJob.id == inserted_id)).scalar_one()
            return job, True

        existing = db.execute(
            select(BackgroundJob).where(BackgroundJob.idempotency_key == idempotency_key)
        ).scalar_one()
        return existing, False

    @staticmethod
    def claim_next_jobs(
        db: Session,
        *,
        worker_id: str,
        batch_size: int = 10,
        lease_seconds: int | None = None,
    ) -> list[ClaimedJob]:
        """Atomically claim due jobs using FOR UPDATE SKIP LOCKED and return session-safe snapshots."""
        if batch_size <= 0:
            return []
        ttl = lease_seconds if lease_seconds is not None else get_settings().OUTBOX_LEASE_SECONDS
        claimed_ids = list(
            db.execute(
                _CLAIM_JOBS_SQL,
                {"batch_size": batch_size, "worker_id": worker_id, "lease_seconds": ttl},
            )
            .scalars()
            .all()
        )
        if not claimed_ids:
            return []
        rows = (
            db.execute(
                select(BackgroundJob)
                .where(BackgroundJob.id.in_(claimed_ids))
                .order_by(BackgroundJob.scheduled_for.asc(), BackgroundJob.created_at.asc())
            )
            .scalars()
            .all()
        )
        db.flush()
        return [
            ClaimedJob(
                id=row.id,
                job_type=row.job_type,
                idempotency_key=row.idempotency_key,
                payload=dict(row.payload),
                status=row.status,
                attempts=row.attempts,
                max_attempts=row.max_attempts,
                lease_token=row.lease_token,  # type: ignore[arg-type]
                lease_expires_at=row.lease_expires_at,
                locked_by=row.locked_by,
            )
            for row in rows
            if row.lease_token is not None
        ]

    @staticmethod
    def complete_job(
        db: Session,
        *,
        job_id: uuid.UUID,
        lease_token: uuid.UUID,
        audit_action: bool = False,
    ) -> None:
        """Complete a lease-held job using clock_timestamp() fencing."""
        complete_job_fenced(db, job_id, lease_token)
        if audit_action:
            AuditService.record_event(
                db,
                action="JOB_COMPLETED",
                entity_type="background_job",
                entity_id=job_id,
            )

    @staticmethod
    def record_job_failure(
        db: Session,
        *,
        job_id: uuid.UUID,
        lease_token: uuid.UUID,
        error_message: str,
        base_backoff_seconds: int = 30,
        max_backoff_seconds: int = 3600,
    ) -> str:
        """Retry with exponential backoff or dead-letter if attempts >= max_attempts, with lease fencing."""
        acquire_locked_lease_check(db, job_id, lease_token)
        row = db.execute(
            select(BackgroundJob.attempts, BackgroundJob.max_attempts, BackgroundJob.job_type).where(
                BackgroundJob.id == job_id
            )
        ).one()

        if row.attempts >= row.max_attempts:
            dead_letter_job_fenced(db, job_id, lease_token, error_message)
            AuditService.record_event(
                db,
                action="JOB_DEAD_LETTERED",
                entity_type="background_job",
                entity_id=job_id,
                metadata={"job_type": row.job_type, "attempts": row.attempts, "max_attempts": row.max_attempts},
            )
            return "dead_letter"

        delay = compute_backoff_seconds(
            row.attempts,
            base_seconds=base_backoff_seconds,
            max_seconds=max_backoff_seconds,
        )
        fail_job_fenced(db, job_id, lease_token, error_message, retry_delay_seconds=delay)
        AuditService.record_event(
            db,
            action="JOB_FAILED_RETRY_SCHEDULED",
            entity_type="background_job",
            entity_id=job_id,
            metadata={"job_type": row.job_type, "attempts": row.attempts, "retry_delay_seconds": delay},
        )
        return "failed"

    @staticmethod
    def renew_job_lease(
        db: Session,
        *,
        job_id: uuid.UUID,
        lease_token: uuid.UUID,
        extend_seconds: int | None = None,
    ) -> None:
        """Renew an active lease using clock_timestamp() fencing."""
        ttl = extend_seconds if extend_seconds is not None else get_settings().OUTBOX_LEASE_SECONDS
        renew_lease_fenced(db, job_id, lease_token, extend_seconds=ttl)

    @staticmethod
    def reclaim_stale_leases(
        db: Session,
        *,
        batch_size: int = 50,
        base_backoff_seconds: int = 30,
        max_backoff_seconds: int = 3600,
    ) -> dict[str, int]:
        """Recover crashed-worker leases expired per clock_timestamp() using FOR UPDATE SKIP LOCKED."""
        stale_rows = db.execute(_RECLAIM_STALE_SQL, {"batch_size": batch_size}).all()
        retried = 0
        dead_lettered = 0

        for row in stale_rows:
            if row.attempts >= row.max_attempts:
                db.execute(
                    text(
                        """
                        UPDATE background_jobs
                        SET
                            status = 'dead_letter',
                            last_error = 'lease_expired_max_attempts',
                            updated_at = clock_timestamp(),
                            locked_at = NULL,
                            locked_by = NULL,
                            lease_token = NULL,
                            lease_expires_at = NULL
                        WHERE id = :job_id
                        """
                    ),
                    {"job_id": row.id},
                )
                AuditService.record_event(
                    db,
                    action="JOB_DEAD_LETTERED",
                    entity_type="background_job",
                    entity_id=row.id,
                    metadata={"reason": "lease_expired_max_attempts", "previous_worker": row.locked_by},
                )
                dead_lettered += 1
            else:
                delay = compute_backoff_seconds(
                    row.attempts,
                    base_seconds=base_backoff_seconds,
                    max_seconds=max_backoff_seconds,
                )
                db.execute(
                    text(
                        """
                        UPDATE background_jobs
                        SET
                            status = 'failed',
                            last_error = 'lease_expired_worker_crash',
                            scheduled_for = clock_timestamp() + make_interval(secs => :delay),
                            updated_at = clock_timestamp(),
                            locked_at = NULL,
                            locked_by = NULL,
                            lease_token = NULL,
                            lease_expires_at = NULL
                        WHERE id = :job_id
                        """
                    ),
                    {"job_id": row.id, "delay": delay},
                )
                AuditService.record_event(
                    db,
                    action="JOB_LEASE_RECOVERED",
                    entity_type="background_job",
                    entity_id=row.id,
                    metadata={"previous_worker": row.locked_by, "retry_delay_seconds": delay},
                )
                retried += 1

        if stale_rows:
            db.flush()
        return {"retried": retried, "dead_lettered": dead_lettered}
