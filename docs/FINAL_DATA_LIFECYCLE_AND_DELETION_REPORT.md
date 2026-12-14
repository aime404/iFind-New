# iFind — Final Data Lifecycle and Deletion Report (v1.4)

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Authoritative References:** [SECURITY_AND_PRIVACY_PLAN.md](file:///Users/aime/Documents/iFind-New/docs/SECURITY_AND_PRIVACY_PLAN.md) §2 & [DATABASE_DESIGN.md](file:///Users/aime/Documents/iFind-New/docs/DATABASE_DESIGN.md) §1, §2.5

---

## 1. Account Deletion Workflow
1. User requests deactivation with **current-password confirmation** (no separate email confirmation required).
2. System checks unresolved obligations (active claims, pending handovers, custody responsibilities, open disputes); blocks (`409`) if any exist.
3. Account enters `deactivation_pending` for a **7-calendar-day grace period** (no additional grace-period reminders sent).
4. User may cancel anytime via `POST /users/me/deactivate/cancel`, which acquires `users FOR UPDATE`, restores `active` access immediately without Admin approval, and marks any `pending`/`processing` `deactivation_finalize` job `cancelled`.
5. Upon expiry (`deactivation_effective_at <= NOW()`), `deactivation_finalize` acquires `background_jobs` (`FOR UPDATE SKIP LOCKED`) then `users FOR UPDATE` (claiming a job does not authorize deletion). It revalidates `account_status == 'deactivation_pending'`, grace expiry, no cancellation, obligations, and deterministic `legal_hold_scope_targets` (fail-safe preservation on evaluation error), deletes unheld Cloudinary assets and dependent data with `deletion_checkpoints`, pseudonymizes legally required accountability records, and commits permanent deletion of `users` + `user_identifiers` (the irreversible commit boundary; post-commit cancellation returns `ACCOUNT_ALREADY_DELETED`).

## 2. Data-Lifecycle & Retention Matrix

*(Exact UNILAK retention durations remain `UNRESOLVED — INSTITUTIONAL POLICY REQUIRED` under `OD-002`, `OD-007`, `OD-008`.)*

| Data Category | Normal Deletion Behavior | Legal / Institutional Retention Exception | External Asset Treatment | Re-Registration Impact |
| :--- | :--- | :--- | :--- | :--- |
| **User Account & Auth** (`users`, `user_identifiers`, `user_sessions`, `email_verification_tokens`, `notification_preferences`, profile) | Permanently deleted (`ON DELETE CASCADE`); tokens invalidated. | Never retain active account solely for history; `ON DELETE SET NULL` + pseudonymization on logs. | Profile avatar deleted from Cloudinary. | Identifiers released & reusable; fresh verification required; old privileges not restored. |
| **Institutional Verification** (`institutional_verification_applications`, `submitted_data`, `supporting_docs`) | Personal JSON & supporting docs purged unless retained/held. | Retained & access-restricted per UNILAK audit policy (`OD-007`) or `legal_holds`. | Supporting docs deleted from Cloudinary unless held. | Fresh application required; prior decisions remain historically traceable if retained. |
| **Reports & Images** (`reports`, `report_images`) | Unlinked/open personal reports deleted or anonymized; resolved/custody-linked reports anonymized. | Custody-linked or held reports retained without unnecessary reporter PII. | Orphaned public/flagged Cloudinary images deleted unless held. | No automatic ownership/listing link restored. |
| **Claims & Evidence** (`claims`, `claim_evidence`, `claim_decisions`, `claim_appeals`) | Unneeded claimant evidence deleted; `claim_decisions` & appeals preserved anonymized. | Held or institutionally required dispute/decision evidence retained under `OD-007` & `legal_holds`. | Private `claim_evidence` Cloudinary files deleted unless held. | No prior claim access restored. |
| **Messaging & Attachments** (`conversations`, `messages`, `user_blocks`, `message_reports`) | Membership removed/anonymized; non-held message bodies & attachments purged per `OD-007`. | Messages/attachments under `legal_holds` or moderation investigation preserved intact. | Message attachment Cloudinary files deleted unless held. | Fresh account starts with empty inbox. |
| **Custody, Handovers & Audit** (`custody_records`, `custody_transfers`, `handovers`, `handover_confirmations`, `audit_logs`) | Never destroyed for accountability; user FKs set `NULL` with `actor_pseudonym`. | Retained per UNILAK policy (`OD-007`/`OD-008`) & `legal_holds`. | Custody intake photos retained while custody/retention/hold applies. | Historical accountability preserved without linking to new account. |
| **Notifications & Outbox** (`notifications`, `notification_deliveries`, `background_jobs`) | Pending/scheduled jobs cancelled/invalidated; personal payloads purged. | Minimal operational delivery metadata retained if required. | N/A | Fresh notification preferences initialized. |

## 3. Machine-Readable Legal Holds, Release & Controlled Resumption
- **`legal_holds` + `legal_hold_scope_targets`:** Human-readable `reason` and `scope_description` are separated from deterministic `legal_hold_scope_targets` (`data_category`, `entity_type`, `entity_id`, `expansion_mode`: `exact_only` | `include_children_and_assets`). Shared Cloudinary `external_asset_refs` and newly added child records under a held parent are protected automatically. Any scope-evaluation error triggers **fail-safe preservation** and `LEGAL_HOLD_SCOPE_EVALUATION_ERROR`.
- **Release (`POST /admin/legal-holds/{id}/release`):** Campus Admin / Super Admin supplies mandatory `release_reason` on an `active` hold. Atomically transitions `status -> 'released'` (never deletes the `legal_holds` row), writes `LEGAL_HOLD_RELEASED`, and enqueues `legal_hold_resumption` to re-evaluate remaining active holds and retention rules before resuming eligible deletions.
