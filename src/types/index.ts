export type UserRole = 'CUSTOMER' | 'ADMINISTRATOR';

export type RequestStatus =
  | 'OPEN'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'RESOLVED'
  | 'CLOSED';

export type RequestPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type CommentVisibility = 'PUBLIC' | 'INTERNAL';

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  company: string;
  phone: string;
  avatar_url: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface AdminAssignee {
  id: string;
  full_name: string;
  email: string;
  company: string;
  avatar_url: string | null;
}

export interface CustomerSummary extends UserProfile {
  total_requests: number;
  open_requests: number;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  is_active: number;
  request_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ServiceRequest {
  id: string;
  request_number: string;
  title: string;
  description: string;
  category_id: string;
  category_name: string;
  priority: RequestPriority;
  status: RequestStatus;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  customer_company: string;
  customer_avatar_url: string | null;
  assigned_admin_id: string | null;
  assigned_admin_name: string | null;
  assigned_admin_email: string | null;
  assigned_admin_avatar_url: string | null;
  comment_count: number;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface StatusHistoryItem {
  id: string;
  request_id: string;
  previous_status: RequestStatus | null;
  new_status: RequestStatus;
  changed_by: string;
  changed_by_name: string;
  changed_by_role: UserRole;
  comment: string;
  created_at: string;
}

export interface RequestComment {
  id: string;
  request_id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  author_avatar_url: string | null;
  content: string;
  visibility: CommentVisibility;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  request_id: string | null;
  request_number: string | null;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface PaginationMeta {
  page: number;
  page_size: number;
  total: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface AdminDashboardData {
  metrics: {
    total: number;
    open: number;
    assigned: number;
    in_progress: number;
    on_hold: number;
    resolved: number;
    closed: number;
    urgent: number;
    unassigned: number;
    customers: number;
  };
  by_status: Array<{ status: RequestStatus; count: number }>;
  by_priority: Array<{ priority: RequestPriority; count: number }>;
  category_breakdown: Array<{ id: string; name: string; count: number }>;
  trends: Array<{ date: string; label: string; created: number; resolved: number }>;
  recent_activity: Array<{
    id: string;
    request_number: string;
    title: string;
    priority: RequestPriority;
    status: RequestStatus;
    category_name: string;
    customer_name: string;
    assigned_admin_name: string | null;
    created_at: string;
    updated_at: string;
  }>;
}

export interface CustomerDashboardData {
  metrics: {
    total: number;
    open: number;
    in_progress: number;
    resolved: number;
    status_open: number;
    status_closed: number;
  };
  by_status: Array<{ status: RequestStatus; count: number }>;
  recent_requests: Array<{
    id: string;
    request_number: string;
    title: string;
    priority: RequestPriority;
    status: RequestStatus;
    category_name: string;
    assigned_admin_name: string | null;
    created_at: string;
    updated_at: string;
  }>;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface ApiErrorPayload {
  success: false;
  message: string;
  errors?: Array<{ field?: string; message: string }>;
}
