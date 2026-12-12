import { expect, it, vi } from 'vitest';

import { reportInputModality } from './modality.js';

it('reports captured touchscreen and keyboard input per kind, ignoring mouse and disposing listeners', () => {
  vi.useFakeTimers();
  const report = vi.fn();
  const unlisten = reportInputModality(report);
  const target = document.body.appendChild(document.createElement('button'));
  const touch = (pointerType: string) => {
    const event = new Event('pointerdown', { bubbles: true });
    Object.assign(event, { pointerType });
    target.dispatchEvent(event);
  };
  const press = () => target.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
  try {
    target.onpointerdown = (event) => event.stopPropagation();
    touch('mouse');
    expect(report).not.toHaveBeenCalled();
    touch('touch');
    press();
    for (let index = 0; index < 4; index++) touch('touch');
    expect(report.mock.calls).toEqual([['touch'], ['keys']]);
    vi.advanceTimersByTime(300);
    touch('touch');
    expect(report).toHaveBeenLastCalledWith('touch');
    expect(report).toHaveBeenCalledTimes(3);
    unlisten();
    vi.advanceTimersByTime(300);
    touch('touch');
    press();
    expect(report).toHaveBeenCalledTimes(3);
  } finally {
    unlisten();
    target.remove();
    vi.useRealTimers();
  }
});
