import { expect, it } from 'vitest';

import { uiLibraryUse } from './ui-library.js';

const diff = [
  '+++ b/apps/web/src/routes/shop/Shop.tsx',
  '+      <GlassButton tone="go">Buy</GlassButton>',
  '+      <GlassPane>',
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
    used: ['GlassButton', 'GlassOrb', 'GlassPane'],
    outside: ['apps/web/src/routes/shop/shop.css'],
  });
  expect(
    uiLibraryUse(
      '+++ b/apps/web/src/a.css\n+.a { border-radius: 12px; }\n+++ b/apps/web/src/b.tsx\n+style={{ borderRadius: 4 }}',
    ).outside,
  ).toEqual([]);
  expect(uiLibraryUse('+++ b/apps/web/src/a.tsx\n+<button className="x">')).toEqual({
    used: [],
    outside: ['apps/web/src/a.tsx'],
  });
});
