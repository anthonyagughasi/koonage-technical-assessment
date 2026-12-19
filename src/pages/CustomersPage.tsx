import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useToast } from '../contexts/ToastContext';
import { ApiError, usersApi } from '../services/api';
import { UserAvatar } from '../components/UserAvatar';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TableSkeleton } from '../components/Skeleton';
import { formatDate } from '../utils/format';
import type { CustomerSummary } from '../types';

export function CustomersPage() {
  const [search, setSearch] = useState('');
  const [target, setTarget] = useState<CustomerSummary | null>(null);
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['users', 'customers', search],
    queryFn: () => usersApi.customers(search),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: string; is_active: boolean }) =>
      usersApi.setCustomerStatus(vars.id, vars.is_active),
    onSuccess: (updated) => {
      setTarget(null);
      queryClient.invalidateQueries({ queryKey: ['users', 'customers'] });
      showToast(
        `${updated.full_name} is now ${updated.is_active ? 'active' : 'deactivated'}`,
        'success'
      );
    },
    onError: (err) => {
      setTarget(null);
      showToast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    },
  });

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Dashboard', to: '/admin/dashboard' },
        { label: 'Customers' },
      ]}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Customer Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Directory of registered customer accounts and their service request volume.
          </p>
        </div>

        <section className="overflow-hidden rounded-lg border border-porcelain-200 bg-white">
          <div className="border-b border-porcelain-200 p-4">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by customer name, email, or organization..."
                className="block w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none"
              />
            </div>
          </div>

          {isLoading ? (
            <TableSkeleton rows={6} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-porcelain-200 bg-porcelain-50 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Customer</th>
                    <th className="hidden px-5 py-3 md:table-cell">Organization</th>
                    <th className="px-5 py-3 text-right">Open</th>
                    <th className="px-5 py-3 text-right">Total</th>
                    <th className="hidden px-5 py-3 sm:table-cell">Joined</th>
                    <th className="px-5 py-3">Account</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((customer) => (
                    <tr key={customer.id} className="hover:bg-porcelain-50">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={customer.full_name}
                            avatarUrl={customer.avatar_url}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {customer.full_name}
                            </p>
                            <p className="truncate text-xs text-slate-500">
                              {customer.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden whitespace-nowrap px-5 py-3.5 text-xs text-slate-600 md:table-cell">
                        {customer.company || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-violet-700">
                        {customer.open_requests}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                        {customer.total_requests}
                      </td>
                      <td className="hidden whitespace-nowrap px-5 py-3.5 font-mono text-xs tabular-nums text-slate-500 sm:table-cell">
                        {formatDate(customer.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => setTarget(customer)}
                          className={`text-xs font-medium hover:underline ${
                            customer.is_active ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {customer.is_active ? 'Active' : 'Deactivated'}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {customers.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-10 text-center text-sm text-slate-500"
                      >
                        No customers match your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(target)}
        title={
          target?.is_active
            ? `Deactivate ${target?.full_name}?`
            : `Reactivate ${target?.full_name}?`
        }
        description={
          target?.is_active
            ? 'Deactivating signs the customer out on their next session check and prevents access to Koonage ServiceDesk until reactivated.'
            : 'Reactivating restores the customer’s ability to sign in and manage their requests.'
        }
        confirmLabel={target?.is_active ? 'Deactivate account' : 'Reactivate account'}
        destructive={Boolean(target?.is_active)}
        loading={statusMutation.isPending}
        onCancel={() => setTarget(null)}
        onConfirm={() => {
          if (target) {
            statusMutation.mutate({
              id: target.id,
              is_active: !target.is_active,
            });
          }
        }}
      />
    </DashboardLayout>
  );
}
