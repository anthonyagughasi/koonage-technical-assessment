import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { AuthLayout } from '../layouts/AuthLayout';
import { ApiError, authApi } from '../services/api';

const schema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

export function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [previewToken, setPreviewToken] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: { email: string }) => {
    setServerError(null);
    try {
      const data = await authApi.forgotPassword(values.email);
      setSubmitted(true);
      setPreviewToken(data.reset_token_preview || null);
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : 'Unable to request password reset.'
      );
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email address to generate a secure single-use reset link."
    >
      {submitted ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <p className="font-medium">Reset request recorded</p>
              <p className="mt-1 text-xs text-emerald-800">
                If an active account matches that email address, a reset link has been generated and expires in 60 minutes.
              </p>
            </div>
          </div>

          {previewToken && (
            <div className="rounded-md border border-porcelain-200 bg-porcelain-50 p-4 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">Local reset link preview</p>
              <p className="mt-1 text-slate-600">
                Email delivery is not configured in local mode. Use the link below to finish resetting your password:
              </p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(previewToken)}`}
                className="mt-3 inline-flex rounded-md bg-electric-400 px-3.5 py-2 text-xs font-semibold text-midnight-950 hover:bg-electric-500"
              >
                Open Reset Password Form
              </Link>
            </div>
          )}

          <p className="text-center text-sm text-slate-600">
            <Link to="/login" className="font-semibold text-violet-700 hover:text-violet-900">
              Return to sign in
            </Link>
          </p>
        </div>
      ) : (
        <>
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
                htmlFor="forgot-email"
                className="block text-sm font-medium text-slate-700"
              >
                Email address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                {...register('email')}
                placeholder="name@company.com"
                className="mt-1.5 block w-full rounded-md border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center rounded-md bg-electric-400 px-4 py-2.5 text-sm font-semibold text-midnight-950 transition-colors hover:bg-electric-500 disabled:opacity-60"
            >
              {isSubmitting ? 'Generating link...' : 'Send reset instructions'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Remembered your password?{' '}
            <Link to="/login" className="font-semibold text-violet-700 hover:text-violet-900">
              Sign in
            </Link>
          </p>
        </>
      )}
    </AuthLayout>
  );
}
