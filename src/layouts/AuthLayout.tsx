import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

const AUTH_IMAGE = '/src/assets/images/koonage_auth_panel_1797676434420.jpg';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-porcelain-50 lg:grid-cols-12">
      {/* Left architectural brand panel */}
      <div className="relative hidden overflow-hidden bg-midnight-950 lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        <img
          src={AUTH_IMAGE}
          alt="Koonage architectural glass atrium"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-60"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-midnight-950/95 via-midnight-900/65 to-midnight-950/75"
        />

        <div className="relative z-10 p-10">
          <Link
            to="/login"
            className="font-display text-lg font-semibold tracking-tight text-porcelain-50"
          >
            Koonage ServiceDesk
          </Link>
        </div>

        <div className="relative z-10 p-10">
          <h2 className="text-balance font-display text-3xl font-medium leading-tight text-porcelain-50">
            Every request accounted for. From first note to final sign-off.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-violet-100/90">
            Clear ownership across client requests and operations queues, with enforced transitions and a lasting record of every decision.
          </p>
        </div>
      </div>

      {/* Right form column */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:col-span-7 lg:px-20">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Link
              to="/login"
              className="font-display text-lg font-semibold tracking-tight text-midnight-950"
            >
              Koonage ServiceDesk
            </Link>
          </div>

          <h1 className="font-display text-2xl font-semibold tracking-tight text-midnight-950">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>

          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
