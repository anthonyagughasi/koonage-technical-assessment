# Production Readiness Assessment

## Potential Failure Points & Mitigations

| Area | Risk | Current Safeguard / Production Plan |
| --- | --- | --- |
| **Database Availability** | Disk exhaustion or file corruption on single SQLite host | WAL mode + `busy_timeout`, foreign key enforcement; schedule automated hourly snapshots (`VACUUM INTO` / Litestream) and migrate to managed HA PostgreSQL for multi-node uptime. |
| **Authentication Failures** | Brute-force credential stuffing or expired sessions | Rate limiting on `/auth/*`, `scrypt` salted hashes, instant session revocation, clean `401` handling redirecting SPA users to `/login`. |
| **API Availability** | Uncaught exceptions or abusive burst traffic | `asyncHandler` + centralized error middleware returning safe JSON, graceful `SIGINT`/`SIGTERM` shutdown, `/api/v1/health` probe, API rate limits. |
| **Data Integrity** | Partial writes leaving tickets out of sync with history | All multi-table mutations run inside atomic transactions (`db.transaction`). |
| **Data Privacy** | Accidental exposure of customer tickets or internal notes | SQL-level tenant filtering, RBAC middleware, password/token hash exclusion from responses, no raw stack traces in API errors. |
| **Backups & Recovery** | Loss of persistent SQLite volume | Mount a backed-up volume for `DATABASE_PATH`; test point-in-time restoration regularly. |
| **Deployment Safety** | Demo accounts accidentally left enabled in production | Set `SEED_DEMO_DATA=false` and restrict `CORS_ORIGINS` strictly to production domain(s) before go-live. |
| **Monitoring & Alerting** | Undetected latency spikes or elevated 5xx errors | Add structured JSON request logging, uptime checks against `/api/v1/health`, and error tracking before production launch. |
