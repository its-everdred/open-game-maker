import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { loadSettings } from '../../features/editor/hud/settings';
import { SettingsScreen } from './SettingsScreen';

vi.mock('./SettingsAccount', () => ({ SettingsAccount: () => null }));
vi.mock('./SettingsResources', () => ({ SettingsResources: () => null }));
vi.mock('./SettingsActivity', () => ({ SettingsActivity: () => null }));
const admin = vi.hoisted(() => ({ data: null as null | { platformRole: string }, attested: false }));
vi.mock('../admin/api', () => ({ useAdminMe: () => admin }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.ogmTheme;
  admin.data = null;
  admin.attested = false;
});

const open = () =>
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <SettingsScreen />
    </MemoryRouter>,
  );
const textSize = () => screen.getByRole('slider', { name: 'Text size' });

it('persists text size and button side for the game host', () => {
  const changed = vi.fn();
  window.addEventListener('ogm:player-settings', changed);
  open();
  fireEvent.change(textSize(), { target: { value: '1.4' } });
  fireEvent.click(screen.getByRole('button', { name: 'Left' }));
  expect(loadSettings()).toMatchObject({ textScale: 1.4, touchSide: 'left' });
  expect(changed).toHaveBeenCalled();
  window.removeEventListener('ogm:player-settings', changed);
});

it('preserves settings changed elsewhere when adjusting a control', () => {
  open();
  localStorage.setItem('ogm.settings', JSON.stringify({ ...loadSettings(), mute: true }));
  fireEvent.change(textSize(), { target: { value: '1.4' } });
  expect(loadSettings()).toMatchObject({ mute: true, textScale: 1.4 });
});

it('refreshes displayed controls when another tab changes settings', () => {
  open();
  localStorage.setItem('ogm.settings', JSON.stringify({ ...loadSettings(), textScale: 1.2 }));
  fireEvent(window, new StorageEvent('storage', { key: 'ogm.settings' }));
  expect(textSize()).toHaveValue('1.2');
});

// Sound belongs to the game, voice choices to the conversation, and credits to each game.
it('carries no sound, voice or credits settings', () => {
  open();
  expect(screen.getAllByRole('slider')).toHaveLength(1);
  expect(screen.getByRole('switch', { name: 'Light mode' })).toBeInTheDocument();
  expect(screen.queryByText(/music|effects|talk live|read replies|credits/i)).toBeNull();
});

it('shows the UI library only for an attested admin', () => {
  admin.data = { platformRole: 'admin' };
  const view = open();
  expect(screen.queryByRole('link', { name: 'UI library' })).toBeNull();
  admin.attested = true;
  view.rerender(
    <MemoryRouter initialEntries={['/settings']}>
      <SettingsScreen />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'UI library' })).toHaveAttribute('href', '/admin/ui');
});

it('switches and persists the app theme from settings', () => {
  open();
  fireEvent.click(screen.getByRole('switch', { name: 'Light mode' }));
  expect(document.documentElement.dataset.ogmTheme).toBe('light');
  expect(localStorage.getItem('ogm.theme')).toBe('light');
  fireEvent.click(screen.getByRole('button', { name: 'Prism' }));
  expect(document.documentElement.dataset.ogmTheme).toBe('prism');
  expect(localStorage.getItem('ogm.theme')).toBe('prism');
  const toggle = screen.getByRole('switch', { name: 'Light mode' });
  fireEvent.click(toggle);
  expect(document.documentElement.dataset.ogmTheme).toBe('dark');
  fireEvent.click(toggle);
  expect(document.documentElement.dataset.ogmTheme).toBe('prism');
});

it('builds its rows and Sign out from the UI library (core #2423)', () => {
  open();
  expect(screen.getByRole('button', { name: 'Sign out' })).toHaveClass('ogm-glass-row', 'ogm-glass-menu-item');
  expect(screen.getByRole('group', { name: 'Touch buttons side' }).closest('.settings-row')).toHaveClass(
    'ogm-glass-row',
  );
});
