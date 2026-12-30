"""Stage 3 tests: transactional AuditService, OutboxService, SKIP LOCKED claiming, retries, and crash recovery."""

import threading
import uuid
from datetime import timedelta

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.background import ClaimedJob, OutboxService, OutboxWorker, compute_backoff_seconds
from app.core.errors import ForbiddenError, StaleLeaseError
from app.core.scope import CampusScopeContext
from app.database.base import utc_now
from app.database.session import UnitOfWork
from app.models.campus import Campus
from app.models.system import AuditLog, BackgroundJob
from app.modules.audit import AuditService
from app.modules.audit.service import _sanitize_metadata
from app.schemas.common import PaginationParams
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


@pytest.fixture(scope="module")
def stage3_test_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


def test_backoff_and_audit_metadata_sanitization() -> None:
    assert compute_backoff_seconds(1, base_seconds=30, max_seconds=3600) == 30
    assert compute_backoff_seconds(2, base_seconds=30, max_seconds=3600) == 60
    assert compute_backoff_seconds(3, base_seconds=30, max_seconds=3600) == 120
    assert compute_backoff_seconds(20, base_seconds=30, max_seconds=3600) == 3600

    cleaned = _sanitize_metadata(
        {
            "password": "secret-pw",
            "handoffPin": "123456",
            "access-token": "jwt-header",
            "X-API-Key": "key-123",
            "nested": {"clientSecret": "sec-xyz", "campus": "Kigali"},
            "items": [{"refresh_token": "rt-1", "label": "ok"}],
            "reason": "routine_check",
        }
    )
    assert cleaned["password"] == "[REDACTED]"
    assert cleaned["handoffPin"] == "[REDACTED]"
    assert cleaned["access-token"] == "[REDACTED]"
    assert cleaned["X-API-Key"] == "[REDACTED]"
    assert cleaned["nested"]["clientSecret"] == "[REDACTED]"
    assert cleaned["nested"]["campus"] == "Kigali"
    assert cleaned["items"][0]["refresh_token"] == "[REDACTED]"
    assert cleaned["items"][0]["label"] == "ok"
    assert cleaned["reason"] == "routine_check"


@pytest.mark.postgres_integration
def test_audit_service_shares_unit_of_work_transaction(stage3_test_engine) -> None:
    SessionLocal = sessionmaker(bind=stage3_test_engine, autoflush=False, autocommit=False)
    entity_id = uuid.uuid4()

    with UnitOfWork(SessionLocal()) as uow:
        AuditService.record_event(
            uow.session,
            action="STAGE3_ROLLBACK_TEST",
            entity_type="test_entity",
            entity_id=entity_id,
            metadata={"token": "must-redact"},
        )
        uow.flush()
        # Exit without commit -> must roll back

    with SessionLocal() as verify_db:
        count = verify_db.execute(
            text("SELECT count(*) FROM audit_logs WHERE entity_id = :eid"),
            {"eid": entity_id},
        ).scalar_one()
        assert count == 0

    try:
        with UnitOfWork(SessionLocal()) as uow:
            entry = AuditService.record_event(
                uow.session,
                action="STAGE3_COMMIT_TEST",
                entity_type="test_entity",
                entity_id=entity_id,
                metadata={"password": "hide-me", "ok": True},
            )
            uow.commit()
            assert entry.metadata_json["password"] == "[REDACTED]"
            assert entry.metadata_json["ok"] is True

        with SessionLocal() as verify_db:
            row = verify_db.execute(
                text("SELECT action, actor_pseudonym FROM audit_logs WHERE entity_id = :eid"),
                {"eid": entity_id},
            ).one()
            assert row.action == "STAGE3_COMMIT_TEST"
            assert row.actor_pseudonym == "system"
    finally:
        with SessionLocal() as cleanup_db:
            cleanup_db.execute(text("DELETE FROM audit_logs WHERE entity_id = :eid"), {"eid": entity_id})
            cleanup_db.commit()


