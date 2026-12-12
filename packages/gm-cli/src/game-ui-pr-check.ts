import { posix } from 'node:path';

import type { GmContext } from './command.js';
import { markdownSection } from './decision-inventory.js';
import { designGate } from './look/design-gate.js';
import { workRead } from './work-io.js';

type Issue = { number: number; labels: { name: string }[]; body?: string | null };
type UiLibrary = { gallery: string; sources: string[]; components: string[] };

const code = /\.(?:[cm]?[jt]sx?|css|scss|html)$/i;
const testFile = /(?:^|\/)(?:tests?|__tests__|fixtures?)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const uiFile =
  /(?:^|\/)(?:ui|hud|menus?|screens?)(?:\/|[.\-_])|(?:button|panel|hud|menu|screen)[^/]*\.[^.]+$|\.(?:css|scss|html)$/i;
const hex =
  /#[a-f\d]{8}(?![\w-])|#[a-f\d]{6}(?![\w-])|#[a-f\d]{4}(?![\w-])|#[a-f\d]{3}(?![\w-])|\b0x[a-f\d]{6}(?:[a-f\d]{2})?(?![\w-])/i;

/** Only relative paths within the game may identify its library. */
function libraryPath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    !value.includes('\\') &&
    !value.startsWith('/') &&
    !value.split('/').some((part) => part === '..' || part === '.' || part === '')
  );
}

function parseLibrary(text: string): UiLibrary | null {
  try {
    const value = JSON.parse(text) as { gallery?: unknown; sources?: unknown; components?: unknown } | null;
    if (!value || !libraryPath(value.gallery)) return null;
    if (value.sources !== undefined && (!Array.isArray(value.sources) || !value.sources.every(libraryPath)))
      return null;
    if (
      value.components !== undefined &&
      (!Array.isArray(value.components) || !value.components.every((item: unknown) => typeof item === 'string'))
    )
      return null;
    return {
      gallery: value.gallery,
      sources: (value.sources ?? []) as string[],
      components: (value.components ?? []) as string[],
    };
  } catch {
    return null;
  }
}

function referencesLibrary(file: string, text: string, sources: string[], components: string[]): boolean {
  // Component entries start with their class name, e.g. "gc-chip (HUD chip)".
  for (const component of components) {
    const name = /^([A-Za-z_][\w-]*)\b/.exec(component)?.[1];
    if (!name) continue;
    const token = new RegExp(`(?:^|[^\\w-])${name}(?![\\w-])`);
    if (
      text.split('\n').some((line) => {
        const value = line.trim();
        return (
          !/^(?:\/\/|\/\*|\*|<!--)/.test(value) &&
          token.test(value) &&
          (/\b(?:class(?:Name|List)?|querySelector(?:All)?|getElementsByClassName)\b/i.test(value) ||
            (/\.(?:css|scss)$/i.test(file) && value.includes(`.${name}`)))
        );
      })
    )
      return true;
  }
  const imports = text.matchAll(/(?:\bfrom\s*|\bimport\s*|\brequire\s*\(\s*|@import\s+)["'](\.[^"']+)["']/g);
  for (const match of imports) {
    const target = posix.normalize(posix.join(posix.dirname(file), match[1]!));
    if (
      sources.some((source) => {
        const stem = (path: string) => path.replace(/\.(?:[cm]?[jt]sx?|css|scss)$/, '');
        return target === source || stem(target) === stem(source) || target.startsWith(`${source}/`);
      })
    )
      return true;
  }
  return false;
}

/** Check added UI styling only, not legacy values or colours defined in the library itself. */
function addedHex(diff: string, file: string): boolean {
  return diff.split('\n').some((line) => {
    if (!line.startsWith('+') || line.startsWith('+++')) return false;
    const added = line.slice(1).trim();
    if (/^(?:\/\/|\/\*|\*|<!--)/.test(added) || !hex.test(added)) return false;
    // CSS selectors and DOM fragment IDs are not colour declarations.
    if (/\.(?:css|scss)$/i.test(file)) return /(?:[\w-]+)\s*:[^;{}]*#/i.test(added);
    if (
      /\b(?:querySelector(?:All)?|getElementById)\s*\(/.test(added) &&
      !/\b(?:color|colour|fill|stroke|background|border|shadow|tint)\b/i.test(added)
    )
      return false;
    return true;
  });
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
    (file) => /^games\/[^/]+\/(?:src\/.*|index\.html)$/.test(file) && code.test(file) && !testFile.test(file),
  );
  const games = [...new Set(gameFiles.map((file) => file.split('/')[1]!))];
  let gated = false;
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
    gated = true;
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
      if (withinLibrary(file)) continue;
      const content = await show('HEAD', file);
      if (content === null) continue; // A deletion cannot introduce a new colour or use a component.
      if (referencesLibrary(file, content, sourcePaths, library.components)) used = true;
      if (uiFile.test(file)) {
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
        if (addedHex(diff, file)) problems.push(`${game}: raw hex colour added outside the UI library in ${file}`);
      }
    }
    if (!used) problems.push(`${game}: UI change must touch or use its declared UI library`);
  }
  if (gated) {
    const review = markdownSection(body, 'UI review') ?? '';
    const critique = /^[ \t]*(?:[-*][ \t]*)?Impeccable:[ \t]*(\S.*)$/im.exec(review)?.[1]?.trim();
    if (!critique || /^(?:none|n\/?a|todo|tbd|pending|<.*>)\.?$/i.test(critique))
      problems.push('UI review needs Impeccable: critique notes');
    for (const issue of uiIssues) {
      const result = designGate(
        ctx.cwd,
        issue.labels.map((label) => label.name),
        issue.body ?? '',
      );
      if (result.applies && !result.ok) problems.push(`#${issue.number}: ${result.reason}`);
      if (result.applies && result.ok) {
        const design = /^[ \t]*(?:[-*][ \t]*)?Design:[ \t]*(\S.*)$/im.exec(review)?.[1] ?? '';
        if (!result.sources.some((source) => design.includes(source)))
          problems.push(`#${issue.number}: UI review needs Design: with an approved design source path`);
      }
    }
  }
  return { problems, warnings };
}
