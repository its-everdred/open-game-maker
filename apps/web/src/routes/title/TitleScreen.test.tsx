import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ data: undefined as unknown }));

vi.mock('../../lib/api/session', () => ({ useSession: () => ({ data: session.data }) }));
const setSound = vi.hoisted(() => vi.fn());
const sound = vi.hoisted(() => ({
  status: 'tap' as 'tap' | 'on' | 'off',
  listeners: new Set<() => void>(),
  unlock: vi.fn(),
}));
vi.mock('../../lib/sound', () => ({
  set: setSound,
  status: () => sound.status,
  onChange: (f: () => void) => {
    sound.listeners.add(f);
    return () => sound.listeners.delete(f);
  },
  unlock: sound.unlock,
}));
vi.mock('./TitleTown', () => ({ TitleTown: () => null }));
vi.mock('../../app/StudioMenu', () => ({ StudioMenu: () => null }));
vi.mock('../../lib/input', async () => {
  const actual = await vi.importActual<typeof import('../../lib/input')>('../../lib/input');
  return { ...actual, useInitialFocus: vi.fn(), useFocusable: () => ({ ref: vi.fn() }) };
});

import { TitleScreen } from './TitleScreen';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderTitle() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route
          path="/"
          element={
            <>
              <TitleScreen />
              <LocationProbe />
            </>
          }
        />
        <Route path="/signin" element={<LocationProbe />} />
        <Route path="/all" element={<LocationProbe />} />
        <Route path="/connect/github" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  session.data = undefined;
  sound.status = 'tap';
  sound.unlock.mockClear();
});

describe('title screen', () => {
  beforeEach(() => {
    session.data = undefined;
  });

  it('stops title music when leaving and starts it again on return', () => {
    const view = renderTitle();
    expect(setSound).toHaveBeenLastCalledWith('title');
    view.unmount();
    expect(setSound).toHaveBeenLastCalledWith('off');
    renderTitle();
    expect(setSound).toHaveBeenLastCalledWith('title');
  });

  it('sends a signed-out creator to sign in and then straight to the games screen', async () => {
    renderTitle();
    screen.getByRole('button', { name: 'Start' }).click();
    // No GitHub connect step: the instance operator installed the App on the instance repository once.
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/signin?next=%2Fall'));
  });

  it('sends a signed-in creator to the games screen', async () => {
    session.data = { user: { id: 'u1' } };
    renderTitle();
    screen.getByRole('button', { name: 'Start' }).click();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/all'));
  });

  // Browsers keep audio off until a tap: the title asks for one, and only while the audio is waiting for it.
  it('asks for a tap while the audio is waiting and hides once sound starts', () => {
    renderTitle();
    screen.getByRole('button', { name: 'Tap for sound' }).click();
    expect(sound.unlock).toHaveBeenCalled();
    act(() => {
      sound.status = 'on';
      sound.listeners.forEach((f) => f());
    });
    expect(screen.queryByRole('button', { name: 'Tap for sound' })).toBeNull();
  });

  it('does not ask when sound is already on or the creator muted it', () => {
    sound.status = 'on';
    renderTitle();
    expect(screen.queryByRole('button', { name: 'Tap for sound' })).toBeNull();
    cleanup();
    sound.status = 'off';
    renderTitle();
    expect(screen.queryByRole('button', { name: 'Tap for sound' })).toBeNull();
  });
});
