import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { notificationsApi } from '../services/api';
import { EmptyState } from '../components/EmptyState';
import { formatDateTime } from '../utils/format';

export function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMINISTRATOR';

  const { data, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: notificationsApi.list,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const items = data?.items || [];
  const unreadCount = data?.unread_count || 0;

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Dashboard', to: isAdmin ? '/admin/dashboard' : '/dashboard' },
        { label: 'Notifications' },
      ]}
      actions={
        unreadCount > 0 ? (
          <button
            type="button"
            disabled={markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-porcelain-50"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        ) : undefined
      }
    >
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Updates on request assignments, status changes, and new public replies.
          </p>
        </div>

        <section className="overflow-hidden rounded-lg border border-porcelain-200 bg-white">
          {isLoading ? (
            <div className="divide-y divide-slate-100 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded bg-slate-100 my-2" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-5 w-5" />}
              title="You are all caught up"
              description="Notifications appear here whenever your requests are assigned, updated, or replied to."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((n) => (
                <li
                  key={n.id}
                  className={`flex flex-col gap-2 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    n.is_read ? 'bg-white' : 'bg-violet-50/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                      {!n.is_read && (
                        <span className="text-[11px] font-semibold text-violet-700">
                          Unread
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                    <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
                      {formatDateTime(n.created_at)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => markReadMutation.mutate(n.id)}
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-porcelain-50"
                      >
                        Mark read
                      </button>
                    )}
                    {n.request_id && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.is_read) markReadMutation.mutate(n.id);
                          navigate(
                            isAdmin
                              ? `/admin/requests/${n.request_id}`
                              : `/requests/${n.request_id}`
                          );
                        }}
                        className="rounded-md bg-electric-400 px-3 py-1.5 text-xs font-semibold text-midnight-950 hover:bg-electric-500"
                      >
                        View request
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
