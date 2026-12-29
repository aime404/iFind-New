"""Custody intake, receiver PIN validation, QR toggle, and independent handover confirmations."""

import secrets
import uuid
from datetime import timedelta

from sqlalchemy import select, update
from sqlalchemy.orm import Session, joinedload

from app.background import OutboxService
from app.core.errors import ConflictError, ForbiddenError, GoneError, NotFoundError, ValidationDomainError
from app.core.scope import CampusScopeContext
from app.core.security import hash_refresh_token
from app.database.base import utc_now
from app.models.campus import ExchangePoint
from app.models.custody import CustodyReceiverPin, CustodyRecord, Handover, HandoverConfirmation
from app.models.governance import CustodianAssignment, TemporaryCustodyAuthorization
from app.models.identity import User, UserIdentifier
from app.models.reporting import Report
from app.modules.audit import AuditService
from app.modules.custody.schemas import (
    AcknowledgeReceiptRequest,
    CustodyIntakeRequest,
    CustodyRecordOut,
    HandoverConfirmationOut,
    HandoverOut,
    ToggleQrRequest,
)
from app.modules.notifications.service import NotificationService
from app.modules.reports.repository import ReportRepository
from app.repositories import BaseCampusScopedRepository


class _CustodyRepo(BaseCampusScopedRepository[CustodyRecord]):
    model = CustodyRecord


class _HandoverRepo(BaseCampusScopedRepository[Handover]):
    model = Handover


def _has_active_custody_auth(
    db: Session,
    *,
    user_id: uuid.UUID,
    campus_id: uuid.UUID,
    exchange_point_id: uuid.UUID | None = None,
) -> uuid.UUID | None:
    now = utc_now()
    perm = db.execute(
        select(CustodianAssignment.id).where(
            CustodianAssignment.user_id == user_id,
            CustodianAssignment.campus_id == campus_id,
            CustodianAssignment.status == "active",
        )
    ).scalar_one_or_none()
    if perm is not None:
        return perm

    temp = db.execute(
        select(TemporaryCustodyAuthorization.id).where(
            TemporaryCustodyAuthorization.staff_user_id == user_id,
            TemporaryCustodyAuthorization.campus_id == campus_id,
            TemporaryCustodyAuthorization.status == "active",
            TemporaryCustodyAuthorization.effective_start_at <= now,
            TemporaryCustodyAuthorization.expires_at > now,
        )
    ).scalar_one_or_none()
    return temp


def _to_custody_out(c: CustodyRecord) -> CustodyRecordOut:
    now = utc_now()
    is_overdue = bool(
        c.retention_due_at is not None
        and c.retention_due_at <= now
        and c.custody_status == "in_custody"
    )
    return CustodyRecordOut(
        id=c.id,
        campus_id=c.campus_id,
        report_id=c.report_id,
        exchange_point_id=c.exchange_point_id,
        item_reference_code=c.item_reference_code,
        qr_enabled=c.qr_enabled,
        intake_registered_by=c.intake_registered_by,
        physically_received_by=c.physically_received_by,
        receiver_acknowledgement_status=c.receiver_acknowledgement_status,
        receiver_acknowledgement_method=c.receiver_acknowledgement_method,
        current_custodian_id=c.current_custodian_id,
        storage_location=c.storage_location,
        custody_status=c.custody_status,
        received_at=c.received_at,
        retention_due_at=c.retention_due_at,
        is_overdue=is_overdue,
    )


def _to_handover_out(db: Session, h: Handover) -> HandoverOut:
    confs = (
        db.execute(
            select(HandoverConfirmation)
            .where(HandoverConfirmation.handover_id == h.id)
            .order_by(HandoverConfirmation.confirmed_at.asc())
        )
        .scalars()
        .all()
    )
    return HandoverOut(
        id=h.id,
        campus_id=h.campus_id,
        report_id=h.report_id,
        claim_id=h.claim_id,
        pathway=h.pathway,
        status=h.status,
        expected_releaser_id=h.expected_releaser_id,
        expected_recipient_id=h.expected_recipient_id,
        receipt_number=h.receipt_number,
        completed_at=h.completed_at,
        confirmations=[
            HandoverConfirmationOut(
                id=c.id,
                confirmation_role=c.confirmation_role,
                actor_pseudonym=c.actor_pseudonym,
                confirmed_at=c.confirmed_at,
            )
            for c in confs
        ],
    )


