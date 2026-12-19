import type {
  AdminAssignee,
  AdminDashboardData,
  ApiErrorPayload,
  ApiResponse,
  Category,
  CommentVisibility,
  CustomerDashboardData,
  CustomerSummary,
  NotificationItem,
  PaginatedResponse,
  RequestComment,
  RequestPriority,
  RequestStatus,
  ServiceRequest,
  StatusHistoryItem,
  UserProfile,
} from '../types';

export class ApiError extends Error {
  public readonly status: number;
  public readonly errors: Array<{ field?: string; message: string }>;

  constructor(
    status: number,
    message: string,
    errors: Array<{ field?: string; message: string }> = []
  ) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

// Held strictly in JS memory (never written to localStorage or sessionStorage)
let inMemoryBearerToken: string | null = null;
let onUnauthorizedCallback: (() => void) | null = null;

export function setInMemoryToken(token: string | null) {
  inMemoryBearerToken = token;
}

export function setOnUnauthorized(cb: (() => void) | null) {
  onUnauthorizedCallback = cb;
}

const API_BASE = `${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')}/api/v1`;

async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuthRedirect?: boolean } = {}
): Promise<T> {
  const { skipAuthRedirect, headers, ...rest } = options;
  const reqHeaders = new Headers(headers);

  if (rest.body && !reqHeaders.has('Content-Type')) {
    reqHeaders.set('Content-Type', 'application/json');
  }
  reqHeaders.set('X-Requested-With', 'KoonageServiceDesk');

  if (inMemoryBearerToken && !reqHeaders.has('Authorization')) {
    reqHeaders.set('Authorization', `Bearer ${inMemoryBearerToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: reqHeaders,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      0,
      'Unable to reach the server. Please check your connection and try again.'
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: ApiResponse<T> | ApiErrorPayload | null = null;
  const text = await response.text();
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuthRedirect) {
      setInMemoryToken(null);
      if (onUnauthorizedCallback) onUnauthorizedCallback();
    }
    const errPayload = payload as ApiErrorPayload | null;
    let fallbackMessage = `Request failed (HTTP ${response.status}). Please try again.`;
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      fallbackMessage =
        'The server is temporarily unavailable. Please wait a moment and try again.';
    } else if (response.status === 405) {
      fallbackMessage =
        'This server is not accepting API requests (HTTP 405). Please ensure the backend server is running.';
    }
    throw new ApiError(
      response.status,
      errPayload?.message || fallbackMessage,
      errPayload?.errors || []
    );
  }

  if (!payload || !('data' in payload)) {
    throw new ApiError(
      response.status,
      'Received an unexpected response from the server. Please try again.'
    );
  }

  return (payload as ApiResponse<T>).data;
}

export const authApi = {
  register: (data: {
    full_name: string;
    email: string;
    password: string;
    company?: string;
    phone?: string;
  }) =>
    apiRequest<{ user: UserProfile; token: string; expires_at: string }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(data), skipAuthRedirect: true }
    ),

  login: (data: { email: string; password: string }) =>
    apiRequest<{ user: UserProfile; token: string; expires_at: string }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(data), skipAuthRedirect: true }
    ),

  demo: (role: 'CUSTOMER' | 'ADMINISTRATOR') =>
    apiRequest<{ user: UserProfile; token: string; is_demo: boolean; expires_at: string }>(
      '/auth/demo',
      { method: 'POST', body: JSON.stringify({ role }), skipAuthRedirect: true }
    ),

  logout: () =>
    apiRequest<Record<string, never>>('/auth/logout', {
      method: 'POST',
      skipAuthRedirect: true,
    }),

  me: () =>
    apiRequest<{ user: UserProfile; is_demo?: boolean }>('/auth/me', {
      skipAuthRedirect: true,
    }),

  updateMe: (data: { full_name?: string; company?: string; phone?: string }) =>
    apiRequest<{ user: UserProfile }>('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  changePassword: (data: { current_password: string; new_password: string }) =>
    apiRequest<Record<string, never>>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  forgotPassword: (email: string) =>
    apiRequest<{ reset_token_preview?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuthRedirect: true,
    }),

  resetPassword: (data: { token: string; password: string }) =>
    apiRequest<Record<string, never>>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
      skipAuthRedirect: true,
    }),
};

export interface ListRequestsParams {
  search?: string;
  status?: RequestStatus | '';
  priority?: RequestPriority | '';
  category_id?: string;
  assigned_admin_id?: string;
  unassigned?: boolean;
  date_from?: string;
  date_to?: string;
  sort_by?: string;
  sort_order?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

export const requestsApi = {
  list: (params: ListRequestsParams) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '' || v === false) return;
      qs.set(k, String(v));
    });
    return apiRequest<PaginatedResponse<ServiceRequest>>(
      `/requests${qs.toString() ? `?${qs.toString()}` : ''}`
    );
  },

  getById: (id: string) => apiRequest<ServiceRequest>(`/requests/${encodeURIComponent(id)}`),

  create: (data: {
    title: string;
    description: string;
    category_id: string;
    priority: RequestPriority;
  }) =>
    apiRequest<ServiceRequest>('/requests', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (
    id: string,
    data: {
      title?: string;
      description?: string;
      category_id?: string;
      priority?: RequestPriority;
    }
  ) =>
    apiRequest<ServiceRequest>(`/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  remove: (id: string) =>
    apiRequest<void>(`/requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  assign: (id: string, assigned_admin_id: string | null, comment?: string) =>
    apiRequest<ServiceRequest>(`/requests/${encodeURIComponent(id)}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ assigned_admin_id, comment }),
    }),

  updateStatus: (
    id: string,
    status: RequestStatus,
    comment?: string,
    reopen?: boolean
  ) =>
    apiRequest<ServiceRequest>(`/requests/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, comment, reopen }),
    }),

  updatePriority: (id: string, priority: RequestPriority, comment?: string) =>
    apiRequest<ServiceRequest>(`/requests/${encodeURIComponent(id)}/priority`, {
      method: 'PATCH',
      body: JSON.stringify({ priority, comment }),
    }),

  history: (id: string) =>
    apiRequest<StatusHistoryItem[]>(`/requests/${encodeURIComponent(id)}/history`),

  comments: (id: string) =>
    apiRequest<RequestComment[]>(`/requests/${encodeURIComponent(id)}/comments`),

  addComment: (id: string, content: string, visibility: CommentVisibility) =>
    apiRequest<RequestComment>(`/requests/${encodeURIComponent(id)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content, visibility }),
    }),
};

