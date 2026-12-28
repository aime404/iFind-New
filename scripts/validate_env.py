"""Validate iFind configuration without exposing secret values."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.core.config import get_settings  # noqa: E402


def main() -> int:
    settings = get_settings()
    print(
        f"Config valid: institution={settings.INSTITUTION_SHORT_NAME} "
        f"campus={settings.CAMPUS_NAME} env={settings.ENVIRONMENT} "
        f"db_configured={bool(settings.pooled_database_url)} "
        f"unpooled_db_configured={bool(settings.unpooled_database_url)} "
        f"neon_auth_configured={bool(settings.NEON_AUTH_BASE_URL)} "
        f"neon_ai_gateway_configured={bool(settings.NEON_AI_GATEWAY_BASE_URL and settings.NEON_AI_GATEWAY_TOKEN)} "
        f"neon_realtime_configured={bool(settings.NEON_REALTIME_URL and settings.NEON_REALTIME_SECRET)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
