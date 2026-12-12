import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminMail } from './AdminMail';
import type { AdminMailMessage } from './types';

vi.mock('../../lib/api/session', () => ({
  useSession: () => ({ data: { user: { id: 'u1' }, session: { id: 's1' } } }),
}));

const message: AdminMailMessage = {
  id: 'm_1',
  to: 'maker@example.test',
  subject: 'Game invitation',
  text: 'You have been invited.\n\n<b>Plain text only.</b>',
  createdAt: '2026-12-11T17:42:00.000Z',
  openedAt: null,
};
const openedAt = '2026-12-12T17:15:00.000Z';
const alreadyOpened: AdminMailMessage = {
  ...message,
  id: 'm_2',
  subject: 'Sign-in link',
  to: 'player@example.test',
  openedAt,
};

function renderMail(path = '/admin/mail') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/mail" element={<AdminMail />} />
          <Route path="/admin/mail/:messageId" element={<AdminMail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('admin mail', () => {
  it('lists mail, filters through the API, reads a message and records it as opened', async () => {
    let row = { ...message };
    const fetchMail = vi.fn(async (path: string, init?: RequestInit) => {
      if (path === '/api/v1/admin/mail') return Response.json({ mail: [row, alreadyOpened] });
      if (path === '/api/v1/admin/mail?unopened=1') return Response.json({ mail: row.openedAt ? [] : [row] });
      if (path === '/api/v1/admin/mail/m_1/opened' && init?.method === 'POST') {
        row = { ...row, openedAt };
        return new Response(null, { status: 204 });
      }
      throw new Error('Unexpected mail request');
    });
    vi.stubGlobal('fetch', fetchMail);
    renderMail();

    const invitation = await screen.findByRole('button', { name: /Game invitation/ });
    expect(invitation).toHaveTextContent(message.to);
    expect(invitation.querySelector('time')).toHaveAttribute('datetime', message.createdAt);
    expect(within(invitation).getByRole('img', { name: 'Unopened' })).toBeVisible();
    expect(
      within(screen.getByRole('button', { name: /Sign-in link/ })).getByRole('img', { name: 'Opened' }),
    ).toBeVisible();
    expect(screen.getByRole('group', { name: 'Outbox' })).toHaveClass('ogm-menu-list');

    fireEvent.click(await screen.findByRole('button', { name: 'Unopened 1' }));
    expect(screen.queryByRole('button', { name: /Sign-in link/ })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /Game invitation/ }));
    expect(await screen.findByRole('heading', { name: 'Game invitation' })).toBeVisible();
    expect(screen.getByText(/<b>Plain text only\.<\/b>/)).toBeVisible();
    expect(screen.getByText('Not yet')).toBeVisible();
    expect(fetchMail).not.toHaveBeenCalledWith('/api/v1/admin/mail/m_1/opened', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('button', { name: 'Unopened 1' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(await screen.findByRole('button', { name: /Game invitation/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark opened' }));

    expect(await screen.findByText('No unopened mail.')).toBeVisible();
    expect(fetchMail).toHaveBeenCalledWith(
      '/api/v1/admin/mail?unopened=1',
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(fetchMail).toHaveBeenCalledWith(
      '/api/v1/admin/mail/m_1/opened',
      expect.objectContaining({ method: 'POST' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    const opened = await screen.findByRole('button', { name: /Game invitation/ });
    expect(within(opened).getByRole('img', { name: 'Opened' })).toBeVisible();
    fireEvent.click(opened);
    await screen.findByRole('heading', { name: 'Game invitation' });
    expect(screen.getByText('Opened').nextElementSibling?.querySelector('time')).toHaveAttribute('datetime', openedAt);
    expect(screen.queryByRole('button', { name: 'Mark opened' })).not.toBeInTheDocument();
  }, 20_000);

  it('keeps a message visible and allows another attempt when the mark request fails', async () => {
    const fetchMail = vi.fn(async (_path: string, init?: RequestInit) => {
      if (init?.method === 'POST') return Response.json({ error: 'unavailable' }, { status: 503 });
      return Response.json({ mail: [message] });
    });
    vi.stubGlobal('fetch', fetchMail);
    renderMail('/admin/mail/m_1');

    fireEvent.click(await screen.findByRole('button', { name: 'Mark opened' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not mark this message opened.');
    expect(screen.getByRole('heading', { name: 'Game invitation' })).toBeVisible();
    expect(screen.getByText('Not yet')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Mark opened' })).toBeEnabled();
  });
});
