# iFind — Neon Services Integration Boundaries (Milestone 3 Phase A)

**Target Neon Project:** `snowy-dawn-63555397` (Org: `org-dark-tooth-82496741`, Branch: `production`, Services: `postgres, auth, ai-gateway, functions, realtime`)

---

## Service-by-Service Evaluation & Integration Boundary

| Neon Service | Approved Role in iFind | Integration Boundary / Decision |
| :--- | :--- | :--- |
| **PostgreSQL** (`DATABASE_URL` / `DATABASE_URL_UNPOOLED`) | **Primary Authoritative Database** | Integrated via SQLAlchemy 2.0 (`pool_pre_ping=True` on pooled runtime) and Alembic (unpooled `DATABASE_URL_UNPOOLED` for migrations). |
| **Neon Auth** (`NEON_AUTH_BASE_URL`) | **Boundary Prepared Only (Deferred to M4)** | Approved architecture uses backend-enforced JWT + `bcrypt` + `user_identifiers` + `institutional_verification_applications`. `NEON_AUTH_BASE_URL` is typed in `Settings`; full auth workflows belong to Milestone 4. |
| **Neon AI Gateway** (`NEON_AI_GATEWAY_BASE_URL`, `NEON_AI_GATEWAY_TOKEN`) | **Optional Future Auxiliary Boundary Only** | **Does NOT replace** the approved `scikit-learn` TF-IDF + cosine similarity + contextual scoring engine (`FR-MATCH-001`). Private ownership evidence and PII must never be transmitted to external AI gateways. |
| **Neon Functions** | **Not Used for Core Logic** | Core FastAPI modular monolith owns all RBAC, campus isolation, custody, claim, and audit workflows. Moving logic to Neon Functions requires explicit PO approval. |
| **Neon Realtime** (`NEON_REALTIME_URL`, `NEON_REALTIME_SECRET`) | **Evaluated — FastAPI WebSockets Preserved** | Approved messaging uses FastAPI WebSockets authenticated via single-use REST-issued `ws_connection_tickets` (`POST /conversations/{id}/ws-ticket`) with PostgreSQL persistence. Preserved unless PO approves change. |
