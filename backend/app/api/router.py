"""Top-level API v1 router."""

from fastapi import APIRouter

from app.api.v1.health import v1_health_router
from app.api.v1.system import system_router

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(v1_health_router)
api_v1_router.include_router(system_router)
