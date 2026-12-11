import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { captureScreenshots, checkScreenshots, SCREENSHOT_VIEWS } from '../src/screenshot-freshness.js';

const sha = 'a'.repeat(40);
const build = 'build_01BX5ZZKBKACTAV9WEVGEMMVRZ';
const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});
function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'screenshots-'));
  dirs.push(dir);
  return dir;
}
function ledger(dir: string, entries: unknown[]) {
  const path = join(dir, 'publishes.ndjson');
  writeFileSync(path, entries.map((e) => JSON.stringify(e)).join('\n'));
  return path;
}
const capture = async (dir: string, views: string[]) => {
  for (const view of views) writeFileSync(join(dir, `open-${view}.png`), `image ${view}`);
  return {
    verdict: 'pass',
    viewports: views.map((view) => ({ viewport: view, still: `open-${view}.png`, failures: [] })),
  };
};

describe('published screenshots', () => {
  it('detects a newer publish and changed image bytes', async () => {
    const root = setup();
    const log = ledger(root, [{ slug: 'blobs', build_id: build, sha, exit: 0 }]);
    await captureScreenshots(root, 'blobs', build, sha, capture);
    expect(checkScreenshots(root, 'blobs', log)).toEqual([]);
    const pointer = readFileSync(join(root, 'blobs', 'current'), 'utf8').trim();
    writeFileSync(join(root, 'blobs', pointer, `open-${SCREENSHOT_VIEWS[0]}.png`), 'changed');
    expect(checkScreenshots(root, 'blobs', log)).toContain('missing or changed image: phone');
    const newer = ledger(root, [
      { slug: 'blobs', build_id: 'build_01BX5ZZKBKACTAV9WEVGEMMVS0', sha: 'b'.repeat(40), exit: 0 },
    ]);
    expect(checkScreenshots(root, 'blobs', newer)).toContain('screenshots are stale for the latest published build');
  });
  it('keeps the prior complete capture when a new one fails', async () => {
    const root = setup();
    const log = ledger(root, [{ slug: 'blobs', build_id: build, sha, exit: 0 }]);
    await captureScreenshots(root, 'blobs', build, sha, capture);
    await expect(
      captureScreenshots(root, 'blobs', build, sha, async () => ({ verdict: 'fail', viewports: [] })),
    ).rejects.toThrow();
    expect(checkScreenshots(root, 'blobs', log)).toEqual([]);
  });
  it('rejects absent evidence and unsafe identities', async () => {
    const root = setup();
    const log = ledger(root, [{ slug: 'blobs', build_id: build, sha, exit: 0 }]);
    expect(checkScreenshots(root, 'blobs', log)).not.toEqual([]);
    await expect(captureScreenshots(root, '../blobs', build, sha, capture)).rejects.toThrow('invalid game slug');
  });
});
