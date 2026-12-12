import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { isGatedSource, sourceRules, stripComments } from '../../../apps/web/tools/ui-gate.mjs';

/**
 * What a UI PR's diff takes from the OGM UI library, for its review card: the library components its added lines use,
 * and the files where it adds styling outside the library. The CI gate is the enforcement; this summarizes its rules.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const barrelPath = 'apps/web/src/components/glass/index.ts';
const libraryComponents = exportNames(readFileSync(join(repo, barrelPath), 'utf8'));

function exportNames(source: string): string[] {
  return [...source.matchAll(/export\s*\{([\s\S]*?)\}\s*from/g)]
    .flatMap(([, names]) => names!.split(',').map(exportName))
    .filter((name): name is string => name !== undefined);
}

function exportName(specifier: string): string | undefined {
  const match = specifier.trim().match(/^(?!type\s)(\w+)(?:\s+as\s+(\w+))?$/);
  return match?.[2] ?? match?.[1];
}

const exportSpecifier = /^((?:type\s+)?\w+(?:\s+as\s+\w+)?),$/;

function isExportFragment(line: string): boolean {
  return !line || exportSpecifier.test(line) || line === 'export {' || /^\} from ['"]/.test(line);
}

const gitEscapes: Record<string, string> = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };

function diffPath(header: string): string {
  const value = header.slice(4).split('\t', 1)[0]!;
  // Git quotes special characters and may write UTF-8 as octal bytes.
  const path = value.startsWith('"')
    ? Buffer.concat(
        [...value.slice(1, -1).matchAll(/\\(?:([0-7]{3})|(.))|([^\\]+)/g)].map(([, octal, escape, plain]) =>
          octal ? Buffer.from([Number.parseInt(octal, 8)]) : Buffer.from(plain ?? gitEscapes[escape!] ?? escape!),
        ),
      ).toString('utf8')
    : value;
  return path.replace(/^b\//, '');
}

export interface UiLibraryUse {
  used: string[];
  outside: string[];
}

export function uiLibraryUse(diff: string): UiLibraryUse {
  const components = new Set(libraryComponents);
  const tags = new Set<string>();
  const outside = new Set<string>();
  let file = '';
  let hunk: { lines: { added: boolean; source: string }[] } | undefined;
  const scanHunk = () => {
    if (!hunk) return;
    // Keep context lines so block and HTML comments opened before an added line are stripped too.
    const source = hunk.lines.map((line) => line.source).join('\n');
    const clean = stripComments(source);
    const lines = clean.split('\n');
    const isBarrel = file === barrelPath;
    if (isBarrel) {
      for (const name of exportNames(clean)) components.add(name);
    }
    // A hunk may contain only the continuation of a named export list.
    const exportFragment = isBarrel && lines.every((line) => isExportFragment(line.trim()));
    const rules = isBarrel ? [] : sourceRules(file, source);
    hunk.lines.forEach(({ added }, index) => {
      if (!added) return;
      const line = lines[index] ?? '';
      if (isBarrel) {
        const specifier = exportFragment && line.trim().match(exportSpecifier);
        const name = specifier ? exportName(specifier[1]!) : undefined;
        if (name) components.add(name);
        return;
      }
      for (const match of line.matchAll(/<([A-Z]\w*)\b/g)) tags.add(match[1]!);
      if (rules[index]?.length) outside.add(file);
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
      file = diffPath(line);
      continue;
    }
    if (line.startsWith('@@')) {
      scanHunk();
      hunk = { lines: [] };
      continue;
    }
    if (!hunk && line.startsWith('+') && !line.startsWith('+++')) hunk = { lines: [] };
    if (!hunk || (file !== barrelPath && !isGatedSource(file))) continue;
    if (line.startsWith('+') && !line.startsWith('+++')) hunk.lines.push({ added: true, source: line.slice(1) });
    else if (line.startsWith(' ')) hunk.lines.push({ added: false, source: line.slice(1) });
  }
  scanHunk();
  return { used: [...tags].filter((tag) => components.has(tag)).sort(), outside: [...outside].sort() };
}
