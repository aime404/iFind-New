"""Stage 1 foundation tests: RequestID, ErrorResponse, UnitOfWork, lease SQL, and test-DB isolation."""

from typing import Annotated
from unittest.mock import MagicMock

import pytest
from alembic.command import upgrade as alembic_upgrade
from alembic.config import Config as AlembicConfig
from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.background import lease as outbox_lease
from app.core.config import Settings, get_settings
from app.core.dependencies import get_uow
from app.core.errors import (
    ForbiddenError,
    NotFoundError,
    RateLimitError,
    StaleLeaseError,
    register_exception_handlers,
)
from app.database.session import UnitOfWork
from app.middleware import RequestIDMiddleware
from app.models.system import BackgroundJob
from tests.test_outbox_lease_concurrency import require_isolated_test_db_url


def test_request_id_middleware_and_error_envelopes() -> None:
    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    router = APIRouter()

    @router.get("/ok")
    def ok() -> dict[str, str]:
        return {"status": "ok"}

    @router.get("/not-found")
    def not_found() -> None:
        raise NotFoundError("Item missing")

    @router.get("/stale-lease")
    def stale_lease() -> None:
        raise StaleLeaseError("Stale lease")

    @router.get("/forbidden")
    def forbidden() -> None:
        raise ForbiddenError("Denied")

    @router.get("/rate-limit")
    def rate_limit() -> None:
        raise RateLimitError("Too many requests")

    @router.get("/boom")
    def boom() -> None:
        raise RuntimeError("secret-internal-trace")

    app.include_router(router)
    client = TestClient(app, raise_server_exceptions=False)

    r_ok = client.get("/ok", headers={"X-Request-ID": "req-123"})
    assert r_ok.status_code == 200
    assert r_ok.headers["X-Request-ID"] == "req-123"

    r_auto = client.get("/ok")
    assert r_auto.status_code == 200
    assert len(r_auto.headers["X-Request-ID"]) == 32

    for path, expected_status, expected_code in [
        ("/not-found", 404, "NOT_FOUND"),
        ("/stale-lease", 409, "STALE_OUTBOX_LEASE"),
        ("/forbidden", 403, "FORBIDDEN"),
        ("/rate-limit", 429, "RATE_LIMIT_EXCEEDED"),
        ("/boom", 500, "INTERNAL_SERVER_ERROR"),
    ]:
        res = client.get(path, headers={"X-Request-ID": "trace-abc"})
        assert res.status_code == expected_status
        body = res.json()
        assert body["error_code"] == expected_code
        assert body["request_id"] == "trace-abc"
        assert "secret-internal-trace" not in res.text


def test_unit_of_work_commit_failure_prevents_2xx_response() -> None:
    mock_session = MagicMock(spec=Session)
    mock_session.commit.side_effect = IntegrityError("INSERT", {}, Exception("duplicate key"))

    app = FastAPI()
    app.add_middleware(RequestIDMiddleware)
    register_exception_handlers(app)

    def override_uow():
        with UnitOfWork(mock_session) as uow:
            yield uow

    @app.post("/mutate")
    def mutate(uow: Annotated[UnitOfWork, Depends(get_uow)]) -> dict[str, str]:
        uow.flush()
        uow.commit()
        return {"status": "committed"}

    app.dependency_overrides[get_uow] = override_uow
    client = TestClient(app)

    res = client.post("/mutate", headers={"X-Request-ID": "commit-fail-1"})
    assert res.status_code == 409
    assert res.json()["error_code"] == "CONFLICT"
    assert res.json()["request_id"] == "commit-fail-1"
    assert mock_session.rollback.called
    assert mock_session.close.called


def test_unit_of_work_rolls_back_when_not_committed() -> None:
    mock_session = MagicMock(spec=Session)
    with UnitOfWork(mock_session):
        pass
    mock_session.commit.assert_not_called()
    mock_session.rollback.assert_called_once()
    mock_session.close.assert_called_once()


def test_outbox_lease_fencing_model_sql_and_migration(
    capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    cols = set(BackgroundJob.__table__.columns.keys())
    assert {"lease_token", "lease_expires_at"}.issubset(cols)

    for sql_obj in (
        outbox_lease._VALIDATE_LOCKED_LEASE_SQL,
        outbox_lease._COMPLETE_JOB_SQL,
        outbox_lease._FAIL_JOB_SQL,
        outbox_lease._DEAD_LETTER_JOB_SQL,
        outbox_lease._RENEW_LEASE_SQL,
    ):
        sql_text = sql_obj.text
        assert "clock_timestamp()" in sql_text
        assert "NOW()" not in sql_text.upper()
    assert "FOR UPDATE" in outbox_lease._LOCK_JOB_SQL.text

    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "postgresql+psycopg://user:pass@localhost:5432/ifind")
    get_settings.cache_clear()
    try:
        cfg = AlembicConfig("alembic.ini")
        alembic_upgrade(cfg, "20261228_0001:20261229_0002", sql=True)
        captured = capsys.readouterr()
        assert "ADD COLUMN lease_token UUID" in captured.out
        assert "ADD COLUMN lease_expires_at TIMESTAMP WITH TIME ZONE" in captured.out
        assert "ix_background_jobs_processing_lease_expires" in captured.out
    finally:
        get_settings.cache_clear()


def test_isolated_test_db_guard_hard_fails_when_unsafe() -> None:
    with pytest.raises(RuntimeError, match="TEST_DATABASE_URL"):
        require_isolated_test_db_url(Settings(_env_file=None, TEST_DATABASE_URL=None))

    with pytest.raises(RuntimeError, match="production"):
        require_isolated_test_db_url(
            Settings(
                _env_file=None,
                ENVIRONMENT="production",
                DATABASE_URL="postgresql://u:p@h/prod",
                DATABASE_URL_UNPOOLED="postgresql://u:p@h/prod-direct",
                TEST_DATABASE_URL="postgresql://u:p@h/test",
                JWT_SECRET_KEY="x" * 32,
            )
        )

    with pytest.raises(RuntimeError, match="distinct from DATABASE_URL"):
        require_isolated_test_db_url(
            Settings(
                _env_file=None,
                DATABASE_URL="postgresql://u:p@h/dev",
                TEST_DATABASE_URL="postgresql://u:p@h/dev",
            )
        )
