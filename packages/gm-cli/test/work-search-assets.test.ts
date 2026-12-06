import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { CATALOG_SNAPSHOT_PATH } from '@ogm/asset-cards';
import { expect, it } from 'vitest';

import type { GmContext } from '../src/command.js';
import { command } from '../src/commands/work/search.js';
import { library } from './helpers.js';
import { quietWorkRepo } from './work-stubs.js';

const ORC = 't1:kenney-mini-dungeon/character-orc@2.0';

it('answers the asset part of a work search from the catalogue snapshot', async () => {
  const assetsRoot = library();
  const packs = readdirSync(join(assetsRoot, 'packs')).map((id) => ({ id, title: id }));
  writeFileSync(join(assetsRoot, 'catalog.json'), JSON.stringify({ packs }));
  const { root, path } = quietWorkRepo();
  const output: string[] = [];
  const context = {
    cwd: root,
    env: { PATH: path },
    assetsRoot,
    json: true,
    limit: 10,
    out: (line: string) => output.push(line),
  } as GmContext;
  expect(await command.run(context, ['orc'], {})).toBe(0);
  const report = JSON.parse(output[0]!) as { assets: { id: string; card_type?: string }[]; limitations: string[] };
  expect(report.assets[0]).toMatchObject({ id: ORC, card_type: 'asset' });
  expect(report.limitations).not.toContain('Asset catalog unavailable.');
  expect(existsSync(join(assetsRoot, CATALOG_SNAPSHOT_PATH))).toBe(true);
}, 60_000);
