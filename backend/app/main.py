"""FastAPI application entry point for iFind modular monolith."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_v1_router
from app.api.v1.health import root_health_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.database.session import dispose_engine, get_engine
from app.middleware import RequestIDMiddleware


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize logging/pooled engine on startup and dispose cleanly on shutdown."""
    settings = get_settings()
    logger = configure_logging(settings.LOG_LEVEL)
    get_engine()
    logger.info(
        "ifind_backend_starting institution=%s campus=%s env=%s",
        settings.INSTITUTION_SHORT_NAME,
        settings.CAMPUS_NAME,
        settings.ENVIRONMENT,
    )
    yield
    dispose_engine()
    logger.info("ifind_backend_stopping")


def create_app() -> FastAPI:
    """Construct and configure the FastAPI modular monolith application."""
    settings = get_settings()
    app = FastAPI(
        title="iFind API",
        description="UNILAK Campus Lost & Found Management and Recovery System",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(RequestIDMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)
    app.include_router(root_health_router)
    app.include_router(api_v1_router)
    return app


app = create_app()
