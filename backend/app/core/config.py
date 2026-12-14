"""Application configuration with startup validation and secret protection."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed environment settings loaded from environment variables or .env."""

    model_config = SettingsConfigDict(
        env_file="../.env",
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

    # Neon PostgreSQL (optional at startup in local dev so /health works and /ready reports 503)
    DATABASE_URL: str | None = Field(default=None)
    DIRECT_DATABASE_URL: str | None = Field(default=None)

    # JWT
    JWT_SECRET_KEY: str = Field(default="dev-only-insecure-placeholder-change-me")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Cloudinary & Resend (placeholders in M1)
    CLOUDINARY_CLOUD_NAME: str | None = None
    CLOUDINARY_API_KEY: str | None = None
    CLOUDINARY_API_SECRET: str | None = None
    RESEND_API_KEY: str | None = None
    RESEND_FROM_EMAIL: str = "noreply@ifind.unilak.ac.rw"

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
                raise ValueError(
                    "JWT_SECRET_KEY must be at least 32 characters in staging/production."
                )
            if not self.DATABASE_URL or not self.DIRECT_DATABASE_URL:
                raise ValueError(
                    "DATABASE_URL and DIRECT_DATABASE_URL are required in staging/production."
                )
        return self


@lru_cache
def get_settings() -> Settings:
    """Return cached validated Settings instance."""
    return Settings()
