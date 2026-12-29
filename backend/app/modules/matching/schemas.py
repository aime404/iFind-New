"""Pydantic v2 schemas for advisory smart matching suggestions."""

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel


class MatchSuggestionOut(BaseModel):
    id: uuid.UUID
    lost_report_id: uuid.UUID
    found_report_id: uuid.UUID
    matched_report_id: uuid.UUID
    matched_report_title: str
    matched_report_type: str
    matched_approximate_location: str
    similarity_score: float
    contextual_score: float
    combined_score: float
    algorithm_version: str
    matching_signals: dict[str, Any]
    status: str
    advisory_only: bool = True
    created_at: datetime
