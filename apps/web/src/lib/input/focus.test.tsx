import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { FocusZone, initFocus } from './focus';
import { ZONE_EVENT } from './gamepad';

afterEach(() => vi.restoreAllMocks());

it('enters a zone of library controls and moves past hidden or disabled actions', () => {
  initFocus();
  render(
    <>
      <FocusZone id="editor-bar-test" domNavigation="horizontal">
        <button>Back to games</button>
        <button disabled>Play</button>
        <button hidden>Edit</button>
        <button>Menu</button>
      </FocusZone>
      <FocusZone id="editor-tools-test" domNavigation="vertical">
        <button disabled>Place</button>
        <button>Scenes</button>
      </FocusZone>
    </>,
  );
  const back = screen.getByRole('button', { name: 'Back to games' });
  const menu = screen.getByRole('button', { name: 'Menu' });
  const scenes = screen.getByRole('button', { name: 'Scenes' });
  // JSDOM has no layout. Only the visible, enabled controls get a rectangle.
  for (const control of [back, menu, scenes]) {
    vi.spyOn(control, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 40, 40)] as unknown as DOMRectList);
  }

  window.dispatchEvent(new CustomEvent(ZONE_EVENT, { detail: 'next' }));
  expect(back).toHaveFocus();
  fireEvent.keyDown(back, { key: 'ArrowRight' });
  expect(menu).toHaveFocus();
  window.dispatchEvent(new CustomEvent(ZONE_EVENT, { detail: 'next' }));
  expect(scenes).toHaveFocus();
});

it('keeps shoulder button navigation inside the open modal', () => {
  initFocus();
  render(
    <>
      <FocusZone id="editor-bar-modal-test" domNavigation="horizontal">
        <button>Back to games</button>
      </FocusZone>
      <div role="dialog" aria-modal="true" aria-label="Menu">
        <button>Close menu</button>
      </div>
    </>,
  );
  const back = screen.getByRole('button', { name: 'Back to games' });
  vi.spyOn(back, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 40, 40)] as unknown as DOMRectList);
  const close = screen.getByRole('button', { name: 'Close menu' });
  close.focus();

  window.dispatchEvent(new CustomEvent(ZONE_EVENT, { detail: 'next' }));

  expect(close).toHaveFocus();
});
