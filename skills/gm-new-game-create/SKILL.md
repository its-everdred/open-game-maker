---
name: gm-new-game-create
description: Use for "/gm-new-game-create", "start a new game", "make a new game", or when a New Game parent issue exists and its game must be taken from the design conversation to a running build. The Executor's end-to-end new-game pipeline. Runs the design conversation, a deep research phase, the full plan with a track for every context, one aiur Build Order of all tickets, lane workflows, and an aiur run.
---

# New game: design to running build

This is the Executor's pipeline (Kevin, 2026-12-02). Each step loads the skill that owns it; this page only fixes the order and the hand-offs. A change to an existing game is one ticket, never this skill.

## 1. Design conversation: `gm-new-game-design`
Run it with the creator (typed or voice). It ends with the game design spec and the decision inventory: `docs/<slug>/decisions.json` and `decisions.md` in open-games. Front-load only the structural questions; looks, characters and audio are decided later from real media.

## 2. Deep research ticket, filed as soon as the conversation ends
File one `kind:research` ticket on the game (`game:<slug>`, `role:game-design`, `priority:1`) that runs `research-spike` (with `anthropic-skills:deep-research` for outside sources) on the spec:
- **Comparable games and genre patterns:** the best-known games in the chosen genre, plus games that match the spec's context (camera, player count, platform, session length, tone). Cover their core loops, the design patterns the genre relies on (progression, difficulty curve, controls, camera, world structure, juice and feedback), and what to copy and what to avoid. Use web research and `gm maps search` for layouts.
- **Mechanics:** rules and numbers per core system, taken from those games and tuned to the spec.
- **Design order:** theme, then story, characters, enemies, locations, world. Later steps build on the earlier ones.
- **Assets:** packs and sets in the library (`gm assets search`, `gm maps search --maps` for settings), with gaps and their pack candidates.
- **Engine and tech:** risks and the netcode layer if there are several players.
- **Answers to the spec's open questions,** each with a recommended default.

Research is not one-shot: any builder that gets stuck on a weak reference or missing information goes back to it (a research child ticket), not to guessing.

Output goes to `docs/<slug>/research/*.md` in open-games. Every implementation ticket from step 3 is blocked on it (native GitHub blocked-by). The flow-diagram and skeleton tickets are the exceptions: they may start in parallel.

## 3. Plan: `gm-new-game-plan`, with a track for every context
Follow `gm-new-game-plan` (systems as epics, streams as lanes, flow diagram and skeleton first, the prototype ladder), and make sure every context the game needs has a track:
- **Systems:** gameplay, controls, characters and animation, enemies, maps and levels (`role:setting`), UI and HUD, story and text.
- **Audio:** music, sound, voice.
- **Platform:** saves and progression, multiplayer, settings and accessibility.
- **Art:** creative lane (`lane:creative`) and clone lane (`lane:clone`).
- **Media:** thumbnail, logo and trailer (the three media tickets).
- **Finish:** polish, and verification (QA play checks on iPhone Safari).

Leave out a context the game truly lacks, and say why in the plan.