@pytest.mark.postgres_concurrency
def test_outbox_idempotency_skip_locked_claim_and_valid_lifecycle(stage3_test_engine) -> None:
    SessionLocal = sessionmaker(bind=stage3_test_engine, autoflush=False, autocommit=False)
    prefix = f"s3-{uuid.uuid4().hex[:8]}"
    created_ids: list[uuid.UUID] = []

    try:
        # 1. Enqueue idempotently inside one UnitOfWork
        with UnitOfWork(SessionLocal()) as uow:
            j1, created1 = OutboxService.enqueue_job(
                uow.session,
                job_type="stage3_demo",
                idempotency_key=f"{prefix}-0",
                payload={"idx": 0},
            )
            j1_dup, created1_dup = OutboxService.enqueue_job(
                uow.session,
                job_type="stage3_demo",
                idempotency_key=f"{prefix}-0",
                payload={"idx": 0},
            )
            assert created1 is True
            assert created1_dup is False
            assert j1.id == j1_dup.id
            created_ids.append(j1.id)

            for i in range(1, 4):
                ji, created_i = OutboxService.enqueue_job(
                    uow.session,
                    job_type="stage3_demo",
                    idempotency_key=f"{prefix}-{i}",
                    payload={"idx": i},
                )
                assert created_i is True
                created_ids.append(ji.id)
            uow.commit()

        # 2. Two independent transactions claim disjoint batches via FOR UPDATE SKIP LOCKED
        db_w1 = SessionLocal()
        db_w2 = SessionLocal()
        try:
            claimed_1 = OutboxService.claim_next_jobs(db_w1, worker_id="w1", batch_size=2, lease_seconds=60)
            claimed_2 = OutboxService.claim_next_jobs(db_w2, worker_id="w2", batch_size=2, lease_seconds=60)
            db_w1.commit()
            db_w2.commit()
        finally:
            db_w1.close()
            db_w2.close()

        ids_1 = {j.id for j in claimed_1}
        ids_2 = {j.id for j in claimed_2}
        assert len(ids_1) == 2
        assert len(ids_2) == 2
        assert ids_1.isdisjoint(ids_2)
        assert ids_1 | ids_2 == set(created_ids)
        assert all(j.lease_token is not None and j.status == "processing" for j in claimed_1 + claimed_2)

        # 3. Valid lease renewal and completion
        target = claimed_1[0]
        assert target.lease_token is not None
        with UnitOfWork(SessionLocal()) as uow:
            OutboxService.renew_job_lease(
                uow.session,
                job_id=target.id,
                lease_token=target.lease_token,
                extend_seconds=120,
            )
            OutboxService.complete_job(
                uow.session,
                job_id=target.id,
                lease_token=target.lease_token,
                audit_action=True,
            )
            uow.commit()

        with SessionLocal() as verify_db:
            row = verify_db.execute(
                text("SELECT status, completed_at, lease_token FROM background_jobs WHERE id = :id"),
                {"id": target.id},
            ).one()
            assert row.status == "completed"
            assert row.completed_at is not None
            assert row.lease_token is None
    finally:
        with SessionLocal() as cleanup_db:
            if created_ids:
                cleanup_db.execute(
                    text("DELETE FROM audit_logs WHERE entity_id = ANY(:ids)"),
                    {"ids": created_ids},
                )
                cleanup_db.execute(
                    text("DELETE FROM background_jobs WHERE id = ANY(:ids)"),
                    {"ids": created_ids},
                )
                cleanup_db.commit()


