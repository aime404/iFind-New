# iFind — Final Prompt 04C Correction Report (v1.4)

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Scope:** Prompt 04C Final Micro-Correction (Deletion Concurrency, Receiver PIN Delivery, Machine-Readable Legal-Hold Scope, Package Count Fix)

---

## 1. Correction A — Deletion Cancellation Concurrency
- **Serialization & Lock Order:** `POST /users/me/deactivate/cancel` and `deactivation_finalize` both serialize on `users FOR UPDATE` (worker lock order: `background_jobs` -> `users FOR UPDATE`).
- **Revalidation:** Claiming a job never authorizes deletion; worker revalidates `account_status == 'deactivation_pending'`, grace expiry, no cancellation, obligations, and `legal_hold_scope_targets` before any destructive work.
- **Irreversible Boundary:** If cancellation wins `users FOR UPDATE`, no deletion occurs and the job transitions to `cancelled`. Once the final atomic commit (`users` + `user_identifiers` deletion) completes, subsequent cancellation returns `ACCOUNT_ALREADY_DELETED`.
- **Tests:** **#115–#120** added to `TESTING_AND_ACCEPTANCE_CRITERIA.md`.

## 2. Correction B — Receiver PIN Generation & Delivery
- **Lifecycle:** Auto-generated via CSPRNG on `handoff_pin` intake; only SHA-256 `pin_hash` stored in `custody_receiver_pins`; delivered **only** to `physically_received_by` via authenticated in-app notification or verified email (Resend, no SMS); never exposed to the registrar in API responses, logs, URLs, or audit metadata.
- **Resend & Failure:** `POST /custody/{id}/acknowledge-receipt/resend-pin` atomically invalidates prior unused PINs (`uq_one_active_pin_per_custody`). Delivery failure leaves intake `pending_acknowledgement`.
- **Witness Exception:** Requires verified eligible campus staff witness, authorized Admin, mandatory reason, and attributable evidence (`witness_exception_approved`, distinct from digital acknowledgement).
- **Tests:** **#121–#130** added to `TESTING_AND_ACCEPTANCE_CRITERIA.md`.

## 3. Correction C — Machine-Readable Legal-Hold Scope
- **Structured Schema:** Added `legal_hold_scope_targets` (`data_category`, `entity_type`, `entity_id`, `expansion_mode`: `exact_only` | `include_children_and_assets`), keeping human `scope_description` separate.
- **Evaluation & Fail-Safe:** Deterministically expands live child records and shared Cloudinary `external_asset_refs` while active. Unknown types or evaluation errors trigger **fail-safe preservation** and `LEGAL_HOLD_SCOPE_EVALUATION_ERROR`.
- **Tests:** **#131–#140** added to `TESTING_AND_ACCEPTANCE_CRITERIA.md`.

## 4. Package Integrity Count Correction
- Corrected `FINAL_PACKAGE_INTEGRITY_REPORT.md` to reflect `29` files in Prompt 04B and **`30`** Markdown files in `docs/` (`31` total files with root master spec) in Prompt 04C.
