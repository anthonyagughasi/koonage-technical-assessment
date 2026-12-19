# Entity Relationship Diagram — Koonage ServiceDesk

```mermaid
erDiagram
    PROFILES ||--o{ SESSIONS : "holds"
    PROFILES ||--o{ PASSWORD_RESETS : "requests"
    PROFILES ||--o{ SERVICE_REQUESTS : "submits (customer_id)"
    PROFILES ||--o{ SERVICE_REQUESTS : "handles (assigned_admin_id)"
    CATEGORIES ||--o{ SERVICE_REQUESTS : "classifies"
    SERVICE_REQUESTS ||--o{ REQUEST_STATUS_HISTORY : "tracks"
    SERVICE_REQUESTS ||--o{ REQUEST_COMMENTS : "contains"
    SERVICE_REQUESTS ||--o{ NOTIFICATIONS : "triggers"
    PROFILES ||--o{ REQUEST_STATUS_HISTORY : "performs (changed_by)"
    PROFILES ||--o{ REQUEST_COMMENTS : "authors (author_id)"
    PROFILES ||--o{ NOTIFICATIONS : "receives (user_id)"

    PROFILES {
        TEXT id PK "UUID"
        TEXT full_name "NOT NULL"
        TEXT email UK "NOT NULL, NOCASE"
        TEXT password_hash "NOT NULL (scrypt)"
        TEXT role "CUSTOMER | ADMINISTRATOR"
        TEXT company
        TEXT phone
        TEXT avatar_url "nullable"
        INTEGER is_active "0 | 1"
        TEXT created_at
        TEXT updated_at
    }

    SESSIONS {
        TEXT id PK "UUID"
        TEXT user_id FK "ON DELETE CASCADE"
        TEXT token_hash UK "SHA-256 digest"
        TEXT expires_at
        TEXT user_agent
        TEXT created_at
    }

    PASSWORD_RESETS {
        TEXT id PK "UUID"
        TEXT user_id FK "ON DELETE CASCADE"
        TEXT token_hash UK "SHA-256 digest"
        TEXT expires_at
        TEXT used_at "nullable"
        TEXT created_at
    }

    CATEGORIES {
        TEXT id PK "UUID"
        TEXT name UK "NOT NULL, NOCASE"
        TEXT description
        INTEGER is_active "0 | 1"
        TEXT created_at
        TEXT updated_at
    }

    SERVICE_REQUESTS {
        TEXT id PK "UUID"
        TEXT request_number UK "KNG-YYYY-XXXX"
        TEXT title "NOT NULL"
        TEXT description "NOT NULL"
        TEXT category_id FK "ON DELETE RESTRICT"
        TEXT priority "LOW | MEDIUM | HIGH | URGENT"
        TEXT status "OPEN | ASSIGNED | IN_PROGRESS | ON_HOLD | RESOLVED | CLOSED"
        TEXT customer_id FK "ON DELETE RESTRICT"
        TEXT assigned_admin_id FK "nullable, ON DELETE SET NULL"
        TEXT created_at
        TEXT updated_at
        TEXT resolved_at "nullable"
    }

    REQUEST_STATUS_HISTORY {
        TEXT id PK "UUID"
        TEXT request_id FK "ON DELETE CASCADE"
        TEXT previous_status "nullable"
        TEXT new_status "NOT NULL"
        TEXT changed_by FK "ON DELETE RESTRICT"
        TEXT comment
        TEXT created_at
    }

    REQUEST_COMMENTS {
        TEXT id PK "UUID"
        TEXT request_id FK "ON DELETE CASCADE"
        TEXT author_id FK "ON DELETE RESTRICT"
        TEXT content "NOT NULL"
        TEXT visibility "PUBLIC | INTERNAL"
        TEXT created_at
        TEXT updated_at
    }

    NOTIFICATIONS {
        TEXT id PK "UUID"
        TEXT user_id FK "ON DELETE CASCADE"
        TEXT request_id FK "nullable, ON DELETE CASCADE"
        TEXT title "NOT NULL"
        TEXT message "NOT NULL"
        INTEGER is_read "0 | 1"
        TEXT created_at
    }

    REQUEST_SEQUENCES {
        INTEGER year PK
        INTEGER last_value
    }
```

## Key Indexes
- `idx_requests_customer_id` — fast customer request isolation queries
- `idx_requests_assigned_admin_id` — fast unassigned & assignee filtering
- `idx_requests_status`, `idx_requests_priority`, `idx_requests_category_id` — dashboard aggregations and combined filters
- `idx_requests_created_at` — time-ordered pagination and trend queries
- `idx_requests_request_number` — instant lookup by ticket ID
- `idx_history_request_id` — ordered status audit trail per ticket
- `idx_comments_request_id` — visibility-scoped comment threads
- `idx_notifications_user_read` — unread badge counts and inbox listing
