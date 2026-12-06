import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { gm } from './helpers.js';
import type { ParityReport } from '../src/look/parity-parts.js';

/* Blobs' pause.html and glass-grove.css from open-games games/blobs/design/glass-grove (14700334), without the
   Google Fonts link and the assets-local background, which a fixture cannot carry. */
const pause = fileURLToPath(new URL('./fixtures/blobs-pause/', import.meta.url));
const bridgeGame = fileURLToPath(new URL('../../../apps/web/e2e/fixtures/bridge-game/', import.meta.url));

/* Blobs draws no pause screen; it sends host.pause and the shell draws the menu outside the game frame (core#2092).
   Parity must measure that menu from the shell, so the shell's controls are found even though the game reports none. */
it("measures Blobs' pause design against the shell's pause menu", async () => {
  const root = mkdtempSync(join(tmpdir(), 'gm-parity-pause-'));
  const game = join(root, 'games', 'blobs'),
    dist = join(game, 'dist');
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], {
      cwd: root,
      stdio: 'ignore',
    });
  try {
    mkdirSync(join(game, 'review'), { recursive: true });
    cpSync(pause, join(game, 'design', 'glass-grove'), { recursive: true });
    /* The capture page's policy allows the game's own script files only, so the fixture's inline script moves out. */
    cpSync(bridgeGame, dist, { recursive: true });
    const html = readFileSync(join(dist, 'index.html'), 'utf8');
    const script = /<script type="module">([\s\S]*?)<\/script>/.exec(html)?.[1];
    if (!script) throw new Error('fixture script missing');
    writeFileSync(join(dist, 'fixture.js'), script);
    writeFileSync(
      join(dist, 'index.html'),
      html.replace(/<script type="module">[\s\S]*?<\/script>/, '<script type="module" src="fixture.js"></script>'),
    );
    writeFileSync(join(root, '.gitignore'), 'dist/\n');
    writeFileSync(join(game, 'gm.manifest.json'), JSON.stringify({ id: 'blobs' }));
    await sharp({ create: { width: 390, height: 844, channels: 3, background: '#10180f' } })
      .png()
      .toFile(join(game, 'review', 'pause.png'));
    writeFileSync(
      join(game, 'review', 'decisions.json'),
      JSON.stringify({
        screens: { pause: { target: 'review/pause.png', source: 'design/glass-grove/pause.html', host: 'pause' } },
      }),
    );
    git('init');
    git('add', '-A');
    git('commit', '-m', 'fixture');

    const run = await gm(['design', 'parity', '--game', 'blobs', '--screen', 'pause', '--sizes', '390x844'], {
      cwd: root,
    });
    const report = JSON.parse(
      readFileSync(join(game, 'look', 'parity', 'pause', 'parity.json'), 'utf8'),
    ) as ParityReport;
    const [frame] = report.frames;
    if (!frame) throw new Error(`no parity frame: ${run.err.join('\n')}`);
    for (const [name, part] of Object.entries(frame.parts))
      console.log(
        [
          name.padEnd(16),
          part.actual
            ? `${part.actual.x},${part.actual.y} ${part.actual.w}x${part.actual.h}`.padEnd(28)
            : 'missing'.padEnd(28),
          part.delta ? `Δ ${part.delta.x},${part.delta.y} ${part.delta.w}x${part.delta.h}`.padEnd(28) : ''.padEnd(28),
          part.pass ? 'pass' : 'fail',
        ].join(' '),
      );

    /* The shell marks the controls the design names that it has; each is read from the shell, inside the viewport. */
    for (const name of ['panel', 'resume', 'restart', 'sound']) {
      const actual = frame.parts[name]?.actual;
      expect(actual, name).toBeTruthy();
      expect(actual!.w).toBeGreaterThan(0);
      expect(actual!.y + actual!.h).toBeLessThanOrEqual(844);
    }
    const panel = frame.parts.panel!.actual!,
      resume = frame.parts.resume!.actual!;
    expect(resume.x).toBeGreaterThanOrEqual(panel.x);
    expect(resume.y).toBeGreaterThanOrEqual(panel.y);
    /* The shell has no Change mode, Music or Haptics control on its pause page: they stay missing, not borrowed. */
    for (const name of ['change-mode', 'music', 'haptics'])
      expect(frame.parts[name]).toMatchObject({ actual: null, pass: false });
    expect(run.code).toBe(1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 240_000);
