# Security Architecture & Safeguards

## Authentication & Credential Storage
- **Password Hashing**: Node.js `crypto.scryptSync` with a unique 16-byte random salt per user, verified via `crypto.timingSafeEqual` to resist timing attacks.
- **Opaque Session Tokens**: 32-byte random tokens generated with `crypto.randomBytes`. Only the SHA-256 digest is persisted in `sessions`, preventing session hijacking from a database backup.
- **Token Transport**: Browser sessions use `HttpOnly` cookies (`Secure; SameSite=None; Partitioned` over HTTPS) and in-memory `Authorization: Bearer` tokens. Raw tokens are never stored in `localStorage` or `sessionStorage`.
- **Privilege Hardcoding**: Public registration (`POST /api/v1/auth/register`) strictly hardcodes `role = 'CUSTOMER'` and ignores any client-supplied role field.
- **Password Reset**: Single-use, 1-hour expiring tokens stored hashed in `password_resets`. Resetting a password revokes all existing sessions.

## Authorization & Customer Data Isolation
- Every protected endpoint requires server-side session authentication (`authenticate`).
- Administrative endpoints apply `requireRole('ADMINISTRATOR')` middleware.
- Request queries enforce `WHERE r.customer_id = ?` in SQL for `CUSTOMER` sessions. Direct access attempts against another customer's request ID return `403 Forbidden`.
- Internal notes (`visibility = 'INTERNAL'`) are filtered out directly in SQL (`AND c.visibility = 'PUBLIC'`) for customer requests; customers attempting to post internal notes receive `403 Forbidden`.

## Input & Transport Protection
- All request bodies and query parameters are validated strictly with Zod schemas; invalid payloads return `422 Unprocessable Entity` with structured field errors.
- Every SQL statement uses parameterized prepared statements (`.prepare().get/all/run`). Dynamic sort keys map through a strict allowlist (`SORT_COLUMN_MAP`).
- Cookie-authenticated mutating requests (`POST`, `PATCH`, `DELETE`) verify the custom `X-Requested-With: KoonageServiceDesk` header or matching `Origin`/`Host`.
- Rate limiting protects authentication endpoints and general `/api/v1/*` routes.
- Centralized error middleware never leaks SQLite error internals or stack traces.
- React JSX text bindings prevent XSS; the self-contained `/api/docs` explorer constructs DOM nodes via `textContent` rather than `innerHTML`.

## Limitations & Mitigations
- **Local Password Reset Preview**: Previewing reset tokens in the UI is gated strictly to `NODE_ENV !== 'production'`. Production deployments must integrate a transactional email provider (SES/Postmark/Resend).
- **Single-Node SQLite Rate Limiting**: `express-rate-limit` defaults to in-memory counters; multi-instance deployments should swap in a Redis store.
