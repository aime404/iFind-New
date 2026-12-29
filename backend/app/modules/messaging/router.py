"""Private messaging, blocking, moderation, and WebSocket ticket endpoints."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.dependencies import (
    get_actor_campus_scope,
    get_current_user,
    get_db_session,
    get_pagination_params,
    get_uow,
)
from app.core.errors import AppError, ForbiddenError
from app.core.scope import CampusScopeContext
from app.database.session import UnitOfWork, create_session_factory
from app.models.identity import User
from app.modules.messaging.schemas import (
    ConversationOut,
    DecideMessageReportRequest,
    MessageOut,
    MessageReportOut,
    ReportMessageRequest,
    SendMessageRequest,
    StartConversationRequest,
    WsTicketOut,
)
from app.modules.messaging.service import MessagingService
from app.schemas.common import PaginatedResponse, PaginationParams
from app.websocket import ws_manager

messaging_router = APIRouter(tags=["Messaging & Moderation"])


@messaging_router.post("/conversations", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
def start_or_get_conversation(
    payload: StartConversationRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> ConversationOut:
    res = MessagingService.get_or_create_conversation(
        uow.session,
        current_user=current_user,
        scope=scope,
        payload=payload,
    )
    uow.commit()
    return res


@messaging_router.get("/conversations", response_model=list[ConversationOut])
def list_my_conversations(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[ConversationOut]:
    return MessagingService.list_my_conversations(db, current_user=current_user)


@messaging_router.get("/conversations/{conversation_id}/messages", response_model=PaginatedResponse[MessageOut])
def list_conversation_messages(
    conversation_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    pagination: Annotated[PaginationParams, Depends(get_pagination_params)],
    db: Annotated[Session, Depends(get_db_session)],
) -> PaginatedResponse[MessageOut]:
    return MessagingService.list_messages(
        db,
        current_user=current_user,
        conversation_id=conversation_id,
        pagination=pagination,
    )


@messaging_router.post(
    "/conversations/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
)
async def send_conversation_message(
    conversation_id: uuid.UUID,
    payload: SendMessageRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> MessageOut:
    res = MessagingService.send_message(
        uow.session,
        current_user=current_user,
        conversation_id=conversation_id,
        payload=payload,
    )
    uow.commit()
    await ws_manager.broadcast(conversation_id, {"type": "message", "data": res.model_dump(mode="json")})
    return res


@messaging_router.post("/conversations/{conversation_id}/read", response_model=dict[str, int])
def mark_conversation_read(
    conversation_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> dict[str, int]:
    count = MessagingService.mark_conversation_read(
        uow.session,
        current_user=current_user,
        conversation_id=conversation_id,
    )
    uow.commit()
    return {"marked_read": count}


@messaging_router.post("/users/{target_user_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def block_user(
    target_user_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> None:
    MessagingService.block_user(uow.session, current_user=current_user, target_user_id=target_user_id)
    uow.commit()


@messaging_router.delete("/users/{target_user_id}/block", status_code=status.HTTP_204_NO_CONTENT)
def unblock_user(
    target_user_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> None:
    MessagingService.unblock_user(uow.session, current_user=current_user, target_user_id=target_user_id)
    uow.commit()


@messaging_router.post(
    "/messages/{message_id}/report",
    response_model=MessageReportOut,
    status_code=status.HTTP_201_CREATED,
)
def report_message(
    message_id: uuid.UUID,
    payload: ReportMessageRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> MessageReportOut:
    res = MessagingService.report_message(
        uow.session,
        current_user=current_user,
        message_id=message_id,
        reason=payload.reason,
    )
    uow.commit()
    return res


@messaging_router.get("/admin/message-reports", response_model=list[MessageReportOut])
def list_reported_messages(
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    db: Annotated[Session, Depends(get_db_session)],
) -> list[MessageReportOut]:
    return MessagingService.list_reported_messages(db, scope=scope)


@messaging_router.post("/admin/message-reports/{report_id}/decide", response_model=MessageReportOut)
def decide_reported_message(
    report_id: uuid.UUID,
    payload: DecideMessageReportRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    scope: Annotated[CampusScopeContext, Depends(get_actor_campus_scope)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
) -> MessageReportOut:
    res = MessagingService.decide_message_report(
        uow.session,
        admin_user=current_user,
        scope=scope,
        report_id=report_id,
        payload=payload,
    )
    uow.commit()
    return res


@messaging_router.post("/conversations/{conversation_id}/ws-ticket", response_model=WsTicketOut)
def issue_ws_ticket(
    conversation_id: uuid.UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    uow: Annotated[UnitOfWork, Depends(get_uow)],
    origin: Annotated[str | None, Header()] = None,
) -> WsTicketOut:
    settings = get_settings()
    if origin and origin not in settings.cors_origin_list:
        raise ForbiddenError("Origin is not allowed.")
    res = MessagingService.issue_ws_ticket(
        uow.session,
        current_user=current_user,
        conversation_id=conversation_id,
        origin=origin or settings.cors_origin_list[0],
    )
    uow.commit()
    return res


@messaging_router.websocket("/ws/conversations/{conversation_id}")
async def conversation_websocket(
    websocket: WebSocket,
    conversation_id: uuid.UUID,
    ticket: Annotated[str, Query()],
) -> None:
    settings = get_settings()
    origin = websocket.headers.get("origin")
    if origin and origin not in settings.cors_origin_list:
        await websocket.close(code=4403)
        return

    session_factory = create_session_factory()
    try:
        with UnitOfWork(session_factory()) as uow:
            user = MessagingService.consume_ws_ticket(
                uow.session,
                raw_ticket=ticket,
                conversation_id=conversation_id,
            )
            uow.commit()
    except AppError:
        await websocket.close(code=4401)
        return

    await ws_manager.connect(conversation_id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            body = str(data.get("body", "")).strip()
            if not body:
                continue
            with UnitOfWork(session_factory()) as msg_uow:
                saved = MessagingService.send_message(
                    msg_uow.session,
                    current_user=user,
                    conversation_id=conversation_id,
                    payload=SendMessageRequest(body=body),
                )
                msg_uow.commit()
            await ws_manager.broadcast(
                conversation_id,
                {"type": "message", "data": saved.model_dump(mode="json")},
            )
    except WebSocketDisconnect:
        ws_manager.disconnect(conversation_id, websocket)
    except Exception:
        ws_manager.disconnect(conversation_id, websocket)
