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

const row = () =>
  render(
    <MemoryRouter>
      <SettingsResources />
    </MemoryRouter>,
  );

it('shows the tightest known reading and leaves an unknown one out', () => {
  row();
  expect(screen.getByRole('link')).toHaveAttribute('href', '/settings/energy');
  expect(screen.getByText('40% minerals')).toBeVisible();
  expect(screen.queryByText(/gas/)).toBeNull();
});

it('shows the shared interim job allowance when one is set', () => {
  quota.value = {
    newGames: { limit: 2, remaining: 1 },
    edits: { limit: 20, remaining: 18 },
    resetsAt: '2026-12-07T00:00:00Z',
  };
  row();
  expect(screen.getByText("50% of this week's jobs")).toBeVisible();
});
