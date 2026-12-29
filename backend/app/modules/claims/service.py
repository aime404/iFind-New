"""Ownership claims, atomic competing-claim locking, Admin decisions, and appeals service."""

import uuid

from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from app.core.errors import ConflictError, ForbiddenError
from app.core.scope import CampusScopeContext
from app.database.base import utc_now
from app.models.claims import Claim, ClaimAppeal, ClaimDecision, ClaimEvidence
from app.models.custody import CustodyRecord, Handover
from app.models.identity import User
from app.models.reporting import Report
from app.modules.audit import AuditService
from app.modules.claims.schemas import (
    ClaimAppealOut,
    ClaimDecisionOut,
    ClaimEvidenceOut,
    ClaimOut,
    DecideClaimAppealRequest,
    DecideClaimRequest,
    SubmitClaimAppealRequest,
    SubmitClaimRequest,
)
from app.modules.notifications.service import NotificationService
from app.modules.reports.repository import ReportRepository
from app.repositories import BaseCampusScopedRepository
from app.schemas.common import PaginatedResponse, PaginationParams


class _ClaimRepo(BaseCampusScopedRepository[Claim]):
    model = Claim


def _to_claim_out(db: Session, claim: Claim) -> ClaimOut:
    handover_id = db.execute(select(Handover.id).where(Handover.claim_id == claim.id)).scalar_one_or_none()
    return ClaimOut(
        id=claim.id,
        campus_id=claim.campus_id,
        report_id=claim.report_id,
        claimant_id=claim.claimant_id,
        status=claim.status,
        release_authorized=claim.release_authorized,
        created_at=claim.created_at,
        evidence=[
            ClaimEvidenceOut(
                id=e.id,
                evidence_type=e.evidence_type,
                description=e.description,
                cloudinary_public_id=e.cloudinary_public_id,
                created_at=e.created_at,
            )
            for e in claim.evidence
        ],
        handover_id=handover_id,
    )


