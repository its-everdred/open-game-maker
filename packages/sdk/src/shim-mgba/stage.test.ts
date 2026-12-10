// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { EMULATORJS_VERSION, patchCoreGlue, patchEmulator, patchGameManager, stageMgbaRuntime } from './stage.js';

// The anchors each patch rewrites, as they appear in EmulatorJS 4.2.3.
const emulatorSource = [
  'class EmulatorJS {',
  '    downloadGameCore() {',
  '        this.downloadFile(...); // 7z extractor needs eval',
  '    }',
  '    initGameCore(js, wasm, thread) {',
  '        script.src = URL.createObjectURL(new Blob([js], { type: "application/javascript" }));',
  '    }',
  '    setup() {',
  '        this.addEventListener(this.elements.parent, "keydown keyup", this.keyChange.bind(this));',
  '        this.gamepad = new GamepadHandler();',
  '        if (this.debug || (window.location && ["localhost", "127.0.0.1"].includes(location.hostname))) this.checkForUpdates();',
  '        a = !window.localStorage || this.config.disableLocalStorage;',
  '        b = !window.localStorage || this.config.disableLocalStorage;',
  '        c = !window.localStorage || this.config.disableLocalStorage;',
  '        d = window.localStorage && !this.config.disableLocalStorage;',
  '    }',
  '    async start() {',
  '            await this.downloadGamePatch();\n            this.startGame();',
  '    }',
  '}',
].join('\n');
const managerSource =
  '"audio_latency = 64\\n" +\nthis.FS.mount(this.FS.filesystems.IDBFS, { autoPersist: true }, "/data/saves");';
const glueSource = 'navigator.wakeLock.request("screen");';

describe('EmulatorJS patches for the OGM host', () => {
  it('loads the staged core without blob: scripts or eval and leaves input to the host', () => {
    const patched = patchEmulator(emulatorSource);
    expect(patched).not.toContain('createObjectURL');
    expect(patched).not.toContain('downloadFile');
    expect(patched).toContain('cores/mgba_libretro.wasm');
    expect(patched).toContain('script.src = this.config.dataPath + "cores/mgba_libretro.js";');
    expect(patched).not.toContain('keydown keyup');
    expect(patched).toContain('this.gamepad.terminate();');
    expect(patched).not.toContain('checkForUpdates');
    expect(patched).not.toContain('!window.localStorage || this.config');
    expect(patched).toContain('await window.EJS_beforeStart();\n            this.startGame();');
  });

  it('keeps saves in memory and unblocks audio, and handles a denied wake lock', () => {
    const manager = patchGameManager(managerSource);
    expect(manager).toContain('MEMFS');
    expect(manager).not.toContain('IDBFS');
    expect(manager).toContain('audio_sync = false');
    expect(patchCoreGlue(glueSource)).toContain('.catch(() => null)');
  });

  it('refuses an EmulatorJS build whose anchors moved', () => {
    expect(() => patchEmulator('class EmulatorJS {}')).toThrow(/core loader/u);
    expect(() => patchGameManager('nothing')).toThrow(/audio configuration/u);
    expect(() => patchCoreGlue('nothing')).toThrow(/Wake Lock/u);
  });
});

describe('stageMgbaRuntime', () => {
  let dir: string | undefined;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  async function fixture(version = EMULATORJS_VERSION, romBytes = 'rom') {
    dir = await mkdtemp(join(tmpdir(), 'shim-mgba-'));
    const game = join(dir, 'game');
    const ejs = join(game, 'node_modules/@emulatorjs/emulatorjs');
    const files: Record<string, string> = {
      'package.json': JSON.stringify({ name: '@emulatorjs/emulatorjs', version }),
      LICENSE: 'GPL',
      'data/loader.js': '',
      'data/cores/mgba_libretro.js': glueSource,
      'data/src/GameManager.js': managerSource,
      'data/src/emulator.js': emulatorSource,
    };
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(ejs, path)), { recursive: true });
      await writeFile(join(ejs, path), text);
    }
    const sha = createHash('sha256').update('rom').digest('hex');
    await mkdir(join(dir, 'blobs/blobs/sha256'), { recursive: true });
    await writeFile(join(dir, 'blobs/blobs/sha256', sha), romBytes);
    await writeFile(join(game, 'package.json'), '{}');
    await writeFile(
      join(game, 'assets.lock.json'),
      JSON.stringify({ assets: [{ id: 't3:x/rom', source: 'blob', path: 'runtime/game.gba', sha256: sha }] }),
    );
    await writeFile(join(game, 'report.json'), '{}');
    await writeFile(join(game, 'license.txt'), 'MPL');
    return {
      gameDir: game,
      blobs: { root: join(dir, 'blobs'), ids: ['t3:x/rom'] },
      coreReport: join(game, 'report.json'),
      coreLicense: join(game, 'license.txt'),
    };
  }

  it('stages the patched runtime, the verified ROM and the licences under public/runtime', async () => {
    const options = await fixture();
    await stageMgbaRuntime(options);
    const runtime = join(options.gameDir, 'public/runtime');
    expect(await readFile(join(runtime, 'game.gba'), 'utf8')).toBe('rom');
    expect(await readFile(join(runtime, 'data/src/GameManager.js'), 'utf8')).toContain('MEMFS');
    expect(await readFile(join(runtime, 'data/cores/mgba-license.txt'), 'utf8')).toBe('MPL');
    expect(await readFile(join(runtime, 'data/emulatorjs-license.txt'), 'utf8')).toBe('GPL');
  });

  it('refuses a different EmulatorJS version and a corrupt blob', async () => {
    await expect(stageMgbaRuntime(await fixture('4.3.0'))).rejects.toThrow(/not the supported/u);
    await rm(dir!, { recursive: true, force: true });
    await expect(stageMgbaRuntime(await fixture(EMULATORJS_VERSION, 'tampered'))).rejects.toThrow(/Corrupt blob/u);
  });
});
