import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsResources } from './SettingsResources';

vi.mock('../../features/energy/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../features/energy/api')>()),
  useEnergy: () => ({
    data: {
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

// #2423: the row link carries the library row recipe.
it('is a GlassRow link', () => {
  row();
  expect(screen.getByRole('link')).toHaveClass('ogm-glass-row', 'settings-row');
});
