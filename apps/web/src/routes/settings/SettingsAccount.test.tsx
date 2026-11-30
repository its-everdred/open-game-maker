import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SettingsAccount } from './SettingsAccount';

vi.mock('../../lib/api/session', () => ({
  useSession: () => ({ data: { user: { name: 'Kim', email: 'kim@example.test' } } }),
}));
vi.mock('../../lib/api/capability', () => ({ useCapability: () => ({ data: { capability: 'creator' } }) }));

it('shows the signed-in account and its real capability', () => {
  render(<SettingsAccount />);
  expect(screen.getByText('Kim')).toBeVisible();
  expect(screen.getByText('Game maker · kim@example.test')).toBeVisible();
});
