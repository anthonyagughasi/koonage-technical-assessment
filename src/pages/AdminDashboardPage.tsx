import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { dashboardApi } from '../services/api';
import { CardGridSkeleton, TableSkeleton } from '../components/Skeleton';
import { PriorityText, StatusText } from '../components/StatusLabel';
import {
  PRIORITY_BAR_COLOR,
  PRIORITY_LABELS,
  STATUS_BAR_COLOR,
  STATUS_LABELS,
  formatRelativeTime,
} from '../utils/format';

export function AdminDashboardPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard', 'admin'],
    queryFn: dashboardApi.admin,
  });

  const statusChartData = (data?.by_status || []).map((item) => ({
    name: STATUS_LABELS[item.status],
    count: item.count,
    fill: STATUS_BAR_COLOR[item.status],
  }));

  const priorityChartData = (data?.by_priority || []).map((item) => ({
    name: PRIORITY_LABELS[item.priority],
    count: item.count,
    fill: PRIORITY_BAR_COLOR[item.priority],
  }));

  return (
    <DashboardLayout
      breadcrumbs={[{ label: 'Dashboard' }]}
      actions={
        <Link
          to="/admin/unassigned"
          className="inline-flex items-center whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-porcelain-50"
        >
          Review Unassigned
        </Link>
      }
    >
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Heading + quick actions */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              Operations Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Live overview of request volume, backlog health, priorities, and team activity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/requests"
              className="whitespace-nowrap rounded-md bg-electric-400 px-3.5 py-2 text-xs font-semibold text-midnight-950 hover:bg-electric-500"
            >
              View All Requests
            </Link>
            <Link
              to="/admin/unassigned"
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-porcelain-50"
            >
              Unassigned Queue
            </Link>
            <Link
              to="/admin/requests?priority=URGENT"
              className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Urgent Requests
            </Link>
          </div>
        </div>

        {isLoading ? (
          <CardGridSkeleton count={8} />
        ) : isError ? (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Failed to load administrator dashboard metrics.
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
          <>
            {/* Primary KPI row */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <Link
                to="/admin/requests"
                className="rounded-lg border border-porcelain-200 bg-white p-4 transition-colors hover:border-slate-300"
              >
                <p className="text-xs font-medium text-slate-500">Total Requests</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                  {data?.metrics.total ?? 0}
                </p>
              </Link>
              <Link
                to="/admin/requests?status=OPEN"
                className="rounded-lg border border-porcelain-200 bg-white p-4 transition-colors hover:border-violet-300"
              >
                <p className="text-xs font-medium text-slate-500">Open</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-violet-700">
                  {data?.metrics.open ?? 0}
                </p>
              </Link>
              <Link
                to="/admin/unassigned"
                className="rounded-lg border border-porcelain-200 bg-white p-4 transition-colors hover:border-indigo-300"
              >
                <p className="text-xs font-medium text-slate-500">Unassigned Active</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-indigo-700">
                  {data?.metrics.unassigned ?? 0}
                </p>
              </Link>
              <Link
                to="/admin/requests?priority=URGENT"
                className="rounded-lg border border-porcelain-200 bg-white p-4 transition-colors hover:border-red-300"
              >
                <p className="text-xs font-medium text-slate-500">Urgent Priority</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-red-700">
                  {data?.metrics.urgent ?? 0}
                </p>
              </Link>
              <Link
                to="/admin/requests?status=RESOLVED"
                className="rounded-lg border border-porcelain-200 bg-white p-4 transition-colors hover:border-emerald-300"
              >
                <p className="text-xs font-medium text-slate-500">Resolved</p>
                <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                  {data?.metrics.resolved ?? 0}
                </p>
              </Link>
            </div>

            {/* Secondary status breakdown strip */}
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-porcelain-200 bg-white px-5 py-4 sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Assigned</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900">
                  {data?.metrics.assigned ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">In Progress</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-700">
                  {data?.metrics.in_progress ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">On Hold</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-700">
                  {data?.metrics.on_hold ?? 0}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Closed</p>
                <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-600">
                  {data?.metrics.closed ?? 0}
                </p>
              </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className="rounded-lg border border-porcelain-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Requests by Status
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Current distribution across workflow stages
                </p>
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={statusChartData}
                      margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd3" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#475569', fontSize: 11 }}
                        axisLine={{ stroke: '#d6ccbc' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#475569', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: '#faf7f2' }}
                        contentStyle={{
                          borderRadius: 6,
                          border: '1px solid #e6dfd3',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={42}>
                        {statusChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="rounded-lg border border-porcelain-200 bg-white p-5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Requests by Priority
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Volume segmented by urgency level
                </p>
                <div className="mt-4 h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={priorityChartData}
                      margin={{ top: 8, right: 12, left: -16, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd3" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#475569', fontSize: 11 }}
                        axisLine={{ stroke: '#d6ccbc' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#475569', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: '#faf7f2' }}
                        contentStyle={{
                          borderRadius: 6,
                          border: '1px solid #e6dfd3',
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={52}>
                        {priorityChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>

            {/* 14-day Creation & Resolution Trend */}
            <section className="rounded-lg border border-porcelain-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Creation &amp; Resolution Trends (Last 14 Days)
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Daily incoming service requests compared with resolved volume
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2 w-4 rounded-sm bg-violet-700" />
                    Created
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2 w-4 rounded-sm bg-emerald-600" />
                    Resolved
                  </span>
                </div>
              </div>
              <div className="mt-4 h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={data?.trends || []}
                    margin={{ top: 8, right: 16, left: -16, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd3" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={{ stroke: '#d6ccbc' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#475569', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 6,
                        border: '1px solid #e6dfd3',
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="created"
                      name="Created"
                      stroke="#6d28d9"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#16a34a"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          </>
        )}

        {/* Recent Activity Table */}
        <section className="overflow-hidden rounded-lg border border-porcelain-200 bg-white">
          <div className="flex items-center justify-between border-b border-porcelain-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
            <Link
              to="/admin/requests"
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:text-violet-700"
            >
              Manage all requests
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <TableSkeleton rows={6} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-porcelain-200 bg-porcelain-50 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">ID</th>
                    <th className="px-5 py-3">Title</th>
                    <th className="hidden px-5 py-3 md:table-cell">Customer</th>
                    <th className="px-5 py-3">Priority</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="hidden px-5 py-3 sm:table-cell">Assignee</th>
                    <th className="px-5 py-3 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.recent_activity || []).map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-porcelain-50">
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs font-medium tabular-nums text-slate-600">
                        <Link
                          to={`/admin/requests/${row.id}`}
                          className="hover:text-violet-700 hover:underline"
                        >
                          {row.request_number}
                        </Link>
                      </td>
                      <td className="max-w-xs truncate px-5 py-3.5 font-medium text-slate-900">
                        <Link
                          to={`/admin/requests/${row.id}`}
                          className="hover:text-violet-700 hover:underline"
                        >
                          {row.title}
                        </Link>
                      </td>
                      <td className="hidden whitespace-nowrap px-5 py-3.5 text-xs text-slate-600 md:table-cell">
                        {row.customer_name}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <PriorityText priority={row.priority} />
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <StatusText status={row.status} />
                      </td>
                      <td className="hidden whitespace-nowrap px-5 py-3.5 text-xs text-slate-600 sm:table-cell">
                        {row.assigned_admin_name || 'Unassigned'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-500">
                        {formatRelativeTime(row.updated_at)}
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
