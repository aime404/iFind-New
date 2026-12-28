# iFind Mobile (Future Phase — Android & iOS)

This directory is reserved for the future **React Native + Expo** mobile application (Android & iOS), out of scope for Milestones 1–12 web MVP.

## Architectural Alignment Requirements
- **Shared Backend & Rules:** Connects to the exact same `backend/` FastAPI REST + WebSocket APIs, RBAC, campus isolation, and business validation rules as `apps/web/`.
- **Localization:** Supports English (`en`), Kinyarwanda (`rw`), and French (`fr`).
- **Pre-Mobile Architectural Preparations Needed:**
  1. Export framework-agnostic TypeScript design tokens (`tokens.ts`) from `packages/shared/` (since React Native cannot consume `tokens.css`).
  2. Ensure `/auth/login` and `/auth/refresh` support JSON refresh tokens stored in `expo-secure-store` (not browser-only cookies).
  3. Support Expo Camera/ImagePicker uploads against the validated Cloudinary/backend upload pipeline and mobile-friendly push/in-app notification handling.
