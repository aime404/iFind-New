# iFind Staging Deployment Readiness Checklist

This checklist prepares **iFind** (UNILAK Kigali Campus) for staging deployment without modifying Neon development or production databases or committing secrets.

## 1. Environment Variables
Configure the following in Render (backend) and Vercel (web & admin):

### Backend (Render — `render.yaml`)
- `ENVIRONMENT=staging`
- `DATABASE_URL` — Neon pooled PostgreSQL connection string (`-pooler...`, `sslmode=require`)
- `DATABASE_URL_UNPOOLED` — Neon direct PostgreSQL connection string (for Alembic migrations only)
- `JWT_SECRET_KEY` — 32+ character cryptographically random secret (`ENVIRONMENT=staging`/`production` rejects placeholders)
- `CORS_ORIGINS` — Comma-separated HTTPS origins for Student/Staff Web and Admin Console (e.g., `https://ifind-staging.vercel.app,https://ifind-admin-staging.vercel.app`)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Image upload & moderation storage
- `RESEND_API_KEY` — Transactional email delivery (no SMS provider is configured or permitted)

### Frontends (Vercel — `apps/web/vercel.json`, `apps/admin/vercel.json`)
- `VITE_API_BASE_URL` — HTTPS backend base URL ending in `/api/v1` (e.g., `https://ifind-backend-staging.onrender.com/api/v1`)
- `VITE_WS_BASE_URL` — WSS backend origin (e.g., `wss://ifind-backend-staging.onrender.com`)

### Mobile (Expo — `apps/mobile`)
- `EXPO_PUBLIC_API_BASE_URL` — HTTPS backend base URL ending in `/api/v1`

## 2. Neon Database & Migration Readiness
1. Create a dedicated Neon `staging` branch (isolated from `development`, `test`, and `production`).
2. Run migrations using the **unpooled** connection string:
   ```bash
   cd backend && alembic upgrade head
   ```
3. Verify schema parity with `alembic check` and run idempotent institutional reference seeding (`app.database.seed.seed_reference_data`).
4. Ensure Neon automated point-in-time recovery / branch snapshots are enabled before opening staging traffic.

## 3. Render & WebSocket Configuration
- Service blueprint: [render.yaml](file:///Users/aime/Documents/iFind-New/render.yaml)
- Health & readiness probe: `GET /ready` (verifies database connectivity) and `GET /api/v1/health`.
- Background worker: Run `OutboxWorker` (for `email_verification`, `eligibility_decision_email`, `send_notification_email`, `smart_matching`, `deactivation_finalize`, and `legal_hold_resumption`) as a separate Render background worker or cron-triggered runner against the pooled `DATABASE_URL`.
- WebSockets: Ensure `VITE_WS_BASE_URL` uses `wss://` over TLS and `CORS_ORIGINS` includes exact Vercel domains; WS connections authenticate via single-use connection tickets (`POST /api/v1/ws/ticket`).

## 4. Monitoring & Security Verification
- Confirm structured JSON/key-value logs include `request_id` without exposing tokens, passwords, or database URLs.
- Verify `GET /api/v1/system/boundaries` exposes service names/configuration booleans only (never secrets).
- Confirm `test_outbox_lease_concurrency` and `test_admin_governance_and_lifecycle` pass on CI against the isolated `test` branch before promoting to staging.
