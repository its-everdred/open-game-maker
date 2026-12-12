import { fireEvent, render, screen } from '@testing-library/react';
import { setFocus } from '@noriginmedia/norigin-spatial-navigation';
import { expect, it, vi } from 'vitest';
import { initFocus } from './focus';
import { ZONE_EVENT } from './gamepad';

vi.mock('@noriginmedia/norigin-spatial-navigation', () => ({ init: vi.fn(), setFocus: vi.fn() }));

it('skips the hidden strip and inert editor when the gamepad advances focus', () => {
  render(
    <>
      <div data-focus-zone="before">
        <button>Before</button>
      </div>
      <div data-testid="strip" data-focus-zone="strip" />
      <div inert>
        <div data-focus-zone="composer">Editor composer</div>
      </div>
      <div data-focus-zone="after">
        <button>After</button>
      </div>
    </>,
  );
  Object.defineProperty(screen.getByTestId('strip'), 'checkVisibility', { value: () => false });
  screen.getByRole('button', { name: 'Before' }).focus();
  initFocus();
  fireEvent(window, new CustomEvent(ZONE_EVENT, { detail: 'next' }));
  expect(setFocus).toHaveBeenCalledWith('after');
});
