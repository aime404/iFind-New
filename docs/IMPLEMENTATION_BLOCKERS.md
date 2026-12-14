# iFind — Implementation Blockers & Decision Dependencies

**Document Version:** 1.3  
**Revision Date:** 2026-12-14  
**Source:** [OPEN_DECISIONS.md](file:///Users/aime/Documents/iFind-New/docs/OPEN_DECISIONS.md)

---

## 1. Product Owner / Technical Approvals Required Before Implementation

| Blocker ID | Item | Impact | Target Milestone | Owner |
| :---: | :--- | :--- | :---: | :--- |
| `OD-012` | **Unverified Registered User Access Boundaries (`PROPOSED DEFAULT`)** | Confirms whether unverified users are blocked from claims, private evidence, private messaging, and item collection while allowed to browse/search and submit reports. | **M4 / M7** | Product Owner |
| `OD-009` | **Hosting Region, Backup Frequency, Retention, RTO & RPO** | Needed to provision Neon dev/staging/prod branches and Render region. | **M3 / M12** | Product Owner / UNILAK |

---

## 2. Institutional Approvals Required (UNILAK Policy — Do Not Invent)

| Blocker ID | Institutional Policy Item | Configurable Technical Support Ready? | Latest Milestone |
| :---: | :--- | :--- | :---: |
| `OD-005` | **Restricted-item & category risk-level handling rules** | Yes (`categories.risk_level` configurable) | **M5 / M8** |
| `OD-002` | **Actual item-retention periods by category** | Yes (`categories.default_retention_days` configurable) | **M8** |
| `OD-003` | **Exchange-point location, operating hours & staffing** | Yes (`exchange_points.operating_hours_note`) | **M8 / M12** |
| `OD-006` | **Authorized custodians & backup personnel list** | Yes (`custodian_assignments` UI/API) | **M12** |
| `OD-007` | **Message & institutional record retention periods** | Yes (configurable retention + `legal_holds`) | **M9 / M12** |
| `OD-008` | **Formal legal & privacy compliance (Rwanda Law No. 058/2021)** | **Hard Production Launch Blocker** | **M12** |

---

## 3. Non-Blocking Configurable Decisions

- `OD-010` Final smart matching similarity threshold (configurable, calibrated empirically in M6/M11).
