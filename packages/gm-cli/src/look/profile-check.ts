import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isAbsolute, relative, resolve } from 'node:path';
import { profile, type Box, type Shape } from './profile.js';
import { reviewScreens, SCREEN, sheetPath } from './screens.js';

type Result = { screen: string; path: string; status: 'pass' | 'fail'; detail: string };
const MANIFEST = 'design/look-profiles.json';

/** Profile declarations are optional for games without controls to measure. Invalid declarations fail closed. */
export async function profileChecks(game: string, root: string): Promise<Result[]> {
  const file = resolve(game, MANIFEST);
  if (!existsSync(file)) return [];
  const path = relative(root, file).replaceAll('\\', '/');
  try {
    const entries: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(entries) || entries.length === 0) throw new Error('expected a non-empty array');
    return await Promise.all(
      entries.map(async (entry: unknown) => {
        if (!entry || typeof entry !== 'object') throw new Error('invalid profile');
        const e = entry as Record<string, unknown>;
        if (typeof e.screen !== 'string' || !SCREEN.test(e.screen) || (e.shape !== 'circle' && e.shape !== 'capsule'))
          throw new Error('invalid screen or shape');
        const image = (value: unknown) => {
          if (typeof value !== 'string' || isAbsolute(value)) throw new Error('invalid image path');
          const resolved = resolve(game, value),
            rel = relative(game, resolved);
          if (rel.startsWith('..') || isAbsolute(rel)) throw new Error('image path escapes game');
          return resolved;
        };
        const box = (value: unknown): Box => {
          if (
            !Array.isArray(value) ||
            value.length !== 4 ||
            value.some((n: unknown) => typeof n !== 'number' || !Number.isFinite(n))
          )
            throw new Error('box must be [x,y,w,h]');
          return { x: value[0], y: value[1], w: value[2], h: value[3] };
        };
        const reference = image(e.reference),
          render = image(e.render);
        const approved = reviewScreens(game).find((screen) => screen.name === e.screen);
        if (!approved?.target || resolve(game, approved.target) !== reference)
          throw new Error('reference is not the approved target');
        const sheet = resolve(game, sheetPath(e.screen));
        const provenance = JSON.parse(readFileSync(`${sheet}.json`, 'utf8')) as Record<string, unknown>;
        const hash = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
        if (
          provenance.sheet !== hash(sheet) ||
          provenance.target !== hash(reference) ||
          provenance.still !== hash(render)
        )
          throw new Error('profile images do not match the current screen sheet');
        const result = await profile(reference, render, e.shape as Shape, box(e.refBox), box(e.candBox));
        return {
          screen: e.screen,
          path,
          status: result.ok ? ('pass' as const) : ('fail' as const),
          detail: `${e.screen}: rim correlation ${result.rimCorrelation.toFixed(3)}, modulation gap ${result.modulationGap.toFixed(3)}`,
        };
      }),
    );
  } catch (error) {
    return [
      {
        screen: '',
        path,
        status: 'fail',
        detail: `invalid profile: ${error instanceof Error ? error.message : String(error)}`,
      },
    ];
  }
}
