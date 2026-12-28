# iFind — Development Roadmap

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Roadmap  
**Target Web MVP Timeline:** ~5 Weeks (Quality strictly prioritized over deadline)  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Milestone Governance Rules (`APPROVED PRODUCT DECISION`)

- Develop and validate **one milestone at a time**.
- Each milestone requires: defined scope, implementation tasks, acceptance criteria, passing tests, evidence of completion, and **explicit Product Owner approval** before advancing.
- Native Android and iOS apps (React Native / Expo) are **future phases**, out of scope for Milestones 1–12.
- Consolidated traceability is maintained in [REQUIREMENTS_TRACEABILITY_MATRIX.md](file:///Users/aime/Documents/iFind-New/docs/REQUIREMENTS_TRACEABILITY_MATRIX.md).

---

## 2. The 12 Approved Milestones

| # | Milestone | Scope & Key Deliverables | Dependencies | Key Risks | Acceptance Criteria |
| :-: | :--- | :--- | :--- | :--- | :--- |
| **1** | **Project Foundation & Architecture** | Initialize new Git repo in `iFind-New`, `.gitignore`, folder structure (`frontend/`, `backend/`), `.env.example`, CI lint/test skeleton. | PO approval of Prompt 04 docs | GitHub remote setup | Clean repo structure, zero secrets committed, old project untouched. |
| **2** | **UI/UX & Frontend Foundation** | High-fidelity screen references approved by PO (Web, Admin, Mobile); React + Vite + TS + Tailwind setup (`apps/web`, `apps/admin`); `packages/shared/` framework-agnostic `tokens.ts` + `tokens.css`; `apps/mobile/` React Native + Expo foundation shell; `en`/`rw`/`fr` i18n; responsive layouts (full mobile business workflows remain in later stages). | M1, PO visual approval | Translation overflow in `rw`/`fr` | Approved high-fi screens; responsive Web/Admin/Mobile foundation shells & language switcher with zero mock business claims. |
| **3** | **Database & Backend Foundation** | FastAPI modular monolith (Python 3.14); Neon PostgreSQL (dev/staging/prod); SQLAlchemy 2.0 models; Alembic migrations via direct Neon URL; pooled runtime (`pool_pre_ping`); Python 3.14 `bcrypt` / `scikit-learn` wheel & build verification. | M1, `OD-009` | `bcrypt` source build (`tar.gz`) on Python 3.14; Neon cold-start | Alembic `upgrade head` succeeds on isolated Neon dev DB; `/health` & `/ready` verify DB connectivity. |
| **4** | **Authentication & User Management** | Registration (personal/institutional email, optional phone), explicit `identifier_type` login, bcrypt, JWT + refresh rotation, `email_verification_tokens`, `institutional_verification_applications` (unlimited reapplications), `admin_campus_assignments`, `custodian_assignments`, `temporary_custody_authorizations`, disciplinary/deactivation lifecycle. | M2, M3, `OD-012` | Privilege escalation or identifier collision | RBAC, multi-campus Admin, temporary/permanent Custodian & deactivation tests pass. |
| **5** | **Lost & Found Reporting** | Immediate report submission by all registered users, Cloudinary validated image upload + automated moderation (`report_images`), public PII & `distinguishing_features` redaction, moderation workflows. | M4, `OD-005` | Malicious file uploads / PII leak | Public API strips PII & distinguishing features; invalid MIME/size rejected. |
| **6** | **Search, Discovery & Smart Matching** | Keyword search, filters, sorting, pagination; durable `background_jobs` `scikit-learn` TF-IDF + cosine similarity + contextual scoring; configurable threshold & versioned matches; precision/recall evaluation. | M5 | Threshold calibration (`OD-010`) | Matches include signals & version; **never** auto-approve claims; precision/recall test suite runs. |
| **7** | **Claims & Ownership Verification** | Private ownership claims (7 evidence types) & signed Cloudinary `claim_evidence`; Admin review & competing claim atomic locking; scoped Custodian `verification_records`; final Admin decisions & independent ownership appeals (`claim_appeals`, no deadline). | M5, M6, `OD-012` | Evidence leakage to public or Custodian | Private evidence restricted; Custodian blocked from deciding claims; decision history immutable. |
| **8** | **Custody & Handover Management** | Single active `official_central` exchange point per campus + `exchange_point_transitions`; custody intake (JWT registrar, validated staff receiver, after-hours deposits, deferred collections); atomic `custody_transfers`; independent `handover_confirmations` for Pathway A (no Custodian) & Pathway B; receipts; `retention_review_scan` & explicit disposition approval. | M7, `OD-002`, `OD-003`, `OD-005` | Conflating status domains; auto-disposal | Independent confirmations enforced; receipt generated only after both; no auto-disposal. |
| **9** | **Messaging & Notifications** | Authenticated WebSocket 1-to-1 chat (single-use ticket) persisted in PostgreSQL; blocking, read receipts & moderation; durable `notification_deliveries` (In-app & Resend Email only — no SMS) with retries/dead-letter; mandatory security override. | M4, M5, `OD-007` | Message retention policy | Real-time WS chat persists; mandatory security alerts cannot be opted out; failed deliveries retry. |
| **10** | **Admin & Super Admin Platforms** | Campus-scoped Admin operational dashboard (live DB metrics); Super Admin cross-campus analytics, campus/admin/category/exchange-point management, audited CSV/PDF exports, audit log viewer. | M4–M9 | Slow aggregate queries | 100% live DB metrics (zero mock data); campus Admins blocked from Super Admin exports. |
| **11** | **Testing, Security & Quality Assurance** | Full 81-scenario positive/negative `pytest` + `Vitest` + Playwright/`axe` + performance benchmark suite; upload/rate-limit/RBAC/concurrency checks; i18n overflow QA. | M10, `OD-010` | Late discovery of WCAG or concurrency bugs | All 81 documented acceptance scenarios, WCAG 2.1 AA, and latency gates pass. |
| **12** | **Deployment & Final Validation** | Deploy frontend to Vercel, backend to Render, Neon production branch; configure backups/PITR & test restore drill; legal sign-off (`OD-008`); final PO UAT. | M11, `OD-008`, `OD-009` | Legal review or region mismatch | Production smoke tests & restore drill pass; PO signs off go-live. |
