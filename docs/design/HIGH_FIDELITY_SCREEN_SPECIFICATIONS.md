# iFind — High-Fidelity Screen Specifications (Milestone 2 Phase A)

Covers all 39 required screens across Student/Staff Web (14), Admin/Super Admin Console (13), and Mobile (12).

---

## A. Student/Staff Web Application (`apps/web`) — 14 Screens
1. **Landing / Discovery Page:** Deep navy hero with subtle electric-blue gradient, immediate "Report Lost" / "Report Found" CTAs, live campus search bar, recent redacted item cards, and how-it-works (Pathway A direct vs Pathway B exchange point).
2. **Login & Account Access:** Explicit identifier-type selector (`Email` | `Registration No.` | `Phone`), password field, forgot-password link, `EN`/`RW`/`FR` toggle.
3. **Registration:** Personal or institutional email accepted, optional phone (no SMS), optional/conditional reg number, campus selector (`UNILAK Kigali Campus`), password strength meter.
4. **Main Dashboard:** Eligibility status banner (decision-only—no progress tracker; immediate reporting always enabled), active reports summary, smart match alerts, pending handover confirmations.
5. **Lost-Item Reporting:** Structured form (category, title, general public description, private distinguishing features clearly marked *Private — Hidden from Public*, approximate location, date, photo upload with automated moderation notice).
6. **Found-Item Reporting:** Same structured form + optional drop-off intent (Direct low-risk vs Official Exchange Point deposit).
7. **Search & Browse Listings:** Filter sidebar (type, category, campus, date, distinct `listing_status` & `custody_status` badges) + responsive card grid exposing **only** general description, category, location, date, and approved public photos.
8. **Item Details:** Public metadata, distinct `listing_status` & `custody_status` badges, "Submit Ownership Claim" CTA, "Message Finder/Reporter" CTA (gated if `OD-012` applies).
9. **Matching Suggestions:** Side-by-side comparison cards showing `combined_score` & `matching_signals` with explicit banner: *"Match suggestions do not prove ownership"*, plus `Relevant` / `Dismiss` feedback buttons.
10. **Claim Submission & Ownership Evidence:** Private modal/page supporting all 7 evidence types (`description`, `hidden_feature`, `photograph`, `receipt`, `serial_number`, `purchase_record`, `identifying_mark`) with privacy lock indicator.
11. **My Reports & Claims:** Tabbed tracker for submitted reports, claims (`submitted` -> `approved` / `rejected` / `appealed`), independent appeal submission (no fixed deadline), and independent handover confirmation (`confirm-release` / `confirm-receipt`).
12. **Messaging:** 2-column inbox + real-time WebSocket thread (single-use ticket auth), block user action, report message action, warning banner not to send private ownership evidence in chat.
13. **Notifications:** Filterable In-app notification center (In-app + Email only—no SMS), unread badges, and preference toggles with mandatory security notices locked ON.
14. **Profile & Account Settings:** Profile photo, language (`EN`/`RW`/`FR`), verified primary email swap, session list, and 7-day grace-period account deactivation (current password required, cancel button during grace).

---

## B. Admin / Super Admin Web Console (`apps/admin`) — 13 Screens
1. **Admin Login:** Dedicated `#0B192C` governance login screen with campus/institutional badge.
2. **Administrative Dashboard:** Campus-scoped live KPI cards (lost/found counts, pending eligibility, pending claims, items in custody, disputes) + action queues.
3. **Verification Review:** Internal Admin queue of `institutional_verification_applications` with historical submissions, supporting docs viewer, approve/reject with mandatory reason.
4. **Lost & Found Report Management:** Moderation queue, automated photo-check flags (`report_images`), approve/reject/archive actions.
5. **Claims & Ownership Decisions:** Side-by-side competing claims comparator, private signed evidence viewer (logged), "Request Custodian Physical Verification" drawer, final decision (`approved`, `rejected`, `disputed`, `inconclusive_held`).
6. **Custody & Exchange-Point Management:** Custody intake (`intake_registered_by` from JWT, validated `physically_received_by` + acknowledgement status / witness exception), transfers, optional Admin-controlled opaque QR toggle (`qr_enabled`), after-hours deposit indicator, unclaimed retention queue.
7. **Custodian Assignments & Temporary Authorizations:** Permanent `custodian_assignments` (campus-wide or exchange-point) + time-limited `temporary_custody_authorizations` manager.
8. **Messaging Moderation & Reports:** Reported messages queue, controlled audit-logged conversation inspection, `legal_holds` placement & `POST /admin/legal-holds/{id}/release`.
9. **Appeals:** Two distinct queues: (a) Independent Ownership Appeals (routed away from original decider) and (b) Disciplinary Appeals (routed to original Admin while restrictions stay active).
10. **User Management:** Account status (`active`, `restricted`, `suspended`, `terminated`), graduated disciplinary action issuer, reinstatement.
11. **Campus Management:** Campus directory, single active `official_central` exchange point per campus, controlled `exchange_point_transitions`.
12. **Super Admin Institution-Wide Management:** Cross-campus analytics, `admin_campus_assignments` manager, global categories/risk levels, CSV/PDF exports.
13. **Audit & Policy Settings:** Filterable immutable `audit_logs` viewer, retention/policy configuration.

