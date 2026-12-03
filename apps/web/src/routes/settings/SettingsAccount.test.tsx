import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SettingsAccount } from './SettingsAccount';

vi.mock('../../lib/api/session', () => ({
  useSession: () => ({ data: { user: { name: 'Kim', email: 'kim@example.test' } } }),
}));
const account = vi.hoisted(() => ({ name: 'Kim' }));
vi.mock('../../lib/api/capability', () => ({
  useCapability: () => ({ data: { capability: 'creator', name: account.name } }),
}));
vi.mock('../../features/account/NameForm', () => ({ NameForm: () => <div>Name form</div> }));

it('shows the signed-in account and its real capability', () => {
  const view = render(<SettingsAccount />);
  expect(screen.getByText('Kim')).toBeVisible();
  expect(screen.getByText('Game maker · kim@example.test')).toBeVisible();
  expect(screen.getByText('Name form')).toBeVisible();
  account.name = 'Alex';
  view.rerender(<SettingsAccount />);
  expect(screen.getByText('Alex')).toBeVisible();
});
