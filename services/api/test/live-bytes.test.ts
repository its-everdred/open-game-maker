import { expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { schema } from '@ogm/db';
import { createApp } from '../src/app/app.js';
import artifactRoutes from '../src/artifacts/routes.js';
import previewRoutes from '../src/previews/routes.js';
import { ids, setup } from './release-fixtures.js';
import { invalidateArtifactGrants } from '../src/artifacts/session-grants.js';

const state = vi.hoisted(() => ({
  version: '12345678-1234-1234-1234-123456789abc',
  available: true,
  checks: 0,
}));
vi.mock('../src/previews/live.js', () => ({
  currentLiveVersion: async () => {
    state.checks += 1;
    return state.available ? state.version : null;
  },
  issueLiveAccess: async () => ({
    accessId: 'lv-11111111-1111-1111-1111-111111111111',
    version: state.version,
    design: {},
  }),
}));

it('keeps live capabilities server-side and rechecks access and generation for every byte request', async () => {
  const { deps } = setup();
  let signedIn = true;
  let creator = true;
  deps.registry.principalResolvers = [
    async (c) => {
      c.set('agentAuthenticated', true);
      return signedIn
        ? {
            kind: 'user',
            userId: ids.user,
            displayName: 'Owner',
            platformRole: 'none',
            capability: creator ? 'creator' : 'player',
          }
        : null;
    },
  ];
  const app = createApp(deps);
  app.route('/api/v1', previewRoutes);
  app.route('/api/v1/artifacts', artifactRoutes);
  const fetch = vi.fn(async (target: URL, init: RequestInit) => {
    void target;
    void init;
    return new Response('live bytes', { headers: { 'content-type': 'text/javascript' } });
  });
  vi.stubGlobal('fetch', fetch);
  let now = Date.now();
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    const live = `/api/v1/games/${ids.game}/live/123`;
    const response = await app.request(live, {
      headers: { 'x-ogm-live-transport': '1', 'sec-fetch-site': 'same-origin' },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.version).toBe(state.version);
    expect(body).not.toHaveProperty('accessId');
    const path = `/api/v1/artifacts/live-bytes/${ids.game}/123/${state.version}/game.js`;
    const headers = { 'x-ogm-artifact-request': '1', 'sec-fetch-site': 'same-origin' };
    const bytes = await app.request(path, { headers });
    expect(bytes.status).toBe(200);
    expect(await bytes.text()).toBe('live bytes');
    const [target, init] = fetch.mock.calls[0]!;
    expect(String(target)).toContain(
      `/hl/${ids.game}/lv-11111111-1111-1111-1111-111111111111/${state.version}/game.js`,
    );
    expect(new Headers(init!.headers).get('x-ogm-artifact-proof')).toBeTruthy();
    const pinnedVersion = state.version;
    state.version = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    expect((await app.request(path, { headers })).status).toBe(200);
    state.version = pinnedVersion;
    expect(state.checks).toBe(1);
    expect((await app.request(path, { headers: { ...headers, 'sec-fetch-site': 'cross-site' } })).status).toBe(404);
    const game = deps.db.select().from(schema.games).where(eq(schema.games.id, ids.game)).get()!;
    deps.db.update(schema.games).set({ slug: 'different-live-scope' }).where(eq(schema.games.id, ids.game)).run();
    expect((await app.request(path, { headers })).status).toBe(404);
    deps.db.update(schema.games).set({ slug: game.slug }).where(eq(schema.games.id, ids.game)).run();
    expect(
      (
        await app.request(live, {
          headers: { 'x-ogm-live-transport': '1', 'sec-fetch-site': 'same-origin' },
        })
      ).status,
    ).toBe(200);
    creator = false;
    expect((await app.request(path, { headers })).status).toBe(404);
    creator = true;
    state.available = false;
    now += 1_001;
    expect((await app.request(path, { headers })).status).toBe(404);
    state.available = true;
    invalidateArtifactGrants(deps.db, 'game', ids.game);
    expect((await app.request(path, { headers })).status).toBe(404);
    expect(
      (
        await app.request(live, {
          headers: { 'x-ogm-live-transport': '1', 'sec-fetch-site': 'same-origin' },
        })
      ).status,
    ).toBe(200);
    signedIn = false;
    expect((await app.request(path, { headers })).status).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    state.available = true;
    state.checks = 0;
    clock.mockRestore();
    vi.unstubAllGlobals();
  }
});
