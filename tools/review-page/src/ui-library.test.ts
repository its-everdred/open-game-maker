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
