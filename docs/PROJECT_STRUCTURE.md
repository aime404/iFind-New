# iFind — Project Structure (Milestone 1)

```text
iFind-New/
├── apps/
│   ├── web/              # User-facing React + Vite + TS + Tailwind CSS app (port 5173)
│   ├── admin/            # Separate Admin React + Vite + TS + Tailwind CSS app (port 5174)
│   └── mobile/           # Reserved placeholder for future React Native + Expo phase
├── backend/
│   ├── app/
│   │   ├── api/          # Versioned API routers (v1 health implemented)
│   │   ├── core/         # Config, structured logging, error envelope
│   │   ├── database/     # SQLAlchemy 2.0 base mixins & Neon session/connectivity
│   │   ├── modules/      # Reserved domain module boundaries (M4–M10)
│   │   ├── models/       # Reserved SQLAlchemy ORM models (M3+)
│   │   ├── schemas/      # Reserved Pydantic schemas (M4+)
│   │   ├── services/     # Reserved domain services (M4+)
│   │   ├── repositories/ # Reserved data access layer (M4+)
│   │   ├── middleware/   # Reserved auth/rate-limit middleware (M4+)
│   │   ├── websocket/    # Reserved single-use ticket WebSocket manager (M9)
│   │   └── background/   # Reserved PostgreSQL outbox worker (M6/M8/M9)
│   ├── alembic/          # Alembic migration environment (DIRECT_DATABASE_URL)
│   ├── tests/            # Pytest suite
│   ├── alembic.ini
│   └── pyproject.toml
├── packages/
│   └── shared/           # Shared Hybrid Premium + Futuristic tokens & TS types
├── scripts/
│   └── validate_env.py   # Safe startup configuration check (no secret output)
├── docs/                 # Planning specifications & Milestone 1 docs
├── .github/workflows/    # GitHub Actions CI workflow
├── .editorconfig
├── .env.example
└── .gitignore
```
