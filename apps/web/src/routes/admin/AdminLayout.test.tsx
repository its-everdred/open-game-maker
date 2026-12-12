import { act, render, screen } from '@testing-library/react';
import { destroy, init } from '@noriginmedia/norigin-spatial-navigation';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';

import { startGamepadPoller } from '../../lib/input';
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

it('moves controller focus into Admin tools and activates the focused link', () => {
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<AdminLayout />} />
        <Route path="/admin/mail" element={<h1>Outbox</h1>} />
      </Routes>
    </MemoryRouter>,
  );

  let frame: FrameRequestCallback;
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = { index: 0, axes: [0, 0], buttons };
  vi.stubGlobal('navigator', { getGamepads: () => [pad] });
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  init({ shouldFocusDOMNode: true });
  const stop = startGamepadPoller();

  try {
    buttons[13]!.pressed = true;
    act(() => frame(0));
    expect(screen.getByRole('link', { name: 'All agents' })).toHaveFocus();

    act(() => frame(410));
    expect(screen.getByRole('link', { name: 'Mail, 2 unopened' })).toHaveFocus();

    buttons[13]!.pressed = false;
    buttons[0]!.pressed = true;
    act(() => frame(420));
    expect(screen.getByRole('heading', { name: 'Outbox' })).toBeVisible();
  } finally {
    stop();
    destroy();
    vi.unstubAllGlobals();
  }
});
