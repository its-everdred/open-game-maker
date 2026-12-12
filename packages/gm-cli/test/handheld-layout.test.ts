import { createHash } from 'node:crypto';
import { chmod, mkdir, readFile, stat, truncate, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { HANDHELD_FIRMWARES, type HandheldGameStamp, type OgmPakManifest } from '@ogm/contracts/handheld';

import { ZipReader } from '../src/assets-export/zip-read.js';
import {
  buildLayout,
  copyLayout,
  FIRMWARE_LAYOUTS,
  PAIR_FILE,
  SD_MANIFEST,
  zipLayout,
} from '../src/handheld/layout.js';
import { validateLayout } from '../src/handheld/validate.js';
import { gm, tempDir } from './helpers.js';

const buildId = `b_${'0'.repeat(26)}`;
const gameId = 'g_00000000-0000-4000-8000-000000000000';
const installedAt = '2026-12-12T00:00:00.000Z';
const syntheticPair = Buffer.from(JSON.stringify({ fixture: 'synthetic pairing bytes' }));

async function put(root: string, path: string, contents: string | Uint8Array): Promise<void> {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), contents);
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function elf(machine = 0x28): Buffer {
  const bytes = Buffer.alloc(52);
  bytes.writeUInt32BE(0x7f454c46, 0);
  bytes[4] = 1;
  bytes[5] = 1;
  bytes.writeUInt16LE(machine, 18);
  return bytes;
}

async function fixture(kind: 'ogm' | 'rom') {
  const root = tempDir('handheld-layout-');
  const player = join(root, 'player');
  const dir = join(root, 'pak');
  const icon = await sharp({ create: { width: 2, height: 2, channels: 4, background: '#117744' } })
    .png()
    .toBuffer();
  const payload = new Map([
    ['portable.json', Buffer.from('{}')],
    ['credits.json', Buffer.from('{}')],
    ['media/icon.png', icon],
    ...(kind === 'ogm'
      ? [['game.js', Buffer.from('void 0;')] as const]
      : [['sample.gba', Buffer.alloc(1024, 1)] as const, ['sample.srm', Buffer.alloc(32_768, 5)] as const]),
  ]);
  for (const [path, bytes] of payload) await put(dir, path, bytes);
  const title = kind === 'ogm' ? 'Dot Chase' : 'Test: ROM?';
  const slug = kind === 'ogm' ? 'dot-chase' : 'test-rom';
  const common = {
    v: 1 as const,
    slug,
    title,
    profile: 'mini' as const,
    standard: 1 as const,
    sdk: '^1.0.0',
    icon: 'media/icon.png',
    sizeBytes: [...payload.values()].reduce((sum, bytes) => sum + bytes.length, 0),
    scoreboards: [],
    saves: { enabled: false, saveSchema: 1, manualSlots: false, maxBytes: 32_768 },
    files: Object.fromEntries(
      [...payload].map(([path, bytes]) => [path, { size: bytes.length, sha256: sha256(bytes) }]),
    ),
  };
  const manifest: OgmPakManifest =
    kind === 'ogm'
      ? { ...common, kind, entry: 'game.js', logical: { w: 320, h: 240 } }
      : { ...common, kind, rom: { system: 'gba', file: 'sample.gba', sram: 'srm' } };
  const stamp: HandheldGameStamp = {
    v: 1,
    gameId,
    buildId,
    slug,
    title,
    kind,
    installedAt,
    pakSha256: 'a'.repeat(64),
    pakSizeBytes: 2_048,
  };
  await put(dir, 'ogmpak.json', JSON.stringify(manifest));
  await put(player, 'shell/launch.sh', '#!/bin/sh\nOGM_ROOT=${OGM_ROOT:-/mnt/SDCARD/OGM}\n');
  await put(player, 'shell/config.json', JSON.stringify({ label: 'OGM', icon: 'icon.png', launch: 'launch.sh' }));
  await put(player, 'shell/icon.png', icon);
  await put(player, 'runtime/0.1.0/run.sh', '#!/bin/sh\n');
  await put(player, 'runtime/0.1.0/manifest.json', '{}');
  await put(player, 'runtime/0.1.0/bin/ogmrt', elf());
  return { root, player, pak: { dir, manifest, stamp } };
}

