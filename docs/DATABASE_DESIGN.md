# iFind — Database Design (Logical Relational Schema)

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Database Baseline (No migrations or DB connections created)  
**Target RDBMS:** PostgreSQL (Neon) managed via SQLAlchemy 2.0 + Alembic (`APPROVED PRODUCT DECISION`)

---

## 1. Core Design Principles

1. **Distinct Status Domains:** `users.account_status`, `users.eligibility_status`, `reports.listing_status`, `claims.status`, `custody_records.custody_status`, `handovers.status`, and `custody_records.disposition_status` are stored separately.
2. **Permanent Deletion + Mandatory Retention Exception:** Account deletion (`deactivation_finalize`) permanently deletes `users`, `user_identifiers`, `user_sessions`, `notification_preferences`, and non-required personal data, releasing identifiers for fresh re-registration. Legally/institutionally required accountability tables (`audit_logs`, `claim_decisions`, `custody_records`, `custody_transfers`, `handovers`, `legal_holds`) use `ON DELETE SET NULL` on user FKs paired with anonymized/pseudonymized snapshot references (`actor_pseudonym`) so historical integrity is preserved without keeping an active user account.
3. **UUID Primary Keys:** All core entities use `UUID` primary keys.

---

## 2. Logical Table Definitions & Integrity Constraints

### 2.1 `campuses`, `exchange_points` & `exchange_point_transitions`
- **`campuses`**: `id (PK, UUID)`, `code (UNIQUE)`, `name`, `city`, `is_active (BOOL)`, `created_at`, `updated_at`.
- **`exchange_points`**:
  - `id (PK, UUID)`, `campus_id (FK -> campuses.id)`, `point_type (official_central, satellite_storage)`, `name`, `building_location`, `operating_hours_note`, `after_hours_facility_note`, `status (active, inactive, retired)`, `replaced_by_id (FK -> exchange_points.id, NULL)`, `retired_at (NULL)`, `created_at`, `updated_at`.
  - **Constraints:** `UNIQUE (id, campus_id)`; partial unique index `uq_one_active_official_exchange_point_per_campus` on `(campus_id) WHERE point_type = 'official_central' AND status = 'active'`.
- **`exchange_point_transitions`**:
  - `id (PK, UUID)`, `campus_id (FK -> campuses.id)`, `old_exchange_point_id (FK -> exchange_points.id)`, `new_exchange_point_id (FK -> exchange_points.id)`, `authorized_by (FK -> users.id)`, `outstanding_items_count (INT)`, `transfer_confirmed_by (FK -> users.id, NULL)`, `status (pending_transfer, completed)`, `notes`, `created_at`, `completed_at (NULL)`. *(Prevents orphaned custody records during closure/replacement.)*

### 2.2 `roles`, `users`, `user_identifiers`, `email_verification_tokens` & `user_sessions`
- **`roles`**: `id (PK, SMALLINT)`, `name (UNIQUE: student, staff, admin, super_admin)`, `description`.
- **`users`**:
  - `id (PK, UUID)`, `primary_campus_id (FK -> campuses.id, NULL)`, `role_id (FK -> roles.id, NOT NULL)`, `is_dedicated_custodian (BOOL, DEFAULT FALSE)`
  - `full_name (VARCHAR, NOT NULL)`, `password_hash (VARCHAR, NOT NULL)`, `avatar_url (NULL)`, `preferred_language (VARCHAR(5), DEFAULT 'en')`
  - `account_status (VARCHAR: active, restricted, suspended, deactivation_pending, terminated)`
  - `eligibility_status (VARCHAR: pending_eligibility, verified_eligible, eligibility_rejected, reverification_required)`
  - `deactivation_requested_at (TIMESTAMPTZ, NULL)`, `deactivation_effective_at (TIMESTAMPTZ, NULL)` *(+7 calendar days)*
  - `created_at`, `updated_at`.
- **`user_identifiers`**:
  - `id (PK, UUID)`, `user_id (FK -> users.id ON DELETE CASCADE)`, `identifier_type (email, phone_number, registration_number)`, `identifier_raw`, `identifier_normalized`, `is_primary (BOOL)`, `is_verified (BOOL)`, `verified_at (NULL)`, `created_at`, `updated_at`.
  - **Constraints:** `UNIQUE (identifier_type, identifier_normalized)`; partial unique index `uq_one_primary_identifier_per_type` on `(user_id, identifier_type) WHERE is_primary = TRUE`. Deleted via `ON DELETE CASCADE` on final account deletion so identifiers become reusable.
