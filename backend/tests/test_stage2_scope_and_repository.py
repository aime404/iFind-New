"""Stage 2 tests: pagination, CampusScopeContext, and BaseCampusScopedRepository cross-campus isolation."""

import uuid
from typing import Annotated

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from app.core.dependencies import get_pagination_params
from app.core.errors import ForbiddenError, NotFoundError
from app.core.scope import CampusScopeContext
from app.models.campus import Campus, ExchangePoint
from app.repositories import BaseCampusScopedRepository
from app.schemas.common import PaginatedResponse, PaginationParams
from tests.test_outbox_lease_concurrency import _verify_test_database_identity, require_isolated_test_db_url


class _ExchangePointRepo(BaseCampusScopedRepository[ExchangePoint]):
    model = ExchangePoint


def test_pagination_params_and_response() -> None:
    p = PaginationParams(limit=10, offset=0)
    page1 = PaginatedResponse[int].create(items=[1, 2, 3], total=15, pagination=p)
    assert page1.has_next is True
    assert page1.total == 15

    p_last = PaginationParams(limit=10, offset=10)
    page2 = PaginatedResponse[int].create(items=[11, 12, 13, 14, 15], total=15, pagination=p_last)
    assert page2.has_next is False

    with pytest.raises(ValidationError):
        PaginationParams(limit=0, offset=0)
    with pytest.raises(ValidationError):
        PaginationParams(limit=101, offset=0)
    with pytest.raises(ValidationError):
        PaginationParams(limit=10, offset=-1)


def test_pagination_dependency_in_fastapi() -> None:
    app = FastAPI()

    @app.get("/items")
    def items(pagination: Annotated[PaginationParams, Depends(get_pagination_params)]) -> dict[str, int]:
        return {"limit": pagination.limit, "offset": pagination.offset}

    client = TestClient(app)
    r = client.get("/items?limit=25&offset=50")
    assert r.status_code == 200
    assert r.json() == {"limit": 25, "offset": 50}
    assert client.get("/items?limit=200").status_code == 422


def test_campus_scope_context_fail_closed_and_tamper_resistance() -> None:
    c1, c2, c3 = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    actor = uuid.uuid4()

    # Role escalation / forgery attempts
    for role in ("student", "staff", "admin"):
        with pytest.raises(ForbiddenError, match="super_admin"):
            CampusScopeContext(
                actor_id=actor,
                role=role,
                allowed_campus_ids=frozenset({c1}),
                institution_wide=True,
            )
        with pytest.raises(ForbiddenError, match="No campus scope"):
            CampusScopeContext(
                actor_id=actor,
                role=role,
                allowed_campus_ids=frozenset(),
                institution_wide=False,
            )

    with pytest.raises(ForbiddenError, match="Invalid actor role"):
        CampusScopeContext(
            actor_id=actor,
            role="SUPER_ADMIN",  # type: ignore[arg-type]
            allowed_campus_ids=frozenset({c1}),
            institution_wide=False,
        )

    with pytest.raises(ForbiddenError, match="exactly one primary campus"):
        CampusScopeContext(
            actor_id=actor,
            role="student",
            allowed_campus_ids=frozenset({c1, c2}),
            institution_wide=False,
        )

    with pytest.raises(ForbiddenError, match="attributable actor_id"):
        CampusScopeContext(
            actor_id=None,
            role="super_admin",
            allowed_campus_ids=frozenset(),
            institution_wide=True,
        )

    # Mutable-set tampering cannot expand campus permissions
    mutable_campuses = {c1}
    tamper_test_scope = CampusScopeContext(
        actor_id=actor,
        role="admin",
        allowed_campus_ids=mutable_campuses,  # type: ignore[arg-type]
        institution_wide=False,
    )
    mutable_campuses.add(c2)
    assert isinstance(tamper_test_scope.allowed_campus_ids, frozenset)
    assert tamper_test_scope.allowed_campus_ids == frozenset({c1})
    with pytest.raises(ForbiddenError, match="Cross-campus"):
        tamper_test_scope.assert_campus_access(c2)

    # Multi-campus Admin assignments
    admin_scope = CampusScopeContext.for_admin_campuses(actor_id=actor, campus_ids={c1, c2})
    admin_scope.assert_campus_access(c1)
    admin_scope.assert_campus_access(c2)
    with pytest.raises(ForbiddenError, match="Cross-campus"):
        admin_scope.assert_campus_access(c3)

    sa_scope = CampusScopeContext.for_super_admin(actor_id=actor)
    sa_scope.assert_campus_access(c3)
    with pytest.raises(ForbiddenError, match="Campus identifier is required"):
        sa_scope.assert_campus_access(None)


