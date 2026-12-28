# iFind — Functional Requirements Specification

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Baseline  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Authentication, Identity, Eligibility & Account Lifecycle (`FR-AUTH`)

- **`FR-AUTH-001` Registration (`APPROVED`):** Personal email accepted (no institutional domain required); optional phone (no SMS verification); optional/conditional registration number. Normalized in `user_identifiers` with max 1 active primary per `(user_id, identifier_type)`. Triggers single-use `email_verification_tokens` via Resend.
- **`FR-AUTH-002` Explicit Login (`APPROVED`):** User selects `identifier_type` (`email`, `registration_number`, `phone_number`) + `identifier` + `password`.
- **`FR-AUTH-003` Institutional Eligibility & Email Verification (`APPROVED`):**
  - Email verification (`POST /auth/verify-email`) uses CSPRNG single-use time-limited token; resend invalidates prior unused tokens; **does not grant institutional eligibility**.
  - Institutional eligibility uses manual Admin review. Each submission creates a distinct historical `institutional_verification_applications` record (unlimited reapplications, fresh review each time, rejection explanation, corrected resubmission). Users receive decision notifications only (no progress tracker); Admins have internal status tracking.
- **`FR-AUTH-004` Profile & Primary Email Swap (`APPROVED`):** Replacement email must be verified before swapping `is_primary = TRUE`. `role`, `eligibility_status`, and `registration_number` are immutable by users.
- **`FR-AUTH-005` Password & Session Management (`APPROVED`):** Password change/reset, session revocation, mandatory security notices.
- **`FR-AUTH-006` Permanent Custodian Authorization (`APPROVED`):** Explicit, campus-wide (`exchange_point_id = NULL`) or exchange-point-specific, revocable `custodian_assignments` for Staff or dedicated Custodians. Never grants Admin privileges.
- **`FR-AUTH-007` Multi-Campus Admin & Super Admin (`APPROVED`):** `admin_campus_assignments` (enforcing `role = admin`); Super Admin institution-wide.
- **`FR-AUTH-008` Graduated Misconduct Enforcement (`APPROVED`):** `warning`, `temporary_restriction`, `suspension` (freezes active claims, messaging, reporting, recovery), `termination`. Reinstatement restores frozen access. Disciplinary appeals reviewed by original Admin while restrictions stay active.
- **`FR-AUTH-009` Account Deactivation & Permanent Deletion (`APPROVED`):** User-requested with current-password confirmation (no separate email confirmation). Blocked while unresolved obligations remain. 7-calendar-day grace period (immediate cancellation without Admin approval; no extra reminders). Durable `deactivation_finalize` job (`idempotency_key`, `SELECT ... FOR UPDATE SKIP LOCKED`, `deletion_checkpoints` for partial-failure resumption) rechecks obligations, evaluates scoped `legal_holds`, permanently deletes `users`, `user_identifiers` (released only at final commit), credentials, and unheld Cloudinary/personal data, pseudonymizes legally required accountability records, and logs `USER_ACCOUNT_PERMANENTLY_DELETED`. Fresh registration & verification permitted afterwards without restoring old privileges.
- **`FR-AUTH-010` Temporary Custody Authorization (`APPROVED`):** Dedicated `temporary_custody_authorizations` for eligible university Staff (explicit, campus/exchange-point scoped, time-limited, revocable, auditable; 8-step backend check before transfer; never grants Admin/Super Admin).

---

## 2. Reporting, Photo Privacy & Public Redaction (`FR-REP`)

- **`FR-REP-001` Immediate Reporting (`APPROVED`):** All active registered users may submit lost/found reports immediately without waiting for institutional approval. *(Access to claims, private evidence, messaging, and collection remains gated—tracked as `PROPOSED DEFAULT` `OD-012`.)*
- **`FR-REP-002` Public Information & Redaction (`APPROVED`):** Public reports expose **only** general description, category, approximate location, and date. **Distinguishing characteristics, hidden features, serial numbers, PII, and private evidence are never exposed publicly.**
- **`FR-REP-003` Browse, Search & Filter (`APPROVED`):** Distinct `listing_status` and `custody_status` displayed.
- **`FR-REP-004` Photo Privacy & Moderation (`APPROVED`):** Automated image checks, user warnings, authorized moderation (`approved`, `flagged`, `removed`), strict separation between `report_images` and private `claim_evidence`.

