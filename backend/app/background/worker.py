"""Durable outbox worker dispatcher with per-job UnitOfWork isolation."""

import logging
import threading
from collections.abc import Callable

from sqlalchemy.orm import Session, sessionmaker

from app.background.outbox import ClaimedJob, OutboxService
from app.core.errors import StaleLeaseError
from app.database.session import UnitOfWork

JobHandler = Callable[[Session, ClaimedJob], None]
logger = logging.getLogger("ifind.outbox")


class OutboxWorker:
    """Executes claimed outbox jobs in isolated transactions with lease-fenced transitions."""

    def __init__(
        self,
        session_factory: sessionmaker[Session],
        *,
        worker_id: str,
        handlers: dict[str, JobHandler] | None = None,
    ) -> None:
        self.session_factory = session_factory
        self.worker_id = worker_id
        self.handlers: dict[str, JobHandler] = dict(handlers or {})

    def register(self, job_type: str, handler: JobHandler) -> None:
        self.handlers[job_type] = handler

    def run_once(
        self,
        *,
        batch_size: int = 10,
        lease_seconds: int | None = None,
        stop_event: threading.Event | None = None,
    ) -> int:
        """Reclaim stale leases, claim due jobs, and execute each in its own UnitOfWork."""
        if stop_event is not None and stop_event.is_set():
            return 0
        with UnitOfWork(self.session_factory()) as reclaim_uow:
            OutboxService.reclaim_stale_leases(reclaim_uow.session, batch_size=batch_size)
            reclaim_uow.commit()

        if stop_event is not None and stop_event.is_set():
            return 0
        with UnitOfWork(self.session_factory()) as claim_uow:
            jobs = OutboxService.claim_next_jobs(
                claim_uow.session,
                worker_id=self.worker_id,
                batch_size=batch_size,
                lease_seconds=lease_seconds,
            )
            claim_uow.commit()

        processed = 0
        for job in jobs:
            if stop_event is not None and stop_event.is_set():
                break
            if job.lease_token is None:
                continue
            handler = self.handlers.get(job.job_type)
            with UnitOfWork(self.session_factory()) as job_uow:
                try:
                    if handler is None:
                        OutboxService.record_job_failure(
                            job_uow.session,
                            job_id=job.id,
                            lease_token=job.lease_token,
                            error_message=f"No handler registered for job_type '{job.job_type}'",
                        )
                    else:
                        handler(job_uow.session, job)
                        OutboxService.complete_job(
                            job_uow.session,
                            job_id=job.id,
                            lease_token=job.lease_token,
                        )
                    job_uow.commit()
                    processed += 1
                except StaleLeaseError:
                    job_uow.rollback()
                    logger.warning("stale_lease_rejected job_id=%s worker_id=%s", job.id, self.worker_id)
                except Exception as exc:
                    job_uow.rollback()
                    with UnitOfWork(self.session_factory()) as fail_uow:
                        try:
                            OutboxService.record_job_failure(
                                fail_uow.session,
                                job_id=job.id,
                                lease_token=job.lease_token,
                                error_message=str(exc)[:500],
                            )
                            fail_uow.commit()
                        except StaleLeaseError:
                            fail_uow.rollback()
                            logger.warning("stale_lease_on_failure job_id=%s worker_id=%s", job.id, self.worker_id)
        return processed
