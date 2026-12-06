import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { gm, tempDir } from './helpers.js';

const JOB_ID = 'j_8f1c2a4e-5b6d-4c7e-9f00-1a2b3c4d5e6f';
// Goblin Cellar's inventory as on open-games main: Kevin picked Cluster B and Silencia for the dungeon music on 12-02,
// and a music-library round asked him again on 12-06 (#2134).
const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'goblin-cellar', 'decisions.json');

/** An Open-Games-shaped workspace: the game in games/goblin-cellar, its inventory in docs/goblin-cellar. */
function goblinCellar(): string {
  const root = tempDir('gm-decide-answered-');
  execFileSync('git', ['init', '-q'], { cwd: root });
  mkdirSync(join(root, '.gm', 'context'), { recursive: true });
  writeFileSync(join(root, '.gm', 'context', 'ticket'), '1772');
  const game = join(root, 'games', 'goblin-cellar');
  mkdirSync(game, { recursive: true });
  writeFileSync(join(game, 'gm.manifest.json'), '{}\n');
  mkdirSync(join(root, 'docs', 'goblin-cellar'), { recursive: true });
  copyFileSync(FIXTURE, join(root, 'docs', 'goblin-cellar', 'decisions.json'));
  return game;
}

async function decide(game: string, topic: string, question: string, extra: string[] = []) {
  const image = join(game, 'preview.png');
  writeFileSync(image, 'preview');
  const post = await gm(['chat', 'post', '--job', JOB_ID, '--text', 'preview', '--image', image], { cwd: game });
  const media = post.out[0]!;
  return gm(
    [
      'decide',
      '--job',
      JOB_ID,
      '--topic',
      topic,
      '--question',
      question,
      '--choice-kind',
      'confirmation',
      '--option',
      'keep=Keep',
      '--media',
      `keep=${media}`,
      '--option',
      'swap=Swap',
      '--media',
      `swap=${media}`,
      '--recommend',
      'keep',
      '--reason',
      'Already in the game',
      ...extra,
      '--json',
    ],
    { cwd: game },
  );
}

/** Add entries to the game's inventory, e.g. a later open entry or a hand-edited answer. */
function addEntries(game: string, entries: object[]): void {
  const file = join(game, '..', '..', 'docs', 'goblin-cellar', 'decisions.json');
  const inventory = JSON.parse(readFileSync(file, 'utf8')) as object[];
  writeFileSync(file, JSON.stringify([...inventory, ...entries], null, 2));
}

function asked(game: string): boolean {
  return existsSync(join(game, 'design', 'decisions.json'));
}

/* The first test imports the whole CLI in process; a busy host has taken over 20 s for that alone. */
describe('gm decide against answered decisions', { timeout: 60_000 }, () => {
  it('refuses a Command whose decision id Kevin already answered, quoting his answer', async () => {
    const game = goblinCellar();
    const result = await decide(game, 'Cellar background music', 'Which cellar music do you like?', [
      '--decision',
      'audio-darker-dungeon-review',
    ]);
    expect(result.code).toBe(2);
    expect(result.err.join('\n')).toContain('audio-darker-dungeon-review');
    expect(result.err.join('\n')).toContain('Cluster B for earlier floors; Silencia for the final floor');
    expect(result.err.join('\n')).toContain('--revisit');
    expect(asked(game)).toBe(false);
  });

  it('refuses the answered question asked again without an id', async () => {
    const game = goblinCellar();
    const result = await decide(game, 'Dungeon music', 'Which darker dungeon tracks do you like?');
    expect(result.code).toBe(2);
    expect(result.err.join('\n')).toContain('already answered');
    expect(asked(game)).toBe(false);
  });

  it('asks again when the creator ticked Re-review', async () => {
    const game = goblinCellar();
    const result = await decide(game, 'Dungeon music', 'Which darker dungeon tracks do you like?', ['--revisit']);
    expect(result.code).toBe(0);
    expect(asked(game)).toBe(true);
  });

  it('asks a new question under an answered topic but names the kept pick', async () => {
    const game = goblinCellar();
    const result = await decide(game, 'audio choice', 'Which boss music do you like?');
    expect(result.code).toBe(0);
    expect(result.err.join('\n')).toContain('audio-darker-dungeon-review');
    expect(asked(game)).toBe(true);
  });

  it('asks an open decision freely', async () => {
    const game = goblinCellar();
    const result = await decide(game, 'Fire patch length', 'How long should the fire last?', [
      '--decision',
      'combat-fire-duration',
    ]);
    expect(result.code).toBe(0);
    expect(result.err.join('\n')).not.toContain('answered');
  });

  it('still refuses an answered entry that fails the inventory schema', async () => {
    const game = goblinCellar();
    addEntries(game, [
      { id: 'audio-boss-music', area: 'audio', question: 'Which boss music?', status: 'answered', answer: 'Kismet' },
    ]);
    const result = await decide(game, 'Boss fight music', 'Which boss music?');
    expect(result.code).toBe(2);
    expect(result.err.join('\n')).toContain('audio-boss-music');
    expect(asked(game)).toBe(false);
  });

  it('gm decisions raise refuses an answered inventory id', async () => {
    const game = goblinCellar();
    const result = await gm(['decisions', 'raise', 'audio-darker-dungeon-review'], { cwd: game });
    expect(result.code).toBe(2);
    expect(result.err.join('\n')).toContain('already answered (2026-12-02)');
  });

  it('gm decisions raise refuses an open entry repeating an answered question before posting media', async () => {
    const game = goblinCellar();
    addEntries(game, [
      {
        id: 'audio-cellar-music',
        area: 'audio',
        question: 'Which darker dungeon tracks do you like?',
        why: 'Music library search',
        options: [
          { label: 'Cluster B', media: 'missing/cluster-b.mp3' },
          { label: 'Theme 08', media: 'missing/theme-08.mp3' },
        ],
        recommendation: 'Cluster B: already in the game',
        sources: ['ticket #1772'],
        ticket: 1772,
        status: 'open',
        answer: null,
        answered_at: null,
      },
    ]);
    const result = await gm(['decisions', 'raise', 'audio-cellar-music'], { cwd: game });
    expect(result.code).toBe(2);
    expect(result.err.join('\n')).toContain('audio-darker-dungeon-review');
    expect(existsSync(join(game, '..', '..', '.gm', 'outbox'))).toBe(false);
  });
});