@pytest.mark.postgres_integration
def test_outbox_worker_retries_dead_letter_and_stale_lease_recovery(stage3_test_engine) -> None:
    SessionLocal = sessionmaker(bind=stage3_test_engine, autoflush=False, autocommit=False)
    job_retry_id = uuid.uuid4()
    job_stale_id = uuid.uuid4()
    stale_token = uuid.uuid4()

    try:
        with UnitOfWork(SessionLocal()) as uow:
            # Job that will fail twice and reach dead_letter on max_attempts=2
            j_retry = BackgroundJob(
                id=job_retry_id,
                job_type="always_fail",
                idempotency_key=f"s3-fail-{job_retry_id}",
                payload={},
                status="pending",
                attempts=0,
                max_attempts=2,
            )
            # Job simulating a crashed worker whose lease expired
            j_stale = BackgroundJob(
                id=job_stale_id,
                job_type="noop",
                idempotency_key=f"s3-stale-{job_stale_id}",
                payload={},
                status="processing",
                attempts=1,
                max_attempts=3,
                locked_at=utc_now() - timedelta(minutes=10),
                locked_by="crashed-worker",
                lease_token=stale_token,
                lease_expires_at=utc_now() - timedelta(minutes=5),
            )
            uow.session.add_all([j_retry, j_stale])
            uow.commit()

        def fail_handler(db: Session, job: BackgroundJob) -> None:
            raise RuntimeError("transient_provider_error")

        worker = OutboxWorker(
            SessionLocal,
            worker_id="stage3-worker",
            handlers={"always_fail": fail_handler, "noop": lambda db, job: None},
        )
        # 1st run: reclaims j_stale (-> failed + JOB_LEASE_RECOVERED), runs j_retry (-> failed, attempts=1)
        worker.run_once(batch_size=10, lease_seconds=60)

        with SessionLocal() as db:
            # Stale worker using old stale_token must be rejected
            with pytest.raises(StaleLeaseError):
                OutboxService.complete_job(db, job_id=job_stale_id, lease_token=stale_token)
            db.rollback()

            retry_row = db.execute(
                text("SELECT status, attempts FROM background_jobs WHERE id = :id"),
                {"id": job_retry_id},
            ).one()
            assert retry_row.status == "failed"
            assert retry_row.attempts == 1

            # Make j_retry due immediately so 2nd run hits max_attempts=2 -> dead_letter
            db.execute(
                text(
                    "UPDATE background_jobs SET scheduled_for = clock_timestamp() - interval '1 second' "
                    "WHERE id = :id"
                ),
                {"id": job_retry_id},
            )
            db.commit()

        worker.run_once(batch_size=10, lease_seconds=60)

        with SessionLocal() as db:
            retry_row = db.execute(
                text("SELECT status, attempts FROM background_jobs WHERE id = :id"),
                {"id": job_retry_id},
            ).one()
            assert retry_row.status == "dead_letter"
            assert retry_row.attempts == 2

            stale_row = db.execute(
                text("SELECT status FROM background_jobs WHERE id = :id"),
                {"id": job_stale_id},
            ).one()
            assert stale_row.status in ("failed", "completed")

            audit_actions = set(
                db.execute(
                    text("SELECT action FROM audit_logs WHERE entity_id = ANY(:ids)"),
                    {"ids": [job_retry_id, job_stale_id]},
                )
                .scalars()
                .all()
            )
            assert {"JOB_LEASE_RECOVERED", "JOB_FAILED_RETRY_SCHEDULED", "JOB_DEAD_LETTERED"}.issubset(audit_actions)

            # Verify AuditService.list_events respects CampusScopeContext
            from app.database.seed import seed_reference_data
            from app.schemas.common import PaginationParams

            seed_info = seed_reference_data(db)
            admin_scope = CampusScopeContext.for_single_campus(
                actor_id=uuid.uuid4(), role="admin", campus_id=seed_info["campus_id"]
            )
            logs = AuditService.list_events(db, admin_scope, PaginationParams(limit=10, offset=0))
            assert all(isinstance(entry, AuditLog) for entry in logs)
    finally:
        with SessionLocal() as cleanup_db:
            cleanup_db.execute(
                text("DELETE FROM audit_logs WHERE entity_id = ANY(:ids)"),
                {"ids": [job_retry_id, job_stale_id]},
            )
            cleanup_db.execute(
                text("DELETE FROM background_jobs WHERE id = ANY(:ids)"),
                {"ids": [job_retry_id, job_stale_id]},
            )
            cleanup_db.commit()


