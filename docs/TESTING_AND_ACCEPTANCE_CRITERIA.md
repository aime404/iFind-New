# iFind — Testing and Acceptance Criteria

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout QA Baseline (**Documentation-Defined Acceptance Tests Only — 0 Executed; No Implementation Exists**)  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Core Acceptance Principle (`APPROVED PRODUCT DECISION`)

A feature is complete only when it has working Python 3.14 / FastAPI backend behavior, PostgreSQL persistence, backend-enforced RBAC and campus isolation, server-side validation, zero mock data, and passing automated tests.

*Note: All 140 test scenarios below are **documentation-defined acceptance tests** to be implemented and executed in Milestones 4–11. None have been executed yet.*

---

## 2. Mandatory Acceptance Test Suite (140 Scenarios)

### Handover Tests (Pathways A & B)
1. Successful direct finder-to-owner handover (Pathway A) without a Custodian.
2. Finder cannot confirm owner receipt (`POST /handovers/{id}/confirm-receipt` returns `403`).
3. Owner cannot confirm finder delivery (`POST /handovers/{id}/confirm-release` returns `403`).
4. Successful Custodian-managed handover (Pathway B) with two independent authenticated actors.
5. Admin cannot confirm owner collection on the owner's behalf (`403`).
6. One actor cannot submit both required confirmations (`UNIQUE (handover_id, actor_user_id)` / `403`).
7. Expired or revoked Custodian authorization is rejected (`403`).
8. Out-of-scope Custodian authorization (wrong campus/exchange point) is rejected (`403`).
9. Duplicate confirmations do not create duplicate receipts (`UNIQUE (handover_id, confirmation_role)` / `409`).
10. Canceled handovers cannot be completed afterward (`409`).
11. Receipts (`receipt_number`) are generated only after both required independent confirmations (`CHECK` constraint).

### Account Deletion Tests
12. Deactivation is blocked (`409`) when unresolved obligations remain (both at request and pre-finalization recheck).
13. Correct-password requirement is enforced (`401` on wrong password; no separate email confirmation required).
14. Seven-calendar-day grace period is enforced before finalization (no extra reminders sent).
15. User can cancel during the 7-day grace period (`POST /users/me/deactivate/cancel`).
16. Cancellation restores normal account access immediately without Admin approval.
17. Final deletion permanently removes personal data, credentials, and the user account as specified.
18. Mandatory retained accountability records remain available under minimization/pseudonymization controls.
19. Active `legal_holds` prevent prohibited deletion of held records.
20. Eligible identifiers (`user_identifiers`) are released and can be reused after finalization.
21. Re-registration requires fresh institutional verification (`pending_eligibility`).
22. Old privileges (`admin`, `custodian`, `verified_eligible`) are not automatically restored on re-registration.

### Institutional Verification & Email Verification Tests
23. Unlimited institutional verification reapplications are supported.
24. Every submission and decision remains historically traceable (`institutional_verification_applications`).
25. Rejected applicants can correct information and resubmit with supporting evidence.
26. Admin decision notifications (In-app + Resend Email) are sent appropriately.
27. Intermediate verification progress is not exposed to users (no user progress-tracking endpoint).
28. Email verification tokens (`email_verification_tokens`) expire after TTL (`410`).
29. Email tokens are single-use (`used_at IS NOT NULL` rejected).
30. Invalid and reused email tokens are rejected (`400`/`410`), and resend invalidates prior unused tokens.
31. Primary email change requires verifying the replacement email before swapping `is_primary = TRUE`.
32. Email verification does not automatically approve institutional eligibility.

### Temporary Custody Authorization Tests
33. Authorized temporary staff (`temporary_custody_authorizations`) can perform permitted custody transfers.
34. Expired temporary authorization is rejected (`403`).
35. Revoked temporary authorization is rejected (`403`).
36. Wrong-campus temporary authorization is rejected (`403`).
37. Wrong-exchange-point temporary authorization is rejected (`403`).
38. Temporary custody authorization cannot grant Admin or Super Admin privileges (`403`).
39. Grant and revocation actions are recorded in `audit_logs`.

### Additional Consistency, Security & Reliability Tests
40. After-hours deposits are logged into custody with distinct receiver, registrar, and responsible custodian.
41. After-hours collection attempts are deferred until normal UNILAK working hours (`409`/`422`).
42. Active `legal_holds` preserve relevant messages, attachments, and claim evidence.
43. Exchange-point replacement (`exchange_point_transitions`) transfers outstanding responsibilities safely without orphaned records.
44. Public reports (`GET /reports`, `GET /reports/{id}`) expose only general info and never reveal `distinguishing_features`, serial numbers, or ownership evidence.
45. Automated photo checks and moderation prevent unauthorized public exposure of flagged/removed images.
46. Unverified registered users can submit lost and found reports immediately under approved rules.
47. Campus isolation and role-based access (`student`, `staff`, `admin`, `super_admin`) remain enforced on all endpoints.
48. Claim concurrency (`SELECT ... FOR UPDATE` + `uq_one_approved_claim_per_report`) and independent ownership appeals (no deadline, different reviewer) remain intact.
49. Single-use WebSocket tickets (`ws_connection_tickets`) cannot be reused or used after expiry, and origin validation is enforced.
50. Notification retries (In-app + Resend Email only; no SMS) remain idempotent and distinguish `accepted_by_provider` from `delivered`.

