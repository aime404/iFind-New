# iFind — Open Decisions Register

**Document Version:** 1.3  
**Revision Date:** 2026-12-14  
**Status:** Final Pre-Review Register (`UNRESOLVED — INSTITUTIONAL POLICY REQUIRED` vs `PROPOSED DEFAULT`)  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## Decisions Closed by Product Owner Approval
- **SMS Notifications / Provider:** Removed — In-app and Resend Email only.
- **After-Hours Custody Policy:** Approved — normal hours follow UNILAK working hours; secure controlled-access facility for after-hours deposits; after-hours collections deferred until next normal working day.
- **Ownership Appeals:** Approved — no fixed deadline; independent senior reviewer or institutional appeals panel.
- **Python Version & Core Stack:** Approved — Python 3.14 (`3.14.10` configured), FastAPI, Neon PostgreSQL, UUID PKs, PostgreSQL transactional outbox.

---

## 1. Institutional Approvals Required (UNILAK Policy)

| ID | Question | Why It Matters | Available Options | Recommended Approach | Dependent Implementation | Latest Milestone | Blocks MVP? |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| `OD-002` | **Actual item-retention periods per category?** | Governs `retention_due_at` and unclaimed-property review. | Uniform vs. category-specific days | Configurable `default_retention_days` per category/campus (`UNRESOLVED — INSTITUTIONAL POLICY REQUIRED`). | `categories`, `retention_review_scan` | M8 | **Yes** (M8 UAT) |
| `OD-003` | **Exchange-point location, operating hours & staffing?** | Required for UNILAK Kigali Campus Official Exchange Point operations. | Standard university hours vs. extended | Configurable `operating_hours_note` on `exchange_points`. | `exchange_points` UI & notices | M8 / M12 | **No** (needed before launch) |
| `OD-005` | **Category-specific risk & restricted-item handling rules?** | Determines Pathway A (direct) vs. mandatory Pathway B (custody) & restricted handling. | Map categories to `low`, `medium`, `high`, `restricted` | Configurable `categories.risk_level` (`UNRESOLVED — INSTITUTIONAL POLICY REQUIRED`). | `categories`, `handovers` | M5 / M8 | **Yes** (M8 gating) |
| `OD-006` | **Authorized custodians & backup personnel list?** | Identifies initial staff/dedicated custodians for Kigali Campus. | Named staff + dedicated custodian accounts | Admin assigns via `custodian_assignments` once UNILAK nominates personnel. | M8 / M12 seeding | M12 | **No** (needed for launch) |
| `OD-007` | **Message & institutional record retention periods?** | Governs archival/purge of messages and claim evidence after resolution (subject to `legal_holds`). | Retain N days post-handover vs. institutional archive | Configurable retention policy + `legal_holds` + logged Admin moderation. | Archival jobs & privacy | M9 / M12 | **No** (needed before launch) |
| `OD-008` | **Final legal & institutional privacy compliance?** | Rwanda Law No. 058/2021 & UNILAK policy sign-off. | Formal legal review of consent, privacy notice & deletion exceptions | Complete UNILAK legal review prior to production go-live. | Registration consent, deletion retention | M12 | **Yes** (Launch Blocker) |
| `OD-009` | **Hosting-region, backup frequency, retention, RTO & RPO?** | Determines Neon PITR window, auto-suspend, and Render/Vercel region alignment. | Co-located EU/US region; Neon PITR + Render tier | Co-locate Neon & Render; document RTO/RPO and test restore drill. | Infra & restore drill | M3 / M12 | **Yes** (M3 dev, M12 prod) |

---

## 2. Proposed Defaults & Technical Parameters Awaiting Product Owner Approval

| ID | Question | Why It Matters | Options | Proposed / Configurable Approach | Dependent Implementation | Latest Milestone | Blocks MVP? |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| `OD-010` | **Final smart matching similarity threshold?** | Balances false positives vs. missed matches. | Calibrated threshold after M6/M11 evaluation | Configurable threshold validated empirically (`PROPOSED`). | `matching` service config | M6 / M11 | **No** |
| `OD-012` | **Unverified registered user access restrictions (`PROPOSED DEFAULT`)** | Defines exact boundaries for users in `pending_eligibility` after registration. | Allow public browse/search + report submission + basic profile; block claims, private evidence, private messaging, and item collection until verified | **`PROPOSED DEFAULT — REQUIRES PRODUCT OWNER APPROVAL`** (Not one of the 53 confirmed decisions; must be explicitly approved or adjusted). | Auth/eligibility route guards | M4 / M7 | **Yes** (M4/M7 guards) |
