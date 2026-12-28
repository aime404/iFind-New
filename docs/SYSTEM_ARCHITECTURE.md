# iFind — System Architecture

**Document Version:** 1.5  
**Revision Date:** 2026-12-28  
**Status:** Milestone 1 Verified Architecture Baseline  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Architectural Style & Principles

iFind uses a **Modular Monolith** architecture (`APPROVED PRODUCT DECISION`):
- Single deployable **Python 3.14 + FastAPI** backend with strict internal module boundaries (`auth`, `users`, `reports`, `matching`, `claims`, `custody`, `messaging`, `notifications`, `moderation`, `admin`, `jobs`).
- Clean separation between domain services, SQLAlchemy 2.0 models, Pydantic v2 schemas, and external provider adapters.

```mermaid
flowchart LR
    Client["Student/Staff Web (apps/web · React+Vite+TS)\nAdmin Console (apps/admin · React+Vite+TS)\nFuture Mobile (apps/mobile · React Native+Expo)"]
    API["FastAPI Modular Monolith (REST + WebSockets)\nPython 3.14 · Hosted on Render"]
    Worker["Durable Outbox Worker (PostgreSQL-Backed)\nSELECT FOR UPDATE SKIP LOCKED"]
    DB[("Neon PostgreSQL\nPooled (App) / Direct (Alembic)")]
    Cloud["Cloudinary\n(Public Reports & Private Evidence)"]
    Email["Resend\n(Transactional Email Only — No SMS)"]
    ML["scikit-learn Engine\n(TF-IDF + Contextual Scoring)"]

    Client -- "HTTPS REST / WSS (Single-Use Ticket)" --> API
    API -- "SQLAlchemy 2.0 (Pooled)" --> DB
    API -- "Enqueue Outbox Job (Same TX)" --> DB
    Worker -- "Poll / Retry / Dead-Letter" --> DB
    Worker -- "Compute Matches" --> ML
    Worker -- "Email API" --> Email
    API -- "Auto-Check & Signed Upload" --> Cloud
```

---

## 2. Technology Stack (`APPROVED PRODUCT DECISION`)

| Layer | Approved Technology | Responsibility |
| :--- | :--- | :--- |
| **Frontend (User & Admin)** | React, Vite, TypeScript, Tailwind CSS | `apps/web/` (Student/Staff) & `apps/admin/` (Admin/Super Admin), i18n (`en`, `rw`, `fr`), WebSocket client. |
| **Mobile (Future Phase)** | React Native, Expo | `apps/mobile/` (Android & iOS) sharing the exact same FastAPI APIs, RBAC, and business rules. |
| **Backend** | **Python 3.14**, FastAPI, Uvicorn | REST APIs, WebSocket server, RBAC & campus-scope enforcement, business workflows, audit logging. |
| **ORM & Migrations** | SQLAlchemy 2.0, Alembic | Relational mapping, ACID transactions, versioned schema migrations. |
| **Database** | PostgreSQL hosted on **Neon** | Authoritative persistence + durable outbox job queue (separate project/DB from old iFind). |
| **Authentication** | JWT (Access + Refresh) + `bcrypt` | Stateless access verification, stateful refresh rotation/revocation, single-use email & WS tickets. |
| **Smart Matching** | Python + `scikit-learn` | TF-IDF vectorization, cosine similarity, contextual scoring (category, location, date). |
| **Media Storage** | Cloudinary | Public report photos (with automated privacy/content check) and private/signed claim evidence. |
| **Notifications** | **In-app** (PostgreSQL) + **Resend** (Email) | **No SMS OTPs, SMS notifications, or SMS provider integration.** |
| **Hosting** | Vercel (Frontend), Render (Backend) | Managed TLS, CI/CD from GitHub, environment-isolated deployments. |

---

## 3. Authorization, Custody & Account Lifecycle Architecture

1. **Roles vs. Permanent Custodian vs. Temporary Custody Authorization:**
   - Base roles (`roles`): `student`, `staff`, `admin`, `super_admin`.
   - **Permanent Custodian (`custodian_assignments`):** Explicit, campus-wide or exchange-point-specific, revocable capability for Staff or dedicated Custodian accounts.
   - **Temporary Custody Authorization (`temporary_custody_authorizations`):** Explicit, time-limited, campus/exchange-point-scoped, revocable authorization for eligible university Staff to perform permitted custody transfers—never grants Admin or Super Admin privileges.
2. **Independent Handover Confirmation Architecture:**
   - Pathway A (direct finder-to-owner) and Pathway B (custodian-managed) are strictly separate.
   - Server derives actor identity solely from the authenticated session; two distinct authenticated actor confirmations are required before generating a handover receipt.
3. **Deactivation, Permanent Deletion & Legal Holds:**
   - After the 7-day grace period and obligation recheck, `deactivation_finalize` permanently deletes the user account, `user_identifiers`, credentials, and unnecessary personal data, while preserving legally/institutionally required accountability records (minimized/pseudonymized) and respecting active `legal_holds`.
4. **WebSocket Single-Use Ticket Architecture:**
   - Authenticated REST endpoint issues a short-lived, single-use ticket (`ws_connection_tickets`) with origin validation and replay protection. Long-lived JWTs are never placed in WebSocket URLs or logs.

---

## 4. Mandatory Neon PostgreSQL & Durable Outbox (`APPROVED PRODUCT DECISION`)

- **Neon Environments:** Separate Neon project from legacy iFind; isolated `development`, `staging`, `production` branches. `DATABASE_URL` (`-pooler`) for runtime; `DIRECT_DATABASE_URL` (non-pooled) for Alembic migrations.
- **Durable Outbox (`background_jobs`):** PostgreSQL-backed queue (`SELECT ... FOR UPDATE SKIP LOCKED`) with `idempotency_key`, exponential backoff, dead-lettering, and catch-up scans (`retention_review_scan`, `deactivation_finalize`).
