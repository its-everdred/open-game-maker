import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { createApp } from '../src/app/app.js';
import routes from '../src/artifacts/routes.js';
import { createApp as createGamesHost } from '../../games-host/src/server.js';
import { ids, insertBuild, setup } from './release-fixtures.js';

it('serves authorized build bytes through the host and denies them immediately after revocation', async () => {
  const { deps, source } = setup();
  const buildId = 'b_01BX5ZZKBKACTAV9WEVGEMMVRZ';
  insertBuild(deps, source, { id: buildId });
  writeFileSync(join(deps.config.gamesRoot, ids.game, buildId, 'game.js'), 'export const ok = true;');
  let signedIn = true;
  deps.registry.principalResolvers = [
    async (c) =>
      signedIn && c.req.header('cookie') === 'session=owner'
        ? { kind: 'user', userId: ids.user, displayName: 'Owner', platformRole: 'none', capability: 'creator' }
        : null,
  ];
  const app = createApp(deps);
  app.route('/api/v1/artifacts', routes);
  const host = createGamesHost({
    root: deps.config.gamesRoot,
    appOrigin: 'https://app.example.test',
    version: 'test',
    workerScript: join(deps.config.gamesRoot, 'unused'),
    authorize: async (body) => {
      const response = await app.request('/api/v1/artifacts/authorize', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      return (await response.json()) as { allowed: boolean };
    },
  });
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (target: URL, init: RequestInit) => {
      calls.push(target.href);
      return host.request(target.href, init);
    }),
  );
  try {
    const headers = { cookie: 'session=owner', 'sec-fetch-site': 'same-origin', 'x-ogm-artifact-request': '1' };
    const path = `/api/v1/artifacts/bytes/${ids.game}/${buildId}/game.js`;
    const result = await app.request(path, { headers });
    expect(result.status).toBe(200);
    expect(await result.text()).toBe('export const ok = true;');
    expect(calls).toEqual([`https://games.example.test/h/${ids.game}/${buildId}/game.js`]);
    signedIn = false;
    expect((await app.request(path, { headers })).status).toBe(404);
    expect(calls).toHaveLength(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
