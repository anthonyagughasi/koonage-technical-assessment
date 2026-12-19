# Koonage ServiceDesk

A full-stack Service Request Management Platform built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Express.js**, and a persistent, zero-configuration **SQLite** database (`better-sqlite3`).

## Overview

Koonage ServiceDesk enables customers to submit, search, filter, and track service requests while giving administrators a centralized queue for triage, assignment, atomic status transitions, internal notes, category management, customer oversight, and live analytics.

The application runs completely self-contained with zero external credentials or manual cloud account setup required.

## Core Features

- **Authentication & Sessions**: Customer registration (strictly assigns `CUSTOMER` role), email/password sign-in (`scrypt` hashed passwords with per-user salts), server-side session storage (SHA-256 token digests), HttpOnly cookies + Bearer token support, CSRF checks on cookie mutations, logout revocation, and self-contained forgot/reset password flow.
- **Role-Based Access Control (RBAC)**: Enforced at both Express middleware and SQL query layers. Customers are isolated strictly to their own requests and never see `INTERNAL` notes or administrative metrics.
- **Service Request Workflow**: Unique human-readable IDs (`KNG-YYYY-XXXX`), category classification, priority levels (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), and a finite state machine governing status transitions (`OPEN`, `ASSIGNED`, `IN_PROGRESS`, `ON_HOLD`, `RESOLVED`, `CLOSED`). Closing a ticket locks direct transitions; reopening requires an explicit `reopen` operation with an explanatory comment.
- **Audit History & Comments**: Status transitions, assignments, and notifications execute atomically inside SQLite transactions. Conversations strictly separate `PUBLIC` replies from `INTERNAL` administrator notes.
- **Dashboards & Analytics**: Live SQL aggregate dashboards for both administrators (with Recharts status/priority bars and 14-day creation vs. resolution trend chart) and customers.
- **Search, Filtering & Pagination**: Combined server-side search, status/priority/category/assignee/date filtering, sortable columns, and pagination.
- **Interactive API Reference**: OpenAPI 3.0 specification (`docs/openapi.yaml`) with a built-in explorer served at `/api/docs`.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, React Hook Form, Zod, Lucide React, Recharts.
- **Backend**: Node.js, Express, TypeScript, Zod, Helmet, CORS, Express Rate Limit, cookie-parser, `js-yaml`.
- **Database**: Persistent SQLite (`better-sqlite3`) in WAL mode with foreign keys, check constraints, unique constraints, indexes, and versioned migrations (`./data/koonage.db`).
- **Testing**: Vitest, Supertest, React Testing Library.

## Prerequisites

- Node.js 20+ (developed and verified on Node 22)
- npm 10+

## Local Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Optional: copy environment configuration
cp .env.example .env

# 3. Start full-stack development server (Express API + Vite SPA on port 3000)
npm run dev

# 4. Run automated backend & frontend tests
npm test

# 5. Type-check
npm run lint

# 6. Build production frontend & bundled Node server
npm run build

# 7. Start production server
npm start
```

## Demonstration Accounts

When `SEED_DEMO_DATA=true` (enabled by default in local development), the database is automatically initialized and seeded idempotently on first startup with realistic accounts, categories, requests, status trails, comments, and notifications:

- **Administrator**: `admin@koonage.com` / `KoonageAdmin2026!`
- **Customer**: `marcus.cole@acmelogistics.com` / `Customer2026!`

> **Note**: Override these defaults via `DEMO_ADMIN_EMAIL`, `DEMO_ADMIN_PASSWORD`, `DEMO_CUSTOMER_EMAIL`, and `DEMO_CUSTOMER_PASSWORD`, or set `SEED_DEMO_DATA=false` in production environments.

To re-seed manually during development:

```bash
npm run seed
```

## Documentation

- [Architecture](docs/architecture.md)
- [Entity Relationship Diagram](docs/erd.md)
- [Security](docs/security.md)
- [Scalability](docs/scalability.md)
- [Engineering Decisions](docs/engineering-decisions.md)
- [Production Readiness](docs/production-readiness.md)
- [OpenAPI 3.0 Spec](docs/openapi.yaml) (interactive UI at `/api/docs`)
- [AI Usage Disclosure](docs/ai-usage.md)
- [PostgreSQL / Supabase RLS Reference Migration](supabase/migrations/001_initial_schema.sql)

## Environment Variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode (`development`, `production`, `test`) |
| `PORT` | `3000` | HTTP server port |
| `APP_URL` | `http://localhost:3000` | Public base URL |
| `DATABASE_PATH` | `./data/koonage.db` | SQLite database file path |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed origins |
| `SESSION_TTL_HOURS` | `24` | Session expiration window in hours |
| `SEED_DEMO_DATA` | `true` | Automatically seed demo records on empty DB |

## Deployment

Build with `npm run build` and start with `npm start` on any Node.js host (Render, Railway, Fly.io, Docker) with a persistent volume mounted for `DATABASE_PATH`. For multi-instance horizontal scaling, migrate to the provided PostgreSQL schema in `supabase/migrations/001_initial_schema.sql`.