---

## C. Mobile Application (`apps/mobile` — React Native + Expo) — 12 Screens
1. **Welcome / Onboarding:** Clean UNILAK branded slides explaining immediate reporting, private claims, and safe campus recovery.
2. **Login & Registration:** Touch-friendly explicit identifier-type picker, `expo-secure-store` session indicator, `EN`/`RW`/`FR` selector.
3. **Mobile Dashboard:** Compact greeting, quick Lost/Found action tiles, active items carousel, unread notifications/messages summary.
4. **Report Lost Item:** Step-by-step mobile wizard with large tap targets, category chips, and private-details lock toggle.
5. **Report Found Item:** Step-by-step wizard + exchange-point drop-off option.
6. **Camera / Photo Upload:** Native Expo Camera / Gallery picker with framing guide, privacy warning (avoid capturing IDs/faces unless needed), and upload progress state.
7. **Search & Item Discovery:** Sticky search bar, horizontal filter chips, single-column clean item cards with `listing_status` & `custody_status` pills.
8. **Item Details & Matching Suggestions:** Full-bleed image carousel, general details, match signal chips, sticky bottom "Submit Claim" CTA.
9. **Claim Submission:** Mobile-optimized evidence builder with camera/receipt attachment and private-evidence lock badge.
10. **Notifications:** Grouped in-app alerts (email mirror notice, no SMS) with swipe-to-read.
11. **Messaging:** Native-feeling 1-to-1 chat thread with WebSocket ticket status, attachment button, block/report menu.
12. **Profile & Settings:** Language switcher (`EN`/`RW`/`FR`), notification toggles, active sessions, deactivation request/cancel flow.

---

## D. Proposed Screen Implementation Order (Phase B & Subsequent Milestones)
1. **Milestone 2 (Phase B Foundation):** Shared `tokens.ts` + `tokens.css`, `en`/`rw`/`fr` i18n setup, reusable UI primitives (Button, Input, Select, Badge, Card, Table, Modal/Dialog, Toast, Empty/Loading/Error states), responsive `apps/web` + `apps/admin` shells, and `apps/mobile` React Native + Expo frontend foundation shell (full mobile business functionality remains in its designated later stages).
2. **Milestones 4–5:** Auth, Eligibility Review, Profile, and Lost/Found Reporting screens.
3. **Milestones 6–8:** Search, Smart Matching, Claims/Evidence, and Custody/Handover screens.
4. **Milestones 9–10:** Messaging, Notifications, Admin & Super Admin consoles.
5. **Designated Mobile Implementation Stages:** Full `apps/mobile` Expo feature screens consuming the same `backend/` APIs and `packages/shared/` contracts.

---

## E. Approved-Requirement Coverage Confirmation (39 Screens)
All 39 screens cover the approved baseline requirements:
- Immediate reporting for all registered users; manual institutional eligibility (no user progress tracker); `OD-012` unverified-user gating kept explicitly unresolved.
- Public redaction (no PII or `distinguishing_features`); photo moderation; 7 claim evidence types; atomic claims & independent ownership appeals (no deadline).
- Pathway A (direct finder-to-owner, no Custodian) & Pathway B (Custodian-managed); temporary custody authorization; optional Admin-controlled opaque QR (`qr_enabled`); after-hours deposit/deferred collection; 7-day deactivation grace & `legal_holds`.
- In-app + Email (Resend) only (no SMS); WebSocket single-use tickets; `EN`/`RW`/`FR` localization; Campus Admin isolation vs Super Admin institution-wide scope.
