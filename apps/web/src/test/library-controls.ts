/**
 * UI library migration (core #2423): every control on a migrated screen comes from `components/glass`. Returns the
 * buttons, fields and progress bars under `root` that carry no library class, so a test can expect none.
 */
const LIBRARY_CONTROL =
  '.ogm-glass-button, .ogm-glass-orb, .ogm-glass-row, .ogm-glass-switch, .ogm-glass-input, .ogm-glass-progress, .ogm-glass-segmented > button, .ogm-glass-select > select, .ogm-glass-checkbox > input, .catalogue-chip, .catalogue-tile, .catalogue-search input, .catalogue-search button';

export function rawControls(root: ParentNode = document.body): Element[] {
  return [...root.querySelectorAll('button, input, select, textarea, [role="progressbar"]')].filter(
    (element) => !element.matches(LIBRARY_CONTROL),
  );
}
