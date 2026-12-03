import { afterEach, describe, expect, it, vi } from 'vitest';
import { staleCache } from '../src/catalog/stale-cache.js';

afterEach(() => vi.useRealTimers());

describe('style family stale cache', () => {
  it('serves the previous entry during one refresh and replaces it on completion', async () => {
    vi.useFakeTimers();
    let finish!: (value: string) => void;
    const build = vi
      .fn()
      .mockResolvedValueOnce('old')
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            finish = resolve;
          }),
      );
    const cache = staleCache(build, 300_000);
    await cache.warm();
    vi.advanceTimersByTime(300_001);
    expect(await cache.get()).toBe('old');
    expect(await cache.get()).toBe('old');
    expect(build).toHaveBeenCalledTimes(2);
    finish('new');
    await vi.waitFor(async () => expect(await cache.get()).toBe('new'));
  });

  it('keeps stale data after a failed refresh and retries', async () => {
    vi.useFakeTimers();
    const build = vi
      .fn()
      .mockResolvedValueOnce('old')
      .mockRejectedValueOnce(new Error('failed'))
      .mockResolvedValue('new');
    const cache = staleCache(build, 300_000);
    await cache.warm();
    vi.advanceTimersByTime(300_001);
    expect(await cache.get()).toBe('old');
    await vi.waitFor(() => expect(build).toHaveBeenCalledTimes(2));
    await vi.waitFor(async () => {
      await cache.get();
      expect(build).toHaveBeenCalledTimes(3);
    });
    await vi.waitFor(async () => expect(await cache.get()).toBe('new'));
  });
});
