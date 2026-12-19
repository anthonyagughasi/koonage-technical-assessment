-- Reference PostgreSQL / Supabase Migration with Row Level Security (RLS)
-- NOTE: The running self-contained application uses SQLite (server/db/migrations.ts)
-- so it requires zero external credentials. Apply this migration when scaling to
-- managed PostgreSQL / Supabase.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE user_role AS ENUM ('CUSTOMER', 'ADMINISTRATOR');
CREATE TYPE request_priority AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE request_status AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED');
CREATE TYPE comment_visibility AS ENUM ('PUBLIC', 'INTERNAL');

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL UNIQUE,
  role user_role NOT NULL DEFAULT 'CUSTOMER',
  company TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 4),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10),
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  priority request_priority NOT NULL DEFAULT 'MEDIUM',
  status request_status NOT NULL DEFAULT 'OPEN',
  customer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  assigned_admin_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE request_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  previous_status request_status,
  new_status request_status NOT NULL,
  changed_by UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  comment TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE request_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  content TEXT NOT NULL CHECK (char_length(trim(content)) >= 1),
  visibility comment_visibility NOT NULL DEFAULT 'PUBLIC',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  request_id UUID REFERENCES service_requests(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_requests_customer_id ON service_requests(customer_id);
CREATE INDEX idx_requests_assigned_admin_id ON service_requests(assigned_admin_id);
CREATE INDEX idx_requests_status ON service_requests(status);
CREATE INDEX idx_requests_priority ON service_requests(priority);
CREATE INDEX idx_requests_category_id ON service_requests(category_id);
CREATE INDEX idx_requests_created_at ON service_requests(created_at DESC);
CREATE INDEX idx_requests_request_number ON service_requests(request_number);
CREATE INDEX idx_history_request_id ON request_status_history(request_id, created_at DESC);
CREATE INDEX idx_comments_request_id ON request_comments(request_id, visibility, created_at ASC);
CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read, created_at DESC);

-- Helper function for RLS role checks
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND role = 'ADMINISTRATOR' AND is_active = TRUE
  );
$$;

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE request_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "profiles_select_own_or_admin" ON profiles
  FOR SELECT USING (id = auth.uid() OR is_admin());
CREATE POLICY "profiles_update_own_no_role_change" ON profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = (SELECT role FROM profiles WHERE id = auth.uid()));

-- Categories policies
CREATE POLICY "categories_read_authenticated" ON categories
  FOR SELECT USING (auth.uid() IS NOT NULL AND (is_active = TRUE OR is_admin()));
CREATE POLICY "categories_admin_manage" ON categories
  FOR ALL USING (is_admin()) WITH CHECK (is_admin());

-- Service requests policies
CREATE POLICY "requests_select_owner_or_admin" ON service_requests
  FOR SELECT USING (customer_id = auth.uid() OR is_admin());
CREATE POLICY "requests_insert_own" ON service_requests
  FOR INSERT WITH CHECK (customer_id = auth.uid() AND status = 'OPEN');
CREATE POLICY "requests_update_owner_or_admin" ON service_requests
  FOR UPDATE USING (customer_id = auth.uid() OR is_admin());
CREATE POLICY "requests_delete_admin_or_open_owner" ON service_requests
  FOR DELETE USING (is_admin() OR (customer_id = auth.uid() AND status = 'OPEN'));

-- Status history policies
CREATE POLICY "history_select_owner_or_admin" ON request_status_history
  FOR SELECT USING (
    is_admin() OR EXISTS (
      SELECT 1 FROM service_requests r WHERE r.id = request_id AND r.customer_id = auth.uid()
    )
  );
CREATE POLICY "history_insert_admin_or_owner" ON request_status_history
  FOR INSERT WITH CHECK (changed_by = auth.uid());

-- Comments policies (INTERNAL strictly restricted to administrators)
CREATE POLICY "comments_select_visibility" ON request_comments
  FOR SELECT USING (
    is_admin() OR (
      visibility = 'PUBLIC' AND EXISTS (
        SELECT 1 FROM service_requests r WHERE r.id = request_id AND r.customer_id = auth.uid()
      )
    )
  );
CREATE POLICY "comments_insert_visibility" ON request_comments
  FOR INSERT WITH CHECK (
    author_id = auth.uid() AND (
      is_admin() OR (
        visibility = 'PUBLIC' AND EXISTS (
          SELECT 1 FROM service_requests r WHERE r.id = request_id AND r.customer_id = auth.uid()
        )
      )
    )
  );

-- Notifications policies
CREATE POLICY "notifications_own_only" ON notifications
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "notifications_update_own" ON notifications
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
