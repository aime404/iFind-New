"""End-to-end tests for email verification, institutional verification, photo uploads, and smart matching."""

import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.background import OutboxWorker
from app.core.security import create_access_token, hash_password
from app.database.seed import seed_reference_data
from app.database.session import get_db
from app.main import create_app
from app.models.identity import Role, User, UserIdentifier
from app.modules.matching.service import ALGORITHM_VERSION, handle_smart_matching_job
from app.modules.notifications.handlers import handle_eligibility_decision_email_job, handle_email_verification_job
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


@pytest.fixture(scope="module")
def next_slice_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.mark.postgres_integration
def test_email_verification_institutional_review_photos_and_matching(next_slice_engine) -> None:
    SessionLocal = sessionmaker(bind=next_slice_engine, autoflush=False, autocommit=False)
    with SessionLocal() as db:
        seed_info = seed_reference_data(db)
        db.commit()
    campus_id = seed_info["campus_id"]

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
    student_email = f"verify.{suffix}@example.com"
    admin_id: uuid.UUID | None = None
    student_id: uuid.UUID | None = None
    report_ids: list[uuid.UUID] = []

    try:
        # Create a campus-scoped Admin directly in test DB
        with SessionLocal() as db:
            admin_role_id = db.execute(text("SELECT id FROM roles WHERE name = 'admin'")).scalar_one()
            assert isinstance(admin_role_id, int)
            admin_user = User(
                primary_campus_id=campus_id,
                role_id=admin_role_id,
                full_name=f"Admin {suffix}",
                password_hash=hash_password("AdminPass123!"),
                account_status="active",
                eligibility_status="verified_eligible",
            )
            db.add(admin_user)
            db.flush()
            admin_id = admin_user.id
            db.add(
                UserIdentifier(
                    user_id=admin_user.id,
                    identifier_type="email",
                    identifier_raw=f"admin.{suffix}@unilak.ac.rw",
                    identifier_normalized=f"admin.{suffix}@unilak.ac.rw",
                    is_primary=True,
                    is_verified=True,
                )
            )
            db.commit()
            _ = Role

        admin_token = create_access_token(user_id=admin_id, role="admin", campus_id=campus_id)
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        # 1. Student registers -> email_verification outbox job created
        r_reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Verify Student",
                "account_type": "student",
                "campus_id": str(campus_id),
                "email": student_email,
                "password": "Password123!",
            },
        )
        assert r_reg.status_code == 201
        student_id = uuid.UUID(r_reg.json()["user"]["id"])
        student_token = r_reg.json()["access_token"]
        student_headers = {"Authorization": f"Bearer {student_token}"}

        with SessionLocal() as db:
            tok_row = db.execute(
                text(
                    "SELECT payload->>'verification_token' AS tok FROM background_jobs "
                    "WHERE job_type = 'email_verification' AND payload->>'to_email' = :em "
                    "ORDER BY created_at DESC LIMIT 1"
                ),
                {"em": student_email},
            ).one()
            first_token = tok_row.tok

        # Resend invalidates first_token and issues second_token
        assert client.post("/api/v1/auth/verify-email/resend", headers=student_headers).status_code == 202
        assert client.post("/api/v1/auth/verify-email", json={"token": first_token}).status_code == 409

        with SessionLocal() as db:
            tok_row_2 = db.execute(
                text(
                    "SELECT payload->>'verification_token' AS tok FROM background_jobs "
                    "WHERE job_type = 'email_verification' AND payload->>'to_email' = :em "
                    "ORDER BY created_at DESC LIMIT 1"
                ),
                {"em": student_email},
            ).one()
            second_token = tok_row_2.tok

        r_ver = client.post("/api/v1/auth/verify-email", json={"token": second_token})
        assert r_ver.status_code == 200
        assert r_ver.json()["verified"] is True
        # Email verification does NOT grant institutional eligibility
        me_after_email = client.get("/api/v1/users/me", headers=student_headers).json()
        assert me_after_email["eligibility_status"] == "pending_eligibility"

        # 2. Institutional verification: student submits, non-admin blocked, admin approves
        r_app1 = client.post(
            "/api/v1/users/me/verification-applications",
            headers=student_headers,
            json={"submitted_data": {"student_id": f"REG-{suffix}", "faculty": "Computing"}, "supporting_docs": []},
        )
        assert r_app1.status_code == 201
        app1_id = r_app1.json()["id"]

        assert client.get("/api/v1/admin/verification-applications", headers=student_headers).status_code == 403
        r_queue = client.get("/api/v1/admin/verification-applications", headers=admin_headers)
        assert r_queue.status_code == 200
        assert any(item["id"] == app1_id for item in r_queue.json()["items"])

        r_decide = client.post(
            f"/api/v1/admin/verification-applications/{app1_id}/decide",
            headers=admin_headers,
            json={"decision": "approve", "reason": "Confirmed active student ID"},
        )
        assert r_decide.status_code == 200
        assert r_decide.json()["status"] == "approved"
        me_after_admin = client.get("/api/v1/users/me", headers=student_headers).json()
        assert me_after_admin["eligibility_status"] == "verified_eligible"

        # 3. Reports + Photo upload & moderation + Smart Matching
        cats = client.get("/api/v1/categories").json()
        cat_id = cats[0]["id"]

        r_lost = client.post(
            "/api/v1/reports",
            headers=student_headers,
            json={
                "campus_id": str(campus_id),
                "report_type": "lost",
                "category_id": cat_id,
                "title": f"Black Dell Laptop Charger {suffix}",
                "description": "Lost my black Dell USB-C laptop charger in the main library.",
                "distinguishing_features": "Yellow tape near plug",
                "approximate_location": "Main Library",
                "event_date": datetime.now(UTC).isoformat(),
            },
        )
        assert r_lost.status_code == 201
        lost_id = uuid.UUID(r_lost.json()["id"])
        report_ids.append(lost_id)

        r_found = client.post(
            "/api/v1/reports",
            headers=student_headers,
            json={
                "campus_id": str(campus_id),
                "report_type": "found",
                "category_id": cat_id,
                "title": f"Found Dell Laptop Charger {suffix}",
                "description": "Found a black Dell USB-C laptop charger on Main Library ground floor.",
                "approximate_location": "Main Library Ground Floor",
                "event_date": datetime.now(UTC).isoformat(),
            },
        )
        assert r_found.status_code == 201
        found_id = uuid.UUID(r_found.json()["id"])
        report_ids.append(found_id)

        # Invalid MIME rejected
        r_bad_img = client.post(
            f"/api/v1/reports/{found_id}/images",
            headers=student_headers,
            json={
                "cloudinary_public_id": f"ifind/reports/{found_id}-bad",
                "image_url": "https://res.cloudinary.com/demo/image/upload/sample.pdf",
                "mime_type": "application/pdf",
                "file_size_bytes": 1024,
            },
        )
        assert r_bad_img.status_code == 422

        # Valid image attached -> approved & visible publicly; Admin can moderate to removed
        r_img = client.post(
            f"/api/v1/reports/{found_id}/images",
            headers=student_headers,
            json={
                "cloudinary_public_id": f"ifind/reports/{found_id}-0",
                "image_url": "https://res.cloudinary.com/demo/image/upload/charger.jpg",
                "mime_type": "image/jpeg",
                "file_size_bytes": 50000,
            },
        )
        assert r_img.status_code == 201
        img_id = r_img.json()["id"]
        assert len(client.get(f"/api/v1/reports/{found_id}?campus_id={campus_id}").json()["images"]) == 1

        r_mod = client.post(
            f"/api/v1/admin/report-images/{img_id}/moderate",
            headers=admin_headers,
            json={"status": "removed", "reason": "Test moderation removal"},
        )
        assert r_mod.status_code == 200
        assert len(client.get(f"/api/v1/reports/{found_id}?campus_id={campus_id}").json()["images"]) == 0

        # 4. Run OutboxWorker to execute smart_matching & email handlers
        worker = OutboxWorker(
            SessionLocal,
            worker_id=f"slice2-worker-{suffix}",
            handlers={
                "smart_matching": handle_smart_matching_job,
                "email_verification": handle_email_verification_job,
                "eligibility_decision_email": handle_eligibility_decision_email_job,
            },
        )
        worker.run_once(batch_size=20, lease_seconds=60)

        r_matches = client.get(f"/api/v1/reports/{lost_id}/matches?campus_id={campus_id}")
        assert r_matches.status_code == 200
        matches = r_matches.json()
        assert any(m["matched_report_id"] == str(found_id) for m in matches)
        assert matches[0]["algorithm_version"] == ALGORITHM_VERSION
        assert matches[0]["advisory_only"] is True
    finally:
        app.dependency_overrides.clear()
        with SessionLocal() as cleanup_db:
            if report_ids:
                cleanup_db.execute(
                    text(
                        "DELETE FROM match_suggestions "
                        "WHERE lost_report_id = ANY(:ids) OR found_report_id = ANY(:ids)"
                    ),
                    {"ids": report_ids},
                )
                cleanup_db.execute(
                    text("DELETE FROM background_jobs WHERE payload->>'report_id' = ANY(:sids)"),
                    {"sids": [str(rid) for rid in report_ids]},
                )
                cleanup_db.execute(text("DELETE FROM reports WHERE id = ANY(:ids)"), {"ids": report_ids})
            if student_id or admin_id:
                uids = [u for u in (student_id, admin_id) if u is not None]
                cleanup_db.execute(
                    text("DELETE FROM institutional_verification_applications WHERE user_id = ANY(:uids)"),
                    {"uids": uids},
                )
                cleanup_db.execute(
                    text("DELETE FROM audit_logs WHERE actor_id = ANY(:uids) OR entity_id = ANY(:uids)"),
                    {"uids": uids},
                )
                cleanup_db.execute(
                    text("DELETE FROM background_jobs WHERE payload->>'to_email' = :em"),
                    {"em": student_email},
                )
                cleanup_db.execute(text("DELETE FROM users WHERE id = ANY(:uids)"), {"uids": uids})
            cleanup_db.commit()
