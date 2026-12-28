# iFind — Project Charter

**Project Name:** iFind — Campus Lost & Found Management and Recovery System  
**Institution:** University of Lay Adventists of Kigali (UNILAK)  
**Initial Campus:** UNILAK Kigali Campus  
**Product Owner:** Aime Maurice  
**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Baseline (Pending Independent Review)  
**Authoritative Source:** [MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md](file:///Users/aime/Documents/iFind-New/docs/MASTER_REQUIREMENTS_AND_PRODUCT_SPECIFICATION.md)

---

## 1. Executive Summary

iFind is a centralized, secure, accountable campus lost-and-found management and item recovery platform built for the University of Lay Adventists of Kigali (UNILAK), launching first at the UNILAK Kigali Campus. It replaces fragmented, informal recovery channels—such as WhatsApp groups, physical notice boards, and undocumented manual handovers—with a unified digital platform that connects reporting, smart matching, ownership verification, physical custody tracking, private messaging, notifications, and administrative oversight.

iFind is being built as an entirely new project in a new repository, leaving any previous iFind implementation and database completely untouched. The initial release targets a responsive web application (desktop, tablet, and mobile) using a modular monolithic architecture, with native Android and iOS applications planned for subsequent phases.

---

## 2. Business Objectives & Problem Statement

### 2.1 Problem Statement
Students and staff currently rely on informal channels to report and recover lost or found property. This creates:
- **Low discoverability:** Reports are buried in chat histories or scattered across physical notice boards.
- **No ownership accountability:** No structured evidence collection or administrator-verified ownership decisions.
- **No chain of custody:** Items handed to staff or offices lack standardized intake records, storage tracking, or digital handover receipts.
- **Privacy and security risks:** Public posts often expose personal contact details or sensitive identification numbers.
- **Lack of operational visibility:** University leadership cannot measure recovery rates, unresolved cases, or unclaimed property aging.

### 2.2 Project Objectives
1. Provide a single, authoritative digital platform for reporting lost and found items at UNILAK Kigali Campus (scalable to additional UNILAK campuses).
2. Enforce strict institutional eligibility verification (manual admin review) separate from item ownership verification.
3. Support intelligent lost-and-found matching (TF-IDF + cosine similarity + contextual signals) strictly as decision support, never as automated proof of ownership.
4. Establish end-to-end physical custody accountability at each campus's official exchange point, alongside documented direct handovers for eligible low-risk items.
5. Deliver a real, production-grade application with zero mock data, backend-enforced RBAC, campus-level data isolation, and comprehensive audit logging.
6. Support trilingual localization (English, Kinyarwanda, French) across UI, notifications, and templates.

---

## 3. Scope

### 3.1 In Scope (Web MVP)
- **Responsive Web Application:** Desktop, tablet, and mobile-responsive web UI using React, Vite, TypeScript, and Tailwind CSS ("Hybrid Premium and Futuristic" visual direction).
- **Backend & Persistence:** Python 3.14 + FastAPI modular monolith with SQLAlchemy 2.0, Alembic migrations, and Neon PostgreSQL (separate project/database from any prior iFind system).
- **Identity & Access Control:** Registration for students and staff (personal or institutional email), explicit-identifier login (email/registration number/phone), manual institutional eligibility review, JWT access/refresh tokens, bcrypt hashing, and backend-enforced RBAC (`Student`, `Staff`, `Admin`, `Super Admin`) with explicit, revocable `Custodian` authorization.
- **Lost & Found Reporting:** Immediate submission by all registered users, editing, browsing, searching, filtering, sorting, and moderation of reports with Cloudinary image storage and public redaction of distinguishing features.
- **Smart Matching:** `scikit-learn` TF-IDF + cosine similarity + contextual scoring (category, location, date) with configurable thresholds and versioned algorithms.
- **Claims & Ownership Verification:** Private claim evidence submission, admin review, optional custodian physical verification, dispute/competing-claim handling, appeals, and documented final admin decisions.
- **Custody & Handovers:** Official campus exchange point custody intake with unique item reference numbers (and optional Admin-controlled opaque QR codes), custody transfers (permanent and temporary Staff authorizations), retention tracking (no auto-disposal), custodian-managed handovers, and documented direct finder-to-owner handovers with independent confirmations.
- **Messaging & Notifications:** Real-time WebSocket 1-to-1 private messaging (single-use ticket auth) persisted in PostgreSQL; notifications via In-app and Email (Resend) only with mandatory security notifications.
- **Internationalization:** English, Kinyarwanda, and French via a unified i18n framework.
- **Administration & Analytics:** Campus-scoped Admin dashboards and institution-wide Super Admin dashboards with real-data analytics and CSV/PDF exports.

### 3.2 Out of Scope (Web MVP / Future Phases)
- Native mobile applications (Android and iOS via React Native / Expo — planned for subsequent phases).
- Automated item disposal upon retention expiry (explicitly prohibited; requires authorized university representative approval).
- Automated ownership approval or item release based solely on smart matching scores (explicitly prohibited).
- Modifications to or data migration from the old iFind project or database (strictly untouched).

---

## 4. Governance, Roles & Decision Authority

| Role | Responsibility & Authority |
| :--- | :--- |
| **Product Owner (Aime Maurice)** | Final authority on product requirements, milestone sign-off, open decisions, and scope changes. |
| **Super Admin** | Institution-wide configuration, campus creation, Admin assignment, global policies/categories, cross-campus analytics. |
| **Admin** | Campus-scoped operational authority: institutional eligibility approval, report moderation, final ownership claim decisions, dispute management, custody oversight. |
| **Custodian** | Campus-scoped, explicitly authorized & revocable physical custody role: intake, condition/storage logging, custody transfers, physical verification observations, authorized release. Does not decide ownership by default. |
| **Staff** | Standard user capabilities; additional duties only when explicitly granted (e.g., Custodian). |
| **Student** | Standard user capabilities: report lost/found items, browse/search, claim items with private evidence, message, track handovers. |

---

## 5. Development Strategy & Timeline Guardrails

- **Milestone-Driven Delivery:** 12 sequential, gated milestones. Each milestone requires defined scope, implementation tasks, acceptance criteria, tests, evidence of completion, and explicit Product Owner approval before advancing.
- **Target Schedule:** ~5 weeks target for the web MVP. **Quality takes strict priority over deadline**—no security, authorization, or accountability requirement may be skipped to meet the target.
- **Zero-Mock Policy:** No mock data or non-functional UI placeholders may be presented as live functionality.

---

## 6. Key Risks & Constraints

1. **Unresolved Institutional Policies:** Retention periods, exchange point hours, after-hours procedures, and category risk rules require UNILAK / Product Owner confirmation before production launch.
2. **Python 3.14 Native-Extension Verification:** Python 3.14.10 is selected and configured; `bcrypt` (`5.1.0`) requires source compilation (`tar.gz`) on Python 3.14 unless a `cp314` wheel is published before Milestone 4.
3. **Legal & Data Protection Review:** Platform must align with Rwanda Law No. 058/2021 on Protection of Personal Data and Privacy and UNILAK institutional policies; formal legal review is required before production go-live.
