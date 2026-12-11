import { afterEach, expect, it, vi } from 'vitest';
import { startupHeartbeat } from './startup-heartbeat.js';

afterEach(() => vi.useRealTimers());

it('reports bounded startup activity and stops immediately on cleanup', () => {
  vi.useFakeTimers();
  const send = vi.fn();
  const stop = startupHeartbeat(send);
  vi.advanceTimersByTime(30_000);
  expect(send).toHaveBeenCalledTimes(3);
  stop();
  vi.advanceTimersByTime(30_000);
  expect(send).toHaveBeenCalledTimes(3);
});

it('eventually stops reporting when startup hangs', () => {
  vi.useFakeTimers();
  const send = vi.fn();
  startupHeartbeat(send);
  vi.advanceTimersByTime(200_000);
  expect(send).toHaveBeenCalledTimes(12);
});
