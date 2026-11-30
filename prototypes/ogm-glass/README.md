# OGM Glass prototype

The approved OGM app design as plain HTML: all 60 artboards of the Claude Design canvas
<https://claude.ai/artifact/2R9v9J41qPrtnay5DbbUjM>, exported 2026-11-27 so workers can open them without the Claude
Design runtime. Unlike the archived prototypes beside it, this one is the live UI reference.

- **Status:** approved. Kevin approved all 11 design cards on 2026-11-26/27, plus the developer-console cards (canvas
  page "Developer console"). Each artboard's canvas title (shown in `index.html`) says whether it restyles a shipped screen (`existing`), is new for the Monday
  launch (`Monday`) or is designed for later (`future`).
- **Spec:** tokens, components, screen-to-route map and tickets are in [`docs/design/ogm-glass/`](../../docs/design/ogm-glass/).
- **Catalogue page (core #1504, 2026-11-28, awaiting review):** 13 `Cat*` artboards for the asset catalogue: home
  (phone, landscape, desktop), animation preview and compare-2, audio A/B, model turntable, map zoom, the "useful for a
  game" note, a game's allowlist with "used in" counts, add from the catalogue, and the editor pickers for animation and
  music. `catalogue.css` holds the 2026-11-27 button and field material (thin border light top and bottom, dark left
  and right, soft shadow; flat buttons inside fields) and the one-blue accent; it is page-scoped until `glass.css`
  adopts it.
- **New Game page (core #1527, 2026-11-28, awaiting review):** 8 `Ng*` artboards. Today's style questions restyled
  (`NgGenre`, `NgLook`; the Look answer pre-filters the catalogue), then Adjust: sets (`NgAdjust`), packs in a set
  (`NgAdjustPacks`) and assets in a pack with a preview (`NgAdjustAssets`), each tile with want / don't-want toggles;
  `NgAdjustLandscape` and `NgAdjustDesktop`; `NgSummary` is the allowlist the game starts with. The used-in count pill
  (`.ngames`, games using a set, pack or asset, omitted at 0) is on these tiles and on the Catalogue home and add tiles.
  `CatKit` (System page) collects the catalogue components with the new pill, toggle, drill count, tally and tiles.
- **Fonts step (core #1527, 2026-11-28, awaiting review):** step 8 of 9, after Start with (`NgSummary`), before the
  interview. A preview card shows the game title in the title font and a subtitle from the answers (genre, look) in the
  game-text font, over the chosen visual pack's still behind the cover shade. Below it, Title and Game text selectors,
  each with search, style chips and font tiles (sample in the font, licence badge, blue ring on the pick). `NgFonts`,
  `NgFontsSearch` (searching), `NgFontsPicked` (preview after a new title font), `NgFontsLandscape`, `NgFontsDesktop`;
  the preview card and font tile are in `CatKit`. The fonts are Google Fonts stand-ins (OFL) loaded from Google Fonts;
  the build uses the purchased font pack's files from Drive intake, which may not be embedded in the canvas (licence),
  and shows each font's own licence badge. The background is a Hivemind Medieval Kingdom render
  (`font-bg-kingdom.jpg`, in `assets-local/`).
- **Fonts step filters and Bold / Italic (core #1552, 2026-11-28, awaiting review):** the style chips are the
  categories `gm assets fonts` measured from the stand-ins' own files (Serif, Sans, Display, Pixel, Handwritten,
  Blackletter, Monospace), and each tile's style line is its measured category. A selector shows Bold and Italic
  toggles beside its label only when the picked family ships those faces (Cinzel: Bold; Alegreya, Spectral: both;
  UnifrakturMaguntia, Pirata One: none). `NgFontsFilter` shows Serif applied on Game text with Spectral in italic.
  These were edited in the exports here, not on the canvas: carry them to the canvas before the next refresh, or a
  refresh drops them.
- **Music step (2026-11-30, awaiting review):** step 9 of 10, after Fonts, before the interview: the creator picks the
  game's music from every owned soundtrack (Sidetrax, Abstraction, Kenney, the Barbarian chiptune pack, and the 20
  Pixabay playlists), grouped by artist and genre, 3 tracks shown per group, each with a 30 s play preview, and each
  Pixabay track and playlist linking to its Pixabay page. Three options, each phone portrait plus landscape:
  `NgMusicA` (artist tabs, then genre chips, then packs), `NgMusicB` (genre tiles first, then that genre by artist),
  `NgMusicC` (Title / Explore / Battle slots on the game's cover, list by artist then genre). Source canvas:
  <https://claude.ai/artifact/KKvZv8qykGXej9kqHf5mjh> (version 1796055625-b90f; a separate canvas, because the OGM Glass
  canvas is not shared with the login that made it). `music.css` holds its page-scoped classes. Previews are 30 s mono
  48 kbps cuts of owned pack audio, not committed: pages load them from
  `assets-local/review/design-ogm-glass/music/`. The full inventory (162 groups, 2,566 tracks) and the scripts that built
  it and these pages are beside them (`music-inventory.json`, `tools/`).
- **Sound step, round 2 (2026-11-30, core #1693, awaiting re-review):** Kevin asked for album art (a colourful
  gradient where there is none), sort and filters by artist, genre and type, and sound effects as a second type he can
  like or dislike. The step is now "Sound": music and sound effects, every row with play, like and dislike. Covers come
  from the pack's own image (the Abstraction bundle covers, Kenney and other pack icons), else a track's embedded
  cover, else a two-hue gradient seeded from the artist and pack name. `NgSoundA` (list by artist, Type
  segment, Artist and Genre dropdowns, sort button; `NgSoundAEffects` is the same list on Effects) carries round 1's
  artist-then-genre list forward; `NgSoundB` is the album-cover grid the filters allow (sorted by artist, the open album
  shows its 3 tracks under its row); `NgSoundFilters` is the sort and filter sheet. Each has a landscape board except
  the sheet. Same canvas, page "Round 2" (version 1796069114-caa0); `music2.css` extends `music.css`. The inventory
  (`audio-inventory.json`: 162 music and 2,146 sound-effect groups, 14,278 files, 3 previews per group, effects whole up
  to 30 s; Sonniss libraries grouped by publisher and library across the GDC zips) is in
  `assets-local/review/design-ogm-glass/music/`, with `previews/` and `art/`.

## Use it

Serve from the repository root so pack art in `assets-local/` resolves:

```sh
python3 -m http.server 8000 --bind 127.0.0.1   # from the repo root
# open http://127.0.0.1:8000/prototypes/ogm-glass/
```

`index.html` shows every artboard (phone portrait by canvas page, phone landscape, desktop, system) as a scaled live
frame; click one to open it at full size (390×844, 844×390 or 1440 wide). Artboards link to each other as on the canvas.

Match it exactly: layout, spacing, sizes, colours, type, radii and glass effects. Port `glass.css` classes into shared
components in `apps/web/src/components/` and check each screen with `gm design parity` (core #1449, once it lands) against the artboard
of the same name. Icon buttons keep their words in `aria-label` only.

## Images

- `img/` holds OGM's own art: the GM mark, the Open Game Maker 2000 logo and the Minerals icon.
- Game and pack art (SmallScaleInt sprites and scenes, Dusk Helm, Blobs VS Blocks and Goblin Cellar covers, the title
  town) is not committed. Pages load it from `assets-local/review/design-ogm-glass/img/` (gitignored, on the host and
  in every worker's `assets-local` symlink). Where it is missing, `fallback.js` draws a placeholder of the same size.
  `assets.json` lists every such reference: artboard, local path, source, size.

## Refresh from the canvas

1. With the Artifact tool, read `project/*.dc.html`, `project/glass.css` and `project/canvas.json` from the canvas
   artifact, and fetch any new `/_blob/<id>` assets (`scope: "assets"`).
2. Put the blobs in one folder under the file names in `tools/convert.py` `BLOBS` (the Catalogue's are `cat-*`) (add new ids there, with `True` only
   for OGM's own art), then run
   `python3 tools/convert.py <project dir> <blob dir> prototypes/ogm-glass assets-local/review/design-ogm-glass/img`
   and `python3 tools/index.py prototypes/ogm-glass`.
3. Screenshot the changed artboards at their canvas size and compare them with the canvas renders.

`convert.py` drops the Claude Design runtime (`support.js`, `<x-dc>`, the inert `text/x-dc` script), moves each
`<helmet>` into `<head>`, rewrites `.dc.html` links and `/_blob/` URLs, and applies `PATCHES`: the 2026-11-27 global
`.pick` rule in `glass.css` squashed the square A/B choice tiles in `AgentChat`, `ChatA` and `ChatB`, so they get
`height:auto;display:block` back.
