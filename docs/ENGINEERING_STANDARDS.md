# iFind — Engineering Standards

- **Formatting & Linting:**
  - Python: `ruff` (`line-length = 100`, rules `E, F, I, UP, B`).
  - TypeScript/React: `tsc --noEmit` (`strict: true`) + `eslint --max-warnings 0`.
  - Editor consistency: `.editorconfig` (UTF-8, LF, 2-space JS/TS, 4-space Python).
- **Testing:** `pytest` + `httpx`/`TestClient` for backend API and config validation; CI workflow in `.github/workflows/ci.yml`.
- **Security Hygiene:** `.gitignore` excludes `.env`, `.env.*` (except `.env.example`), `.venv/`, `node_modules/`, `dist/`. No secrets in logs or error envelopes.
- **Git Conventions:** Imperative, scoped commit messages (e.g., `chore(m1): initialize monorepo foundation`).
