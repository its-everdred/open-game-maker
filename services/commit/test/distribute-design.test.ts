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

it('persists generated scenery separately so it can be built again', async () => {
  const { sceneryToDesign } = await import('../../../packages/sdk/src/scenery/design.js');
  const { distributeDesign } = await import('../src/ops/distribute-design.js');
  const scene = {
    version: 1 as const,
    items: [],
    terrain: [],
    lighting: 'night',
    camera: { position: [0, 5, 5] as [number, number, number], target: [0, 0, 0] as [number, number, number], zoom: 1 },
  };
  const original = { schemaVersion: 1, globals: { dungeon: 1 }, entities: {} };
  const effective = sceneryToDesign(scene, original, () => 'e_01K8ZTEMP00000000000000001');
  effective.globals['scenery.lighting'] = 'warm-forest';
  const { request } = fakeRequest((call) => {
    if (call.route.endsWith('/git/commits/{commit_sha}')) return { tree: { sha: 'tree' } };
    if (call.route.endsWith('/git/trees/{tree_sha}'))
      return {
        truncated: false,
        tree: [
          { path: 'games/castle/design/level.json', type: 'blob', mode: '100644', sha: 'design' },
          { path: 'games/castle/assets.lock.json', type: 'blob', mode: '100644', sha: 'lock' },
        ],
      };
    if (call.route.endsWith('/git/blobs/{file_sha}'))
      return {
        encoding: 'base64',
        content: Buffer.from(
          JSON.stringify(
            call.parameters.file_sha === 'lock'
              ? { version: 1, family: 'pixel-art', pov: 'side', assets: [] }
              : original,
          ),
        ).toString('base64'),
      };
    throw new Error(call.route);
  });
  const files = await distributeDesign(request, repository, 'base', effective);
  const doc = JSON.parse(files.find((file) => file.path.endsWith('/level.json'))!.content);
  const rebuiltScene = JSON.parse(files.find((file) => file.path.endsWith('/scenery.json'))!.content);
  expect(rebuiltScene.lighting).toBe('warm-forest');
  expect(sceneryToDesign(rebuiltScene, doc, () => 'e_01K8ZTEMP00000000000000001').globals['scenery.lighting']).toBe(
    'warm-forest',
  );
});

it('refuses a retry when the game changed since the build', async () => {
  const doc = { schemaVersion: 1, globals: { dungeon: 1 }, entities: {} };
  const { GitHubRequestError } = await import('../src/github-request.js');
  const { request, calls } = fakeRequest((call) => {
    if (call.route.endsWith('/git/commits/{commit_sha}'))
      return { tree: { sha: call.parameters.commit_sha === 'new-base' ? 'new-tree' : 'old-tree' } };
    if (call.route.endsWith('/git/trees/{tree_sha}'))
      return {
        truncated: false,
        tree: [
          {
            path: 'games/castle/design/level.json',
            type: 'blob',
            mode: '100644',
            sha: call.parameters.tree_sha === 'new-tree' ? 'new-blob' : 'old-blob',
          },
        ],
      };
    if (call.route.endsWith('/git/blobs/{file_sha}'))
      return { encoding: 'base64', content: Buffer.from(JSON.stringify(doc)).toString('base64') };
    if (call.route.endsWith('/git/trees')) return { sha: 'result-tree' };
    if (call.route.endsWith('/git/commits')) return { sha: 'result-commit' };
    if (call.route.endsWith('/git/refs/{ref}')) throw new GitHubRequestError('not a fast-forward', 422);
    if (call.route.endsWith('/git/ref/{ref}')) return { object: { sha: 'new-base' } };
    throw new Error(call.route);
  });
  const result = await foldDesign(
    {
      kind: 'fold_design',
      gameId: 'game',
      base: 'base',
      files: [{ path: 'design/design.json', content: JSON.stringify(doc) }],
    },
    contextWith(request, {}, repository),
  );
  expect(result).toMatchObject({ ok: false, verdict: { reasons: [{ detail: 'game changed since the build' }] } });
  expect(calls.filter((call) => call.route.endsWith('/git/refs/{ref}'))).toHaveLength(1);
});