- **`email_verification_tokens`**:
  - `id (PK, UUID)`, `user_id (FK -> users.id ON DELETE CASCADE)`, `target_email (VARCHAR, NOT NULL)`, `token_purpose (registration, email_change)`, `token_hash (VARCHAR, UNIQUE, NOT NULL)`, `expires_at (TIMESTAMPTZ, NOT NULL)`, `used_at (TIMESTAMPTZ, NULL)`, `invalidated_at (TIMESTAMPTZ, NULL)`, `created_at`.
- **`user_sessions`**: `id (PK, UUID)`, `user_id (FK -> users.id ON DELETE CASCADE)`, `refresh_token_hash (UNIQUE)`, `expires_at`, `revoked_at (NULL)`, `created_at`.

### 2.3 `institutional_verification_applications`
- **`institutional_verification_applications`**: *(Distinct historical record per submission; never overwritten on reapplication)*
  - `id (PK, UUID)`, `user_id (FK -> users.id ON DELETE SET NULL, NULL)`, `campus_id (FK -> campuses.id)`, `submitted_data (JSONB, NOT NULL)`, `supporting_docs (JSONB, NOT NULL)`
  - `status (VARCHAR: pending_review, approved, rejected)`, `reviewed_by (FK -> users.id ON DELETE SET NULL, NULL)`, `reviewed_at (TIMESTAMPTZ, NULL)`, `rejection_reason (TEXT, NULL)`, `internal_notes (TEXT, NULL)`, `created_at`.

### 2.4 `admin_campus_assignments`, `custodian_assignments` & `temporary_custody_authorizations`
- **`admin_campus_assignments`**: `id (PK, UUID)`, `admin_user_id (FK -> users.id ON DELETE CASCADE)`, `campus_id (FK -> campuses.id)`, `status (active, suspended, revoked)`, `granted_by`, `granted_at`, `revoked_by`, `revoked_at`, `notes`. Partial unique `uq_active_admin_campus` on `(admin_user_id, campus_id) WHERE status = 'active'`.
- **`custodian_assignments`** *(Permanent Custodian)*: `id (PK, UUID)`, `user_id (FK -> users.id ON DELETE CASCADE)`, `campus_id`, `exchange_point_id (NULL)`, `status (active, suspended, revoked)`, `valid_from`, `valid_until (NULL)`, `granted_by`, `granted_at`, `revoked_by`, `revoked_at`, `revocation_reason`. Composite FK `(exchange_point_id, campus_id) REFERENCES exchange_points(id, campus_id)`.
- **`temporary_custody_authorizations`** *(Temporary Staff Custody Transfer Auth — distinct from permanent Custodian)*:
  - `id (PK, UUID)`, `staff_user_id (FK -> users.id ON DELETE CASCADE, NOT NULL)`, `granted_by (FK -> users.id ON DELETE SET NULL)`, `campus_id (FK -> campuses.id, NOT NULL)`, `exchange_point_id (UUID, NULL)`
  - `effective_start_at (TIMESTAMPTZ, NOT NULL)`, `expires_at (TIMESTAMPTZ, NOT NULL)`, `status (VARCHAR: active, revoked, expired)`
  - `grant_reason (TEXT, NOT NULL)`, `revoked_at (NULL)`, `revoked_by (NULL)`, `revocation_reason (NULL)`, `audit_ref (UUID, NULL)`, `created_at`.
  - **Constraint:** Composite FK `(exchange_point_id, campus_id) REFERENCES exchange_points(id, campus_id)` when `exchange_point_id IS NOT NULL`.

