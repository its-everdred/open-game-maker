import { expect, it, vi } from 'vitest';
import { boundedResume, resumeFailures } from '../src/qa-resume-check.js';

it('reports a missing or slow selected game after resume', () => {
  expect(
    resumeFailures([
      { viewport: 'phone', backgroundMs: 30_000, elapsedMs: 500 },
      { viewport: 'phone', backgroundMs: 300_000, elapsedMs: 1_001 },
      { viewport: 'tablet', backgroundMs: 30_000, elapsedMs: null },
    ]),
  ).toEqual([
    'phone: selected game did not return within 1 s after 300 s',
    'tablet: selected game did not return within 1 s after 30 s',
  ]);
});

it('bounds a renderer that never returns a frame', async () => {
  vi.useFakeTimers();
  try {
    const result = expect(boundedResume(new Promise(() => {}), 5_000)).rejects.toThrow('Browser stopped responding');
    await vi.advanceTimersByTimeAsync(5_000);
    await result;
  } finally {
    vi.useRealTimers();
  }
});
