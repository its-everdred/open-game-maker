import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { loadSettings } from '../../features/editor/hud/settings';
import { SettingsScreen } from './SettingsScreen';

vi.mock('./SettingsAccount', () => ({ SettingsAccount: () => null }));
vi.mock('./SettingsResources', () => ({ SettingsResources: () => null }));
vi.mock('./SettingsActivity', () => ({ SettingsActivity: () => null }));
const controller = vi.hoisted(() => ({ seen: false, listeners: new Set<() => void>() }));
vi.mock('../../lib/input/gamepad', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/input/gamepad')>()),
  hasSeenGamepad: () => controller.seen,
  onFrame: (listener: () => void) => {
    controller.listeners.add(listener);
    return () => controller.listeners.delete(listener);
  },
}));

afterEach(() => {
  cleanup();
  controller.seen = false;
  localStorage.clear();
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

it('persists Hide, disables touch-side edits and restores the saved side with Auto', () => {
  const first = open();
  const mode = () => within(screen.getByRole('group', { name: 'On-screen controls' }));
  const side = () => within(screen.getByRole('group', { name: 'Touch buttons side' }));
  expect(mode().getByRole('button', { name: 'Auto', pressed: true })).toBeInTheDocument();
  fireEvent.click(side().getByRole('button', { name: 'Left' }));
  fireEvent.click(mode().getByRole('button', { name: 'Hide' }));
  expect(loadSettings()).toMatchObject({ onScreenControls: 'hide', touchSide: 'left' });
  first.unmount();
  open();
  expect(mode().getByRole('button', { name: 'Hide', pressed: true })).toBeInTheDocument();
  expect(side().getByRole('button', { name: 'Right' })).toBeDisabled();
  fireEvent.click(side().getByRole('button', { name: 'Right' }));
  expect(loadSettings().touchSide).toBe('left');
  fireEvent.click(mode().getByRole('button', { name: 'Auto' }));
  expect(loadSettings()).not.toHaveProperty('onScreenControls');
  expect(side().getByRole('button', { name: 'Left', pressed: true })).toBeEnabled();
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

it('shows the confirm choices after a controller is seen and persists or clears the override', () => {
  open();
  expect(screen.queryByRole('group', { name: 'Confirm button' })).toBeNull();
  act(() => {
    controller.seen = true;
    controller.listeners.forEach((listener) => listener());
  });

  const choices = within(screen.getByRole('group', { name: 'Confirm button' }));
  expect(choices.getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(choices.getByRole('button', { name: 'Bottom' }));
  expect(loadSettings().confirmButton).toBe('south');
  fireEvent.click(choices.getByRole('button', { name: 'Right' }));
  expect(loadSettings().confirmButton).toBe('east');
  fireEvent.click(choices.getByRole('button', { name: 'Auto' }));
  expect(loadSettings().confirmButton).toBeUndefined();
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
