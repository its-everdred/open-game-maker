import { expect, it, vi } from 'vitest';

import { TouchOverlay, type TouchOverlayOptions } from './overlay.js';

function mount(options: Partial<TouchOverlayOptions> = {}) {
  const layer = document.body.appendChild(document.createElement('div'));
  const onFrame = vi.fn();
  const overlay = new TouchOverlay({
    layer,
    inputs: { actions: { jump: 'button' } },
    touch: 'stick',
    playerIndex: 0,
    onFrame,
    coarsePointer: () => true,
    ...options,
  });
  const jump = layer.querySelector<HTMLButtonElement>('[data-action="jump"]')!;
  function touch(type: string, target: EventTarget = window) {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 0 });
    target.dispatchEvent(event);
  }
  return {
    overlay,
    jump,
    touch,
    onFrame,
    dispose: () => {
      overlay.dispose();
      layer.remove();
    },
  };
}

it('keeps pad and key modality sticky until a touch, and reports only visibility changes', () => {
  vi.useFakeTimers();
  const changed = vi.fn();
  const { overlay, touch, dispose } = mount({ onVisibilityChange: changed });
  try {
    expect(overlay.modality).toBe('touch');
    expect(overlay.visible).toBe(true);
    overlay.noteGamepadInput();
    vi.advanceTimersByTime(10_000);
    expect(overlay.visible).toBe(false);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    expect(overlay.modality).toBe('keys');
    vi.advanceTimersByTime(10_000);
    expect(overlay.visible).toBe(false);
    touch('pointerdown');
    expect(overlay.visible).toBe(true);
    expect(changed.mock.calls).toEqual([[false], [true]]);
  } finally {
    dispose();
    vi.useRealTimers();
  }
});

it('allows a touch-capable physical profile to restore controls, while a touchscreen-free device stays hidden', () => {
  const { overlay, touch, dispose } = mount({ physical: true, canTouch: () => true });
  try {
    expect(overlay.modality).toBe('pad');
    expect(overlay.visible).toBe(false);
    touch('pointerdown');
    expect(overlay.visible).toBe(true);
    overlay.setDeviceFacts({ physical: true, canTouch: () => false });
    expect(overlay.visible).toBe(false);
    touch('pointerdown');
    expect(overlay.visible).toBe(false);
  } finally {
    dispose();
  }
});

it('honors override, loading and layout and clears a held touch when hide takes effect', () => {
  const { overlay, jump, touch, onFrame, dispose } = mount({ coarsePointer: () => false });
  try {
    overlay.setVisibilityMode('show');
    overlay.noteGamepadInput();
    expect(overlay.visible).toBe(true);
    touch('pointerdown', jump);
    expect(onFrame).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: true } }));
    overlay.setVisibilityMode('hide');
    expect(onFrame).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cancelPending: true,
        actions: { jump: false },
      }),
    );
    onFrame.mockClear();
    touch('pointerdown', jump);
    expect(onFrame).not.toHaveBeenCalled();
    overlay.setVisibilityMode('show');
    overlay.setLoading(true);
    expect(overlay.visible).toBe(false);
    overlay.setLayout('none');
    overlay.setLoading(false);
    expect(overlay.visible).toBe(false);
    overlay.setLayout('gameplay');
    expect(overlay.visible).toBe(true);
  } finally {
    dispose();
  }
});

it.each(['loading', 'layout'] as const)('releases held touch once when %s hides it', (reason) => {
  const { overlay, jump, touch, onFrame, dispose } = mount();
  try {
    touch('pointerdown', jump);
    expect(onFrame).toHaveBeenLastCalledWith(expect.objectContaining({ actions: { jump: true } }));
    onFrame.mockClear();
    if (reason === 'loading') overlay.setLoading(true);
    else overlay.setLayout('none');
    expect(onFrame).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ actions: { jump: false }, cancelPending: true }),
    );
  } finally {
    dispose();
  }
});
