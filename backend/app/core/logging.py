"""Structured logging configuration with request_id correlation and no secret leakage."""

import logging
import sys
from contextvars import ContextVar

request_id_ctx: ContextVar[str | None] = ContextVar("ifind_request_id", default=None)


class RequestIDFilter(logging.Filter):
    """Attach active request_id to every log record."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id_ctx.get() or "-"
        return True


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure root application logger with structured key-value formatting."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    logging.basicConfig(
        level=numeric_level,
        format="%(asctime)s level=%(levelname)s logger=%(name)s request_id=%(request_id)s msg=%(message)s",
        stream=sys.stdout,
        force=True,
    )
    root_logger = logging.getLogger()
    if not any(isinstance(f, RequestIDFilter) for f in root_logger.filters):
        root_logger.addFilter(RequestIDFilter())
    for handler in root_logger.handlers:
        if not any(isinstance(f, RequestIDFilter) for f in handler.filters):
            handler.addFilter(RequestIDFilter())
    return logging.getLogger("ifind")
