import { describe, expect, it } from 'vitest';

import {
  buildReport,
  checkReport,
  initialSteps,
  reportStem,
  summarizeReport,
  type BlobsSample,
  type BringupSteps,
  type FrameBench,
} from '../js/bringup/report.js';

function frame(mode: FrameBench['mode'], p95Ms = 24.1): FrameBench {
  return { mode, clock: 'game', clockMHz: 1400, p50Ms: p95Ms - 1, p95Ms, fps: 45 };
}

function deviceSteps(): BringupSteps {
  const steps = initialSteps(false);
  steps.at = '2026-12-12T17:03:10.000Z';
  steps.memAvailableDuringBenchKb = 71_000;
  steps.presenters.fbdev = {
    available: true,
    orientationOk: true,
    rotate180: true,
    size: { width: 752, height: 560 },
    frames: [frame('640x480'), frame('752x560')],
  };
  for (const row of steps.buttons) {
    if (!row.target.startsWith('vol-')) row.got = [row.expected];
  }
  return steps;
}

describe('Mini Flip hardware verdict', () => {
  it('accepts measured hardware when all required gates pass without audio, Wi-Fi, or volume buttons', () => {
    const steps = deviceSteps();
    steps.audio.heard = false;
    steps.signMs = { p50: 240, max: 245 };
    expect(buildReport('', steps).verdict).toEqual({ go: true, reasons: [] });
  });

  it('uses the game-clock p95 of the 640×480 measurement', () => {
    const steps = deviceSteps();
    steps.presenters.fbdev.frames = [
      frame('640x480', 41),
      { ...frame('640x480', 20), clock: 'ui' },
      frame('752x560', 20),
    ];
    expect(buildReport('', steps).verdict).toEqual({
      go: false,
      reasons: ['frame p95 41.0 ms > 33.3 ms'],
    });
  });

  it('accepts another presenter that passed orientation and supplies a faster measurement', () => {
    const steps = deviceSteps();
    steps.presenters.fbdev.orientationOk = false;
    steps.presenters.fbdev.frames = [frame('640x480', 40)];
    steps.presenters.sdl2 = {
      ...steps.presenters.fbdev,
      orientationOk: true,
      frames: [frame('640x480', 30)],
    };
    expect(buildReport('', steps).verdict.go).toBe(true);
    steps.presenters.sdl2.orientationOk = false;
    expect(buildReport('', steps).verdict.reasons).toContain('no presenter verified upright');
  });

  it('uses the upright presenter for the speed gate and retains faster raw results', () => {
    const steps = deviceSteps();
    steps.presenters.fbdev.orientationOk = false;
    steps.presenters.fbdev.frames = [frame('640x480', 20)];
    steps.presenters.sdl2 = {
      ...steps.presenters.fbdev,
      orientationOk: true,
      frames: [frame('640x480', 41)],
    };
    const report = buildReport('', steps);
    expect(report.verdict.reasons).toEqual(['frame p95 41.0 ms > 33.3 ms']);
    expect(summarizeReport(report)).toContain('p95 20.0 ms');
  });

  it.each([null, 0, 1600])('requires a confirmed game clock even when the raw timing is fast (%s MHz)', (clockMHz) => {
    const steps = deviceSteps();
    steps.presenters.fbdev.frames = [{ ...frame('640x480', 20), clockMHz }];
    expect(buildReport('', steps).verdict.reasons).toEqual([
      '640×480 needs an upright presenter timed at or below 1400 MHz',
    ]);
  });

  it('reports low available memory and missing Menu separately', () => {
    const steps = deviceSteps();
    steps.memAvailableDuringBenchKb = 52_000;
    steps.buttons.find((row) => row.target === 'menu')!.got = [];
    expect(buildReport('', steps).verdict.reasons).toEqual([
      'available memory 52000 KB, need 65,536 KB',
      'menu not delivered',
    ]);
  });

  it('records a distinct remap, then rejects an ambiguous physical mapping', () => {
    const steps = deviceSteps();
    steps.buttons.find((row) => row.target === 'l2')!.got = [104];
    const distinct = buildReport('', steps);
    expect(distinct.buttons.find(({ target }) => target === 'l2')).toMatchObject({
      expected: 15,
      got: [104],
      match: false,
    });
    expect(distinct.verdict.go).toBe(true);

    steps.buttons.find((row) => row.target === 'r2')!.got = [104];
    expect(buildReport('', steps).verdict.reasons).toEqual(
      expect.arrayContaining(['l2 shares evdev code 104', 'r2 shares evdev code 104']),
    );
  });

  it('keeps synthetic hardware out of the device verdict', () => {
    const steps = deviceSteps();
    steps.emulated = true;
    expect(buildReport('', steps).verdict.reasons).toEqual(['emulated run requires device measurements']);
  });
});

