# Scalability Strategy (100,000+ Users & High Daily Volume)

While the current deployment uses SQLite in WAL mode for zero-configuration simplicity and fast single-node reads, the modular service and API architecture is prepared to scale to 100,000+ registered users and thousands of daily service requests.

## 1. Database Migration & Optimization
- Migrate from SQLite to managed **PostgreSQL** using the reference schema in `supabase/migrations/001_initial_schema.sql`.
- Add composite B-tree indexes aligned to common filter patterns (e.g., `(customer_id, status, created_at DESC)` and `(assigned_admin_id, status, priority)`).
- Introduce **keyset (cursor-based) pagination** for deep table browsing once request counts exceed ~100k rows.
- Partition `request_status_history` and `notifications` by quarter or year to keep active working indexes compact in RAM.

## 2. Connection Pooling
- Place **PgBouncer** (transaction pooling mode) between Express instances and PostgreSQL so stateless API replicas can scale horizontally without exhausting database connections.

## 3. Caching & Read Scaling
- Cache low-churn reference data (`categories`, active admin assignee list) in Redis with invalidation on writes.
- Cache aggregate admin dashboard counts for 15–30 seconds or back them with incrementally refreshed materialized views.
- Route reporting and export queries to a PostgreSQL read replica.

## 4. Horizontal Scaling & Background Jobs
- Replace in-process `express-rate-limit` memory store with Redis.
- Offload non-critical side effects (email notifications, webhook delivery, CSV exports, SLA escalation timers) to a durable job queue (e.g., BullMQ + Redis or SQS).
- Serve built static frontend assets via a global CDN and run stateless Node.js API containers behind a load balancer with `/api/v1/health` readiness probes.

## 5. Observability
- Add structured JSON logging (Pino) with request correlation IDs.
- Export Prometheus/OpenTelemetry metrics for p95 endpoint latency, error rates, queue depth, and database query duration.
