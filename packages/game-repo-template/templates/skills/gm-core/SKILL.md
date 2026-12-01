---
name: gm-core
description: Use at the start of every Open Game Maker job in a game repo. Routes to the gm commands and the rest of the gm-* skills.
---

# gm-core

## Intake placement
Use Aiur's Run/intake workflow for filed work; OGM does not schedule work itself. When a new request arrives, review current priorities and recommend a queue position with the effort share alongside it. Show a compact current-priorities view when asking for placement, and ask the creator to confirm or reorder. Never ask Kevin for per-machine percentages. At filing, mark whether the ticket needs the NUC asset library so PC placement can account for that dependency. Ask a short clarification with visual options only when a request has several plausible targets and choosing the wrong one would cause substantial rework; otherwise make the best-supported interpretation and proceed.

1. Read `.gm/context/bundle.json` for the job's brief. If `.gm/context/bundle.missing` exists instead, ask for the
   game's context in the build chat before changing code.
2. Work in small steps; after each `gm run`, post a still with `gm chat post`.
3. Done means the change works in the running product, meets the request and approved design, passes regression checks, and has evidence attached. Run `gm check`, `gm test` and `gm run`; return failed verification to implementation.
4. For image sizing, follow the no-stretch rule in `gm-ui-hud`.

<!-- preferences:start -->
## Creator preferences

Apply all-game entries and entries matching the ticket game, role or lane. Run `gm prefs check` when the registry changes.
- [approved-design-parity](https://github.com/its-everdred/open-game-maker/issues/1395#issuecomment-7210724570) (2026-11-26, all; owner #1449; review only: Applies to OGM app UI built from an approved Claude Design canvas; the gm design parity check is owned by ticket 1449 and is not yet registered here.): “i care about replicating even the smallest details”
- [context-accent-colour](https://github.com/its-everdred/open-game-maker/issues/1395#issuecomment-7230460916) (2026-11-27, all; owner #1449; review only: Review the chat blue and the single accent per context; automated token and parity checks are owned by ticket 1449.): “let's choose single blue for all chat elements. and generally let's try to limit UI elements to a single color within a given context.”
- [controller-icons](https://github.com/its-everdred/open-game-maker/issues/1320) (2026-11-24, all; owner #1394; review only: Visual review must distinguish action icons from letters in rendered controls.): “controller buttons on screen should always use icons. not letters”
- [controller-layer](https://github.com/its-everdred/open-game-maker/issues/1394) (2026-11-26, all; owner #1394; review only: The controller conformance rule is owned by ticket 1394 and is not yet registered here.): “games should never draw their own [controls], OGM should be the controller layer with a flexible way for games to dictate the controller buttons and layouts needed for that game.”
- [image-distortion](https://github.com/its-everdred/open-game-maker/issues/837) (2026-11-17, all; owner #837; gm check: image-distortion): “i've seen agents stretch images a lot, how might we ensure and enforce that agents never stretch images and instead re-generate new ones as needed”
- [natural-environments](https://github.com/its-everdred/open-game-maker/issues/1580) (2026-11-29, role:setting; owner #1580; review only: Natural transitions, distribution and scene detail require inspection of rendered views.): “update whatever pathing, ground, map design skill to always use the tile set we made with smooth transitions between ground, grass, etc. also update it to include the level of detail we added to the previous scenes, like the path through the forest. lush fauna, bushes, etc. always use dense, random forest for wooded boundaries instead of a perfect straight line of trees. have trees scatter along the edges and become more dense and close together into the woods to create a natural looking barrier. even though players can't walk around past the boundary, fill the rest of the screen outside the boundary with randomly placed dense trees of random variety with similar clusters densely packed trees intermingled with more sparse scatterings. the stones we have look bad and all have square edges instead of natural clustering and scattering. see if we have other tile sets, if not expand search to other packs we have and apply pixel art shader if using 3D model. go meta and ensure the next agent building any kind of environment makes a far more natural, dynamic, believable scene.”
- [pixel-finish](https://github.com/its-everdred/open-game-maker/issues/1338) (2026-11-24, role:visual; owner #1338; review only: The visual match to the original sprites requires comparing rendered art.): “the outfit screenshots do look fuzzy from our pixel art mask. the original sprites have sharper edges and sharper shade/color transitions. clear lines separating clothing from skin etc”
- [preference-conflicts](https://github.com/its-everdred/open-game-maker/issues/1395#issuecomment-7189008304) (2026-11-26, all; owner #1395; review only: Whether an ambiguous conflict was presented to the creator requires reviewing the resulting decision.): “make sure if preferences ever conflict agent either takes the newest or surfaces conflict to me”
- [preserve-functional-controls](https://github.com/its-everdred/open-game-maker/issues/1395#issuecomment-7232263471) (2026-11-28, all; owner #698; review only: The cited issue comment summarizes the preference; review changes to functional controls and the associated request or decision.): “agents never hide, remove or move functional controls (menu, pause, back) as part of a 'visual fix'. That needs Kevin's explicit request or a decision card.”
<!-- preferences:end -->
