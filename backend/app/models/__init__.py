"""SQLAlchemy 2.0 model registry for Alembic and runtime ORM usage."""

from app.database.base import Base
from app.models.campus import Campus, ExchangePoint, ExchangePointTransition
from app.models.claims import (
    Claim,
    ClaimAppeal,
    ClaimDecision,
    ClaimEvidence,
    VerificationRecord,
)
from app.models.communications import (
    Conversation,
    Message,
    MessageReport,
    Notification,
    NotificationDelivery,
    NotificationPreference,
    UserBlock,
    WsConnectionTicket,
)
from app.models.custody import (
    CustodyReceiverPin,
    CustodyRecord,
    CustodyTransfer,
    Handover,
    HandoverConfirmation,
)
from app.models.governance import (
    AdminCampusAssignment,
    CustodianAssignment,
    DisciplinaryAction,
    DisciplinaryAppeal,
    LegalHold,
    LegalHoldScopeTarget,
    TemporaryCustodyAuthorization,
)
from app.models.identity import (
    EmailVerificationToken,
    InstitutionalVerificationApplication,
    Role,
    User,
    UserIdentifier,
    UserSession,
)
from app.models.reporting import Category, MatchSuggestion, Report, ReportImage
from app.models.system import AuditLog, BackgroundJob

__all__ = [
    "Base",
    "Campus",
    "ExchangePoint",
    "ExchangePointTransition",
    "Role",
    "User",
    "UserIdentifier",
    "EmailVerificationToken",
    "UserSession",
    "InstitutionalVerificationApplication",
    "AdminCampusAssignment",
    "CustodianAssignment",
    "TemporaryCustodyAuthorization",
    "DisciplinaryAction",
    "DisciplinaryAppeal",
    "LegalHold",
    "LegalHoldScopeTarget",
    "Category",
    "Report",
    "ReportImage",
    "MatchSuggestion",
    "Claim",
    "ClaimEvidence",
    "VerificationRecord",
    "ClaimDecision",
    "ClaimAppeal",
    "CustodyRecord",
    "CustodyReceiverPin",
    "CustodyTransfer",
    "Handover",
    "HandoverConfirmation",
    "Conversation",
    "Message",
    "UserBlock",
    "WsConnectionTicket",
    "MessageReport",
    "NotificationPreference",
    "Notification",
    "NotificationDelivery",
    "AuditLog",
    "BackgroundJob",
]
