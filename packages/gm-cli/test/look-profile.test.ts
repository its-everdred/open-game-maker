import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { compareRims } from '../src/look/profile.js';
import { gm, tempDir } from './helpers.js';

async function control(file: string, uniform: boolean) {
  const svg = `<svg width="140" height="140" xmlns="http://www.w3.org/2000/svg"><rect width="140" height="140" fill="#191919"/><circle cx="70" cy="70" r="48" fill="#1e1e1e" stroke="${uniform ? '#5d5d5d' : '#1e1e1e'}" stroke-width="3"/>${uniform ? '' : '<path d="M 45 29 A 48 48 0 0 1 95 29 M 45 111 A 48 48 0 0 0 95 111" fill="none" stroke="#5d5d5d" stroke-width="3"/>'}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
}

describe('look profile', () => {
  it('rejects the measured #1586 rim and accepts the reference profile itself', () => {
    // Sampled luminance above fill, at 15 degree intervals, from the local research evidence.
    const reference = {
      values: [63, 45, 34, 19, 14, 3, 0, 2, 11, 13, 28, 32, 62, 31, 32, 16, 9, 2, 0, 3, 12, 21, 29, 42],
      modulation: 1,
    };
    const render = {
      values: [36, 33, 35, 34, 34, 35, 38, 33, 33, 35, 33, 33, 38, 30, 33, 34, 33, 33, 37, 32, 37, 34, 38, 37],
      modulation: 0.21052631578947367,
    };
    expect(compareRims(reference, reference).ok).toBe(true);
    expect(compareRims(reference, render).ok).toBe(false);
  });
  it.skipIf(!process.env.GM_PROFILE_REFERENCE || !process.env.GM_PROFILE_RENDER)(
    'rejects the recorded glass render against its reference when local evidence is available',
    async () => {
      const root = tempDir();
      const ref = process.env.GM_PROFILE_REFERENCE!;
      const render = process.env.GM_PROFILE_RENDER!;
      const options = ['--shape', 'circle', '--ref-box', '21.5,11,144,144'];
      const same = await gm(['look', 'profile', ref, ref, ...options, '--cand-box', '21.5,11,144,144'], { cwd: root });
      expect(same.code).toBe(0);
      const different = await gm(['look', 'profile', ref, render, ...options, '--cand-box', '476,180,200,200'], {
        cwd: root,
      });
      expect(different.code).toBe(1);
    },
  );
  it('passes identical controls and rejects a uniform rim against bright arcs', async () => {
    const root = tempDir();
    await control(join(root, 'ref.png'), false);
    await control(join(root, 'flat.png'), true);
    const args = ['--shape', 'circle', '--ref-box', '22,22,96,96', '--cand-box', '22,22,96,96'];
    const same = await gm(['look', 'profile', 'ref.png', 'ref.png', ...args], { cwd: root });
    expect(same.code).toBe(0);
    expect(JSON.parse(same.out[0]!).edgeBandSsim).toBeCloseTo(1);
    const flat = await gm(['look', 'profile', 'ref.png', 'flat.png', ...args], { cwd: root });
    expect(flat.code).toBe(1);
    expect(JSON.parse(flat.out[0]!).modulationGap).toBeGreaterThan(0.25);
  });

  it('runs declared profiles inside look check and fails malformed declarations', async () => {
    const root = tempDir();
    execFileSync('git', ['init', '-q', root]);
    writeFileSync(join(root, 'gm.manifest.json'), '{}');
    mkdirSync(join(root, 'design'));
    await control(join(root, 'design/ref.png'), false);
    await control(join(root, 'design/flat.png'), true);
    mkdirSync(join(root, 'review'));
    mkdirSync(join(root, 'look'));
    writeFileSync(
      join(root, 'review/decisions.json'),
      JSON.stringify({ screens: { play: { target: 'design/ref.png' } } }),
    );
    writeFileSync(join(root, 'look/play.sheet.png'), 'sheet');
    const hash = (path: string) =>
      createHash('sha256')
        .update(readFileSync(join(root, path)))
        .digest('hex');
    writeFileSync(
      join(root, 'look/play.sheet.png.json'),
      JSON.stringify({
        sheet: hash('look/play.sheet.png'),
        target: hash('design/ref.png'),
        still: hash('design/flat.png'),
      }),
    );
    const manifest = join(root, 'design/look-profiles.json');
    writeFileSync(
      manifest,
      JSON.stringify([
        {
          screen: 'play',
          reference: 'design/ref.png',
          render: 'design/flat.png',
          shape: 'circle',
          refBox: [22, 22, 96, 96],
          candBox: [22, 22, 96, 96],
        },
      ]),
    );
    execFileSync('git', ['-C', root, 'add', '.']);
    execFileSync('git', [
      '-C',
      root,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.com',
      'commit',
      '-qm',
      'fixture',
    ]);
    const result = await gm(['look', 'check', '--json'], { cwd: root });
    expect(result.code).toBe(1);
    expect(JSON.stringify(result.out)).toContain('modulation gap');
    await control(join(root, 'design/flat.png'), false);
    const stale = await gm(['look', 'check', '--json'], { cwd: root });
    expect(stale.code).toBe(1);
    expect(JSON.stringify(stale.out)).toContain('profile images do not match');
    writeFileSync(manifest, '{}');
    const invalid = await gm(['look', 'check', '--json'], { cwd: root });
    expect(invalid.code).toBe(1);
    expect(JSON.stringify(invalid.out)).toContain('invalid profile');
  });
});
