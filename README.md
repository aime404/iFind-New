# iFind — Campus Lost & Found Management and Recovery System

**Institution:** University of Lay Adventists of Kigali (UNILAK)  
**Initial Campus:** UNILAK Kigali Campus  
**Product Owner:** Aime Maurice  
**Current Stage:** Milestone 1 — Project Foundation & Architecture

---

## Repository Structure

- `apps/web/` — User-facing responsive web application (React + Vite + TypeScript + Tailwind CSS)
- `apps/admin/` — Separate Admin governance & operations web application (React + Vite + TypeScript + Tailwind CSS)
- `apps/mobile/` — Reserved placeholder for future React Native + Expo mobile apps
- `backend/` — Python 3.14 + FastAPI modular monolith + SQLAlchemy 2.0 + Alembic (Neon PostgreSQL)
- `packages/shared/` — Shared design tokens and TypeScript contracts
- `scripts/` — Environment validation and developer utilities
- `docs/` — Architecture, requirements, database, API, security, and milestone documentation

## Quick Start

1. Copy `.env.example` to `.env` and populate local/Neon values (never commit `.env`).
2. **Backend:**
   ```bash
   cd backend
   .venv/bin/uvicorn app.main:app --reload --port 8000
   ```
3. **User Web App:**
   ```bash
   npm --prefix apps/web run dev
   ```
4. **Admin App:**
   ```bash
   npm --prefix apps/admin run dev
   ```

See [docs/DEVELOPMENT_SETUP.md](file:///Users/aime/Documents/iFind-New/docs/DEVELOPMENT_SETUP.md) for full setup and verification commands.
