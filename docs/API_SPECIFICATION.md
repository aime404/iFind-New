# iFind — API Specification (REST & WebSockets)

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Contract (No endpoints implemented)  
**Base URL:** `/api/v1`

---

## 1. Common Conventions & Error Envelope

- **Authentication:** `Authorization: Bearer <access_token>` (JWT) + HTTP-only/secure Refresh Token. Actor identity is **always** derived from the authenticated session—never trusted from client-supplied actor IDs or confirmation booleans.
- **Error Envelope:** `{ "error_code": "...", "message": "...", "details": [...], "request_id": "..." }`
- **Status Codes:** `200`, `201`, `202`, `400`, `401`, `403`, `404`, `409`, `410`, `413`, `422`, `429`, `500`.

---

## 2. Critical REST Endpoint Contracts

### 2.1 Auth, Email Verification & Account Deletion (`/auth`, `/users`)

| Endpoint | Auth / Scope | Request / Response & Validation | Codes / Audit |
| :--- | :--- | :--- | :--- |
| `POST /auth/register` | Public | `{ full_name, account_type ("student"\|"staff"), campus_id, email, phone_number?, registration_number?, password, preferred_language? }`. Creates `user_identifiers` + `email_verification_tokens` (Resend email). | `201`, `409`, `422`, `429`<br>**Audit:** `USER_REGISTERED` |
| `POST /auth/login` | Public | `{ identifier_type ("email"\|"registration_number"\|"phone_number"), identifier, password }`. Normalizes by type, verifies bcrypt, blocks `deactivated`/`terminated`. | `200`, `401`, `403`, `429`<br>**Audit:** `USER_LOGIN_*` |
| `POST /auth/verify-email` | Public | `{ token }`. Validates SHA-256 hash, expiry, `used_at IS NULL`, `invalidated_at IS NULL`. Marks `user_identifiers.is_verified = TRUE` & `used_at = NOW()`. Does **not** grant institutional eligibility. | `200`, `400`, `410`<br>**Audit:** `EMAIL_VERIFIED` |
| `POST /auth/verify-email/resend` | Authenticated / Public | Invalidates prior unused tokens (`invalidated_at = NOW()`), issues new token, sends via Resend (rate-limited). | `202`, `429`<br>**Audit:** `EMAIL_VERIFICATION_RESENT` |
| `POST /users/me/identifiers/email` | Authenticated | `{ new_email }`. Sends verification token to `new_email`. Primary email swaps **only** on confirmation. | `202`, `409`, `422`<br>**Audit:** `PRIMARY_EMAIL_CHANGE_REQUESTED` |
| `POST /users/me/deactivate` | Authenticated | `{ current_password, reason? }`. Verifies current password; blocks (`409`) if unresolved obligations exist. Sets 7-calendar-day grace period (`deactivation_effective_at`), no extra reminders. Enqueues durable `deactivation_finalize` job (`scheduled_for = deactivation_effective_at`, `idempotency_key = deactivation_finalize:{user_id}:{epoch}`). *(No user-facing endpoint exists to trigger internal deletion.)* | `200`, `401`, `409`<br>**Audit:** `DEACTIVATION_REQUESTED` |
| `POST /users/me/deactivate/cancel` | Authenticated (`deactivation_pending`) | **Concurrency Contract:** Acquires `SELECT ... FROM users WHERE id = :id FOR UPDATE` (same authoritative lock as `deactivation_finalize`). If `account_status == 'deactivation_pending'`, immediately restores `account_status = 'active'`, clears deactivation timestamps, and marks any `pending`/`processing` `deactivation_finalize` job `status = 'cancelled'`. If finalization already crossed its irreversible commit boundary (`users` deleted), returns `401`/`404`/`409` (`ACCOUNT_ALREADY_DELETED`)—never falsely promising restoration. | `200`, `401`, `409`<br>**Audit:** `DEACTIVATION_CANCELLED` |

### 2.2 Institutional Verification Applications (`/users/me/verification-applications`, `/admin/verification-applications`)