---

## 3. Smart Matching (`FR-MATCH`) & Claims (`FR-CLM`)

- **`FR-MATCH-001`–`002` (`APPROVED`):** `scikit-learn` TF-IDF + cosine + contextual scoring via `background_jobs`; never proves ownership.
- **`FR-CLM-001`–`003` (`APPROVED`):** 7 evidence types (`description`, `hidden_feature`, `photograph`, `receipt`, `serial_number`, `purchase_record`, `identifying_mark`); atomic claim locking; `inconclusive_held` outcome; independent ownership appeals (no fixed deadline, reviewed by different senior reviewer/panel).

---

## 4. Custody, After-Hours, Exchange-Point Replacement & Independent Handovers (`FR-CUST`, `FR-UNCL`)

- **`FR-CUST-001` Intake, Receiver Acknowledgement, Optional QR & After-Hours (`APPROVED`):** Normal operations follow UNILAK working hours; secure controlled-access facility for after-hours deposits; **after-hours collections deferred until next normal working day**. `intake_registered_by` derived from JWT; `physically_received_by` validated as eligible university staff (never grants Custodian authority); `current_custodian_id` assigned only via permanent or temporary custody authorization. If `physically_received_by != intake_registered_by`, intake stays `pending_acknowledgement` until the named receiver confirms (`staff_session_ack` or single-use 15-min `custody_receiver_pins` with max 5 attempts) or an Admin records an attributable `witness_exception`. QR codes are optional and Admin-determined (`qr_enabled`), containing only an opaque non-sensitive reference and never PII or private ownership evidence.
- **`FR-CUST-002` Atomic Custody Transfer (`APPROVED`):** Validates permanent or temporary custody authorization, updates `custody_transfers` + `current_custodian_id` atomically.
- **`FR-CUST-003` & `FR-CUST-004` Independent Handover Confirmations (`APPROVED`):**
  - **Pathway A (Direct):** No Custodian required. Authenticated Finder confirms giving; authenticated Owner confirms receipt. Receipt generated **only** after both independent confirmations.
  - **Pathway B (Custodian-Managed):** Authenticated Custodian confirms physical release (during working hours); authenticated Owner confirms collection. Receipt generated **only** after both independent confirmations. Cancelled handovers cannot be completed.
- **`FR-CUST-005` Exchange-Point Closure/Replacement (`APPROVED`):** Controlled transition (`exchange_point_transitions`) identifying outstanding items, custody responsibilities, replacement point, and transfer confirmations—preventing orphaned records.
- **`FR-UNCL-001` Retention & Disposition (`APPROVED`):** Catch-up `retention_review_scan`; never auto-disposes; requires explicit authorized approval.

---

## 5. Messaging (`FR-MSG`), Notifications (`FR-NOTIF`), Legal Holds, i18n & Admin

- **`FR-MSG-001`–`002` (`APPROVED`):** Single-use WS ticket + origin validation + replay protection; canonical conversations; `user_blocks`; configurable retention + scoped `legal_holds` preserving held messages/attachments/evidence, with explicit `POST /admin/legal-holds/{id}/release` triggering `legal_hold_resumption` (re-evaluating other active holds & retention before resuming deletion).
- **`FR-NOTIF-001`–`002` (`APPROVED`):** **In-app and Resend Email only (no SMS).** Tracks `accepted_by_provider` vs `delivered`; retries via `background_jobs`; mandatory security notices non-disableable.
- **`FR-I18N-001` & `FR-ADM-001`–`003` (`APPROVED`):** `en`/`rw`/`fr` i18n; live DB dashboards & audited exports.
