import { posix } from 'node:path';

import type { GmContext } from './command.js';
import { markdownSection } from './decision-inventory.js';
import { hasAddedRawHex, referencesLibrary } from './game-ui-analysis.js';
import { designGate } from './look/design-gate.js';
import { workRead } from './work-io.js';

type Issue = { number: number; labels: { name: string }[]; body?: string | null };
type UiLibrary = { gallery: string; sources: string[]; components: string[] };

const code = /\.(?:[cm]?[jt]sx?|css|scss|html)$/i;
const testFile = /(?:^|\/)(?:tests?|__tests__|fixtures?)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const uiFile =
  /(?:^|\/)(?:ui|hud|menus?|screens?)(?:\/|[.\-_])|(?:button|panel|hud|menu|screen)[^/]*\.[^.]+$|\.(?:css|scss|html)$/i;
/** Only relative paths within the game may identify its library. */
function libraryPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value || value.includes('\\') || value.includes('\0') || value.startsWith('/'))
    return null;
  const path = posix.normalize(value);
  return path === '.' || path === '..' || path.startsWith('../') ? null : path.replace(/\/$/, '');
}

function parseLibrary(text: string): UiLibrary | null {
  try {
    const value = JSON.parse(text) as { gallery?: unknown; sources?: unknown; components?: unknown } | null;
    const gallery = libraryPath(value?.gallery);
    if (!value || !gallery) return null;
    if (
      value.sources !== undefined &&
      (!Array.isArray(value.sources) || !value.sources.every((item) => libraryPath(item)))
    )
      return null;
    if (
      value.components !== undefined &&
      (!Array.isArray(value.components) || !value.components.every((item: unknown) => typeof item === 'string'))
    )
      return null;
    return {
      gallery,
      sources: ((value.sources ?? []) as string[]).map((source) => libraryPath(source)!),
      components: (value.components ?? []) as string[],
    };
  } catch {
    return null;
  }
}

export async function gameUiPrCheck(
  ctx: GmContext,
  base: string,
  changed: string[],
  issues: Issue[],
  body: string,
): Promise<{ problems: string[]; warnings: string[] }> {
  const problems: string[] = [];
  const warnings: string[] = [];
  const uiIssues = issues.filter((issue) => issue.labels.some((label) => label.name.toLowerCase() === 'role:ui'));
  if (!uiIssues.length) return { problems, warnings };
  const gameFiles = changed.filter(
    (file) =>
      /^games\/[^/]+\/(?:(?:src|public)\/.*|index\.html)$/.test(file) && code.test(file) && !testFile.test(file),
  );
  const pointerFiles = changed.filter((file) => /^games\/[^/]+\/design\/ui-library\.json$/.test(file));
  const games = [...new Set([...gameFiles, ...pointerFiles].map((file) => file.split('/')[1]!))];
  const evidenceGames = changed.filter((file) => /^games\/[^/]+\/design\//.test(file));
  const needsEvidence = games.length > 0 || evidenceGames.length > 0;
  for (const game of games) {
    const prefix = `games/${game}/`;
    const pointer = `${prefix}design/ui-library.json`;
    const show = async (revision: string, file: string) => {
      const entries = await workRead(ctx, 'git', ['-C', ctx.cwd, 'ls-tree', '--name-only', '-z', revision, '--', file]);
      if (!entries.split('\0').includes(file)) return null;
      return workRead(ctx, 'git', ['-C', ctx.cwd, 'show', `${revision}:${file}`]);
    };
    const raw = await show('HEAD', pointer);
    if (raw === null) {
      if ((await show(base, pointer)) !== null) problems.push(`${game}: declared UI library was removed`);
      else warnings.push(`${game}: no UI library declared; game UI library gate could not check this game`);
      continue;
    }
    const library = parseLibrary(raw);
    if (!library) {
      problems.push(`${game}: invalid UI library declaration in ${pointer}`);
      continue;
    }
    const entries = [library.gallery, ...library.sources];
    for (const entry of entries) {
      try {
        await workRead(ctx, 'git', ['-C', ctx.cwd, 'cat-file', '-e', `HEAD:${prefix}${entry}`]);
      } catch {
        problems.push(`${game}: UI library path does not exist: ${prefix}${entry}`);
      }
    }
    const sourcePaths = library.sources.map((source) => `${prefix}${source}`);
    const libraryPaths = [pointer, `${prefix}${library.gallery}`, ...sourcePaths];
    const withinLibrary = (file: string) =>
      libraryPaths.some((entry) => file === entry || file.startsWith(`${entry}/`));
    let used = changed.some(withinLibrary);
    for (const file of gameFiles.filter((entry) => entry.startsWith(prefix))) {
      const content = await show('HEAD', file);
      if (content === null) continue; // A deletion cannot introduce a new colour or use a component.
      const diff = await workRead(ctx, 'git', [
        '-C',
        ctx.cwd,
        'diff',
        '--no-ext-diff',
        '--no-color',
        '--unified=0',
        `${base}...HEAD`,
        '--',
        file,
      ]);
      if (!withinLibrary(file) && referencesLibrary(file, content, diff, sourcePaths, library.components)) used = true;
      if (
        (uiFile.test(file) || file.startsWith(`${prefix}public/`)) &&
        hasAddedRawHex(file, content, diff, withinLibrary(file))
      )
        problems.push(`${game}: raw hex colour added outside UI token definitions in ${file}`);
    }
    if (!used) problems.push(`${game}: UI change must touch or use its declared UI library`);
  }
  if (needsEvidence) {
    const review = markdownSection(body, 'UI review') ?? '';
    const critique = /^[ \t]*(?:[-*][ \t]*)?Impeccable:[ \t]*(\S.*)$/im.exec(review)?.[1]?.trim();
    if (!critique || /^(?:none|n\/?a|todo|tbd|pending|<.*>)\.?$/i.test(critique))
      problems.push('Add ## UI review with an Impeccable: critique notes line');
    for (const issue of uiIssues) {
      const result = designGate(
        ctx.cwd,
        issue.labels.map((label) => label.name),
        issue.body ?? '',
      );
      if (result.applies && !result.ok) problems.push(`#${issue.number}: ${result.reason}`);
      if (result.applies && result.ok) {
        const design = /^[ \t]*(?:[-*][ \t]*)?Design:[ \t]*(\S.*)$/im.exec(review)?.[1] ?? '';
        const tracked: string[] = [];
        for (const source of result.sources) {
          const listing = await workRead(ctx, 'git', ['-C', ctx.cwd, 'ls-tree', '-r', '-z', 'HEAD', '--', source]);
          if (listing.split('\0').some((entry) => /^100(?:644|755) blob [a-f0-9]+\t/.test(entry))) tracked.push(source);
        }
        if (!tracked.length) problems.push(`#${issue.number}: no tracked regular design source at HEAD`);
        else if (!tracked.some((source) => design.includes(source)))
          problems.push(`#${issue.number}: UI review needs Design: with an approved design source path`);
      }
    }
  }
  return { problems, warnings };
}
