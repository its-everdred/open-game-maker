import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { loadSettings } from '../../features/editor/hud/settings';
import { SettingsScreen } from './SettingsScreen';

vi.mock('./SettingsAccount', () => ({ SettingsAccount: () => null }));
vi.mock('./SettingsResources', () => ({ SettingsResources: () => null }));
vi.mock('./SettingsActivity', () => ({ SettingsActivity: () => null }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const open = () =>
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <SettingsScreen />
    </MemoryRouter>,
  );
const textSize = () => screen.getByRole('slider', { name: 'Text size' });

it('shows mirrored button-side icons and persists the selected side for the game host', () => {
  const changed = vi.fn();
  window.addEventListener('ogm:player-settings', changed);
  open();
  const left = screen.getByRole('button', { name: 'Left' });
  const right = screen.getByRole('button', { name: 'Right' });
  expect(left.querySelector('circle')).toHaveAttribute('cx', '7.5');
  expect(right.querySelector('circle')).toHaveAttribute('cx', '16.5');
  expect(left.textContent).toBe('');
  expect(right.textContent).toBe('');
  fireEvent.change(textSize(), { target: { value: '1.4' } });
  fireEvent.click(left);
  expect(left).toHaveAttribute('aria-pressed', 'true');
  expect(right).toHaveAttribute('aria-pressed', 'false');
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
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.queryByText(/music|effects|talk live|read replies|credits/i)).toBeNull();
});

it('builds its rows and Sign out from the UI library (core #2423)', () => {
  open();
  expect(screen.getByRole('button', { name: 'Sign out' })).toHaveClass('ogm-glass-row', 'ogm-glass-menu-item');
  expect(screen.getByRole('group', { name: 'Touch buttons side' }).closest('.settings-row')).toHaveClass(
    'ogm-glass-row',
  );
});
