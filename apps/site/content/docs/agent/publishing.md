---
title: Publishing
summary: From a merged change to a build players can open.
section: Build a game
order: 8
kicker: Guide
pair: play
---
## Preview

`gm preview [--ticket <number>] [--branch <id>]` builds the workspace for the creator's review without touching the live release. The verdict returns to the ticket.

## Publish

`gm publish <slug>` builds a registered game at its repository's main, or `--sha <ref>`, and publishes it. It runs on the host, by the operator; `--dry-run` shows the registered game's facts without building.

## What ships

- Only assets whose rights allow `in-game` and whose audience fits the build.
- `CREDITS.md` with every required attribution.
- No inspiration images, source maps or raw asset files.

A game may declare a component gallery in `design/ui-library.json` with a `gallery` path, for example
`design/ui/States.dc.html`. Keep the HTML and everything it needs together in a dedicated design subdirectory. The
build publishes that directory under `ui-library/`; include only files and assets you can redistribute with the game.
Hidden files and source maps are omitted, and missing galleries or links fail the build. The gallery is not loaded at game startup.

## Releases

Every publish is a release. Versions are Git branches with their own builds, so a creator can try an idea without touching what players see.

## Handheld export

Planned: handheld export is research, not a shipped publishing target. The proposed first target is a single game on a handheld device; broader device support comes later. Continue to apply asset rights checks to any future export.
