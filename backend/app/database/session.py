"""SQLAlchemy 2.0 Neon PostgreSQL engine, session factory, and connectivity check."""

from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


def build_engine(database_url: str | None = None) -> Engine | None:
    """Build SQLAlchemy 2.0 engine configured for Neon pooled runtime connections."""
    settings = get_settings()
    url = settings._normalize_psycopg_url(database_url) if database_url else settings.pooled_database_url
    if not url:
        return None
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=5,
    )


def get_db() -> Generator[Session]:
    """Yield a transactional database session."""
    engine = build_engine()
    if engine is None:
        raise RuntimeError("DATABASE_URL is not configured.")
    session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


def check_db_connectivity(database_url: str | None = None) -> tuple[bool, str]:
    """Verify live database connectivity without exposing credentials."""
    url = database_url if database_url is not None else get_settings().DATABASE_URL
    if not url:
        return False, "DATABASE_URL is not configured"
    engine: Engine | None = None
    try:
        engine = build_engine(url)
        assert engine is not None
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, "connected"
    except SQLAlchemyError:
        return False, "database connection failed"
    finally:
        if engine is not None:
            engine.dispose()
