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
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line.replace(/^\+\+\+ (?:b\/)?/, '').trim();
      continue;
    }
    if (!line.startsWith('+') || !isGatedSource(file)) continue;
    const added = stripComments(line.slice(1));
    for (const match of added.matchAll(/<([A-Z]\w*)\b/g)) if (libraryComponents.has(match[1]!)) used.add(match[1]!);
    if (lineRules(file, added).length) outside.add(file);
  }
  return { used: [...used].sort(), outside: [...outside].sort() };
}
