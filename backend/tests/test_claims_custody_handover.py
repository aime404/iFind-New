"""End-to-end tests for Claims, Evidence Isolation, Custody PIN Intake, and Pathway A/B Handovers."""

import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.core.security import create_access_token, hash_password
from app.database.seed import seed_reference_data
from app.database.session import get_db
from app.main import create_app
from app.models.governance import CustodianAssignment
from app.models.identity import User, UserIdentifier
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


@pytest.fixture(scope="module")
def claims_custody_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


def _create_user(db, *, role_id: int, campus_id: uuid.UUID, name: str, email: str, eligibility: str) -> User:
    u = User(
        primary_campus_id=campus_id,
        role_id=role_id,
        full_name=name,
        password_hash=hash_password("Pass123!"),
        account_status="active",
        eligibility_status=eligibility,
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
def test_claims_custody_pin_and_both_handover_pathways(claims_custody_engine) -> None:
    SessionLocal = sessionmaker(
        bind=claims_custody_engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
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
    user_ids: list[uuid.UUID] = []
    report_ids: list[uuid.UUID] = []

    try:
        with SessionLocal() as db:
            role_map = {
                name: rid
                for rid, name in db.execute(text("SELECT id, name FROM roles")).all()
            }
            ep_id = db.execute(
                text(
                    "SELECT id FROM exchange_points WHERE campus_id = :cid "
                    "AND point_type = 'official_central' AND status = 'active'"
                ),
                {"cid": campus_id},
            ).scalar_one()

            finder = _create_user(
                db,
                role_id=role_map["student"],
                campus_id=campus_id,
                name="Finder",
                email=f"finder.{suffix}@example.com",
                eligibility="verified_eligible",
            )
            owner = _create_user(
                db,
                role_id=role_map["student"],
                campus_id=campus_id,
                name="Owner",
                email=f"owner.{suffix}@example.com",
                eligibility="verified_eligible",
            )
            rival = _create_user(
                db,
                role_id=role_map["student"],
                campus_id=campus_id,
                name="Rival",
                email=f"rival.{suffix}@example.com",
                eligibility="verified_eligible",
            )
            unverified = _create_user(
                db,
                role_id=role_map["student"],
                campus_id=campus_id,
                name="Unverified",
                email=f"unver.{suffix}@example.com",
                eligibility="pending_eligibility",
            )
            custodian = _create_user(
                db,
                role_id=role_map["staff"],
                campus_id=campus_id,
                name="Custodian",
                email=f"cust.{suffix}@unilak.ac.rw",
                eligibility="verified_eligible",
            )
            receiver_staff = _create_user(
                db,
                role_id=role_map["staff"],
                campus_id=campus_id,
                name="Receiver Staff",
                email=f"recv.{suffix}@unilak.ac.rw",
                eligibility="verified_eligible",
            )
            admin = _create_user(
                db,
                role_id=role_map["admin"],
                campus_id=campus_id,
                name="Campus Admin",
                email=f"admin.{suffix}@unilak.ac.rw",
                eligibility="verified_eligible",
            )
            user_ids.extend([finder.id, owner.id, rival.id, unverified.id, custodian.id, receiver_staff.id, admin.id])

            db.add(
                CustodianAssignment(
                    user_id=custodian.id,
                    campus_id=campus_id,
                    exchange_point_id=ep_id,
                    granted_by=admin.id,
                    status="active",
                )
            )
            db.commit()

        def _auth(uid: uuid.UUID, role: str) -> dict[str, str]:
            return {"Authorization": f"Bearer {create_access_token(user_id=uid, role=role, campus_id=campus_id)}"}

        tok = {
            "finder": _auth(finder.id, "student"),
            "owner": _auth(owner.id, "student"),
            "rival": _auth(rival.id, "student"),
            "unver": _auth(unverified.id, "student"),
            "cust": _auth(custodian.id, "staff"),
            "recv": _auth(receiver_staff.id, "staff"),
            "admin": _auth(admin.id, "admin"),
        }
        cat_id = client.get("/api/v1/categories").json()[0]["id"]

        # === PATHWAY A: Direct Finder-to-Owner Handover ===
        r_rep_a = client.post(
            "/api/v1/reports",
            headers=tok["finder"],
            json={
                "campus_id": str(campus_id),
                "report_type": "found",
                "category_id": cat_id,
                "title": f"Pathway A Notebook {suffix}",
                "description": "Found a blue hardcover notebook near lecture hall B.",
                "approximate_location": "Lecture Hall B",
                "event_date": datetime.now(UTC).isoformat(),
            },
        )
        assert r_rep_a.status_code == 201
        rep_a_id = uuid.UUID(r_rep_a.json()["id"])
        report_ids.append(rep_a_id)

        # Unverified user blocked from claiming
        assert (
            client.post(
                f"/api/v1/reports/{rep_a_id}/claims",
                headers=tok["unver"],
                json={"evidence": [{"evidence_type": "description", "description": "My notebook"}]},
            ).status_code
            == 403
        )

        # Owner & Rival submit competing claims
        r_c1 = client.post(
            f"/api/v1/reports/{rep_a_id}/claims",
            headers=tok["owner"],
            json={"evidence": [{"evidence_type": "hidden_feature", "description": "Name written inside back cover"}]},
        )
        assert r_c1.status_code == 201
        c1_id = r_c1.json()["id"]

        r_c2 = client.post(
            f"/api/v1/reports/{rep_a_id}/claims",
            headers=tok["rival"],
            json={"evidence": [{"evidence_type": "description", "description": "Blue cover"}]},
        )
        assert r_c2.status_code == 201
        c2_id = r_c2.json()["id"]

        # Custodian is blocked from viewing private evidence and deciding claims
        assert client.get(f"/api/v1/claims/{c1_id}", headers=tok["cust"]).status_code == 403
        assert (
            client.post(
                f"/api/v1/claims/{c1_id}/decide",
                headers=tok["cust"],
                json={"decision": "approved", "reason": "Unauthorized"},
            ).status_code
            == 403
        )

        # Admin approves Owner's claim -> Rival superseded, direct_handover created
        r_dec_a = client.post(
            f"/api/v1/claims/{c1_id}/decide",
            headers=tok["admin"],
            json={"decision": "approved", "reason": "Verified name inside cover"},
        )
        assert r_dec_a.status_code == 200
        ho_a_id = r_dec_a.json()["handover_id"]
        assert ho_a_id is not None
        assert client.get(f"/api/v1/claims/{c2_id}", headers=tok["admin"]).json()["status"] == "superseded"

        # Cross-actor handover confirmations rejected; independent release + receipt succeeds
        assert client.post(f"/api/v1/handovers/{ho_a_id}/confirm-release", headers=tok["owner"]).status_code == 403
        assert client.post(f"/api/v1/handovers/{ho_a_id}/confirm-receipt", headers=tok["finder"]).status_code == 403

        r_rel_a = client.post(f"/api/v1/handovers/{ho_a_id}/confirm-release", headers=tok["finder"])
        assert r_rel_a.status_code == 200
        assert r_rel_a.json()["status"] == "partially_confirmed"
        assert r_rel_a.json()["receipt_number"] is None

        r_rec_a = client.post(f"/api/v1/handovers/{ho_a_id}/confirm-receipt", headers=tok["owner"])
        assert r_rec_a.status_code == 200
        assert r_rec_a.json()["status"] == "completed"
        assert r_rec_a.json()["receipt_number"].startswith("RCPT-")

        # === PATHWAY B: Custody Intake with Receiver PIN + Custodian Handover ===
        r_rep_b = client.post(
            "/api/v1/reports",
            headers=tok["finder"],
            json={
                "campus_id": str(campus_id),
                "report_type": "found",
                "category_id": cat_id,
                "title": f"Pathway B Laptop {suffix}",
                "description": "Found a silver laptop in Lab 2.",
                "approximate_location": "Computer Lab 2",
                "event_date": datetime.now(UTC).isoformat(),
            },
        )
        assert r_rep_b.status_code == 201
        rep_b_id = uuid.UUID(r_rep_b.json()["id"])
        report_ids.append(rep_b_id)

        r_intake = client.post(
            "/api/v1/custody/intake",
            headers=tok["cust"],
            json={
                "report_id": str(rep_b_id),
                "exchange_point_id": str(ep_id),
                "physical_receiver_mode": "handoff_pin",
                "physically_received_by_staff_id": str(receiver_staff.id),
                "storage_location": "Locker B-12",
                "intake_condition": "Good condition, no visible scratches",
            },
        )
        assert r_intake.status_code == 201
        custody_id = r_intake.json()["id"]
        assert r_intake.json()["receiver_acknowledgement_status"] == "pending_acknowledgement"
        assert "pin" not in r_intake.json()
        assert "handoff_pin" not in r_intake.json()

        with SessionLocal() as db:
            pin_val = db.execute(
                text(
                    "SELECT payload->>'pin' FROM background_jobs "
                    "WHERE job_type = 'custody_receiver_pin' AND payload->>'custody_record_id' = :cid"
                ),
                {"cid": custody_id},
            ).scalar_one()

        # Wrong caller blocked; wrong PIN rejected; named receiver + valid PIN succeeds
        assert (
            client.post(
                f"/api/v1/custody/{custody_id}/acknowledge-receipt",
                headers=tok["cust"],
                json={"method": "handoff_pin_verified", "handoff_pin": pin_val},
            ).status_code
            == 403
        )
        assert (
            client.post(
                f"/api/v1/custody/{custody_id}/acknowledge-receipt",
                headers=tok["recv"],
                json={"method": "handoff_pin_verified", "handoff_pin": "000000"},
            ).status_code
            == 422
        )
        r_ack = client.post(
            f"/api/v1/custody/{custody_id}/acknowledge-receipt",
            headers=tok["recv"],
            json={"method": "handoff_pin_verified", "handoff_pin": pin_val},
        )
        assert r_ack.status_code == 200
        assert r_ack.json()["receiver_acknowledgement_status"] == "acknowledged"

        # Owner claims & Admin approves -> Pathway B handover
        c_b_id = client.post(
            f"/api/v1/reports/{rep_b_id}/claims",
            headers=tok["owner"],
            json={"evidence": [{"evidence_type": "serial_number", "description": "SN-998877"}]},
        ).json()["id"]
        ho_b_id = client.post(
            f"/api/v1/claims/{c_b_id}/decide",
            headers=tok["admin"],
            json={"decision": "approved", "reason": "Serial number verified"},
        ).json()["handover_id"]

        assert client.post(f"/api/v1/handovers/{ho_b_id}/confirm-release", headers=tok["cust"]).status_code == 200
        r_rec_b = client.post(f"/api/v1/handovers/{ho_b_id}/confirm-receipt", headers=tok["owner"])
        assert r_rec_b.status_code == 200
        assert r_rec_b.json()["pathway"] == "custodian_handover"
        assert r_rec_b.json()["status"] == "completed"
        assert r_rec_b.json()["receipt_number"].startswith("RCPT-")
    finally:
        app.dependency_overrides.clear()
        with SessionLocal() as cleanup_db:
            if report_ids:
                cleanup_db.execute(
                    text(
                        "DELETE FROM handover_confirmations "
                        "WHERE handover_id IN (SELECT id FROM handovers WHERE report_id = ANY(:ids))"
                    ),
                    {"ids": report_ids},
                )
                cleanup_db.execute(text("DELETE FROM handovers WHERE report_id = ANY(:ids)"), {"ids": report_ids})
                cleanup_db.execute(text("DELETE FROM custody_records WHERE report_id = ANY(:ids)"), {"ids": report_ids})
                cleanup_db.execute(
                    text(
                        "DELETE FROM claim_decisions "
                        "WHERE claim_id IN (SELECT id FROM claims WHERE report_id = ANY(:ids))"
                    ),
                    {"ids": report_ids},
                )
                cleanup_db.execute(text("DELETE FROM claims WHERE report_id = ANY(:ids)"), {"ids": report_ids})
                cleanup_db.execute(
                    text("DELETE FROM background_jobs WHERE payload->>'report_id' = ANY(:sids)"),
                    {"sids": [str(rid) for rid in report_ids]},
                )
                cleanup_db.execute(text("DELETE FROM reports WHERE id = ANY(:ids)"), {"ids": report_ids})
            if user_ids:
                cleanup_db.execute(
                    text("DELETE FROM background_jobs WHERE payload->>'target_staff_id' = ANY(:uids)"),
                    {"uids": [str(u) for u in user_ids]},
                )
                cleanup_db.execute(
                    text("DELETE FROM custodian_assignments WHERE user_id = ANY(:uids)"),
                    {"uids": user_ids},
                )
                cleanup_db.execute(
                    text("DELETE FROM audit_logs WHERE actor_id = ANY(:uids) OR entity_id = ANY(:uids)"),
                    {"uids": user_ids},
                )
                cleanup_db.execute(text("DELETE FROM users WHERE id = ANY(:uids)"), {"uids": user_ids})
            cleanup_db.commit()
