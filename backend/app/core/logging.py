"""Structured logging configuration without secret leakage."""

import logging
import sys


def configure_logging(level: str = "INFO") -> logging.Logger:
    """Configure root application logger with structured key-value formatting."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    logging.basicConfig(
        level=numeric_level,
        format="%(asctime)s level=%(levelname)s logger=%(name)s msg=%(message)s",
        stream=sys.stdout,
        force=True,
    )
    return logging.getLogger("ifind")
