# New Game form: look, camera, setting (core #1351, prototype step)

Ten variations of the approved #1351 mocks (`docs/new-game/mock-1351/` on `aiur/1351`, approved 2026-12-02 03:18Z),
rebuilt with the web app's tokens (`apps/web/src/tokens.css`, `routes/new/new.css`: Fredoka/Nunito, `--surface-card`,
`--rule`, glow ground, step colours look `--blue-b`, camera `--yellow-b`, world `--green-b`, green `.new-next`).
Phone first (390x844). Each variation shows the three steps with picks already made, so the filtering is visible.

- Canvas: Claude Design artifact `2d492cf6-996c-459f-810a-445f7bcf3f6e`
  (https://claude.ai/artifact/6bLnePfX7E6QG5DmFPSQUD), revision `1796207894-368e`, private to its.everdred.
- `canvas/`: the exported canvas source (`canvas.json` + one `.dc.html` per variation).
- `pages/`: the same markup as standalone pages, for stills and for the build step to copy from.
- `gen.py` + `data.json`: the single source both are generated from (`python3 gen.py <out>`).
- `make-img.py`: rebuilds the option thumbnails into `img/` from the asset library. Pack media is not committed.

| | Variation | Axis |
|---|---|---|
| A | Approved mock, dimmed unavailable | baseline: 2-column image tiles, unavailable dimmed and disabled |
| B | Locked unavailable | unavailable greyed with a lock |
| C | Unavailable hidden | only available options are listed |
| D | List rows | one column, thumbnail left, label right |
| E | Earlier answers as chips | chips under the question show the look/camera already chosen |
| F | Pack counts | each option shows how many packs match |
| G | Chosen look as backdrop | the chosen look blurs behind every step |
| H | Three-column camera and world | denser grids |
| I | Single camera preselected | when a look allows one camera (SSI: isometric) it is shown alone and picked |
| J | Look and camera on one screen | camera chips under the look grid; two steps instead of three |

**Recommendation: A**, the approved mock with unavailable options dimmed and disabled; it keeps the approved layout.

## Filtering data (`data.json` `avail`)

Counts of in-game-rights packs per look x camera x setting, read from the collection cards on 2026-12-02
(`describe.style_family`, `pov_fit`, `settings`). Mapping used for the prototype:

- SSI pixel: the `smallscaleint` set (cards carry no pov/settings; isometric only, settings by pack name).
- 3D pixel finish: 3D low-poly families rendered orthographically (iso, top-down, side).
- Stylized 3D: `chunky-low-poly` + `detailed-low-poly`. Low-poly: `simple-low-poly`.
- Realistic 3D: the recorded store packs in `review/pack-renders/*/visual-option.json` (not owned; New Game visual
  options only).

The build step must compute this from the live catalogue (#1350), not copy these numbers.

## Known limitations

- Static comps: picks are fixed per variation; taps don't change state on the canvas.
- Side view, Sci-fi, Pirate and Western thumbnails are Kenney sprite-sheet icons, not scenes; the build should use
  rendered stills (#1351 workpad: camera stills still to make).
- Western has no matching pack under any of the five looks, so it is always unavailable.
