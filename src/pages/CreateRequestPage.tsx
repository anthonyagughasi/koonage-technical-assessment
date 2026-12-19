import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { useToast } from '../contexts/ToastContext';
import { ApiError, categoriesApi, requestsApi } from '../services/api';
import { useState } from 'react';

const createRequestSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, 'Title must be at least 4 characters.')
    .max(160, 'Title must be 160 characters or fewer.'),
  category_id: z.string().min(1, 'Please choose a service category.'),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  description: z
    .string()
    .trim()
    .min(10, 'Please provide at least 10 characters describing the issue.')
    .max(4000, 'Description must be 4000 characters or fewer.'),
});

type CreateRequestValues = z.infer<typeof createRequestSchema>;

export function CreateRequestPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    data: categories = [],
    isLoading: categoriesLoading,
    isError: categoriesError,
  } = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => categoriesApi.list(false),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CreateRequestValues>({
    resolver: zodResolver(createRequestSchema),
    defaultValues: {
      title: '',
      category_id: '',
      priority: 'MEDIUM',
      description: '',
    },
  });

  const mutation = useMutation({
    mutationFn: (values: CreateRequestValues) => requestsApi.create(values),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['requests'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      showToast(`Request ${created.request_number} submitted`, 'success');
      navigate(`/requests/${created.id}`);
    },
    onError: (err) => {
      setServerError(
        err instanceof ApiError ? err.message : 'Unable to submit request.'
      );
    },
  });

  const onSubmit = (values: CreateRequestValues) => {
    setServerError(null);
    mutation.mutate(values);
  };

  return (
    <DashboardLayout
      breadcrumbs={[
        { label: 'Dashboard', to: '/dashboard' },
        { label: 'My Requests', to: '/requests' },
        { label: 'New Request' },
      ]}
    >
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Submit a Service Request
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Provide clear details so our operations team can categorize, assign, and resolve your request quickly.
        </p>

        <div className="mt-6 rounded-lg border border-porcelain-200 bg-white p-6">
          {serverError && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
            <div>
              <label
                htmlFor="req-title"
                className="block text-sm font-medium text-slate-700"
              >
                Request title
              </label>
              <input
                id="req-title"
                type="text"
                {...register('title')}
                placeholder="Brief summary of your issue or request"
                className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
              />
              {errors.title && (
                <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="req-category"
                  className="block text-sm font-medium text-slate-700"
                >
                  Category
                </label>
                <select
                  id="req-category"
                  disabled={categoriesLoading}
                  {...register('category_id')}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                >
                  <option value="">
                    {categoriesLoading ? 'Loading categories...' : 'Select a category'}
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {categoriesError && (
                  <p className="mt-1 text-xs text-red-600">
                    Unable to load categories. Please refresh the page.
                  </p>
                )}
                {!categoriesLoading && !categoriesError && categories.length === 0 && (
                  <p className="mt-1 text-xs text-amber-700">
                    No active categories are available yet. Ask an administrator to add one under Categories.
                  </p>
                )}
                {errors.category_id && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.category_id.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="req-priority"
                  className="block text-sm font-medium text-slate-700"
                >
                  Priority
                </label>
                <select
                  id="req-priority"
                  {...register('priority')}
                  className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                >
                  <option value="LOW">Low — General guidance or minor task</option>
                  <option value="MEDIUM">Medium — Standard operational impact</option>
                  <option value="HIGH">High — Significant workflow disruption</option>
                  <option value="URGENT">Urgent — Critical outage or blocker</option>
                </select>
                {errors.priority && (
                  <p className="mt-1 text-xs text-red-600">{errors.priority.message}</p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="req-description"
                className="block text-sm font-medium text-slate-700"
              >
                Detailed description
              </label>
              <textarea
                id="req-description"
                rows={6}
                {...register('description')}
                placeholder="Include affected systems, error codes, invoice references, or steps to reproduce..."
                className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
              />
              {errors.description && (
                <p className="mt-1 text-xs text-red-600">
                  {errors.description.message}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-porcelain-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mutation.isPending}
                className="rounded-md bg-electric-400 px-5 py-2 text-sm font-semibold text-midnight-950 transition-colors hover:bg-electric-500 disabled:opacity-60"
              >
                {mutation.isPending ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
