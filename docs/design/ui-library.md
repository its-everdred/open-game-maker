# UI library

Every button, card, panel, modal, form control, progress bar, chip, tab, list row and toast in OGM comes from one
library: `apps/web/src/components/glass` (import from `../components/glass`), built on the OGM Glass tokens
(`docs/design/ogm-glass/tokens.json`, generated into `apps/web/src/glass-tokens.css`). A look change is made once, in
the tokens or the component, and every screen picks it up.

**Never write your own button, card, modal, form-control or progress CSS on a screen.** A screen stylesheet only lays
components out (grid, gap, position). If the library lacks a variant, add it to the library (component, CSS, a row in
[ogm-glass/components.md](ogm-glass/components.md), an entry in the catalogue) in the same PR.

## Find a component

Open the catalogue at **`/admin/ui`** (admin and maintainer accounts). Each collection has a stable link to paste into a
ticket or chat: `/admin/ui#buttons`, `#cards`, `#modals`, `#forms`, `#progress`, `#navigation`, `#chat`, `#assets`.
Each entry shows the component live over a colourful, a flat dark and a flat light backdrop, at phone or desktop width,
with its import line. The data is `apps/web/src/routes/admin/ui/catalogue.tsx`; a new library export must be added there
(its test fails otherwise).

## Rules (the catalogue repeats them per collection)

- Words on a button: `GlassButton`. An icon alone: `GlassOrb` (needs `aria-label`). One filled (tone) button per view.
- A surface that groups content: `GlassPane`; a picture card: `GlassCover`.
- A blocking question: `GlassDialog`; a panel over the screen: `GlassSheet`; a list of actions: `GlassMenu` +
  `GlassMenuItem`.
- Fields: `GlassField` + `GlassInput`/`GlassTextarea`; 2–4 choices `GlassSegmented`, more `GlassSelect`; a live setting
  `GlassSwitch`, items saved later `GlassCheckbox`; a range `GlassSlider`.
- Progress: `GlassProgress`; a state word: `GlassStatus`; a label: `GlassTag`; a toast: `GlassToast`.
- Lists: `GlassRow`; sections of one screen: `GlassSegmented`.
- **Glass or flat.** Chrome is glass (controls, navigation, the composer, floating buttons, panels). Content is flat
  (chat bubbles, list content, text blocks, pictures): solid fill, no rim, gloss or blur. `GlassChatMessage` is flat.
- One glass recipe for every shape (circle, pill, panel): frosted fill, a thin rim brightest at top and bottom
  (`component.rim`), soft gloss. Inactive controls are glass; the active one is solid (accent fill).

## Deprecated

- `components/Pill` → `GlassTag`.
- `.glass-control` (`components/glass-controls.css`) → `GlassOrb`. Its dark rim already reads `component.rim`.
- A raw `<button>`, `<input>`, `<select>` or `role="progressbar"` styled by a screen stylesheet.

## The CI gate

`node apps/web/tools/ui-gate.mjs` runs in `pnpm --filter @ogm/web lint`, so in CI `required`. It fails a change that adds,
outside the library and the token files, in `apps/web/src`, the marketing site's `src`, `factory` and `public`
directories, or the game host overlay (`packages/host/src`): a raw `<button>`, `<input>`, `<select>`, dialog,
progress bar, tab, toast or `Pill`; a `box-shadow`, `border` or `backdrop-filter` (glass recipe); a raw colour or
gradient; or CSS that styles a native form control, button, dialog, progress element, or a local card or modal selector.
Existing violations are counted per file and rule in `apps/web/tools/ui-gate-baseline.json`. A file may not go above
its count, and the baseline may only shrink. To lower the counts after a migration, run
`node apps/web/tools/ui-gate.mjs --update` and commit the baseline. Stage a rename before running `--update` so existing
allowances follow the file.
CI compares allowances with the event's base commit. Local checks use `origin/main`, or its merge base with the current
branch for the initial rollout. If the comparison commit has no baseline, the gate derives allowances from its source files.

## Where the old markup is

`docs/design/ui-library-audit.md` lists every remaining raw element by file and line; regenerate it with
`node apps/web/tools/ui-audit.mjs`. Moving them onto the library is core #2423; the CI gate that stops new ones is core
#2424.
