import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { AdminLayout } from './AdminLayout';

vi.mock('./api', () => ({
  useAdminMe: () => ({ isPending: false, isError: false, data: { platformRole: 'admin', capability: 'creator' } }),
  useAdminUnopenedMailCount: () => ({ data: 2, isError: false }),
}));
vi.mock('./test-state', () => ({ registerAdminTestApi: () => undefined }));

it('shows sign-in again when an admin action needs fresh proof', () => {
  render(
    <MemoryRouter initialEntries={['/admin/users']}>
      <AdminLayout />
    </MemoryRouter>,
  );
  act(() => window.dispatchEvent(new Event('ogm:fresh-sign-in-required')));
  expect(screen.getByText('Sign in again')).toBeTruthy();
});

it('links to mail and repository imports below All agents', () => {
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <AdminLayout />
    </MemoryRouter>,
  );
  const tools = screen.getByRole('navigation', { name: 'Admin tools' });
  expect(Array.from(tools.querySelectorAll('a'), (link) => link.getAttribute('href'))).toEqual([
    '/admin/builds',
    '/admin/mail',
    '/admin/import',
  ]);
  expect(screen.getByRole('link', { name: 'Mail, 2 unopened' })).toBeVisible();
  expect(screen.getByRole('link', { name: 'Import a game' })).toBeVisible();
});
