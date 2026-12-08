---
name: gm-design-implement
description: Use on a ticket labelled phase:build or phase:polish, the last step of gm-design-loop, and whenever UI is implemented from exported Claude Design source. Build the approved prototype into the real game or app from its exported source, at every screen size, match the exported design detail for detail (gm look sheet and gm look check), playtest every playable round (gm-playtest), then run polish rounds on the live build until the creator approves.
---

# Implement (`phase:build` effort xhigh, then `phase:polish` effort high)

Follow `gm-design-loop` for every turn; this skill adds only what the implement step does.

- **Start from the exported source** of the approved prototype (`prototypes/<name>/` or `games/<slug>/design/<name>/`)
  and the shared component library, never a screenshot reconstruction. Adapt it to the production framework and
  existing contracts while keeping the approved design exactly. Reuse existing components and tokens; put new reusable
  components in the shared library with a preview entry; keep game-specific styles out of the app's design system.
- **Deliver:** the real thing in the game or app at every screen size (390x844, 844x390, 820x1180, 1180x820), carrying
  every approval note over. Earlier steps' throwaway code is replaced, not polished; approved assets on main win over
  anything baked into a mock.
- **Parity** (preference `approved-design-parity`: "i care about replicating even the smallest details"): render each
  exported artboard and capture the build at the same size and state, put them side by side with `gm look sheet`, and
  pass `gm look check` and `gm design parity` (`gm-design-loop`); any visible deviation in the side-by-side is a defect
  even when a score passes. Visual evidence supplements the exported source; it never replaces it.
- **Gameplay and scenes climb inside this step,** one round each, each judged against the previous approved output
  (`../gm-new-game-plan/references/prototype-ladder.md`): the in-engine diorama from the kit (`references/scene-clone.md`), then
  rendered clips of its moments, then the playable slice behind a scenario, then `phase:polish` variants.
- **Playable rounds:** run `gm live-build` after each change, run the `gm-playtest` pass (every mode with
  `gm qa playtest <game> --all-modes`, the feel and frame checks, plus `gm verify scene` for scenes) and post the
  round with its playtest notes (`gm-design-review`).
- **Never:** redesigning, dropping an approval note, re-asking for a build the creator already judged, or swapping a
  liked sprite or asset the creator did not ask to change (Kevin, 2026-12-05).
- **Polish (`phase:polish`):** rounds on the live build until the creator approves the last step; feel values are
  URL knobs offered as playable variants (`gm-playtest`, "Tuning and variants").

## Other skills and tools
Every skill: gm-core's [Load when… index](../gm-core/SKILL.md#load-when) (`gm skills search <words>`); every tool: [Other tools](../gm-core/SKILL.md#other-tools). This skill uses `gm design parity`, `gm live-build`, `gm look check`, `gm look sheet`, `gm qa playtest`, `gm verify scene`.
