import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { AdminLayout } from './AdminLayout';
import { route } from './route';

vi.mock('./api', () => ({
  useAdminMe: () => ({
    isPending: false,
    isError: false,
    data: { platformRole: 'admin', capability: 'creator', user: { email: 'admin@example.test' } },
  }),
  useAllowedUsers: () => ({
    data: {
      users: [{ email: 'admin@example.test', name: 'Admin', role: 'admin', lastSignInAt: '2026-12-12T00:00:00Z' }],
    },
  }),
  useAdminBudget: () => ({}),
}));
vi.mock('./test-state', () => ({ registerAdminTestApi: () => undefined }));

afterEach(cleanup);

it('shows sign-in again when an admin action needs fresh proof', () => {
  render(
    <MemoryRouter initialEntries={['/admin/users']}>
      <AdminLayout />
    </MemoryRouter>,
  );
  act(() => window.dispatchEvent(new Event('ogm:fresh-sign-in-required')));
  expect(screen.getByText('Sign in again')).toBeTruthy();
});

it('restores People when navigating back from a compact invite', async () => {
  const router = createMemoryRouter([route], { initialEntries: ['/admin'] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );

  expect(screen.getByRole('list', { name: 'Members' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Invite user' }));
  expect(await screen.findByRole('heading', { name: 'Invite' })).toBeVisible();
  await act(() => router.navigate(-1));

  expect(screen.getByRole('heading', { name: 'Admin' })).toBeVisible();
  expect(screen.getByRole('list', { name: 'Members' })).toBeVisible();
  expect(screen.queryByRole('textbox', { name: 'Email' })).not.toBeInTheDocument();
});
