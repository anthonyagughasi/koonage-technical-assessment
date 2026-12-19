import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle } from 'lucide-react';
import { AuthLayout } from '../layouts/AuthLayout';
import { useToast } from '../contexts/ToastContext';
import { ApiError, authApi } from '../services/api';

const schema = z
  .object({
    token: z.string().trim().min(10, 'Reset token is required.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Za-z]/, 'Include at least one letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirm_password: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

type ResetValues = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      token: searchParams.get('token') || '',
      password: '',
      confirm_password: '',
    },
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    try {
      await authApi.resetPassword({ token: values.token, password: values.password });
      showToast('Password reset successfully. Please sign in.', 'success');
      navigate('/login', { replace: true });
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : 'Unable to reset password.'
      );
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter your reset token and set a new strong password for your account."
    >
      {serverError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="reset-token"
            className="block text-sm font-medium text-slate-700"
          >
            Reset token
          </label>
          <input
            id="reset-token"
            type="text"
            {...register('token')}
            placeholder="Paste reset token"
            className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
          />
          {errors.token && (
            <p className="mt-1 text-xs text-red-600">{errors.token.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="reset-password"
            className="block text-sm font-medium text-slate-700"
          >
            New password
          </label>
          <input
            id="reset-password"
            type="password"
            autoComplete="new-password"
            {...register('password')}
            placeholder="Min. 8 characters"
            className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
          />
          {errors.password && (
            <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="reset-confirm"
            className="block text-sm font-medium text-slate-700"
          >
            Confirm new password
          </label>
          <input
            id="reset-confirm"
            type="password"
            autoComplete="new-password"
            {...register('confirm_password')}
            placeholder="Repeat new password"
            className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
          />
          {errors.confirm_password && (
            <p className="mt-1 text-xs text-red-600">{errors.confirm_password.message}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="flex w-full items-center justify-center rounded-md bg-electric-400 px-4 py-2.5 text-sm font-semibold text-midnight-950 transition-colors hover:bg-electric-500 disabled:opacity-60"
        >
          {isSubmitting ? 'Updating password...' : 'Reset password'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        <Link to="/login" className="font-semibold text-violet-700 hover:text-violet-900">
          Return to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
