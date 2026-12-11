import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BASELINE, counts, grown, lineRules, scanSources, stripComments } from '../tools/ui-gate.mjs';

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
    expect(lineRules('a.css', '  border: none;')).toEqual([]);
    expect(lineRules('a.css', '  border-radius: 12px;')).toEqual([]);
    expect(lineRules('a.css', '  display: grid; gap: var(--gap);')).toEqual([]);
    expect(lineRules('a.tsx', '<GlassButton tone="go">')).toEqual([]);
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
    write('packages/host/src/overlay.ts', "const b = document.createElement('button');\n");
    const current = counts(scanSources(root));
    expect(current).toEqual({
      'apps/site/src/site.css': { 'glass-recipe': 1 },
      'apps/web/src/screen.tsx': { 'raw-button': 2 },
      'packages/host/src/overlay.ts': { 'raw-button': 1 },
    });
    const baseline = { ...current, 'apps/web/src/screen.tsx': { 'raw-button': 1 } };
    expect(grown(current, baseline)).toEqual([
      { file: 'apps/web/src/screen.tsx', rule: 'raw-button', count: 2, allowed: 1 },
    ]);
    expect(grown(current, current)).toEqual([]);
  });

  it('passes on the repository with the checked-in baseline', () => {
    const repo = resolve(process.cwd(), '../..');
    const baseline = JSON.parse(readFileSync(join(repo, BASELINE), 'utf8'));
    expect(grown(counts(scanSources(repo)), baseline)).toEqual([]);
  }, 60_000);
});
