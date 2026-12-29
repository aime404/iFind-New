"""Versioned API v1 router registry."""

from fastapi import APIRouter

from app.api.v1.health import v1_health_router
from app.api.v1.reference import reference_router
from app.api.v1.system import system_router
from app.modules.auth.router import auth_router
from app.modules.campus_admin.router import campus_admin_router
from app.modules.claims.router import claims_router
from app.modules.custody.router import custody_router
from app.modules.institutional_verification.router import verification_router
from app.modules.matching.router import matching_router
from app.modules.messaging.router import messaging_router
from app.modules.notifications.router import notifications_router
from app.modules.reports.router import reports_router
from app.modules.users.router import users_router

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(v1_health_router)
api_v1_router.include_router(system_router)
api_v1_router.include_router(reference_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(users_router)
api_v1_router.include_router(verification_router)
api_v1_router.include_router(reports_router)
api_v1_router.include_router(matching_router)
api_v1_router.include_router(claims_router)
api_v1_router.include_router(custody_router)
api_v1_router.include_router(notifications_router)
api_v1_router.include_router(messaging_router)
api_v1_router.include_router(campus_admin_router)
