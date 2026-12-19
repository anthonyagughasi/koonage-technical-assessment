// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PriorityText, StatusText } from '../src/components/StatusLabel';
import { EmptyState } from '../src/components/EmptyState';
import { Pagination } from '../src/components/Pagination';
import { AuthProvider } from '../src/contexts/AuthContext';
import { ToastProvider } from '../src/contexts/ToastContext';
import { LoginPage } from '../src/pages/LoginPage';
import { RegisterPage } from '../src/pages/RegisterPage';
import { authApi } from '../src/services/api';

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
              <Route path="/dashboard" element={<div>Customer Dashboard View</div>} />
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
});

describe('Account Creation Flow', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('submits the Create Account tab on LoginPage and navigates to dashboard', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        return new Response(JSON.stringify({ success: false, message: 'Not signed in', errors: [] }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/register')) {
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Account created successfully.',
            data: {
              user: {
                id: 'u-1',
                full_name: 'Jordan Lee',
                email: 'jordan@company.com',
                role: 'CUSTOMER',
                company: 'Acme',
                phone: '',
                avatar_url: null,
                is_active: 1,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
              token: 'tok-123',
              expires_at: new Date(Date.now() + 3600_000).toISOString(),
            },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    });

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

    const regCall = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/auth/register'));
    expect(regCall).toBeTruthy();
    const sentBody = JSON.parse(String(regCall?.[1]?.body));
    expect(sentBody).toEqual({
      full_name: 'Jordan Lee',
      email: 'jordan@company.com',
      company: 'Acme',
      password: 'Password123',
    });
  });

  it('surfaces clear error messages when registration hits a non-JSON 502/405 or network error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html>502 Bad Gateway</html>', { status: 502 })
    );
    await expect(
      authApi.register({
        full_name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
      })
    ).rejects.toThrow(/temporarily unavailable/i);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<html>Method Not Allowed</html>', { status: 405 })
    );
    await expect(
      authApi.register({
        full_name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
      })
    ).rejects.toThrow(/HTTP 405/i);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('<!doctype html><html></html>', { status: 200 })
    );
    await expect(
      authApi.register({
        full_name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
      })
    ).rejects.toThrow(/unexpected response/i);

    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(
      authApi.register({
        full_name: 'Test User',
        email: 'test@example.com',
        password: 'Password123',
      })
    ).rejects.toThrow(/Unable to reach the server/i);
  });

  it('displays conflict message when RegisterPage receives HTTP 409', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/me')) {
        return new Response(JSON.stringify({ success: false, message: 'Not signed in', errors: [] }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({
          success: false,
          message: 'An account with this email address already exists.',
          errors: [],
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } }
      );
    });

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
});
