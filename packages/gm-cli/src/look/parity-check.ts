import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { PARITY_LIMITS, type ParityReport } from './parity-parts.js';
import type { Screen } from './screens.js';
import { cleanHead } from './run-provenance.js';

/** The decisions file may live under the ignored review directory, so check its committed bytes explicitly. */
export function decisionsAtHead(root: string, game: string): boolean {
  try {
    const file = join(game, 'review', 'decisions.json');
    const path = relative(root, file).split(sep).join('/');
    return readFileSync(file).equals(
      execFileSync('git', ['show', `HEAD:${path}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }),
    );
  } catch {
    return false;
  }
}

/** Only a complete passing report for this exact revision and screen satisfies the gate. */
export function parityCheck(root: string, game: string, screen: Screen): boolean {
  try {
    const report = JSON.parse(
      readFileSync(join(game, 'look', 'parity', screen.name, 'parity.json'), 'utf8'),
    ) as ParityReport;
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    if (cleanHead(root) !== head || !decisionsAtHead(root, game)) return false;
    const hash = (path: string) =>
      createHash('sha256')
        .update(readFileSync(resolve(game, path)))
        .digest('hex');
    return (
      report.version === 1 &&
      report.game === basename(game) &&
      report.screen === screen.name &&
      report.head === head &&
      !!screen.source &&
      !!screen.target &&
      report.sourceHash === hash(screen.source) &&
      report.targetHash === hash(screen.target) &&
      report.pass === true &&
      report.scenario === (screen.scenario ?? null) &&
      Array.isArray(report.frames) &&
      report.frames.length > 0 &&
      report.frames.every(
        (frame) =>
          frame.pass === true &&
          frame.image.pass === true &&
          Number.isFinite(frame.image.ssim) &&
          frame.image.ssim >= PARITY_LIMITS.ssim &&
          Number.isFinite(frame.image.meanColour) &&
          frame.image.meanColour <= PARITY_LIMITS.meanColour &&
          frame.parts &&
          Object.keys(frame.parts).length > 0 &&
          Object.values(frame.parts).every(
            (part) =>
              part.pass === true &&
              part.delta &&
              Object.values(part.delta).length === 4 &&
              Object.values(part.delta).every((d) => Number.isFinite(d) && Math.abs(d) <= PARITY_LIMITS.pixels) &&
              part.image?.pass === true &&
              Number.isFinite(part.image.ssim) &&
              part.image.ssim >= PARITY_LIMITS.ssim &&
              Number.isFinite(part.image.meanColour) &&
              part.image.meanColour <= PARITY_LIMITS.meanColour,
          ),
      )
    );
  } catch {
    return false;
  }
}
