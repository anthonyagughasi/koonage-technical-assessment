# AI Usage Disclosure

## Tools Used
- Google AI Studio Build coding agent (for initial project scaffolding, backend/frontend code generation, documentation drafting, and automated test creation).

## How AI Assisted Development
- Designing the normalized SQLite schema, versioned migrations, and matching PostgreSQL/Supabase RLS reference migration.
- Implementing the Express REST API modules (routes, controllers, services, middleware, Zod validators).
- Building the React SPA shell, dashboards, tables, Recharts visualizations, request workflow views, and self-contained OpenAPI docs explorer.
- Writing Supertest API integration tests and React Testing Library unit tests.

## Example of Accepted, Modified, or Rejected Suggestions
- **Modified**: An initial consideration of external hosted authentication/database (Supabase) was replaced with a fully self-contained Node.js + SQLite implementation (`better-sqlite3` + `scrypt` + opaque hashed sessions) to satisfy the zero-credential constraint while retaining a PostgreSQL/RLS reference migration in `supabase/`.
- **Rejected**: Storing authentication tokens in browser `localStorage` was rejected in favor of `HttpOnly` cookies (with `SameSite=None; Secure; Partitioned` over HTTPS) paired with in-memory Bearer token support.

## Review & Verification Process
- Automated backend tests (`tests/api.test.ts`) verify registration role hardening, login/logout revocation, customer isolation (`403`), admin-only endpoints, internal note filtering, atomic status transitions, closed-ticket reopen rules, pagination, and dashboard accuracy.
- Automated UI component tests (`tests/frontend.test.tsx`) verify status/priority labels, empty states, and pagination controls.
- TypeScript checking (`npm run lint`) and full-stack production compilation (`npm run build`) verify type safety and bundle integrity.