describe('handheld SD layouts', () => {
  it.each(HANDHELD_FIRMWARES)('builds a valid %s OGM layout, launcher and archive', async (fw) => {
    const { root, player, pak } = await fixture('ogm');
    const out = join(root, 'layout');
    const archive = join(root, 'layout.zip');
    const { files } = await buildLayout({ fw, playerDir: player, paks: [pak], out });
    const { launcherDir, iconPx } = FIRMWARE_LAYOUTS[fw];
    expect(files).toEqual(
      [
        `${launcherDir}/launch.sh`,
        ...(iconPx === null ? [] : [`${launcherDir}/config.json`, `${launcherDir}/icon.png`]),
        SD_MANIFEST,
        `OGM/games/dot-chase/${buildId}/credits.json`,
        `OGM/games/dot-chase/${buildId}/game.js`,
        `OGM/games/dot-chase/${buildId}/game.json`,
        `OGM/games/dot-chase/${buildId}/media/icon.png`,
        `OGM/games/dot-chase/${buildId}/ogmpak.json`,
        `OGM/games/dot-chase/${buildId}/portable.json`,
        'OGM/games/dot-chase/current',
        'OGM/runtime/0.1.0/bin/ogmrt',
        'OGM/runtime/0.1.0/manifest.json',
        'OGM/runtime/0.1.0/run.sh',
        'OGM/runtime/current',
      ].sort(),
    );
    expect(await readFile(join(out, 'OGM/games/dot-chase/current'), 'utf8')).toBe(`${buildId}\n`);
    expect(await validateLayout(out, fw)).toEqual([]);
    await zipLayout(out, archive);
    expect(await validateLayout(archive, fw)).toEqual([]);
    const second = join(root, 'repeated.zip');
    await zipLayout(out, second);
    expect(sha256(await readFile(archive))).toBe(sha256(await readFile(second)));
  });

  it.each(HANDHELD_FIRMWARES)('installs a synthetic GBA ROM and SRAM into %s native folders', async (fw) => {
    const { root, pak } = await fixture('rom');
    const out = join(root, 'layout');
    const { files } = await buildLayout({ fw, paks: [pak], out });
    const layout = FIRMWARE_LAYOUTS[fw];
    expect(files).toEqual(
      [
        SD_MANIFEST,
        `${layout.romDir}/Test- ROM-.gba`,
        `${layout.saveDir}/Test- ROM-.${layout.saveExtension}`,
        ...('boxArtDir' in layout ? [`${layout.boxArtDir}/Test- ROM-.png`] : []),
      ].sort(),
    );
    expect(await readFile(join(out, layout.saveDir, `Test- ROM-.${layout.saveExtension}`))).toEqual(
      Buffer.alloc(32_768, 5),
    );
    expect(await validateLayout(out, fw)).toEqual([]);
  });

  it('rebuilds inventory for a personal tree without changing the common layout', async () => {
    const { root, player, pak } = await fixture('ogm');
    const common = join(root, 'common');
    const out = join(root, 'personal');
    await buildLayout({ fw: 'spruce', playerDir: player, paks: [pak], out: common });
    const originalInventory = await readFile(join(common, SD_MANIFEST));
    await copyLayout(common, out, 'spruce', syntheticPair);
    expect(await readFile(join(common, SD_MANIFEST))).toEqual(originalInventory);
    await expect(stat(join(common, PAIR_FILE))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(await readFile(join(out, PAIR_FILE))).toEqual(syntheticPair);
    expect(JSON.parse(await readFile(join(out, SD_MANIFEST), 'utf8')).files[PAIR_FILE]).toEqual({
      sha256: sha256(syntheticPair),
      size: syntheticPair.length,
    });
    const archive = join(root, 'personal.zip');
    await zipLayout(out, archive);
    expect(await validateLayout(archive, 'spruce')).toEqual([]);
    const zip = await ZipReader.open(archive);
    try {
      expect(zip.entries.find(({ name }) => name === PAIR_FILE)?.mode).toBe(0o100600);
    } finally {
      await zip.close();
    }
  });

  it('validates and extracts an uploaded Player ZIP through the real CLI', async () => {
    const { root, player } = await fixture('ogm');
    const archive = join(root, 'player.zip');
    const out = join(root, 'verified-player');
    await zipLayout(player, archive);
    const result = await gm([
      'export',
      'handheld',
      'validate-player',
      archive,
      '--version',
      '0.1.0',
      '--out',
      out,
      '--json',
    ]);
    expect(result.code, result.err.join('\n')).toBe(0);
    expect(JSON.parse(result.out[0]!)).toMatchObject({ ok: true, playerVersion: '0.1.0', problems: [] });
    expect(await readFile(join(out, 'runtime/0.1.0/bin/ogmrt'))).toEqual(elf());

    const refused = join(root, 'mismatched-player');
    const wrongVersion = await gm([
      'export',
      'handheld',
      'validate-player',
      archive,
      '--version',
      '0.2.0',
      '--out',
      refused,
      '--json',
    ]);
    expect(wrongVersion.code).toBe(1);
    expect(JSON.parse(wrongVersion.out[0]!)).toMatchObject({ ok: false, problems: [{ code: 'version' }] });
    await expect(stat(refused)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it.each([
    ['crlf', (out: string) => put(out, 'App/OGM/launch.sh', '#!/bin/sh\r\nOGM_ROOT=/mnt/SDCARD/OGM\r\n')],
    ['exec-bit', (out: string) => chmod(join(out, 'App/OGM/launch.sh'), 0o644)],
    ['elf', (out: string) => put(out, 'OGM/runtime/0.1.0/bin/ogmrt', elf(0x3e))],
    ['config', (out: string) => put(out, 'App/OGM/config.json', '{"label":"OGM","launch":"missing.sh"}')],
    ['budget', (out: string) => truncate(join(out, 'OGM/games/dot-chase', buildId, 'game.js'), 30 * 1024 * 1024 + 1)],
    ['fat-name', (out: string) => put(out, 'Roms/GBA/Bad:Name.gba', 'blocked')],
    ['current', (out: string) => put(out, 'OGM/games/dot-chase/current', 'absent\n')],
    ['pak-sha', (out: string) => put(out, `OGM/games/dot-chase/${buildId}/game.js`, 'void 1;')],
    ['manifest', (out: string) => put(out, 'unrecorded.txt', 'unexpected')],
  ] as const)('reports %s when an otherwise valid tree is changed', async (code, modify) => {
    const { root, player, pak } = await fixture('ogm');
    const out = join(root, 'layout');
    await buildLayout({ fw: 'spruce', playerDir: player, paks: [pak], out });
    await modify(out);
    expect(await validateLayout(out, 'spruce')).toEqual(expect.arrayContaining([expect.objectContaining({ code })]));
  });
});