### Prompt 04A Closeout Acceptance Tests (31 Additional Scenarios)

#### Exclusion & Packaging
51. Optional Admin-controlled QR codes (`POST /custody/{id}/qr-code`) encode only opaque `item_reference_code` and never expose PII or private ownership evidence.
52. Both root and `docs/` master specifications are included in the final package.
53. Both master specifications are byte-identical (verified via `diff -q` and SHA-256).
54. The final ZIP contains all required documentation, Prompt 04 reports, and Prompt 04A closeout reports.

#### Account Deletion & Data Lifecycle
55. Account deletion removes unnecessary profile and authentication data (`users`, `user_identifiers`, `user_sessions`, tokens).
56. Institutional verification evidence (`institutional_verification_applications`) follows its approved deletion/retention policy.
57. Reports and `report_images` follow their defined anonymization/deletion lifecycle.
58. Cloudinary assets are deleted where appropriate (avatars, unheld images/evidence/attachments).
59. Claim evidence is deleted or retained according to its lifecycle.
60. Messages and attachments follow deletion and retention rules.
61. Legal-held messages and files (`legal_holds`) are protected from deletion.
62. Held external assets (`legal_holds.external_asset_refs`) remain protected from Cloudinary deletion.
63. Background jobs (`background_jobs`) do not execute prohibited actions after account deletion.
64. Reusable identifiers (`user_identifiers`) are released safely on finalization.
65. Retained accountability records remain access-controlled (`ON DELETE SET NULL` + pseudonymization) and auditable.

#### Custody Intake Receiver Validation
66. Intake registrar (`intake_registered_by`) is derived from the authenticated JWT session.
67. Arbitrary unvalidated physical receiver IDs are rejected (`422`/`403`).
68. A valid eligible university staff physical receiver can be recorded with attribution method.
69. Physical receipt (`physically_received_by`) does not automatically grant Custodian privileges.
70. Intake registrar, physical receiver, and responsible custodian remain distinct where applicable.

#### Handover Integrity & Concurrency
71. Direct handover (Pathway A) works without a Custodian.
72. Finder cannot confirm receipt (`403`).
73. Owner cannot confirm delivery (`403`).
74. Custodian-managed release (Pathway B) requires an authorized Custodian.
75. Admin cannot confirm owner collection (`403`).
76. Expected recipient must match the approved owner (`403`).
77. One actor cannot satisfy both required confirmation roles (`UNIQUE (handover_id, actor_user_id)`).
78. Invalid pathway/role combinations are rejected (`CHECK` constraint & `422`/`409`).
79. Expired or revoked temporary authorization is rejected (`403`).
80. Concurrent confirmations cannot generate duplicate receipts (`SELECT ... FOR UPDATE` + `UNIQUE`).
81. Receipt generation (`receipt_number`) occurs only after both valid independent confirmations (`CHECK` constraint).

### Prompt 04B Final Correction Acceptance Tests (33 Additional Scenarios)

#### Account Deletion Finalization (`deactivation_finalize`)
82. Finalization does not occur before the seven-calendar-day grace period (`deactivation_effective_at <= NOW()`).
83. Expired `deactivation_pending` accounts are identified and processed by `deactivation_finalize`.
84. Concurrent workers (`SELECT ... FOR UPDATE SKIP LOCKED` + `idempotency_key`) cannot cause duplicate destructive processing.
85. Obligations (claims, handovers, custody, disputes) are rechecked immediately before finalization.
86. Active `legal_holds` protect **only** their defined scope (unrelated account personal data is still deleted).
87. Multiple overlapping `legal_holds` are all respected during finalization.
88. Eligible personal data and unheld Cloudinary assets are permanently deleted.
89. Required accountability records remain preserved and appropriately pseudonymized (`ON DELETE SET NULL` + `actor_pseudonym`).
90. Failed deletion jobs retry safely with exponential backoff and escalate to `dead_letter` after `max_attempts`.
91. Partial deletion (`deletion_checkpoints`) resumes safely without damaging retained records or reporting `completed` prematurely.
92. `user_identifiers` are not released prematurely before final atomic deletion completes.
93. Final deletion completion is audited (`USER_ACCOUNT_PERMANENTLY_DELETED`).

