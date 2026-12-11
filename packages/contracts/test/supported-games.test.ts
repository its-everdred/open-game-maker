import { describe, expect, it } from 'vitest';

import { SupportedGamesCatalog } from '../src/supported-games.js';
import { SupportedGamesCatalog as BrowserCatalog } from '../src/browser.js';

const commit = 'a'.repeat(40);
const release = {
  version: '1.0.0',
  upstream: { repository: 'https://example.test/upstream/game', revision: commit, version: 'v1' },
  licenses: [{ name: 'MIT', scope: 'Game source and assets' }],
  recipe: {
    repository: 'https://example.test/integrations/game',
    revision: 'b'.repeat(40),
    path: 'integration/recipe.json',
    patches: ['integration/fix.patch'],
  },
  shims: [
    {
      package: '@gm/sdk',
      entry: '@gm/sdk/shim-mgba',
      version: '0.0.0-core.aaaaaaaaaaaa',
      coreRevision: commit,
    },
  ],
  compatibility: {
    devices: ['Desktop browser'],
    controls: ['Keyboard'],
    editor: 'Chat editing',
    saves: 'Battery saves',
    limitations: ['No touch testing'],
  },
  verification: { date: '2026-12-10', evidence: 'https://example.test/proofs/1' },
};
const game = {
  id: 'fixture-game',
  title: 'Fixture game',
  description: 'An original test fixture.',
  media: [{ kind: 'image', url: 'https://example.test/image.png', alt: 'Game view', credit: 'Author' }],
  releases: [release],
};
const catalog = () => structuredClone({ schemaVersion: 1, games: [game] });

describe('supported games catalog', () => {
  it('accepts an empty catalog and preserves a complete pinned release', () => {
    expect(SupportedGamesCatalog.parse({ schemaVersion: 1, games: [] }).games).toEqual([]);
    expect(SupportedGamesCatalog.parse(catalog()).games[0]).toEqual(game);
    expect(BrowserCatalog.parse(catalog()).games[0]).toEqual(game);
  });

  it('rejects unpinned or inconsistent source, recipe, and shim releases', () => {
    const movingSource = catalog();
    movingSource.games[0]!.releases[0]!.upstream.revision = 'main';
    const movingRecipe = catalog();
    movingRecipe.games[0]!.releases[0]!.recipe.revision = 'latest';
    const wrongShim = catalog();
    wrongShim.games[0]!.releases[0]!.shims[0]!.version = '0.0.0-core.bbbbbbbbbbbb';
    const unsafeRecipe = catalog();
    unsafeRecipe.games[0]!.releases[0]!.recipe.path = '../secret';
    const noEvidence = catalog();
    noEvidence.games[0]!.releases[0]!.verification.evidence = '';
    const unsafeEntry = catalog();
    unsafeEntry.games[0]!.releases[0]!.shims[0]!.entry = '@gm/sdk/../other';
    for (const invalid of [movingSource, movingRecipe, wrongShim, unsafeRecipe, noEvidence, unsafeEntry]) {
      expect(SupportedGamesCatalog.safeParse(invalid).success).toBe(false);
    }
  });

  it('rejects missing support details and ambiguous game or release identifiers', () => {
    const noMedia = catalog();
    noMedia.games[0]!.media = [];
    const noReleases = catalog();
    noReleases.games[0]!.releases = [];
    const duplicateGame = catalog();
    duplicateGame.games.push(structuredClone(game));
    const duplicateRelease = catalog();
    duplicateRelease.games[0]!.releases.push(structuredClone(release));
    for (const invalid of [noMedia, noReleases, duplicateGame, duplicateRelease]) {
      expect(SupportedGamesCatalog.safeParse(invalid).success).toBe(false);
    }
  });
});
