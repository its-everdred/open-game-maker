# Bake-off: game UI from a code design source (#2061)

Which worker and skill set copies a game UI design best. Status: protocol fixed, parked until the setup tickets below merge.

## Fixed inputs

- Screen: Blobs pause, `games/blobs/design/glass-grove/pause.html` (390×844 portrait, listed in `screens.json`).
- Base: open-games `e376da0dcb93ebe5cc04771589412d48dd6425f8` (last change to `pause.html`: `4c38b516`).
- Viewport 390×844, the artboard's shared local assets, the same ticket text and labels for every arm (so the
  label-inlined skills such as gm-core load in every arm; the table lists only the skills that vary).
- Each arm on its own open-games branch, never merged.

## Arms

| Arm | Worker | Skills |
|---|---|---|
| 1a | Codex medium | gm-design-implement, gm-design-loop, impeccable, gm-ui-hud, gm-verify |
| 1b | Codex medium | 1a + ce-design-iterator + frontend-design |
| 2a | Codex high | as 1a |
| 2b | Codex high | as 1b |
| 3a | Claude (`model:claude`) | as 1a |
| 3b | Claude (`model:claude`) | as 1b |

## Score

Per arm: `gm design parity` (per-part deltas, SSIM), wall time, tokens; one side-by-side sheet of all six arms
under `assets-local/review/`. The winner becomes the capability-matrix row and the `role:design` mapping in the
open-games `.aiur/config`.

## Open before the run

- `gm design parity` exists (#2058), but it refuses a screen without both `target` and `source` in
  `games/blobs/review/decisions.json`; at the pinned base there is no `pause` entry at all (og#1470).
- The `pause` target must be a creator-approved render (`review/322/r3/pause-r3.png` is the candidate) and the source
  `pause.html`, which has no `data-part` annotations; parity fails an unannotated design, so a role:design export
  pass must add them first (og#1471).
- The live game must expose `window.__gmParts()` with boxes under the same part names; Blobs has none at the pinned
  base. Add it before the run (og#1472).
- `frontend-design` is vendored (`skills/vendor/frontend-design`) but not in a worker skill root, and
  `ce-design-iterator` is not present anywhere; arms 1b–3b need both installed, or a named substitute, before they run (#2080).
- Running the arms means dispatching six worker runs on open-games (the Executor's call).