export const categoriesApi = {
  list: (includeInactive = false) =>
    apiRequest<Category[]>(
      `/categories${includeInactive ? '?include_inactive=true' : ''}`
    ),

  create: (data: { name: string; description?: string; is_active?: boolean }) =>
    apiRequest<Category>('/categories', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (
    id: string,
    data: { name?: string; description?: string; is_active?: boolean }
  ) =>
    apiRequest<Category>(`/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  remove: (id: string) =>
    apiRequest<void>(`/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};

export const dashboardApi = {
  admin: () => apiRequest<AdminDashboardData>('/dashboard/admin'),
  customer: () => apiRequest<CustomerDashboardData>('/dashboard/customer'),
};

export const notificationsApi = {
  list: () =>
    apiRequest<{ items: NotificationItem[]; unread_count: number }>('/notifications'),
  markRead: (id: string) =>
    apiRequest<NotificationItem>(`/notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
    }),
  markAllRead: () =>
    apiRequest<Record<string, never>>('/notifications/read-all', {
      method: 'PATCH',
    }),
};

export const usersApi = {
  admins: () => apiRequest<AdminAssignee[]>('/users/admins'),
  customers: (search = '') =>
    apiRequest<CustomerSummary[]>(
      `/users/customers${search ? `?search=${encodeURIComponent(search)}` : ''}`
    ),
  setCustomerStatus: (id: string, is_active: boolean) =>
    apiRequest<CustomerSummary>(`/users/customers/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    }),
};
