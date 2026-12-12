import { expect, it } from 'vitest';

import { uiLibraryUse } from './ui-library.js';

const diff = [
  '+++ b/apps/web/src/routes/shop/Shop.tsx',
  '+      <GlassButton tone="go">Buy</GlassButton>',
  '+      <GlassPane>',
  '+      <AssetTile title="Dungeon" />',
  '+      <EditorPicker />',
  '+++ b/apps/web/src/routes/shop/shop.css',
  '+.shop { display: grid; gap: var(--gap); } /* core #2424 */',
  '+.shop-card { box-shadow: 0 2px 8px var(--shade); }',
  '+++ b/apps/web/src/components/glass/glass.css',
  '+.glass-new { backdrop-filter: var(--glass); }',
  '+++ b/apps/web/src/routes/shop/Other.tsx',
  '-      <button>Old</button>',
  '+      <GlassOrb aria-label="Back" />',
].join('\n');

it('lists library components a UI PR adds and files that style outside the library', () => {
  expect(uiLibraryUse(diff)).toEqual({
    used: ['AssetTile', 'EditorPicker', 'GlassButton', 'GlassOrb', 'GlassPane'],
    outside: ['apps/web/src/routes/shop/shop.css'],
  });
  expect(
    uiLibraryUse(
      [
        '+++ b/apps/web/src/a.css',
        '+.a { border-radius: 12px; }',
        '+.b { color: oklch(70% 0.1 200); }',
        '+.c { color: hwb(30 0% 0%); }',
        '+.d { color: color(srgb 1 0 0); }',
        '+++ b/apps/web/src/b.tsx',
        '+style={{ borderRadius: 4 }}',
        '+style={{ color: "lab(60% 20 30)" }}',
      ].join('\n'),
    ).outside,
  ).toEqual(['apps/web/src/a.css', 'apps/web/src/b.tsx']);
  expect(uiLibraryUse('+++ b/apps/web/src/a.tsx\n+<button className="x">')).toEqual({
    used: [],
    outside: ['apps/web/src/a.tsx'],
  });
  expect(uiLibraryUse('+++ b/apps/web/src/a.tsx\n+<GlassMadeUp />')).toEqual({ used: [], outside: [] });
});

it('ignores added source inside multiline block and HTML comments', () => {
  expect(
    uiLibraryUse(
      [
        'diff --git a/apps/web/src/commented.tsx b/apps/web/src/commented.tsx',
        '+++ b/apps/web/src/commented.tsx',
        '@@ -1,2 +1,4 @@',
        ' {/*',
        '+<GlassButton />',
        '+<button className="example">',
        ' */}',
        'diff --git a/apps/site/factory/example.html b/apps/site/factory/example.html',
        '+++ b/apps/site/factory/example.html',
        '@@ -0,0 +1,3 @@',
        '+<!--',
        '+<button class="example">',
        '+-->',
      ].join('\n'),
    ),
  ).toEqual({ used: [], outside: [] });
});

it('recognizes added catalogue exports used by the same PR', () => {
  const patch = [
    'diff --git a/apps/web/src/Panel.tsx b/apps/web/src/Panel.tsx',
    '--- /dev/null',
    '+++ b/apps/web/src/Panel.tsx',
    '@@ -0,0 +1,2 @@',
    "+import { GlassTeaser, GlassThumbnail } from './components/glass';",
    '+export const Panel = () => <GlassTeaser><GlassThumbnail /><NotCatalogue /></GlassTeaser>;',
    'diff --git a/apps/web/src/components/glass/index.ts b/apps/web/src/components/glass/index.ts',
    '--- a/apps/web/src/components/glass/index.ts',
    '+++ b/apps/web/src/components/glass/index.ts',
    '@@ -1 +1,2 @@',
    " export { GlassButton } from './Glass';",
    "+export { GlassTeaser } from './GlassTeaser';",
    '@@ -3,2 +4,3 @@',
    '   GlassInput,',
    '+  Preview as GlassThumbnail,',
    '   GlassOrb,',
    '@@ -23,0 +25,3 @@',
    '+const local = [',
    '+  NotCatalogue,',
    '+];',
  ].join('\n');

  expect(uiLibraryUse(patch)).toEqual({ used: ['GlassTeaser', 'GlassThumbnail'], outside: [] });
  expect(uiLibraryUse('+++ b/apps/web/src/Other.tsx\n+<GlassTeaser />').used).toEqual([]);
});

it('reads Git-quoted paths when a UI stylesheet has a non-ASCII name', () => {
  const patch = [
    'diff --git "a/apps/web/src/caf\\303\\251.css" "b/apps/web/src/caf\\303\\251.css"',
    '--- /dev/null',
    '+++ "b/apps/web/src/caf\\303\\251.css"',
    '@@ -0,0 +1 @@',
    '+.sign { color: red; }',
  ].join('\n');

  expect(uiLibraryUse(patch).outside).toEqual(['apps/web/src/café.css']);
});

it('flags a new declaration inside an unchanged card selector', () => {
  const patch = [
    'diff --git a/apps/web/src/panel.css b/apps/web/src/panel.css',
    '--- a/apps/web/src/panel.css',
    '+++ b/apps/web/src/panel.css',
    '@@ -1,2 +1,3 @@',
    ' .account-card {',
    '+  padding: var(--space-4);',
    ' }',
  ].join('\n');

  expect(uiLibraryUse(patch).outside).toEqual(['apps/web/src/panel.css']);
});
