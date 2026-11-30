---
name: gm-prototype
description: Use on every creator-request ticket (a screen, art, sound, gameplay or feature the creator asked for), i.e. any ticket labelled phase:mock, phase:prototype, phase:build or phase:polish. Choose the least costly review that fits the work, then carry approved decisions through the build.
---

# Fidelity ladder

For UI design and implementation, use `gm-design-source` alongside this ladder: carry the exported design source forward between rungs.

A creator request uses the fidelity rungs that fit the work on **one ticket**. Each visual review round ends in the creator's review. A
"needs changes" verdict with Re-review checked requires another round on the same rung. When unchecked, apply clear notes and record changed per notes; keep the PR limited to those notes and add `Changed per notes: <round-id>` to its body; post another round if the notes are ambiguous. Approval moves the ticket up a rung, and the system
raises your reasoning effort. Lessons and evidence: `references/lessons.md`. Rung media rules:
`../gm-new-game-plan/references/prototype-ladder.md`.

At `phase:mock`, choose the cheapest review that answers the actual question. New visual directions normally start
with image mocks (`gm-image-mock`); a build carries the approved prototype forward. Backend-only work with no visual
or player-facing choice needs no visual mock or prototype: implement and verify its behavior directly.

For a screen, first inspect the approved design and component library. For a game, run `gm context` and follow the
`ui_library` pointer in `design/design.json`; read the library and the game's approved UI decisions. For OGM's own UI,
start from `docs/design/ogm-glass/`, `prototypes/ogm-glass/` and its approved component kit. Check whether the
approved design covers this particular screen.
When it does, choose one path yourself and record the design, coverage and path in the workpad:

1. Skip the mock and use `phase:prototype` / `model:medium`. For a new ticket, file it at that rung. If an existing
   or automatically filed ticket is still at `phase:mock`, record the coverage and choice, then ask the Executor to
   use the tracker phase writer to set `phase:prototype` / `model:medium` and re-dispatch it. This is a routing action,
   not a creator decision: do not fabricate a mock approval. Keep independent work moving while it is corrected.
   Build from the existing components and review one faithful prototype with a play link and stills. Where `gm check` uses a review ledger,
   record the existing creator-approved screen target and its actual approval rung in `review/decisions.json`; do
   not invent an approval to pass the gate.
2. Stay at `phase:mock` and attach the approved artboards and component stills to every image request, so the mock
   follows the existing design. Use the library pointer to find the approved references, not unrelated images.

If the approved design does not cover the screen, follow the normal mock-first path. Never claim approval for a
provisional design, and never turn the backend exception into a reason to skip a player-facing decision.

| Rung (label) | Effort | Deliver | Never |
|---|---|---|---|
| `phase:mock` | low | The cheapest thing the creator can judge: image mocks (imagegen), rough sound takes, a clip or paper mock of the gameplay. Each one is built from the real concept, cast and screen. | Production code, hand-coded SVG logos, generic stand-ins |
| `phase:prototype` | medium | Three in-engine variations (A/B/C) of an approved mock, or one faithful component prototype of a covered fixed design, in context: rendered in the real scene, sound on its event, a playable greybox slice, a clickable screen in the shell | Polishing; drifting from the approved mock |
| `phase:build` | xhigh | The real thing in the game, at every screen size, carrying the approved rung over exactly | Re-designing; dropping any approval note |
| `phase:polish` | high | Rounds on the live build until the creator approves | Re-asking for a build he already judged |

## Every turn
Before a new round or implementation, inspect the system's related work: its decisions, open and recent tickets and
PRs, branches, merged code, tools, pipelines and approved assets. Run `gm work search <feature or topic>` and read the
Aiur overlap review on the ticket, including their limitations; inspect anything they cannot resolve. Record a verdict
in the workpad: **build** (and why
this is new ground), **extend** the named existing module or PR, or **fold into #<ticket>**. Do not start a parallel
implementation of an existing capability. If streams overlap, identify one owner, carry useful files and assets to
that owner and move the remaining scope there; pause the redundant work. Keep continuation tickets under the same
system epic and feature lane. This is a review practice, not a hard block on opening a mock round.
Before handing off a PR, save the search's `--json` output and pass it to `gm check --body <pr-body> --work-bundle
<file> --pr <number>`; name any overlapping PR that this work extends or supersedes in `## Related work`.

