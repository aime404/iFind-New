# iFind — Final Handover and Custody Integrity Report (v1.4)

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Authoritative References:** [DATABASE_DESIGN.md](file:///Users/aime/Documents/iFind-New/docs/DATABASE_DESIGN.md) §2.8 & [API_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/API_SPECIFICATION.md) §2.5

---

## 1. Two Independent Handover Pathways
- **Pathway A (`direct_handover` — No Custodian Required):** Authenticated Finder calls `POST /handovers/{id}/confirm-release` (`finder_given`); authenticated Approved Owner calls `POST /handovers/{id}/confirm-receipt` (`owner_received`).
- **Pathway B (`custodian_handover` — Official Exchange Point):** Active Custodian (permanent or valid temporary authorization) calls `POST /handovers/{id}/confirm-release` (`custodian_released`); authenticated Approved Owner calls `POST /handovers/{id}/confirm-receipt` (`owner_collected`) during UNILAK working hours.

## 2. Database Guarantees (`handovers` & `handover_confirmations`)
- `CHECK (expected_releaser_id IS DISTINCT FROM expected_recipient_id)`
- `CHECK ((status = 'completed' AND receipt_number IS NOT NULL) OR (status != 'completed' AND receipt_number IS NULL))`
- `UNIQUE (handover_id, confirmation_role)` and `UNIQUE (handover_id, actor_user_id)` (prevents one actor from satisfying both roles or duplicating confirmations).
- `CHECK ((pathway = 'direct_handover' AND confirmation_role IN ('finder_given', 'owner_received')) OR (pathway = 'custodian_handover' AND confirmation_role IN ('custodian_released', 'owner_collected')))` (prevents pathway/role mismatch).

## 3. 10-Step Transactional Enforcement
1. Authenticate actor from JWT (never trust client-supplied actor IDs).
2. Lock and load `handovers` (`SELECT ... FOR UPDATE`).
3. Validate selected pathway (`direct_handover` vs `custodian_handover`).
4. Verify actor matches `expected_releaser_id` or `expected_recipient_id`.
5. Validate authorization (Pathway B checks active `custodian_assignments` or `temporary_custody_authorizations` + UNILAK working hours).
6. Confirm status is `pending_confirmation` or `partially_confirmed` (rejects `cancelled`/`completed`).
7. Reject duplicate or conflicting confirmation (`409`).
8. Insert immutable `handover_confirmations` row atomically.
9. Evaluate whether both independent confirmation roles are present.
10. Generate **exactly one** `receipt_number` and transition to `completed` only when both confirmations are recorded.

## 4. Custody Intake Receiver Validation & Acknowledgement
- `intake_registered_by` is derived strictly from JWT.
- `physically_received_by` is validated as an eligible university staff member—arbitrary unvalidated IDs are rejected, and physical receipt never grants Custodian authority.
- **Acknowledgement Rules:**
  - `self_session`: Registrar == Receiver -> immediately `acknowledged`.
  - Independent Staff Receiver (`staff_session_ack` or `handoff_pin_verified` via `custody_receiver_pins`: CSPRNG auto-generated, SHA-256 `pin_hash` only, 15-min TTL, max 5 attempts, single-use, delivered **only** to `physically_received_by` via in-app/Resend email—never to the registrar, logs, or URLs; resend invalidates prior unused PINs via `uq_one_active_pin_per_custody`; delivery failure leaves intake `pending_acknowledgement`).
  - Witness Exception (`POST /custody/{id}/acknowledge-receipt/witness-exception`): Requires eligible campus staff witness (`witness_staff_id`), authorized Admin, mandatory `exception_reason`, and attributable `evidence_notes` (distinct from digital acknowledgement).
- `current_custodian_id` is assigned only via permanent `custodian_assignments` or active `temporary_custody_authorizations`.

## 5. Acceptance Test Coverage
- Covered by documented acceptance tests **#1–#11**, **#33–#43**, **#66–#81**, **#94–#104**, and **#121–#130** in [TESTING_AND_ACCEPTANCE_CRITERIA.md](file:///Users/aime/Documents/iFind-New/docs/TESTING_AND_ACCEPTANCE_CRITERIA.md) *(0 executed; planning-only)*.
