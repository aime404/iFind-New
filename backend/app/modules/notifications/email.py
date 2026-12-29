"""Resend transactional email adapter (Email only — no SMS)."""

import logging
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger("ifind.email")


def send_resend_email(
    *,
    to_email: str,
    subject: str,
    html_body: str,
    idempotency_key: str | None = None,
) -> dict[str, Any]:
    """Send transactional email via Resend REST API; no-op with warning if key is placeholder."""
    settings = get_settings()
    api_key = settings.RESEND_API_KEY
    if not api_key or api_key.startswith("re_your_"):
        logger.info("resend_skipped_unconfigured to=%s subject=%s", to_email, subject)
        return {"status": "skipped_unconfigured", "to": to_email}

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key

    response = httpx.post(
        "https://api.resend.com/emails",
        headers=headers,
        json={
            "from": settings.RESEND_FROM_EMAIL,
            "to": [to_email],
            "subject": subject,
            "html": html_body,
        },
        timeout=15.0,
    )
    response.raise_for_status()
    return response.json()
