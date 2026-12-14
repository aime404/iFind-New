# iFind — Database Foundation (Milestone 1)

## Configuration
- **Engine:** SQLAlchemy 2.0 (`backend/app/database/session.py`) configured with `pool_pre_ping=True`, `pool_size=5`, `max_overflow=5` for Neon pooled runtime connections (`DATABASE_URL`).
- **Migrations:** Alembic (`backend/alembic.ini`, `backend/alembic/env.py`) configured to use `DIRECT_DATABASE_URL` (non-pooled Neon connection) with `NullPool` and `compare_type=True`.
- **Model Conventions (`backend/app/database/base.py`):**
  - `UUIDPrimaryKeyMixin`: PostgreSQL `UUID(as_uuid=True)` primary keys.
  - `TimestampMixin`: timezone-aware `DateTime(timezone=True)` `created_at` / `updated_at` in UTC.
- **Revision Naming:** `YYYYMMDD_HHMM_<rev>_<slug>.py` configured in `alembic.ini`.

## Current State & Safety
- **No product tables or migrations created in Milestone 1** (schema creation is Milestone 3).
- **No connection made to any legacy iFind database.**
- Live Neon PostgreSQL connectivity is pending Neon dev/staging branch credentials (`OD-009`). `/ready` returns `503 Service Unavailable` until a valid `DATABASE_URL` is provided.
