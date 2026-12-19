import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, MessageSquare } from 'lucide-react';
import type { ServiceRequest } from '../types';
import { PriorityText, StatusText } from './StatusLabel';
import { formatDate } from '../utils/format';

export function RequestTable({
  items,
  isAdmin,
  sortBy,
  sortOrder,
  onSort,
}: {
  items: ServiceRequest[];
  isAdmin: boolean;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  onSort: (column: string) => void;
}) {
  const renderSortIcon = (column: string) => {
    if (sortBy !== column) return <ArrowUpDown className="h-3 w-3 text-slate-400" />;
    return sortOrder === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-violet-700" />
    ) : (
      <ArrowDown className="h-3 w-3 text-violet-700" />
    );
  };

  const detailBase = isAdmin ? '/admin/requests' : '/requests';

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-porcelain-200 bg-porcelain-50 text-xs font-medium text-slate-500">
            <th className="whitespace-nowrap px-4 py-3">
              <button
                type="button"
                onClick={() => onSort('request_number')}
                className="inline-flex items-center gap-1 hover:text-slate-900"
              >
                Request ID
                {renderSortIcon('request_number')}
              </button>
            </th>
            <th className="whitespace-nowrap px-4 py-3">
              <button
                type="button"
                onClick={() => onSort('title')}
                className="inline-flex items-center gap-1 hover:text-slate-900"
              >
                Title
                {renderSortIcon('title')}
              </button>
            </th>
            {isAdmin && <th className="hidden whitespace-nowrap px-4 py-3 lg:table-cell">Customer</th>}
            <th className="hidden whitespace-nowrap px-4 py-3 md:table-cell">Category</th>
            <th className="whitespace-nowrap px-4 py-3">
              <button
                type="button"
                onClick={() => onSort('priority')}
                className="inline-flex items-center gap-1 hover:text-slate-900"
              >
                Priority
                {renderSortIcon('priority')}
              </button>
            </th>
            <th className="whitespace-nowrap px-4 py-3">
              <button
                type="button"
                onClick={() => onSort('status')}
                className="inline-flex items-center gap-1 hover:text-slate-900"
              >
                Status
                {renderSortIcon('status')}
              </button>
            </th>
            <th className="hidden whitespace-nowrap px-4 py-3 xl:table-cell">Assigned To</th>
            <th className="whitespace-nowrap px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => onSort('created_at')}
                className="inline-flex items-center gap-1 hover:text-slate-900"
              >
                Created
                {renderSortIcon('created_at')}
              </button>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {items.map((req) => (
            <tr key={req.id} className="transition-colors hover:bg-porcelain-50">
              <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium tabular-nums text-slate-600">
                <Link
                  to={`${detailBase}/${req.id}`}
                  className="hover:text-violet-700 hover:underline"
                >
                  {req.request_number}
                </Link>
              </td>
              <td className="max-w-xs px-4 py-3">
                <Link
                  to={`${detailBase}/${req.id}`}
                  className="block truncate font-medium text-slate-900 hover:text-violet-700"
                >
                  {req.title}
                </Link>
                {req.comment_count > 0 && (
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-400">
                    <MessageSquare className="h-3 w-3" />
                    {req.comment_count}
                  </span>
                )}
              </td>
              {isAdmin && (
                <td className="hidden max-w-[180px] px-4 py-3 lg:table-cell">
                  <p className="truncate text-xs font-medium text-slate-800">
                    {req.customer_name}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {req.customer_email}
                  </p>
                </td>
              )}
              <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-slate-600 md:table-cell">
                {req.category_name}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <PriorityText priority={req.priority} />
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <StatusText status={req.status} />
              </td>
              <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-slate-600 xl:table-cell">
                {req.assigned_admin_name || (
                  <span className="text-slate-400">Unassigned</span>
                )}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-500">
                {formatDate(req.created_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
