import { expect, it, vi } from 'vitest';
import { boundedResume, resumeFailures, waitForBackground } from '../src/qa-resume-check.js';

it.each([
  [30_000, 3_000, 30_000],
  [300_000, 3_000, 300_000],
  [30_000, 10_000, 32_000],
])('keeps a %i ms background interval around a %i ms control', async (target, controlMs, expected) => {
  let time = 0;
  const wait = vi.fn(async (ms: number) => {
    time += ms;
  });
  const actual = await waitForBackground(
    wait,
    async () => {
      time += controlMs;
    },
    target,
    () => time,
  );
  expect(actual).toBe(expected);
  expect(time).toBe(expected);
});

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