### 2.5 `disciplinary_actions`, `disciplinary_appeals` & `legal_holds`
- **`disciplinary_actions`**: `id`, `campus_id`, `user_id (FK -> users.id ON DELETE SET NULL)`, `issued_by`, `action_type (warning, temporary_restriction, suspension, termination)`, `restricted_features (JSONB)`, `reason`, `starts_at`, `ends_at`, `status (active, lifted, expired, appealed)`, `lifted_by`, `lifted_at`, `created_at`.
- **`disciplinary_appeals`**: `id`, `disciplinary_action_id`, `appellant_id`, `reason`, `reviewed_by` *(original Admin)*, `decision (pending, upheld, overturned, modified)`, `decision_notes`, `created_at`, `decided_at`.
- **`legal_holds`** & **`legal_hold_scope_targets`**:
  - **`legal_holds`**: `id (PK, UUID)`, `campus_id (FK -> campuses.id)`, `reason (TEXT, NOT NULL)`, `authority (VARCHAR, NOT NULL)`, `scope_description (TEXT, NOT NULL)` *(human-readable only; never used for automated evaluation)*, `external_asset_refs (JSONB, NOT NULL DEFAULT '[]')`, `placed_by (FK -> users.id ON DELETE SET NULL)`, `placed_at (TIMESTAMPTZ, NOT NULL)`, `released_by (FK -> users.id ON DELETE SET NULL, NULL)`, `released_at (TIMESTAMPTZ, NULL)`, `release_reason (TEXT, NULL)`, `status (VARCHAR: active, released)`.
  - **`legal_hold_scope_targets`** *(Deterministic, machine-readable scope)*:
    - `id (PK, UUID)`, `legal_hold_id (FK -> legal_holds.id ON DELETE CASCADE, NOT NULL, INDEX)`
    - `data_category (VARCHAR: user_account, verification_application, report_and_images, claim_and_evidence, message_and_attachment, custody_and_handover, NOT NULL)`
    - `entity_type (VARCHAR: user, verification_application, report, claim, conversation, message, custody_record, NOT NULL)`
    - `entity_id (UUID, NOT NULL)`
    - `expansion_mode (VARCHAR: exact_only, include_children_and_assets, NOT NULL)`
    - `created_at (TIMESTAMPTZ, NOT NULL)`
    - **Constraints:** `UNIQUE (legal_hold_id, entity_type, entity_id)`; validated on create/update (rejects unknown types or malformed UUIDs).
  - **Fail-Safe & Evaluation Rules:** Worker evaluates `legal_hold_scope_targets` deterministically (resolving live child records & shared Cloudinary `public_id`s when `include_children_and_assets` is set) without interpreting `scope_description`. If scope evaluation fails or encounters an unknown state, worker **preserves** the record/asset and logs `LEGAL_HOLD_SCOPE_EVALUATION_ERROR`. Releasing a hold triggers `legal_hold_resumption` to re-evaluate remaining active holds & retention rules.

### 2.6 `categories`, `reports`, `report_images` & `match_suggestions`
- **`categories`**: `id`, `name_en`, `name_rw`, `name_fr`, `risk_level (low, medium, high, restricted)`, `default_retention_days`, `is_active`.
- **`reports`**: `id`, `campus_id`, `reporter_id (FK -> users.id ON DELETE SET NULL)`, `report_type (lost, found)`, `category_id`, `title`, `description` *(general public description)*, `distinguishing_features` *(private — NEVER serialized on public endpoints)*, `approximate_location`, `event_date`, `listing_status`, `is_frozen_by_suspension`, `moderated_by`, `moderation_reason`, `created_at`, `updated_at`.
- **`report_images`**: `id`, `report_id (ON DELETE CASCADE)`, `cloudinary_public_id`, `image_url`, `moderation_status (pending_check, approved, flagged, removed)`, `auto_check_flags (JSONB)`, `moderated_by (NULL)`, `moderated_at (NULL)`, `display_order`.
- **`match_suggestions`**: `id`, `campus_id`, `lost_report_id`, `found_report_id`, `similarity_score`, `contextual_score`, `combined_score`, `algorithm_version`, `matching_signals (JSONB)`, `status`, `reviewed_by`, `reviewed_at`, `created_at`. `UNIQUE (lost_report_id, found_report_id, algorithm_version)`.

