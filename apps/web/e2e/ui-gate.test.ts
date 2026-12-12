import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  assertTable,
  BASELINE,
  counts,
  decide,
  grown,
  lineRules,
  scanSources,
  stripComments,
} from '../tools/ui-gate.mjs';

describe('UI library gate', () => {
  it('names each kind of styling outside the library', () => {
    expect(lineRules('a.tsx', '<button className="x">')).toEqual(['raw-button']);
    expect(lineRules('a.tsx', '<div role="dialog">')).toEqual(['raw-modal-sheet']);
    expect(lineRules('a.ts', "el.style.cssText = 'box-shadow: 0 0 4px #000'")).toEqual([
      'glass-recipe',
      'colour-literal',
    ]);
    expect(lineRules('a.tsx', '<div style={{ backdropFilter: "blur(4px)" }}>')).toEqual(['glass-recipe']);
    expect(lineRules('a.css', '.screen button:hover {')).toEqual(['element-styling']);
    expect(lineRules('a.css', '  border: 1px solid var(--rim);')).toEqual(['glass-recipe']);
    expect(lineRules('a.css', '  background: linear-gradient(red, blue);')).toEqual(['colour-literal']);
    expect(lineRules('a.css', '  color: oklch(70% 0.1 200);')).toEqual(['colour-literal']);
    expect(lineRules('a.ts', "context.fillStyle = color('--map-empty');")).toEqual([]);
    expect(lineRules('a.css', '  border: none;')).toEqual([]);
    expect(lineRules('a.css', '  border-radius: 12px;')).toEqual([]);
    expect(lineRules('a.css', '  display: grid; gap: var(--gap);')).toEqual([]);
    expect(lineRules('a.tsx', '<GlassButton tone="go">')).toEqual([]);
  });

  it('checks compact selectors, factory markup, and style assignments in the host', () => {
    expect(lineRules('a.css', '.screen button { padding: 4px; }')).toEqual(['element-styling']);
    expect(lineRules('a.tsx', '  .send button:disabled { opacity: 1; }')).toEqual(['element-styling']);
    expect(lineRules('a.tsx', `  button[aria-pressed='true'] { opacity: 1; }`)).toEqual(['element-styling']);
    expect(lineRules('a.ts', '  input: { title: string },')).toEqual([]);
    expect(lineRules('a.ts', '  input,')).toEqual([]);
    expect(lineRules('a.ts', '  ...(input.stack ? { stack: input.stack } : {}),')).toEqual([]);
    expect(lineRules('a.html', '<button>Open</button>')).toEqual(['raw-button']);
    expect(lineRules('a.html', '<style>button { padding: 4px; }</style>')).toEqual(['element-styling']);
    expect(lineRules('a.ts', "control.style.boxShadow = 'var(--pop)';")).toEqual(['glass-recipe']);
    expect(lineRules('a.ts', "control.style.setProperty('border', '1px solid var(--rim)');")).toEqual(['glass-recipe']);
    expect(lineRules('a.tsx', '<div style={{ borderTopColor: "var(--rim)" }}>')).toEqual(['glass-recipe']);
    expect(lineRules('a.css', '  border-bottom-color: var(--rim);')).toEqual(['glass-recipe']);
    expect(lineRules('a.ts', "control.style.border = '0';")).toEqual([]);
    expect(lineRules('a.css', '.banner { color: rebeccapurple; }')).toEqual(['colour-literal']);
    expect(lineRules('a.tsx', '<div style={{ backgroundColor: "red" }}>')).toEqual(['colour-literal']);
    expect(lineRules('a.ts', "const red = { name: 'blue' };")).toEqual([]);
    expect(lineRules('a.ts', "const label = { color: 'var(--fg)', mood: 'blue' };")).toEqual([]);
    expect(lineRules('a.css', ".banner { background: url('red flag.png'); }")).toEqual([]);
  });

  it('gates local card and modal selectors even when their declarations use tokens', () => {
    expect(lineRules('screen.css', '.notice-card { background: var(--surface); padding: var(--space); }')).toEqual([
      'card-modal-styling',
    ]);
    expect(lineRules('overlay.ts', '.pause-modal__body { border-radius: var(--radius); }')).toEqual([
      'card-modal-styling',
    ]);
    expect(lineRules('screen.css', '.scorecard { margin: var(--space); }')).toEqual([]);
  });

  it('ignores ticket numbers in comments', () => {
    const source = stripComments('/* core #2422 */\nconst a = 1; // see #abc\nconst url = "https://x.test/#fff";\n');
    expect(source).not.toContain('#2422');
    expect(source).not.toContain('#abc');
    expect(source.split('\n')).toHaveLength(4);
    expect(source).toContain('https://x.test/#fff');
  });

  it('fails a file that goes above its baseline and a baseline that rises', () => {
    const root = mkdtempSync(join(tmpdir(), 'ui-gate-'));
    const write = (file: string, text: string) => {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), text);
    };
    write('apps/web/src/screen.tsx', '<button>One</button>\n<button>Two</button>\n');
    write('apps/web/src/components/glass/Glass.tsx', '<button className="glass-btn">\n');
    write('apps/web/src/tokens.css', ':root { --ink: #f2ead6; }\n');
    write('apps/site/src/site.css', '.card { box-shadow: 0 1px 2px var(--shade); }\n');
    write('apps/site/factory/index.html', '<button>Open</button>\n');
    write('apps/site/public/factory/factory.css', '.toolbar button { padding: 4px; }\n');
    write('packages/host/src/overlay.ts', "const b = document.createElement('button');\n");
    const current = counts(scanSources(root));
    expect(current).toEqual({
      'apps/site/factory/index.html': { 'raw-button': 1 },
      'apps/site/public/factory/factory.css': { 'element-styling': 1 },
      'apps/site/src/site.css': { 'card-modal-styling': 1, 'glass-recipe': 1 },
      'apps/web/src/screen.tsx': { 'raw-button': 2 },
      'packages/host/src/overlay.ts': { 'raw-button': 1 },
    });
    const baseline = { ...current, 'apps/web/src/screen.tsx': { 'raw-button': 1 } };
    expect(grown(current, baseline)).toEqual([
      { file: 'apps/web/src/screen.tsx', rule: 'raw-button', count: 2, allowed: 1 },
    ]);
    expect(grown(current, current)).toEqual([]);
  });

  it('lets baseline allowances move only with a Git-detected rename', () => {
    const main = { 'a.tsx': { 'raw-button': 2 } };
    expect(decide({ current: main, baseline: main, main, update: false })).toEqual({ added: [], raised: [] });
    const raisedBaseline = { 'a.tsx': { 'raw-button': 3 } };
    expect(decide({ current: raisedBaseline, baseline: raisedBaseline, main, update: false }).raised).toEqual([
      { file: 'a.tsx', rule: 'raw-button', count: 3, allowed: 2 },
    ]);
    const renamed = { 'b.tsx': { 'raw-button': 2 } };
    const renames = new Map([['a.tsx', 'b.tsx']]);
    expect(decide({ current: renamed, baseline: main, main, update: false }).added).toHaveLength(1);
    expect(decide({ current: renamed, baseline: renamed, main, update: false }).raised).toHaveLength(1);
    expect(decide({ current: renamed, baseline: main, main, update: true }).raised).toHaveLength(1);
    expect(decide({ current: renamed, baseline: main, main, update: true, renames })).toEqual({
      added: [],
      raised: [],
    });
    expect(decide({ current: renamed, baseline: renamed, main, update: false, renames })).toEqual({
      added: [],
      raised: [],
    });
    expect(decide({ current: raisedBaseline, baseline: main, main, update: true }).raised).toHaveLength(1);
    expect(decide({ current: raisedBaseline, baseline: main, main: null, update: true }).raised).toHaveLength(1);
    expect(decide({ current: main, baseline: main, main: null, update: false }).raised).toEqual([]);
  });

  it('rejects a malformed baseline instead of passing everything', () => {
    expect(() => assertTable({ 'a.tsx': { 'raw-button': 'many' } }, 'b')).toThrow(/non-negative integer/);
    expect(() => assertTable({ 'a.tsx': { 'raw-button': -1 } }, 'b')).toThrow();
    expect(() => assertTable([], 'b')).toThrow();
    expect(assertTable({ 'a.tsx': { 'raw-button': 1 } }, 'b')).toEqual({ 'a.tsx': { 'raw-button': 1 } });
  });

  it('passes on the repository with the checked-in baseline', () => {
    const repo = resolve(process.cwd(), '../..');
    const baseline = JSON.parse(readFileSync(join(repo, BASELINE), 'utf8'));
    expect(grown(counts(scanSources(repo)), baseline)).toEqual([]);
  }, 60_000);
});
