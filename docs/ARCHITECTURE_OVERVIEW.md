# iFind — Architecture Overview (Milestone 1 Implemented State)

## Implemented in Milestone 1
- **Monorepo Separation:** Independent `apps/web` (user portal) and `apps/admin` (governance console) Vite SPAs sharing `packages/shared` design tokens and types, plus `apps/mobile` structural placeholder.
- **Backend Modular Monolith Foundation:** FastAPI entry point (`backend/app/main.py`) with startup configuration validation (`app/core/config.py`), structured logging (`app/core/logging.py`), standardized JSON error handlers (`app/core/errors.py`), CORS middleware, and differentiated `/health` (liveness), `/ready` (real DB connectivity check returning `503` when unavailable), and `/api/v1/health` endpoints.
- **Database & Migration Foundation:** SQLAlchemy 2.0 pooled runtime engine (`DATABASE_URL`, `pool_pre_ping=True`), UUID & UTC timestamp mixins (`app/database/base.py`), and Alembic configured for `DIRECT_DATABASE_URL`.
- **Python Runtime Note:** Local workstation uses **Python 3.14.10** per explicit Product Owner authorization (`"use python 3.14"` on 2026-12-14).

## Deferred to Milestones 2–12
- Full UI screens & i18n (`M2`), Neon table migrations (`M3`), Auth/RBAC (`M4`), Reporting (`M5`), Smart Matching (`M6`), Claims (`M7`), Custody/Handovers (`M8`), WebSocket Messaging & Resend Notifications (`M9`), Admin Analytics (`M10`).
- Architectural guardrails enforced across all future milestones: backend-enforced RBAC & campus isolation, Custodian as capability (not Admin), independent handover confirmations, no SMS, optional Admin-controlled opaque QR codes (never mandatory, never containing PII/evidence), single-use WebSocket tickets, PostgreSQL transactional outbox.
- **Cross-Platform Direction:** `apps/web/` (Student/Staff browser), `apps/admin/` (Admin/Super Admin console), and `apps/mobile/` (future React Native + Expo for Android & iOS) all share `backend/` APIs, RBAC, validation, and `en`/`rw`/`fr` localization. Before mobile implementation begins, `packages/shared/` must export framework-agnostic TS tokens (in addition to `tokens.css`) and `/auth` must support JSON refresh payloads for `expo-secure-store`.
