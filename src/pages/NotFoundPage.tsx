import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function NotFoundPage() {
  const { user } = useAuth();
  const home = !user
    ? '/login'
    : user.role === 'ADMINISTRATOR'
      ? '/admin/dashboard'
      : '/dashboard';

  return (
    <div className="flex min-h-screen items-center justify-center bg-porcelain-50 px-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-sm font-semibold text-violet-700">404</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-slate-900">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you are looking for does not exist or may have been moved.
        </p>
        <Link
          to={home}
          className="mt-6 inline-flex rounded-md bg-electric-400 px-5 py-2.5 text-sm font-semibold text-midnight-950 hover:bg-electric-500"
        >
          Return to ServiceDesk
        </Link>
      </div>
    </div>
  );
}
