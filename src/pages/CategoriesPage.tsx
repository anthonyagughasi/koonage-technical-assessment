import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useToast } from '../contexts/ToastContext';
import { ApiError, categoriesApi } from '../services/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TableSkeleton } from '../components/Skeleton';
import type { Category } from '../types';

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories', 'all'],
    queryFn: () => categoriesApi.list(true),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['categories'] });
  };

  const createMutation = useMutation({
    mutationFn: () =>
      categoriesApi.create({ name: name.trim(), description: description.trim() }),
    onSuccess: () => {
      setName('');
      setDescription('');
      invalidate();
      showToast('Category created', 'success');
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Create failed', 'error'),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      name?: string;
      description?: string;
      is_active?: boolean;
    }) => categoriesApi.update(payload.id, payload),
    onSuccess: () => {
      setEditing(null);
      setName('');
      setDescription('');
      invalidate();
      showToast('Category updated', 'success');
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => categoriesApi.remove(id),
    onSuccess: () => {
      setDeleteTarget(null);
      invalidate();
      showToast('Category deleted', 'success');
    },
    onError: (err) => {
      setDeleteTarget(null);
      showToast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    },
  });

  const seedMutation = useMutation({
    mutationFn: () => categoriesApi.seedDefaults(),
    onSuccess: () => {
      invalidate();
      showToast('Default categories restored', 'success');
    },
    onError: (err) =>
      showToast(err instanceof ApiError ? err.message : 'Restore failed', 'error'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editing) {
      updateMutation.mutate({
        id: editing.id,
        name: name.trim(),
        description: description.trim(),
      });
    } else {
      createMutation.mutate();
    }
  };

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Dashboard', to: '/admin/dashboard' },
        { label: 'Categories' },
      ]}
    >
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Manage Categories
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure service request classifications available to customers during submission.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-porcelain-200 bg-white p-5"
        >
          <h2 className="text-sm font-semibold text-slate-900">
            {editing ? `Edit Category: ${editing.name}` : 'Add New Category'}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <label
                htmlFor="cat-name"
                className="block text-xs font-medium text-slate-700"
              >
                Name
              </label>
              <input
                id="cat-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Security & Compliance"
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
              />
            </div>
            <div className="md:col-span-6">
              <label
                htmlFor="cat-desc"
                className="block text-xs font-medium text-slate-700"
              >
                Description
              </label>
              <input
                id="cat-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short guidance shown to administrators"
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-600 focus:outline-none"
              />
            </div>
            <div className="flex items-end gap-2 md:col-span-2">
              <button
                type="submit"
                disabled={
                  !name.trim() || createMutation.isPending || updateMutation.isPending
                }
                className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-electric-400 px-3 py-2 text-xs font-semibold text-midnight-950 hover:bg-electric-500 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {editing ? 'Save' : 'Add'}
              </button>
              {editing && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setName('');
                    setDescription('');
                  }}
                  className="rounded-md border border-slate-300 px-2.5 py-2 text-xs text-slate-600 hover:bg-porcelain-50"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </form>

        <section className="overflow-hidden rounded-lg border border-porcelain-200 bg-white">
          {isLoading ? (
            <TableSkeleton rows={6} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-porcelain-200 bg-porcelain-50 text-xs font-medium text-slate-500">
                    <th className="px-5 py-3">Category</th>
                    <th className="hidden px-5 py-3 md:table-cell">Description</th>
                    <th className="px-5 py-3 text-right">Requests</th>
                    <th className="px-5 py-3">State</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {categories.map((cat) => (
                    <tr key={cat.id} className="hover:bg-porcelain-50">
                      <td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-900">
                        {cat.name}
                      </td>
                      <td className="hidden max-w-md truncate px-5 py-3.5 text-xs text-slate-600 md:table-cell">
                        {cat.description || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700">
                        {cat.request_count ?? 0}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            updateMutation.mutate({
                              id: cat.id,
                              is_active: !cat.is_active,
                            })
                          }
                          className={`font-medium hover:underline ${
                            cat.is_active ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {cat.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(cat);
                              setName(cat.name);
                              setDescription(cat.description);
                            }}
                            aria-label={`Edit ${cat.name}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cat)}
                            aria-label={`Delete ${cat.name}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {categories.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center">
                        <p className="text-sm font-medium text-slate-800">
                          No categories created yet.
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Add a category above or restore the standard Koonage service categories.
                        </p>
                        <button
                          type="button"
                          disabled={seedMutation.isPending}
                          onClick={() => seedMutation.mutate()}
                          className="mt-4 inline-flex items-center rounded-md bg-electric-400 px-4 py-2 text-xs font-semibold text-midnight-950 hover:bg-electric-500 disabled:opacity-60"
                        >
                          {seedMutation.isPending
                            ? 'Restoring...'
                            : 'Restore default categories'}
                        </button>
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
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.name}"?`}
        description="Categories with linked service requests cannot be deleted — deactivate them instead to preserve historical records."
        confirmLabel="Delete category"
        destructive
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </DashboardLayout>
  );
}
