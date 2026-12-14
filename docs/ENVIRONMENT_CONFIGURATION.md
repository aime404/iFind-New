# iFind — Environment Configuration

All configuration is loaded via environment variables or a local `.env` file (excluded from Git via `.gitignore`). Never commit real credentials.

## Approved Institutional Defaults
- `INSTITUTION_NAME=University of Lay Adventists of Kigali`
- `INSTITUTION_SHORT_NAME=UNILAK`
- `CAMPUS_NAME=UNILAK Kigali Campus`

## Key Variables (`.env.example`)
- **Environment Mode:** `ENVIRONMENT` (`development` | `staging` | `production`), `LOG_LEVEL`
- **Neon PostgreSQL:** `DATABASE_URL` (pooled `-pooler` runtime), `DIRECT_DATABASE_URL` (non-pooled Alembic migrations)
- **Security:** `JWT_SECRET_KEY` (enforced >= 32 chars in `staging`/`production`), `CORS_ORIGINS`
- **External Services (Placeholders in M1):** `CLOUDINARY_*`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- **Frontend:** `VITE_API_BASE_URL`