@pytest.mark.postgres_integration
def test_audit_list_events_enforces_campus_isolation(stage3_test_engine) -> None:
    conn = stage3_test_engine.connect()
    outer_tx = conn.begin()
    db = Session(bind=conn, join_transaction_mode="create_savepoint")
    try:
        suffix = uuid.uuid4().hex[:8]
        campus_a = Campus(code=f"AA-{suffix}", name="Audit A", city="Kigali", is_active=True)
        campus_b = Campus(code=f"AB-{suffix}", name="Audit B", city="Huye", is_active=True)
        db.add_all([campus_a, campus_b])
        db.flush()

        ev_a = AuditService.record_event(db, action=f"ACT_{suffix}", entity_type="report", campus_id=campus_a.id)
        ev_b = AuditService.record_event(db, action=f"ACT_{suffix}", entity_type="report", campus_id=campus_b.id)
        AuditService.record_event(db, action=f"ACT_{suffix}", entity_type="system", campus_id=None)

        scope_a = CampusScopeContext.for_single_campus(actor_id=uuid.uuid4(), role="admin", campus_id=campus_a.id)
        logs_a = AuditService.list_events(db, scope_a, PaginationParams(limit=50, offset=0), action=f"ACT_{suffix}")
        assert [row.id for row in logs_a] == [ev_a.id]

        with pytest.raises(ForbiddenError, match="Cross-campus"):
            AuditService.list_events(
                db,
                scope_a,
                PaginationParams(limit=50, offset=0),
                campus_id=campus_b.id,
            )

        scope_ab = CampusScopeContext.for_admin_campuses(actor_id=uuid.uuid4(), campus_ids={campus_a.id, campus_b.id})
        logs_ab = AuditService.list_events(db, scope_ab, PaginationParams(limit=50, offset=0), action=f"ACT_{suffix}")
        assert {row.id for row in logs_ab} == {ev_a.id, ev_b.id}
    finally:
        db.close()
        outer_tx.rollback()
        conn.close()


@pytest.mark.postgres_concurrency
def test_concurrent_idempotent_enqueue_does_not_abort_transaction(stage3_test_engine) -> None:
    SessionLocal = sessionmaker(bind=stage3_test_engine, autoflush=False, autocommit=False)
    idem_key = f"s3-conc-idem-{uuid.uuid4().hex}"
    barrier = threading.Barrier(2)
    results: list[tuple[uuid.UUID, bool]] = []
    errors: list[Exception] = []

    def worker_enqueue() -> None:
        try:
            with UnitOfWork(SessionLocal()) as uow:
                barrier.wait(timeout=15)
                job, created = OutboxService.enqueue_job(
                    uow.session,
                    job_type="conc_idem",
                    idempotency_key=idem_key,
                    payload={"k": 1},
                )
                job_id = job.id
                uow.commit()
                results.append((job_id, created))
        except Exception as exc:
            errors.append(exc)

    t1 = threading.Thread(target=worker_enqueue)
    t2 = threading.Thread(target=worker_enqueue)
    t1.start()
    t2.start()
    t1.join(timeout=30)
    t2.join(timeout=30)

    try:
        assert not errors, f"Concurrent enqueue errors: {errors}"
        assert len(results) == 2
        assert results[0][0] == results[1][0]
        assert sum(1 for _, created in results if created) == 1
    finally:
        with SessionLocal() as cleanup_db:
            cleanup_db.execute(text("DELETE FROM background_jobs WHERE idempotency_key = :k"), {"k": idem_key})
            cleanup_db.commit()