For a playable prototype round, run `gm live-build` in the game folder after each change. In `gm review post`, use a build item with `"ref": "live"` and its scenario; for a review-page feed put `https://<app-host>/live/<slug>/<ticket>?scenario=<name>` in `preview_url`. Review does not wait for CI or a merge.

1. **Read your rung** from the `phase:*` label and the review ledger. Build only what that rung delivers. Your
   effort is set by the `model:<effort>` label. Never change it, never ask for more, and never pretend to have more.
   On the first turn, raise the ticket's `open` inventory decisions (the ids under `## Creator decisions`; when the
   ticket lists none, first add the feature's decisions to `docs/<slug>/decisions.json` and the section to the
   ticket), one non-blocking Command each, and record answers back: `../gm-core/references/decision-inventory.md`.
2. **Start from the last approved output.** That is the approved round's sha and media, not your own last trial
   and not a model-made mock. Score against the creator's real target (his concept crop or the approved media).
   For a scene mock, use `gm-scene-clone` to identify assets, preserve structure intent and compare the real render.
3. **Fold in every note.** An approval that carries a note ("looks good, but add X") is a change request first:
   do X as the next round on this rung. Carry earlier notes forward. Never close one while it's still unmet.
4. **Show, don't tell.** Each option gets its own media, a one-line caption saying what it decides, and readable
   close-ups (each item at least 150 px). Motion goes up as MP4 or GIF, sound as audio. Options must differ on what
   matters. When exploring a new look, each must be a visible step toward the concept, never a near-copy of the
   current screen. A covered fixed design instead calls for fidelity to the approved design. For a look
   he dislikes, give five rendered options (A–E), starting from other games' screens. A round that mocks several
   screens gives each screen its own option set; never one option that bundles screens together. At `phase:prototype`, deliver exactly three in-engine variations (A/B/C) of the approved mock when exploring an open choice. Vary a meaningful visual axis such as palette, frame weight, or density; show each phone-first still or clip beside the approved mock and caption the decision it represents. For a covered fixed design, deliver one faithful component prototype with a play link and stills; preserve its approved layout, palette and details. For UI, use the web-design skills mapped to the visual lane (Impeccable) together with the game's art direction. For a three-option round, put all three media-backed options in one non-blocking Command; keep building and ship your recommendation as provisional while the creator decides.
5. **Show the real game:** use app-shell stills of a fresh build at all four sizes
   (390x844, 844x390, 820x1180 and 1180x820). Every in-game still must show the board filling the screen. For
   motion or sound, a `gm run` scenario clip. Never post estimates, fixture tests or a still that stopped short of
   the screen. Post the live round as soon as the build is ready. Run `gm qa playtest <game> --all-modes` and, for
   scenes, `gm verify scene` in the background; fix failures and report any unchecked findings before shipping.
6. **Post one round and one question per screen, then end the turn** in human-review. Raise picks non-blocking,
   with media on every option (one Command per screen, or one Command with a question per screen), and build your recommendation meanwhile. Never re-polish and re-ask before his verdict, and
   never ask the same question twice.
7. **Ship each round that beats prod.** Mark the PR ready with `Refs #<ticket>`, so it merges and publishes, and
   keep iterating on a new branch. The ticket stays open until the creator approves the last rung. A playable
   round that changes what the creator can do or see carries its prototype review in the round and the PR body:
   play link, phone clip, works now, known limitations (checked in that build), 3–6 decisions to weigh in on. The
   play link starts the slice you built: declare it in the game's `scenarios` (named start state, fixed seed, no
   title or menus) and name it with `&scenario=`, so the creator plays the piece on the card without loading the game.
8. **Decide engineering yourself.** Only taste and product choices go to the creator, and every one of those
   does: never settle an inventory decision silently. Ship, scope, retries and tooling are yours, or the
   Executor's for host-only steps.

## On approval (automatic)
The reconciler swaps `phase:*` and `model:<effort>` to the next rung on this same ticket and reworks it with
the rung's template. Earlier rungs' throwaway code is replaced, not polished. Approved assets on main win over
anything baked into a mock. After the last rung is approved, the close gate allows the close. Record what the approved
round left to build on in the inventory (`gm decisions answer <id> <label> --reuse <path> --generator <script>`), so
`gm context` points later tickets at it.