| Endpoint | Auth / Scope | Request / Response & Validation | Codes / Audit |
| :--- | :--- | :--- | :--- |
| `POST /users/me/verification-applications` | Authenticated | `{ submitted_data, supporting_docs[] }`. Creates a **new distinct row** in `institutional_verification_applications` (never overwrites prior submissions). Unlimited reapplications allowed. | `201`, `422`<br>**Audit:** `VERIFICATION_APPLICATION_SUBMITTED` |
| `GET /admin/verification-applications` | `admin` (assigned campus) or `super_admin` | Internal Admin review queue (users have **no** progress-tracking endpoint). | `200`, `403` |
| `POST /admin/verification-applications/{id}/decide` | `admin` (assigned campus) or `super_admin` | `{ decision ("approve"\|"reject"), reason }`. Fresh review per submission; notifies user of decision. | `200`, `403`, `409`, `422`<br>**Audit:** `ELIGIBILITY_DECIDED` |

### 2.3 Disciplinary Actions, Admin & Custody Authorizations (`/admin`, `/super-admin`)

| Endpoint | Auth / Scope | Request / Response & Validation | Codes / Audit |
| :--- | :--- | :--- | :--- |
| `POST /admin/users/{id}/discipline` | `admin` (campus) / `super_admin` | `{ campus_id, action_type, restricted_features?, ends_at?, reason }`. `suspension` freezes claims, messaging, reporting, recovery. | `201`, `403`, `422`<br>**Audit:** `DISCIPLINARY_ACTION_ISSUED` |
| `POST /admin/users/{id}/reinstate` | `admin` (campus) / `super_admin` | `{ campus_id, reason }`. Restores frozen access/activities. | `200`, `403`, `409`<br>**Audit:** `USER_REINSTATED` |
| `POST /users/me/disciplinary-appeals` | Authenticated | `{ disciplinary_action_id, reason }`. Routed to **original Admin**; restrictions stay active. | `201`, `403`, `409`<br>**Audit:** `DISCIPLINARY_APPEAL_FILED` |
| `POST /super-admin/admin-assignments` | `super_admin` | `{ admin_user_id, campus_id, notes? }`. Enforces `role = admin`. | `201`, `403`, `409`, `422`<br>**Audit:** `ADMIN_CAMPUS_GRANTED` |
| `POST /admin/custodian-assignments` | `admin` (campus) / `super_admin` | `{ user_id, campus_id, exchange_point_id?, valid_from?, valid_until? }`. Permanent Custodian (campus-wide or point-specific). | `201`, `403`, `409`, `422`<br>**Audit:** `CUSTODIAN_AUTHORIZED` |
| `POST /admin/temporary-custody-authorizations` | `admin` (campus) / `super_admin` | `{ staff_user_id, campus_id, exchange_point_id?, effective_start_at, expires_at, grant_reason }`. Time-limited temporary transfer auth for eligible staff; never grants Admin privileges. | `201`, `403`, `422`<br>**Audit:** `TEMP_CUSTODY_AUTH_GRANTED` |
| `POST /admin/temporary-custody-authorizations/{id}/revoke` | `admin` (campus) / `super_admin` | `{ revocation_reason }`. Immediately blocks subsequent transfers. | `200`, `403`, `404`<br>**Audit:** `TEMP_CUSTODY_AUTH_REVOKED` |

### 2.4 Reports, Photo Moderation, Claims & Appeals (`/reports`, `/claims`)

| Endpoint | Auth / Scope | Request / Response & Validation | Codes / Audit |
| :--- | :--- | :--- | :--- |
| `POST /reports` | **All active registered users** | `{ campus_id, report_type, category_id, title, description, distinguishing_features?, approximate_location, event_date, images[] }`. Triggers automated image check & `smart_matching` outbox job. | `201`, `403`, `413`, `422`<br>**Audit:** `REPORT_CREATED` |
| `GET /reports`, `GET /reports/{id}` | Authenticated (campus) | Returns `ReportPublicOut`: **only** general description, category, approximate location, date, and approved public photos. **Never** exposes `distinguishing_features`, serial numbers, PII, or `claim_evidence`. | `200`, `404` |
| `POST /admin/report-images/{id}/moderate` | `admin` (campus) / `super_admin` | `{ status ("approved"\|"flagged"\|"removed"), reason }`. | `200`, `403`<br>**Audit:** `REPORT_IMAGE_MODERATED` |
| `POST /reports/{id}/claims` | `verified_eligible` (`OD-012`) | `{ evidence: [{ evidence_type, description, file? }] }`. Private Cloudinary folder. | `201`, `403`, `409`, `422`<br>**Audit:** `CLAIM_SUBMITTED` |
| `GET /claims/{id}` | Claimant, `admin` (campus), `super_admin` | Signed short-lived URLs for `claim_evidence`. Custodians receive `403`. | `200`, `403`, `404`<br>**Audit:** `CLAIM_EVIDENCE_ACCESSED` |
| `POST /claims/{id}/decide` | `admin` (campus) / `super_admin` | `{ decision ("approved"\|"rejected"\|"disputed"\|"inconclusive_held"), reason }`. Atomic lock on `reports`. | `200`, `403`, `409`, `422`<br>**Audit:** `CLAIM_DECIDED` |
| `POST /claims/{id}/appeal` | Directly affected party | `{ reason }`. No fixed deadline; routed to independent senior reviewer/panel. | `201`, `403`, `409`<br>**Audit:** `CLAIM_APPEALED` |

