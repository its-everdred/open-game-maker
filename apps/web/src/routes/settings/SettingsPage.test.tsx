import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it } from 'vitest';

import { SettingsPage } from './SettingsPage';

function mailPage(overlay?: ReactNode) {
  return (
    <MemoryRouter initialEntries={['/admin/mail/m_1']}>
      {overlay}
      <Routes>
        <Route
          path="/admin/mail/:messageId"
          element={
            <SettingsPage title="Message" back="/admin/mail" layout="admin-tool">
              <h2 tabIndex={-1}>Invitation</h2>
            </SettingsPage>
          }
        />
        <Route path="/admin/mail" element={<h1>Outbox</h1>} />
      </Routes>
    </MemoryRouter>
  );
}

it('uses the page Back action for the Escape key sent by the controller', () => {
  render(mailPage());
  const message = screen.getByRole('heading', { name: 'Invitation' });
  message.focus();
  fireEvent.keyDown(message, { key: 'Escape' });
  expect(screen.getByRole('heading', { name: 'Outbox' })).toBeVisible();
});

it('goes back when the closed Studio Menu button holds focus', () => {
  render(
    mailPage(
      <button aria-controls="studio-menu-panel" aria-expanded={false}>
        Menu
      </button>,
    ),
  );
  const menu = screen.getByRole('button', { name: 'Menu' });
  menu.focus();
  fireEvent.keyDown(menu, { key: 'Escape' });
  expect(screen.getByRole('heading', { name: 'Outbox' })).toBeVisible();
});

it.each([
  ['the studio menu', <span aria-controls="studio-menu-panel" aria-expanded="true" />],
  ['a dialog', <div role="dialog" aria-modal="true" />],
])('leaves Escape to %s while it is open', (_name, overlay) => {
  const { rerender } = render(mailPage(overlay));
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.getByRole('heading', { name: 'Invitation' })).toBeVisible();

  rerender(mailPage());
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.getByRole('heading', { name: 'Outbox' })).toBeVisible();
});