class ClaimService:
    """Ownership claim submission, private evidence access, Admin decisions, and appeals."""

    @staticmethod
    def submit_claim(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        report_id: uuid.UUID,
        payload: SubmitClaimRequest,
    ) -> ClaimOut:
        if current_user.account_status != "active":
            raise ForbiddenError("Inactive or suspended accounts cannot submit claims.")
        if current_user.eligibility_status != "verified_eligible":
            raise ForbiddenError("Institutional eligibility verification is required before submitting a claim.")

        report = ReportRepository(db, scope).get_by_id_or_raise(report_id)
        if report.listing_status != "active" or report.is_frozen_by_suspension:
            raise ConflictError("This report is not open for claims.")
        if report.reporter_id == current_user.id:
            raise ConflictError("You cannot submit an ownership claim on your own report.")

        existing_active = db.execute(
            select(Claim.id).where(
                Claim.report_id == report.id,
                Claim.claimant_id == current_user.id,
                Claim.status.notin_(("rejected", "withdrawn", "superseded")),
            )
        ).scalar_one_or_none()
        if existing_active is not None:
            raise ConflictError("You already have an active claim on this report.")

        claim = Claim(
            campus_id=report.campus_id,
            report_id=report.id,
            claimant_id=current_user.id,
            status="submitted",
            release_authorized=False,
        )
        db.add(claim)
        db.flush()

        for ev in payload.evidence:
            db.add(
                ClaimEvidence(
                    claim_id=claim.id,
                    evidence_type=ev.evidence_type,
                    description=ev.description.strip(),
                    cloudinary_public_id=ev.cloudinary_public_id,
                    mime_type=ev.mime_type,
                    file_size_bytes=ev.file_size_bytes,
                )
            )
        db.flush()
        db.refresh(claim, attribute_names=["evidence"])

        AuditService.record_event(
            db,
            action="CLAIM_SUBMITTED",
            entity_type="claim",
            entity_id=claim.id,
            campus_id=claim.campus_id,
            actor_id=current_user.id,
            metadata={"report_id": str(report.id), "evidence_count": len(payload.evidence)},
        )
        if report.reporter_id is not None:
            NotificationService.notify_user(
                db,
                user_id=report.reporter_id,
                event_type="claim_submitted",
                title="New ownership claim submitted",
                body=f"An ownership claim was submitted for your report '{report.title}'.",
            )
        return _to_claim_out(db, claim)

    @staticmethod
    def get_claim(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        claim_id: uuid.UUID,
    ) -> ClaimOut:
        claim = _ClaimRepo(db, scope).get_by_id_or_raise(claim_id)
        is_admin = scope.role in ("admin", "super_admin")
        is_claimant = claim.claimant_id == current_user.id
        if not is_admin and not is_claimant:
            raise ForbiddenError("Private claim evidence is restricted to the claimant and authorized Admins.")
        db.refresh(claim, attribute_names=["evidence"])
        AuditService.record_event(
            db,
            action="CLAIM_EVIDENCE_ACCESSED",
            entity_type="claim",
            entity_id=claim.id,
            campus_id=claim.campus_id,
            actor_id=current_user.id,
        )
        return _to_claim_out(db, claim)

    @staticmethod
    def list_my_claims(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        pagination: PaginationParams,
    ) -> PaginatedResponse[ClaimOut]:
        repo = _ClaimRepo(db, scope)
        stmt = (
            repo._base_select()
            .options(selectinload(Claim.evidence))
            .where(Claim.claimant_id == current_user.id)
            .order_by(Claim.created_at.desc())
            .limit(pagination.limit)
            .offset(pagination.offset)
        )
        items = list(db.execute(stmt).scalars().all())
        total = len(
            db.execute(repo._base_select().where(Claim.claimant_id == current_user.id)).scalars().all()
        )
        return PaginatedResponse[ClaimOut].create(
            items=[_to_claim_out(db, c) for c in items],
            total=total,
            pagination=pagination,
        )

    @staticmethod
    def list_admin_claims(
        db: Session,
        *,
        scope: CampusScopeContext,
        pagination: PaginationParams,
        campus_id: uuid.UUID | None = None,
    ) -> PaginatedResponse[ClaimOut]:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Only authorized Admins can review claims.")
        repo = _ClaimRepo(db, scope)
        items, total = repo.list_paginated(
            pagination,
            campus_id=campus_id,
            order_by=Claim.created_at.desc(),
        )
        for c in items:
            db.refresh(c, attribute_names=["evidence"])
        return PaginatedResponse[ClaimOut].create(
            items=[_to_claim_out(db, c) for c in items],
            total=total,
            pagination=pagination,
        )

    @staticmethod
    def decide_claim(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        claim_id: uuid.UUID,
        payload: DecideClaimRequest,
    ) -> ClaimDecisionOut:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Custodians and non-Admin users cannot decide ownership claims.")

        claim = _ClaimRepo(db, scope).get_by_id_or_raise(claim_id)
        # Atomic lock on parent Report to serialize competing claims
        report = db.execute(
            select(Report).where(Report.id == claim.report_id).with_for_update()
        ).scalar_one()

        if claim.status in ("approved", "rejected", "superseded"):
            raise ConflictError(f"Claim cannot be decided from status '{claim.status}'.")

        now = utc_now()
        handover_id: uuid.UUID | None = None

        if payload.decision == "approved":
            already_approved = db.execute(
                select(Claim.id).where(Claim.report_id == report.id, Claim.status == "approved")
            ).scalar_one_or_none()
            if already_approved is not None:
                raise ConflictError("Another claim has already been approved for this report.")

            claim.status = "approved"
            claim.release_authorized = True
            claim.release_authorized_by = admin_user.id
            claim.release_authorized_at = now

            # Supersede competing open claims on the same report
            db.execute(
                text(
                    """
                    UPDATE claims
                    SET status = 'superseded', updated_at = clock_timestamp()
                    WHERE report_id = :report_id
                      AND id != :claim_id
                      AND status IN ('submitted', 'under_review', 'disputed', 'inconclusive_held')
                    """
                ),
                {"report_id": report.id, "claim_id": claim.id},
            )

            # Determine handover pathway (Pathway B if in official custody, else Pathway A direct)
            custody = db.execute(
                select(CustodyRecord).where(CustodyRecord.report_id == report.id)
            ).scalar_one_or_none()
            if custody is not None:
                pathway = "custodian_handover"
                expected_releaser_id = custody.current_custodian_id
            else:
                pathway = "direct_handover"
                expected_releaser_id = report.reporter_id

            handover = Handover(
                campus_id=report.campus_id,
                report_id=report.id,
                claim_id=claim.id,
                pathway=pathway,
                status="pending_confirmation",
                authorized_by_admin_id=admin_user.id,
                expected_releaser_id=expected_releaser_id,
                expected_recipient_id=claim.claimant_id,
            )
            db.add(handover)
            db.flush()
            handover_id = handover.id
        else:
            claim.status = payload.decision

        decision_row = ClaimDecision(
            claim_id=claim.id,
            decided_by=admin_user.id,
            decider_pseudonym=AuditService.derive_pseudonym(admin_user.id),
            decision=payload.decision,
            reason=payload.reason.strip(),
        )
        db.add(decision_row)
        db.flush()

        AuditService.record_event(
            db,
            action="CLAIM_DECIDED",
            entity_type="claim",
            entity_id=claim.id,
            campus_id=claim.campus_id,
            actor_id=admin_user.id,
            metadata={"decision": payload.decision, "report_id": str(report.id)},
        )
        if claim.claimant_id is not None:
            NotificationService.notify_user(
                db,
                user_id=claim.claimant_id,
                event_type="claim_decided",
                title=f"Ownership claim {payload.decision}",
                body=f"Your ownership claim on '{report.title}' was decided: {payload.decision}.",
                is_mandatory=True,
            )
        return ClaimDecisionOut(
            id=decision_row.id,
            claim_id=claim.id,
            decision=decision_row.decision,
            decider_pseudonym=decision_row.decider_pseudonym,
            reason=decision_row.reason,
            created_at=decision_row.created_at,
            handover_id=handover_id,
        )

    @staticmethod
    def submit_appeal(
        db: Session,
        *,
        current_user: User,
        scope: CampusScopeContext,
        claim_id: uuid.UUID,
        payload: SubmitClaimAppealRequest,
    ) -> ClaimAppealOut:
        claim = _ClaimRepo(db, scope).get_by_id_or_raise(claim_id)
        report = db.execute(select(Report).where(Report.id == claim.report_id)).scalar_one()
        if current_user.id not in (claim.claimant_id, report.reporter_id):
            raise ForbiddenError("Only directly affected parties may appeal an ownership decision.")
        if claim.status == "submitted":
            raise ConflictError("Cannot appeal a claim before a decision has been made.")

        appeal = ClaimAppeal(
            claim_id=claim.id,
            appellant_id=current_user.id,
            reason=payload.reason.strip(),
            status="pending",
        )
        db.add(appeal)
        db.flush()

        AuditService.record_event(
            db,
            action="CLAIM_APPEALED",
            entity_type="claim_appeal",
            entity_id=appeal.id,
            campus_id=claim.campus_id,
            actor_id=current_user.id,
            metadata={"claim_id": str(claim.id)},
        )
        return ClaimAppealOut(
            id=appeal.id,
            claim_id=appeal.claim_id,
            campus_id=claim.campus_id,
            appellant_id=appeal.appellant_id,
            status=appeal.status,
            reason=appeal.reason,
            assigned_reviewer_id=appeal.assigned_reviewer_id,
            decision_notes=appeal.decision_notes,
            created_at=appeal.created_at,
            decided_at=appeal.decided_at,
        )

    @staticmethod
    def list_admin_appeals(
        db: Session,
        *,
        scope: CampusScopeContext,
        pagination: PaginationParams,
        status_filter: str | None = None,
        campus_id: uuid.UUID | None = None,
    ) -> PaginatedResponse[ClaimAppealOut]:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Only an authorized Admin or Super Admin may list claim appeals.")
        stmt = (
            select(ClaimAppeal, Claim.campus_id)
            .join(Claim, ClaimAppeal.claim_id == Claim.id)
        )
        if not scope.institution_wide:
            stmt = stmt.where(Claim.campus_id.in_(scope.allowed_campus_ids))
        if campus_id is not None:
            scope.assert_campus_allowed(campus_id)
            stmt = stmt.where(Claim.campus_id == campus_id)
        if status_filter is not None:
            stmt = stmt.where(ClaimAppeal.status == status_filter)
        rows = db.execute(stmt.order_by(ClaimAppeal.created_at.desc())).all()
        total = len(rows)
        paged = rows[pagination.offset : pagination.offset + pagination.limit]
        return PaginatedResponse(
            items=[
                ClaimAppealOut(
                    id=a.id,
                    claim_id=a.claim_id,
                    campus_id=c_id,
                    appellant_id=a.appellant_id,
                    status=a.status,
                    reason=a.reason,
                    assigned_reviewer_id=a.assigned_reviewer_id,
                    decision_notes=a.decision_notes,
                    created_at=a.created_at,
                    decided_at=a.decided_at,
                )
                for a, c_id in paged
            ],
            total=total,
            limit=pagination.limit,
            offset=pagination.offset,
            has_next=(pagination.offset + len(paged)) < total,
        )

    @staticmethod
    def decide_appeal(
        db: Session,
        *,
        admin_user: User,
        scope: CampusScopeContext,
        appeal_id: uuid.UUID,
        payload: DecideClaimAppealRequest,
    ) -> ClaimAppealOut:
        if scope.role not in ("admin", "super_admin"):
            raise ForbiddenError("Only an authorized Admin or Super Admin may decide claim appeals.")

        appeal = db.execute(
            select(ClaimAppeal).where(ClaimAppeal.id == appeal_id).with_for_update()
        ).scalar_one_or_none()
        if appeal is None:
            from app.core.errors import NotFoundError

            raise NotFoundError("Claim appeal not found.")

        claim = _ClaimRepo(db, scope).get_by_id_or_raise(appeal.claim_id)
        if appeal.status != "pending":
            raise ConflictError(f"Appeal is already '{appeal.status}'.")

        latest_decision = db.execute(
            select(ClaimDecision)
            .where(ClaimDecision.claim_id == claim.id)
            .order_by(ClaimDecision.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()
        if (
            latest_decision is not None
            and latest_decision.decided_by == admin_user.id
            and scope.role != "super_admin"
        ):
            raise ForbiddenError(
                "Claim appeals require independent review by a different Admin than the original decider."
            )

        now = utc_now()
        appeal.status = payload.decision
        appeal.assigned_reviewer_id = admin_user.id
        appeal.decision_notes = payload.decision_notes.strip()
        appeal.decided_at = now

        if payload.decision == "overturned" and claim.status in ("rejected", "inconclusive_held", "disputed"):
            claim.status = "under_review"

        db.flush()
        AuditService.record_event(
            db,
            action="CLAIM_APPEAL_DECIDED",
            entity_type="claim_appeal",
            entity_id=appeal.id,
            campus_id=claim.campus_id,
            actor_id=admin_user.id,
            metadata={"claim_id": str(claim.id), "decision": payload.decision},
        )
        if appeal.appellant_id is not None:
            NotificationService.notify_user(
                db,
                user_id=appeal.appellant_id,
                event_type="claim_appeal_decided",
                title=f"Claim Appeal {payload.decision.title()}",
                body=f"Your claim appeal has been {payload.decision}.",
                is_mandatory=True,
            )
        return ClaimAppealOut(
            id=appeal.id,
            claim_id=appeal.claim_id,
            campus_id=claim.campus_id,
            appellant_id=appeal.appellant_id,
            status=appeal.status,
            reason=appeal.reason,
            assigned_reviewer_id=appeal.assigned_reviewer_id,
            decision_notes=appeal.decision_notes,
            created_at=appeal.created_at,
            decided_at=appeal.decided_at,
        )
