"""Application configuration with startup validation and secret protection."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Typed environment settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file=(REPO_ROOT / ".env", REPO_ROOT / ".env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    INSTITUTION_NAME: str = "University of Lay Adventists of Kigali"
    INSTITUTION_SHORT_NAME: str = "UNILAK"
    CAMPUS_NAME: str = "UNILAK Kigali Campus"

    ENVIRONMENT: Literal["development", "staging", "production"] = "development"
    LOG_LEVEL: str = "INFO"

    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8000
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:5174"

    # Neon PostgreSQL (pooled runtime + unpooled migration connection)
    DATABASE_URL: str | None = Field(default=None)
    DATABASE_URL_UNPOOLED: str | None = Field(default=None)
    DIRECT_DATABASE_URL: str | None = Field(default=None)
    TEST_DATABASE_URL: str | None = Field(default=None)

    # Durable Outbox
    OUTBOX_LEASE_SECONDS: int = 300

    # Neon Additional Provisioned Service Boundaries (optional until integrated)
    NEON_AUTH_BASE_URL: str | None = Field(default=None)
    NEON_AI_GATEWAY_BASE_URL: str | None = Field(default=None)
    NEON_AI_GATEWAY_TOKEN: str | None = Field(default=None)
    NEON_REALTIME_URL: str | None = Field(default=None)
    NEON_REALTIME_SECRET: str | None = Field(default=None)

    # JWT
    JWT_SECRET_KEY: str = Field(default="dev-only-insecure-placeholder-change-me")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Cloudinary & Resend (placeholders in M3 Phase A)
    CLOUDINARY_CLOUD_NAME: str | None = None
    CLOUDINARY_API_KEY: str | None = None
    CLOUDINARY_API_SECRET: str | None = None
    RESEND_API_KEY: str | None = None
    RESEND_FROM_EMAIL: str = "noreply@ifind.unilak.ac.rw"

    @staticmethod
    def _normalize_psycopg_url(url: str | None) -> str | None:
        """Ensure standard postgresql:// or postgres:// URLs use the psycopg (v3) SQLAlchemy driver."""
        if not url:
            return url
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url.removeprefix("postgresql://")
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url.removeprefix("postgres://")
        return url

    @property
    def pooled_database_url(self) -> str | None:
        """Return normalized pooled runtime database URL."""
        return self._normalize_psycopg_url(self.DATABASE_URL)

    @property
    def unpooled_database_url(self) -> str | None:
        """Return normalized DATABASE_URL_UNPOOLED or legacy DIRECT_DATABASE_URL fallback."""
        return self._normalize_psycopg_url(self.DATABASE_URL_UNPOOLED or self.DIRECT_DATABASE_URL)

    @property
    def test_database_url(self) -> str | None:
        """Return normalized dedicated TEST_DATABASE_URL for isolated integration tests."""
        return self._normalize_psycopg_url(self.TEST_DATABASE_URL)

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_non_dev_secrets(self) -> Settings:
        if not self.INSTITUTION_NAME.strip() or not self.CAMPUS_NAME.strip():
            raise ValueError("INSTITUTION_NAME and CAMPUS_NAME must be non-empty.")
        if self.ENVIRONMENT in {"staging", "production"}:
            if (
                not self.JWT_SECRET_KEY
                or self.JWT_SECRET_KEY == "dev-only-insecure-placeholder-change-me"
                or len(self.JWT_SECRET_KEY) < 32
            ):
                raise ValueError("JWT_SECRET_KEY must be at least 32 characters in staging/production.")
            if not self.DATABASE_URL or not self.unpooled_database_url:
                raise ValueError("DATABASE_URL and DATABASE_URL_UNPOOLED are required in staging/production.")
        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached validated Settings instance."""
    return Settings()