### 2.7 `claims`, `claim_evidence`, `verification_records`, `claim_decisions` & `claim_appeals`
- **`claims`**: `id`, `campus_id`, `report_id`, `claimant_id (FK -> users.id ON DELETE SET NULL)`, `status`, `release_authorized`, `release_authorized_by`, `release_authorized_at`, `created_at`, `updated_at`. Partial unique `uq_one_approved_claim_per_report` on `(report_id) WHERE status = 'approved'`.
- **`claim_evidence`**: `id`, `claim_id (ON DELETE CASCADE)`, `evidence_type (description, hidden_feature, photograph, receipt, serial_number, purchase_record, identifying_mark)`, `description`, `cloudinary_public_id`, `mime_type`, `file_size_bytes`, `retention_until`, `created_at`.
- **`verification_records`**: `id`, `claim_id`, `requested_by`, `assigned_custodian_id`, `request_notes`, `custodian_findings`, `finding_media_public_id`, `status`, `requested_at`, `completed_at`.
- **`claim_decisions`**: `id`, `claim_id`, `decided_by (ON DELETE SET NULL)`, `decider_pseudonym`, `decision`, `reason`, `created_at`.
- **`claim_appeals`**: `id`, `claim_id`, `appellant_id (ON DELETE SET NULL)`, `reason`, `assigned_reviewer_id (ON DELETE SET NULL)`, `panel_review_ref`, `status`, `decision_notes`, `created_at`, `decided_at`. *(No fixed deadline.)*

### 2.8 `custody_records`, `custody_transfers`, `handovers` & `handover_confirmations`
- **`custody_records`**:
  - `id`, `campus_id`, `report_id (UNIQUE)`, `exchange_point_id`, `item_reference_code (UNIQUE)`, `qr_enabled (BOOL, DEFAULT FALSE)` *(Optional, Admin-controlled; QR encodes only opaque `item_reference_code`—never PII or private evidence)*
  - `intake_registered_by (FK -> users.id ON DELETE SET NULL)` *(Derived strictly from authenticated session)*
  - `physically_received_by (FK -> users.id ON DELETE SET NULL)` *(Validated eligible university staff member; never arbitrary unvalidated ID; does NOT grant Custodian authority)*
  - `receiver_acknowledgement_status (VARCHAR: acknowledged, pending_acknowledgement, witness_exception_approved, disputed, NOT NULL)` *(Item cannot appear as fully verified physical intake while `pending_acknowledgement`)*
  - `receiver_acknowledgement_method (VARCHAR: self_session, staff_session_ack, handoff_pin_verified, witness_exception, NOT NULL)`
  - `receiver_acknowledged_at (TIMESTAMPTZ, NULL)`
  - `witness_approved_by (FK -> users.id ON DELETE SET NULL, NULL)`, `witness_reason (TEXT, NULL)`, `witness_evidence_notes (TEXT, NULL)`
  - `current_custodian_id (FK -> users.id ON DELETE SET NULL)` *(Assigned only via permanent `custodian_assignments` or active `temporary_custody_authorizations`)*
  - `is_after_hours_deposit (BOOL, DEFAULT FALSE)`, `after_hours_facility_ref (VARCHAR, NULL)`
  - `storage_location`, `intake_condition`, `intake_photos (JSONB)`, `custody_status`, `disposition_status`, `received_at`, `retention_due_at`, `disposition_approved_by`, `disposition_notes`, `disposition_at`.
- **`custody_receiver_pins`** *(CSPRNG short-lived, single-use PINs for physical receiver acknowledgement)*:
  - `id (PK, UUID)`, `custody_record_id (FK -> custody_records.id ON DELETE CASCADE, NOT NULL)`, `target_staff_id (FK -> users.id ON DELETE CASCADE, NOT NULL)`, `pin_hash (VARCHAR, UNIQUE, NOT NULL)` *(SHA-256 hash only; plaintext never stored)*, `delivery_channel (VARCHAR: in_app, email, NOT NULL)` *(No SMS)*, `delivery_status (VARCHAR: pending, delivered, failed, NOT NULL)`, `expires_at (TIMESTAMPTZ, NOT NULL)` *(15 min TTL)*, `attempt_count (INT, DEFAULT 0)`, `max_attempts (INT, DEFAULT 5)`, `used_at (TIMESTAMPTZ, NULL)`, `invalidated_at (TIMESTAMPTZ, NULL)`, `created_at`.
  - **Constraint:** Partial unique index `uq_one_active_pin_per_custody` on `(custody_record_id) WHERE used_at IS NULL AND invalidated_at IS NULL` (ensures resending/replacing never leaves multiple simultaneously valid PINs).
