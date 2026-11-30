import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';

import { loadSettings } from '../../features/editor/hud/settings';
import { SettingsScreen } from './SettingsScreen';

vi.mock('./SettingsAccount', () => ({ SettingsAccount: () => null }));
vi.mock('../../features/energy/api', () => ({ useEnergy: () => ({ data: undefined }) }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it('persists sound and text settings for the game host', () => {
  const changed = vi.fn();
  window.addEventListener('ogm:player-settings', changed);
  render(
    <MemoryRouter initialEntries={['/settings']}>
      <SettingsScreen />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByRole('slider', { name: 'Music' }), { target: { value: '0.5' } });
  fireEvent.change(screen.getByRole('slider', { name: 'Effects' }), { target: { value: '0.25' } });
  fireEvent.click(screen.getByRole('button', { name: 'L' }));
  fireEvent.click(screen.getByRole('button', { name: 'Left handed' }));
  fireEvent.click(screen.getByRole('switch', { name: 'Read replies aloud' }));
  expect(JSON.parse(localStorage.getItem('ogm.voice-preferences')!)).toMatchObject({ readReplies: true });
  expect(loadSettings()).toMatchObject({ musicVolume: 0.5, volume: 0.25, textScale: 1.5, touchSide: 'left' });
  expect(changed).toHaveBeenCalled();
  window.removeEventListener('ogm:player-settings', changed);
});
