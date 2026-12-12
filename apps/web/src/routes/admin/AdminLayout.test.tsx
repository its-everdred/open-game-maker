import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { AdminLayout } from './AdminLayout';
import { adminRequest } from './api';
import { route } from './route';

vi.mock('./api', () => ({
  adminRequest: vi.fn(),
  useAdminMe: () => ({
    isPending: false,
    isError: false,
    data: { platformRole: 'admin', capability: 'creator', user: { email: 'admin@example.test' } },
  }),
  useAllowedUsers: () => ({
    data: {
      users: [
        { email: 'admin@example.test', name: 'Admin', role: 'admin', lastSignInAt: '2026-12-12T00:00:00Z' },
        { email: 'casey@example.test', name: 'Casey', role: 'maker', lastSignInAt: '2026-12-12T01:00:00Z' },
        { email: 'pending@example.test', role: 'player', lastSignInAt: null },
      ],
    },
  }),
  useAdminBudget: () => ({}),
}));
vi.mock('./test-state', () => ({ registerAdminTestApi: () => undefined }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAdmin(path = '/admin') {
  const router = createMemoryRouter([route], { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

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
  const router = renderAdmin();

  expect(screen.getByRole('list', { name: 'Members' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Invite user' }));
  expect(await screen.findByRole('heading', { name: 'Invite' })).toBeVisible();
  await act(() => router.navigate(-1));

  expect(screen.getByRole('heading', { name: 'Admin' })).toBeVisible();
  expect(screen.getByRole('list', { name: 'Members' })).toBeVisible();
  expect(screen.queryByRole('textbox', { name: 'Email' })).not.toBeInTheDocument();
});

it('keeps a failed People resend out of another member’s role dialog', async () => {
  let rejectResend!: (error: Error) => void;
  vi.mocked(adminRequest).mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        rejectResend = reject;
      }),
  );
  renderAdmin();

  const resend = within(screen.getByRole('list', { name: 'Invited' })).getByRole('button', { name: 'Resend' });
  fireEvent.click(resend);
  await waitFor(() => expect(resend).toBeDisabled());
  fireEvent.click(screen.getByRole('button', { name: 'Casey Maker' }));
  const sheet = screen.getByRole('dialog', { name: 'Casey' });
  const done = within(sheet).getByRole('button', { name: 'Done' });
  await act(async () => rejectResend(new Error('Mail unavailable')));

  await waitFor(() => expect(done).toBeEnabled());
  expect(within(sheet).queryByRole('alert')).not.toBeInTheDocument();
  fireEvent.keyDown(sheet, { key: 'Escape' });
  expect(screen.getByRole('alert')).toHaveTextContent('Invite to pending@example.test could not be sent. Try again.');
});

it('returns keyboard focus to the member after canceling removal', () => {
  renderAdmin();

  const member = screen.getByRole('button', { name: 'Casey Maker' });
  member.focus();
  fireEvent.click(member);
  const sheet = screen.getByRole('dialog', { name: 'Casey' });
  const remove = within(sheet).getByRole('button', { name: 'Remove user' });
  remove.focus();
  fireEvent.click(remove);

  const confirm = screen.getByRole('alertdialog', { name: 'Remove user?' });
  const cancel = within(confirm).getByRole('button', { name: 'Cancel' });
  expect(cancel).toHaveFocus();
  fireEvent.keyDown(cancel, { key: 'Escape' });
  expect(confirm).not.toBeInTheDocument();
  expect(member).toHaveFocus();
});

it('returns focus to the portrait invite after canceling removal across rotation', () => {
  const orientation = new EventTarget();
  let landscape = false;
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('orientation: landscape') && landscape,
    addEventListener: orientation.addEventListener.bind(orientation),
    removeEventListener: orientation.removeEventListener.bind(orientation),
  }));
  const rotate = (toLandscape: boolean) => {
    act(() => {
      landscape = toLandscape;
      orientation.dispatchEvent(new Event('change'));
    });
  };
  renderAdmin('/admin/users');

  fireEvent.click(screen.getByRole('button', { name: 'Invite user' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Email' }), { target: { value: 'new@example.test' } });
  rotate(true);
  const member = screen.getByRole('button', { name: 'Casey Maker' });
  member.focus();
  fireEvent.click(member);
  rotate(false);

  const sheet = screen.getByRole('dialog', { name: 'Casey' });
  const remove = within(sheet).getByRole('button', { name: 'Remove user' });
  remove.focus();
  fireEvent.click(remove);
  const confirm = screen.getByRole('alertdialog', { name: 'Remove user?' });
  const cancel = within(confirm).getByRole('button', { name: 'Cancel' });
  expect(cancel).toHaveFocus();
  expect(member).not.toBeInTheDocument();
  fireEvent.keyDown(cancel, { key: 'Escape' });

  expect(confirm).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue('new@example.test');
  expect(screen.getByRole('button', { name: 'Back' })).toHaveFocus();
});