- **`custody_transfers`**: `id`, `campus_id`, `custody_record_id`, `from_custodian_id (ON DELETE SET NULL)`, `to_custodian_id (ON DELETE SET NULL)`, `authorization_type (permanent_custodian, temporary_authorization, admin)`, `authorization_ref_id (UUID)`, `from_location`, `to_location`, `condition_notes`, `transferred_at`.
- **`handovers`**:
  - `id`, `campus_id`, `report_id (UNIQUE)`, `claim_id (UNIQUE)`, `pathway (direct_handover, custodian_handover)`, `status (pending_confirmation, partially_confirmed, completed, cancelled, failed_collection)`
  - `authorized_by_admin_id (ON DELETE SET NULL)`, `expected_releaser_id (ON DELETE SET NULL)` *(Finder or Custodian)*, `expected_recipient_id (ON DELETE SET NULL)` *(Approved Owner)*
  - `receipt_number (UNIQUE, NULL)`, `completed_at (NULL)`, `failure_or_cancel_reason (NULL)`, `created_at`, `updated_at`
  - **Constraints:** `CHECK (expected_releaser_id IS DISTINCT FROM expected_recipient_id)`; `CHECK ((status = 'completed' AND receipt_number IS NOT NULL) OR (status != 'completed' AND receipt_number IS NULL))`.
- **`handover_confirmations`** *(Immutable independent actor confirmation events)*:
  - `id (PK, UUID)`, `handover_id (FK -> handovers.id, NOT NULL)`, `pathway (VARCHAR: direct_handover, custodian_handover, NOT NULL)`, `actor_user_id (FK -> users.id ON DELETE SET NULL)`, `actor_pseudonym (VARCHAR, NOT NULL)`, `confirmation_role (finder_given, custodian_released, owner_received, owner_collected)`, `authorization_ref_id (UUID, NULL)` *(Required for `custodian_released`: `custodian_assignments.id` or `temporary_custody_authorizations.id`)*, `confirmed_at (TIMESTAMPTZ, NOT NULL)`
  - **Constraints:**
    - `UNIQUE (handover_id, confirmation_role)`
    - `UNIQUE (handover_id, actor_user_id)` (prevents one actor from satisfying both independent confirmation roles)
    - `CHECK ((pathway = 'direct_handover' AND confirmation_role IN ('finder_given', 'owner_received')) OR (pathway = 'custodian_handover' AND confirmation_role IN ('custodian_released', 'owner_collected')))` (prevents pathway/role mismatch at DB level).

### 2.9 `conversations`, `messages`, `user_blocks`, `ws_connection_tickets`, `notifications`, `notification_deliveries`, `audit_logs` & `background_jobs`
- **`conversations`**: `id`, `campus_id`, `report_id`, `participant_low_id`, `participant_high_id`, `created_at`, `last_message_at`. `CHECK (participant_low_id < participant_high_id)`, `UNIQUE (report_id, participant_low_id, participant_high_id)`.
- **`messages`**: `id`, `conversation_id`, `sender_id (ON DELETE SET NULL)`, `body`, `attachment_url`, `is_read`, `read_at`, `retention_until`, `created_at`.
- **`user_blocks`**: `id`, `blocker_id`, `blocked_id`, `created_at`. `UNIQUE (blocker_id, blocked_id)`.
- **`ws_connection_tickets`**: `id`, `ticket_hash (UNIQUE)`, `user_id`, `conversation_id`, `origin`, `expires_at`, `used_at`, `created_at`.
- **`notifications`** & **`notification_deliveries`**: `channel (in_app, email)` only (no SMS); `status (pending, accepted_by_provider, delivered, retrying, failed, dead_letter)`.
- **`audit_logs`**: `id`, `campus_id`, `actor_id (ON DELETE SET NULL)`, `actor_pseudonym`, `action`, `entity_type`, `entity_id`, `metadata (JSONB)`, `ip_address`, `created_at`. *(Append-only)*
- **`background_jobs`**: `id`, `job_type` *(`smart_matching`, `notification_dispatch`, `retention_review_scan`, `deactivation_finalize`, `legal_hold_resumption`)*, `idempotency_key (UNIQUE)`, `payload (JSONB)` *(includes `deletion_checkpoints` for partial-deletion safe resumption)*, `status (pending, processing, completed, failed, cancelled, dead_letter)`, `attempts`, `max_attempts`, `scheduled_for`, `locked_at`, `locked_by`, `last_error`, `created_at`, `updated_at`, `completed_at`. *(Lock order: `background_jobs` -> `users FOR UPDATE`; claiming a job does not authorize deletion; cancelled jobs abort safely.)*
