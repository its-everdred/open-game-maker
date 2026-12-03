import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { AdminLayout } from './AdminLayout';

vi.mock('./api', () => ({
  useAdminMe: () => ({ isPending: false, isError: false, data: { platformRole: 'admin', capability: 'creator' } }),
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