**UI/UX tickets are prototyped in Claude, on a Claude Design canvas** (Kevin, 2026-11-29). This covers forms, HUDs, menus, settings, overlays and every New Game or app screen. Each one is filed as two linked tickets:
- **Design step** (`role:design`, `model:claude`, loads `gm-design-source`): extend the approved design (the game's design canvas, or the consolidated OGM app canvas for app screens). Never build from old components or a screenshot. Then export the source to `games/<slug>/design/<name>/` (or core `prototypes/<name>/`). Fleet workers have no Claude Design tool yet, so the Executor takes this step in its own session.
- **Build step** (`role:ui`, blocked by the design step): implements from the exported source and shared components, and passes `gm design parity` against the canvas.

**Epics, features and icons.**
- **The game epic:** one aiur epic per game, `aiur-main epic create <slug> --label "<Game title>" --icon <heroicon> --hue <0-359>`. Pick an icon and hue that read as this game, distinct from the other games' epics (`aiur-main epic list`).
- **Features:** one aiur feature per system or product feature, each with its own fitting icon and colour, added to the epic (`epic add`), with a lane per track (`feature … --lane`).
- **Mirror on GitHub:** every system also has a GitHub epic issue with native sub-issues.
- **Plain titles:** never logical IDs in titles.

**Break tickets down across every related feature.**
- **Search first:** before cutting a ticket, search the open and closed work in every feature it touches, the core's shared features included (controls, saves, the OGM host, review), with `gm work search` or `gh issue list --search`.
- **Extend, don't duplicate:** extend or depend on existing work instead of duplicating it.
- **Split by feature:** a ticket that spans features is split so each piece sits in its feature and lane, joined by blocked-by edges. Shared engine or core work goes to the core repo's feature, not the game's.

**Lock the references, then build against them.**
- **Lock first:** the creator's approved concept (and later each approved round) becomes the locked reference in `decisions.json`. Every later mock, asset and build is judged against it. Generate candidates with `gm-image-mock` from real pack assets, let the creator pick, then lock (`gm-design-loop`).
- **Point agents at the tools:**
  - assets: `gm-assets` (packs first), `gm-asset-variants` and `gm-sprite-forge` (the clone lane);
  - motion: `gm-video` and the `video2dsprite` skill (frames from a motion clip);
  - settings: `gm-map-inspiration`;
  - checking: `gm-verify` and `gm-reference-qa`.
- **Builders and critics:** every round is built by one agent and judged against the locked reference by a separate check covering style, design, motion and performance: the look parity gate, `style-check.py`, `gm design parity` for app screens, and QA play checks. A round that makes things worse is reverted, not patched over.
- **One status record:** each game keeps its state in its decision inventory and each ticket's workpad, re-read after every compaction, so the history of changes stays traceable.

## 4. One Build Order of all tickets: `aiur-build`
Publish the whole plan as one Build Order, registering the epic, its features (with their icons) and each feature's lanes as `aiur-build` publication does. It holds:
- the research ticket from step 2, every track's tickets, and the media tickets;
- typed dependencies, waves and the critical path, with the first playable as the critical path's first goal.

Validate it (`aiur build-orders <root>`), then `gm plan check --tickets <file> --game <slug>`.

## 5. Workflows per lane
The mock → prototype → implement process is defined in the **`gm-prototype`** skill (the fidelity ladder, core #830). It loads on every `phase:*` ticket, and the full-game ladder is in `gm-new-game-plan/references/prototype-ladder.md`. Every creator-facing ticket is filed on its first rung (`phase:mock model:low`) and climbs on the same issue as each rung is approved.

Give each lane its fidelity ladder as a workflow: mock (`model:low`) → prototype (`model:medium`) → build (`model:xhigh`) → polish (`model:high`), with a creator review between rungs that never blocks the fleet.
- If the running aiur has workflows (`aiur-main help | grep -i workflow`), define one per lane type and attach each lane's tickets to it.
- Until then, the `phase:*` and `model:*` labels on each ticket carry the ladder, as `gm-new-game-plan` describes.

## 6. Run it: `aiur-run`
- Put the order in a build queue for the games daemon (`aiur-main queue add … --queue <slug>`, `queue set <slug> --start-on pr_opened`), ranked against the creator's current priorities.
- Make sure the relay and review page will show each round (`gm` skill: Kevin's review loop).
- Report to the creator in plain words: what was filed, what runs first, and when the first playable will reach them, with a Play link once it exists.

## Done when
- The spec and the decision inventory are committed.
- The research ticket is filed and blocks the implementation tickets.
- The game epic and every feature exist with an icon and hue.
- Every track exists as a lane with its tickets, and none of them duplicates existing work in a related feature.
- The Build Order is published and valid, and the queue is dispatching.
