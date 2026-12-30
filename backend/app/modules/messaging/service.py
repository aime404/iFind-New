"""Private 1-to-1 messaging, user blocking, message reporting, and WS ticket service."""

import secrets
import uuid
from datetime import timedelta

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.scope import CampusScopeContext
from app.core.security import hash_refresh_token
from app.database.base import utc_now
from app.models.communications import Conversation, Message, MessageReport, UserBlock, WsConnectionTicket
from app.models.identity import User
from app.modules.audit import AuditService
from app.modules.messaging.schemas import (
    ConversationOut,
    DecideMessageReportRequest,
    MessageOut,
    MessageReportOut,
    SendMessageRequest,
    StartConversationRequest,
    WsTicketOut,
)
from app.modules.notifications.service import NotificationService
from app.modules.reports.repository import ReportRepository
from app.schemas.common import PaginatedResponse, PaginationParams


def _is_blocked_between(db: Session, user_a: uuid.UUID, user_b: uuid.UUID) -> bool:
    row = db.execute(
        select(UserBlock.id).where(
            or_(
                (UserBlock.blocker_id == user_a) & (UserBlock.blocked_id == user_b),
                (UserBlock.blocker_id == user_b) & (UserBlock.blocked_id == user_a),
            )
        )
    ).scalar_one_or_none()
    return row is not None


def _require_participant(db: Session, conversation_id: uuid.UUID, user_id: uuid.UUID) -> Conversation:
    conv = db.execute(select(Conversation).where(Conversation.id == conversation_id)).scalar_one_or_none()
    if conv is None:
        raise NotFoundError("Conversation not found.")
    if user_id not in (conv.participant_low_id, conv.participant_high_id):
        raise ForbiddenError("Access to private conversation denied.")
    return conv


def _to_message_out(m: Message) -> MessageOut:
    return MessageOut(
        id=m.id,
        conversation_id=m.conversation_id,
        sender_id=m.sender_id,
        body=m.body,
        attachment_url=m.attachment_url,
        is_read=m.is_read,
        read_at=m.read_at,
        created_at=m.created_at,
    )