@pytest.mark.postgres_integration
def test_campus_scoped_repository_enforces_isolation_and_cross_campus_negative_paths() -> None:
    test_url = require_isolated_test_db_url()
    engine = create_engine(test_url, pool_pre_ping=True)
    _verify_test_database_identity(engine)

    suffix = uuid.uuid4().hex[:8]
    created_codes = (f"CA-{suffix}", f"CB-{suffix}", f"CC-{suffix}")

    conn = engine.connect()
    outer_tx = conn.begin()
    db = Session(bind=conn, join_transaction_mode="create_savepoint")
    try:
        campus_a = Campus(code=created_codes[0], name="Campus A", city="Kigali", is_active=True)
        campus_b = Campus(code=created_codes[1], name="Campus B", city="Huye", is_active=True)
        campus_c = Campus(code=created_codes[2], name="Campus C", city="Musanze", is_active=True)
        db.add_all([campus_a, campus_b, campus_c])
        db.flush()

        ep_a = ExchangePoint(
            campus_id=campus_a.id,
            point_type="official_central",
            name="Point A",
            building_location="Admin Block A",
            status="active",
        )
        ep_b = ExchangePoint(
            campus_id=campus_b.id,
            point_type="official_central",
            name="Point B",
            building_location="Admin Block B",
            status="active",
        )
        db.add_all([ep_a, ep_b])
        db.flush()

        actor_id = uuid.uuid4()
        scope_a = CampusScopeContext.for_single_campus(actor_id=actor_id, role="student", campus_id=campus_a.id)
        repo_a = _ExchangePointRepo(db, scope_a)

        # Positive: Campus A sees only Campus A
        items_a, total_a = repo_a.list_paginated(PaginationParams(limit=20, offset=0))
        assert total_a == 1
        assert [i.id for i in items_a] == [ep_a.id]
        assert repo_a.get_by_id(ep_a.id) is not None

        # Negative: Cross-campus reads fail closed without leaking existence
        assert repo_a.get_by_id(ep_b.id) is None
        with pytest.raises(NotFoundError):
            repo_a.get_by_id_or_raise(ep_b.id)
        with pytest.raises(ForbiddenError, match="Cross-campus"):
            repo_a.get_by_id(ep_b.id, campus_id=campus_b.id)
        with pytest.raises(ForbiddenError, match="Cross-campus"):
            repo_a.list_paginated(PaginationParams(), campus_id=campus_b.id)

        # Negative: Cross-campus create, update, and delete fail closed
        ep_b_new = ExchangePoint(
            campus_id=campus_b.id,
            point_type="official_central",
            name="Illegal Point",
            building_location="Block X",
            status="active",
        )
        with pytest.raises(ForbiddenError, match="Cross-campus"):
            repo_a.add_for_campus(ep_b_new)
        with pytest.raises(ForbiddenError, match="Campus identifier is required"):
            repo_a.add_for_campus(
                ExchangePoint(
                    campus_id=None,  # type: ignore[arg-type]
                    point_type="official_central",
                    name="Null Campus",
                    building_location="Block Y",
                    status="active",
                )
            )
        ep_a.campus_id = campus_b.id
        with pytest.raises(ForbiddenError, match="Cross-campus"):
            repo_a.update_for_campus(ep_a)
        ep_a.campus_id = campus_a.id
        with pytest.raises(ForbiddenError, match="Cross-campus"):
            repo_a.delete_for_campus(ep_b)

        # Multi-campus Admin sees A & B, denied on C
        admin_ab = CampusScopeContext.for_admin_campuses(actor_id=actor_id, campus_ids={campus_a.id, campus_b.id})
        repo_ab = _ExchangePointRepo(db, admin_ab)
        items_ab, total_ab = repo_ab.list_paginated(PaginationParams(limit=20, offset=0))
        assert total_ab == 2
        assert {i.id for i in items_ab} == {ep_a.id, ep_b.id}
        with pytest.raises(ForbiddenError, match="Cross-campus"):
            repo_ab.list_paginated(PaginationParams(), campus_id=campus_c.id)

        # Super Admin institution-wide scope sees across campuses
        sa_scope = CampusScopeContext.for_super_admin(actor_id=actor_id)
        repo_sa = _ExchangePointRepo(db, sa_scope)
        items_sa, total_sa = repo_sa.list_paginated(PaginationParams(limit=50, offset=0))
        assert total_sa >= 2
        assert {ep_a.id, ep_b.id}.issubset({i.id for i in items_sa})
    finally:
        db.close()
        outer_tx.rollback()
        conn.close()

    # Verify rollback cleaned up all created test rows from isolated test DB
    with engine.connect() as verify_conn:
        remaining = verify_conn.execute(
            text("SELECT count(*) FROM campuses WHERE code = ANY(:codes)"),
            {"codes": list(created_codes)},
        ).scalar_one()
        assert remaining == 0
    engine.dispose()
