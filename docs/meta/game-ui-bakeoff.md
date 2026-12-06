# Bake-off: game UI from a code design source (#2061)

Which worker and skill set copies a game UI design best. Status: parked until #2080 merges.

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

- Done: the `pause` target and `pause.html` source in `decisions.json` (og#1470), `data-part` labels on `pause.html`
  (og#1471), live pause part boxes under the same names (og#1472), and parity reading the shell's pause menu parts
  (#2092). The base above predates these, so re-pin it to an open-games commit that has all three before the run.
- `frontend-design` is vendored (`skills/vendor/frontend-design`) but not in a worker skill root, and
  `ce-design-iterator` is not present anywhere; arms 1b–3b need both installed, or a named substitute, before they
  run (#2080, in CI).
- After #2080 merges, the Executor maps the arm-(b) skills in the open-games `.aiur/config` and files the six arms at
  the pinned base.
