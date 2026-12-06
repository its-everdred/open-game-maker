import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsResources } from './SettingsResources';

const quota = vi.hoisted(() => ({
  value: null as null | {
    newGames: { limit: number; remaining: number };
    edits: { limit: number; remaining: number };
    resetsAt: string;
  },
}));
vi.mock('../../features/energy/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../features/energy/api')>()),
  useEnergy: () => ({
    data: {
      weeklyJobs: quota.value ?? undefined,
      sources: [
        { id: 'claude:week', usedPercent: 25 },
        { id: 'codex:week', usedPercent: 60, basis: 'estimate' },
        { id: 'fal', usedPercent: null },
      ],
    },
  }),
}));

afterEach(() => {
  cleanup();
  quota.value = null;
});

it('links the tightest known Minerals reading and unknown Gas to resource details', () => {
  render(
    <MemoryRouter>
      <SettingsResources />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link')).toHaveAttribute('href', '/settings/energy');
  expect(screen.getByRole('progressbar', { name: 'Minerals remaining' })).toHaveAttribute('aria-valuenow', '40');
  expect(screen.getByText('Unknown')).toBeVisible();
  expect(screen.getByText('Estimate')).toBeVisible();
});

it('shows the shared interim job allowance on both cards', () => {
  quota.value = {
    newGames: { limit: 2, remaining: 1 },
    edits: { limit: 20, remaining: 18 },
    resetsAt: '2026-12-07T00:00:00Z',
  };
  render(
    <MemoryRouter>
      <SettingsResources />
    </MemoryRouter>,
  );
  expect(screen.getByRole('progressbar', { name: 'Shared interim job allowance (minerals)' })).toHaveAttribute(
    'aria-valuenow',
    '50',
  );
  expect(screen.getByRole('progressbar', { name: 'Shared interim job allowance (gas)' })).toHaveAttribute(
    'aria-valuenow',
    '50',
  );
  expect(screen.getAllByText('Shared interim job limit')).toHaveLength(2);
});
