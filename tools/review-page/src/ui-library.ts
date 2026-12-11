/**
 * What a UI PR's diff takes from the OGM UI library (core #2424), for its review card: the library components its added
 * lines use, and the files where it adds styling outside the library. The CI gate (`apps/web/tools/ui-gate.mjs`) is the
 * enforcement; this is the reviewer's summary of the same rules on added lines only.
 */
const SURFACE = /^(?:apps\/web\/src|apps\/site\/src|packages\/host\/src)\/.*\.(?:css|tsx?)$/;
const LIBRARY = /^apps\/web\/src\/(?:components\/glass\/|(?:glass-)?tokens\.css$)|\.(?:test|spec)\.|\/test\//;
const CSS_STYLE =
  /(?:^|[\s{;])(?:-webkit-)?(?:backdrop-filter|box-shadow|border(?:-(?:top|right|bottom|left|color|image|width|style))?)\s*:(?!\s*(?:none|0)\s*(?:[;}]|$))|#[\da-f]{3,8}\b|(?:rgb|hsl)a?\(|gradient\(|(?:^|[\s,>+~])(?:button|input|select|textarea|dialog|progress)(?![\w-])[^;]*\{/i;
const TS_STYLE =
  /<(?:button|input|select|textarea|dialog|progress)\b|role=["'](?:dialog|progressbar|tab)["']|\b(?:boxShadow|backdropFilter|border(?:Top|Right|Bottom|Left|Color|Image|Width|Style)?)\s*:|#[\da-f]{6}\b|(?:rgb|hsl)a?\(/i;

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
    if (!line.startsWith('+')) continue;
    const added = line
      .slice(1)
      .replace(/\/\*.*?\*\//g, '')
      .replace(/(^|\s)\/\/.*$/, '$1');
    for (const match of added.matchAll(/<(Glass[A-Z]\w*)\b/g)) used.add(match[1]!);
    if (!SURFACE.test(file) || LIBRARY.test(file)) continue;
    if ((file.endsWith('.css') ? CSS_STYLE : TS_STYLE).test(added)) outside.add(file);
  }
  return { used: [...used].sort(), outside: [...outside].sort() };
}
