#!/usr/bin/env node
/*
 * UI library gate (core #2424): fails when a change adds UI styling outside the library
 * (apps/web/src/components/glass) in the web app, the marketing site or the game host overlay.
 * Existing violations are counted per file and rule in ui-gate-baseline.json; a file may not go above its count,
 * and the baseline may only shrink.
 *
 *   node apps/web/tools/ui-gate.mjs            check (runs in `pnpm --filter @ogm/web lint`, so in CI `required`)
 *   node apps/web/tools/ui-gate.mjs --update   lower the baseline after removing violations (never raises it)
 */
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { OWN, walk } from './ui-audit.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..');
export const BASELINE = 'apps/web/tools/ui-gate-baseline.json';
const ROOTS = ['apps/web/src', 'apps/site/src', 'packages/host/src'];
/* The library itself and the token files are the only places allowed to define the look. */
const ALLOWED = [/^apps\/web\/src\/components\/glass\//, /^apps\/web\/src\/(?:glass-)?tokens\.css$/];

const GLASS_RECIPE =
  /(?:^|[\s{;'"`])(?:-webkit-)?(?:backdrop-filter|box-shadow|border(?:-(?:top|right|bottom|left|color|image|width|style))?|backdropFilter|boxShadow|border(?:Top|Right|Bottom|Left|Color|Image|Width|Style)?)\s*:\s*(?!\s*(?:none|0|unset|inherit|initial)\s*(?:[;,}'"`]|$))/;
const COLOUR = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b(?!-)|\b(?:rgb|hsl)a?\(|(?:conic|linear|radial)-gradient\(/i;
const ELEMENT = /(?:^|[\s,>+~(])(?:button|input|select|textarea|dialog|progress)(?![\w-])/;

/** The rules one source line breaks. Line-based on purpose: the baseline counts per file, so a miss is cheap. */
export function lineRules(file, line) {
  const rules = [];
  if (file.endsWith('.css')) {
    const selector = !line.includes(';') && /[{,]\s*$/.test(line);
    if (selector && ELEMENT.test(line.split('{')[0])) rules.push('element-styling');
  } else {
    const own = OWN.find(([, pattern]) => pattern.test(line));
    if (own) rules.push(`raw-${own[0].replace(/ \/ /g, '-').replace(/ /g, '-')}`);
  }
  if (GLASS_RECIPE.test(line)) rules.push('glass-recipe');
  if (COLOUR.test(line)) rules.push('colour-literal');
  return rules;
}

/* ponytail: regex comment strip, not a parser; a "//" or "/*" inside a string can hide a line. Use the TS AST if that bites. */
/** Drop comments so ticket numbers like "core #2422" are not read as colours. */
export function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ''))
    .replace(/(^|[\s;,{}()])\/\/.*$/gm, '$1');
}

/** { file: { rule: [line, ...] } } for every UI source file outside the library. */
export function scanSources(root = repo) {
  const result = {};
  for (const dir of ROOTS) {
    for (const path of walk(join(root, dir)).sort()) {
      const file = relative(root, path);
      if (!/\.(?:css|tsx?)$/.test(file) || /\.(?:test|spec)\.|\/test\/|\.d\.ts$/.test(file)) continue;
      if (ALLOWED.some((pattern) => pattern.test(file))) continue;
      stripComments(readFileSync(path, 'utf8'))
        .split('\n')
        .forEach((line, index) => {
          for (const rule of lineRules(file, line)) ((result[file] ??= {})[rule] ??= []).push(index + 1);
        });
    }
  }
  return result;
}

export function counts(found) {
  return Object.fromEntries(
    Object.entries(found).map(([file, rules]) => [
      file,
      Object.fromEntries(Object.entries(rules).map(([rule, lines]) => [rule, lines.length])),
    ]),
  );
}

/** Entries of `next` above `allowed`: new violations, or a baseline that grew. */
export function grown(next, allowed) {
  return Object.entries(next).flatMap(([file, rules]) =>
    Object.entries(rules)
      .filter(([rule, count]) => count > (allowed[file]?.[rule] ?? 0))
      .map(([rule, count]) => ({ file, rule, count, allowed: allowed[file]?.[rule] ?? 0 })),
  );
}

function sorted(table) {
  return Object.fromEntries(
    Object.keys(table)
      .sort()
      .map((file) => [
        file,
        Object.fromEntries(
          Object.keys(table[file])
            .sort()
            .map((r) => [r, table[file][r]]),
        ),
      ]),
  );
}

function mainBaseline() {
  try {
    return JSON.parse(
      execFileSync('git', ['-C', repo, 'show', `origin/main:${BASELINE}`], { encoding: 'utf8', stdio: 'pipe' }),
    );
  } catch {
    return null; /* no origin/main (shallow clone) or the baseline is new on this branch */
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const update = process.argv.includes('--update');
  const found = scanSources();
  const current = counts(found);
  const baseline = JSON.parse(readFileSync(join(repo, BASELINE), 'utf8'));
  const main = mainBaseline();
  const fix =
    'Use a component from apps/web/src/components/glass (catalogue: /admin/ui, rules: docs/design/ui-library.md).\n' +
    'If the library lacks it, add it to the library with a catalogue entry in the same PR; never style it on the screen.';
  /* --update may lower the baseline but never above origin/main's; without --update the checked-in file must not
     rise above origin/main's either, so the baseline can only shrink. */
  const added = grown(current, update ? (main ?? current) : baseline);
  const raised = update || !main ? [] : grown(baseline, main);
  if (added.length || raised.length) {
    console.error('UI library gate: new UI styling outside the library.');
    for (const { file, rule, count, allowed } of added)
      console.error(`  ${file}: ${rule} ${count} (allowed ${allowed}) at lines ${found[file][rule].join(', ')}`);
    for (const { file, rule, count, allowed } of raised)
      console.error(`  ${BASELINE} raises ${file} ${rule} to ${count} (origin/main ${allowed}); it may only shrink`);
    console.error(fix);
    process.exit(1);
  }
  if (update) {
    writeFileSync(join(repo, BASELINE), `${JSON.stringify(sorted(current), null, 2)}\n`);
    console.log(`wrote ${BASELINE}`);
  } else {
    const stale = grown(baseline, current).length;
    console.log(
      `UI library gate: no new violations${stale ? `; ${stale} entries can shrink (run with --update)` : ''}.`,
    );
  }
}
