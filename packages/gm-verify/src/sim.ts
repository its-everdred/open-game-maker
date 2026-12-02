import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { launch, openGame } from './browser.js';
import type { InputScript } from './inputs.js';
import {
  numericProbes,
  pacingSummary,
  probeCsv,
  probePlotSvg,
  traceProbes,
  type PacingProbes,
  type PacingSummary,
} from './probe-trace.js';
import { scenarioUrl } from './run.js';
import { acquireSlot, type SemaphoreOptions } from './semaphore.js';

export type SimOptions = {
  /** The served game build. */
  url: string;
  outDir: string;
  seconds: number;
  scenario?: string;
  seed?: number;
  /** Probe names to plot; every numeric probe when absent. */
  probes?: string[];
  inputs?: InputScript;
  pacing?: PacingProbes;
  software: boolean;
  slots?: SemaphoreOptions;
  readyTimeoutMs?: number;
};

export type SimResult = {
  csv: string;
  plot: string;
  ticks: number;
  plotted: string[];
  pacing: PacingSummary;
};

export const SIM_RESULT = 'sim.json';

/**
 * A pacing and economy run: boots the build bare at the phone size (in a scenario, seeded), steps it tick by tick for
 * `seconds` as fast as the page allows, and writes `sim.csv` (every probe per tick), `sim.svg` (a plot of the numeric
 * probes over time) and `sim.json` (this result, with the pacing summary).
 */
export async function simulate(options: SimOptions): Promise<SimResult> {
  const slot = await acquireSlot(options.slots);
  const browser = await launch(options.software);
  try {
    const game = await openGame(browser, scenarioUrl(options.url, options.scenario, options.seed), {
      viewport: 'phone',
      tier: 'mobile',
      readyTimeoutMs: options.readyTimeoutMs,
    });
    try {
      const rows = await traceProbes(game.hooks, options.seconds, options.inputs);
      const plotted = numericProbes(rows, options.probes);
      mkdirSync(options.outDir, { recursive: true });
      writeFileSync(join(options.outDir, 'sim.csv'), probeCsv(rows));
      writeFileSync(join(options.outDir, 'sim.svg'), probePlotSvg(rows, plotted));
      const result: SimResult = {
        csv: 'sim.csv',
        plot: 'sim.svg',
        ticks: rows.length,
        plotted,
        pacing: pacingSummary(rows, options.pacing),
      };
      writeFileSync(join(options.outDir, SIM_RESULT), `${JSON.stringify(result, null, 2)}\n`);
      return result;
    } finally {
      await game.close();
    }
  } finally {
    await browser.close().catch(() => {});
    slot.release();
  }
}
