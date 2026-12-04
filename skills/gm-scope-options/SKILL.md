---
name: gm-scope-options
description: Load when a creation brief is vague or a choice could materially change the game.
---

# Scope and options

When creating tickets for creative work (towns, settings, screens, HUD, menus, title/loading/end screens, logos or
thumbnails), file each ticket with `lane:creative phase:mock`. File sprite rebuild and variation tickets with
`lane:clone`. Keep the phase label at the current deliverable rung; creative implementation starts only after the
mock is approved.

## Recover the source of truth

Read the job's scope ticket, current Agent Workpad, and `gm.lock.json` before proposing anything. The scope ticket
carries genre, vibe, world, and players; the lock records the chosen template, family, set, and point of view. Treat
the creator's own words as the quality bar. Never replace a specific request with a generic interpretation.

Start with the five-line plan and "defaults I'd reach for" pass from `gm-core`. Drop every default that is not
supported by the brief, or state why it is necessary to deliver an accepted item.

## Read what the creator already rejected

`design/feedback.json` is the game's rejection ledger (#567): the creator's words, the rule derived from them, and the
scope each rule covers. Read it before proposing anything and keep its rules in front of you. A rejected option never
comes back, so run `gm options check` on an option set first; when you hear a rejection or a reason, record it with
`gm options reject`, which also withdraws the open options and Commands it invalidates.

## Decide whether a choice is needed

A creation brief is vague when it names no playable mechanic or has fewer than three concrete game nouns. A narrow
edit stays narrow: use the existing acceptance list plus the requested delta, and do not reopen the whole game.

Ask only when the answer materially changes code, assets, tests, player count, point of view, or the core loop. Keep
working when a sensible reversible default does not change those things. For New Game, do not ask a camera or point-of-view question: carry the selected style pack’s camera into the plan, or leave it undetermined until its pack is tagged.

## List the feature's decisions

A feature added to an existing game holds creator decisions too (which enemy, what the chest drops, where the
button sits). Before building, add each one to the game's inventory, `docs/<slug>/decisions.json`, with options,
media or a real pack lineup, a recommendation and its sources, and list the ids under `## Creator decisions` in the
ticket body. Product only, fine-grained. Format and how they are raised: `../gm-core/references/decision-inventory.md`.

## Offer one bounded choice

For a vague creation brief, offer about ten clearly different takes in one question. Give each take one line with its
core verb, short loop, and boundary; recommend one. Different palettes or names are not different takes.

Record each option's provenance first (the packs and assets it used, its generator, and when it was built) as a JSON
file per option, post a still or clip of each with `gm chat post`, then run the ledger check and ask one blocking
question:

```text
gm options check --option "a=Gather and craft" --option "b=Race and deliver" --option "c=Defend and repair" --option "d=Grow and trade" --option "e=Explore and map" --option "f=Cook and serve" --option "g=Build and share" --option "h=Fish and collect" --provenance a=@provenance/a.json --provenance b=@provenance/b.json --provenance c=@provenance/c.json --provenance d=@provenance/d.json --provenance e=@provenance/e.json --provenance f=@provenance/f.json --provenance g=@provenance/g.json --provenance h=@provenance/h.json
gm decide --topic "Core game loop" --question "Which game loop should I build?" --option "a=Gather and craft" --option "b=Race and deliver" --option "c=Defend and repair" --option "d=Grow and trade" --option "e=Explore and map" --option "f=Cook and serve" --option "g=Build and share" --option "h=Fish and collect" --media a=<a> --media b=<b> --media c=<c> --media d=<d> --media e=<e> --media f=<f> --media g=<g> --media h=<h> --recommend a --reason "Fits the cozy pitch" --provenance a=@provenance/a.json --provenance b=@provenance/b.json --provenance c=@provenance/c.json --provenance d=@provenance/d.json --provenance e=@provenance/e.json --provenance f=@provenance/f.json --provenance g=@provenance/g.json --provenance h=@provenance/h.json --blocking
```

Open at most three Commands during an edit or a single-ticket build, not counting the ticket's inventory decisions
and its prototype review, which are always non-blocking (ship the recommendation meanwhile). A new game from the New Game flow follows `gm-new-game-design` instead (no cap). Raise picks non-blocking and keep
building the recommendation (`gm-design-review`, "Never block"; the aiur expiry that once forced blocking, aiur #7872,
was fixed 2026-11-09). Put each pick in the inventory first: save the ticket body, use
`gm decisions next --ticket <n> --body <ticket-body.md>` and `gm decisions raise <id>`; inventory Commands are
non-blocking and require media for every option. `gm decide` is non-blocking unless you pass `--blocking`, and
`gm command request` always blocks: block only on a scope question the ticket cannot proceed without, as above.
Continue independent work either way. When the ticket cannot go on without the answer, give the Command a key
(`gm decide --key <game>/<topic>`) and park on it (`gm build park <ticket> --on <key>`); the answer queues the ticket
again with a `gm-decision-answer` comment holding the pick and any per-option notes. Apply that answer first.

## Lock the agreed scope

Record the chosen direction under `## Acceptance` in the ticket's Agent Workpad with observable keep and kill criteria:
what the player can do, what evidence proves it, and which tempting mechanics remain excluded. Preserve
unchosen ideas separately instead of quietly blending them into the build.

For a scope ticket, encode the same agreement in `.gm/scope/<session-id>.json`, including explicit included and
excluded lists plus ticket acceptance criteria, then run
`gm scope done --file .gm/scope/<session-id>.json`. Do not start game implementation until the agreed scope is filed.
For the dedicated New Game flow, `gm-new-game-design` is also loaded on the scope ticket: finish its initial inventory
and raise the first five to eight media-backed decisions before running `gm scope done`. The planner expands that
inventory after Finish; the creator should already have a review queue when the game opens.

## Other skills and tools
Every skill: gm-core's [Load when… index](../gm-core/SKILL.md#load-when) (`gm skills search <words>`); every tool: [Other tools](../gm-core/SKILL.md#other-tools). This skill uses `gm build park`, `gm chat post`, `gm command request`, `gm decide`, `gm decisions next`, `gm decisions raise`, `gm options check`, `gm options reject`, `gm scope done`.
