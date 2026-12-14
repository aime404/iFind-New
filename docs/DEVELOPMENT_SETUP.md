# iFind — Development Setup

## Prerequisites
- **Python:** `3.14.10` (authorized by Product Owner for local development)
- **Node.js & npm:** `v24.24.0` / `11.21.3`

## Setup & Verification Commands

### Backend (`backend/`)
```bash
cd backend
python3.14 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/ruff check app tests
.venv/bin/pytest
.venv/bin/uvicorn app.main:app --reload --port 8000
```

### Frontend (`apps/web` & `apps/admin`)
```bash
npm --prefix apps/web install
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm --prefix apps/web run build

npm --prefix apps/admin install
npm --prefix apps/admin run typecheck
npm --prefix apps/admin run lint
npm --prefix apps/admin run build
```

### Environment Validation
```bash
backend/.venv/bin/python scripts/validate_env.py
```
