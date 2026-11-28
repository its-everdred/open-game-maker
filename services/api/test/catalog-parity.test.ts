import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, it } from 'vitest';

import { run } from '../../../packages/gm-cli/src/cli.js';
import { createApp } from '../src/app/app.js';
import { catalogRoutes, prefix } from '../src/catalog/routes.js';
import { asUser, installUsers, makeDeps } from './helpers.js';

it('returns the same ids in the same order through the API and gm assets search', async () => {
  const root = mkdtempSync(join(tmpdir(), 'catalog-parity-'));
  try {
    cpSync(fileURLToPath(new URL('../../../packages/asset-cards/test/fixtures/library', import.meta.url)), root, {
      recursive: true,
    });
    writeFileSync(
      join(root, 'catalog.json'),
      JSON.stringify({ packs: [{ id: 'kenney-mini-dungeon', title: 'Mini Dungeon', vendor: 'Kenney' }] }),
    );
    const deps = makeDeps();
    installUsers(deps, [
      {
        kind: 'user',
        userId: 'u_parity',
        email: 'parity@example.test',
        displayName: 'Parity',
        familyId: null,
        platformRole: 'none',
        capability: 'creator',
      },
    ]);
    const app = createApp(deps);
    app.route(prefix, catalogRoutes({ assetsRoot: root }));
    const response = await app.request('/api/catalog/assets?q=orc&kind=model', { headers: asUser('u_parity') });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { assets: { id: string }[] };
    const output: string[] = [];
    const errors: string[] = [];
    const code = await run(['assets', 'search', 'orc', '--kind', 'model', '--json'], {
      cwd: root,
      env: { OGM_ASSETS_ROOT: root },
      out: (line) => output.push(line),
      err: (line) => errors.push(line),
    });
    expect({ code, errors }).toEqual({ code: 0, errors: [] });
    expect(output.map((line) => (JSON.parse(line) as { id: string }).id)).toEqual(body.assets.map((asset) => asset.id));
    expect(body.assets.length).toBeGreaterThan(0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 60_000);
