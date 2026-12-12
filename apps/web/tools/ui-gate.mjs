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
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { OWN, walk } from './ui-audit.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '../../..');
export const BASELINE = 'apps/web/tools/ui-gate-baseline.json';
const ROOTS = [
  'apps/web/src',
  'apps/web/public',
  'apps/site/src',
  'apps/site/factory',
  'apps/site/public',
  'packages/host/src',
];
const WEB_ENTRY = 'apps/web/index.html';
const SOURCE_PATHS = [WEB_ENTRY, ...ROOTS];
const ALLOWED = [/^apps\/web\/src\/components\/glass\//, /^apps\/web\/src\/glass-tokens\.css$/];

const STYLE_PROPERTY =
  /\bstyle\s*\.\s*(?:setProperty\(\s*['"]([\w-]+)['"]\s*,|([a-z]\w*)\s*=)|(?:^|[\s{;,'"`])((?:-{1,2})?[a-z][\w-]*)\s*:/gi;
const GLASS_PROPERTY =
  /^(?:-webkit-)?(?:backdrop-filter|box-shadow|border(?:-(?:(?:top|right|bottom|left|(?:block|inline)(?:-(?:start|end))?)(?:-(?:color|width|style))?|color|width|style|image(?:-[a-z]+)?))?)$/;
const RESET = /^\s*(['"]?)(?:none|0|unset|inherit|initial)\1\s*(?:[;,}'"`)!]|$)/i;
const COLOUR =
  /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b(?!-)|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(|\bcolor\(\s*(?:srgb|display-p3|a98-rgb|prophoto-rgb|rec2020|xyz)|(?:conic|linear|radial)-gradient\(/i;
const COLOUR_PROPERTY = /^(?:[\w-]+-color|color|background|fill|stroke|outline|text-shadow|text-decoration)$/;
const NAMED_COLOURS = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray
  darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen
  darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue
  firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
  hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan
  lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray
  lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid
  mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream
  mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen
  paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown
  royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow
  springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`.split(
    /\s+/,
  ),
);
const ELEMENT = /(?:^|[\s,>+~(])(?:button|input|select|textarea|dialog|progress)(?![\w-])/i;
const CARD_OR_MODAL = /[.#](?:[\w-]*[-_])?(?:card|modal)(?![a-z\d])/i;
const EMBEDDED_SELECTOR = /^(?:[.#:[*]|(?:button|input|select|textarea|dialog|progress)(?![\w-]))/i;

function selectorRules(line, css) {
  const rules = new Set();
  for (const [, candidate, ending] of line.matchAll(/(?:^|[{}])\s*([^{};]+?)\s*(?=(\{|,\s*$))/g)) {
    if (candidate.startsWith('@')) continue;
    const selector = candidate.replace(/\[[^\]]*\]/g, '');
    if (!css && (ending !== '{' || !EMBEDDED_SELECTOR.test(selector) || /['"`=?]|:(?:\s|$)/.test(selector))) continue;
    if (ELEMENT.test(selector)) rules.add('element-styling');
    if (CARD_OR_MODAL.test(selector)) rules.add('card-modal-styling');
  }
  return rules;
}

