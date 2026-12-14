# iFind — Security and Privacy Plan

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Security Baseline  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Access Control, Temporary Custody & Handover Security

- **Backend-Enforced RBAC:** All permissions (`student`, `staff`, `admin`, `super_admin`) enforced in FastAPI service/dependency layers.
- **Permanent vs. Temporary Custody Authorization:** Permanent (`custodian_assignments`) and temporary (`temporary_custody_authorizations`) are strictly separated. Before any custody transfer, backend executes the 8-step validation (authenticate, eligible staff, active/unrevoked auth, within `[effective_start_at, expires_at]`, campus/exchange-point scope match, operation permitted, record transaction + auth ref).
- **Custody Intake Receiver Validation & PIN Delivery:** `intake_registered_by` is derived strictly from JWT; `physically_received_by` is validated as an eligible university staff member (never an arbitrary ID) and does not grant Custodian authority. When `physically_received_by != intake_registered_by`, the receiver must independently acknowledge receipt (`staff_session_ack` or CSPRNG SHA-256-hashed `custody_receiver_pins` delivered **only** to the named receiver via in-app/Resend email—never to the registrar, logs, or URLs; resend invalidates prior unused PINs; delivery failure leaves intake `pending_acknowledgement`)—or an Admin must record an attributable `witness_exception` (eligible staff witness, mandatory reason & evidence).
- **Independent Handover Confirmation Security:** Server derives actor identity solely from JWT; rejects cross-actor confirmations and pathway/role mismatches; generates receipt only after both valid independent confirmations.

---

## 2. Account Deletion, Data Lifecycle & Legal Holds

- **Deletion Workflow & Concurrency Contract (`deactivation_finalize`):** Both `POST /users/me/deactivate/cancel` and `deactivation_finalize` serialize on `users FOR UPDATE` (lock order: `background_jobs` -> `users FOR UPDATE`). Claiming a job never authorizes deletion; immediately before irreversible deletion, the worker revalidates `account_status == 'deactivation_pending'`, grace expiry, no cancellation, obligations, and `legal_hold_scope_targets`. If cancellation wins, no deletion occurs; once the irreversible final commit (`users` + `user_identifiers` deletion) completes, cancellation returns `ACCOUNT_ALREADY_DELETED`.
- **Machine-Readable Legal Holds (`legal_holds` + `legal_hold_scope_targets`):** Evaluates structured targets (`exact_only` or `include_children_and_assets`) deterministically without parsing free-text `scope_description`. Protects shared external assets (`external_asset_refs`) and newly added child records while active. On any scope-evaluation error or unknown entity type, **fail-safe preservation** applies and `LEGAL_HOLD_SCOPE_EVALUATION_ERROR` is audited. Releasing a hold (`POST /admin/legal-holds/{id}/release`, mandatory `release_reason`, row preserved) triggers `legal_hold_resumption`.

### Data-Lifecycle & Deletion Matrix (`UNRESOLVED — INSTITUTIONAL POLICY REQUIRED` for exact UNILAK retention periods)

| Data Category | Normal Deletion Behavior (Post-7-Day Grace) | Legal / Institutional Retention Exception | External Asset Treatment | Re-Registration Impact |
| :--- | :--- | :--- | :--- | :--- |
| **User Account & Auth** (`users`, `user_identifiers`, `user_sessions`, `email_verification_tokens`, `notification_preferences`, profile) | Permanently deleted (`ON DELETE CASCADE`); tokens invalidated. | Active account is never retained solely for history; `ON DELETE SET NULL` + pseudonymization used on retained logs. | Profile avatar deleted from Cloudinary. | Identifiers released & reusable; fresh verification required; old privileges not restored. |
| **Institutional Verification** (`institutional_verification_applications`, `submitted_data`, `supporting_docs`) | Personal JSON data & supporting docs purged if no retention/hold applies. | Retained & access-restricted when required by UNILAK audit policy (`OD-007`) or active `legal_holds`. | Supporting docs deleted from Cloudinary unless held. | Fresh application required; prior decisions remain historically traceable if retained. |
| **Reports & Images** (`reports`, `report_images`) | Unlinked/open personal reports deleted or anonymized (`reporter_id = NULL`); resolved/custody-linked reports anonymized. | Custody-linked or held reports retained without unnecessary reporter PII. | Orphaned public/flagged Cloudinary images deleted unless held. | No automatic ownership/listing link restored. |
| **Claims & Evidence** (`claims`, `claim_evidence`, `claim_decisions`, `claim_appeals`) | Unneeded claimant evidence deleted; `claim_decisions` & appeals preserved anonymized (`decider_pseudonym`). | Held or institutionally required dispute/decision evidence retained under `OD-007` & `legal_holds`. | Private `claim_evidence` Cloudinary files deleted unless held. | No prior claim access restored. |
| **Messaging & Attachments** (`conversations`, `messages`, `user_blocks`, `message_reports`) | User membership removed/anonymized; non-held message bodies & attachments purged per policy (`OD-007`). | Messages/attachments under `legal_holds` or moderation investigation preserved intact. | Message attachment Cloudinary files deleted unless held. | Fresh account starts with empty inbox. |
| **Custody, Handovers & Audit** (`custody_records`, `custody_transfers`, `handovers`, `handover_confirmations`, `audit_logs`) | **Never destroyed** for accountability; user FKs set `NULL` with `actor_pseudonym` preserved. | Retained per UNILAK institutional/legal policy (`OD-007`/`OD-008`) and `legal_holds`. | Custody intake photos retained while custody/retention/hold applies. | Historical accountability preserved without linking to new account. |
| **Notifications & Outbox** (`notifications`, `notification_deliveries`, `background_jobs`) | Pending/scheduled jobs for deleted user cancelled/invalidated; personal payloads purged. | Minimal operational delivery status metadata retained if required. | N/A | Fresh notification preferences initialized. |

---

## 3. Public Redaction, Photo Moderation & WebSocket Security

- **Public Redaction:** Exposes only general description, category, approximate location, and date—never `distinguishing_features`, serial numbers, PII, or `claim_evidence`.
- **Photo Moderation:** Automated image checks, user warnings, and Admin moderation (`report_images.moderation_status`).
- **WebSocket Tickets:** Single-use REST-issued tickets (`ws_connection_tickets`) with `Origin` validation and replay protection; no long-lived JWTs in URLs.
- **Notifications:** **In-app and Resend Email only (no SMS)**.
- **Legal Review (`OD-008`):** Formal legal review against Rwanda Law No. 058/2021 and UNILAK policies is required before production launch.
