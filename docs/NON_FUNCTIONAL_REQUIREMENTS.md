# iFind — Non-Functional Requirements Specification

**Document Version:** 1.2  
**Revision Date:** 2026-12-14  
**Status:** Aligned Baseline  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Performance & Scalability (`NFR-PERF`)

| ID | Requirement | Target / Specification | Verification Method |
| :--- | :--- | :--- | :--- |
| `NFR-PERF-001` | **API Response Latency** | Standard authenticated REST reads (`GET /reports`, `/claims`) p95 < 400 ms under normal campus load (excluding cold-start wakeups). | API benchmark / load test (Milestone 11). |
| `NFR-PERF-002` | **WebSocket Message Delivery** | Real-time chat message delivery < 500 ms end-to-end when both clients are connected. | WebSocket integration test. |
| `NFR-PERF-003` | **Smart Matching Execution** | Asynchronous/background matching for a new report completes within 5 seconds for up to 10,000 active reports. | `scikit-learn` benchmark test. |
| `NFR-PERF-004` | **Frontend Initial Load** | Vite production bundle gzipped initial JS < 250 KB (excluding lazy-loaded admin/chart routes); First Contentful Paint < 2.0s on 4G. | Lighthouse / Vite bundle analyzer. |
| `NFR-PERF-005` | **Database Connection Efficiency** | Use Neon pooled connection string (`-pooler`) for FastAPI traffic with bounded SQLAlchemy pool sizes to prevent connection exhaustion. | Config review & load test. |

---

## 2. Security & Privacy (`NFR-SEC`)

| ID | Requirement | Target / Specification | Verification Method |
| :--- | :--- | :--- | :--- |
| `NFR-SEC-001` | **Backend-Enforced RBAC** | 100% of authorization checks enforced on FastAPI backend; frontend role checks are UI-only convenience. | Automated RBAC authorization test suite. |
| `NFR-SEC-002` | **Campus Data Isolation** | Every campus-scoped query filters by `campus_id`; cross-campus access by non-Super-Admin returns `403 Forbidden`. | Cross-campus isolation tests. |
| `NFR-SEC-003` | **Password Security** | Passwords hashed with `bcrypt` (cost factor >= 12); never stored or logged in plaintext. | Code inspection & unit test. |
| `NFR-SEC-004` | **Token & Session Security** | Short-lived JWT access tokens (e.g., 15 min) + rotated refresh tokens; refresh token revocation stored server-side. | Auth integration tests. |
| `NFR-SEC-005` | **Evidence & PII Confidentiality** | Public endpoints never expose `registration_number`, `email`, `phone`, or private claim evidence. | API schema & response inspection tests. |
| `NFR-SEC-006` | **Secure File Upload Validation** | Server-side MIME magic-byte verification, file size cap, sanitized filenames, and isolated Cloudinary folders (private/signed URLs for claim evidence). | Upload security tests. |
| `NFR-SEC-007` | **Rate Limiting & Input Validation** | Strict Pydantic v2 validation on all inputs; rate limiting on `/auth/login`, `/auth/register`, `/auth/password-reset`, and claim/message endpoints. | Rate-limit & fuzz tests. |
| `NFR-SEC-008` | **Audit Trail Completeness** | Immutable audit log entries for all identity, eligibility, role, claim decision, custody, handover, disposition, and export actions. | Audit log integration tests. |

---

## 3. Reliability, Availability & Data Integrity (`NFR-REL`)

| ID | Requirement | Target / Specification | Verification Method |
| :--- | :--- | :--- | :--- |
| `NFR-REL-001` | **ACID Transactions** | Multi-step state changes (e.g., claim approval + competing claim rejection, custody transfer, handover completion) execute in atomic DB transactions. | Transaction rollback tests. |
| `NFR-REL-002` | **Neon Idle-Compute Resilience** | Backend implements SQLAlchemy `pool_pre_ping=True` and bounded retry logic to handle Neon serverless compute auto-suspend/cold-start gracefully. | Connection resilience test. |
| `NFR-REL-003` | **Notification Failure Isolation** | External email provider (Resend) outages must not fail core database transactions; failed deliveries are logged and queued for retry in `background_jobs`. | Fault-injection test. |
| `NFR-REL-004` | **Backup & Recovery** | Neon Point-in-Time Recovery (PITR) / automated snapshots configured per environment; documented restore drill prior to production launch. | Backup/restore runbook verification. |

---

## 4. Usability, Accessibility & Internationalization (`NFR-UX`)

| ID | Requirement | Target / Specification | Verification Method |
| :--- | :--- | :--- | :--- |
| `NFR-UX-001` | **Responsive Web Support** | Full functional parity across Desktop (>= 1280px), Tablet (768px–1279px), and Mobile (360px–767px) viewports. | Cross-viewport UI testing. |
| `NFR-UX-002` | **Accessibility (WCAG 2.1 AA)** | Keyboard navigation, visible focus rings, semantic HTML, ARIA labels, `>= 4.5:1` text contrast, alt text on images. | Automated axe/Lighthouse audit + keyboard walkthrough. |
| `NFR-UX-003` | **Trilingual Localization** | Complete UI and notification support for English (`en`), Kinyarwanda (`rw`), and French (`fr`) via single i18n framework with zero layout overflow. | Locale switching & overflow QA. |
| `NFR-UX-004` | **Zero-Mock Policy** | Zero hardcoded/fake statistics, placeholder lists, or non-functional buttons in any committed milestone build. | Milestone acceptance review. |

---

## 5. Maintainability & Portability (`NFR-MNT`)

| ID | Requirement | Target / Specification | Verification Method |
| :--- | :--- | :--- | :--- |
| `NFR-MNT-001` | **Modular Monolith Boundaries** | Clear module separation (`auth`, `users`, `reports`, `matching`, `claims`, `custody`, `messaging`, `notifications`, `admin`) enabling future service extraction or mobile API reuse. | Architecture & code review. |
| `NFR-MNT-002` | **Provider Abstraction** | Email (Resend) and Storage (Cloudinary) accessed via clean service interfaces so providers can be swapped without domain rewrites. | Interface review. |
| `NFR-MNT-003` | **Schema Migration Discipline** | 100% of PostgreSQL schema changes managed via versioned Alembic migrations run over a direct (non-pooled) Neon connection. | Migration dry-run check. |
| `NFR-MNT-004` | **Environment Parity & Isolation** | Strict separation of `development`, `staging`, and `production` Neon databases, Cloudinary folders, and secrets via environment variables. | Deployment config audit. |
