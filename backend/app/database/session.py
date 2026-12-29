"""SQLAlchemy 2.0 Neon PostgreSQL engine lifecycle, Unit-of-Work, and connectivity checks."""

from collections.abc import Generator
from functools import lru_cache
from types import TracebackType

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.core.errors import AppError, ConflictError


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


@lru_cache(maxsize=1)
def get_engine() -> Engine | None:
    """Return process-scoped cached pooled Engine."""
    return build_engine()


def dispose_engine() -> None:
    """Dispose cached pooled Engine cleanly on application shutdown."""
    engine = get_engine()
    if engine is not None:
        engine.dispose()
    get_engine.cache_clear()


class UnitOfWork:
    """Explicit transaction boundary ensuring commits complete before returning HTTP responses."""

    def __init__(self, session: Session) -> None:
        self.session = session
        self._committed = False

    def __enter__(self) -> UnitOfWork:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc_val: BaseException | None,
        exc_tb: TracebackType | None,
    ) -> None:
        if exc_type is not None or not self._committed:
            self.session.rollback()
        self.session.close()

    def flush(self) -> None:
        """Flush pending ORM changes without committing the transaction."""
        try:
            self.session.flush()
        except IntegrityError as exc:
            self.session.rollback()
            raise ConflictError("Database integrity constraint violated.") from exc
        except SQLAlchemyError as exc:
            self.session.rollback()
            raise AppError("Database operation failed.", status_code=500, error_code="DATABASE_ERROR") from exc

    def commit(self) -> None:
        """Commit the active transaction before any 2xx HTTP response is returned."""
        try:
            self.session.commit()
            self._committed = True
        except IntegrityError as exc:
            self.session.rollback()
            raise ConflictError("Database integrity constraint violated.") from exc
        except SQLAlchemyError as exc:
            self.session.rollback()
            raise AppError("Database commit failed.", status_code=500, error_code="DATABASE_COMMIT_ERROR") from exc

    def rollback(self) -> None:
        """Explicitly roll back the active transaction."""
        self.session.rollback()
        self._committed = False


def create_session_factory(engine: Engine | None = None) -> sessionmaker[Session]:
    """Create a SQLAlchemy 2.0 sessionmaker bound to the given or cached Engine."""
    target = engine or get_engine()
    if target is None:
        raise RuntimeError("DATABASE_URL is not configured.")
    return sessionmaker(bind=target, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session]:
    """Yield a transactional database session; caller/UnitOfWork owns commit."""
    session = create_session_factory()()
    try:
        yield session
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


def check_db_connectivity(database_url: str | None = None) -> tuple[bool, str]:
    """Verify live database connectivity without exposing credentials."""
    settings = get_settings()
    url = settings._normalize_psycopg_url(database_url) if database_url is not None else settings.pooled_database_url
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
