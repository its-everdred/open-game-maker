import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { isGatedSource, lineRules, stripComments } from '../../../apps/web/tools/ui-gate.mjs';

/**
 * What a UI PR's diff takes from the OGM UI library, for its review card: the library components its added lines use,
 * and the files where it adds styling outside the library. The CI gate is the enforcement; this summarizes its rules.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const barrel = readFileSync(join(repo, 'apps/web/src/components/glass/index.ts'), 'utf8');
const libraryComponents = new Set(
  [...barrel.matchAll(/export\s*\{([\s\S]*?)\}\s*from/g)].flatMap(([, exports]) =>
    exports!
      .split(',')
      .map((item) => {
        const specifier = item.trim().match(/^(?!type\s)(\w+)(?:\s+as\s+(\w+))?$/);
        return specifier?.[2] ?? specifier?.[1];
      })
      .filter((name): name is string => !!name),
  ),
);

export interface UiLibraryUse {
  used: string[];
  outside: string[];
}

export function uiLibraryUse(diff: string): UiLibraryUse {
  const used = new Set<string>();
  const outside = new Set<string>();
  let file = '';
  let hunk: { lines: { added: boolean; source: string }[] } | undefined;
  const scanHunk = () => {
    if (!hunk) return;
    // Keep context lines so block and HTML comments opened before an added line are stripped too.
    const clean = stripComments(hunk.lines.map(({ source }) => source).join('\n')).split('\n');
    hunk.lines.forEach(({ added }, index) => {
      if (!added) return;
      const line = clean[index] ?? '';
      for (const match of line.matchAll(/<([A-Z]\w*)\b/g)) if (libraryComponents.has(match[1]!)) used.add(match[1]!);
      if (lineRules(file, line).length) outside.add(file);
    });
    hunk = undefined;
  };
  for (const line of diff.split('\n')) {
    if (line.startsWith('diff --git ')) {
      scanHunk();
      file = '';
      continue;
    }
    if (line.startsWith('+++ ')) {
      scanHunk();
      file = line.replace(/^\+\+\+ (?:b\/)?/, '').trim();
      continue;
    }
    if (line.startsWith('@@')) {
      scanHunk();
      hunk = { lines: [] };
      continue;
    }
    if (!hunk && line.startsWith('+') && !line.startsWith('+++')) hunk = { lines: [] };
    if (!hunk || !isGatedSource(file)) continue;
    if (line.startsWith('+') && !line.startsWith('+++')) hunk.lines.push({ added: true, source: line.slice(1) });
    else if (line.startsWith(' ')) hunk.lines.push({ added: false, source: line.slice(1) });
  }
  scanHunk();
  return { used: [...used].sort(), outside: [...outside].sort() };
}
