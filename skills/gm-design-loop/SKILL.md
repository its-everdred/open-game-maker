---
name: gm-design-loop
description: Use for every creator request to make or change part of a game or the app (a scene, screen, HUD, menu, art, sound, gameplay or effect), whether it comes from New Game creation or the editor chat, and on every ticket labelled phase:mock, phase:prototype, phase:build or phase:polish. The three-step wrapper: mock, prototype, implement, one creator review per round, the next step loaded automatically on approval.
---

# gm-design-loop

The creator talks; the agent designs. A creator request climbs three steps on **one ticket**, each step reviewed by
the creator. This skill holds what every step shares; each step's own rules live in its skill, which the step's
`phase:*` label loads for you.

| Step (label) | Effort | Skill | Tool | Delivers |
|---|---|---|---|---|
| Mock (`phase:mock`) | low | `gm-design-mock` | Codex image generation (`gm-image-mock`, the mock broker) from real pack assets | About ten image mocks, rough sound takes, a clip or paper mock of the gameplay |
| Prototype (`phase:prototype`) | medium | `gm-design-prototype` | Claude on a Claude Design canvas | About ten variations of the approved mock, in context, with exported source |
| Implement (`phase:build`, then `phase:polish`) | xhigh, then high | `gm-design-implement` | The game or app code, from the exported source | The real thing at every screen size, then polish rounds on the live build |

Each step uses the best tool for its job (Kevin, 2026-12-02: "mocking should always use the codex image generation
tool, prototyping should always use claude + claude design"). No step is skipped: a prototype needs the creator's
approved mock, an implementation needs the approved prototype. Every `lane:creative` ticket (towns, settings, UI
screens, HUD, menus, title, loading and end screens, logos, thumbnails) starts at `phase:mock`. Lessons and evidence:
`references/lessons.md`. New-game staging: `../gm-new-game-plan/references/prototype-ladder.md`.

## The system moves the steps
- **Approval advances the step.** When the creator approves a round, the review relay (`tools/review-page/src/phase.ts`)
  and the API's advance command (`services/api/src/commands/advance.ts`) swap `phase:*` and `model:<effort>` to the next
  step on this ticket and rework it. The next turn loads the next step's skill. Never change those labels yourself,
  never ask for more effort, and never pretend to have more.
- **`gm check` enforces each step** on the PR: a mock may not change game source and needs request-mock records; a
  prototype or build must carry the approved step forward.
- After the last step is approved, the close gate allows the close.

## Every turn
1. **Restate** the ask in one line, plus what is already known: the creator's taste and past decisions, the game's
   style, what must not change. Never hide, remove or move functional menu, pause or back controls as a visual fix
   without the creator's explicit request or a decision card.
2. **Search related work first.** Run `gm work search <feature or topic>` and read the Aiur overlap review on the
   ticket: decisions, open and recent tickets and PRs, branches, merged code, tools, pipelines and approved assets.
   Record a verdict in the workpad: **build** (and why this is new ground), **extend** the named module or PR, or
   **fold into #<ticket>**. Never start a parallel implementation of an existing capability; if streams overlap, name
   one owner and move the rest there. Before handing off a PR, save the search's `--json` and pass it to `gm check
   --body <pr-body> --work-bundle <file> --pr <number>`; name what this work extends in `## Related work`; then run
   `gm work pr-check --body <pr-body> --base origin/main --pr <number>`, the check CI runs first: it also needs the
   `Closes`/`Refs` ticket link and the overlap-review note's target named (in the core repo, use the command in AGENTS.md).
3. **Raise decisions.** On the first turn, raise the ticket's `open` inventory decisions (the ids under
   `## Creator decisions`; when there are none, first add the feature's decisions to `docs/<slug>/decisions.json`),
   one non-blocking Command each, and record answers back: `../gm-core/references/decision-inventory.md`.
4. **Assets first** (`gm-assets`): search the packs, render a lineup, pick from it. Missing? Fetch a free pack or clone
   a variant (`gm-asset-variants`). Building a model procedurally is the last resort, and you say so. For every
   environment apply [natural environments](https://github.com/its-everdred/open-game-maker/blob/main/preferences/natural-environments.json)
   and `gm-map-inspiration`.
5. **Start from the last approved output:** the approved round's sha and media, never your own last trial. Score against
   the creator's real target (his concept crop or the approved media) with `gm-verify`'s measured feature inventory and
   matching-concept loop; include the score JSON and side-by-side in ready posts.
6. **Fold in every note.** An approval that carries a note ("looks good, but add X") is a change request first: do X as
   the next round on this step. Carry earlier notes forward; never close one while it is still unmet. A "needs changes"
   verdict with Re-review checked requires another round on the same step. When unchecked, apply clear notes with
   `gm review changed <ticket> <round-id> <sha> <pr>`, keep the PR limited to them and add `Changed per notes:
   <round-id>` to its body; post another round if the notes are ambiguous.
7. **Show, don't tell.** Each option gets its own media, a one-line caption saying what it decides, and readable
   close-ups (each item at least 150 px). Motion goes up as MP4 or GIF, sound as audio. Options differ on what matters,
   and each is a visible step toward the concept, never a near-copy of the current screen. For a look he dislikes, give
   about ten options rendered in the real game, starting from other games' screens. One choice per screen: a round
   that covers several screens gives each screen its own option set, never one option that bundles screens.
8. **Verify by looking** (`gm-verify`) before anything is sent: stills at 390x844, 844x390, 820x1180 and 1180x820, a
   timeline of the motion, a look at every frame you cite. Never post estimates, fixture tests or a still that stopped
   short of the screen.
9. **Post one round and one question per screen, then end the turn** in human-review. Use `gm review post` so the round
   reaches the review screen and its verdict returns to you. Raise picks non-blocking with media on every option; keep
   building and ship your recommendation as provisional meanwhile. Never re-polish and re-ask before his verdict, and
   never ask the same question twice.
   Gameplay, rules, feel and controls reviews need a published play link: build the recommendation first and raise the
   review once it is playable. See [Kevin's preference](https://github.com/its-everdred/open-game-maker/blob/main/preferences/playable-gameplay-reviews.json).
10. **Ship each round that beats prod.** Mark the PR ready with `Refs #<ticket>` so it merges and publishes, and keep
    iterating on a new branch; the ticket stays open until the last step is approved. A playable round that changes
    what the creator can do or see carries its prototype review: play link (a declared `scenarios` entry named with
    `&scenario=`), phone clip, works now, known limitations, 3–6 decisions to weigh in on.
11. **Decide engineering yourself.** Only taste and product choices go to the creator, and every one of those does: never settle an inventory decision silently.
12. **Persist what was decided:** record what the approved round leaves to build on (`gm decisions answer <id> <label>
    --reuse <path> --generator <script>`), keep `games/<game>/design/MEDIA.md` current, and send process lessons
    through `meta-improve`.

## Building motion (any step)
- A one-shot clip (punch, swipe, hit) plays **once** and holds; slow clips with a rate for big creatures, crossfade
  ~0.3 s between moves, fire impacts on the contact frame, and let targets react.
- Pace from distance (a walk ~3.5 m/s, a sprint ~10+), never a fixed slot; route paths along open streets and keep
  characters on top of rubble and fliers above landmarks for the whole path.
- Every moving thing runs on its own loop with a capture mode (time set from outside) so recordings are exact.
- Sharing a ShaderMaterial's live uniforms: `{ ...mat.uniforms, own: {...} }`; `clone()` copies them frozen.
- Show as you go: post a still or short clip at each visible milestone and fold notes in at the next step.
