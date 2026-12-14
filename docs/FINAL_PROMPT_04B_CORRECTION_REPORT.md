# iFind — Final Prompt 04B Correction Report (v1.4)

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Scope:** Narrowly scoped Prompt 04B final corrections (Account Deletion Finalization, Physical Receiver Acknowledgement, Legal-Hold Release)

---

## 1. Correction A — Account Deletion Finalization (`deactivation_finalize`)
- **Preserved Decisions:** User-initiated, current password required, unresolved obligations block request, 7-calendar-day grace period, immediate cancellation without Admin approval, no extra reminders, pre-finalization obligation recheck, permanent deletion of personal data, minimized/pseudonymized retention of legally required records, fresh verification on re-registration, no automatic privilege restoration.
- **New Specifications:**
  - 12-point durable `deactivation_finalize` lifecycle in `background_jobs` (`idempotency_key`, `SELECT ... FOR UPDATE SKIP LOCKED`, `deletion_checkpoints` for partial-deletion safe resumption, exponential-backoff retries, `dead_letter` escalation, `USER_ACCOUNT_PERMANENTLY_DELETED` audit event, and `user_identifiers` released only at final atomic commit).
  - Scoped `legal_holds` evaluation ensuring a hold protects only records and `external_asset_refs` within its defined scope—never preserving an entire unrelated account.
  - Acceptance tests **#82–#93** added to `TESTING_AND_ACCEPTANCE_CRITERIA.md`.

## 2. Correction B — Physical Receiver Acknowledgement
- **Resolved Verification Gap:** Replaced unverified `staff_lookup_verified` selection with attributable verification:
  - `self_session`: Registrar == Receiver -> immediately `acknowledged`.
  - Independent Staff Receiver (`staff_session_ack` or `handoff_pin_verified` via `custody_receiver_pins`: CSPRNG SHA-256 hash, 15-min TTL, max 5 attempts, single-use `used_at`) via `POST /custody/{id}/acknowledge-receipt`. Intake remains `pending_acknowledgement` until confirmed. Unused PINs are never proof of receipt.
  - Institutional Witness Exception (`POST /custody/{id}/acknowledge-receipt/witness-exception`): Attributable Admin-approved `witness_exception` with `witness_staff_id`, `exception_reason`, and `evidence_notes`.
- **Acceptance Tests:** **#94–#104** added to `TESTING_AND_ACCEPTANCE_CRITERIA.md`.

## 3. Correction C — Legal-Hold Release & Controlled Resumption
- **New API Contract:** `POST /admin/legal-holds/{id}/release` (campus-scoped `admin` / `super_admin`, mandatory `release_reason`, `409` on duplicate release, preserves `legal_holds` row with `status = 'released'`, writes `LEGAL_HOLD_RELEASED`).
- **Controlled Resumption:** Enqueues `legal_hold_resumption` job to re-evaluate other active holds and retention rules before resuming any eligible deletion, logging `LEGAL_HOLD_RESUMPTION_EVALUATED`.
- **Acceptance Tests:** **#105–#114** added to `TESTING_AND_ACCEPTANCE_CRITERIA.md`.
