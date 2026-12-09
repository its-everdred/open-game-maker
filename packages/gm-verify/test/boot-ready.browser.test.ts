import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { runBoot } from '../src/boot.js';
import { serveStatic } from '../src/server.js';

const SOFTWARE = process.env.GM_VERIFY_SOFTWARE_GL === '1';

/* A game whose title is drawn at once but whose ready signal comes 3 s later, like Blobs on a loaded host. */
function slowReadyGame(): string {
  const dir = mkdtempSync(join(tmpdir(), 'gm-boot-slow-'));
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><canvas id="c" style="position:fixed;inset:0;width:100%;height:100%"></canvas>' +
      '<script src="game.js"></script>',
  );
  writeFileSync(
    join(dir, 'game.js'),
    `const c = document.getElementById('c');
c.width = 64; c.height = 64;
const g = c.getContext('2d');
for (let i = 0; i < 64; i++) { g.fillStyle = 'hsl(' + i * 5 + ',80%,50%)'; g.fillRect(i, 0, 1, 64); }
setTimeout(() => window.dispatchEvent(new Event('gm-frame-ready')), 3000);`,
  );
  return dir;
}

describe('runBoot ready wait', () => {
  it('fails a slow ready signal past the wait and passes it within a longer one', async () => {
    const game = await serveStatic(slowReadyGame(), { game: true });
    const run = (readyMs: number) =>
      runBoot({
        url: game.url,
        outDir: mkdtempSync(join(tmpdir(), 'gm-boot-out-')),
        viewports: ['phone'],
        software: SOFTWARE,
        runtimeDir: mkdtempSync(join(tmpdir(), 'gm-slots-')),
        readyMs,
      });
    try {
      const short = await run(1_000);
      expect(short.ok).toBe(false);
      expect(short.checks[0]?.detail).toMatch(/^phone: no ready signal within 1 s/);
      expect(await run(15_000)).toMatchObject({ ok: true, checks: [{ id: 'boot', ok: true }] });
    } finally {
      await game.close();
    }
  });
});