class MessagingService:
    """Participant-only 1-to-1 messaging, blocking, moderation, and single-use WS tickets."""

    @staticmethod
    def get_or_create_conversation(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        payload: StartConversationRequest,
    ) -> ConversationOut:
        if current_user.account_status != "active":
            raise ForbiddenError("Suspended or inactive accounts cannot start conversations.")
        if current_user.eligibility_status != "verified_eligible":
            raise ForbiddenError("Institutional verification is required before private messaging.")

        report = ReportRepository(db, scope).get_by_id_or_raise(payload.report_id)
        target_user_id = payload.other_user_id or report.reporter_id
        if target_user_id is None:
            raise NotFoundError("Target user is unavailable.")
        if target_user_id == current_user.id:
            raise ConflictError("Cannot start a conversation with yourself.")

        other_user = db.execute(select(User).where(User.id == target_user_id)).scalar_one_or_none()
        if other_user is None or other_user.account_status in ("deactivated", "terminated"):
            raise NotFoundError("Target user is unavailable.")
        if _is_blocked_between(db, current_user.id, other_user.id):
            raise ForbiddenError("Messaging is blocked between these users.")

        low_id, high_id = sorted((current_user.id, other_user.id))
        conv = db.execute(
            select(Conversation).where(
                Conversation.report_id == report.id,
                Conversation.participant_low_id == low_id,
                Conversation.participant_high_id == high_id,
            )
        ).scalar_one_or_none()
        if conv is None:
            conv = Conversation(
                campus_id=report.campus_id,
                report_id=report.id,
                participant_low_id=low_id,
                participant_high_id=high_id,
            )
            db.add(conv)
            db.flush()
            AuditService.record_event(
                db,
                action="CONVERSATION_CREATED",
                entity_type="conversation",
                entity_id=conv.id,
                campus_id=conv.campus_id,
                actor_id=current_user.id,
            )

        return MessagingService._to_conversation_out(db, conv, current_user.id, other_user.full_name)

    @staticmethod
    def _to_conversation_out(
        db: Session,
        conv: Conversation,
        viewer_id: uuid.UUID,
        other_name: str | None = None,
    ) -> ConversationOut:
        other_id = conv.participant_high_id if conv.participant_low_id == viewer_id else conv.participant_low_id
        if other_name is None:
            other_name = (
                db.execute(select(User.full_name).where(User.id == other_id)).scalar_one_or_none() or "User"
            )
        unread = int(
            db.execute(
                select(func.count())
                .select_from(Message)
                .where(
                    Message.conversation_id == conv.id,
                    Message.sender_id != viewer_id,
                    Message.is_read.is_(False),
                )
            ).scalar_one()
        )
        return ConversationOut(
            id=conv.id,
            campus_id=conv.campus_id,
            report_id=conv.report_id,
            participant_low_id=conv.participant_low_id,
            participant_high_id=conv.participant_high_id,
            other_participant_id=other_id,
            other_participant_name=other_name,
            unread_count=unread,
            last_message_at=conv.last_message_at,
            created_at=conv.created_at,
        )

    @classmethod
    def list_my_conversations(cls, db: Session, *, current_user: User) -> list[ConversationOut]:
        rows = (
            db.execute(
                select(Conversation)
                .where(
                    (Conversation.participant_low_id == current_user.id)
                    | (Conversation.participant_high_id == current_user.id)
                )
                .order_by(Conversation.last_message_at.desc().nullslast(), Conversation.created_at.desc())
            )
            .scalars()
            .all()
        )
        return [cls._to_conversation_out(db, c, current_user.id) for c in rows]

    @staticmethod
    def list_messages(
        db: Session,
        *,
        current_user: User,
        conversation_id: uuid.UUID,
        pagination: PaginationParams,
    ) -> PaginatedResponse[MessageOut]:
        conv = _require_participant(db, conversation_id, current_user.id)
        total = int(
            db.execute(
                select(func.count()).select_from(Message).where(Message.conversation_id == conv.id)
            ).scalar_one()
        )
        rows = (
            db.execute(
                select(Message)
                .where(Message.conversation_id == conv.id)
                .order_by(Message.created_at.asc())
                .limit(pagination.limit)
                .offset(pagination.offset)
            )
            .scalars()
            .all()
        )
        return PaginatedResponse[MessageOut].create(
            items=[_to_message_out(m) for m in rows],
            total=total,
            pagination=pagination,
        )

    @staticmethod
    def send_message(
        db: Session,
        *,
        current_user: User,
        conversation_id: uuid.UUID,
        payload: SendMessageRequest,
    ) -> MessageOut:
        if current_user.account_status != "active":
            raise ForbiddenError("Suspended or inactive accounts cannot send messages.")
        conv = _require_participant(db, conversation_id, current_user.id)
        other_id = conv.participant_high_id if conv.participant_low_id == current_user.id else conv.participant_low_id
        if _is_blocked_between(db, current_user.id, other_id):
            raise ForbiddenError("Cannot send message because a user block is active.")

        now = utc_now()
        msg = Message(
            conversation_id=conv.id,
            sender_id=current_user.id,
            body=payload.body.strip(),
            attachment_url=payload.attachment_url,
            is_read=False,
        )
        db.add(msg)
        conv.last_message_at = now
        db.flush()

        NotificationService.notify_user(
            db,
            user_id=other_id,
            event_type="new_message",
            title="New message in iFind",
            body=f"{current_user.full_name} sent you a private message.",
        )
        return _to_message_out(msg)

    @staticmethod
    def mark_conversation_read(
        db: Session,
        *,
        current_user: User,
        conversation_id: uuid.UUID,
    ) -> int:
        conv = _require_participant(db, conversation_id, current_user.id)
        res = db.execute(
            update(Message)
            .where(
                Message.conversation_id == conv.id,
                Message.sender_id != current_user.id,
                Message.is_read.is_(False),
            )
            .values(is_read=True, read_at=utc_now())
        )
        db.flush()
        return int(res.rowcount or 0)

    @staticmethod
    def block_user(db: Session, *, current_user: User, target_user_id: uuid.UUID) -> None:
        if target_user_id == current_user.id:
            raise ConflictError("Cannot block yourself.")
        existing = db.execute(
            select(UserBlock.id).where(
                UserBlock.blocker_id == current_user.id,
                UserBlock.blocked_id == target_user_id,
            )
        ).scalar_one_or_none()
        if existing is None:
            db.add(UserBlock(blocker_id=current_user.id, blocked_id=target_user_id))
            db.flush()
            AuditService.record_event(
                db,
                action="USER_BLOCKED",
                entity_type="user_block",
                entity_id=target_user_id,
                campus_id=current_user.primary_campus_id,
                actor_id=current_user.id,
            )

    @staticmethod
    def unblock_user(db: Session, *, current_user: User, target_user_id: uuid.UUID) -> None:
        row = db.execute(
            select(UserBlock).where(
                UserBlock.blocker_id == current_user.id,
                UserBlock.blocked_id == target_user_id,
            )
        ).scalar_one_or_none()
        if row is not None:
            db.delete(row)
            db.flush()

    @staticmethod
    def report_message(
        db: Session,
        *,
        current_user: User,
        message_id: uuid.UUID,
        reason: str,
    ) -> MessageReportOut:
        msg = db.execute(select(Message).where(Message.id == message_id)).scalar_one_or_none()
        if msg is None:
            raise NotFoundError("Message not found.")
        conv = _require_participant(db, msg.conversation_id, current_user.id)

        report_row = MessageReport(
            message_id=msg.id,
            reported_by=current_user.id,
            reason=reason.strip(),
            moderation_status="pending",
        )
        db.add(report_row)
        db.flush()
        AuditService.record_event(
            db,
            action="MESSAGE_REPORTED",
            entity_type="message_report",
            entity_id=report_row.id,
            campus_id=conv.campus_id,
            actor_id=current_user.id,
            metadata={"message_id": str(msg.id)},
        )
        return MessageReportOut(
            id=report_row.id,
            message_id=msg.id,
            conversation_id=conv.id,
            campus_id=conv.campus_id,
            reported_by=report_row.reported_by,
            message_body=msg.body,
            reason=report_row.reason,
            moderation_status=report_row.moderation_status,
            reviewed_by=report_row.reviewed_by,
            created_at=report_row.created_at,
        )

    @staticmethod
    def list_reported_messages(
        db: Session,
        *,
        scope: CampusScopeContext,
    ) -> list[MessageReportOut]:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Administrative privileges required.")
        stmt = (
            select(MessageReport, Message, Conversation)
            .join(Message, Message.id == MessageReport.message_id)
            .join(Conversation, Conversation.id == Message.conversation_id)
        )
        if not scope.institution_wide:
            stmt = stmt.where(Conversation.campus_id.in_(scope.allowed_campus_ids))
        rows = db.execute(stmt.order_by(MessageReport.created_at.desc())).all()
        return [
            MessageReportOut(
                id=mr.id,
                message_id=msg.id,
                conversation_id=conv.id,
                campus_id=conv.campus_id,
                reported_by=mr.reported_by,
                message_body=msg.body,
                reason=mr.reason,
                moderation_status=mr.moderation_status,
                reviewed_by=mr.reviewed_by,
                created_at=mr.created_at,
            )
            for mr, msg, conv in rows
        ]

    @staticmethod
    def decide_message_report(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        report_id: uuid.UUID,
        payload: DecideMessageReportRequest,
    ) -> MessageReportOut:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Administrative privileges required.")
        row = db.execute(
            select(MessageReport, Message, Conversation)
            .join(Message, Message.id == MessageReport.message_id)
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(MessageReport.id == report_id)
        ).one_or_none()
        if row is None:
            raise NotFoundError("Message report not found.")
        mr, msg, conv = row
        scope.assert_campus_access(conv.campus_id)

        mr.moderation_status = payload.status
        mr.reviewed_by = admin_user.id
        db.flush()
        AuditService.record_event(
            db,
            action="MESSAGE_REPORT_MODERATED",
            entity_type="message_report",
            entity_id=mr.id,
            campus_id=conv.campus_id,
            actor_id=admin_user.id,
            metadata={"status": payload.status},
        )
        return MessageReportOut(
            id=mr.id,
            message_id=msg.id,
            conversation_id=conv.id,
            campus_id=conv.campus_id,
            reported_by=mr.reported_by,
            message_body=msg.body,
            reason=mr.reason,
            moderation_status=mr.moderation_status,
            reviewed_by=mr.reviewed_by,
            created_at=mr.created_at,
        )

    @staticmethod
    def issue_ws_ticket(
        db: Session,
        *,
        current_user: User,
        conversation_id: uuid.UUID,
        origin: str,
    ) -> WsTicketOut:
        if current_user.account_status != "active":
            raise ForbiddenError("Suspended or inactive accounts cannot open WebSocket connections.")
        if current_user.eligibility_status != "verified_eligible":
            raise ForbiddenError("Institutional verification is required for real-time messaging.")
        conv = _require_participant(db, conversation_id, current_user.id)
        other_id = conv.participant_high_id if conv.participant_low_id == current_user.id else conv.participant_low_id
        if _is_blocked_between(db, current_user.id, other_id):
            raise ForbiddenError("Messaging is blocked between these users.")

        raw_ticket = secrets.token_urlsafe(32)
        now = utc_now()
        ttl_seconds = 30
        db.add(
            WsConnectionTicket(
                ticket_hash=hash_refresh_token(raw_ticket),
                user_id=current_user.id,
                conversation_id=conv.id,
                origin=origin[:255],
                expires_at=now + timedelta(seconds=ttl_seconds),
            )
        )
        db.flush()
        return WsTicketOut(ticket=raw_ticket, expires_in=ttl_seconds)

    @staticmethod
    def consume_ws_ticket(
        db: Session,
        *,
        raw_ticket: str,
        conversation_id: uuid.UUID,
    ) -> User:
        ticket_hash = hash_refresh_token(raw_ticket)
        ticket_row = db.execute(
            select(WsConnectionTicket)
            .where(WsConnectionTicket.ticket_hash == ticket_hash)
            .with_for_update()
        ).scalar_one_or_none()
        now = utc_now()
        if (
            ticket_row is None
            or ticket_row.conversation_id != conversation_id
            or ticket_row.used_at is not None
            or ticket_row.expires_at <= now
        ):
            raise UnauthorizedError("Invalid, expired, or replayed WebSocket ticket.")

        ticket_row.used_at = now
        user = db.execute(select(User).where(User.id == ticket_row.user_id)).scalar_one_or_none()
        if user is None or user.account_status != "active":
            raise UnauthorizedError("Account unavailable.")
        db.flush()
        return user
