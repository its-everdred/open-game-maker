import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

const access = vi.hoisted(() => ({ capability: 'player' as 'player' | 'creator', failed: false, attested: true }));
vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: { user: { id: 'user' } } }) }));
vi.mock('../admin/api', () => ({
  useAdminMe: () =>
    access.failed
      ? { data: undefined, isError: true }
      : { data: { user: { id: 'user' }, capability: access.capability }, isError: false, attested: access.attested },
}));
vi.mock('./NewGameScreen', () => ({ NewGameScreen: () => <p>Creation</p> }));

import { route } from './route';

function renderNew() {
  render(
    <MemoryRouter initialEntries={['/new']}>
      <Routes>
        <Route path="/new" element={route.element} />
        <Route path="/all" element={<p>Games</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('new game route', () => {
  it('redirects a player who follows a creation link', async () => {
    access.capability = 'player';
    access.failed = false;
    access.attested = true;
    renderNew();
    expect(await screen.findByText('Games')).toBeVisible();
    expect(screen.queryByText('Creation')).toBeNull();
  });

  it('opens creation for a game maker', () => {
    access.capability = 'creator';
    access.failed = false;
    access.attested = true;
    renderNew();
    expect(screen.getByText('Creation')).toBeVisible();
  });

  it('does not expose creation when the account lookup fails', () => {
    access.capability = 'creator';
    access.failed = true;
    renderNew();
    expect(screen.queryByText('Creation')).toBeNull();
    expect(screen.queryByText('Games')).toBeNull();
  });

  it('does not expose creation from an unverified cached role', () => {
    access.capability = 'creator';
    access.failed = false;
    access.attested = false;
    renderNew();
    expect(screen.queryByText('Creation')).toBeNull();
    expect(screen.queryByText('Games')).toBeNull();
  });
});
