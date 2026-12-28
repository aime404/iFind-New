# iFind — Cross-Platform Design System (v2.0 — Milestone 2 Phase A)

**Direction:** Hybrid Premium + Futuristic  
**Institution:** University of Lay Adventists of Kigali (UNILAK)  
**Platforms:** Student/Staff Web (`apps/web`), Admin Console (`apps/admin`), Future Mobile (`apps/mobile` — React Native + Expo)

---

## 1. Color System (Framework-Agnostic Tokens)

| Token | Hex | Role |
| :--- | :--- | :--- |
| `navy.950` | `#06101F` | Deepest anchor / dark glass backdrop |
| `navy.900` | `#0B192C` | Primary navigation shell (Web top bar, Admin sidebar, Mobile header) |
| `navy.800` | `#0F213A` | Elevated nav items, subtle borders on navy |
| `electric.600` | `#2563EB` | Primary CTA, active nav indicator, focus ring |
| `electric.500` | `#3B82F6` | Subtle futuristic highlight / hover accent |
| `electric.700` | `#1D4ED8` | Pressed / hover primary CTA |
| `surface.white` | `#FFFFFF` | Primary cards, forms, tables, modals |
| `surface.soft` | `#F4F8FF` | App canvas background |
| `surface.tint` | `#EBF2FF` | Highlighted info panels, active soft pills |
| `border.subtle` | `#E2E8F0` | 1px crisp structural dividers |
| `text.primary` | `#0F172A` | Primary headings & body |
| `text.muted` | `#475569` | Secondary labels & metadata |
| `status.emerald` | `#059669` | Verified / Approved / Completed |
| `status.amber` | `#D97706` | Pending Review / Claim in Progress |
| `status.crimson` | `#DC2626` | Rejected / Suspended / Disputed / Error |
| `status.indigo` | `#4F46E5` | In Official Custody / Smart Match Signal |

---

## 2. Typography & Spacing

- **UI Font:** `Plus Jakarta Sans` (headings) + `Inter` (body/tables/forms); system SF Pro / Roboto fallback on React Native.
- **Monospace Font:** `JetBrains Mono` for opaque item reference codes (`IFIND-KGL-...`), receipt numbers, and audit IDs.
- **Spacing Scale:** `4, 8, 12, 16, 20, 24, 32, 48, 64px` (4px base grid).
- **Border Radius:** `8px` (buttons/inputs), `12px` (cards/dialogs), `16px` (hero/feature panels).

---

## 3. Platform Differentiation (One Brand, Three Purpose-Built Experiences)

| Dimension | Student/Staff Web (`apps/web`) | Admin Console (`apps/admin`) | Mobile App (`apps/mobile`) |
| :--- | :--- | :--- | :--- |
| **Navigation** | Sticky `#0B192C` top bar + language switcher (`EN`/`RW`/`FR`) + notification bell + quick "Report Item" CTA. | Persistent `#0B192C` left sidebar (`256px`) with campus scope badge + Super Admin switcher. | Bottom tab bar (`Home`, `Search`, `Report +`, `Messages`, `Profile`) + native stack headers. |
| **Visual Tone** | Airy, approachable, discovery-first (`#F4F8FF` canvas, spacious 3-column item cards). | High-density operational precision (data tables, side-by-side evidence comparison, audit timelines). | Thumb-friendly, >= 44px touch targets, bottom sheets, native camera capture, pull-to-refresh. |
| **Custodian Tools** | Hidden unless Staff user holds active `custodian_assignments` (contextual duty switcher). | Dedicated Custody & Exchange Point section with intake, transfer, and optional opaque QR toggle. | Future Staff/Custodian mode respects same backend authorization. |
