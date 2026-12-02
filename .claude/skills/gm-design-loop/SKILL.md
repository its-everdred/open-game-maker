---
name: gm-design-loop
description: Use for any creator request to make or change part of a game, scene, screen or effect ("add a scene", "make the city...", "change how X looks"). The core loop Game Maker's agents follow: assets first, options before the final build, verify by looking, deliver something the creator can watch on a phone, then persist what was decided. Dogfooded by Claude in this repo.
---

# gm-design-loop

The creator talks; the agent designs. Designing is the product's core loop, so do it the same way every time.

When copying concept art, follow the matching-concept loop in `gm-verify` on every iteration: measure positions and
sizes as fractions of a cell, score and judge the settled capture, fix the top differences, and repeat until it passes
or the documented stall procedure applies. Include the score JSON and side-by-side in ready posts.
Before building from any reference, follow `gm-verify`'s measured feature inventory and item-by-item comparison.

For every environment apply [natural environments](https://github.com/its-everdred/open-game-maker/blob/main/preferences/natural-environments.json) and the concrete
map, ground and boundary guidance in `gm-map-inspiration`. Verify the rendered setting with `gm-verify` before delivery.

## The loop

1. **Restate** the ask in one line, plus the constraints already known: the creator's taste and past decisions
   (memory, the scene list), the game's style, what must not change. Ask only if the choice is genuinely theirs. Never hide, remove, or move
   functional menu, pause, or back controls as a visual fix without the creator's explicit request or a decision card.
2. **Assets first** (`gm-assets`). Search the packs, render a lineup of candidates, and pick from it (show the creator
   when the choice is visible). Missing? Fetch a free pack (tier 2) or clone a variant (`gm-asset-variants`).
   Building a model procedurally is the last resort, and you say so.
3. **Options before the final build.** For a big or visible decision (a scene, a style, a character, a layout) make
   about ten quick media-backed variations and recommend one. Small changes skip this.
   - One choice per screen: a round that mocks several screens (title, mode select, character select) gives each
     screen its own set of about ten options. Never bundle screens into one option.
   - One step at a time: the creator signs off a scene before the next starts. Don't build several at once.
4. **Build.** Every moving thing runs on its own loop with its own period. Keep a capture mode (time set from
   outside) so recordings are exact.
   - Characters: a one-shot clip (punch, swipe, hit) plays **once** and holds; never let it loop over a long slot (an
     0.8 s punch over 2 s reads as three punches). Slow clips with a rate for big creatures, crossfade ~0.3 s between
     moves, and fire impacts on the clip's contact frame. Vary the moves and let them react (flinch, knockback).
   - Pace from distance: a walk is ~3.5 m/s, a sprint ~10+, so derive each move's time from its path, never a fixed
     slot (a 5 s slot for a 2 s walk read as "3 times as long as it should"). Route paths along open streets with no
     doglegs, and keep characters on top of rubble and fliers above landmarks for the whole path, not just the key
     frames.
   - Sharing a ShaderMaterial's live uniforms: `{ ...mat.uniforms, own: {...} }`; `clone()` copies them frozen.
   - **Show as you go.** Post a screenshot (or a short clip) with one line at each visible milestone (new sprite,
     first pass of the motion, each fix the creator asked for) so they can steer mid-build instead of after it. Keep
     building while they look; fold their notes in at the next step.
5. **Verify by looking** (`gm-verify`) before anything is sent: stills at desktop and phone sizes, a timeline of the
   motion, and a look at every frame you cite.
6. **Deliver for a phone.** Post each track review round with `gm review post` as described in `gm-verify` so it
   reaches the review screen and its verdict returns to the worker. Use MP4 for motion and a clip with audio for
   sound. A Needs changes verdict with Re-review checked requires a new round. When unchecked, apply clear notes and use `gm review changed <ticket> <round-id-or-preview-id> <commit-sha> <pr-number>`; keep the PR limited to those notes and add `Changed per notes: <round-id>` to its body; if the notes are ambiguous, post another round. Deploy only when the creator says so.
7. **Persist decisions** where the next agent will find them: the scene list and taste in memory, product-level
   decisions in the scope. Maintain `games/<game>/design/MEDIA.md` as an index of the game's concept art and current
   media, updating it as media changes. Lessons about the process itself go through `meta-improve`.

## Taste and pushback

Each creator's preferences live in memory (feedback notes). Read them before step 3 and apply them without being
asked again. When the creator pushes back, fix the instance and update the note or skill that would have prevented
it (one line, in place).
