"""Idempotent institutional reference-data seed (provisional/configurable where UNILAK policy is pending)."""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.campus import Campus, ExchangePoint
from app.models.identity import Role
from app.models.reporting import Category

ROLE_DEFINITIONS: tuple[tuple[int, str, str], ...] = (
    (1, "student", "University student account"),
    (2, "staff", "University staff account"),
    (3, "admin", "Campus-scoped administrator"),
    (4, "super_admin", "Institution-wide super administrator"),
)

DEFAULT_CATEGORIES: tuple[dict[str, object], ...] = (
    {
        "name_en": "Electronics & Accessories",
        "name_rw": "Ibikoresho by'ikoranabuhanga",
        "name_fr": "Électronique et accessoires",
        "risk_level": "high",
        "default_retention_days": None,
    },
    {
        "name_en": "ID & Academic Cards",
        "name_rw": "Amakarita y'ishuri n'indangamuntu",
        "name_fr": "Cartes d'identité et académiques",
        "risk_level": "restricted",
        "default_retention_days": None,
    },
    {
        "name_en": "Books & Documents",
        "name_rw": "Ibitabo n'inyandiko",
        "name_fr": "Livres et documents",
        "risk_level": "low",
        "default_retention_days": None,
    },
    {
        "name_en": "Keys & Access Cards",
        "name_rw": "Imfunguzo n'amakarita y'urwinjiriro",
        "name_fr": "Clés et badges d'accès",
        "risk_level": "high",
        "default_retention_days": None,
    },
    {
        "name_en": "Bags & Personal Items",
        "name_rw": "Ibikapu n'ibikoresho bwite",
        "name_fr": "Sacs et effets personnels",
        "risk_level": "medium",
        "default_retention_days": None,
    },
    {
        "name_en": "Other",
        "name_rw": "Ibindi",
        "name_fr": "Autres",
        "risk_level": "medium",
        "default_retention_days": None,
    },
)


def seed_reference_data(db: Session) -> dict[str, uuid.UUID]:
    """Idempotently seed roles, UNILAK Kigali Campus, central exchange point, and categories."""
    for role_id, name, desc in ROLE_DEFINITIONS:
        existing_role = db.execute(select(Role).where(Role.name == name)).scalar_one_or_none()
        if existing_role is None:
            db.add(Role(id=role_id, name=name, description=desc))

    campus = db.execute(select(Campus).where(Campus.code == "UNILAK-KIGALI")).scalar_one_or_none()
    if campus is None:
        campus = Campus(
            code="UNILAK-KIGALI",
            name="UNILAK Kigali Campus",
            city="Kigali",
            is_active=True,
        )
        db.add(campus)
        db.flush()

    exchange_point = db.execute(
        select(ExchangePoint).where(
            ExchangePoint.campus_id == campus.id,
            ExchangePoint.point_type == "official_central",
            ExchangePoint.status == "active",
        )
    ).scalar_one_or_none()
    if exchange_point is None:
        exchange_point = ExchangePoint(
            campus_id=campus.id,
            point_type="official_central",
            name="UNILAK Kigali Central Exchange Point",
            building_location="Main Administration Block — Student Affairs Desk (Provisional)",
            operating_hours_note="Normal UNILAK working hours (configurable pending OD-003)",
            after_hours_facility_note="Controlled-access after-hours deposit; collections next working day",
            status="active",
        )
        db.add(exchange_point)

    for cat_data in DEFAULT_CATEGORIES:
        existing_cat = db.execute(
            select(Category).where(Category.name_en == cat_data["name_en"])
        ).scalar_one_or_none()
        if existing_cat is None:
            db.add(Category(**cat_data, is_active=True))

    db.flush()
    return {"campus_id": campus.id}
