"""Integration tests for Admin/Super Admin dashboard, governance, appeals, custody, and lifecycle."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, delete, select
from sqlalchemy.orm import sessionmaker

from app.background.outbox import ClaimedJob
from app.core.security import create_access_token, hash_password
from app.database.seed import seed_reference_data
from app.database.session import get_db
from app.main import create_app
from app.models.campus import Campus, ExchangePoint
from app.models.custody import CustodyRecord
from app.models.governance import AdminCampusAssignment
from app.models.identity import User, UserIdentifier
from app.models.reporting import Category
from app.models.system import AuditLog, BackgroundJob
from app.modules.notifications.handlers import handle_deactivation_finalize_job
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


@pytest.fixture(scope="module")
def gov_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


def _mk_user(db, *, role_id: int, campus_id: uuid.UUID | None, name: str, email: str) -> User:
    u = User(
        primary_campus_id=campus_id,
        role_id=role_id,
        full_name=name,
        password_hash=hash_password("Pass123!"),
        account_status="active",
        eligibility_status="verified_eligible",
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
def test_admin_governance_appeals_custody_and_account_lifecycle(gov_engine) -> None:
    SessionLocal = sessionmaker(
        bind=gov_engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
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
        _run_governance_lifecycle_assertions(
            SessionLocal, app, campus_id, category_id, exchange_point_id, uid
        )
    finally:
        with SessionLocal() as db:
            db.execute(delete(BackgroundJob).where(BackgroundJob.created_at >= test_started_at))
            db.commit()


def _run_governance_lifecycle_assertions(
    SessionLocal, app, campus_id: uuid.UUID, category_id: uuid.UUID, exchange_point_id: uuid.UUID, uid: str
) -> None:
    with SessionLocal() as db:
        super_admin = _mk_user(db, role_id=4, campus_id=None, name="Super Admin", email=f"sa-{uid}@unilak.ac.rw")
        admin_a = _mk_user(db, role_id=3, campus_id=campus_id, name="Admin A", email=f"aa-{uid}@unilak.ac.rw")
        admin_b = _mk_user(db, role_id=3, campus_id=campus_id, name="Admin B", email=f"ab-{uid}@unilak.ac.rw")
        staff_user = _mk_user(db, role_id=2, campus_id=campus_id, name="Staff User", email=f"st-{uid}@unilak.ac.rw")
        student = _mk_user(db, role_id=1, campus_id=campus_id, name="Student User", email=f"stu-{uid}@unilak.ac.rw")
        db.add(
            AdminCampusAssignment(
                admin_user_id=admin_a.id, campus_id=campus_id, status="active", granted_by=super_admin.id
            )
        )
        db.add(
            AdminCampusAssignment(
                admin_user_id=admin_b.id, campus_id=campus_id, status="active", granted_by=super_admin.id
            )
        )
        db.commit()

        sa_token = create_access_token(user_id=super_admin.id, role="super_admin", campus_id=None)
        aa_token = create_access_token(user_id=admin_a.id, role="admin", campus_id=campus_id)
        ab_token = create_access_token(user_id=admin_b.id, role="admin", campus_id=campus_id)
        staff_token = create_access_token(user_id=staff_user.id, role="staff", campus_id=campus_id)
        stu_token = create_access_token(user_id=student.id, role="student", campus_id=campus_id)

    with TestClient(app) as client:
        # 1. Dashboard metrics (Admin allowed, Student 403)
        assert (
            client.get(
                "/api/v1/admin/dashboard/metrics", headers={"Authorization": f"Bearer {stu_token}"}
            ).status_code
            == 403
        )
        dash_res = client.get("/api/v1/admin/dashboard/metrics", headers={"Authorization": f"Bearer {aa_token}"})
        assert dash_res.status_code == 200
        assert "active_reports" in dash_res.json()
        assert "overdue_custody_items" in dash_res.json()

        # Super Admin institution-wide overview (Campus Admin 403, Super Admin 200)
        assert (
            client.get(
                "/api/v1/super-admin/overview", headers={"Authorization": f"Bearer {aa_token}"}
            ).status_code
            == 403
        )
        ov_res = client.get("/api/v1/super-admin/overview", headers={"Authorization": f"Bearer {sa_token}"})
        assert ov_res.status_code == 200
        assert "totals" in ov_res.json() and len(ov_res.json()["campuses"]) >= 1

        # Admin operational list endpoints (Student 403, Admin 200)
        for ep in (
            "/api/v1/admin/reports",
            "/api/v1/admin/handovers",
            "/api/v1/admin/users",
            "/api/v1/admin/disciplinary-actions",
            "/api/v1/admin/disciplinary-appeals",
        ):
            assert client.get(ep, headers={"Authorization": f"Bearer {stu_token}"}).status_code == 403
            assert client.get(ep, headers={"Authorization": f"Bearer {aa_token}"}).status_code == 200

        # 2. Super Admin campus CRUD (Campus Admin gets 403)
        assert (
            client.post(
                "/api/v1/super-admin/campuses",
                headers={"Authorization": f"Bearer {aa_token}"},
                json={"code": f"RW-{uid[:4]}", "name": "Blocked Campus", "city": "Rwamagana"},
            ).status_code
            == 403
        )
        new_campus_res = client.post(
            "/api/v1/super-admin/campuses",
            headers={"Authorization": f"Bearer {sa_token}"},
            json={"code": f"NY-{uid[:4]}", "name": "Nyanza Campus", "city": "Nyanza"},
        )
        assert new_campus_res.status_code == 201
        other_campus_id = new_campus_res.json()["id"]
        patch_campus = client.patch(
            f"/api/v1/super-admin/campuses/{other_campus_id}",
            headers={"Authorization": f"Bearer {sa_token}"},
            json={"is_active": False},
        )
        assert patch_campus.status_code == 200
        assert patch_campus.json()["is_active"] is False

        # 3. Super Admin admin-assignment grant/revoke + cross-campus 403
        assign_res = client.post(
            "/api/v1/super-admin/admin-assignments",
            headers={"Authorization": f"Bearer {sa_token}"},
            json={"admin_user_id": str(admin_b.id), "campus_id": other_campus_id, "notes": "Temp coverage"},
        )
        assert assign_res.status_code == 201
        assign_id = assign_res.json()["id"]
        revoke_assign = client.post(
            f"/api/v1/super-admin/admin-assignments/{assign_id}/revoke",
            headers={"Authorization": f"Bearer {sa_token}"},
        )
        assert revoke_assign.status_code == 200
        assert revoke_assign.json()["status"] == "revoked"

        # 4. Custodian & temporary custody authorization + cross-campus 403
        assert (
            client.post(
                "/api/v1/admin/custodian-assignments",
                headers={"Authorization": f"Bearer {aa_token}"},
                json={"user_id": str(staff_user.id), "campus_id": other_campus_id},
            ).status_code
            == 403
        )
        cust_assign = client.post(
            "/api/v1/admin/custodian-assignments",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={
                "user_id": str(staff_user.id),
                "campus_id": str(campus_id),
                "exchange_point_id": str(exchange_point_id),
            },
        )
        assert cust_assign.status_code == 201
        now = datetime.now(UTC)
        temp_auth = client.post(
            "/api/v1/admin/temporary-custody-authorizations",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={
                "staff_user_id": str(staff_user.id),
                "campus_id": str(campus_id),
                "exchange_point_id": str(exchange_point_id),
                "effective_start_at": now.isoformat(),
                "expires_at": (now + timedelta(days=2)).isoformat(),
                "grant_reason": "Weekend coverage",
            },
        )
        assert temp_auth.status_code == 201
        temp_auth_id = temp_auth.json()["id"]
        rev_temp = client.post(
            f"/api/v1/admin/temporary-custody-authorizations/{temp_auth_id}/revoke",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={"reason": "Coverage ended"},
        )
        assert rev_temp.status_code == 200
        assert rev_temp.json()["status"] == "revoked"

        # 5. Report (by staff) -> Custody intake -> Overdue inventory check -> Claim (by student) -> Reject -> Appeal
        rep_res = client.post(
            "/api/v1/reports",
            headers={"Authorization": f"Bearer {staff_token}"},
            json={
                "campus_id": str(campus_id),
                "report_type": "found",
                "category_id": str(category_id),
                "title": f"Gov Test Wallet {uid}",
                "description": "Black leather wallet found near library",
                "approximate_location": "Library",
                "event_date": "2026-12-20",
            },
        )
        assert rep_res.status_code == 201
        report_id = rep_res.json()["id"]

        intake_res = client.post(
            "/api/v1/custody/intake",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={
                "report_id": report_id,
                "exchange_point_id": str(exchange_point_id),
                "physical_receiver_mode": "self",
                "storage_location": "Shelf B2",
                "intake_condition": "Good condition",
            },
        )
        assert intake_res.status_code == 201
        custody_id = intake_res.json()["id"]

        with SessionLocal() as db:
            rec = db.execute(select(CustodyRecord).where(CustodyRecord.id == uuid.UUID(custody_id))).scalar_one()
            rec.retention_due_at = datetime.now(UTC) - timedelta(days=1)
            db.commit()

        overdue_list = client.get("/api/v1/custody?overdue_only=true", headers={"Authorization": f"Bearer {aa_token}"})
        assert overdue_list.status_code == 200
        assert any(r["id"] == custody_id and r["is_overdue"] is True for r in overdue_list.json())

        # Claim -> Reject by Admin A -> Appeal -> Admin A blocked (403) -> Admin B overturns (200)
        claim_res = client.post(
            f"/api/v1/reports/{report_id}/claims",
            headers={"Authorization": f"Bearer {stu_token}"},
            json={"evidence": [{"evidence_type": "description", "description": "Contains student ID inside"}]},
        )
        assert claim_res.status_code == 201
        claim_id = claim_res.json()["id"]

        # Deactivation blocked while active claim exists
        blocked_deact = client.post(
            "/api/v1/users/me/deactivate",
            headers={"Authorization": f"Bearer {stu_token}"},
            json={"current_password": "Pass123!"},
        )
        assert blocked_deact.status_code == 409

        dec_res = client.post(
            f"/api/v1/claims/{claim_id}/decide",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={"decision": "rejected", "reason": "Insufficient details"},
        )
        assert dec_res.status_code == 200

        appeal_res = client.post(
            f"/api/v1/claims/{claim_id}/appeal",
            headers={"Authorization": f"Bearer {stu_token}"},
            json={"reason": "I can provide exact card numbers inside."},
        )
        assert appeal_res.status_code == 201
        appeal_id = appeal_res.json()["id"]

        appeals_q = client.get("/api/v1/admin/claim-appeals", headers={"Authorization": f"Bearer {ab_token}"})
        assert appeals_q.status_code == 200
        assert any(a["id"] == appeal_id for a in appeals_q.json()["items"])

        # Same admin A cannot decide appeal (independent review required)
        same_admin_appeal = client.post(
            f"/api/v1/admin/claim-appeals/{appeal_id}/decide",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={"decision": "upheld", "decision_notes": "Self review attempt"},
        )
        assert same_admin_appeal.status_code == 403

        indep_appeal = client.post(
            f"/api/v1/admin/claim-appeals/{appeal_id}/decide",
            headers={"Authorization": f"Bearer {ab_token}"},
            json={"decision": "overturned", "decision_notes": "Reopen for secondary evidence check"},
        )
        assert indep_appeal.status_code == 200
        assert indep_appeal.json()["status"] == "overturned"

        # Close claim so student can test deactivation without claim obligation
        client.post(
            f"/api/v1/claims/{claim_id}/decide",
            headers={"Authorization": f"Bearer {ab_token}"},
            json={"decision": "rejected", "reason": "Closed after verification"},
        )

        # 6. Disciplinary action + appeal routed to original issuing Admin A
        disc_res = client.post(
            f"/api/v1/admin/users/{student.id}/discipline",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={"campus_id": str(campus_id), "action_type": "warning", "reason": "Misleading claim note"},
        )
        assert disc_res.status_code == 201
        disc_id = disc_res.json()["id"]

        disc_appeal = client.post(
            "/api/v1/users/me/disciplinary-appeals",
            headers={"Authorization": f"Bearer {stu_token}"},
            json={"disciplinary_action_id": disc_id, "reason": "It was an honest typo"},
        )
        assert disc_appeal.status_code == 201
        disc_appeal_id = disc_appeal.json()["id"]

        # Admin B (not issuer) gets 403; original issuer Admin A succeeds
        assert (
            client.post(
                f"/api/v1/admin/disciplinary-appeals/{disc_appeal_id}/decide",
                headers={"Authorization": f"Bearer {ab_token}"},
                json={"decision": "upheld", "decision_notes": "Not issuer"},
            ).status_code
            == 403
        )
        orig_decide = client.post(
            f"/api/v1/admin/disciplinary-appeals/{disc_appeal_id}/decide",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={"decision": "overturned", "decision_notes": "Accepted explanation"},
        )
        assert orig_decide.status_code == 200

        # 7. Account Deactivation: wrong password -> 401, valid -> 200, cancel -> 200
        assert (
            client.post(
                "/api/v1/users/me/deactivate",
                headers={"Authorization": f"Bearer {stu_token}"},
                json={"current_password": "WrongPassword!"},
            ).status_code
            == 401
        )
        deact_ok = client.post(
            "/api/v1/users/me/deactivate",
            headers={"Authorization": f"Bearer {stu_token}"},
            json={"current_password": "Pass123!"},
        )
        assert deact_ok.status_code == 200
        assert deact_ok.json()["account_status"] == "deactivation_pending"

        cancel_ok = client.post(
            "/api/v1/users/me/deactivate/cancel",
            headers={"Authorization": f"Bearer {stu_token}"},
        )
        assert cancel_ok.status_code == 200
        assert cancel_ok.json()["account_status"] == "active"

        # Re-request deactivation, place legal hold -> finalize blocked -> release hold -> finalize deletes user
        assert (
            client.post(
                "/api/v1/users/me/deactivate",
                headers={"Authorization": f"Bearer {stu_token}"},
                json={"current_password": "Pass123!"},
            ).status_code
            == 200
        )

        hold_res = client.post(
            "/api/v1/admin/legal-holds",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={
                "campus_id": str(campus_id),
                "scope_targets": [
                    {
                        "data_category": "account_auth",
                        "entity_type": "user",
                        "entity_id": str(student.id),
                        "expansion_mode": "exact_only",
                    }
                ],
                "reason": "Pending institutional audit",
                "authority": "UNILAK Legal Office",
                "scope_description": "Preserve student account during review",
            },
        )
        assert hold_res.status_code == 201
        hold_id = hold_res.json()["id"]

        # Simulate expired 7-day grace period and run finalization worker handler under legal hold
        with SessionLocal() as db:
            u_row = db.execute(select(User).where(User.id == student.id)).scalar_one()
            u_row.deactivation_effective_at = datetime.now(UTC) - timedelta(minutes=5)
            db.commit()

            job_row = db.execute(
                select(BackgroundJob)
                .where(BackgroundJob.job_type == "deactivation_finalize")
                .order_by(BackgroundJob.created_at.desc())
                .limit(1)
            ).scalar_one()
            claimed = ClaimedJob(
                id=job_row.id,
                job_type=job_row.job_type,
                idempotency_key=job_row.idempotency_key,
                payload={"user_id": str(student.id)},
                status="processing",
                attempts=1,
                max_attempts=job_row.max_attempts,
                lease_token=uuid.uuid4(),
                lease_expires_at=datetime.now(UTC) + timedelta(minutes=5),
                locked_by="test-worker",
            )
            handle_deactivation_finalize_job(db, claimed)
            db.commit()
            assert db.execute(select(User).where(User.id == student.id)).scalar_one_or_none() is not None

        # Release legal hold and finalize again -> user permanently deleted, audit log preserved
        rel_hold = client.post(
            f"/api/v1/admin/legal-holds/{hold_id}/release",
            headers={"Authorization": f"Bearer {aa_token}"},
            json={"release_reason": "Audit concluded"},
        )
        assert rel_hold.status_code == 200
        assert rel_hold.json()["status"] == "released"

        with SessionLocal() as db:
            handle_deactivation_finalize_job(db, claimed)
            db.commit()
            assert db.execute(select(User).where(User.id == student.id)).scalar_one_or_none() is None
            final_audit = db.execute(
                select(AuditLog).where(
                    AuditLog.entity_id == student.id,
                    AuditLog.action == "ACCOUNT_DEACTIVATION_FINALIZED",
                )
            ).scalar_one_or_none()
            assert final_audit is not None

        # Verify Super Admin campus delete/cleanup does not break audit logs
        assert (
            db.execute(select(Campus).where(Campus.id == uuid.UUID(other_campus_id))).scalar_one_or_none()
            is not None
        )
