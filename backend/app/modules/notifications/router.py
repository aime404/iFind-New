"""Notifications REST endpoints (/api/v1/notifications/*)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, get_db_session, get_pagination_params, get_uow
from app.database.session import UnitOfWork
from app.models.identity import User
from app.modules.notifications.schemas import (
    NotificationOut,
    NotificationPreferencesOut,
    UnreadCountOut,
    UpdateNotificationPreferencesRequest,
)
from app.modules.notifications.service import NotificationService
from app.schemas.common import PaginatedResponse, PaginationParams

notifications_router = APIRouter(prefix="/notifications", tags=["Notifications"])


@notifications_router.get("", response_model=PaginatedResponse[NotificationOut])
def list_notifications(
    current_user: Annotated[User, Depends(get_current_user)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
) -> PaginatedResponse[NotificationOut]:
    return NotificationService.list_notifications(db, user_id=current_user.id, pagination=pagination)


@notifications_router.get("/unread-count", response_model=UnreadCountOut)
def get_unread_count(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db_session)],
) -> UnreadCountOut:
    return UnreadCountOut(unread_count=NotificationService.unread_count(db, user_id=current_user.id))


@notifications_router.post("/{notification_id}/read", response_model=NotificationOut)
def mark_notification_read(
    notification_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> NotificationOut:
    res = NotificationService.mark_read(uow.session, user_id=current_user.id, notification_id=notification_id)
    uow.commit()
    return res


@notifications_router.post("/read-all", response_model=dict[str, int])
def mark_all_notifications_read(
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> dict[str, int]:
    updated = NotificationService.mark_all_read(uow.session, user_id=current_user.id)
    uow.commit()
    return {"marked_read": updated}


@notifications_router.get("/preferences", response_model=NotificationPreferencesOut)
def get_preferences(
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> NotificationPreferencesOut:
    res = NotificationService.get_preferences(uow.session, user_id=current_user.id)
    uow.commit()
    return res


@notifications_router.patch("/preferences", response_model=NotificationPreferencesOut)
def update_preferences(
    payload: UpdateNotificationPreferencesRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> NotificationPreferencesOut:
    res = NotificationService.update_preferences(uow.session, user_id=current_user.id, payload=payload)
    uow.commit()
    return res
