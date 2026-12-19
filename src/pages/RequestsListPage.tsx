import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertCircle, Plus } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useAuth } from '../contexts/AuthContext';
import { categoriesApi, requestsApi, usersApi } from '../services/api';
import { RequestFilters, type RequestFilterState } from '../components/RequestFilters';
import { RequestTable } from '../components/RequestTable';
import { Pagination } from '../components/Pagination';
import { TableSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import type { RequestPriority, RequestStatus } from '../types';

export function RequestsListPage({
  mode,
}: {
  mode: 'customer' | 'admin-all' | 'admin-unassigned';
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMINISTRATOR' && mode !== 'customer';
  const isUnassignedOnly = mode === 'admin-unassigned';
  const [searchParams, setSearchParams] = useSearchParams();

  const [filters, setFilters] = useState<RequestFilterState>({
    search: searchParams.get('search') || '',
    status: (searchParams.get('status') as RequestStatus | '') || '',
    priority: (searchParams.get('priority') as RequestPriority | '') || '',
    category_id: searchParams.get('category_id') || '',
    assigned_admin_id: searchParams.get('assigned_admin_id') || '',
    date_from: searchParams.get('date_from') || '',
    date_to: searchParams.get('date_to') || '',
  });
  const [debouncedSearch, setDebouncedSearch] = useState(filters.search);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Sync URL query params when navigating from dashboard quick links
  useEffect(() => {
    const status = (searchParams.get('status') as RequestStatus | '') || '';
    const priority = (searchParams.get('priority') as RequestPriority | '') || '';
    setFilters((prev) => ({
      ...prev,
      status: status || prev.status,
      priority: priority || prev.priority,
    }));
  }, [searchParams]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(filters.search);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [filters.search]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => categoriesApi.list(false),
  });

  const { data: admins = [] } = useQuery({
    queryKey: ['users', 'admins'],
    queryFn: usersApi.admins,
    enabled: isAdmin,
  });

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [
      'requests',
      mode,
      debouncedSearch,
      filters.status,
      filters.priority,
      filters.category_id,
      filters.assigned_admin_id,
      filters.date_from,
      filters.date_to,
      sortBy,
      sortOrder,
      page,
      pageSize,
    ],
    queryFn: () =>
      requestsApi.list({
        search: debouncedSearch,
        status: filters.status,
        priority: filters.priority,
        category_id: filters.category_id,
        assigned_admin_id: isUnassignedOnly ? undefined : filters.assigned_admin_id,
        unassigned: isUnassignedOnly,
        date_from: filters.date_from,
        date_to: filters.date_to,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: pageSize,
      }),
    placeholderData: keepPreviousData,
  });

  const updateFilters = (patch: Partial<RequestFilterState>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      status: '',
      priority: '',
      category_id: '',
      assigned_admin_id: '',
      date_from: '',
      date_to: '',
    });
    setSearchParams({});
    setPage(1);
  };

  const handleSort = (column: string) => {
    if (sortBy === column) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortOrder('asc');
    }
    setPage(1);
  };

  const heading =
    mode === 'customer'
      ? 'My Requests'
      : mode === 'admin-unassigned'
        ? 'Unassigned Requests'
        : 'All Service Requests';

  const subtitle =
    mode === 'customer'
      ? 'Search, filter, and track every service request submitted under your account.'
      : mode === 'admin-unassigned'
        ? 'Requests awaiting assignment to a Koonage administrator.'
        : 'Central queue for all customer service requests across Koonage.';

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Dashboard', to: isAdmin ? '/admin/dashboard' : '/dashboard' },
        { label: heading },
      ]}
      actions={
        !isAdmin ? (
          <Link
            to="/requests/new"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-electric-400 px-3.5 py-2 text-xs font-semibold text-midnight-950 hover:bg-electric-500"
          >
            <Plus className="h-3.5 w-3.5" />
            New Request
          </Link>
        ) : undefined
      }
    >
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
              {heading}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
          </div>
          {isFetching && !isLoading && (
            <span className="text-xs text-slate-500">Refreshing...</span>
          )}
        </div>

        <section className="overflow-hidden rounded-lg border border-porcelain-200 bg-white">
          <RequestFilters
            filters={filters}
            onChange={updateFilters}
            onReset={resetFilters}
            categories={categories}
            admins={admins}
            isAdmin={isAdmin}
            hideAssigneeFilter={isUnassignedOnly}
          />

          {isLoading ? (
            <TableSkeleton rows={8} />
          ) : isError ? (
            <div className="flex items-center justify-between p-6 text-sm text-red-700">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                Could not load service requests.
              </span>
              <button
                type="button"
                onClick={() => refetch()}
                className="rounded border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-porcelain-50"
              >
                Retry
              </button>
            </div>
          ) : !data || data.items.length === 0 ? (
            <EmptyState
              title="No matching requests found"
              description={
                mode === 'admin-unassigned'
                  ? 'Every active request has been assigned to an administrator.'
                  : 'Try adjusting your search query or clearing active filters.'
              }
              action={
                !isAdmin ? (
                  <Link
                    to="/requests/new"
                    className="inline-flex items-center gap-1.5 rounded-md bg-electric-400 px-4 py-2 text-sm font-semibold text-midnight-950 hover:bg-electric-500"
                  >
                    <Plus className="h-4 w-4" />
                    Create New Request
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <>
              <RequestTable
                items={data.items}
                isAdmin={isAdmin}
                sortBy={sortBy}
                sortOrder={sortOrder}
                onSort={handleSort}
              />
              <Pagination
                pagination={data.pagination}
                onPageChange={setPage}
                onPageSizeChange={(size) => {
                  setPageSize(size);
                  setPage(1);
                }}
              />
            </>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
