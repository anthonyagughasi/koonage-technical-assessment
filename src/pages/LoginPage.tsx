import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, ArrowDown, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ApiError } from '../services/api';
import type { UserRole } from '../types';

const HERO_IMAGE = '/src/assets/images/koonage_auth_panel_1797676434420.jpg';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const registerSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Full name must be at least 2 characters.'),
    email: z.string().trim().email('Please enter a valid email address.'),
    company: z.string().trim().max(120).optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Za-z]/, 'Include at least one letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirm_password: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: 'Passwords do not match.',
    path: ['confirm_password'],
  });

type LoginFormValues = z.infer<typeof loginSchema>;
type RegisterFormValues = z.infer<typeof registerSchema>;

export function LoginPage() {
  const { login, register: registerAccount, enterDemo } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [authTab, setAuthTab] = useState<'signin' | 'register'>('signin');
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<UserRole | null>(null);

  const loginForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: '',
      email: '',
      company: '',
      password: '',
      confirm_password: '',
    },
  });

  const handleLaunchDemo = async (role: UserRole) => {
    setServerError(null);
    setDemoLoadingRole(role);
    try {
      await enterDemo(role);
      showToast(
        role === 'ADMINISTRATOR'
          ? 'Exploring the operations desk in demo mode'
          : 'Exploring the client portal in demo mode',
        'info'
      );
      navigate(role === 'ADMINISTRATOR' ? '/admin/dashboard' : '/dashboard', {
        replace: true,
      });
    } catch (err) {
      setServerError(
        err instanceof ApiError
          ? err.message
          : 'Demo mode is unavailable right now.'
      );
    } finally {
      setDemoLoadingRole(null);
    }
  };

  const onLoginSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      showToast(`Welcome back, ${user.full_name}`, 'success');
      const fromPath = (location.state as { from?: { pathname?: string } } | null)
        ?.from?.pathname;
      if (fromPath && !['/login', '/register'].includes(fromPath)) {
        navigate(fromPath, { replace: true });
      } else {
        navigate(
          user.role === 'ADMINISTRATOR' ? '/admin/dashboard' : '/dashboard',
          { replace: true }
        );
      }
    } catch (err) {
      setServerError(
        err instanceof ApiError
          ? err.message
          : 'Unable to sign in. Please try again.'
      );
    }
  };

  const onRegisterSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      await registerAccount({
        full_name: values.full_name,
        email: values.email,
        company: values.company || '',
        password: values.password,
      });
      showToast('Account created. Welcome to Koonage ServiceDesk.', 'success');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        for (const detail of err.errors) {
          if (
            detail.field === 'full_name' ||
            detail.field === 'email' ||
            detail.field === 'company' ||
            detail.field === 'password'
          ) {
            registerForm.setError(detail.field, { message: detail.message });
          }
        }
        setServerError(err.message);
      } else {
        setServerError('Unable to create your account. Please try again.');
      }
    }
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-porcelain-50 text-midnight-950">
      {/* Three-zone minimal header */}
      <header className="sticky top-0 z-30 border-b border-porcelain-200 bg-porcelain-50/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <Link
            to="/login"
            className="whitespace-nowrap shrink-0 font-display text-lg font-semibold tracking-tight text-midnight-950"
          >
            Koonage ServiceDesk
          </Link>

          <nav
            aria-label="Page sections"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex"
          >
            <button
              type="button"
              onClick={() => scrollToSection('overview')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-midnight-950"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('capabilities')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-midnight-950"
            >
              Capabilities
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('preview')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-midnight-950"
            >
              Demo
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('access')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-midnight-950"
            >
              Sign in
            </button>
          </nav>

          <button
            type="button"
            disabled={demoLoadingRole !== null}
            onClick={() => handleLaunchDemo('ADMINISTRATOR')}
            className="whitespace-nowrap shrink-0 rounded-md bg-electric-400 px-4 py-2 text-xs font-bold text-midnight-950 transition-colors hover:bg-electric-500 disabled:opacity-60"
          >
            {demoLoadingRole === 'ADMINISTRATOR' ? 'Opening...' : 'Launch Demo'}
          </button>
        </div>
      </header>

      {/* Editorial Hero Split */}
      <section
        id="overview"
        className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-10 px-6 pb-16 pt-12 lg:grid-cols-12 lg:gap-12 lg:pb-24 lg:pt-16"
      >
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="text-xs font-semibold tracking-wide text-violet-700">
            Service Request Governance
          </p>

          <h1 className="mt-4 text-balance font-display text-4xl font-medium leading-[1.12] tracking-tight text-midnight-950 sm:text-5xl lg:text-[54px]">
            Every request accounted for. From first note to final sign-off.
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600">
            Koonage ServiceDesk replaces scattered inbox threads with one disciplined desk—giving clients a quiet space to track open work, and giving operators clear queues, private internal notes, and an unbroken history of every handover.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <button
              type="button"
              disabled={demoLoadingRole !== null}
              onClick={() => handleLaunchDemo('ADMINISTRATOR')}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-electric-400 px-6 py-3 text-sm font-bold text-midnight-950 transition-colors hover:bg-electric-500 disabled:opacity-60"
            >
              {demoLoadingRole === 'ADMINISTRATOR'
                ? 'Opening Demo...'
                : 'Explore Live Demo'}
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => scrollToSection('access')}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-porcelain-300 bg-white px-5 py-3 text-sm font-semibold text-midnight-950 transition-colors hover:border-midnight-700 hover:bg-porcelain-100/60"
            >
              Sign in or register
              <ArrowDown className="h-4 w-4 text-slate-500" />
            </button>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-porcelain-200 pt-6 text-xs text-slate-600">
            <span>Role-isolated portals</span>
            <span aria-hidden="true">·</span>
            <span>Enforced status stages</span>
            <span aria-hidden="true">·</span>
            <span>Private internal commentary</span>
            <span aria-hidden="true">·</span>
            <span>Live backlog reporting</span>
          </div>
        </div>

        <div className="relative min-h-[320px] overflow-hidden rounded-lg bg-midnight-950 lg:col-span-5 lg:min-h-[460px]">
          <img
            src={HERO_IMAGE}
            alt="Minimalist architectural glass atrium representing structured operations"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-85 lg:absolute lg:inset-0"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-midnight-950/90 via-midnight-900/25 to-transparent"
          />
          <div className="absolute bottom-0 left-0 right-0 p-7 text-porcelain-50">
            <p className="font-mono text-[11px] font-medium tabular-nums text-electric-300">
              KNG-2026-0001 · In Progress
            </p>
            <p className="mt-1.5 font-display text-lg font-medium leading-snug">
              Built for teams where accountability matters more than noise.
            </p>
          </div>
        </div>
      </section>

      {/* What You Get — clean typographic columns */}
      <section
        id="capabilities"
        className="border-y border-porcelain-200 bg-white py-20"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wide text-violet-700">
              What You Get
            </p>
            <h2 className="mt-2 text-balance font-display text-3xl font-medium tracking-tight text-midnight-950">
              Designed for both sides of the service counter.
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-8">
            <div className="md:border-r md:border-porcelain-200 md:pr-8">
              <p className="font-mono text-xs font-medium text-violet-700">01</p>
              <h3 className="mt-3 font-display text-xl font-medium text-midnight-950">
                Separate Portals, Firm Boundaries
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Customers submit issues, follow status changes, and reply strictly inside their own threads. Internal operator notes remain sealed from client view at the database level.
              </p>
            </div>

            <div className="md:border-r md:border-porcelain-200 md:pr-8">
              <p className="font-mono text-xs font-medium text-violet-700">02</p>
              <h3 className="mt-3 font-display text-xl font-medium text-midnight-950">
                Guarded Status Handovers
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Requests progress through verified stages from Open to Closed. Closed records cannot slip back without an explicit reopen reason stamped permanently into the audit timeline.
              </p>
            </div>

            <div>
              <p className="font-mono text-xs font-medium text-violet-700">03</p>
              <h3 className="mt-3 font-display text-xl font-medium text-midnight-950">
                Grounded Queue Visibility
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Inspect live unassigned queues, priority pressure, and 14-day resolution trends drawn straight from persisted records—paired with combined search, filters, and pagination.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Demo Band */}
      <section id="preview" className="bg-midnight-950 py-16 text-porcelain-50">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-semibold tracking-wide text-violet-300">
              No Sign-In Required
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-porcelain-50">
              Walk the workspace before creating an account.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Open a live demo populated with realistic service requests, transition trails, internal notes, and analytics—and switch perspectives anytime inside the workspace.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
            <button
              type="button"
              disabled={demoLoadingRole !== null}
              onClick={() => handleLaunchDemo('ADMINISTRATOR')}
              className="whitespace-nowrap rounded-md bg-electric-400 px-5 py-3 text-sm font-bold text-midnight-950 transition-colors hover:bg-electric-500 disabled:opacity-60"
            >
              {demoLoadingRole === 'ADMINISTRATOR'
                ? 'Opening...'
                : 'Preview Operations Desk'}
            </button>
            <button
              type="button"
              disabled={demoLoadingRole !== null}
              onClick={() => handleLaunchDemo('CUSTOMER')}
              className="whitespace-nowrap rounded-md border border-midnight-700 bg-midnight-900 px-5 py-3 text-sm font-semibold text-porcelain-50 transition-colors hover:border-violet-400 hover:bg-midnight-800 disabled:opacity-60"
            >
              {demoLoadingRole === 'CUSTOMER'
                ? 'Opening...'
                : 'Preview Client Portal'}
            </button>
          </div>
        </div>
      </section>

      {/* Sign In / Create Account section pushed gracefully below */}
      <section id="access" className="py-20">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-12 px-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-wide text-violet-700">
              Account Access
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-midnight-950">
              Step into your workspace.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Sign in to manage active service requests, or register a new customer account to raise tickets directly with the Koonage operations team.
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="mx-auto max-w-lg rounded-lg border border-porcelain-200 bg-white p-6 sm:p-8">
              {/* Interactive Sign in / Create account segmented switcher */}
              <div className="mb-6 grid grid-cols-2 gap-1 rounded-md bg-porcelain-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signin');
                    setServerError(null);
                  }}
                  className={`rounded py-2 text-xs font-semibold transition-colors ${
                    authTab === 'signin'
                      ? 'bg-midnight-950 text-porcelain-50 shadow-sm'
                      : 'text-slate-600 hover:text-midnight-950'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('register');
                    setServerError(null);
                  }}
                  className={`rounded py-2 text-xs font-semibold transition-colors ${
                    authTab === 'register'
                      ? 'bg-midnight-950 text-porcelain-50 shadow-sm'
                      : 'text-slate-600 hover:text-midnight-950'
                  }`}
                >
                  Create account
                </button>
              </div>

              {serverError && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{serverError}</span>
                </div>
              )}

              {authTab === 'signin' ? (
                <form
                  onSubmit={loginForm.handleSubmit(onLoginSubmit)}
                  noValidate
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-sm font-medium text-midnight-950"
                    >
                      Email address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      {...loginForm.register('email')}
                      placeholder="name@company.com"
                      className="mt-1.5 block w-full rounded-md border border-porcelain-300 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                    />
                    {loginForm.formState.errors.email && (
                      <p className="mt-1 text-xs text-red-600">
                        {loginForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-password"
                        className="block text-sm font-medium text-midnight-950"
                      >
                        Password
                      </label>
                      <Link
                        to="/forgot-password"
                        className="text-xs font-medium text-violet-700 hover:text-violet-800"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        {...loginForm.register('password')}
                        placeholder="Enter your password"
                        className="block w-full rounded-md border border-porcelain-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-midnight-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-midnight-950"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {loginForm.formState.errors.password && (
                      <p className="mt-1 text-xs text-red-600">
                        {loginForm.formState.errors.password.message}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loginForm.formState.isSubmitting}
                    className="mt-2 flex w-full items-center justify-center rounded-md bg-electric-400 px-4 py-2.5 text-sm font-bold text-midnight-950 transition-colors hover:bg-electric-500 focus:outline-none focus:ring-2 focus:ring-violet-600/30 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loginForm.formState.isSubmitting ? 'Signing in...' : 'Sign in'}
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={registerForm.handleSubmit(onRegisterSubmit)}
                  noValidate
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="entry-reg-name"
                      className="block text-sm font-medium text-midnight-950"
                    >
                      Full name
                    </label>
                    <input
                      id="entry-reg-name"
                      type="text"
                      autoComplete="name"
                      {...registerForm.register('full_name')}
                      placeholder="Alex Morgan"
                      className="mt-1.5 block w-full rounded-md border border-porcelain-300 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                    />
                    {registerForm.formState.errors.full_name && (
                      <p className="mt-1 text-xs text-red-600">
                        {registerForm.formState.errors.full_name.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="entry-reg-email"
                      className="block text-sm font-medium text-midnight-950"
                    >
                      Work email
                    </label>
                    <input
                      id="entry-reg-email"
                      type="email"
                      autoComplete="email"
                      {...registerForm.register('email')}
                      placeholder="alex@company.com"
                      className="mt-1.5 block w-full rounded-md border border-porcelain-300 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                    />
                    {registerForm.formState.errors.email && (
                      <p className="mt-1 text-xs text-red-600">
                        {registerForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="entry-reg-company"
                      className="block text-sm font-medium text-midnight-950"
                    >
                      Organization{' '}
                      <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="entry-reg-company"
                      type="text"
                      autoComplete="organization"
                      {...registerForm.register('company')}
                      placeholder="Company name"
                      className="mt-1.5 block w-full rounded-md border border-porcelain-300 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="entry-reg-password"
                        className="block text-sm font-medium text-midnight-950"
                      >
                        Password
                      </label>
                      <input
                        id="entry-reg-password"
                        type="password"
                        autoComplete="new-password"
                        {...registerForm.register('password')}
                        placeholder="Min. 8 characters"
                        className="mt-1.5 block w-full rounded-md border border-porcelain-300 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                      />
                      {registerForm.formState.errors.password && (
                        <p className="mt-1 text-xs text-red-600">
                          {registerForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="entry-reg-confirm"
                        className="block text-sm font-medium text-midnight-950"
                      >
                        Confirm password
                      </label>
                      <input
                        id="entry-reg-confirm"
                        type="password"
                        autoComplete="new-password"
                        {...registerForm.register('confirm_password')}
                        placeholder="Repeat password"
                        className="mt-1.5 block w-full rounded-md border border-porcelain-300 bg-white px-3.5 py-2.5 text-sm text-midnight-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none focus:ring-2 focus:ring-violet-600/20"
                      />
                      {registerForm.formState.errors.confirm_password && (
                        <p className="mt-1 text-xs text-red-600">
                          {registerForm.formState.errors.confirm_password.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={registerForm.formState.isSubmitting}
                    className="mt-2 flex w-full items-center justify-center rounded-md bg-electric-400 px-4 py-2.5 text-sm font-bold text-midnight-950 transition-colors hover:bg-electric-500 focus:outline-none focus:ring-2 focus:ring-violet-600/30 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {registerForm.formState.isSubmitting
                      ? 'Creating account...'
                      : 'Create customer account'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet minimal footer */}
      <footer className="border-t border-porcelain-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 text-xs text-slate-500 sm:flex-row">
          <span className="font-display text-sm font-medium text-midnight-950">
            Koonage ServiceDesk
          </span>
          <div className="flex items-center gap-6">
            <Link to="/forgot-password" className="hover:text-violet-700">
              Password Recovery
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
