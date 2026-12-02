---
name: gm-design-implement
description: Use on a ticket labelled phase:build or phase:polish, the last step of gm-design-loop, and whenever UI is implemented from exported Claude Design source. Build the approved prototype into the real game or app from its exported source, at every screen size, pass gm design parity, then run polish rounds on the live build until the creator approves.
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
- **Parity:** a UI build passes `gm design parity` (artboard renders against app screenshots); any visible deviation in
  the side-by-side is a defect even when the score passes. Visual evidence supplements the exported source; it never
  replaces it.
- **Playable rounds:** run `gm live-build` in the game folder after each change, post a build item with `"ref": "live"`
  and its scenario (`https://<app-host>/live/<slug>/<ticket>?scenario=<name>` as `preview_url`), and run `gm qa playtest
  <game> --all-modes` (plus `gm verify scene` for scenes) in the background. Review does not wait for CI or a merge.
- **Never:** redesigning, dropping an approval note, or re-asking for a build the creator already judged.
- **Polish (`phase:polish`):** rounds on the live build until the creator approves the last step.
