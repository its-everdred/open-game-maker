import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Budgets } from './Budgets';
import { BuildsList } from './builds/BuildsList';
import { Invites } from './Invites';

// #2423: the admin screens' cards, fields, selects, buttons and confirmations come from the UI library.
const settings = {
  resetZone: 'UTC',
  unitLabel: 'credits',
  microUsdPerUnit: 1_000_000,
  platformCapMicroUsd: 5_000_000,
  slots: { new_game: 2, edit: 3 },
  hardCapMultiplier: 2,
};
vi.mock('./api', () => ({
  adminKeys: new Proxy({}, { get: () => () => ['admin'] }),
  invalidateAdmin: vi.fn(async () => undefined),
  adminRequest: vi.fn(async () => undefined),
  useAdminSettings: () => ({ isPending: false, isError: false, data: settings }),
  useAdminBudget: () => ({
    isPending: false,
    isError: false,
    data: {
      dayMicroUsd: 0,
      platformCapMicroUsd: 5_000_000,
      resetsAt: '2026-12-12T00:00:00.000Z',
      unitLabel: 'credits',
      microUsdPerUnit: 1_000_000,
      slots: { new_game: 2, edit: 3 },
      inUse: { new_game: 0, edit: 1 },
      queued: [],
      accounts: [
        { userId: 'u', email: 'kim@example.test', role: 'maker', dailyMicroUsd: 1_000_000, remainingMicroUsd: 0 },
      ],
    },
  }),
  useAllowedUsers: () => ({ isError: false, data: { users: [] } }),
  useInvites: () => ({
    isPending: false,
    isError: false,
    data: {
      invitations: [
        {
          id: 'i',
          kind: 'play',
          email: 'sam@example.test',
          expiresAt: '2099-01-01T00:00:00.000Z',
          acceptedAt: null,
          revokedAt: null,
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    },
  }),
  useAdminBuilds: () => ({
    isPending: false,
    isError: false,
    data: { builds: [], games: [{ id: 'g', title: 'Garden' }], accounts: [{ userId: 'u', email: 'kim@example.test' }] },
  }),
  useRollups: () => ({ isPending: false, isError: false, data: [] }),
}));
vi.mock('./GameplaySetting', () => ({ GameplaySetting: () => null }));

afterEach(() => {
  cleanup();
});

const show = (screenNode: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>{screenNode}</MemoryRouter>
    </QueryClientProvider>,
  );

const noScreenControls = (container: HTMLElement) => {
  for (const input of container.querySelectorAll('input')) expect(input).toHaveClass('ogm-glass-input');
  for (const select of container.querySelectorAll('select'))
    expect(select.parentElement).toHaveClass('ogm-glass-select');
  for (const button of container.querySelectorAll('button')) expect(button.className).toMatch(/ogm-glass-/);
  expect(container.querySelector('.admin-primary, .admin-secondary, .admin-danger')).toBeNull();
};

describe('admin screens on the UI library', () => {
  it('builds Budgets from library fields on a GlassPane and confirms in a GlassDialog', () => {
    const { container } = show(<Budgets />);
    expect(screen.getByLabelText('Reset zone').closest('.admin-card')).toHaveClass('ogm-glass-pane');
    expect(screen.getByLabelText('Creation slots')).toHaveClass('ogm-glass-input');
    expect(screen.getByLabelText('Daily allowance for kim@example.test')).toHaveClass('ogm-glass-input');
    noScreenControls(container);
    fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Save budget settings?' });
    expect(dialog).toHaveClass('ogm-glass-sheet', 'ogm-dialog', 'admin-dialog');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveClass('ogm-glass-button');
  });

  it('builds the Builds filters and roll-up window from GlassField and GlassSelect', () => {
    const { container } = show(<BuildsList />);
    expect(screen.getByLabelText('Game').parentElement).toHaveClass('ogm-glass-select');
    expect(screen.getByLabelText('Account').parentElement).toHaveClass('ogm-glass-select');
    expect(screen.getByRole('combobox', { name: 'Roll-up window' }).closest('.admin-rollups')).toHaveClass(
      'ogm-glass-pane',
    );
    noScreenControls(container);
  });

  it('revokes an invitation with a GlassButton', () => {
    const { container } = show(<Invites />);
    expect(screen.getByRole('button', { name: 'Revoke' })).toHaveClass('ogm-glass-button');
    noScreenControls(container);
  });
});
