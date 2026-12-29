"""Smart matching engine (scikit-learn TF-IDF + cosine similarity + contextual scoring)."""

import uuid
from datetime import UTC
from decimal import Decimal

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.background.outbox import ClaimedJob
from app.core.errors import NotFoundError
from app.core.scope import CampusScopeContext
from app.models.reporting import MatchSuggestion, Report
from app.modules.matching.schemas import MatchSuggestionOut
from app.modules.notifications.service import NotificationService
from app.modules.reports.repository import ReportRepository

ALGORITHM_VERSION = "tfidf-ctx-v1"
DEFAULT_MATCH_THRESHOLD = 0.15


def _contextual_score(source: Report, candidate: Report) -> tuple[float, dict[str, object]]:
    category_match = 1.0 if source.category_id == candidate.category_id else 0.0

    src_loc_tokens = {tok for tok in source.approximate_location.lower().split() if len(tok) > 2}
    cand_loc_tokens = {tok for tok in candidate.approximate_location.lower().split() if len(tok) > 2}
    if src_loc_tokens and cand_loc_tokens:
        location_overlap = len(src_loc_tokens & cand_loc_tokens) / len(src_loc_tokens | cand_loc_tokens)
    else:
        location_overlap = 0.0

    src_dt = source.event_date if source.event_date.tzinfo else source.event_date.replace(tzinfo=UTC)
    cand_dt = candidate.event_date if candidate.event_date.tzinfo else candidate.event_date.replace(tzinfo=UTC)
    days_diff = abs((src_dt - cand_dt).total_seconds()) / 86400.0
    date_proximity = max(0.0, 1.0 - (days_diff / 30.0))

    ctx_score = round((0.5 * category_match) + (0.3 * location_overlap) + (0.2 * date_proximity), 4)
    signals = {
        "category_match": category_match == 1.0,
        "location_overlap": round(location_overlap, 4),
        "date_proximity": round(date_proximity, 4),
        "days_apart": round(days_diff, 2),
        "advisory_only": True,
    }
    return ctx_score, signals


class MatchingService:
    """Advisory smart matching (never proves ownership or auto-approves claims)."""

    @staticmethod
    def compute_matches_for_report(
        db: Session,
        report_id: uuid.UUID,
        *,
        threshold: float = DEFAULT_MATCH_THRESHOLD,
    ) -> int:
        source = db.execute(select(Report).where(Report.id == report_id)).scalar_one_or_none()
        if source is None or source.listing_status != "active":
            return 0

        opposite_type = "found" if source.report_type == "lost" else "lost"
        candidates = (
            db.execute(
                select(Report).where(
                    Report.campus_id == source.campus_id,
                    Report.report_type == opposite_type,
                    Report.listing_status == "active",
                    Report.is_frozen_by_suspension.is_(False),
                    Report.id != source.id,
                )
            )
            .scalars()
            .all()
        )
        if not candidates:
            return 0

        def _text_blob(r: Report) -> str:
            return " ".join(
                part for part in (r.title, r.description, r.approximate_location, r.distinguishing_features) if part
            )

        corpus = [_text_blob(source)] + [_text_blob(c) for c in candidates]
        vectorizer = TfidfVectorizer(stop_words="english")
        try:
            matrix = vectorizer.fit_transform(corpus)
            sims = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
        except ValueError:
            sims = [0.0 for _ in candidates]

        created_or_kept = 0
        for cand, raw_sim in zip(candidates, sims, strict=True):
            tfidf_sim = round(float(raw_sim), 4)
            ctx_score, signals = _contextual_score(source, cand)
            combined = round((0.65 * tfidf_sim) + (0.35 * ctx_score), 4)
            if combined < threshold:
                continue

            lost_id = source.id if source.report_type == "lost" else cand.id
            found_id = source.id if source.report_type == "found" else cand.id
            signals["tfidf_cosine"] = tfidf_sim

            stmt = (
                pg_insert(MatchSuggestion)
                .values(
                    id=uuid.uuid4(),
                    campus_id=source.campus_id,
                    lost_report_id=lost_id,
                    found_report_id=found_id,
                    similarity_score=Decimal(f"{tfidf_sim:.4f}"),
                    contextual_score=Decimal(f"{ctx_score:.4f}"),
                    combined_score=Decimal(f"{combined:.4f}"),
                    algorithm_version=ALGORITHM_VERSION,
                    matching_signals=signals,
                    status="pending_review",
                )
                .on_conflict_do_nothing(
                    constraint="uq_match_pair_version",
                )
            )
            db.execute(stmt)
            created_or_kept += 1

        db.flush()
        if created_or_kept > 0 and source.reporter_id is not None:
            NotificationService.notify_user(
                db,
                user_id=source.reporter_id,
                event_type="potential_match_found",
                title="Potential match found (advisory)",
                body=f"We found {created_or_kept} potential match(es) for '{source.title}'.",
            )
        return created_or_kept

    @staticmethod
    def list_matches_for_report(
        db: Session,
        *,
        scope: CampusScopeContext,
        report_id: uuid.UUID,
    ) -> list[MatchSuggestionOut]:
        repo = ReportRepository(db, scope)
        report = repo.get_by_id_or_raise(report_id)

        col = MatchSuggestion.lost_report_id if report.report_type == "lost" else MatchSuggestion.found_report_id
        rows = (
            db.execute(
                select(MatchSuggestion)
                .where(col == report.id, MatchSuggestion.campus_id == report.campus_id)
                .order_by(MatchSuggestion.combined_score.desc())
                .limit(10)
            )
            .scalars()
            .all()
        )
        if not rows:
            return []

        other_ids = [r.found_report_id if report.report_type == "lost" else r.lost_report_id for r in rows]
        other_reports = {
            r.id: r
            for r in db.execute(select(Report).where(Report.id.in_(other_ids))).scalars().all()
        }

        out: list[MatchSuggestionOut] = []
        for m in rows:
            other_id = m.found_report_id if report.report_type == "lost" else m.lost_report_id
            other = other_reports.get(other_id)
            if other is None:
                continue
            out.append(
                MatchSuggestionOut(
                    id=m.id,
                    lost_report_id=m.lost_report_id,
                    found_report_id=m.found_report_id,
                    matched_report_id=other.id,
                    matched_report_title=other.title,
                    matched_report_type=other.report_type,
                    matched_approximate_location=other.approximate_location,
                    similarity_score=float(m.similarity_score),
                    contextual_score=float(m.contextual_score),
                    combined_score=float(m.combined_score),
                    algorithm_version=m.algorithm_version,
                    matching_signals=m.matching_signals,
                    status=m.status,
                    advisory_only=True,
                    created_at=m.created_at,
                )
            )
        return out


def handle_smart_matching_job(db: Session, job: ClaimedJob) -> None:
    """OutboxWorker handler for job_type='smart_matching'."""
    raw_report_id = job.payload.get("report_id")
    if not raw_report_id:
        raise NotFoundError("smart_matching job missing report_id")
    MatchingService.compute_matches_for_report(db, uuid.UUID(str(raw_report_id)))
