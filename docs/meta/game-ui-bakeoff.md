# Bake-off: game UI from a code design source (#2061)

Which worker and skill set copies a game UI design best. Status: deferred by the operator (2026-12-06); setup is
done, nothing is filed.

## Fixed inputs

- Screen: Blobs pause, `games/blobs/design/glass-grove/pause.html` (390×844 portrait, listed in `screens.json`).
- Base: open-games `38d963ecfb7bca6cbdc67f02c5fcd66410300cee` (last change to `pause.html`: `14700334`).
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

## Before the run

- Done: the `pause` target and `pause.html` source in `decisions.json` (og#1470), `data-part` labels on `pause.html`
  (og#1471), and parity reading the shell's pause menu parts (#2092; og#1472 closed for it). The base above has both
  open-games changes.
- Done: `ce-design-iterator` and `frontend-design` are in the worker skill root (#2080).
- On resume: the Executor maps the arm-(b) skills in the open-games `.aiur/config` and files the six arms at the base
  above (re-pin the base first if `pause.html` or parity changed).
