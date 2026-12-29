"""Real PostgreSQL concurrency tests for outbox lease fencing (isolated test DB required)."""

import threading
import time
import uuid
from collections.abc import Callable
from datetime import timedelta

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.background.lease import (
    complete_job_fenced,
    dead_letter_job_fenced,
    fail_job_fenced,
    renew_lease_fenced,
)
from app.core.config import Settings, get_settings
from app.core.errors import StaleLeaseError
from app.database.base import utc_now
from app.models.system import BackgroundJob


def require_isolated_test_db_url(settings: Settings | None = None) -> str:
    """Hard-fail unless a dedicated, non-production TEST_DATABASE_URL is positively configured."""
    cfg = settings or get_settings()
    if cfg.ENVIRONMENT == "production":
        raise RuntimeError("Refusing to run integration tests when ENVIRONMENT=production.")
    if not cfg.test_database_url:
        raise RuntimeError(
            "TEST_DATABASE_URL is not configured; refusing to fall back to DATABASE_URL (Neon development)."
        )
    if cfg.pooled_database_url and cfg.test_database_url == cfg.pooled_database_url:
        raise RuntimeError("TEST_DATABASE_URL must be distinct from DATABASE_URL.")
    if cfg.unpooled_database_url and cfg.test_database_url == cfg.unpooled_database_url:
        raise RuntimeError("TEST_DATABASE_URL must be distinct from DATABASE_URL_UNPOOLED.")
    return cfg.test_database_url


def _verify_test_database_identity(engine) -> str:
    """Positively verify we are connected to an isolated test database, never production/primary dev."""
    with engine.connect() as conn:
        db_name = conn.execute(text("SELECT current_database()")).scalar_one()
    if "prod" in db_name.lower():
        raise RuntimeError(f"Refusing to run integration tests against database '{db_name}'.")
    return str(db_name)


@pytest.mark.postgres_concurrency
@pytest.mark.parametrize(
    "operation",
    [
        lambda db, jid, tok: complete_job_fenced(db, jid, tok),
        lambda db, jid, tok: fail_job_fenced(db, jid, tok, "boom"),
        lambda db, jid, tok: dead_letter_job_fenced(db, jid, tok, "terminal"),
        lambda db, jid, tok: renew_lease_fenced(db, jid, tok, 300),
    ],
    ids=["complete", "fail", "dead_letter", "renew"],
)
def test_stale_worker_waiting_on_row_lock_is_rejected_by_clock_timestamp(
    operation: Callable[..., None],
) -> None:
    """Worker 1 starts transaction before expiry, waits on Worker 2's row lock until lease expires, then fails."""
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True)
    _verify_test_database_identity(engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

    job_id = uuid.uuid4()
    token_1 = uuid.uuid4()
    token_2 = uuid.uuid4()

    with SessionLocal() as setup_db:
        job = BackgroundJob(
            id=job_id,
            job_type="lease_concurrency_test",
            idempotency_key=f"lease-test-{job_id}",
            payload={"test": True},
            status="processing",
            attempts=1,
            max_attempts=5,
            locked_at=utc_now(),
            locked_by="worker-1",
            lease_token=token_1,
            lease_expires_at=utc_now() + timedelta(milliseconds=400),
        )
        setup_db.add(job)
        setup_db.commit()

    lock_acquired = threading.Event()
    worker1_started_tx = threading.Event()
    worker1_error: list[Exception] = []

    def worker_2_reclaim() -> None:
        with SessionLocal() as db2:
            # Acquire row lock before Worker 1 attempts its fenced operation
            db2.execute(text("SELECT id FROM background_jobs WHERE id = :id FOR UPDATE"), {"id": job_id})
            lock_acquired.set()
            worker1_started_tx.wait(timeout=5)
            # Hold lock past token_1 expiry (400ms) and update row with newer worker state (token_2)
            time.sleep(0.7)
            db2.execute(
                text(
                    """
                    UPDATE background_jobs
                    SET lease_token = :token_2,
                        locked_by = 'worker-2',
                        lease_expires_at = clock_timestamp() + interval '60 seconds'
                    WHERE id = :id
                    """
                ),
                {"id": job_id, "token_2": token_2},
            )
            db2.commit()

    def worker_1_stale() -> None:
        lock_acquired.wait(timeout=5)
        with SessionLocal() as db1:
            # Begin transaction BEFORE token_1 expires so NOW() would still look valid
            db1.execute(text("SELECT 1"))
            worker1_started_tx.set()
            try:
                operation(db1, job_id, token_1)
                db1.commit()
            except Exception as exc:
                db1.rollback()
                worker1_error.append(exc)

    t2 = threading.Thread(target=worker_2_reclaim)
    t1 = threading.Thread(target=worker_1_stale)
    t2.start()
    t1.start()
    t2.join(timeout=10)
    t1.join(timeout=10)

    try:
        assert len(worker1_error) == 1
        assert isinstance(worker1_error[0], StaleLeaseError)

        with SessionLocal() as verify_db:
            row = verify_db.execute(
                text("SELECT status, lease_token, locked_by FROM background_jobs WHERE id = :id"),
                {"id": job_id},
            ).one()
            assert row.status == "processing"
            assert row.lease_token == token_2
            assert row.locked_by == "worker-2"
    finally:
        with SessionLocal() as cleanup_db:
            cleanup_db.execute(text("DELETE FROM background_jobs WHERE id = :id"), {"id": job_id})
            cleanup_db.commit()
        engine.dispose()
