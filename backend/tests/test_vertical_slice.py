"""End-to-end vertical slice tests: seed, reference APIs, auth, profile, and reports."""

import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    normalize_identifier,
    verify_password,
)
from app.database.seed import seed_reference_data
from app.database.session import get_db
from app.main import create_app
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


@pytest.fixture(scope="module")
def vertical_test_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


def test_security_hashing_jwt_and_identifier_normalization() -> None:
    hashed = hash_password("StrongPass123!")
    assert hashed != "StrongPass123!"
    assert verify_password("StrongPass123!", hashed) is True
    assert verify_password("WrongPass", hashed) is False

    uid = uuid.uuid4()
    cid = uuid.uuid4()
    token = create_access_token(user_id=uid, role="student", campus_id=cid)
    claims = decode_access_token(token)
    assert claims["sub"] == str(uid)
    assert claims["role"] == "student"
    assert claims["campus_id"] == str(cid)

    assert normalize_identifier("email", "  Student@UNILAK.ac.rw ") == "student@unilak.ac.rw"
    assert normalize_identifier("registration_number", " reg-2026-001 ") == "REG-2026-001"
    assert normalize_identifier("phone_number", " +250 788-123 456 ") == "+250788123456"


@pytest.mark.postgres_integration
def test_student_vertical_slice_end_to_end(vertical_test_engine) -> None:
    SessionLocal = sessionmaker(bind=vertical_test_engine, autoflush=False, autocommit=False)

    # Seed idempotently twice
    with SessionLocal() as db:
        seed_1 = seed_reference_data(db)
        seed_2 = seed_reference_data(db)
        db.commit()
        assert seed_1["campus_id"] == seed_2["campus_id"]

    app = create_app()

    def override_get_db():
        db = SessionLocal()
        try:
            yield db
        except Exception:
            db.rollback()
            raise
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)

    suffix = uuid.uuid4().hex[:8]
    email = f"student.{suffix}@example.com"
    reg_no = f"UNILAK-{suffix.upper()}"
    created_user_id: uuid.UUID | None = None
    created_report_id: uuid.UUID | None = None

    try:
        # 1. Reference endpoints
        r_campuses = client.get("/api/v1/campuses")
        assert r_campuses.status_code == 200
        campuses = r_campuses.json()
        assert len(campuses) >= 1
        campus_id = campuses[0]["id"]

        r_cats = client.get("/api/v1/categories")
        assert r_cats.status_code == 200
        categories = r_cats.json()
        assert len(categories) >= 1
        category_id = categories[0]["id"]

        # 2. Register student
        r_reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Aline Mukamana",
                "account_type": "student",
                "campus_id": campus_id,
                "email": email,
                "registration_number": reg_no,
                "password": "SecurePassword123!",
                "preferred_language": "en",
            },
        )
        assert r_reg.status_code == 201
        reg_body = r_reg.json()
        created_user_id = uuid.UUID(reg_body["user"]["id"])
        access_token = reg_body["access_token"]
        refresh_token = reg_body["refresh_token"]
        assert reg_body["user"]["role"] == "student"

        # Duplicate email rejected with 409
        r_dup = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Duplicate User",
                "account_type": "student",
                "campus_id": campus_id,
                "email": email.upper(),
                "password": "SecurePassword123!",
            },
        )
        assert r_dup.status_code == 409

        # 3. Login with registration_number
        r_login = client.post(
            "/api/v1/auth/login",
            json={
                "identifier_type": "registration_number",
                "identifier": reg_no.lower(),
                "password": "SecurePassword123!",
            },
        )
        assert r_login.status_code == 200
        access_token = r_login.json()["access_token"]
        refresh_token_2 = r_login.json()["refresh_token"]

        # Wrong password -> 401
        r_bad = client.post(
            "/api/v1/auth/login",
            json={
                "identifier_type": "email",
                "identifier": email,
                "password": "WrongPassword!",
            },
        )
        assert r_bad.status_code == 401

        # 4. Refresh token rotation
        r_ref = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token_2})
        assert r_ref.status_code == 200
        access_token = r_ref.json()["access_token"]
        rotated_refresh = r_ref.json()["refresh_token"]
        assert client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token_2}).status_code == 401

        # 5. Profile GET & PATCH
        headers = {"Authorization": f"Bearer {access_token}"}
        r_me = client.get("/api/v1/users/me", headers=headers)
        assert r_me.status_code == 200
        assert r_me.json()["full_name"] == "Aline Mukamana"

        r_patch = client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={"full_name": "Aline M. Updated", "preferred_language": "rw"},
        )
        assert r_patch.status_code == 200
        assert r_patch.json()["full_name"] == "Aline M. Updated"
        assert r_patch.json()["preferred_language"] == "rw"

        # 6. Create report
        secret_feature = f"Hidden sticker {suffix}"
        r_rep = client.post(
            "/api/v1/reports",
            headers=headers,
            json={
                "campus_id": campus_id,
                "report_type": "found",
                "category_id": category_id,
                "title": f"USB-C Charger {suffix}",
                "description": "Found a black laptop charger near the main library entrance.",
                "distinguishing_features": secret_feature,
                "approximate_location": "Main Library",
                "event_date": datetime.now(UTC).isoformat(),
            },
        )
        assert r_rep.status_code == 201
        created_report_id = uuid.UUID(r_rep.json()["id"])
        assert r_rep.json()["distinguishing_features"] == secret_feature

        # 7. Public browsing & redaction verification
        r_list = client.get(f"/api/v1/reports?campus_id={campus_id}&q={suffix}")
        assert r_list.status_code == 200
        list_body = r_list.json()
        assert list_body["total"] == 1
        public_item = list_body["items"][0]
        assert public_item["id"] == str(created_report_id)
        assert "distinguishing_features" not in public_item
        assert "reporter_id" not in public_item
        assert secret_feature not in r_list.text

        r_detail = client.get(f"/api/v1/reports/{created_report_id}?campus_id={campus_id}")
        assert r_detail.status_code == 200
        assert "distinguishing_features" not in r_detail.json()
        assert secret_feature not in r_detail.text

        # Own reports endpoint includes distinguishing_features
        r_my_reps = client.get("/api/v1/reports/me", headers=headers)
        assert r_my_reps.status_code == 200
        assert r_my_reps.json()["total"] == 1
        assert r_my_reps.json()["items"][0]["distinguishing_features"] == secret_feature

        # 8. Outbox job enqueued for smart_matching
        with SessionLocal() as db:
            job_count = db.execute(
                text("SELECT count(*) FROM background_jobs WHERE idempotency_key = :k"),
                {"k": f"smart_matching:{created_report_id}"},
            ).scalar_one()
            assert job_count == 1

        # 9. Logout revokes session
        assert client.post("/api/v1/auth/logout", json={"refresh_token": rotated_refresh}).status_code == 204
        assert client.post("/api/v1/auth/refresh", json={"refresh_token": rotated_refresh}).status_code == 401
        # Logout first refresh token too
        assert client.post("/api/v1/auth/logout", json={"refresh_token": refresh_token}).status_code == 204
    finally:
        app.dependency_overrides.clear()
        with SessionLocal() as cleanup_db:
            if created_report_id is not None:
                cleanup_db.execute(
                    text("DELETE FROM background_jobs WHERE idempotency_key = :k"),
                    {"k": f"smart_matching:{created_report_id}"},
                )
                cleanup_db.execute(
                    text("DELETE FROM audit_logs WHERE entity_id = :rid"),
                    {"rid": created_report_id},
                )
                cleanup_db.execute(text("DELETE FROM reports WHERE id = :rid"), {"rid": created_report_id})
            if created_user_id is not None:
                cleanup_db.execute(
                    text("DELETE FROM audit_logs WHERE actor_id = :uid OR entity_id = :uid"),
                    {"uid": created_user_id},
                )
                cleanup_db.execute(text("DELETE FROM users WHERE id = :uid"), {"uid": created_user_id})
            cleanup_db.commit()
