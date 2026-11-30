import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsResources } from './SettingsResources';

vi.mock('../../features/energy/api', () => ({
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

afterEach(cleanup);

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
