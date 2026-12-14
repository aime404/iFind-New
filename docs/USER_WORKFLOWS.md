# iFind — User Workflows

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Workflows  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Registration, Email Verification & Institutional Eligibility

1. User registers (personal or institutional email, optional phone with no SMS verification, optional/conditional registration number). System sends single-use, time-limited email verification link via Resend.
2. User confirms email via `POST /auth/verify-email` (separate from institutional eligibility).
3. **Immediate Reporting:** User can immediately browse/search and submit Lost/Found reports without waiting for institutional approval.
4. **Manual Institutional Verification:** User submits application (`institutional_verification_applications`). Unlimited reapplications allowed—each creates a distinct historical record receiving a fresh Admin review. Users receive decision notifications only (no progress tracker).

---

## 2. Reporting, Photo Moderation, Matching & Claims

1. Public reports expose only general description, category, approximate location, and date—distinguishing features remain private. Uploaded photos undergo automated checks and moderation.
2. Durable `smart_matching` job generates suggestions (never proving ownership).
3. Verified claimant submits claim with 7 supported evidence types; Admin compares competing claims (atomic lock), optionally requests scoped Custodian physical verification, and decides (`approved`, `rejected`, `disputed`, `inconclusive_held`).
4. Directly affected parties may appeal ownership decisions with no fixed deadline, reviewed independently by a different senior reviewer or appeals panel.

---

## 3. Independent Handover Pathways (A & B) & After-Hours Custody

- **Pathway A (Direct Finder-to-Owner — No Custodian):**
  1. Admin approves claim (`handovers.pathway = direct_handover`).
  2. Authenticated Finder calls `POST /handovers/{id}/confirm-release`.
  3. Authenticated Approved Owner calls `POST /handovers/{id}/confirm-receipt`.
  4. Receipt generated **only** after both independent confirmations.
- **Pathway B (Custodian-Managed — Official Exchange Point):**
  1. Item deposited during UNILAK working hours (or at secure controlled-access after-hours facility, logged into custody with separate validated `physically_received_by`, JWT-derived `intake_registered_by`, and authorized `current_custodian_id`). If receiver differs from registrar, receiver independently acknowledges via `POST /custody/{id}/acknowledge-receipt` (session or CSPRNG single-use PIN delivered only to the named receiver via in-app/email; resend invalidates prior PINs; delivery failure leaves intake `pending_acknowledgement`) or Admin records an attributable eligible-staff `witness_exception` before intake is marked verified.
  2. Any transfer requires permanent Custodian or valid temporary Staff authorization (`temporary_custody_authorizations`).
  3. After Admin claim approval, collection occurs during normal UNILAK working hours (after-hours collections deferred to next working day).
  4. Authenticated Custodian calls `POST /handovers/{id}/confirm-release`; Authenticated Owner calls `POST /handovers/{id}/confirm-receipt`. Receipt generated **only** after both confirmations.

---

## 4. Account Deactivation, Permanent Deletion & Legal Holds

1. User requests deactivation with current password (no separate email confirmation); system blocks if unresolved obligations exist.
2. 7-calendar-day grace period begins (no extra reminders); user can cancel anytime for immediate restoration without Admin approval.
3. On expiry, `deactivation_finalize` acquires `users FOR UPDATE`, revalidates `deactivation_pending`, grace expiry, no cancellation, obligations, and deterministic `legal_hold_scope_targets` (fail-safe preservation on evaluation error), deletes unheld Cloudinary assets and dependent data with `deletion_checkpoints`, pseudonymizes legally required accountability records, and commits permanent deletion of `users` + `user_identifiers` (irreversible boundary). If cancellation wins `users FOR UPDATE` first, no deletion occurs.
4. When an active legal hold is later released (`POST /admin/legal-holds/{id}/release` with mandatory reason), the hold record is preserved (`status = 'released'`) and `legal_hold_resumption` re-evaluates other active holds and retention rules before resuming any eligible deletion.
