import { describe, expect, it, vi } from 'vitest';

import { ViewportTracker } from './viewport.js';

describe('ViewportTracker', () => {
  it('sends the container size and safe-area probe insets', () => {
    const container = document.createElement('div');
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      toJSON: () => ({}),
    });
    const send = vi.fn();
    const tracker = new ViewportTracker({
      container,
      send,
      raf: (callback) => {
        callback(0);
        return 1;
      },
      observe: () => () => undefined,
      readStyle: () => ({ paddingTop: '44px', paddingRight: '0px', paddingBottom: '34px', paddingLeft: '0px' }),
      dpr: () => 2,
    });
    tracker.sendNow();
    expect(send).toHaveBeenLastCalledWith({
      w: 800,
      h: 600,
      dpr: 2,
      orientation: 'landscape',
      safe: { top: 44, right: 0, bottom: 34, left: 0 },
    });
    tracker.dispose();
  });

  it('samples controls inside the visual viewport and cancels a queued measurement when sending immediately', () => {
    const container = document.createElement('div');
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(new DOMRect(80, 42, 240, 600));
    const visualViewport = Object.assign(new EventTarget(), { width: 160, height: 146, offsetLeft: 0, offsetTop: 16 });
    const safe = { top: 44, right: 0, bottom: 34, left: 0 };
    const inset = { top: 0, right: 0, bottom: 100, left: 74 };
    const zero = { top: 0, right: 0, bottom: 0, left: 0 };
    const readControlsInset = vi.fn().mockReturnValueOnce(inset).mockReturnValue(zero);
    const send = vi.fn();
    const raf = vi.fn(() => 12);
    const cancelRaf = vi.fn();
    const tracker = new ViewportTracker({
      container,
      send,
      raf,
      cancelRaf,
      observe: () => () => undefined,
      readStyle: () => ({ paddingTop: '44px', paddingRight: '0px', paddingBottom: '34px', paddingLeft: '0px' }),
      readControlsInset,
      visualViewport: visualViewport as VisualViewport,
      dpr: () => 1,
    });
    tracker.schedule();
    expect(raf).toHaveBeenCalledTimes(1);
    tracker.sendNow();
    tracker.sendNow();
    expect(cancelRaf).toHaveBeenCalledExactlyOnceWith(12);
    expect(readControlsInset).toHaveBeenLastCalledWith(new DOMRect(80, 42, 80, 120));
    const geometry = { w: 80, h: 120, orientation: 'portrait', safe };
    expect(send.mock.calls.map(([value]) => value)).toEqual([
      { ...geometry, dpr: 1, controlsInset: inset },
      { ...geometry, dpr: 1, controlsInset: zero },
    ]);
    tracker.dispose();
  });
});