class CustodyService:
    """Custody intake, receiver acknowledgement, QR control, and independent handovers."""

    @staticmethod
    def register_intake(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        payload: CustodyIntakeRequest,
    ) -> CustodyRecordOut:
        report = ReportRepository(db, scope).get_by_id_or_raise(payload.report_id)
        is_admin = scope.role in ("admin", "super_admin")
        custody_auth_id = _has_active_custody_auth(
            db, user_id=current_user.id, campus_id=report.campus_id, exchange_point_id=payload.exchange_point_id
        )
        if not is_admin and custody_auth_id is None:
            raise ForbiddenError("Active Custodian or Admin authorization is required for custody intake.")

        ep = db.execute(
            select(ExchangePoint).where(
                ExchangePoint.id == payload.exchange_point_id,
                ExchangePoint.campus_id == report.campus_id,
                ExchangePoint.status == "active",
            )
        ).scalar_one_or_none()
        if ep is None:
            raise NotFoundError("Active exchange point not found for this campus.")

        existing = db.execute(
            select(CustodyRecord.id).where(CustodyRecord.report_id == report.id)
        ).scalar_one_or_none()
        if existing is not None:
            raise ConflictError("Custody record already exists for this report.")

        now = utc_now()
        if payload.physical_receiver_mode == "self":
            receiver_id = current_user.id
            ack_status = "acknowledged"
            ack_method = "self_intake"
            ack_at = now
        else:
            if payload.physically_received_by_staff_id is None:
                raise ValidationDomainError("physically_received_by_staff_id is required.")
            staff_user = (
                db.execute(
                    select(User)
                    .options(joinedload(User.role))
                    .where(User.id == payload.physically_received_by_staff_id)
                )
                .unique()
                .scalar_one_or_none()
            )
            if (
                staff_user is None
                or staff_user.account_status != "active"
                or staff_user.primary_campus_id != report.campus_id
                or staff_user.role.name not in ("staff", "admin")
            ):
                raise ValidationDomainError("Physical receiver must be an active eligible university staff member.")
            receiver_id = staff_user.id
            ack_status = "pending_acknowledgement"
            ack_method = (
                "staff_session_ack"
                if payload.physical_receiver_mode == "staff_ack"
                else "handoff_pin_verified"
            )
            ack_at = None

        custodian_id = payload.responsible_custodian_id or current_user.id
        ref_code = f"IFIND-{uuid.uuid4().hex[:8].upper()}"
        custody = CustodyRecord(
            campus_id=report.campus_id,
            report_id=report.id,
            exchange_point_id=ep.id,
            item_reference_code=ref_code,
            qr_enabled=False,
            intake_registered_by=current_user.id,
            physically_received_by=receiver_id,
            receiver_acknowledgement_status=ack_status,
            receiver_acknowledgement_method=ack_method,
            receiver_acknowledged_at=ack_at,
            current_custodian_id=custodian_id,
            is_after_hours_deposit=payload.is_after_hours_deposit,
            after_hours_facility_ref=payload.after_hours_facility_ref,
            storage_location=payload.storage_location.strip(),
            intake_condition=payload.intake_condition.strip(),
            custody_status="in_custody",
        )
        db.add(custody)
        db.flush()

        if payload.physical_receiver_mode == "handoff_pin":
            raw_pin = f"{secrets.randbelow(900000) + 100000}"
            pin_row = CustodyReceiverPin(
                custody_record_id=custody.id,
                target_staff_id=receiver_id,
                pin_hash=hash_refresh_token(raw_pin),
                delivery_channel="in_app",
                delivery_status="pending",
                expires_at=now + timedelta(hours=12),
            )
            db.add(pin_row)
            db.flush()
            receiver_email = db.execute(
                select(UserIdentifier.identifier_raw).where(
                    UserIdentifier.user_id == receiver_id,
                    UserIdentifier.identifier_type == "email",
                    UserIdentifier.is_primary.is_(True),
                )
            ).scalar_one_or_none()
            OutboxService.enqueue_job(
                db,
                job_type="custody_receiver_pin",
                idempotency_key=f"custody_pin:{pin_row.id}",
                payload={
                    "custody_record_id": str(custody.id),
                    "target_staff_id": str(receiver_id),
                    "to_email": receiver_email,
                    "pin": raw_pin,
                },
            )

        AuditService.record_event(
            db,
            action="CUSTODY_INTAKE",
            entity_type="custody_record",
            entity_id=custody.id,
            campus_id=custody.campus_id,
            actor_id=current_user.id,
            metadata={"report_id": str(report.id), "receiver_mode": payload.physical_receiver_mode},
        )
        return _to_custody_out(custody)

    @staticmethod
    def acknowledge_receipt(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        custody_id: uuid.UUID,
        payload: AcknowledgeReceiptRequest,
    ) -> CustodyRecordOut:
        custody = _CustodyRepo(db, scope).get_by_id_or_raise(custody_id)
        if custody.physically_received_by != current_user.id:
            raise ForbiddenError("Only the named physical receiver may acknowledge receipt.")
        if custody.receiver_acknowledgement_status == "acknowledged":
            raise ConflictError("Physical receipt has already been acknowledged.")

        now = utc_now()
        if payload.method == "handoff_pin_verified":
            if not payload.handoff_pin:
                raise ValidationDomainError("handoff_pin is required.")
            pin_row = db.execute(
                select(CustodyReceiverPin).where(
                    CustodyReceiverPin.custody_record_id == custody.id,
                    CustodyReceiverPin.used_at.is_(None),
                    CustodyReceiverPin.invalidated_at.is_(None),
                )
            ).scalar_one_or_none()
            if pin_row is None:
                raise ConflictError("No active receiver PIN exists for this custody intake.")
            if pin_row.expires_at <= now:
                raise GoneError("Receiver PIN has expired.")
            if pin_row.attempt_count >= pin_row.max_attempts:
                raise ConflictError("Maximum PIN attempts exceeded.")
            if hash_refresh_token(payload.handoff_pin.strip()) != pin_row.pin_hash:
                pin_row.attempt_count += 1
                db.flush()
                raise ValidationDomainError("Invalid receiver PIN.")
            pin_row.used_at = now

        custody.receiver_acknowledgement_status = "acknowledged"
        custody.receiver_acknowledgement_method = payload.method
        custody.receiver_acknowledged_at = now
        db.flush()

        AuditService.record_event(
            db,
            action="CUSTODY_RECEIPT_ACKNOWLEDGED",
            entity_type="custody_record",
            entity_id=custody.id,
            campus_id=custody.campus_id,
            actor_id=current_user.id,
            metadata={"method": payload.method},
        )
        return _to_custody_out(custody)

    @staticmethod
    def toggle_qr(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        custody_id: uuid.UUID,
        payload: ToggleQrRequest,
    ) -> CustodyRecordOut:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Only authorized Admins can control custody QR codes.")
        custody = _CustodyRepo(db, scope).get_by_id_or_raise(custody_id)
        custody.qr_enabled = payload.enabled
        db.flush()
        AuditService.record_event(
            db,
            action="CUSTODY_QR_UPDATED",
            entity_type="custody_record",
            entity_id=custody.id,
            campus_id=custody.campus_id,
            actor_id=admin_user.id,
            metadata={"qr_enabled": payload.enabled},
        )
        return _to_custody_out(custody)

    @staticmethod
    def list_my_handovers(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
    ) -> list[HandoverOut]:
        repo = _HandoverRepo(db, scope)
        stmt = repo._base_select()
        if scope.role not in ("admin", "super_admin"):
            stmt = stmt.where(
                (Handover.expected_releaser_id == current_user.id)
                | (Handover.expected_recipient_id == current_user.id)
            )
        rows = db.execute(stmt.order_by(Handover.created_at.desc())).scalars().all()
        return [_to_handover_out(db, h) for h in rows]

    @staticmethod
    def confirm_handover_step(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        handover_id: uuid.UUID,
        step: str,  # "release" | "receipt"
    ) -> HandoverOut:
        _HandoverRepo(db, scope).get_by_id_or_raise(handover_id)
        handover = db.execute(
            select(Handover).where(Handover.id == handover_id).with_for_update()
        ).scalar_one()

        if handover.status in ("cancelled", "completed"):
            raise ConflictError(f"Handover is already '{handover.status}'.")

        auth_ref_id: uuid.UUID | None = None
        if step == "release":
            if current_user.id != handover.expected_releaser_id:
                raise ForbiddenError("Only the authorized releaser may confirm release.")
            if handover.pathway == "custodian_handover":
                auth_ref_id = _has_active_custody_auth(
                    db, user_id=current_user.id, campus_id=handover.campus_id
                )
                if auth_ref_id is None and scope.role not in ("admin", "super_admin"):
                    raise ForbiddenError("Active Custodian authorization is required for Pathway B release.")
                conf_role = "custodian_released"
            else:
                conf_role = "finder_given"
        else:
            if current_user.id != handover.expected_recipient_id:
                raise ForbiddenError("Only the approved owner may confirm receipt/collection.")
            conf_role = "owner_collected" if handover.pathway == "custodian_handover" else "owner_received"

        existing_role = db.execute(
            select(HandoverConfirmation.id).where(
                HandoverConfirmation.handover_id == handover.id,
                HandoverConfirmation.confirmation_role == conf_role,
            )
        ).scalar_one_or_none()
        if existing_role is not None:
            raise ConflictError("This handover confirmation step has already been recorded.")

        existing_actor = db.execute(
            select(HandoverConfirmation.id).where(
                HandoverConfirmation.handover_id == handover.id,
                HandoverConfirmation.actor_user_id == current_user.id,
            )
        ).scalar_one_or_none()
        if existing_actor is not None:
            raise ConflictError("One actor cannot submit both independent handover confirmations.")

        conf = HandoverConfirmation(
            handover_id=handover.id,
            pathway=handover.pathway,
            actor_user_id=current_user.id,
            actor_pseudonym=AuditService.derive_pseudonym(current_user.id),
            confirmation_role=conf_role,
            authorization_ref_id=auth_ref_id,
        )
        db.add(conf)
        db.flush()

        all_confs = (
            db.execute(
                select(HandoverConfirmation.confirmation_role).where(
                    HandoverConfirmation.handover_id == handover.id
                )
            )
            .scalars()
            .all()
        )
        if len(all_confs) >= 2:
            handover.status = "completed"
            handover.receipt_number = f"RCPT-{uuid.uuid4().hex[:10].upper()}"
            handover.completed_at = utc_now()
            db.execute(
                update(Report).where(Report.id == handover.report_id).values(listing_status="recovered")
            )
            if handover.pathway == "custodian_handover":
                db.execute(
                    update(CustodyRecord)
                    .where(CustodyRecord.report_id == handover.report_id)
                    .values(custody_status="released_to_owner")
                )
        else:
            handover.status = "partially_confirmed"

        db.flush()
        AuditService.record_event(
            db,
            action="HANDOVER_RELEASE_CONFIRMED" if step == "release" else "HANDOVER_RECEIPT_CONFIRMED",
            entity_type="handover",
            entity_id=handover.id,
            campus_id=handover.campus_id,
            actor_id=current_user.id,
            metadata={"pathway": handover.pathway, "status": handover.status},
        )
        other_party = handover.expected_recipient_id if step == "release" else handover.expected_releaser_id
        if other_party is not None:
            NotificationService.notify_user(
                db,
                user_id=other_party,
                event_type="handover_updated",
                title=f"Handover {handover.status}",
                body=f"Handover confirmation recorded ({handover.status}).",
                is_mandatory=True,
            )
        return _to_handover_out(db, handover)

    @staticmethod
    def list_custody_records(
        db: Session,
        *,
        scope: CampusScopeContext,
        campus_id: uuid.UUID | None = None,
        status_filter: str | None = None,
        overdue_only: bool = False,
        limit: int = 50,
        offset: int = 0,
    ) -> list[CustodyRecordOut]:
        if scope.role not in ("admin", "super_admin", "staff"):
            raise ForbiddenError("Custody inventory listing is restricted to authorized personnel.")
        repo = _CustodyRepo(db, scope)
        stmt = select(CustodyRecord)
        if not scope.institution_wide:
            stmt = stmt.where(CustodyRecord.campus_id.in_(scope.allowed_campus_ids))
        if campus_id is not None:
            scope.assert_campus_allowed(campus_id)
            stmt = stmt.where(CustodyRecord.campus_id == campus_id)
        if status_filter is not None:
            stmt = stmt.where(CustodyRecord.custody_status == status_filter)
        if overdue_only:
            stmt = stmt.where(
                CustodyRecord.custody_status == "in_custody",
                CustodyRecord.retention_due_at.is_not(None),
                CustodyRecord.retention_due_at <= utc_now(),
            )
        _ = repo  # campus scope verified via scope.allowed_campus_ids / assert_campus_allowed
        rows = (
            db.execute(stmt.order_by(CustodyRecord.received_at.desc()).limit(limit).offset(offset))
            .scalars()
            .all()
        )
        return [_to_custody_out(c) for c in rows]

    @staticmethod
    def cancel_handover(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        handover_id: uuid.UUID,
        reason: str,
    ) -> HandoverOut:
        _HandoverRepo(db, scope).get_by_id_or_raise(handover_id)
        handover = db.execute(
            select(Handover).where(Handover.id == handover_id).with_for_update()
        ).scalar_one()
        is_admin = scope.role in ("admin", "super_admin")
        is_participant = current_user.id in (handover.expected_releaser_id, handover.expected_recipient_id)
        if not is_admin and not is_participant:
            raise ForbiddenError("Only an authorized Admin or handover participant may cancel.")
        if handover.status in ("cancelled", "completed"):
            raise ConflictError(f"Handover is already '{handover.status}'.")

        handover.status = "cancelled"
        handover.failure_or_cancel_reason = reason.strip()
        db.flush()
        AuditService.record_event(
            db,
            action="HANDOVER_CANCELLED",
            entity_type="handover",
            entity_id=handover.id,
            campus_id=handover.campus_id,
            actor_id=current_user.id,
            metadata={"reason": reason.strip()},
        )
        return _to_handover_out(db, handover)
