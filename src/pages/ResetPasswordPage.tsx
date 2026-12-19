import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { AuthLayout } from '../layouts/AuthLayout';

export function ResetPasswordPage() {
  return (
    <AuthLayout
      title="Password recovery"
      subtitle="Password resets are verified and completed securely through your email link."
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-md border border-porcelain-200 bg-porcelain-50 p-4 text-sm text-slate-700">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-violet-700" />
          <div className="space-y-1">
            <p className="font-medium text-midnight-950">Check your email inbox</p>
            <p className="text-xs leading-relaxed text-slate-600">
              Open the password reset link sent by Firebase Authentication to set a new password directly. If your link expired, request a fresh one below.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <Link
            to="/forgot-password"
            className="flex w-full items-center justify-center rounded-md bg-electric-400 px-4 py-2.5 text-sm font-semibold text-midnight-950 transition-colors hover:bg-electric-500"
          >
            Request a new reset link
          </Link>
          <Link
            to="/login"
            className="flex w-full items-center justify-center rounded-md border border-porcelain-300 bg-white px-4 py-2.5 text-sm font-medium text-midnight-950 transition-colors hover:bg-porcelain-50"
          >
            Return to sign in
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
