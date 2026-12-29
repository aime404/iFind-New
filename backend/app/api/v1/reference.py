"""Read-only institutional reference endpoints (campuses and categories)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import get_db_session

reference_router = APIRouter(tags=["Reference Data"])


class CampusOut(BaseModel):
    id: uuid.UUID
    code: str
    name: str
    city: str
    is_active: bool


class CategoryOut(BaseModel):
    id: uuid.UUID
    name_en: str
    name_rw: str
    name_fr: str
    risk_level: str
    is_active: bool


@reference_router.get("/campuses", response_model=list[CampusOut])
def list_campuses(db: Annotated[Session, Depends(get_db_session)]) -> list[CampusOut]:
    """List active UNILAK campuses."""
    from app.models.campus import Campus

    rows = db.execute(select(Campus).where(Campus.is_active.is_(True)).order_by(Campus.name.asc())).scalars().all()
    return [CampusOut(id=r.id, code=r.code, name=r.name, city=r.city, is_active=r.is_active) for r in rows]


@reference_router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Annotated[Session, Depends(get_db_session)]) -> list[CategoryOut]:
    """List active item categories with trilingual labels."""
    from app.models.reporting import Category

    rows = (
        db.execute(select(Category).where(Category.is_active.is_(True)).order_by(Category.name_en.asc()))
        .scalars()
        .all()
    )
    return [
        CategoryOut(
            id=r.id,
            name_en=r.name_en,
            name_rw=r.name_rw,
            name_fr=r.name_fr,
            risk_level=r.risk_level,
            is_active=r.is_active,
        )
        for r in rows
    ]
