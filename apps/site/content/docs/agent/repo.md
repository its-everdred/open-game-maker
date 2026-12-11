---
title: Game repo and SDK
summary: Where a game's files live and the SDK it builds on.
section: Build a game
order: 7
kicker: Guide
---
## Instance repository

One repository holds every game an instance makes:

- `games/<slug>/`: one game per directory. Add one with `gm new <game-2d|game-3d> <slug>`.
- `packages/<name>/`: packages shared by this instance's games.
- `docs/<slug>/decisions.json`: the game's decision inventory.

Game-specific features stay in the game's directory. Games commit `assets.lock.json` references, never asset files.

## A new 2D game

Generated from `templates/game-2d`:

{{game-2d}}

The simulation in `src/state.ts` is plain deterministic data; scenes only draw it, and the SDK clock owns every update.

## SDK

{{sdk}}

Games that declare `deterministic: true` in their manifest must use `host.rng` for game randomness. Its `next()`, `int(n)` and `seed()` methods use the session seed, which `gm replay` restores before applying the recorded inputs. Do not declare determinism when game logic also reads `Math.random()` or another unseeded random source.

## Editor panels and host controls

Games declare the editor panels and controls they support; the editor shows the available panels alongside the running game. Controls can apply changes live, revert them or save them as defaults. The host owns the game menu and on-screen input overlay; game manifests declare actions and their presentation. Supported controls include icon buttons, middle positions and count badges.

## App UI library

App screens use `apps/web/src/components/glass` and the shared tokens. The catalogue at `/admin/ui` is available to admins and maintainers; it shows components, imports and variants. Add missing variants to the library and catalogue instead of styling screen-specific controls. `node apps/web/tools/ui-lint.mjs` checks new app, site and host overlay UI against the library rules.

## Gates

`gm check`, `gm test` and `gm run` are the definition of done. `gm shot` captures evidence; `gm perf` checks frame and resource budgets.
