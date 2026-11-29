import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { foldDesignFiles } from '../../../packages/sdk/src/vite/index.js';
import { foldDesign } from '../src/ops/fold-design.js';
import { contextWith, fakeRequest } from './helpers.js';

const repository = {
  owner: 'owner',
  name: 'repo',
  visibility: 'private' as const,
  path: 'games/castle',
  slug: 'castle',
};

describe('distributeDesign', () => {
  it('keeps existing globals in their source file and produces a buildable design directory', async () => {
    const original = { schemaVersion: 1, globals: { dungeon: { floors: 2 } }, entities: {} };
    const effective = { schemaVersion: 1, globals: { dungeon: { floors: 3 }, weather: 'rain' }, entities: {} };
    const { request, calls } = fakeRequest((call) => {
      if (call.route.endsWith('/git/commits/{commit_sha}')) return { tree: { sha: 'tree' } };
      if (call.route.endsWith('/git/trees/{tree_sha}'))
        return {
          truncated: false,
          tree: [{ path: 'games/castle/design/level.json', type: 'blob', mode: '100644', sha: 'blob' }],
        };
      if (call.route.endsWith('/git/blobs/{file_sha}'))
        return { encoding: 'base64', content: Buffer.from(JSON.stringify(original)).toString('base64') };
      if (call.route.endsWith('/git/trees')) return { sha: 'new-tree' };
      if (call.route.endsWith('/git/commits')) return { sha: 'new-commit' };
      if (call.route.endsWith('/git/refs/{ref}')) return {};
      throw new Error(call.route);
    });
    expect(
      await foldDesign(
        {
          kind: 'fold_design',
          gameId: 'game',
          base: 'base',
          files: [{ path: 'design/design.json', content: JSON.stringify(effective) }],
        },
        contextWith(request, {}, repository),
      ),
    ).toEqual({ ok: true, sha: 'new-commit' });
    const files = calls.find((call) => call.route.endsWith('/git/trees'))!.parameters.tree as {
      path: string;
      content: string;
    }[];
    const dir = mkdtempSync(join(tmpdir(), 'fold-design-'));
    try {
      mkdirSync(join(dir, 'design'));
      writeFileSync(join(dir, 'design/level.json'), JSON.stringify(original));
      for (const file of files) writeFileSync(join(dir, file.path.slice('games/castle/'.length)), file.content);
      expect(foldDesignFiles(join(dir, 'design'))).toEqual(effective);
      expect(JSON.parse(files.find((file) => file.path.endsWith('level.json'))!.content).globals.dungeon).toEqual({
        floors: 3,
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
