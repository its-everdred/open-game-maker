import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { schema } from '@ogm/db';
import { expect, it } from 'vitest';

import { installStarterBuild } from '../../src/games/starter-build.js';
import { builtFiles, ids, SHA, world } from '../builds/fixtures.js';

it('installs a private playable starter once without replacing a later build', async () => {
  const { deps } = world();
  const source = builtFiles();
  await installStarterBuild(deps, ids.game, SHA, source);
  const [build] = deps.db.select().from(schema.builds).all();
  expect(build).toMatchObject({ gameId: ids.game, gitSha: SHA, status: 'tested', artifact: 'present' });
  expect(existsSync(join(build!.artifactPath, '.complete'))).toBe(true);
  expect(readFileSync(join(build!.artifactPath, 'index.html'), 'utf8')).toContain('Fixture');
  expect(JSON.parse(readFileSync(join(build!.artifactPath, 'assets', 'manifest.json'), 'utf8'))).toMatchObject({
    version: 1,
    assets: {},
  });
  expect(deps.sqlite.prepare('SELECT latest_build_id FROM branches WHERE id = ?').get(ids.main)).toEqual({
    latest_build_id: build!.id,
  });
  await installStarterBuild(deps, ids.game, SHA, source);
  expect(deps.db.select().from(schema.builds).all()).toHaveLength(1);
});

it('refuses a starter that loads assets from the origin root, since drafts are served under a scoped path', async () => {
  const { deps } = world();
  const source = builtFiles();
  writeFileSync(join(source, 'index.html'), '<script type="module" src="/assets/index.js"></script>');
  await expect(installStarterBuild(deps, ids.game, SHA, source)).rejects.toThrow('starter_root_assets');
  expect(deps.db.select().from(schema.builds).all()).toHaveLength(0);
});
