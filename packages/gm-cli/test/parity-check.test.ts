import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parityCheck } from '../src/look/parity-check.js';

it('requires passing part scores for the current head and unchanged design inputs', () => {
  const root = mkdtempSync(join(tmpdir(), 'parity-gate-'));
  const game = join(root, 'blobs');
  try {
    mkdirSync(join(game, 'look', 'parity', 'board'), { recursive: true });
    mkdirSync(join(game, 'review'), { recursive: true });
    writeFileSync(
      join(game, 'review', 'decisions.json'),
      JSON.stringify({ screens: { board: { source: 'board.html', target: 'mock.png' } } }),
    );
    writeFileSync(join(game, 'board.html'), 'design');
    writeFileSync(join(game, 'mock.png'), 'mock');
    const git = (...args: string[]) =>
      execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    git('init');
    git('config', 'user.email', 'test@example.test');
    git('config', 'user.name', 'Test');
    git('add', 'blobs/board.html', 'blobs/mock.png', 'blobs/review/decisions.json');
    git('commit', '-m', 'fixture');
    const hash = (s: string) => createHash('sha256').update(s).digest('hex');
    const score = { pass: true, ssim: 1, meanColour: 0 };
    const report = {
      version: 1,
      game: 'blobs',
      screen: 'board',
      head: git('rev-parse', 'HEAD'),
      scenario: null,
      sourceHash: hash('design'),
      targetHash: hash('mock'),
      pass: true,
      frames: [
        { pass: true, image: score, parts: { board: { pass: true, image: score, delta: { x: 0, y: 0, w: 0, h: 0 } } } },
      ],
    };
    const file = join(game, 'look', 'parity', 'board', 'parity.json');
    const screen = { name: 'board', source: 'board.html', target: 'mock.png' };
    writeFileSync(file, JSON.stringify(report));
    expect(parityCheck(root, game, screen)).toBe(true);
    report.frames[0]!.parts.board.delta.x = 3;
    writeFileSync(file, JSON.stringify(report));
    expect(parityCheck(root, game, screen)).toBe(false);
    report.frames[0]!.parts.board.delta.x = 0;
    writeFileSync(file, JSON.stringify(report));
    writeFileSync(join(game, 'board.html'), 'changed');
    expect(parityCheck(root, game, screen)).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
