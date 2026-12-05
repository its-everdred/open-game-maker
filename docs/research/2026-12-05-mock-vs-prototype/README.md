# Mock vs prototype: why game screens ship uglier than their mocks (2026-12-05)

Kevin, 14:55Z on the review page: "prototype is still often far uglier than mocks". Same complaint before: og#1195 ("the 10th
time a UI change didn't go through" Claude Design), og#1182, core#1578 ("agents aren't capable of visual parsing").
Cases: the Blobs versus board (og#1410, og#1451) and character select (og#1389).

Evidence (390x844, WebKit, prod build_01M931N7): `assets-local/review/blobs/1410/design-source/sbs-versus.png` (mock | design |
live) and `assets-local/review/blobs/1389/design-source/sbs-select.png` (design | live).
Canvas (Claude Design): https://claude.ai/artifact/EU6RYPJBruozj2nWXsniDr

## The gap, measured

**Versus board** (approved mock `games/blobs/review/1410/01-idle.png`, from the code prototype `design/anime-hud`):

| Part | Mock | Live |
|---|---|---|
| P1 board | 230x446 at x 8, 36 px cells | 186x436 at x 42, ~31 px cells; 34 px of dead space at its left |
| P2 board | 134x254, 20 px cells | 72x166, ~12 px cells |
| Frames | 3 px solid border in the seat colour, 14 px radius, two outer glows and an inner glow | a faint 1 px line; P2 red, not its character colour; square corners |
| Cell area | #121725 with a fine grid | translucent, the background shows through |
| Top HUD | P1 / NEXT / P2 panels 150 + 66 + 150 px, NEXT shows two blobs | squeezed to fit beside the host menu; NEXT empty in the capture |
| P2 badge | magenta ring | a teal-and-gold disc unrelated to the design |
| Background | dark navy with side-coloured glows and speed lines | brown and red haze |

**Character select** (no approved target: `decisions.json` select was "pending anime-battle design"): characters ~45 px tall in
a 3x2 grid with no labels; names repeated in a separate grid of six chips plus a big name pill; the ring under the selected
character is 1 px; dungeon-floor backdrop unrelated to the battle look. Kevin: "only show name labels under character".

## Root causes (in order of weight)

1. **The design gate was rubber-stamped by our own script.** `executor/file-ticket.sh` appended "Design: mock-first; this
   ticket's own mock round is the design review" and `design:approved` to every Open-Games UI ticket, so aiur's DesignGate
   never held one for a real design. og#1410 carries exactly that line. **Fixed:** games UI tickets now get
   `Design: pending Executor Claude Design pass` and `role:design`, no `design:approved`, so they wait for the design pass.
2. **Workers never loaded the parity rules.** The rules ("render the artboard, capture the build at the same size, side by
   side, any visible deviation is a defect") live in `gm-design-implement`, mapped only to `phase:build`/`phase:polish`; none
   of these tickets had a phase label. Open-Games `role:ui` lacked `gm-design-loop`, there was no `role:design` mapping,
   og#1451 had no role label at all (rollout 2026-12-05T03:11: only gm-core, gm-set-kaykit, gm-design-review inlined), and
   og#1389 was `role:visual` only. og#1410's 12-04 rollout shows role:ui's `gm-ui-hud` mapped but not inlined (well under the
   preload budget; cause unknown, an aiur question). **Fixed:** config and labels below.
3. **The game re-draws the design instead of copying it.** The versus target was already code (`design/anime-hud`), but the
   game draws boards as Three.js canvas textures (`src/render/anime-board.ts`) sized by its own layout code
   (`render/layout.ts`); workers tuned stroke widths and never took the artboard's numbers. Select had no source at all, so
   og#1389 improvised from the old layout ("stay inside the existing select layout" in its body).
4. **No check compares a round to its target.** `gm design parity` (planned in core #1449, closed) is not in the CLI (`gm
   design` has only `current`). `gm look sheet/check/score` exist but compare a worker-chosen still, and `look check`
   passes a screen with no target. Rounds reached Kevin with "preview stills" because host WebKit capture timed out at load
   60-80, and the host visual gate is off by Kevin's choice (merge on tests). Nobody put mock, design and live side by side
   until Kevin did.
5. **Image-generated mocks give nothing to copy.** Most Blobs UI mocks are `gm-image-mock` pictures
   (`assets-local/review/blobs/1253/curated/screens/*`); a worker can only eyeball them.

## What changed today

- **Claude Design source** for both screens, built from the approved prototype and the game's real assets (Tiny Swords idle
  sheets, the anime-hud blob and frame CSS), with Kevin's notes applied: P1 board 39 px cells (248x482), frames in each
  seat's character colour, P2 panel under the host menu, host controls' space reserved; on select, one name label under
  each character, no chip grid. Canvas above; code in Open-Games PR #1465 (`games/blobs/design/versus-board/`,
  `games/blobs/design/character-select/`, `decisions.json` targets + `source`, test updated).
- og#1389, og#1410, og#1451: `role:ui`, `role:design`, `design:approved`, a `Design:` line naming the canvas and source;
  `role:visual` dropped from og#1389 (image-mock skills, wrong lane for copying). Instructions delivered with `decide.sh`:
  replicate the source component by component, side-by-side mock / design / live on every round. og#1410 (PR #1462) owns
  boards and frames, og#1451 owns the top HUD.
- Open-Games `.aiur/config` (backup `config.bak-<ts>`, hot-reloaded): `role:ui` += gm-design-loop; new `role:design` =
  gm-core, gm-design-implement, gm-design-loop, impeccable, gm-ui-hud, gm-verify. Core config already had both.
- `executor/file-ticket.sh`: no auto-approval for games UI tickets (root cause 1).
- Skill rule (core PR #2063, closes #2062): "Game screens: replicate the design source" in gm-design-loop.

## The process from here (mock → prototype → copy)

**(a) Mock form.** A game *screen* (HUD, menu, select, results) is mocked as a code artboard on a Claude Design canvas, by the
Executor, from real pack assets, with `data-part` names; it is exported to `games/<slug>/design/<screen>/` and becomes the
`decisions.json` target (`target` render + `source`). Image generation stays for scenes, moods and art direction; an image
mock of a screen is inspiration only, and before it can be a target `gm design spec` measures it (boxes, palette, type) into
a code scaffold. (core #2060)

**(b) Copy loop.** The worker builds from the source, then loops: capture the build (same viewport, same assets, WebKit) →
`gm design parity` (per-part boxes within 2 px, SSIM per part) → fix → repeat until it passes. The game exposes its part
boxes through a capture hook so the check is per element, not one blurry score. Until #2058 lands: `gm look score` plus a
hand-made sheet. (core #2058, skill rule #2062)

**(c) Gate.** No game UI round becomes a card without a passing `parity.json` and the mock | design | live sheet as its first
image; a failing round is reworked by script with the measured deltas, without asking Kevin; a screen with no source goes
back to the Executor's design pass. (core #2059)

**(d) Capability bake-off.** Not run today (needs #2058 to score fairly). Filed as core #2061: Codex medium / Codex high /
Claude, each with the role:design skills with and without `ce-design-iterator` + `frontend-design`, copying one small Blobs
screen from code source; winner into `docs/meta/capability-matrix.md` ("Game UI from a code design source") and into the
`role:design` mapping.

**(e) Where each rule lives** (per `docs/layers.md`):

| Rule | Layer | Where |
|---|---|---|
| Screens mocked as code, Executor does the canvas pass | core skills | gm-design-mock / gm-image-mock / gm-design-loop (#2060) |
| Replicate source, sheet on every round | core skill | gm-design-loop (#2062, PR #2063); gm-design-implement already |
| Skills a game-UI ticket loads | games config | Open-Games `.aiur/config` `by_label` role:ui / role:design (done) |
| No design, no dispatch | Executor tooling + aiur | `file-ticket.sh` (done) + aiur DesignGate (existing) |
| Parity check on game screens | core gm CLI + SDK hook | `gm design parity` (#2058) |
| Round gate | core review tooling | review relay / card builder (#2059) |
| Which worker copies best | core docs + games config | capability matrix + role:design mapping (#2061) |
| One game's targets | Open-Games | `games/blobs/review/decisions.json` `source` (PR #1465) |

## Open points
- `gm-ui-hud` mapped by `role:ui` but not inlined on og#1410 (2026-12-04 06:41Z rollout): report to the PC aiur session.
- `game:blobs` still maps `gm-set-kaykit`, the retired kit-diorama style set; Blobs now uses Tiny Swords and the anime-battle
  look. Not changed here.
- The gm skill names a `gm-design-source` skill for `role:design`; no such skill exists (core config maps
  gm-design-prototype). Fix the gm skill text.
- Landscape (844x390) and tablet artboards are not drawn yet; both sources are phone portrait only.