### 2.5 Custody, Independent Handover Confirmations, Exchange Points & Legal Holds

| Endpoint | Auth / Scope | Request / Response & Validation | Codes / Audit |
| :--- | :--- | :--- | :--- |
| `POST /custody/{id}/qr-code` | `admin` (campus) / `super_admin` | `{ enabled (bool) }`. Optional Admin control to enable/disable an opaque QR code encoding only `item_reference_code` (never PII or private evidence). | `200`, `403`, `404`<br>**Audit:** `CUSTODY_QR_UPDATED` |
| `POST /custody/intake` | Active Custodian / `admin` | `{ report_id, exchange_point_id, physical_receiver_mode ("self"\|"staff_ack"\|"handoff_pin"), physically_received_by_staff_id?, responsible_custodian_id?, is_after_hours_deposit?, after_hours_facility_ref?, storage_location, intake_condition, intake_photos[] }`.<br>**Val:** `intake_registered_by` derived strictly from JWT. If `self`, `physically_received_by = current_user.id` and `receiver_acknowledgement_status = 'acknowledged'`. If `staff_ack` or `handoff_pin`, validates target is active eligible university staff in campus (`422`/`403` on arbitrary/invalid IDs) and sets `receiver_acknowledgement_status = 'pending_acknowledgement'`. For `handoff_pin`, backend auto-generates a CSPRNG PIN, stores only `pin_hash`, and delivers plaintext **only** to `physically_received_by` via in-app notification or verified email (Resend, no SMS)—**never** in this API response, logs, or audit metadata. Delivery failure leaves intake `pending_acknowledgement`. | `201`, `403`, `409`, `422`<br>**Audit:** `CUSTODY_INTAKE` |
| `POST /custody/{id}/acknowledge-receipt/resend-pin` | Active Custodian / `admin` / Named Receiver | Atomically sets `invalidated_at = NOW()` on any prior unused PIN (`uq_one_active_pin_per_custody`), generates new CSPRNG PIN, stores `pin_hash`, and delivers **only** to `physically_received_by` via in-app/email (no plaintext in response). | `202`, `403`, `409`, `429`<br>**Audit:** `CUSTODY_RECEIVER_PIN_RESENT` |
| `POST /custody/{id}/acknowledge-receipt` | **Named `physically_received_by` Staff ONLY** | `{ method ("staff_session_ack"\|"handoff_pin_verified"), handoff_pin? }`. Derives actor from JWT (`403` if caller != `physically_received_by`). If PIN method, validates SHA-256 hash, expiry, single-use `used_at IS NULL`, and max 5 attempts (`400`/`410`/`429`). Rejects (`409`) duplicate acknowledgement. Records `physically_received_by`, `method`, and `receiver_acknowledged_at`; transitions `receiver_acknowledgement_status -> 'acknowledged'`. | `200`, `400`, `403`, `409`, `410`, `429`<br>**Audit:** `CUSTODY_RECEIPT_ACKNOWLEDGED` |
| `POST /custody/{id}/acknowledge-receipt/witness-exception` | `admin` (campus) / `super_admin` | `{ witness_staff_id, exception_reason, evidence_notes }`. Validates `witness_staff_id` is eligible university staff in campus (`422` if invalid); requires mandatory `exception_reason` and attributable `evidence_notes`. Sets `receiver_acknowledgement_status = 'witness_exception_approved'` (distinct from direct digital acknowledgement). | `200`, `403`, `409`, `422`<br>**Audit:** `CUSTODY_RECEIPT_WITNESS_EXCEPTION` |
| `POST /custody/{id}/transfer` | Active Custodian / Valid Temporary Staff Auth | `{ to_custodian_id, to_location, condition_notes }`. Executes 8-step temporary/permanent auth validation; atomic TX. | `200`, `403`, `409`, `422`<br>**Audit:** `CUSTODY_TRANSFERRED` |
| `POST /handovers/{id}/confirm-release` | **Authenticated Releaser ONLY** (Finder for Pathway A; Active Custodian for Pathway B) | **Req:** `{}` (actor derived strictly from JWT). **10-Step Transaction:** (1) authenticate actor, (2) lock & load `handovers` (`SELECT ... FOR UPDATE`), (3) validate pathway, (4) verify `actor.id == expected_releaser_id`, (5) validate authorization (Pathway B requires active `custodian_assignments` or `temporary_custody_authorizations` matching campus/point & working hours), (6) verify status in (`pending_confirmation`, `partially_confirmed`), (7) reject duplicate/conflicting confirmation (`409`), (8) insert `handover_confirmations` atomically, (9) evaluate if both roles confirmed, (10) generate exactly one `receipt_number` and set `completed` only if both confirmed. | `200`, `403`, `409`<br>**Audit:** `HANDOVER_RELEASE_CONFIRMED` |
| `POST /handovers/{id}/confirm-receipt` | **Authenticated Approved Owner ONLY** | **Req:** `{}` (actor derived strictly from JWT). Executes same 10-step atomic transaction; verifies `actor.id == expected_recipient_id` (`403` if Finder, Custodian, Admin, or third party). Rejects (`409`) if cancelled or duplicate. Generates `receipt_number` only if release confirmation already recorded. | `200`, `403`, `409`<br>**Audit:** `HANDOVER_RECEIPT_CONFIRMED` |
| `POST /handovers/{id}/cancel` | Authorized `admin` / Participant | `{ reason }`. Transitions to `cancelled`; blocks any subsequent confirmation (`409`); Pathway B reverts `custody_status -> in_custody`. | `200`, `403`, `409`<br>**Audit:** `HANDOVER_CANCELLED` |
| `POST /super-admin/exchange-points/{id}/transition` | `super_admin` | `{ new_exchange_point_id, notes }`. Controlled retirement/replacement: identifies outstanding items, authorizes transfer, prevents orphaned custody records. | `200`, `403`, `409`<br>**Audit:** `EXCHANGE_POINT_TRANSITIONED` |
| `POST /admin/legal-holds` | `admin` (campus) / `super_admin` | `{ scope_targets: [{ data_category, entity_type, entity_id, expansion_mode ("exact_only"\|"include_children_and_assets") }], external_asset_refs[], reason, authority, scope_description }`. Validates all `scope_targets` (`422` on unknown entity type or malformed UUID). Blocks deletion/purging of matched DB rows & Cloudinary assets. | `201`, `403`, `422`<br>**Audit:** `LEGAL_HOLD_PLACED` |
| `POST /admin/legal-holds/{id}/release` | `admin` (assigned campus) / `super_admin` | `{ release_reason }` (mandatory, `422` if empty). Validates `status == 'active'` (`409` on duplicate release). Atomically sets `status = 'released'`, `released_by = current_user.id`, `released_at = NOW()` (never deletes `legal_holds` row), writes `LEGAL_HOLD_RELEASED`, and enqueues `legal_hold_resumption` job to re-evaluate other active holds & retention before resuming any eligible deletion. | `200`, `403`, `404`, `409`, `422`<br>**Audit:** `LEGAL_HOLD_RELEASED` |

---

## 3. WebSocket Ticket Authentication (`WSS /api/v1/ws/conversations/{id}`)

- **Ticket Issuance (`POST /api/v1/conversations/{id}/ws-ticket`):** Authenticated REST (`verified_eligible`, participant, not suspended, not blocked via `user_blocks`). Returns `{ "ticket": "<opaque>", "expires_in": 30 }`.
- **Handshake:** `WSS /api/v1/ws/conversations/{id}?ticket=<ticket>`. Server validates `Origin` header against allowlist, verifies `ticket_hash`, checks `expires_at > NOW()` and `used_at IS NULL`, and atomically marks `used_at = NOW()` (replay protection). Long-lived JWTs are never accepted in WebSocket URLs.
