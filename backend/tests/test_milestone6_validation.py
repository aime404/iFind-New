"""Milestone 6 validation tests: external services, competing claims, custody expiry/after-hours, and privacy."""

import uuid
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, select, text
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.database.seed import seed_reference_data
from app.database.session import get_db
from app.main import create_app
from app.models.campus import ExchangePoint
from app.models.governance import AdminCampusAssignment, TemporaryCustodyAuthorization
from app.models.identity import User, UserIdentifier
from app.models.reporting import Category
from app.models.system import BackgroundJob
from app.modules.notifications.email import send_resend_email
from app.modules.reports.service import ReportService
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


def test_cloudinary_and_resend_adapters_handle_unconfigured_and_configured(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CLOUDINARY_CLOUD_NAME", "your_cloud_name")
    monkeypatch.setenv("CLOUDINARY_API_KEY", "")
    monkeypatch.setenv("CLOUDINARY_API_SECRET", "")
    get_settings.cache_clear()
    try:
        sig_unconf = ReportService.build_upload_signature()
        assert sig_unconf.configured is False
        assert sig_unconf.signature is None

        monkeypatch.setenv("CLOUDINARY_CLOUD_NAME", "demo-cloud")
        monkeypatch.setenv("CLOUDINARY_API_KEY", "key123")
        monkeypatch.setenv("CLOUDINARY_API_SECRET", "sec456")
        get_settings.cache_clear()
        sig_conf = ReportService.build_upload_signature()
        assert sig_conf.configured is True
        assert sig_conf.cloud_name == "demo-cloud"
        assert sig_conf.signature is not None and len(sig_conf.signature) == 40

        monkeypatch.setenv("RESEND_API_KEY", "re_your_placeholder")
        get_settings.cache_clear()
        res_skip = send_resend_email(to_email="u@unilak.ac.rw", subject="Test", html_body="<p>Hi</p>")
        assert res_skip["status"] == "skipped_unconfigured"

        monkeypatch.setenv("RESEND_API_KEY", "re_test_live_mock_key")
        get_settings.cache_clear()
        mock_resp = MagicMock()
        mock_resp.json.return_value = {"id": "email_123"}
        mock_post = MagicMock(return_value=mock_resp)
        monkeypatch.setattr("app.modules.notifications.email.httpx.post", mock_post)
        res_sent = send_resend_email(
            to_email="u@unilak.ac.rw",
            subject="Verify",
            html_body="<p>Token</p>",
            idempotency_key="idem-1",
        )
        assert res_sent["id"] == "email_123"
        assert mock_post.call_args.kwargs["headers"]["Idempotency-Key"] == "idem-1"
    finally:
        get_settings.cache_clear()


@pytest.fixture(scope="module")
def m6_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


def _mk_user(db, *, role_id: int, campus_id: uuid.UUID, name: str, email: str, elig: str = "verified_eligible") -> User:
    u = User(
        primary_campus_id=campus_id,
        role_id=role_id,
        full_name=name,
        password_hash=hash_password("Pass123!"),
        account_status="active",
        eligibility_status=elig,
    )
    db.add(u)
    db.flush()
    db.add(
        UserIdentifier(
            user_id=u.id,
            identifier_type="email",
            identifier_raw=email,
            identifier_normalized=email.lower(),
            is_primary=True,
            is_verified=True,
        )
    )
    db.flush()
    return u


@pytest.mark.postgres_integration
def test_competing_claims_inconclusive_after_hours_expiry_and_privacy(m6_engine) -> None:
    SessionLocal = sessionmaker(bind=m6_engine, autoflush=False, autocommit=False, expire_on_commit=False)
    with SessionLocal() as db:
        seed_info = seed_reference_data(db)
        db.commit()
        campus_id = seed_info["campus_id"]
        category_id = db.execute(select(Category.id).limit(1)).scalar_one()
        exchange_point_id = db.execute(
            select(ExchangePoint.id).where(ExchangePoint.campus_id == campus_id).limit(1)
        ).scalar_one()

    app = create_app()

    def override_get_db():
        with SessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    uid = uuid.uuid4().hex[:8]
    test_started_at = datetime.now(UTC) - timedelta(seconds=1)
    try:
        with SessionLocal() as db:
            admin = _mk_user(db, role_id=3, campus_id=campus_id, name="M6 Admin", email=f"m6a-{uid}@unilak.ac.rw")
            finder = _mk_user(db, role_id=1, campus_id=campus_id, name="M6 Finder", email=f"m6f-{uid}@unilak.ac.rw")
            claimant1 = _mk_user(db, role_id=1, campus_id=campus_id, name="M6 C1", email=f"m6c1-{uid}@unilak.ac.rw")
            claimant2 = _mk_user(db, role_id=1, campus_id=campus_id, name="M6 C2", email=f"m6c2-{uid}@unilak.ac.rw")
            staff = _mk_user(db, role_id=2, campus_id=campus_id, name="M6 Staff", email=f"m6s-{uid}@unilak.ac.rw")
            unverified = _mk_user(
                db,
                role_id=1,
                campus_id=campus_id,
                name="M6 Unver",
                email=f"m6u-{uid}@unilak.ac.rw",
                elig="pending_eligibility",
            )
            db.add(
                AdminCampusAssignment(
                    admin_user_id=admin.id, campus_id=campus_id, status="active", granted_by=admin.id
                )
            )
            # Expired temporary custody authorization for staff
            db.add(
                TemporaryCustodyAuthorization(
                    staff_user_id=staff.id,
                    campus_id=campus_id,
                    exchange_point_id=exchange_point_id,
                    granted_by=admin.id,
                    effective_start_at=datetime.now(UTC) - timedelta(days=3),
                    expires_at=datetime.now(UTC) - timedelta(hours=1),
                    status="active",
                    grant_reason="Expired shift",
                )
            )
            db.commit()

            admin_tok = create_access_token(user_id=admin.id, role="admin", campus_id=campus_id)
            finder_tok = create_access_token(user_id=finder.id, role="student", campus_id=campus_id)
            c1_tok = create_access_token(user_id=claimant1.id, role="student", campus_id=campus_id)
            c2_tok = create_access_token(user_id=claimant2.id, role="student", campus_id=campus_id)
            staff_tok = create_access_token(user_id=staff.id, role="staff", campus_id=campus_id)
            unver_tok = create_access_token(user_id=unverified.id, role="student", campus_id=campus_id)

        with TestClient(app) as client:
            # 1. Report with private distinguishing features -> hidden from public API
            rep = client.post(
                "/api/v1/reports",
                headers={"Authorization": f"Bearer {finder_tok}"},
                json={
                    "campus_id": str(campus_id),
                    "report_type": "found",
                    "category_id": str(category_id),
                    "title": f"M6 Camera {uid}",
                    "description": "Found a digital camera near Block C",
                    "distinguishing_features": "SECRET_SERIAL_998877",
                    "approximate_location": "Block C",
                    "event_date": datetime.now(UTC).isoformat(),
                },
            )
            assert rep.status_code == 201
            report_id = rep.json()["id"]

            pub = client.get(f"/api/v1/reports/{report_id}?campus_id={campus_id}")
            assert pub.status_code == 200
            assert "distinguishing_features" not in pub.json()
            assert "SECRET_SERIAL_998877" not in pub.text

            # 2. Expired temporary custody authorization rejected (403)
            exp_intake = client.post(
                "/api/v1/custody/intake",
                headers={"Authorization": f"Bearer {staff_tok}"},
                json={
                    "report_id": report_id,
                    "exchange_point_id": str(exchange_point_id),
                    "physical_receiver_mode": "self",
                    "storage_location": "Locker 1",
                    "intake_condition": "Intact",
                },
            )
            assert exp_intake.status_code == 403

            # 3. Admin after-hours custody intake succeeds
            ah_intake = client.post(
                "/api/v1/custody/intake",
                headers={"Authorization": f"Bearer {admin_tok}"},
                json={
                    "report_id": report_id,
                    "exchange_point_id": str(exchange_point_id),
                    "physical_receiver_mode": "self",
                    "is_after_hours_deposit": True,
                    "after_hours_facility_ref": "Night Locker A",
                    "storage_location": "Night Vault 2",
                    "intake_condition": "Good",
                },
            )
            assert ah_intake.status_code == 201

            # 4. Unverified student cannot claim (403)
            assert (
                client.post(
                    f"/api/v1/reports/{report_id}/claims",
                    headers={"Authorization": f"Bearer {unver_tok}"},
                    json={"evidence": [{"evidence_type": "serial_number", "description": "998877"}]},
                ).status_code
                == 403
            )

            # 5. Competing claims + inconclusive hold + single approval superseding second claim
            c1 = client.post(
                f"/api/v1/reports/{report_id}/claims",
                headers={"Authorization": f"Bearer {c1_tok}"},
                json={"evidence": [{"evidence_type": "serial_number", "description": "SECRET_SERIAL_998877"}]},
            )
            c2 = client.post(
                f"/api/v1/reports/{report_id}/claims",
                headers={"Authorization": f"Bearer {c2_tok}"},
                json={"evidence": [{"evidence_type": "description", "description": "Black camera"}]},
            )
            assert c1.status_code == 201 and c2.status_code == 201
            c1_id, c2_id = c1.json()["id"], c2.json()["id"]

            # Inconclusive decision leaves item held with no handover
            inc = client.post(
                f"/api/v1/claims/{c2_id}/decide",
                headers={"Authorization": f"Bearer {admin_tok}"},
                json={"decision": "inconclusive_held", "reason": "Need serial verification"},
            )
            assert inc.status_code == 200
            assert inc.json()["handover_id"] is None

            # Approve c1 -> creates handover and supersedes c2
            app_c1 = client.post(
                f"/api/v1/claims/{c1_id}/decide",
                headers={"Authorization": f"Bearer {admin_tok}"},
                json={"decision": "approved", "reason": "Exact serial verified"},
            )
            assert app_c1.status_code == 200
            ho_id = app_c1.json()["handover_id"]
            assert ho_id is not None

            c2_after = client.get(f"/api/v1/claims/{c2_id}", headers={"Authorization": f"Bearer {c2_tok}"})
            assert c2_after.status_code == 200
            assert c2_after.json()["status"] == "superseded"

            # 6. Handover cancellation blocks subsequent release confirmation
            cancel_ho = client.post(
                f"/api/v1/handovers/{ho_id}/cancel",
                headers={"Authorization": f"Bearer {admin_tok}"},
                json={"reason": "Owner requested reschedule"},
            )
            assert cancel_ho.status_code == 200
            assert cancel_ho.json()["status"] == "cancelled"
            assert (
                client.post(
                    f"/api/v1/handovers/{ho_id}/confirm-release",
                    headers={"Authorization": f"Bearer {admin_tok}"},
                ).status_code
                == 409
            )

            # 7. Private conversation isolation (claimant2 cannot access finder<->claimant1 conversation)
            conv = client.post(
                "/api/v1/conversations",
                headers={"Authorization": f"Bearer {c1_tok}"},
                json={"report_id": report_id},
            )
            assert conv.status_code == 201
            conv_id = conv.json()["id"]
            assert (
                client.get(
                    f"/api/v1/conversations/{conv_id}/messages",
                    headers={"Authorization": f"Bearer {c2_tok}"},
                ).status_code
                == 403
            )
            assert (
                client.post(
                    f"/api/v1/conversations/{conv_id}/ws-ticket",
                    headers={"Authorization": f"Bearer {c2_tok}"},
                ).status_code
                == 403
            )

            # 8. Password recovery request + confirm + login with new password
            c1_email = f"m6c1-{uid}@unilak.ac.rw"
            assert (
                client.post("/api/v1/auth/password-reset/request", json={"email": c1_email}).status_code == 202
            )
            with SessionLocal() as db:
                reset_tok = db.execute(
                    text(
                        "SELECT payload->>'verification_token' FROM background_jobs "
                        "WHERE job_type = 'email_verification' AND payload->>'to_email' = :em "
                        "AND payload->>'purpose' = 'password_reset' ORDER BY created_at DESC LIMIT 1"
                    ),
                    {"em": c1_email},
                ).scalar_one()
            assert (
                client.post(
                    "/api/v1/auth/password-reset/confirm",
                    json={"token": reset_tok, "new_password": "NewStrongPass456!"},
                ).status_code
                == 200
            )
            assert (
                client.post(
                    "/api/v1/auth/login",
                    json={"identifier_type": "email", "identifier": c1_email, "password": "NewStrongPass456!"},
                ).status_code
                == 200
            )
    finally:
        with SessionLocal() as db:
            db.execute(delete(BackgroundJob).where(BackgroundJob.created_at >= test_started_at))
            db.commit()
