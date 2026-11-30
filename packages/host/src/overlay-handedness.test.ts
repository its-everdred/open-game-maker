import { expect, it, vi } from 'vitest';
import { TouchOverlay } from './overlay.js';

it('moves the stick and action buttons when the player changes button side', () => {
  const layer = document.createElement('div');
  const overlay = new TouchOverlay({
    layer,
    inputs: { actions: { move: 'stick', jump: 'button' } },
    touch: 'stick',
    playerIndex: 0,
    onFrame: vi.fn(),
    coarsePointer: () => true,
  });
  expect(layer.querySelector<HTMLElement>('[data-action="jump"]')!.style.right).toBe('24px');
  overlay.setTouchSide('left');
  expect(layer.querySelector<HTMLElement>('[data-action="jump"]')!.style.left).toBe('24px');
  expect(layer.querySelector<HTMLElement>('[data-stick="move"]')!.style.right).toBe('24px');
  overlay.setTouchSide('right');
  expect(layer.querySelector<HTMLElement>('[data-action="jump"]')!.style.right).toBe('24px');
  overlay.dispose();
});

it('swaps declared touch groups without changing their actions', () => {
  const layer = document.createElement('div');
  const overlay = new TouchOverlay({
    layer,
    inputs: { actions: { left: 'button', right: 'button' }, touchGroups: { left: ['left'], right: ['right'] } },
    touch: 'stick',
    playerIndex: 0,
    onFrame: vi.fn(),
    coarsePointer: () => true,
  });
  overlay.setTouchSide('left');
  expect(layer.querySelector<HTMLElement>('[data-action="left"]')!.style.right).not.toBe('auto');
  expect(layer.querySelector<HTMLElement>('[data-action="right"]')!.style.left).not.toBe('auto');
  overlay.dispose();
});
