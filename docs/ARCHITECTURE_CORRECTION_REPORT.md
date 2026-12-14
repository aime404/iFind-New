> **SUPERSEDED HISTORICAL DOCUMENT:** This Prompt 02 correction report is retained for historical audit traceability only. The authoritative current baseline is v1.4, documented in [FINAL_DOCUMENTATION_CLOSEOUT_REPORT.md](file:///Users/aime/Documents/iFind-New/docs/FINAL_DOCUMENTATION_CLOSEOUT_REPORT.md) and [FINAL_ARCHITECTURE_CONSISTENCY_REPORT.md](file:///Users/aime/Documents/iFind-New/docs/FINAL_ARCHITECTURE_CONSISTENCY_REPORT.md).

# iFind — Architecture Correction Report (Historical — Prompt 02)

**Revision Date:** 2026-12-14  
**Scope:** Documentation & Architecture Correction (Prompt 02 — No application code or DB changes)  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Summary of Review

A full audit of the 14 baseline planning documents in `docs/` against the authoritative root `MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md` confirmed that the root and `docs/` copies of the master specification are byte-for-byte identical, and all core technology decisions (React/Vite/TS/Tailwind, FastAPI, Neon PostgreSQL, SQLAlchemy 2.0, Alembic, scikit-learn, Cloudinary, Resend, Vercel, Render) are preserved.

However, the review identified **12 architectural, database, security, API, and operational gaps** where the initial planning baseline needed stronger data modeling, explicit state machines, durable async processing, and sharper permission boundaries.

---

## 2. Identified Issues & Corrections Applied

| # | Issue Identified | Correction Applied | Modified / Created Files |
| :-: | :--- | :--- | :--- |
| **1** | Single `users.campus_id` could not express multi-campus Admin assignments or Super Admin institution-wide scope. | Added `admin_campus_assignments` with partial unique active index; made `users.primary_campus_id` nullable for Super Admins/multi-campus Admins; documented backend campus-scope resolution. | `DATABASE_DESIGN.md`, `SYSTEM_ARCHITECTURE.md`, `API_SPECIFICATION.md`, `SECURITY_AND_PRIVACY_PLAN.md`, `FUNCTIONAL_REQUIREMENTS.md` |
| **2** | `custodian` was modeled as a base row in `roles`, conflating account role with Custodian authorization. | Removed `custodian` from `roles` (`student`, `staff`, `admin`, `super_admin` only); modeled Custodian as an explicit, campus- and exchange-point-scoped, revocable capability in `custodian_assignments` (supporting Staff & dedicated custodian accounts). | `DATABASE_DESIGN.md`, `SYSTEM_ARCHITECTURE.md`, `FUNCTIONAL_REQUIREMENTS.md`, `API_SPECIFICATION.md`, `SECURITY_AND_PRIVACY_PLAN.md` |
| **3** | `users.phone_number` and `users.registration_number` were `NOT NULL`, blocking optional identifiers. | Removed `NOT NULL` constraints and proposed normalized `user_identifiers` table with `UNIQUE (identifier_type, identifier_normalized)` preventing ambiguous login identifiers. | `DATABASE_DESIGN.md`, `FUNCTIONAL_REQUIREMENTS.md`, `API_SPECIFICATION.md`, `SECURITY_AND_PRIVACY_PLAN.md` |
| **4** | Reliance on in-memory FastAPI `BackgroundTasks` risked losing matching, emails, SMS, and retention scans on restart. | Designed a PostgreSQL-backed durable job queue / transactional outbox (`background_jobs`) using `SELECT ... FOR UPDATE SKIP LOCKED`, idempotency keys, retries, dead-lettering, and catch-up retention scans. | `SYSTEM_ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `USER_WORKFLOWS.md`, `TESTING_AND_ACCEPTANCE_CRITERIA.md` |
| **5** | `exchange_points` lacked a DB constraint enforcing one active official exchange point per campus and lifecycle replacement rules. | Added `point_type`, `status`, `replaced_by_id`, `retired_at`, and partial unique index `uq_one_active_official_exchange_point_per_campus`. | `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `FUNCTIONAL_REQUIREMENTS.md` |
| **6** | Custody accountability needed sharper separation of the 6 physical/admin actors and explicit Pathway A (no Custodian) support. | Distinguished supervisor, physical holder, transferrer, receiver, release authorizer, and collector; enforced atomic `custody_transfers` + `current_custodian_id` updates; modeled `handovers` without artificial Custodians for Pathway A. | `DATABASE_DESIGN.md`, `FUNCTIONAL_REQUIREMENTS.md`, `USER_WORKFLOWS.md`, `API_SPECIFICATION.md` |
| **7** | Claim evidence privacy and Custodian verification scoping were under-specified. | Restricted full `claim_evidence` to claimant & Admin/Super Admin; scoped Custodians to `verification_records.request_notes` only; required private Cloudinary folder + signed URLs + `CLAIM_EVIDENCE_ACCESSED` audit logs. | `SECURITY_AND_PRIVACY_PLAN.md`, `DATABASE_DESIGN.md`, `API_SPECIFICATION.md`, `FUNCTIONAL_REQUIREMENTS.md` |
| **8** | State transitions for listings, claims, custody, handovers, and unclaimed disposition lacked formal state machines. | Defined 5 formal state machines specifying valid states, allowed transitions, actors, conditions, audit events, invalid transitions, and failed-collection/return-to-custody handling. | `FUNCTIONAL_REQUIREMENTS.md`, `USER_WORKFLOWS.md` |
| **9** | `API_SPECIFICATION.md` was an endpoint inventory rather than an implementation-ready contract. | Expanded with request/response schemas, error envelope, campus-scope rules, audit events, state transitions, and full WebSocket protocol spec. | `API_SPECIFICATION.md` |
| **10** | Notification delivery lacked explicit retry/provider-response tracking. | Added `notification_deliveries` table and full delivery lifecycle (creation -> channel/pref resolution -> dispatch -> retry -> dead-letter). | `DATABASE_DESIGN.md`, `FUNCTIONAL_REQUIREMENTS.md`, `USER_WORKFLOWS.md` |
| **11** | Traceability and negative/concurrency tests needed expansion. | Created `REQUIREMENTS_TRACEABILITY_MATRIX.md` and added all 18 specific positive/negative test scenarios. | `REQUIREMENTS_TRACEABILITY_MATRIX.md`, `TESTING_AND_ACCEPTANCE_CRITERIA.md`, `DEVELOPMENT_ROADMAP.md` |
| **12** | Python 3.14.10 wheel risk and `task-5` exit code 1 needed formal documentation. | Documented `which` exit code 1 root cause from `task-5.log` and recommended Python 3.12/3.13 (`PROPOSED`) with Milestone 3 wheel checks. | `ENVIRONMENT_READINESS_REPORT.md`, `OPEN_DECISIONS.md` |

---

## 3. Decisions Requiring Product Owner Approval

All new architectural proposals are labeled `PROPOSED — REQUIRES PRODUCT OWNER APPROVAL` across the docs and consolidated in `OPEN_DECISIONS.md` (`OD-011`):
1. Adoption of normalized `user_identifiers` table over nullable columns on `users`.
2. Adoption of PostgreSQL-backed `background_jobs` transactional outbox over Redis for MVP.
3. Adoption of `notification_deliveries` per-channel attempt tracking table.
4. Target Python version standardization (later finalized as **Python 3.13** in v1.2/v1.4).
5. UUID primary keys across core tables.

All institutional policy unknowns (`OD-001` through `OD-010`) remain preserved as `UNRESOLVED — INSTITUTIONAL POLICY REQUIRED`.
