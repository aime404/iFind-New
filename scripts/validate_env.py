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
        f"db_configured={bool(settings.DATABASE_URL)} "
        f"direct_db_configured={bool(settings.DIRECT_DATABASE_URL)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
