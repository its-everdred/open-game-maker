---
name: gm-design-mock
description: Use on a ticket labelled phase:mock, the first step of gm-design-loop, and for the first look review of a New Game. Make the cheapest things the creator can judge (about ten image mocks per screen through gm-image-mock and the mock broker, built from real pack assets; rough sound takes; a paper or playable sketch of the gameplay), check them, and post one review round.
---

# Mock (`phase:mock`, effort low)

Follow `gm-design-loop` for every turn; this skill adds only what the mock step does. How each image is made (broker,
references, art brief, aspect sets, critique): `gm-image-mock`. How the round is posted and answered:
`gm-design-review`.

## The step

1. **Start from what is approved.** `gm context <ticket>` and `gm design current --json`. When an approved design or
   earlier approved round exists, every mock attaches it and extends it; an off-design mock is a defect (creator,
   2026-11-27, core #1485). Read `games/<slug>/design/art-direction.md` when it exists; it is the game's style card.
2. **List the screens and decisions** the ticket covers: one option set per screen
   ([review-one-pick-per-screen](https://github.com/its-everdred/open-game-maker/blob/main/preferences/review-one-pick-per-screen.json)),
   each an inventory decision in `docs/<slug>/decisions.json` (`gm-scope-options`, "List the feature's decisions").
3. **Write the art brief** (`gm-image-mock`, `references/art-brief.md`) and pick the moment each screen shows
   (`references/moments.md` there).
4. **Make about ten options per screen**
   ([review-option-count](https://github.com/its-everdred/open-game-maker/blob/main/preferences/review-option-count.json),
   at least eight, at most twelve, the Command limit), each a different axis: never tints of one scene. Generate phone
   portrait first; make the full aspect set only for options that pass the critique.
5. **Critique and verify** every image (`gm-image-mock` "Critique", then `gm-verify`) and run the gates below.
6. **Post one round** (`gm-design-review`, "Post a round"), recommendation first, each option captioned with the axis it
   explores, labelled as a mock-up. End the turn in human-review; build nothing on the pick.
7. **On approval**, write or extend `games/<slug>/design/art-direction.md` from the approved option: its brief, prompt
   card, refs and feasibility list (`gm-image-mock`, "Before a mock becomes a build target"), and record the answer
   with `gm decisions answer <id> <label> --reuse <round folder>`. The system then moves the ticket to
   `phase:prototype`.

## What else a mock round can hold

- **Rosters are voted item by item.** For characters or any set the game ships several of, ask how many the game starts
  with, then offer twice that many (and never fewer than about ten), each its own card with a name and a one-line
  personality, pushed past the kit's default look (colours, props, expression, pose). Never pre-bundled collections.
- **Supporting pictures** when the review needs them: character select, block sets, frames, palettes, a menu. Same
  rules.
- **Sound** is a rough take from the library, never a description: `gm-audio` (music and effects), `gm-voiceover` and
  `gm-image-mock` "Voice samples" (voices).
- **Gameplay** is a paper mock (an annotated still sequence of one moment) or a playable greybox slice; how it feels is
  never a still (`gm-image-mock` `references/moments.md`, "What a still cannot show").

## Never

Production code or game source changes, hand-coded SVG logos, generic stand-ins, a lineup or empty field in place of
a mock, an option without media, a built-in image tool. A mock is a reference for the next step, never implementation
source.

## Gates before the PR

- `gm check --lane creative --phase mock`: no game source changed (`games/<slug>/src`, `src/`), and every committed
  image has its request-mock record with 2+ pack/set refs, or the game logo alone for a title, loading, end or thumbnail
  screen.
- `gm look check --changed --phase mock`: every changed still has a passing look answer.
- `gm options check` on each option set against the feedback ledger.
- `gm check images` when the round adds or changes an image slot in `gm.manifest.json`.

## Other skills and tools
Every skill: gm-core's [Load when… index](../gm-core/SKILL.md#load-when) (`gm skills search <words>`); every tool: [Other tools](../gm-core/SKILL.md#other-tools). This skill uses `gm check`, `gm check images`, `gm context`, `gm decisions answer`, `gm design current`, `gm look check`, `gm options check`.