@pytest.mark.postgres_integration
def test_worker_rolls_back_handler_db_writes_on_failure_and_lease_loss(stage3_test_engine) -> None:
    SessionLocal = sessionmaker(bind=stage3_test_engine, autoflush=False, autocommit=False)
    job_fail_id = uuid.uuid4()
    job_loss_id = uuid.uuid4()
    handler_entity_fail = uuid.uuid4()
    handler_entity_loss = uuid.uuid4()
    newer_token = uuid.uuid4()

    try:
        with UnitOfWork(SessionLocal()) as uow:
            uow.session.add_all(
                [
                    BackgroundJob(
                        id=job_fail_id,
                        job_type="write_then_fail",
                        idempotency_key=f"s3-wf-{job_fail_id}",
                        payload={},
                        status="pending",
                        attempts=0,
                        max_attempts=3,
                    ),
                    BackgroundJob(
                        id=job_loss_id,
                        job_type="write_then_lose_lease",
                        idempotency_key=f"s3-wl-{job_loss_id}",
                        payload={},
                        status="pending",
                        attempts=0,
                        max_attempts=3,
                    ),
                ]
            )
            uow.commit()

        def write_then_fail(db: Session, job: ClaimedJob) -> None:
            AuditService.record_event(db, action="SHOULD_ROLLBACK", entity_type="test", entity_id=handler_entity_fail)
            raise RuntimeError("handler_crashed")

        def write_then_lose_lease(db: Session, job: ClaimedJob) -> None:
            AuditService.record_event(db, action="SHOULD_ROLLBACK", entity_type="test", entity_id=handler_entity_loss)
            # Another worker steals the expired/reclaimed lease in a separate transaction before complete_job
            with SessionLocal() as other_db:
                other_db.execute(
                    text(
                        """
                        UPDATE background_jobs
                        SET lease_token = :newer_token,
                            locked_by = 'stealing-worker',
                            lease_expires_at = clock_timestamp() + interval '60 seconds'
                        WHERE id = :id
                        """
                    ),
                    {"id": job.id, "newer_token": newer_token},
                )
                other_db.commit()

        worker = OutboxWorker(
            SessionLocal,
            worker_id="s3-adversarial-worker",
            handlers={
                "write_then_fail": write_then_fail,
                "write_then_lose_lease": write_then_lose_lease,
            },
        )
        worker.run_once(batch_size=10, lease_seconds=60)

        with SessionLocal() as verify_db:
            # Neither handler's DB write survived rollback
            rolled_back_count = verify_db.execute(
                text("SELECT count(*) FROM audit_logs WHERE entity_id = ANY(:ids)"),
                {"ids": [handler_entity_fail, handler_entity_loss]},
            ).scalar_one()
            assert rolled_back_count == 0

            # Lease-loss job kept stealing-worker's token intact
            loss_row = verify_db.execute(
                text("SELECT status, lease_token, locked_by FROM background_jobs WHERE id = :id"),
                {"id": job_loss_id},
            ).one()
            assert loss_row.status == "processing"
            assert loss_row.lease_token == newer_token
            assert loss_row.locked_by == "stealing-worker"
    finally:
        with SessionLocal() as cleanup_db:
            cleanup_db.execute(
                text("DELETE FROM audit_logs WHERE entity_id = ANY(:ids)"),
                {"ids": [job_fail_id, job_loss_id, handler_entity_fail, handler_entity_loss]},
            )
            cleanup_db.execute(
                text("DELETE FROM background_jobs WHERE id = ANY(:ids)"),
                {"ids": [job_fail_id, job_loss_id]},
            )
            cleanup_db.commit()


@pytest.mark.postgres_integration
def test_stale_lease_recovery_at_max_attempts_dead_letters(stage3_test_engine) -> None:
    SessionLocal = sessionmaker(bind=stage3_test_engine, autoflush=False, autocommit=False)
    job_id = uuid.uuid4()

    try:
        with UnitOfWork(SessionLocal()) as uow:
            uow.session.add(
                BackgroundJob(
                    id=job_id,
                    job_type="maxed_stale",
                    idempotency_key=f"s3-max-stale-{job_id}",
                    payload={},
                    status="processing",
                    attempts=5,
                    max_attempts=5,
                    locked_at=utc_now() - timedelta(minutes=10),
                    locked_by="dead-worker",
                    lease_token=uuid.uuid4(),
                    lease_expires_at=utc_now() - timedelta(minutes=5),
                )
            )
            uow.commit()

        with UnitOfWork(SessionLocal()) as uow:
            counts = OutboxService.reclaim_stale_leases(uow.session, batch_size=50)
            uow.commit()
            assert counts["dead_lettered"] >= 1

        with SessionLocal() as verify_db:
            row = verify_db.execute(
                text("SELECT status, last_error, lease_token FROM background_jobs WHERE id = :id"),
                {"id": job_id},
            ).one()
            assert row.status == "dead_letter"
            assert row.last_error == "lease_expired_max_attempts"
            assert row.lease_token is None

            audit_count = verify_db.execute(
                text("SELECT count(*) FROM audit_logs WHERE entity_id = :id AND action = 'JOB_DEAD_LETTERED'"),
                {"id": job_id},
            ).scalar_one()
            assert audit_count == 1
    finally:
        with SessionLocal() as cleanup_db:
            cleanup_db.execute(text("DELETE FROM audit_logs WHERE entity_id = :id"), {"id": job_id})
            cleanup_db.execute(text("DELETE FROM background_jobs WHERE id = :id"), {"id": job_id})
            cleanup_db.commit()
