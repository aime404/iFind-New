# iFind — UI/UX Design Specification

**Document Version:** 1.4  
**Revision Date:** 2026-12-14  
**Status:** Final Closeout Baseline (No frontend components implemented)  
**Approved Visual Direction:** Hybrid Premium and Futuristic

---

## 1. Visual Design Direction

iFind's interface combines institutional trustworthiness (**Premium**) with crisp, forward-looking clarity (**Futuristic**):

- **Design Characteristics:**
  - Deep navy primary navigation (`#0B192C` / `#0F213A`).
  - Premium blue-and-white foundation with clean white (`#FFFFFF`) and soft-blue (`#F4F8FF` / `#EBF2FF`) content surfaces.
  - Electric-blue primary accents (`#2563EB` / `#0066FF`) for primary CTAs, active indicators, and focus states.
  - Tasteful, restrained gradients and subtle glassmorphism (`backdrop-blur`) on elevated overlays/headers.
  - Refined typography (`Inter` / `Plus Jakarta Sans` for UI, `JetBrains Mono` for item reference numbers).
  - Consistent 4px/8px spacing grid, crisp 1px borders (`#E2E8F0`), subtle elevation shadows, and purposeful micro-interactions.
- **Explicit Anti-Patterns (Avoid):**
  - Generic off-the-shelf dashboard templates.
  - Excessive neon, cyberpunk glows, or overloaded gradients.
  - Cluttered layouts, excessive rounded-pill cards, or amateur form styling.
  - Fake statistics, decorative charts without real DB backing, or non-functional buttons.

---

## 2. Design Tokens (Baseline)

| Token Category | Token / Value | Usage |
| :--- | :--- | :--- |
| **Nav Navy** | `#0B192C` | Sidebar / top navigation shell |
| **Surface Primary** | `#FFFFFF` | Cards, forms, modals, tables |
| **Surface Soft Blue** | `#F4F8FF` | Page canvas, subtle section backgrounds |
| **Electric Blue** | `#2563EB` (Hover `#1D4ED8`) | Primary buttons, active links, focus rings |
| **Text Primary / Muted** | `#0F172A` / `#475569` | High-contrast body & secondary labels |
| **Semantic Status** | Emerald `#059669`, Amber `#D97706`, Crimson `#DC2626`, Indigo `#4F46E5` | Distinct `listing_status` vs. `custody_status` badges |
| **Border Radius** | `8px` (inputs/buttons), `12px` (cards/panels) | Clean, structured geometry (not overly rounded) |
| **Spacing Scale** | `4, 8, 12, 16, 24, 32, 48px` | Consistent vertical rhythm and grid gutters |

---

## 3. Role-Specific Experiences

| Role | Primary Workspace & Navigation | Key Capabilities |
| :--- | :--- | :--- |
| **Student** | Discovery & Recovery Portal (Top/Side nav) | Report Lost/Found, Browse/Search, View Smart Matches, Submit Private Claims, 1-to-1 Chat, Track Handovers, Profile/Language/Notifications. |
| **Staff** | Discovery Portal + Optional Duty Switcher | Standard user features; Custodian tools appear only if explicitly authorized. |
| **Custodian** | Official Exchange Point Operations Console | Custody Intake & Item Reference generation, Condition/Storage logging, Custody Transfers, Physical Verification Requests, Authorized Release & Receipt. |
| **Admin** | Campus Operations & Verification Workspace | Eligibility Approval Queue, Report Moderation, Claims & Evidence Review, Dispute Resolution, Unclaimed Property Queue, Campus Analytics. |
| **Super Admin** | Institution-Wide Governance Console | Campus Management, Admin Assignment, Global Categories/Policies, Cross-Campus Analytics, CSV/PDF Exports, Full Audit Logs. |

---

## 4. Responsiveness, Accessibility & Internationalization

- **Responsive Breakpoints:**
  - **Desktop (`>= 1280px`):** Persistent left navy sidebar + multi-column data grids and side-by-side claim evidence/verification panels.
  - **Tablet (`768px–1279px`):** Collapsible sidebar drawer + 2-column card grids.
  - **Mobile (`360px–767px`):** Top bar + bottom/drawer navigation, single-column stacked cards, touch-friendly targets (`>= 44x44px`).
- **Accessibility (WCAG 2.1 AA):** Full keyboard navigation, visible electric-blue focus rings, semantic landmarks, `>= 4.5:1` contrast, descriptive `alt` text, and ARIA live regions for notifications/chat.
- **Internationalization (`en`, `rw`, `fr`):** Single React i18n framework (`react-i18next` or equivalent); no duplicated screens; layout tested against longer French and Kinyarwanda strings.

---

## 5. Screens Requiring High-Fidelity Visual References Before Implementation

Per the Master Specification, actual high-fidelity screen references must be created and approved by the Product Owner before major frontend implementation for:
1. **Authentication & Onboarding:** Login (multi-identifier) and Student/Staff Registration + Pending Eligibility status screen.
2. **Student/Staff Main Discovery Feed:** Lost & Found browse/search/filter view showing distinct `listing_status` and `custody_status` badges.
3. **Report Submission & Item Detail View:** Multi-step or structured report form + detail page with Smart Match suggestions panel.
4. **Ownership Claim & Private Evidence Flow:** Private claim submission modal/page + Admin side-by-side Claim Review & Custodian Physical Verification screen.
5. **Custodian Exchange Point Console:** Custody intake form (with item reference number), transfer log, and authorized handover release/receipt screen.
6. **Private Messaging & Notifications:** Real-time 1-to-1 item-linked chat interface + notification center.
7. **Admin & Super Admin Dashboards:** Campus operational dashboard and institution-wide analytics/configuration view.
