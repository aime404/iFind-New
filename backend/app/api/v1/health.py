"""Liveness, readiness, and versioned API health endpoints."""

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.config import get_settings
from app.database.session import check_db_connectivity

root_health_router = APIRouter(tags=["Health & Readiness"])
v1_health_router = APIRouter(tags=["API v1 Health"])


class HealthStatus(BaseModel):
    status: str
    service: str
    institution: str
    campus: str
    environment: str
    api_version: str


class ReadinessStatus(BaseModel):
    status: str
    database: str
    environment: str


@root_health_router.get("/health", response_model=HealthStatus)
def liveness_check() -> HealthStatus:
    """Liveness probe: confirms FastAPI process is running."""
    settings = get_settings()
    return HealthStatus(
        status="ok",
        service="ifind-backend",
        institution=settings.INSTITUTION_SHORT_NAME,
        campus=settings.CAMPUS_NAME,
        environment=settings.ENVIRONMENT,
        api_version="v1",
    )


@root_health_router.get("/ready", response_model=ReadinessStatus)
def readiness_check() -> JSONResponse:
    """Readiness probe: verifies real database connectivity; returns 503 if unavailable."""
    settings = get_settings()
    ok, db_detail = check_db_connectivity(settings.pooled_database_url)
    payload = ReadinessStatus(
        status="ready" if ok else "not_ready",
        database=db_detail,
        environment=settings.ENVIRONMENT,
    )
    code = status.HTTP_200_OK if ok else status.HTTP_503_SERVICE_UNAVAILABLE
    return JSONResponse(status_code=code, content=payload.model_dump())


@v1_health_router.get("/health", response_model=HealthStatus)
def api_v1_health() -> HealthStatus:
    """Versioned API v1 health endpoint."""
    return liveness_check()
