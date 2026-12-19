# Engineering Decisions & Trade-Offs

## 1. SQLite (`better-sqlite3`) vs. Hosted PostgreSQL/Supabase
- **Decision**: Run the active application on persistent local SQLite (`better-sqlite3`) in WAL mode while providing a normalized PostgreSQL + RLS migration in `supabase/migrations/001_initial_schema.sql`.
- **Rationale**: Eliminates manual external account setup, credentials, or cloud configuration so any reviewer can clone, build, test, and run the entire full-stack platform immediately. `better-sqlite3` offers synchronous ACID transactions, strict foreign keys, check constraints, and sub-millisecond reads.
- **Trade-off**: Single-writer concurrency and local volume persistence are less suited than PostgreSQL for multi-region horizontal scaling. The service layer isolates SQL calls so swapping to `pg`/Supabase requires no controller or frontend changes.

## 2. Custom `scrypt` + Opaque Session Table vs. Stateless JWTs
- **Decision**: Use server-side opaque session tokens hashed with SHA-256 in SQLite alongside `scrypt` password hashing.
- **Rationale**: Enables instant session revocation on logout, password reset, and customer account deactivation without maintaining a JWT denylist. Requires zero third-party auth vendors and zero signing-key drift.
- **Trade-off**: Adds one indexed lookup per authenticated request (negligible in SQLite/Redis).

## 3. Dual Cookie + In-Memory Bearer Authentication
- **Decision**: Support `HttpOnly` session cookies (`SameSite=None; Secure; Partitioned` over HTTPS) and `Authorization: Bearer` headers held in JS memory.
- **Rationale**: Provides reload-persistent sessions in browsers while staying resilient in embedded iframe previews and making API/Supertest/cURL integration effortless without touching `localStorage`.

## 4. Explicit Status Finite State Machine
- **Decision**: Enforce valid transitions in `server/utils/statusTransitions.ts` and block silent exits from `CLOSED` requests.
- **Rationale**: Preserves auditability and prevents accidental regression of closed tickets unless an administrator explicitly supplies `reopen: true` with an explanatory comment.

## 5. Self-Contained `/api/docs` Explorer
- **Decision**: Render the OpenAPI 3.0 YAML spec (`docs/openapi.yaml`) via a lightweight built-in HTML page with zero external CDN dependencies.
- **Rationale**: Guarantees interactive documentation works even in offline or hermetic environments.

## Current Limitations & Future Improvements
- Add real email delivery adapter (SMTP/Resend/SES) behind an interface for password resets and ticket notifications.
- Add file attachments stored via presigned object storage URLs with malware scanning.
- Add SLA policy tracking and automated escalation reminders.
