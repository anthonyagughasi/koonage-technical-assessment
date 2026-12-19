import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Plus } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { dashboardApi } from '../services/api';
import { CardGridSkeleton, TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import { PriorityText, StatusText } from '../components/StatusLabel';
import { formatRelativeTime } from '../utils/format';

export function CustomerDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'customer'],
    queryFn: dashboardApi.customer,
  });

  return (
    <DashboardLayout
      breadcrumbs={[{ label: 'Dashboard' }]}
      actions={
        <Link
          to="/requests/new"
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-electric-400 px-3.5 py-2 text-xs font-semibold text-midnight-950 transition-colors hover:bg-electric-500"
        >
          <Plus className="h-3.5 w-3.5" />
          Create New Request
        </Link>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              My Service Overview
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Track progress on your submitted requests and review recent updates from the Koonage team.
            </p>
          </div>
          <Link
            to="/requests"
            className="inline-flex items-center gap-1 text-sm font-medium text-violet-700 hover:text-violet-700"
          >
            View all my requests
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <CardGridSkeleton count={4} />
        ) : isError ? (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Unable to load your dashboard metrics.
            </span>
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-porcelain-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Submitted</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                {data?.metrics.total ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-porcelain-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Open &amp; Assigned</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-violet-700">
                {data?.metrics.open ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-porcelain-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">In Progress / On Hold</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-amber-700">
                {data?.metrics.in_progress ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-porcelain-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Resolved &amp; Closed</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-emerald-700">
                {data?.metrics.resolved ?? 0}
              </p>
            </div>
          </div>
        )}

        <section className="overflow-hidden rounded-lg border border-porcelain-200 bg-white">
          <div className="flex items-center justify-between border-b border-porcelain-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Recently Updated Requests
            </h2>
            <Link
              to="/requests"
              className="text-xs font-medium text-violet-700 hover:text-violet-700"
            >
              View all
            </Link>
          </div>

          {isLoading ? (
            <TableSkeleton rows={5} />
          ) : !data || data.recent_requests.length === 0 ? (
            <EmptyState
              title="No service requests yet"
              description="Submit your first request and follow every status change and support response here."
              action={
                <Link
                  to="/requests/new"
                  className="inline-flex items-center gap-1.5 rounded-md bg-electric-400 px-4 py-2 text-sm font-semibold text-midnight-950 hover:bg-electric-500"
                >
                  <Plus className="h-4 w-4" />
                  Create New Request
                </Link>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-porcelain-200 bg-porcelain-50 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Request ID</th>
                    <th className="px-5 py-3">Title</th>
                    <th className="hidden px-5 py-3 md:table-cell">Category</th>
                    <th className="px-5 py-3">Priority</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="hidden px-5 py-3 sm:table-cell">Assigned To</th>
                    <th className="px-5 py-3 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recent_requests.map((req) => (
                    <tr
                      key={req.id}
                      className="transition-colors hover:bg-porcelain-50"
                    >
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-medium tabular-nums text-slate-600">
                        <Link
                          to={`/requests/${req.id}`}
                          className="hover:text-violet-700 hover:underline"
                        >
                          {req.request_number}
                        </Link>
                      </td>
                      <td className="max-w-xs truncate px-5 py-3.5 font-medium text-slate-900">
                        <Link
                          to={`/requests/${req.id}`}
                          className="hover:text-violet-700 hover:underline"
                        >
                          {req.title}
                        </Link>
                      </td>
                      <td className="hidden whitespace-nowrap px-5 py-3.5 text-xs text-slate-600 md:table-cell">
                        {req.category_name}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <PriorityText priority={req.priority} />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <StatusText status={req.status} />
                      </td>
                      <td className="hidden whitespace-nowrap px-5 py-3.5 text-xs text-slate-600 sm:table-cell">
                        {req.assigned_admin_name || 'Pending assignment'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-500">
                        {formatRelativeTime(req.updated_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
