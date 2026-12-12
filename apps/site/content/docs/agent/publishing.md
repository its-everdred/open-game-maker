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
`design/ui/States.dc.html`. Keep the HTML and everything it needs together in a dedicated directory inside the game, outside Vite's public directory. When a gallery is declared, Vite's public directory must not contain symbolic links. The
build publishes that directory under `ui-library/` as part of the game build. Everyone who can access that build can
access its gallery files. Register gallery media in `assets.lock.json` with matching bytes, credits and redistributable
in-game rights; do not embed media in HTML, CSS or scripts. If media cannot be verified, the build warns and omits the
gallery while keeping the game build usable. Hidden files, Markdown and source maps are omitted, and missing galleries or symbolic links fail the build. The gallery is not loaded at game startup. Use mobile-safe assets, and manually review the provenance of inline SVG and dynamically constructed content: automated checks cover separate media and recognizable data URLs. A starter with registered assets also needs the regular `gm build assets` output; the template-only Vite build does not create it.

## Releases

Every publish is a release. Versions are Git branches with their own builds, so a creator can try an idea without touching what players see.

## Handheld export

Planned: handheld export is research, not a shipped publishing target. The proposed first target is a single game on a handheld device; broader device support comes later. Continue to apply asset rights checks to any future export.
