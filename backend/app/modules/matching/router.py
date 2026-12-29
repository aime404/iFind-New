"""Advisory smart matching REST endpoints (/api/v1/reports/{id}/matches)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_db_session, get_optional_current_user
from app.models.identity import User
from app.modules.matching.schemas import MatchSuggestionOut
from app.modules.matching.service import MatchingService
from app.modules.reports.router import _scope_for_public_or_user

matching_router = APIRouter(tags=["Smart Matching"])


@matching_router.get("/reports/{report_id}/matches", response_model=list[MatchSuggestionOut])
def get_report_matches(
    report_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db_session)],
    current_user: Annotated[User | None, Depends(get_optional_current_user)],
    campus_id: Annotated[uuid.UUID | None, Query()] = None,
) -> list[MatchSuggestionOut]:
    scope = _scope_for_public_or_user(db, current_user, campus_id)
    return MatchingService.list_matches_for_report(db, scope=scope, report_id=report_id)
