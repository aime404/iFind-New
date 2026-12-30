"""Complete 10-step end-to-end product verification test against the isolated Neon test branch."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, select, text
from sqlalchemy.orm import sessionmaker

from app.background import OutboxWorker
from app.core.security import create_access_token, hash_password
from app.database.seed import seed_reference_data
from app.database.session import get_db
from app.main import create_app
from app.models.governance import AdminCampusAssignment
from app.models.identity import User, UserIdentifier
from app.models.reporting import Category
from app.models.system import BackgroundJob
from app.modules.matching.service import handle_smart_matching_job
from app.modules.notifications.handlers import (
    handle_eligibility_decision_email_job,
    handle_email_verification_job,
    handle_notification_email_job,
)
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


@pytest.fixture(scope="module")
def e2e_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.mark.postgres_integration
def test_complete_ten_step_product_e2e_journey(e2e_engine) -> None:
    SessionLocal = sessionmaker(
        bind=e2e_engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    with SessionLocal() as db:
        seed_info = seed_reference_data(db)
        db.commit()
        campus_id = seed_info["campus_id"]
        category_id = db.execute(select(Category.id).limit(1)).scalar_one()

    app = create_app()

    def override_get_db():
        with SessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    uid = uuid.uuid4().hex[:8]
    test_started_at = datetime.now(UTC) - timedelta(seconds=1)
    try:
        with SessionLocal() as db:
            admin_user = User(
                primary_campus_id=campus_id,
                role_id=3,
                full_name="E2E Campus Admin",
                password_hash=hash_password("Pass123!"),
                account_status="active",
                eligibility_status="verified_eligible",
            )
            db.add(admin_user)
            db.flush()
            db.add(
                UserIdentifier(
                    user_id=admin_user.id,
                    identifier_type="email",
                    identifier_raw=f"e2e-admin-{uid}@unilak.ac.rw",
                    identifier_normalized=f"e2e-admin-{uid}@unilak.ac.rw",
                    is_primary=True,
                    is_verified=True,
                )
            )
            db.add(
                AdminCampusAssignment(
                    admin_user_id=admin_user.id,
                    campus_id=campus_id,
                    status="active",
                    granted_by=admin_user.id,
                )
            )
            db.commit()
            admin_token = create_access_token(user_id=admin_user.id, role="admin", campus_id=campus_id)

        with TestClient(app) as client:
            # 1. Owner registers and verifies email
            owner_email = f"e2e-owner-{uid}@unilak.ac.rw"
            reg_a = client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "E2E Owner",
                    "account_type": "student",
                    "campus_id": str(campus_id),
                    "email": owner_email,
                    "password": "Password123!",
                },
            )
            assert reg_a.status_code == 201
            owner_token = reg_a.json()["access_token"]

            with SessionLocal() as db:
                tok_a = db.execute(
                    text(
                        "SELECT payload->>'verification_token' FROM background_jobs "
                        "WHERE job_type = 'email_verification' AND payload->>'to_email' = :em "
                        "ORDER BY created_at DESC LIMIT 1"
                    ),
                    {"em": owner_email},
                ).scalar_one()
            assert client.post("/api/v1/auth/verify-email", json={"token": tok_a}).status_code == 200

            # 2. Owner submits lost item report
            lost_res = client.post(
                "/api/v1/reports",
                headers={"Authorization": f"Bearer {owner_token}"},
                json={
                    "campus_id": str(campus_id),
                    "report_type": "lost",
                    "category_id": str(category_id),
                    "title": f"Silver ThinkPad USB-C Hub {uid}",
                    "description": "Lost my silver Lenovo ThinkPad USB-C hub near the library.",
                    "distinguishing_features": "Blue sticker on the back",
                    "approximate_location": "Main Library",
                    "event_date": datetime.now(UTC).isoformat(),
                },
            )
            assert lost_res.status_code == 201
            lost_id = lost_res.json()["id"]

            # 3. Finder registers, verifies email, and submits found item report
            finder_email = f"e2e-finder-{uid}@unilak.ac.rw"
            reg_b = client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "E2E Finder",
                    "account_type": "student",
                    "campus_id": str(campus_id),
                    "email": finder_email,
                    "password": "Password123!",
                },
            )
            assert reg_b.status_code == 201
            finder_token = reg_b.json()["access_token"]

            found_res = client.post(
                "/api/v1/reports",
                headers={"Authorization": f"Bearer {finder_token}"},
                json={
                    "campus_id": str(campus_id),
                    "report_type": "found",
                    "category_id": str(category_id),
                    "title": f"Found Silver ThinkPad USB-C Hub {uid}",
                    "description": "Found a silver Lenovo ThinkPad USB-C hub at Main Library desk.",
                    "approximate_location": "Main Library Desk",
                    "event_date": datetime.now(UTC).isoformat(),
                },
            )
            assert found_res.status_code == 201
            found_id = found_res.json()["id"]

            # 4. OutboxWorker generates smart matching suggestions
            worker = OutboxWorker(
                SessionLocal,
                worker_id=f"e2e-worker-{uid}",
                handlers={
                    "smart_matching": handle_smart_matching_job,
                    "email_verification": handle_email_verification_job,
                    "eligibility_decision_email": handle_eligibility_decision_email_job,
                    "send_notification_email": handle_notification_email_job,
                },
            )
            worker.run_once(batch_size=50, lease_seconds=60)

            matches = client.get(f"/api/v1/reports/{lost_id}/matches?campus_id={campus_id}")
            assert matches.status_code == 200
            assert any(m["matched_report_id"] == found_id for m in matches.json())

            # 5. Institutional verification -> Owner submits private claim
            ver_app = client.post(
                "/api/v1/users/me/verification-applications",
                headers={"Authorization": f"Bearer {owner_token}"},
                json={"submitted_data": {"student_id": f"REG-{uid}"}, "supporting_docs": []},
            )
            assert ver_app.status_code == 201
            assert (
                client.post(
                    f"/api/v1/admin/verification-applications/{ver_app.json()['id']}/decide",
                    headers={"Authorization": f"Bearer {admin_token}"},
                    json={"decision": "approve", "reason": "Verified active student"},
                ).status_code
                == 200
            )

            claim_res = client.post(
                f"/api/v1/reports/{found_id}/claims",
                headers={"Authorization": f"Bearer {owner_token}"},
                json={"evidence": [{"evidence_type": "hidden_feature", "description": "Blue sticker on the back"}]},
            )
            assert claim_res.status_code == 201
            claim_id = claim_res.json()["id"]

            # 6. Admin reviews claim and approves ownership
            dec_res = client.post(
                f"/api/v1/claims/{claim_id}/decide",
                headers={"Authorization": f"Bearer {admin_token}"},
                json={"decision": "approved", "reason": "Matches private blue sticker description"},
            )
            assert dec_res.status_code == 200
            handover_id = dec_res.json()["handover_id"]
            assert handover_id is not None

            # 7 & 8. Direct handover release + receipt -> completed exchange + recovered status
            assert (
                client.post(
                    f"/api/v1/handovers/{handover_id}/confirm-release",
                    headers={"Authorization": f"Bearer {finder_token}"},
                ).status_code
                == 200
            )
            rec_res = client.post(
                f"/api/v1/handovers/{handover_id}/confirm-receipt",
                headers={"Authorization": f"Bearer {owner_token}"},
            )
            assert rec_res.status_code == 200
            assert rec_res.json()["status"] == "completed"
            assert rec_res.json()["receipt_number"] is not None

            # 9 & 10. Notifications reached owner + unauthorized student blocked from admin endpoints
            notifs = client.get("/api/v1/notifications", headers={"Authorization": f"Bearer {owner_token}"})
            assert notifs.status_code == 200
            assert len(notifs.json()["items"]) >= 1
            assert (
                client.get(
                    "/api/v1/admin/dashboard/metrics", headers={"Authorization": f"Bearer {owner_token}"}
                ).status_code
                == 403
            )
    finally:
        with SessionLocal() as db:
            db.execute(delete(BackgroundJob).where(BackgroundJob.created_at >= test_started_at))
            db.commit()
