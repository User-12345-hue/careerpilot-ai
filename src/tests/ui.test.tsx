// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { LoginPage, RegisterPage } from '../pages/AuthPages';

// Mock fetch cleanly so auth restoration check resolves without unhandled rejections
vi.stubGlobal(
  'fetch',
  vi.fn(() =>
    Promise.resolve({
      ok: false,
      status: 401,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: () => Promise.resolve(JSON.stringify({ error: 'No session' })),
    } as any),
  ),
);

function wrap(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('CareerPilot AI Frontend Components', () => {
  it('renders login form and validates empty submission', async () => {
    wrap(<LoginPage />);
    expect(screen.getByText('Sign in to CareerPilot AI')).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: 'Sign In' });
    fireEvent.click(submitBtn);
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
  });

  it('toggles recruiter company inputs when Recruiter role is selected on RegisterPage', async () => {
    wrap(<RegisterPage />);
    expect(screen.queryByPlaceholderText('Acme Engineering')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recruiter' }));
    expect(await screen.findByPlaceholderText('Acme Engineering')).toBeInTheDocument();
  });
});
