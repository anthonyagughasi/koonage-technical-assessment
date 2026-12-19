// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PriorityText, StatusText } from '../src/components/StatusLabel';
import { EmptyState } from '../src/components/EmptyState';
import { Pagination } from '../src/components/Pagination';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { AuthProvider } from '../src/contexts/AuthContext';
import { ToastProvider } from '../src/contexts/ToastContext';
import { LoginPage } from '../src/pages/LoginPage';
import { RegisterPage } from '../src/pages/RegisterPage';
import { ForgotPasswordPage } from '../src/pages/ForgotPasswordPage';
import type { UserProfile } from '../src/types';

const mockRegister = vi.fn();
const mockLogin = vi.fn();
const mockLoginWithGoogle = vi.fn();
const mockLogout = vi.fn();
const mockForgotPassword = vi.fn();
const mockEnsureUserProfile = vi.fn();

vi.mock('../src/lib/firebase', () => ({
  auth: { currentUser: null },
  db: {},
  googleProvider: {},
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (user: null) => void) => {
    cb(null);
    return () => {};
  },
}));

vi.mock('../src/services/api', () => {
  class ApiError extends Error {
    public readonly status: number;
    public readonly errors: Array<{ field?: string; message: string }>;
    constructor(
      status: number,
      message: string,
      errors: Array<{ field?: string; message: string }> = []
    ) {
      super(message);
      this.status = status;
      this.errors = errors;
    }
  }

  return {
    ApiError,
    ensureUserProfile: (...args: unknown[]) => mockEnsureUserProfile(...args),
    authApi: {
      register: (...args: unknown[]) => mockRegister(...args),
      login: (...args: unknown[]) => mockLogin(...args),
      loginWithGoogle: (...args: unknown[]) => mockLoginWithGoogle(...args),
      logout: (...args: unknown[]) => mockLogout(...args),
      forgotPassword: (...args: unknown[]) => mockForgotPassword(...args),
    },
  };
});

import { ApiError } from '../src/services/api';

function makeUser(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'uid-customer-1',
    full_name: 'Jordan Lee',
    email: 'jordan@company.com',
    role: 'CUSTOMER',
    company: 'Acme',
    phone: '',
    avatar_url: null,
    is_active: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    ...overrides,
  };
}

function renderWithProviders(initialEntry: string) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialEntry]}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/dashboard" element={<div>Customer Dashboard View</div>} />
              <Route path="/admin/dashboard" element={<div>Admin Dashboard View</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('UI Components', () => {
  it('renders readable semantic status and priority labels', () => {
    render(
      <div>
        <StatusText status="IN_PROGRESS" />
        <PriorityText priority="URGENT" />
      </div>
    );
    expect(screen.getByText('In Progress')).toBeInTheDocument();
    expect(screen.getByText('Urgent')).toBeInTheDocument();
  });

  it('renders EmptyState title and description', () => {
    render(
      <EmptyState
        title="No matching requests"
        description="Adjust filters to see more results."
      />
    );
    expect(screen.getByText('No matching requests')).toBeInTheDocument();
    expect(screen.getByText('Adjust filters to see more results.')).toBeInTheDocument();
  });

  it('disables Previous button on page 1 and enables Next when has_next is true', () => {
    render(
      <Pagination
        pagination={{
          page: 1,
          page_size: 10,
          total: 24,
          total_pages: 3,
          has_prev: false,
          has_next: true,
        }}
        onPageChange={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: /Previous/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Next/i })).toBeEnabled();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
  });

  it('formats structured Firestore permission errors inside ErrorBoundary', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ThrowingChild = () => {
      throw new Error(
        JSON.stringify({
          error: 'Missing or insufficient permissions.',
          operationType: 'list',
          path: 'serviceRequests',
        })
      );
    };

    render(
      <ErrorBoundary>
        <ThrowingChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('Unable to display this screen')).toBeInTheDocument();
    expect(screen.getByText(/Access denied \(list on serviceRequests\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reload application/i })).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('Firebase Authentication Flows', () => {
  beforeEach(() => {
    mockRegister.mockReset();
    mockLogin.mockReset();
    mockLoginWithGoogle.mockReset();
    mockLogout.mockReset();
    mockForgotPassword.mockReset();
    mockEnsureUserProfile.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('removes legacy demo mode, evaluation accounts, and API reference copy from LoginPage', () => {
    renderWithProviders('/login');
    expect(screen.queryByText(/Launch Demo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Evaluation accounts/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/API Reference/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Operator access/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();
  });

  it('submits the Create Account tab on LoginPage and navigates to customer dashboard', async () => {
    mockRegister.mockResolvedValueOnce({ user: makeUser() });

    renderWithProviders('/login');

    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Jordan Lee' } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'jordan@company.com' } });
    fireEvent.change(screen.getByLabelText(/Organization/i), { target: { value: 'Acme' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create customer account' }));

    await waitFor(() => {
      expect(screen.getByText('Customer Dashboard View')).toBeInTheDocument();
    });

    expect(mockRegister).toHaveBeenCalledWith({
      full_name: 'Jordan Lee',
      email: 'jordan@company.com',
      company: 'Acme',
      password: 'Password123',
    });
  });

  it('signs in with Google and routes administrators to /admin/dashboard', async () => {
    mockLoginWithGoogle.mockResolvedValueOnce({
      user: makeUser({ id: 'uid-admin', role: 'ADMINISTRATOR', full_name: 'Admin User' }),
    });

    renderWithProviders('/login');
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/i }));

    await waitFor(() => {
      expect(screen.getByText('Admin Dashboard View')).toBeInTheDocument();
    });
    expect(mockLoginWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('displays conflict message when RegisterPage receives duplicate email error', async () => {
    mockRegister.mockRejectedValueOnce(
      new ApiError(409, 'An account with this email address already exists.', [
        { field: 'email', message: 'This email address is already registered.' },
      ])
    );

    renderWithProviders('/register');

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Existing User' } });
    fireEvent.change(screen.getByLabelText('Work email'), { target: { value: 'existing@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    await waitFor(() => {
      expect(
        screen.getByText('An account with this email address already exists.')
      ).toBeInTheDocument();
    });
  });

  it('sends password reset email via Firebase without local reset token preview', async () => {
    mockForgotPassword.mockResolvedValueOnce({ sent: true });

    renderWithProviders('/forgot-password');

    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'member@company.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset instructions' }));

    await waitFor(() => {
      expect(screen.getByText('Reset email sent')).toBeInTheDocument();
    });
    expect(screen.queryByText(/Local reset link preview/i)).not.toBeInTheDocument();
    expect(mockForgotPassword).toHaveBeenCalledWith('member@company.com');
  });
});
