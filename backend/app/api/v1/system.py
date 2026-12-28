"""Non-secret system and Neon service boundary status endpoint."""

import sys

from fastapi import APIRouter

from app.core.config import get_settings
from app.schemas.common import ServiceBoundaryStatus, SystemBoundariesResponse

system_router = APIRouter(prefix="/system", tags=["System Boundaries"])


@system_router.get("/boundaries", response_model=SystemBoundariesResponse)
def get_system_boundaries() -> SystemBoundariesResponse:
    """Report non-secret configuration presence for provisioned Neon & external boundaries."""
    s = get_settings()
    return SystemBoundariesResponse(
        institution=s.INSTITUTION_SHORT_NAME,
        campus=s.CAMPUS_NAME,
        environment=s.ENVIRONMENT,
        python_version=f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
        services=[
            ServiceBoundaryStatus(
                name="neon_postgres_pooled",
                configured=bool(s.DATABASE_URL),
                role="primary_runtime_db",
            ),
            ServiceBoundaryStatus(
                name="neon_postgres_unpooled",
                configured=bool(s.unpooled_database_url),
                role="alembic_migrations",
            ),
            ServiceBoundaryStatus(
                name="neon_auth",
                configured=bool(s.NEON_AUTH_BASE_URL),
                role="deferred_to_milestone_4",
            ),
            ServiceBoundaryStatus(
                name="neon_ai_gateway",
                configured=bool(s.NEON_AI_GATEWAY_BASE_URL and s.NEON_AI_GATEWAY_TOKEN),
                role="auxiliary_boundary_only_tfidf_preserved",
            ),
            ServiceBoundaryStatus(
                name="neon_realtime",
                configured=bool(s.NEON_REALTIME_URL and s.NEON_REALTIME_SECRET),
                role="evaluated_fastapi_websockets_preserved",
            ),
        ],
    )