describe('Blobs feasibility', () => {
  function stepsWithBlobs(): BringupSteps {
    const steps = deviceSteps();
    const styles = ['colour-pair', 'tetromino'] as const;
    const levels = [1, 2, 3, 4, 5] as const;
    const samples = styles.flatMap((style) =>
      levels.map((level): BlobsSample => ({
        style,
        level,
        roundTickLimit: 6000,
        ticks: 1500,
        stalled: false,
        rulesMsPerTick: 2,
        search: { samples: 15, p50Ms: 300, p90Ms: 350, maxMs: level < 4 ? 400 : 1800 },
        placementBudgetMs: 350,
        deadlineMisses: level < 4 ? 0 : 3,
      })),
    );
    steps.blobs = { execution: 'worker-process', revision: 'c1dbef8', clockMHz: 1400, samples };
    return steps;
  }

  it('keeps levels four and five in the data while gating levels one through three', () => {
    const report = buildReport('', stepsWithBlobs());
    expect(report.blobs?.samples).toHaveLength(10);
    expect(report.blobsVerdict).toEqual({ go: true, reasons: [] });
  });

  it('keeps core-pinned timings without treating them as a worker transport measurement', () => {
    const steps = stepsWithBlobs();
    steps.blobs!.execution = 'core-pinned';
    const report = checkReport(buildReport('', steps));
    expect(report.blobs?.execution).toBe('core-pinned');
    expect(report.blobsVerdict.reasons).toEqual(['CPU worker timing unverified']);
  });

  it('requires worker timing, the real placement window, and enough time for rules and presentation', () => {
    const steps = stepsWithBlobs();
    const bench = steps.blobs!;
    bench.execution = 'serial';
    bench.clockMHz = 1500;
    bench.samples[0].deadlineMisses = 1;
    steps.presenters.fbdev.frames = [frame('640x480'), frame('752x560', 31)];
    const report = buildReport('', steps);
    expect(report.blobsVerdict.reasons).toEqual([
      'CPU worker timing unverified',
      'Blobs spike needs timing at or below 1400 MHz',
      'colour-pair CPU 1 missed the placement window on 1 of 15 searches',
      '752×560 frame p95 plus two rules ticks exceeds 33.3 ms',
    ]);
    expect(report.verdict.go).toBe(true);
  });
});

describe('bring-up report', () => {
  it('merges shell probes and interactive measurements and preserves why a TLS probe failed', () => {
    const sys = [
      '### uname',
      'Linux firmware 4.9.84',
      '### firmware',
      'name=spruce',
      'version=4.7.0',
      '### fw',
      'miyoo_version=202510011046',
      '### meminfo_idle',
      'MemTotal: 128000 kB',
      'MemAvailable: 80000 kB',
      '### fb',
      'virtual_size=752,1120',
      'mode=unavailable',
      'stride=3008',
      'bits_per_pixel=32',
      'modes=U:752x560p-60',
      '### date',
      '1970-01-01T00:00:12Z',
      '### wifi',
      'wlan0=1',
      '### tls',
      'github=000 0.04',
      'github_exit=60',
      '### audio',
      'sink=oss',
    ].join('\n');
    const report = buildReport(sys, deviceSteps());

    expect(report.firmware).toEqual({
      name: 'spruce',
      version: '4.7.0',
      miyooVersion: '202510011046',
    });
    expect(report.kernel).toBe('Linux firmware 4.9.84');
    expect(report.fb).toEqual({ mode: '752x560', bpp: 32, stride: 3008, yresVirtual: 1120 });
    expect(report.memory).toEqual({
      memTotalKb: 128_000,
      memAvailableIdleKb: 80_000,
      memAvailableDuringBenchKb: 71_000,
    });
    expect(report.net).toMatchObject({
      wlan0: true,
      tlsGithub: '000',
      tlsGithubSeconds: 0.04,
      tlsGithubExit: 60,
      tlsOgm: null,
      clockYear: 1970,
      clockReset: true,
    });
    expect(report.audio.sink).toBe('oss');
    expect(checkReport(JSON.parse(JSON.stringify(report)))).toEqual(report);
    expect(reportStem(report)).toBe('report-20261212-170310');
    expect(summarizeReport(report)).toContain('Free RAM  71000 KB');
  });

  it('rejects reports with an omitted target, missing fields, or an edited verdict', () => {
    const report = buildReport('', deviceSteps());
    expect(() => checkReport({ ...report, buttons: report.buttons.slice(1) })).toThrow(/missing button targets/);
    expect(() => checkReport({ ...report, firmware: undefined })).toThrow();
    expect(() => checkReport({ ...report, verdict: { go: false, reasons: [] } })).toThrow(/verdict does not match/);
  });
});
