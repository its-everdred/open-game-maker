import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SCREENSHOT_VIEWS = ['phone', 'phone-landscape', 'tablet', 'tablet-landscape', 'desktop'] as const;
type View = (typeof SCREENSHOT_VIEWS)[number];
type CaptureResult = { verdict: string; viewports: { viewport: string; still: string; failures: string[] }[] };
type Manifest = { version: 1; slug: string; buildId: string; sha: string; images: Record<string, string> };
const digest = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

export function validateIdentity(slug: string, buildId: string, sha: string): void {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('invalid game slug');
  if (!/^build_[0-9A-Z]{20,}$/.test(buildId)) throw new Error('invalid build id');
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('build sha must be a full lowercase commit SHA');
}

/** Write only a complete, passing capture. Existing evidence remains usable on capture failure. */
export async function captureScreenshots(
  root: string,
  slug: string,
  buildId: string,
  sha: string,
  capture: (dir: string, views: View[]) => Promise<CaptureResult>,
): Promise<void> {
  validateIdentity(slug, buildId, sha);
  const game = join(root, slug);
  mkdirSync(game, { recursive: true, mode: 0o700 });
  const staging = mkdtempSync(join(game, '.capture-'));
  try {
    const result = await capture(staging, [...SCREENSHOT_VIEWS]);
    if (result.verdict !== 'pass') throw new Error('hosted build capture failed');
    const images: Record<string, string> = {};
    for (const view of SCREENSHOT_VIEWS) {
      const entry = result.viewports.find((item) => item.viewport === view);
      if (!entry || entry.failures.length || entry.still !== `open-${view}.png`)
        throw new Error(`missing capture: ${view}`);
      images[view] = digest(join(staging, entry.still));
    }
    const manifest: Manifest = { version: 1, slug, buildId, sha, images };
    writeFileSync(join(staging, 'screenshots.json'), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    // A unique immutable directory ensures readers never see a half-written set.
    const destination = join(game, `capture-${buildId}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    renameSync(staging, destination);
    const pointer = join(game, `.current-${process.pid}-${Date.now()}`);
    writeFileSync(pointer, `${destination.slice(game.length + 1)}\n`, { mode: 0o600 });
    renameSync(pointer, join(game, 'current'));
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** The publish ledger is authoritative; a missing capture or modified image is never fresh. */
export function checkScreenshots(root: string, slug: string, ledger: string): string[] {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return ['invalid game slug'];
  try {
    const entries = readFileSync(ledger, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    const publish = entries
      .filter((entry) => entry.slug === slug && entry.exit === 0 && typeof entry.build_id === 'string')
      .at(-1);
    if (!publish || typeof publish.sha !== 'string' || typeof publish.build_id !== 'string')
      return ['no successful published build in ledger'];
    validateIdentity(slug, publish.build_id, publish.sha);
    const game = join(root, slug);
    const pointer = readFileSync(join(game, 'current'), 'utf8').trim();
    if (!/^capture-build_[0-9A-Z]{20,}-[0-9]+-[a-f0-9]+$/.test(pointer)) return ['invalid capture pointer'];
    const dir = join(game, pointer);
    const manifest = JSON.parse(readFileSync(join(dir, 'screenshots.json'), 'utf8')) as Manifest;
    const failures: string[] = [];
    if (
      manifest.version !== 1 ||
      manifest.slug !== slug ||
      manifest.buildId !== publish.build_id ||
      manifest.sha !== publish.sha
    )
      failures.push('screenshots are stale for the latest published build');
    for (const view of SCREENSHOT_VIEWS) {
      const file = join(dir, `open-${view}.png`);
      if (!existsSync(file) || !manifest.images?.[view] || digest(file) !== manifest.images[view])
        failures.push(`missing or changed image: ${view}`);
    }
    return failures;
  } catch (error) {
    return [`cannot verify screenshots: ${error instanceof Error ? error.message : String(error)}`];
  }
}
