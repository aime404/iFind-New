> **SUPERSEDED HISTORICAL DOCUMENT:** Retained for Prompt 04 historical audit traceability only. The authoritative v1.4 API contract is [API_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/API_SPECIFICATION.md) and [FINAL_DOCUMENTATION_CLOSEOUT_REPORT.md](file:///Users/aime/Documents/iFind-New/docs/FINAL_DOCUMENTATION_CLOSEOUT_REPORT.md).

# iFind — API Contract Change Summary (Historical — Prompt 04)

**Document Version:** 1.3  
**Revision Date:** 2026-12-14  
**Comparison:** Aligned with [API_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/API_SPECIFICATION.md) v1.3

---

## 1. Major Contract Enhancements (v1.3)

- **Independent Handover Confirmations:** Removed the single combined `POST /custody/{id}/release` request that accepted both `custodian_confirmed` and `recipient_confirmed`. Replaced with separate authenticated actor endpoints:
  - `POST /handovers/{id}/confirm-release` (authenticated Finder for Pathway A; authenticated Custodian for Pathway B)
  - `POST /handovers/{id}/confirm-receipt` (authenticated Approved Owner only)
  - `POST /handovers/{id}/cancel` (blocks subsequent confirmations)
  - Actor identity is derived strictly from the JWT session; receipt generation occurs **only** after both independent confirmations.
- **Email Verification & Institutional Verification Separation:**
  - Added `POST /auth/verify-email` and `POST /auth/verify-email/resend` (single-use, time-limited tokens; resend invalidates prior unused tokens).
  - Added `POST /users/me/verification-applications`, `GET /admin/verification-applications`, and `POST /admin/verification-applications/{id}/decide` supporting unlimited historical reapplications without exposing user progress tracking.
- **Temporary Custody Authorizations:** Added `POST /admin/temporary-custody-authorizations` and `.../revoke` for time-limited, campus/exchange-point-scoped Staff transfer authorization.
- **Account Deactivation & Permanent Deletion:** Updated `POST /users/me/deactivate` (password confirmation, obligation check, 7-day grace period, no extra reminders) and `POST /users/me/deactivate/cancel`.
- **Public Report Redaction & Photo Moderation:** Clarified `ReportPublicOut` excludes `distinguishing_features`, serial numbers, PII, and `claim_evidence`; added `POST /admin/report-images/{id}/moderate`.
- **Exchange-Point Transition & Legal Holds:** Added `POST /super-admin/exchange-points/{id}/transition` and `POST /admin/legal-holds`.
- **WebSocket Single-Use Ticket Auth:** Standardized `POST /api/v1/conversations/{id}/ws-ticket` -> `WSS /api/v1/ws/conversations/{id}?ticket=<ticket>` with `Origin` validation and atomic replay protection (removing all long-lived JWT query-string / `Sec-WebSocket-Protocol` token handling).
