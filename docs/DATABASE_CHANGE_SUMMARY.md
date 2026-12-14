> **SUPERSEDED HISTORICAL DOCUMENT:** Retained for v1.0->v1.1 historical audit traceability only. The authoritative v1.4 database baseline is [DATABASE_DESIGN.md](file:///Users/aime/Documents/iFind-New/docs/DATABASE_DESIGN.md).

# iFind — Database Change Summary (Historical — Prompt 02)

**Revision Date:** 2026-12-14  
**Comparison:** [DATABASE_DESIGN.md](file:///Users/aime/Documents/iFind-New/docs/DATABASE_DESIGN.md) v1.0 -> v1.1 (Planning-only; no migrations generated)

---

## 1. Summary of Structural Changes

| Area | Old Design (v1.0) | Revised Design (v1.1) | Rationale |
| :--- | :--- | :--- | :--- |
| **User Campus Scope** | `users.campus_id NOT NULL` | `users.primary_campus_id NULL` + **`admin_campus_assignments`** | Supports multi-campus Admins and institution-wide Super Admins without forcing a single campus. |
| **Roles vs. Custodian** | `roles` included `custodian` | `roles` = `student`, `staff`, `admin`, `super_admin`; added `users.is_dedicated_custodian` + enhanced **`custodian_assignments`** (`status`, `valid_from`, `valid_until`, `revocation_reason`) | Custodian is an explicit, campus-scoped, revocable capability—not a base role or Admin privilege. |
| **Account Identifiers** | `users.phone_number NOT NULL`, `users.registration_number NOT NULL` | Removed from `users`; added **`user_identifiers`** (`identifier_type`, `identifier_raw`, `identifier_normalized`, `is_verified`) | Supports personal email, optional phone/reg_no, normalized uniqueness, and multi-identifier login. |
| **Exchange Points** | `exchange_points` lacked uniqueness/retirement constraints | Added `point_type`, `status`, `replaced_by_id`, `retired_at` + partial unique index `uq_one_active_official_exchange_point_per_campus` | Enforces max 1 active official central exchange point per campus while preserving historical custody records. |
| **Custody & Handovers** | `custody_records` & `handovers` lacked explicit supervisor/status separation | Added `admin_supervisor_id`, `disposition_status` on `custody_records`; added `handovers.status` (`pending_confirmation`, `partially_confirmed`, `completed`, `cancelled`, `failed_collection`), `authorized_by_admin_id`, `failure_or_cancel_reason` | Distinguishes all 6 custody/handover actors, supports failed-collection return to custody, and requires zero Custodian rows for Pathway A. |
| **Claims & Evidence** | `claims` lacked `release_authorized_by/at`; `claim_evidence` lacked upload/retention metadata | Added `release_authorized_by`, `release_authorized_at` on `claims`; added `mime_type`, `file_size_bytes`, `retention_until` on `claim_evidence` | Strengthens release authorization traceability and private evidence governance. |
| **Async Jobs & Notifications** | No job table; single `notifications` table | Added **`background_jobs`** (outbox/queue) and **`notification_deliveries`** (per-channel attempts/retries/dead-letter) | Eliminates silent loss of in-memory `BackgroundTasks` and tracks real provider delivery status. |

---

## 2. Key Indexes, Uniqueness & Transactional Rules

- **Unique Constraints Added:**
  - `uq_one_active_official_exchange_point_per_campus` on `exchange_points(campus_id) WHERE point_type = 'official_central' AND status = 'active'`
  - `uq_active_admin_campus` on `admin_campus_assignments(admin_user_id, campus_id) WHERE status = 'active'`
  - `uq_active_custodian_campus` on `custodian_assignments(user_id, campus_id) WHERE status = 'active'`
  - `UNIQUE (identifier_type, identifier_normalized)` on `user_identifiers`
  - `UNIQUE (idempotency_key)` on `background_jobs`
- **Transactional Boundaries:**
  - Custody transfer (`custody_transfers` insert + `custody_records.current_custodian_id` update + `audit_logs` insert) executes in one ACID transaction.
  - Claim approval (`claims` update + competing claims `superseded` + `claim_decisions` insert + `reports.listing_status` update + `audit_logs` insert) executes in one ACID transaction.
  - Accountability tables (`audit_logs`, `custody_transfers`, `claim_decisions`, `handovers`) enforce `ON DELETE RESTRICT` to prevent silent history deletion.
