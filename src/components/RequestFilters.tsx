import { Search, X } from 'lucide-react';
import type {
  AdminAssignee,
  Category,
  RequestPriority,
  RequestStatus,
} from '../types';

export interface RequestFilterState {
  search: string;
  status: RequestStatus | '';
  priority: RequestPriority | '';
  category_id: string;
  assigned_admin_id: string;
  date_from: string;
  date_to: string;
}

export function RequestFilters({
  filters,
  onChange,
  onReset,
  categories,
  admins,
  isAdmin,
  hideAssigneeFilter = false,
}: {
  filters: RequestFilterState;
  onChange: (patch: Partial<RequestFilterState>) => void;
  onReset: () => void;
  categories: Category[];
  admins: AdminAssignee[];
  isAdmin: boolean;
  hideAssigneeFilter?: boolean;
}) {
  const hasActiveFilter = Boolean(
    filters.search ||
      filters.status ||
      filters.priority ||
      filters.category_id ||
      filters.assigned_admin_id ||
      filters.date_from ||
      filters.date_to
  );

  return (
    <div className="space-y-3 border-b border-porcelain-200 bg-white p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder={
              isAdmin
                ? 'Search by request ID, title, customer name, or email...'
                : 'Search by request ID or title...'
            }
            aria-label="Search service requests"
            className="block w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(e) => onChange({ status: e.target.value as RequestStatus | '' })}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-violet-600 focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="ON_HOLD">On Hold</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>

          <select
            aria-label="Filter by priority"
            value={filters.priority}
            onChange={(e) =>
              onChange({ priority: e.target.value as RequestPriority | '' })
            }
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-violet-600 focus:outline-none"
          >
            <option value="">All priorities</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
            <option value="URGENT">Urgent</option>
          </select>

          <select
            aria-label="Filter by category"
            value={filters.category_id}
            onChange={(e) => onChange({ category_id: e.target.value })}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-violet-600 focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>

          {isAdmin && !hideAssigneeFilter && (
            <select
              aria-label="Filter by assignee"
              value={filters.assigned_admin_id}
              onChange={(e) => onChange({ assigned_admin_id: e.target.value })}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-violet-600 focus:outline-none"
            >
              <option value="">All assignees</option>
              {admins.map((admin) => (
                <option key={admin.id} value={admin.id}>
                  {admin.full_name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
          <label className="flex items-center gap-1.5">
            <span>From</span>
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) => onChange({ date_from: e.target.value })}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-violet-600 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>To</span>
            <input
              type="date"
              value={filters.date_to}
              onChange={(e) => onChange({ date_to: e.target.value })}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 focus:border-violet-600 focus:outline-none"
            />
          </label>
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