#### Physical Receiver Acknowledgement
94. Intake registrar (`intake_registered_by`) is derived strictly from the authenticated JWT session.
95. Arbitrary unvalidated physical receiver IDs are rejected (`422`/`403`).
96. Self-session acknowledgement (`self_session`) is attributable and sets `receiver_acknowledgement_status = 'acknowledged'`.
97. A selected staff member without acknowledgement stays `pending_acknowledgement` and does not count as verified physical receipt.
98. Independent receiver acknowledgement (`POST /custody/{id}/acknowledge-receipt`) is tied to the exact custody intake record.
99. Expired, reused, or invalid handoff PINs (`custody_receiver_pins`) are rejected (`400`/`410`/`429`).
100. Duplicate physical receiver acknowledgements are rejected (`409`).
101. Unauthorized staff cannot acknowledge receipt on behalf of another person (`403`).
102. Institutional witness exceptions (`witness_exception`) require attributable evidence, reason, and approving authority (`422` if missing).
103. Physical receipt does not grant permanent or temporary Custodian privileges.
104. Intake registrar, physical receiver, and responsible Custodian remain distinct where applicable.

#### Legal-Hold Release & Deletion Resumption
105. Unauthorized legal-hold release (ordinary user or unrelated-campus Admin) is rejected (`403`).
106. An active legal hold can be released by an authorized Campus Admin or Super Admin (`POST /admin/legal-holds/{id}/release`).
107. A mandatory non-empty `release_reason` is required (`422` if missing).
108. Duplicate release of an already-released hold is rejected safely (`409`).
109. Releasing actor (`released_by`) and timestamp (`released_at`) are recorded atomically.
110. Another active legal hold continues to protect overlapping data and external assets after one hold is released.
111. Eligible deletion jobs (`legal_hold_resumption`) resume only after re-evaluating other active holds and retention rules.
112. External Cloudinary assets (`external_asset_refs`) remain protected when another hold applies.
113. Failed resumed deletion jobs retry safely via `background_jobs`.
114. The released `legal_holds` record remains preserved in historical/audit records (never deleted).

### Prompt 04C Final Micro-Correction Acceptance Tests (26 Additional Scenarios)

#### Deletion Cancellation Concurrency
115. Cancellation while `deactivation_finalize` is `pending` in `background_jobs` cancels the job and restores `active` status.
116. Cancellation after a worker claims `deactivation_finalize` (`processing`) but before acquiring `users FOR UPDATE` prevents deletion and aborts the worker safely.
117. Concurrent cancellation and finalization serialize cleanly on `users FOR UPDATE` with deterministic winner/loser behavior.
118. Two workers attempting `deactivation_finalize` concurrently cannot both process the same account (`SKIP LOCKED` + `idempotency_key`).
119. Worker restart after a failed or interrupted transaction before the irreversible commit boundary resumes safely via `deletion_checkpoints`.
120. No destructive deletion occurs after a successfully serialized cancellation (and post-commit cancellation returns `ACCOUNT_ALREADY_DELETED`).

#### Receiver PIN Generation, Delivery & Witness Exception
121. Backend automatically generates a CSPRNG PIN when `handoff_pin` intake mode is selected.
122. Only the SHA-256 `pin_hash` is stored in `custody_receiver_pins` (never plaintext).
123. Plaintext PIN is delivered **only** to the named `physically_received_by` staff via authenticated in-app notification or verified email (Resend, no SMS).
124. Intake registrar never receives the plaintext PIN in `POST /custody/intake` response, logs, audit metadata, URLs, or ordinary admin responses.
125. Resending a PIN (`POST /custody/{id}/acknowledge-receipt/resend-pin`) invalidates all prior unused PINs (`uq_one_active_pin_per_custody`).
126. Expired (>15 min) or invalidated PINs are rejected (`410`/`400`).
127. Exceeding `max_attempts` (5) invalidates the PIN (`429`).
128. PIN delivery failure leaves intake in `pending_acknowledgement` rather than falsely marking it verified.
129. Duplicate PIN acknowledgement attempts are rejected (`409`), and successful acknowledgement records receiver identity, method, and timestamp.
130. Witness-exception pathway requires an eligible campus staff witness, authorized Admin, mandatory reason, and attributable evidence, remaining distinct from digital acknowledgement.

#### Machine-Readable Legal-Hold Scope
131. `exact_only` scope protects only the targeted entity and its direct `external_asset_refs` without over-broadening.
132. `include_children_and_assets` deterministically expands permitted child records (evidence, messages, attachments, images).
133. Multiple overlapping `legal_hold_scope_targets` are evaluated cumulatively.
134. An external Cloudinary asset shared by held and unheld records is preserved while any active hold references it.
135. Newly associated child records or assets added under a held parent while a hold is active are automatically protected.
136. Invalid or malformed `scope_targets` payloads are rejected (`422`) on hold creation.
137. Unknown `entity_type` or `data_category` values are rejected (`422`) on creation and fail-safe preserved if encountered by worker.
138. Unresolved scope evaluation preserves the data/asset and logs `LEGAL_HOLD_SCOPE_EVALUATION_ERROR`.
139. Releasing one hold while another overlapping hold remains active preserves the overlapping data/assets during `legal_hold_resumption`.
140. Fail-safe preservation guarantees zero data/asset deletion whenever scope evaluation cannot reliably determine protection status.
