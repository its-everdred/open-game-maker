# Asset browser design (core #2538)

Verbatim export of the "One asset browser" row on the Catalogue page of the Claude Design canvas
[OGM app: full UX](https://claude.ai/artifact/2ekq1AipAUJgJveNDJxRRr), version `1797030557-0ed2` (2026-12-11), after
Kevin's review of the same day. Build the app screens from these files; the canvas is the source of truth if they drift.

## Artboards

| File | Frame | What it shows |
| --- | --- | --- |
| `AssetBrowser.dc.html` | 390×844 | The one component. Props: `surface` (`catalogue`, `newgame`, `picks`, `drawer`, `allowlist`), `game`, `wide`, `start` (a tree path), `onAdd`. Holds the sample tree, assets and dislikes. |
| `ABCatalogue.dc.html` | 390×844 | Catalogue, phone, at the top level (category mosaics). |
| `ABNewGame.dc.html` | 390×844 | New Game step 3 (assets), opened at Visual › Pixel art: scene thumbnail, 2×2 mosaic and single-sprite cards side by side. |
| `ABEditorPicks.dc.html` | 390×844 | Editor: add assets sheet over the Dusk Helm map. |
| `ABChat.dc.html` | 390×844 | Chat: the + button opens the browser as a drawer; picks come back as chips in the composer. |
| `ABAllowlist.dc.html` | 390×844 | Dusk Helm allowed assets, opened at SSI › Monsters. |
| `ABSound.dc.html` | 390×844 | Catalogue opened at Audio (album art and a waveform on every row). |
| `ABCatalogueDesktop.dc.html` | 1440×900 | Catalogue, desktop, in the Dusk Helm context. |

Stylesheets: `asset-browser.css` (this component), on top of `glass.css` (shared tokens; the opt-in prod `rim` glass
border) and `catalogue.css` (tile, gb, gf, fb, lic, kids).

## Kevin's review, 2026-12-11

1. No "In-game" licence tag on tiles (other licences such as CC0 or NoAI still show).
   An allowed asset shows a filled green circle with a thumbs-up at top right. A selected tile turns blue with a
   checked checkbox. Disliked keeps the red ring and thumbs-down, and tapping it opens the dislike sheet. Not yet
   allowed stays greyed.
2. The selection bar has icon-only actions (labels in `aria-label`): green thumbs-up allows, red thumbs-down
   dislikes, blue message attaches the selection to chat. Thumbs show only with a game in context; the message icon
   always shows, and in the chat drawer (or with no game) it is the filled, primary action.
3. Every artboard in the row uses prod's glossy glass border (`rim` class on the root), and so do the chat chips.
4. Next to the breadcrumbs, below the top level, sit a pack sub-filter button (opens a row of pack chips) and a sort
   button (pack order, A–Z, Z–A).
5. Category cards: a generated scene thumbnail when one exists (`thumb` on the tree node; the SSI family shows a
   zoomed Dusk Helm shot). Otherwise a 2×2 grid of the first 4 sprites when the card holds more than 4 items, else
   one sprite. Audio cards keep album art and a waveform.

## Images

`/_blob/<id>` paths are uploads on the canvas and are not copied here. Open the canvas to see them. The Dusk Helm
scene thumbnail (`4397239b4a70c07cea6dc50c5900adb2`) is a crop of an in-game capture from the goblin cave. It
shows a character, skeletons and a goblin, but no trees: no capture yet has all three together.
