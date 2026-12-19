# Architecture Overview

Koonage ServiceDesk follows a layered client–server architecture running inside a single deployable Node.js process for zero-configuration reliability, while preserving clear module boundaries that allow independent scaling or database migration.

## High-Level Layers

1. **Presentation Layer (`src/`)**: React 19 SPA using React Router for role-guarded client navigation, TanStack Query for server-state caching and invalidation, React Hook Form + Zod for client-side validation, and Recharts for live analytics visualizations.
2. **HTTP & Middleware Layer (`server/routes/`, `server/controllers/`, `server/middleware/`)**: Express.js REST API prefixed with `/api/v1`. Handles security headers (`helmet`), explicit CORS origin validation, rate limiting, cookie/Bearer session extraction, CSRF protection, Zod payload/query validation, and centralized error handling.
3. **Business Logic Layer (`server/services/`)**: Decoupled from HTTP concerns. Implements authentication, session rotation, finite state machine validation (`statusTransitions.ts`), atomic database transactions for ticket updates + history + notifications, strict SQL-level customer isolation, and analytics aggregations.
4. **Persistence Layer (`server/db/`)**: Persistent SQLite via `better-sqlite3` configured with `journal_mode = WAL`, `foreign_keys = ON`, and `busy_timeout = 5000`. Versioned schema migrations execute automatically inside transactions on startup.

## Authentication & Session Flow

1. User submits credentials to `POST /api/v1/auth/login` (or registers a customer at `POST /api/v1/auth/register`).
2. Server verifies credentials with `scrypt` + `timingSafeEqual`.
3. Server generates a 32-byte cryptographically random opaque token, stores only its **SHA-256 hash** in `sessions`, sets an `HttpOnly` cookie (`SameSite=None; Secure; Partitioned` on HTTPS, `SameSite=Lax` on local HTTP), and returns the token in the JSON payload for API clients / Bearer header fallback.
4. Subsequent API requests pass through `authenticate`, which validates session existence, expiry, and `is_active` flag directly against SQLite.
5. `POST /api/v1/auth/logout` deletes the session row immediately and clears the cookie.

## Atomic Workflows

Every request creation, assignment change, priority update, status transition, and public comment runs inside a synchronous SQLite transaction (`db.transaction(...)`). Request state updates, `request_status_history` audit records, and `notifications` either commit together or roll back cleanly.

## Self-Contained Alternatives

To ensure the platform operates with zero external credentials:
- **Database & Auth**: Implemented directly with SQLite and Node `crypto` instead of requiring a hosted Supabase project; a reference PostgreSQL + RLS migration is included in `supabase/migrations/001_initial_schema.sql`.
- **Password Reset Delivery**: Stores hashed single-use reset tokens in `password_resets`; in non-production mode, returns a preview link on the confirmation screen in place of an external SMTP provider.
- **API Docs**: Serves a self-contained interactive OpenAPI 3.0 explorer at `/api/docs` with zero external CDN requests.
