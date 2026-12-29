"""End-to-end tests for private messaging, blocking, reporting, WS tickets, and notifications."""

import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.background import OutboxWorker
from app.core.security import create_access_token, hash_password
from app.database.seed import seed_reference_data
from app.database.session import get_db
from app.main import create_app
from app.models.identity import User, UserIdentifier
from app.modules.notifications.handlers import handle_notification_email_job
from app.modules.notifications.service import NotificationService
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


@pytest.fixture(scope="module")
def msg_notif_engine():
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True, pool_size=4, max_overflow=2)
    _verify_test_database_identity(engine)
    try:
        yield engine
    finally:
        engine.dispose()


def _mk_user(db, *, role_id: int, campus_id: uuid.UUID, name: str, email: str, eligibility: str) -> User:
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
def test_messaging_ws_tickets_blocking_and_notifications(msg_notif_engine, monkeypatch: pytest.MonkeyPatch) -> None:
    SessionLocal = sessionmaker(
        bind=msg_notif_engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    with SessionLocal() as db:
        seed_info = seed_reference_data(db)
        db.commit()
    campus_id = seed_info["campus_id"]

    # Ensure WS handler uses the isolated test SessionLocal too
    monkeypatch.setattr("app.modules.messaging.router.create_session_factory", lambda: SessionLocal)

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
            roles = {name: rid for rid, name in db.execute(text("SELECT id, name FROM roles")).all()}
            user_a = _mk_user(
                db,
                role_id=roles["student"],
                campus_id=campus_id,
                name="Alice",
                email=f"alice.{suffix}@example.com",
                eligibility="verified_eligible",
            )
            user_b = _mk_user(
                db,
                role_id=roles["student"],
                campus_id=campus_id,
                name="Bob",
                email=f"bob.{suffix}@example.com",
                eligibility="verified_eligible",
            )
            outsider = _mk_user(
                db,
                role_id=roles["student"],
                campus_id=campus_id,
                name="Eve",
                email=f"eve.{suffix}@example.com",
                eligibility="verified_eligible",
            )
            unverified = _mk_user(
                db,
                role_id=roles["student"],
                campus_id=campus_id,
                name="Unver",
                email=f"unver.{suffix}@example.com",
                eligibility="pending_eligibility",
            )
            admin = _mk_user(
                db,
                role_id=roles["admin"],
                campus_id=campus_id,
                name="Admin",
                email=f"admin.msg.{suffix}@unilak.ac.rw",
                eligibility="verified_eligible",
            )
            user_ids.extend([user_a.id, user_b.id, outsider.id, unverified.id, admin.id])
            db.commit()

        def _h(u: User, role: str = "student") -> dict[str, str]:
            return {"Authorization": f"Bearer {create_access_token(user_id=u.id, role=role, campus_id=campus_id)}"}

        ha, hb, he, hu, hadmin = _h(user_a), _h(user_b), _h(outsider), _h(unverified), _h(admin, "admin")
        cat_id = client.get("/api/v1/categories").json()[0]["id"]

        r_rep = client.post(
            "/api/v1/reports",
            headers=ha,
            json={
                "campus_id": str(campus_id),
                "report_type": "found",
                "category_id": cat_id,
                "title": f"Found Keys {suffix}",
                "description": "Found a set of dormitory keys near block A.",
                "approximate_location": "Block A",
                "event_date": datetime.now(UTC).isoformat(),
            },
        )
        assert r_rep.status_code == 201
        rep_id = r_rep.json()["id"]
        report_ids.append(uuid.UUID(rep_id))

        # Unverified user blocked from messaging
        assert (
            client.post(
                "/api/v1/conversations",
                headers=hu,
                json={"report_id": rep_id, "other_user_id": str(user_a.id)},
            ).status_code
            == 403
        )

        # Alice starts conversation with Bob
        r_conv = client.post(
            "/api/v1/conversations",
            headers=ha,
            json={"report_id": rep_id, "other_user_id": str(user_b.id)},
        )
        assert r_conv.status_code == 201
        conv_id = r_conv.json()["id"]

        # Alice sends REST message -> Bob gets unread_count=1 and persistent notification
        r_msg = client.post(
            f"/api/v1/conversations/{conv_id}/messages",
            headers=ha,
            json={"body": "Hello Bob, is this your key?"},
        )
        assert r_msg.status_code == 201
        msg_id = r_msg.json()["id"]

        # Outsider Eve blocked from reading/sending/ticketing
        assert client.get(f"/api/v1/conversations/{conv_id}/messages", headers=he).status_code == 403
        assert (
            client.post(
                f"/api/v1/conversations/{conv_id}/messages",
                headers=he,
                json={"body": "Snooping"},
            ).status_code
            == 403
        )
        assert client.post(f"/api/v1/conversations/{conv_id}/ws-ticket", headers=he).status_code == 403

        # Bob checks unread conversation & notifications
        convs_b = client.get("/api/v1/conversations", headers=hb).json()
        assert convs_b[0]["unread_count"] == 1
        assert client.get("/api/v1/notifications/unread-count", headers=hb).json()["unread_count"] >= 1
        assert client.post(f"/api/v1/conversations/{conv_id}/read", headers=hb).json()["marked_read"] == 1
        assert client.post("/api/v1/notifications/read-all", headers=hb).status_code == 200

        # Mandatory notification cannot be opted out
        assert (
            client.patch(
                "/api/v1/notifications/preferences",
                headers=hb,
                json={"in_app_enabled": False, "email_enabled": False},
            ).status_code
            == 200
        )
        with SessionLocal() as db:
            mand = NotificationService.notify_user(
                db,
                user_id=user_b.id,
                event_type="security_alert",
                title="Mandatory Security Alert",
                body="Security test",
                is_mandatory=True,
            )
            db.commit()
            assert mand is not None

        worker = OutboxWorker(
            SessionLocal,
            worker_id=f"notif-worker-{suffix}",
            handlers={"notification_email": handle_notification_email_job},
        )
        worker.run_once(batch_size=10, lease_seconds=60)

        # WebSocket ticket: disallowed Origin rejected; valid ticket connects & prevents replay
        assert (
            client.post(
                f"/api/v1/conversations/{conv_id}/ws-ticket",
                headers={**ha, "Origin": "https://evil.example.com"},
            ).status_code
            == 403
        )
        r_tick = client.post(
            f"/api/v1/conversations/{conv_id}/ws-ticket",
            headers={**ha, "Origin": "http://localhost:5173"},
        )
        assert r_tick.status_code == 200
        ws_ticket = r_tick.json()["ticket"]

        with client.websocket_connect(
            f"/api/v1/ws/conversations/{conv_id}?ticket={ws_ticket}",
            headers={"origin": "http://localhost:5173"},
        ) as ws:
            ws.send_json({"body": "Real-time WS message"})
            evt = ws.receive_json()
            assert evt["type"] == "message"
            assert evt["data"]["body"] == "Real-time WS message"

        # Replaying same single-use ticket fails
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(
                f"/api/v1/ws/conversations/{conv_id}?ticket={ws_ticket}",
                headers={"origin": "http://localhost:5173"},
            ):
                pass

        # Bob reports message -> Admin moderates
        r_mrep = client.post(
            f"/api/v1/messages/{msg_id}/report",
            headers=hb,
            json={"reason": "Suspicious request"},
        )
        assert r_mrep.status_code == 201
        mrep_id = r_mrep.json()["id"]
        assert any(r["id"] == mrep_id for r in client.get("/api/v1/admin/message-reports", headers=hadmin).json())
        assert (
            client.post(
                f"/api/v1/admin/message-reports/{mrep_id}/decide",
                headers=hadmin,
                json={"status": "action_taken"},
            ).json()["moderation_status"]
            == "action_taken"
        )

        # Bob blocks Alice -> Alice blocked from sending & ticketing
        assert client.post(f"/api/v1/users/{user_a.id}/block", headers=hb).status_code == 204
        assert (
            client.post(
                f"/api/v1/conversations/{conv_id}/messages",
                headers=ha,
                json={"body": "After block"},
            ).status_code
            == 403
        )
        assert client.post(f"/api/v1/conversations/{conv_id}/ws-ticket", headers=ha).status_code == 403
    finally:
        app.dependency_overrides.clear()
        with SessionLocal() as cleanup_db:
            if report_ids:
                cleanup_db.execute(text("DELETE FROM conversations WHERE report_id = ANY(:ids)"), {"ids": report_ids})
                cleanup_db.execute(
                    text("DELETE FROM background_jobs WHERE payload->>'report_id' = ANY(:sids)"),
                    {"sids": [str(rid) for rid in report_ids]},
                )
                cleanup_db.execute(text("DELETE FROM reports WHERE id = ANY(:ids)"), {"ids": report_ids})
            if user_ids:
                cleanup_db.execute(
                    text(
                        "DELETE FROM background_jobs WHERE payload->>'delivery_id' IN "
                        "(SELECT id::text FROM notification_deliveries WHERE notification_id IN "
                        "(SELECT id FROM notifications WHERE user_id = ANY(:uids)))"
                    ),
                    {"uids": user_ids},
                )
                cleanup_db.execute(
                    text("DELETE FROM audit_logs WHERE actor_id = ANY(:uids) OR entity_id = ANY(:uids)"),
                    {"uids": user_ids},
                )
                cleanup_db.execute(text("DELETE FROM users WHERE id = ANY(:uids)"), {"uids": user_ids})
            cleanup_db.commit()
