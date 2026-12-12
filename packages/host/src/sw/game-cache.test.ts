import { describe, expect, it, vi } from 'vitest';

import { classifyGameRequest, retireCaches } from './game-cache.js';

const hash = 'a'.repeat(64);

describe('classifyGameRequest', () => {
  const origin = 'https://games.test';
  const standalone = `${origin}/g/a/b/index.html?standalone=1`;

  it('routes only versioned assets of the standalone client and shared blobs', () => {
    for (const path of ['/g/a/b/main.js', `/a/${hash}.glb`]) {
      expect(classifyGameRequest(new Request(`${origin}${path}`), origin, standalone).strategy).toBe('cache-first');
    }
    for (const path of ['/g/a/other/main.js', '/d/a/b/token/main.js', '/g/a/b/main.js?grant=fixture']) {
      expect(classifyGameRequest(new Request(`${origin}${path}`), origin, standalone).strategy).toBe('pass');
    }
  });

  it.each([
    `/a/${hash}.glb`,
    '/g/a/b/index.html',
    '/g/a/b/main.js',
    '/g/a/b/assets/manifest.json',
    '/d/a/b/token/main.js',
  ] as const)('passes revocable artifact %s to the host', (path) => {
    expect(classifyGameRequest(new Request(`https://games.test${path}`), 'https://games.test')).toEqual({
      strategy: 'pass',
    });
  });

  it('never caches a revocable preview URL', () => {
    expect(classifyGameRequest(new Request('https://games.test/g/a/pv-123/index.html'), 'https://games.test')).toEqual({
      strategy: 'pass',
    });
    expect(classifyGameRequest(new Request('https://games.test/p/a/pv-123/index.html'), 'https://games.test')).toEqual({
      strategy: 'pass',
    });
  });

  it('passes unrelated, malformed, non-GET, and cross-origin requests through', () => {
    expect(classifyGameRequest(new Request('https://other.test/g/a/b/index.html'), 'https://games.test')).toEqual({
      strategy: 'pass',
    });
    expect(
      classifyGameRequest(new Request('https://games.test/g/a/b/index.html', { method: 'POST' }), 'https://games.test'),
    ).toEqual({ strategy: 'pass' });
    expect(classifyGameRequest(new Request('https://games.test/game-cache.js'), 'https://games.test')).toEqual({
      strategy: 'pass',
    });
    expect(
      classifyGameRequest(new Request(`https://games.test/a/${'a'.repeat(63)}.glb`), 'https://games.test'),
    ).toEqual({
      strategy: 'pass',
    });
  });
});

describe('cache lifecycle', () => {
  it('deletes only explicitly retired cache names and ignores storage failures', async () => {
    const deleted: string[] = [];
    const cacheStorage = {
      delete: vi.fn(async (name: string) => {
        deleted.push(name);
        if (name === 'gm-assets') throw new Error('storage unavailable');
        return true;
      }),
    } as unknown as CacheStorage;

    await retireCaches(cacheStorage);

    expect(deleted).toEqual(['gm-assets', 'gm-pages', 'gm-blobs-v1', 'gm-builds-v1']);
  });
});