/** The rules one source line breaks. Line-based on purpose: the baseline counts per file, so a miss is cheap. */
export function lineRules(file, line, checkSelector = true) {
  const rules = [];
  const css = file.endsWith('.css');
  const html = file.endsWith('.html');
  if (!css) {
    const own = OWN.find(([, pattern]) => pattern.test(line));
    if (own) rules.push(`raw-${own[0].replace(/ \/ /g, '-').replace(/ /g, '-')}`);
  }
  if (checkSelector) {
    const embeddedCss = html && /<style\b[^>]*>/i.test(line);
    rules.push(...selectorRules(embeddedCss ? line.replace(/<\/?style\b[^>]*>/gi, '') : line, css || embeddedCss));
  }
  let recipe = false;
  let colour = COLOUR.test(line);
  for (const match of line.matchAll(STYLE_PROPERTY)) {
    const name = match[1] ?? match[2] ?? match[3];
    const property =
      css || html || match[1] || name.includes('-')
        ? name.toLowerCase()
        : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
    const value = line.slice(match.index + match[0].length);
    const glass = GLASS_PROPERTY.test(property);
    recipe ||= glass && !RESET.test(value);
    if (colour || !(glass || COLOUR_PROPERTY.test(property) || (css && property.startsWith('--')))) continue;
    const quoted = /^\s*(['"])(.*?)\1/.exec(value);
    const declaration = (quoted?.[2] ?? value.split(/[;}]|,\s*[\w-]+\s*:/, 1)[0]).replace(/\burl\([^)]*\)/gi, '');
    colour = [...declaration.matchAll(/(?:^|[\s,'"])([a-z]+)(?=[\s,'"!)]|$)/gi)].some(([, word]) =>
      NAMED_COLOURS.has(word.toLowerCase()),
    );
  }
  if (recipe) rules.push('glass-recipe');
  if (colour) rules.push('colour-literal');
  return rules;
}

/* ponytail: regex comment strip, not a parser; a "//" or "/*" inside a string can hide a line. Use the TS AST if that bites. */
/** Drop comments so ticket numbers like "core #2422" are not read as colours. */
export function stripComments(source) {
  return source
    .replace(/<!--[\s\S]*?-->/g, (block) => block.replace(/[^\n]/g, ''))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ''))
    .replace(/(^|[\s;,{}()])\/\/.*$/gm, '$1');
}

export function isGatedSource(file) {
  return (
    (file === WEB_ENTRY || ROOTS.some((root) => file.startsWith(`${root}/`))) &&
    /\.(?:css|html|[jt]sx?|mjs)$/.test(file) &&
    !/\.(?:test|spec)\.|\/test\/|\.d\.ts$/.test(file) &&
    !ALLOWED.some((pattern) => pattern.test(file))
  );
}

const lineBreaks = (source) => source.split('\n').length - 1;

function applyStylesheetRules(source, firstLine, lines) {
  const blocks = [[]];
  let line = firstLine;
  let start = 0;
  let parens = 0;
  // Ignore delimiters inside strings and functions, such as the semicolon in a data URL.
  for (const { 0: token, index } of source.matchAll(/"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|[(){};\n]/g)) {
    if (token === '\n' || token.length > 1) {
      line += lineBreaks(token);
      continue;
    }
    if (token === '(') parens++;
    if (token === ')') parens = Math.max(0, parens - 1);
    if (parens || token === ')') continue;

    const chunk = source.slice(start, index);
    const active = blocks.at(-1);
    if (token === '{') {
      const selector = chunk.trimStart();
      const rules = selectorRules(selector.replace(/\s+/g, ' ') + ' {', true);
      if (rules.size) {
        const selectorStart = line - lineBreaks(selector);
        const remaining = new Set(rules);
        selector.split('\n').forEach((part, index) => {
          for (const rule of selectorRules(part + ' {', true)) {
            if (!rules.has(rule)) continue;
            lines[selectorStart + index].add(rule);
            remaining.delete(rule);
          }
        });
        for (const rule of remaining) lines[selectorStart].add(rule);
      }
      blocks.push([...new Set([...active, ...rules])]);
    } else {
      const declaration = chunk.trimStart();
      if (/^[-\w]+\s*:/.test(declaration)) {
        const declarationLine = line - lineBreaks(declaration);
        for (const rule of active) lines[declarationLine].add(rule);
      }
      if (token === '}' && blocks.length > 1) blocks.pop();
    }
    start = index + 1;
  }
}

/** The broken rules on each source line, retaining stylesheet context for controls, cards and modals. */
export function sourceRules(file, source) {
  const clean = stripComments(source);
  const css = file.endsWith('.css');
  const html = file.endsWith('.html');
  const lines = clean.split('\n').map((line) => new Set(lineRules(file, line, !css)));
  if (css) applyStylesheetRules(clean, 0, lines);
  if (html) {
    for (const match of clean.matchAll(/<style\b[^>]*>([\s\S]*?)(?:<\/style\s*>|$)/dgi)) {
      applyStylesheetRules(match[1], lineBreaks(clean.slice(0, match.indices[1][0])), lines);
    }
  }
  return lines.map((rules) => [...rules]);
}

function scanSource(file, source, result) {
  sourceRules(file, source).forEach((rules, index) => {
    for (const rule of rules) ((result[file] ??= {})[rule] ??= []).push(index + 1);
  });
}

/** { file: { rule: [line, ...] } } for every UI source file outside the library. */
export function scanSources(root = repo) {
  const result = {};
  const entry = join(root, WEB_ENTRY);
  const paths = ROOTS.map((dir) => join(root, dir))
    .filter(existsSync)
    .flatMap(walk);
  if (existsSync(entry)) paths.push(entry);
  for (const path of paths.sort()) {
    const file = relative(root, path).split(sep).join('/');
    if (!isGatedSource(file)) continue;
    scanSource(file, readFileSync(path, 'utf8'), result);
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

/** Fail closed on a hand-edited baseline: a non-numeric count would make every comparison false. */
export function assertTable(table, name) {
  const plain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const ok =
    plain(table) &&
    Object.values(table).every(
      (rules) => plain(rules) && Object.values(rules).every((count) => Number.isSafeInteger(count) && count >= 0),
    );
  if (!ok) throw new Error(`${name} must map file -> rule -> non-negative integer count`);
  return table;
}

/**
 * New violations and baseline raises. A baseline allowance follows its file across a Git-detected rename.
 */
export function decide({ current, baseline, main, update, renames = new Map() }) {
  const allowed = main
    ? Object.fromEntries(Object.entries(main).map(([file, rules]) => [renames.get(file) ?? file, rules]))
    : baseline;
  return {
    added: update ? [] : grown(current, baseline),
    raised: grown(update ? current : baseline, allowed),
  };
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

function git(args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: 'pipe' });
}

function githubBase() {
  const { GITHUB_EVENT_NAME: eventName, GITHUB_EVENT_PATH: eventPath } = process.env;
  if (!['pull_request', 'merge_group', 'push'].includes(eventName)) return null;
  if (!eventPath) throw new Error(`UI library gate needs the GitHub event payload for ${eventName}`);
  const event = JSON.parse(readFileSync(eventPath, 'utf8'));
  const base = {
    pull_request: event.pull_request?.base?.sha,
    merge_group: event.merge_group?.base_sha,
    push: event.before,
  }[eventName];
  if (!/^[\da-f]{40}$/.test(base) || /^0+$/.test(base)) {
    throw new Error(`UI library gate needs the base commit for ${eventName}`);
  }
  return git(['rev-parse', '--verify', `${base}^{commit}`]).trim();
}

function originMain() {
  try {
    return git(['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/main']).trim();
  } catch (error) {
    if (error.status !== 1) throw error;
    if (process.env.CI) throw new Error('UI library gate needs origin/main in CI', { cause: error });
    return null;
  }
}

function initialBaseline(base) {
  const result = {};
  const files = git(['ls-tree', '-r', '--name-only', '-z', base, '--', ...SOURCE_PATHS]).split('\0');
  for (const file of files) {
    if (isGatedSource(file)) scanSource(file, git(['show', `${base}:${file}`]), result);
  }
  return counts(result);
}

function baseBaseline() {
  const eventBase = githubBase();
  let baseRef = eventBase ?? originMain();
  if (!baseRef) return { main: null }; // A local checkout may omit origin/main.
  const hasBaseline = git(['ls-tree', baseRef, '--', BASELINE]).trim();
  // During initial rollout, check what already existed before the PR introduced the gate.
  if (!hasBaseline && !eventBase) baseRef = git(['merge-base', 'HEAD', baseRef]).trim();
  const main = hasBaseline
    ? assertTable(JSON.parse(git(['show', `${baseRef}:${BASELINE}`])), `${baseRef}:${BASELINE}`)
    : initialBaseline(baseRef);
  const paths = git([
    'diff',
    '--name-status',
    '-z',
    '--find-renames',
    '--diff-filter=R',
    baseRef,
    '--',
    ...SOURCE_PATHS,
  ]).split('\0');
  const renames = new Map();
  for (let index = 0; index + 2 < paths.length; index += 3) {
    renames.set(paths[index + 1], paths[index + 2]);
  }
  return { main, renames };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const update = process.argv.includes('--update');
  const found = scanSources();
  const current = counts(found);
  const baseline = assertTable(JSON.parse(readFileSync(join(repo, BASELINE), 'utf8')), BASELINE);
  const base = baseBaseline();
  const fix =
    'Use a component from apps/web/src/components/glass (catalogue: /admin/ui, rules: docs/design/ui-library.md).\n' +
    'If the library lacks it, add it to the library with a catalogue entry in the same PR; never style it on the screen.';
  const { added, raised } = decide({ current, baseline, update, ...base });
  if (added.length || raised.length) {
    console.error('UI library gate: new UI styling outside the library.');
    for (const { file, rule, count, allowed } of added)
      console.error(`  ${file}: ${rule} ${count} (allowed ${allowed}) at lines ${found[file][rule].join(', ')}`);
    for (const { file, rule, count, allowed } of raised)
      console.error(
        `  ${update ? 'this change' : BASELINE} raises ${rule} in ${file} to ${count} (${base.main ? 'base allowance' : 'current baseline'} ${allowed})`,
      );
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
