// @vitest-environment jsdom
import type { GameManifest, HostApi } from '@ogm/contracts';
import { afterEach, expect, it, vi } from 'vitest';

import { boot } from '../core/boot.js';
import { bootMgba } from './boot.js';

vi.mock('../core/boot.js', () => ({ boot: vi.fn() }));
vi.mock('./standalone.js', () => ({ installStandaloneHost: vi.fn() }));
vi.mock('./first-frame.js', () => ({ observeFirstFrame: () => () => {} }));

afterEach(() => vi.unstubAllGlobals());

it('provides playback controls after startup and reapplies settings after a save restarts the core', async () => {
  document.body.innerHTML = '<div id="game"></div>';
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('performance', { mark() {} });
  const viewport = { w: 800, h: 600, dpr: 1, safe: { top: 0, right: 0, bottom: 0, left: 0 } };
  const host = {
    capabilities: new Set<string>(),
    settings: { onChange: () => () => {} },
    viewport: { current: () => viewport, onChange: () => () => {} },
  } as unknown as HostApi;
  const runtime = { host, attachInput() {}, onStep() {}, hooks: {}, send() {} };
  let game: { restore(save: { saveSchemaVersion: number; data: string }): void; dispose(): void } | undefined;
  vi.mocked(boot).mockImplementation(async (module) => {
    game = (await module.mount(host, module.designSchema.parse(undefined))) as typeof game;
    return runtime as unknown as Awaited<ReturnType<typeof boot>>;
  });
  const changes: string[] = [];
  const manager = {
    FS: { analyzePath: () => ({ exists: true }), writeFile() {} },
    getSaveFilePath: () => 'probe.srm',
    loadSaveFiles: () => changes.push('load'),
    restart: () => changes.push('restart'),
    setFastForwardRatio: (rate: number) => changes.push(`ratio ${rate}`),
    toggleFastForward: (active: number) => changes.push(`fast-forward ${active}`),
  };
  const ejs = window as unknown as Window & {
    EJS_emulator: { started: boolean; fileName: string; setVolume(): void; gameManager: typeof manager };
    EJS_beforeStart(): Promise<void>;
    EJS_onGameStart(): void;
  };
  ejs.EJS_emulator = { started: false, fileName: 'probe.gba', setVolume() {}, gameManager: manager };

  try {
    await bootMgba({
      build: 'test',
      manifest: { inputs: { actions: {} } } as GameManifest,
      restoreWaitMs: 0,
      onPlaybackStarted: (controls) => {
        controls.setFastForwardRatio(2);
        controls.toggleFastForward(1);
      },
    });
    await ejs.EJS_beforeStart();
    expect(changes).toEqual([]);
    ejs.EJS_emulator.started = true;
    ejs.EJS_onGameStart();
    expect(changes).toEqual(['ratio 2', 'fast-forward 1']);

    game!.restore({ saveSchemaVersion: 1, data: btoa('\x07') });
    expect(changes).toEqual(['ratio 2', 'fast-forward 1', 'load', 'restart', 'ratio 2', 'fast-forward 1']);
  } finally {
    game?.dispose();
  }
});
