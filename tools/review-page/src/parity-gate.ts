import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

type Rect = { x: number; y: number; w: number; h: number };
type Score = { ssim: number; meanColour: number; pass: boolean };
interface Frame {
  width: number;
  height: number;
  image?: Score;
  parts?: Record<string, { pass: boolean; delta?: Rect; image?: Score; error?: string }>;
  pass: boolean;
  sheet?: string;
}
/** The subset of `gm design parity`'s parity.json (version 1) the gate reads. */
export interface ParityReport {
  version: number;
  game: string;
  screen: string;
  build: string | null;
  frames: Frame[];
  pass: boolean;
}
export interface GateScreen {
  game: string;
  name: string;
  target?: string;
  source?: string;
}

export type ParityVerdict =
  | { kind: 'skip' }
  | { kind: 'pass'; sheets: string[] }
  | { kind: 'refuse'; reason: string }
  | { kind: 'design'; screen: GateScreen };

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : undefined);

/** Screens recorded in the games checkout's review decisions, across every game. */
export function decisionScreens(checkout: string): GateScreen[] {
  const games = join(checkout, 'games');
  if (!existsSync(games)) return [];
  return readdirSync(games).flatMap((game) => {
    const file = join(games, game, 'review', 'decisions.json');
    if (!existsSync(file)) return [];
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as {
      screens?: Record<string, { target?: unknown; source?: unknown }>;
    };
    return Object.entries(parsed.screens ?? {}).map(([name, entry]) => ({
      game,
      name,
      ...(text(entry?.target) ? { target: entry.target as string } : {}),
      ...(text(entry?.source) ? { source: entry.source as string } : {}),
    }));
  });
}

/** A screen belongs to a ticket when its approved target or design source sits in that ticket's review folder. */
export function ticketScreen(screens: GateScreen[], ticket: number): GateScreen | undefined {
  const folder = new RegExp(`(?:^|/)${ticket}/`);
  return screens.find((screen) => [screen.target, screen.source].some((path) => !!path && folder.test(path)));
}

function deltas(report: ParityReport): string {
  const found = report.frames.flatMap((frame) => {
    const size = `${frame.width}x${frame.height}`;
    const parts = Object.entries(frame.parts ?? {})
      .filter(([, part]) => !part.pass)
      .map(([name, part]) =>
        part.error
          ? `${size} ${name}: ${part.error}`
          : `${size} ${name}: ${part.delta ? `off x${part.delta.x} y${part.delta.y} w${part.delta.w} h${part.delta.h} px` : 'missing'}${part.image ? `, ssim ${part.image.ssim.toFixed(3)}, colour ${part.image.meanColour.toFixed(1)}` : ''}`,
      );
    const image =
      frame.image && !frame.image.pass
        ? [`${size} frame: ssim ${frame.image.ssim.toFixed(3)}, colour ${frame.image.meanColour.toFixed(1)}`]
        : [];
    return [...image, ...parts];
  });
  if (!found.length) return 'parity report fails';
  return found.slice(0, 8).join('; ') + (found.length > 8 ? `; ${found.length - 8} more` : '');
}

/**
 * Decide whether a game UI round may become a card. Only a round with an approved mock or design source is gated
 * (Kevin 2026-12-05); every other card passes untouched without reading anything.
 */
export function parityVerdict(input: {
  labels: readonly string[];
  ticket: number;
  reportPath?: string;
  play?: string;
  screens: () => GateScreen[];
  permitted: (path: string) => boolean;
}): ParityVerdict {
  const { labels } = input;
  const design = labels.includes('role:design');
  if (!labels.includes('role:ui') && !design) return { kind: 'skip' };
  // A design pass round shows the design itself; there is no live build to compare yet.
  if (design && !labels.includes('design:approved')) return { kind: 'skip' };
  let report: ParityReport | undefined;
  let unreadable: string | undefined;
  if (input.reportPath) {
    const path = resolve(input.reportPath);
    if (!existsSync(path) || !input.permitted(path)) unreadable = 'parity report is missing or outside the media roots';
    else {
      try {
        report = JSON.parse(readFileSync(path, 'utf8')) as ParityReport;
      } catch {
        unreadable = 'parity report is not valid JSON';
      }
    }
  }
  const screens = input.screens();
  const screen = report
    ? screens.find((item) => item.game === report.game && item.name === report.screen)
    : ticketScreen(screens, input.ticket);
  if (!design && !input.reportPath && !screen?.target && !screen?.source) return { kind: 'skip' };
  if (!design && !input.reportPath && screen && !screen.source) return { kind: 'design', screen };
  if (!report) return { kind: 'refuse', reason: unreadable ?? 'no parity report' };
  if (report.version !== 1 || !Array.isArray(report.frames) || !report.frames.length)
    return { kind: 'refuse', reason: 'parity report is incomplete' };
  if (!report.build) return { kind: 'refuse', reason: 'parity report is not for a published build' };
  const playBuild = input.play ? new URL(input.play).searchParams.get('build') : null;
  if (playBuild && playBuild !== report.build)
    return { kind: 'refuse', reason: `parity report is for build ${report.build}, the round plays ${playBuild}` };
  if (report.pass !== true || !report.frames.every((frame) => frame.pass === true))
    return { kind: 'refuse', reason: deltas(report) };
  const sheets = report.frames.flatMap((frame) =>
    frame.sheet ? [join(dirname(resolve(input.reportPath!)), frame.sheet)] : [],
  );
  if (sheets.length !== report.frames.length) return { kind: 'refuse', reason: 'parity sheet is missing' };
  return { kind: 'pass', sheets };
}
