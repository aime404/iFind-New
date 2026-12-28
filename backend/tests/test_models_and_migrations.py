"""Milestone 3 Phase A tests for SQLAlchemy 2.0 models, constraints, Alembic, and boundaries."""

from pathlib import Path

import pytest
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import DateTime
from sqlalchemy.dialects.postgresql import UUID as PG_UUID

from alembic import command
from app.core.config import Settings
from app.main import create_app
from app.models import Base, CustodyRecord, Report

EXPECTED_TABLES = {
    "admin_campus_assignments",
    "audit_logs",
    "background_jobs",
    "campuses",
    "categories",
    "claim_appeals",
    "claim_decisions",
    "claim_evidence",
    "claims",
    "conversations",
    "custodian_assignments",
    "custody_receiver_pins",
    "custody_records",
    "custody_transfers",
    "disciplinary_actions",
    "disciplinary_appeals",
    "email_verification_tokens",
    "exchange_point_transitions",
    "exchange_points",
    "handover_confirmations",
    "handovers",
    "institutional_verification_applications",
    "legal_hold_scope_targets",
    "legal_holds",
    "match_suggestions",
    "message_reports",
    "messages",
    "notification_deliveries",
    "notification_preferences",
    "notifications",
    "report_images",
    "reports",
    "roles",
    "temporary_custody_authorizations",
    "user_blocks",
    "user_identifiers",
    "user_sessions",
    "users",
    "verification_records",
    "ws_connection_tickets",
}


def test_all_approved_tables_registered() -> None:
    assert EXPECTED_TABLES.issubset(set(Base.metadata.tables.keys()))
    assert len(Base.metadata.tables) == 40


def test_uuid_and_utc_timestamp_conventions() -> None:
    for table_name in ("campuses", "users", "reports", "claims", "custody_records", "handovers"):
        table = Base.metadata.tables[table_name]
        assert isinstance(table.c.id.type, PG_UUID)
    assert isinstance(Base.metadata.tables["users"].c.created_at.type, DateTime)
    assert Base.metadata.tables["users"].c.created_at.type.timezone is True


def test_listing_and_custody_statuses_remain_distinct() -> None:
    assert "listing_status" in Report.__table__.c
    assert "custody_status" not in Report.__table__.c
    assert "custody_status" in CustodyRecord.__table__.c
    assert "listing_status" not in CustodyRecord.__table__.c


def test_critical_indexes_and_check_constraints_present() -> None:
    all_indexes = {idx.name for t in Base.metadata.tables.values() for idx in t.indexes}
    all_checks = {
        c.name for t in Base.metadata.tables.values() for c in t.constraints if c.name and c.name.startswith("ck_")
    }
    assert {
        "uq_one_active_official_exchange_point_per_campus",
        "uq_one_primary_identifier_per_type",
        "uq_active_admin_campus",
        "uq_active_custodian_scope",
        "uq_one_approved_claim_per_report",
        "uq_one_active_pin_per_custody",
        "ix_background_jobs_pending_schedule",
    }.issubset(all_indexes)
    assert {
        "ck_handovers_distinct_participants",
        "ck_handovers_receipt_only_when_completed",
        "ck_handover_confirmation_pathway_role",
        "ck_conversations_canonical_pair",
        "ck_notif_channel_no_sms",
    }.issubset(all_checks)


def test_unpooled_database_url_resolution() -> None:
    s1 = Settings(_env_file=None, DATABASE_URL_UNPOOLED="postgresql+psycopg://u:p@h/db")
    assert s1.unpooled_database_url == "postgresql+psycopg://u:p@h/db"
    s2 = Settings(_env_file=None, DIRECT_DATABASE_URL="postgresql+psycopg://u:p@h/legacy")
    assert s2.unpooled_database_url == "postgresql+psycopg://u:p@h/legacy"
    s3 = Settings(_env_file=None, DATABASE_URL="postgresql://u:p@h/pool", DATABASE_URL_UNPOOLED="postgresql://u:p@h/direct")
    assert s3.pooled_database_url == "postgresql+psycopg://u:p@h/pool"
    assert s3.unpooled_database_url == "postgresql+psycopg://u:p@h/direct"


def test_system_boundaries_endpoint_exposes_no_secrets() -> None:
    client = TestClient(create_app())
    res = client.get("/api/v1/system/boundaries")
    assert res.status_code == 200
    body = res.json()
    assert body["institution"] == "UNILAK"
    names = {svc["name"] for svc in body["services"]}
    assert {
        "neon_postgres_pooled",
        "neon_postgres_unpooled",
        "neon_auth",
        "neon_ai_gateway",
        "neon_realtime",
    } == names


def test_alembic_offline_sql_generation(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "postgresql+psycopg://user:pass@localhost:5432/ifind")
    from app.core.config import get_settings

    get_settings.cache_clear()
    try:
        out_sql = tmp_path / "offline.sql"
        cfg = Config(str(Path(__file__).resolve().parent.parent / "alembic.ini"))
        cfg.set_main_option("script_location", str(Path(__file__).resolve().parent.parent / "alembic"))
        with out_sql.open("w", encoding="utf-8") as fh:
            cfg.output_buffer = fh
            command.upgrade(cfg, "head", sql=True)
        sql_text = out_sql.read_text(encoding="utf-8")
        assert "CREATE TABLE custody_records" in sql_text
        assert "CREATE TABLE handover_confirmations" in sql_text
        assert "CREATE TABLE legal_hold_scope_targets" in sql_text
    finally:
        get_settings.cache_clear()
