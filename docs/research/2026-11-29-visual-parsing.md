# Visual parsing: why the glass buttons came out flat (core #1578)

Kevin, 2026-11-29, on the first round of core #1578 (glass buttons to match his iOS 26 Liquid Glass screenshots):
"it still used a solid single border with no light gradients like the reference … generally i get the sense our
agents aren't capable of visual parsing."

**Short answer: the models can see the rim, but our process never made them describe it, compare it or measure it.**
All three models in the bake-off name the uneven rim when asked to list features. The worker was never asked. It
viewed two of the five references, wrote the CSS 37 seconds later at low effort, and later noted "the dark rim is
still flatter than the reference". It shipped that gap as a "mock limitation". Our brief also described the bottom
edge wrongly, and the worker built what the text said. No gate we have measures a rim, and the worker never received
the gm-verify copy that holds the close-the-gap loop.

Evidence lives beside this file in `2026-11-29-visual-parsing/`: the bake-off outputs and `rim_profile.py`.

## 1. Did the worker look at the references?

Yes, but too briefly, at low effort, and only two of the five.

- **Run.** Codex `gpt-6.1-terra`, effort `low`: every `turn_context` in the rollout says so. The Executor filed the
  ticket with `model:low` at 03:21Z and switched it to `model:claude` + `model:high` only at 06:50Z, after Kevin's
  verdict.
- **Rollout.** Main thread
  `~/.aiur/accounts/codex/gamebuilder/sessions/2026/11/28/rollout-2026-11-28T19-24-25-01a22555-….jsonl`, plus
  eight forked review sub-agents (20-30 … 20-48) and the 22-49 rework.
- **How it looked.** Codex has no top-level `view_image` call here. Images are viewed through
  `tools.view_image(...)` inside the `exec` code tool, so a grep for a `view_image` function call finds 0. The image
  bytes are in the rollout as `input_image`, at full resolution (`detail: original`; refs at 197×1470 and 207×603).
  Resolution and compression were not the limit.

| Time (Z, 11-29) | What it viewed | What it then said or did |
|---|---|---|
| 03:25 | Listed the refs dir. Fetched Apple HIG Materials and searched for WWDC25 Liquid Glass. | Tried the image broker, which refused UI screenshots. It then idled 50 min on that "blocker". |
| 04:17 | (Executor: build it in CSS; `phase:mock` removed) | |
| 04:20:31 | `dark-toolbar-stack.jpg` | none |
| 04:20:35 | `light-back-progress-more.jpg` | none |
| **04:21:12** | | **Wrote `glass-controls.css`**: `border: 1px solid rgb(255 255 255/.14)`, `inset 0 1px 1px` white .17 on top, `inset 0 -1px 1px` **black** .15 at the bottom, no gradient. 37 s after the last ref, with no written feature list (the reasoning summaries are empty at low effort). |
| 04:22–04:23 | Its own renders, then a 1200×900 comparison sheet | "The comparison shows the dark rim is still flatter than the reference and the light control has a stronger bottom edge; **I'm keeping those visible as mock limitations**." |
| 04:31–04:33 | dark comparison | Fixed a real bug (`--control-shadow: none` voided the whole `box-shadow`) and added a browser assertion that the shadow computes. |
| 04:34–04:37 | Five per-reference sheets (1960×2428 etc.) | Noticed that "the comparison sheet shrank the tall reference too far to judge" and enlarged it. It made no material change after looking. |
| 04:43–04:48 | | Nine review sub-agents: correctness, standards, testing, adversarial. **None was a visual review.** |
| 05:23 | Two sheets again | CI fix only (tokens moved to `tokens.css`). PR #1586 said `Closes #1578` and merged before Kevin saw it. The Executor reopened the ticket at 06:17. |

It never opened `dark-close-markup-share.jpg`, `dark-address-bar.jpg` or `light-address-bar-tabs.png` on their own.
It saw them only inside comparison sheets, after the CSS existed.

### What the reference actually shows (measured)

Luminance was sampled on `dark-toolbar-stack.jpg`, back button, centre (93.5, 83), r = 72 px. Values are 0–255.

| Feature | Measured |
|---|---|
| Page background | 25 (`#191919`) |
| Fill | 30 (`#1e1e1e`): one step lighter than the page, flat in the middle |
| Rim, top centre (0°) | peak **93** (`#5d5d5d`), about 3 px wide |
| Rim, bottom centre (180°) | peak **92**, the **same as the top** (not a shade) |
| Rim falloff | 30°: 64, 60°: 36–42, **90°/270°: 30, i.e. no highlight on the sides** |
| Outer edge on the sides | a dark hairline of **5** (`#050505`) just outside the fill at 90°/270°, hidden under the bright rim at top and bottom |
| Inner glow | it decays from the rim inward over about 8–10 px at top (43→37→34→31→30) and bottom (42→40→38→36→34) |
| Drop shadow | none to speak of (23–24 below the button vs 25 page) |
| Selected pill | flat 63–64 (`#3f3f3f`), no rim of its own |
| Same profile on the progress button | correlation 0.99, so this is one material |

The mock measured the same way gives a rim peak of 59–64 at **every** angle (a uniform 1 px border), on a fill of 26.

The ticket body said "a darker inner edge at the bottom (light from above)". That is wrong: the bottom edge is a
highlight as bright as the top. The worker implemented the text, an inset black bottom line. The Executor's 06:50
rework instructions repeat "bottom inner shade". This is the same failure as memory note
`visual-direction-from-concept`: details invented in a fix list become the target. The rework worker's own feature
inventory (workpad, 06:54) reads the image correctly ("a soft lighter inner glint at the bottom"), so the image beat
the text once a feature list was required.

## 2. What our skills require

| Skill / file (core main) | Itemised feature extraction? | What it actually asks |
|---|---|---|
| `.claude/skills/gm-verify/SKILL.md` (7.8 KB, **the copy the worker received**) | No | "When the creator gave a reference image, put it beside your render in one image and compare before showing anything (shape, view angle, palette)". Only a side-by-side, and its axes leave out material, light and edges. |
| `skills/gm-verify/SKILL.md` (12.6 KB, newer, **not delivered**) | Partly | "Matching concept art": measure sizes as fractions of a cell, `gm look score` + `gm look judge --rubric tiers`, fix the top differences, repeat to 8+. The binary checklist covers defects (blank frame, magenta, clipping) and says nothing about matching. "Seeing your own output" sends you to the look broker only "if you cannot view images yourself". |
| `skills/gm-verify/close-the-gap.md` | Partly | "The sheet beside the target, the differences worst first … Never accept a difference for the creator." A differences list, but **after** building, not a feature inventory before it. The worker never saw it, and it did the opposite: it accepted the flat rim as a limitation. |
| `.claude/skills/gm-design-loop/SKILL.md` | No | Defers to gm-verify's matching loop: "score and judge … side-by-side in ready posts". |
| `skills/gm-prototype/SKILL.md` | No | Rung rules plus "show each … beside the approved mock". Nothing on reading the reference. |
| `skills/gm-image-mock/SKILL.md` | No | Generation rules. Its `--kind look` broker request is the only model-judged comparison. |
| `skills/vendor/video-to-game/references/look-and-post.md` | **Closest** | "treating the look as a spec with measurements": write what differs, fix one, repeat. This covers video targets only. |

**No skill requires a written, itemised feature list of the reference before building, or an item-by-item self-check
after.** Everything is "put it side by side". A side-by-side that nobody interrogates is a picture, not a check.

**Skill delivery bug.** `.aiur/config` maps `lane:design → [gm-design-loop, gm-assets, gm-verify]`. The name
`gm-verify` exists twice on core main, as `.claude/skills/gm-verify` (old) and `skills/gm-verify` (current). The
worker's "Mapped skills (load first)" block holds the old one: it is 7,776 bytes, and "Matching concept art",
"close-the-gap" and "Seeing your own output" occur 0 times in the rollout. The preload was also over budget
(`skills.warning: 35552/32768 bytes … Dispatching anyway`). Under Rule 7 the newer, tested `skills/gm-verify` should
win, and the old copy should be reduced to a pointer or deleted.

**Scripted checks today.** `gm look score` (packages/gm-cli/src/look/score.ts) computes one *unwindowed* SSIM per rect
(a single mean and variance), a colour histogram, and edge IoU at a fixed threshold of 24. On the matched back-button
crops it gives SSIM 0.53 and edge IoU 0.05. That says "different" but cannot say "uniform border vs specular arcs":
the chevron glyph dominates the centre, and a 3 px rim is under 5 % of the pixels. LPIPS is an optional adapter and is
not configured. `gm look judge --rubric tiers` asks the look broker model (Claude) to score "materials and shine",
which *could* catch this, but the worker never ran it (this was an app-UI ticket, and both look commands are framed
around games).

## 3. Bake-off: same image, same prompt

Prompt: "List every visual feature of this control precisely enough to rebuild it in CSS … be exhaustive about the
material: fill, rim/border, highlights, gradients, shadows, per-edge differences". Image: `dark-toolbar-stack.jpg`
(197×1470). Codex ran through `codex exec` with `CODEX_HOME=~/.aiur/accounts/codex/gamebuilder`, `--ephemeral`,
read-only. Claude was a fresh headless `claude -p` (Opus, isolated, Read tool only), so my own measurements did not
anchor it.

| Feature (measured truth) | Codex terra **low** | Codex terra **high** | Claude Opus (fresh) |
|---|---|---|---|
| Rim not uniform: bright top, fades on shoulders | yes | yes | yes |
| Sides: no highlight + dark outer hairline (~`#050505`) | yes, `border: 1px solid #090909` | yes, `#080808`–`#101010` | partly (`0 0 0 .5px rgba(0,0,0,.5)`) |
| **Bottom rim as bright as top** | no: "muted", weaker than top | no: "softer, broader" `#333`–`#3b3b3b` | no: "weaker, .10 vs .18" |
| Rim peak brightness (≈`#5d5d5d` on `#1e1e1e`) | under (inset white .12) | under (`#383838`–`#444444`) | under (white .18) |
| Inner glow 8–10 px at top and bottom | **yes**: gradient `#202020` 0 % → `#171717` 50 % → `#202020` 100 % | partly ("restrained inset gradient") | **no** ("no visible inner glows") |
| Fill one step lighter than page | no (fill ≤ page) | no (`#171717` vs page `#151515`) | yes (`#232323` vs `#1b1b1b`) |
| Drop shadow ≈ none | slight over-call (1–2 px) | over-call (2–4 px) | over-call (`0 2px 8px`) |
| Selected pill flat `#3f3f3f`, no rim | yes | yes, `#3a3a3a` | yes, `#3b3b3b` |
| Geometry (146 px circles, x 21–167) | exact | exact | within 2 px |

Findings:

- **Perception is not the bottleneck.** Even Codex at *low* effort, when asked for a feature list, describes an
  uneven rim, dark sides and a lit bottom. Its CSS would have been far closer than what the worker shipped. The
  worker's failure was process: no list, no self-check, a wrong text brief, and an accepted gap.
- **Every model under-reads faint, low-contrast amplitudes.** All three call the bottom arc weaker than the top
  (they are equal) and under-estimate rim brightness by 30–50 %. Two of three get the fill-vs-page step wrong.
  Low-contrast detail of a few pixels on near-black is exactly where a model's eye is weakest. A pixel probe settles
  it in one command.
- Effort mattered less than expected: low gave the best gradient stops, and high gave a more careful prose
  description. With n = 1 per arm, this is a direction, not a ranking.
- Every model over-calls a drop shadow, a prior from generic "iOS button" CSS. Feature lists should be checked
  against pixels before they become specs.

## 4. Recommendations

### Routing (where: the Executor's filing rule in the `/gm` skill and `executor/file-ticket.sh`; a generic effort floor in aiur)

- A ticket whose Done is "match this reference" (`build-lane:design` with reference images, `role:visual`, `look`
  work) is **never `model:low`**. Use at least `model:high`, on either backend. The bake-off does not show Claude
  beating terra at reading; it shows effort buys the time to read. The low-effort worker spent 37 s between seeing
  and writing.
- Keep the *judge* on a different model from the builder: the look broker (Claude) judges Codex output. Independent
  reading is the point.
- aiur (generic, any project): a per-label **effort floor** (`skills.by_label`-style `effort_floor: {"look:match":
  high}`), so a filing slip cannot send pixel-match work to low. Ask the aiur session; until it exists, the filing
  script refuses `model:low` with a reference path in the body.

### Mandatory feature list, then self-check (where: core `skills/gm-verify`, referenced from gm-design-loop and gm-prototype)

Add to `skills/gm-verify` a "Match a reference" section that runs **before** any code:

1. **Open every reference separately**, at 1:1 and with a 3–4× crop of one control's edge. Comparison sheets do not
   count.
2. **Write the feature inventory** to the workpad, one line per feature: per-edge rim (top, shoulders, sides,
   bottom), fill vs page, gradient stops, inner glow width, outer edge/hairline, shadow, blur, selected state, icon
   size and weight.
3. **Probe the pixels for each amplitude.** Run a luminance/colour sample along the rim and the centre column
   (`gm look probe`, below). Write the measured values next to each line, and correct the list where the eye and the
   numbers disagree. Text in the ticket is a hint. **The image wins over the brief**, and any conflict is noted in
   the workpad.
4. Build. Render at the reference's scale and crop.
5. **Self-check item by item** against the list, on the same 3–4× crops, with a pass or fail per line. Any fail is
   the next iteration. A known gap is never a "limitation" while it can still be fixed in CSS. It may be a
   limitation only after three failed attempts, with the probe numbers shown.
6. Run `gm look score` + the rim/profile gate (below) and `gm look judge`. Post the inventory table in the review
   round, so Kevin sees what the agent thought it was matching.

Also fix delivery: **one `gm-verify`**. Make `.claude/skills/gm-verify` a two-line pointer to `skills/gm-verify`, or
delete it, and make sure aiur's skill resolver picks `skills/` for workers. Bring the lane:design preload under the
32 KB cap, or the newest guidance is the first thing dropped. The Executor's own rule (memory
`visual-direction-from-concept`) applies to ticket bodies too: describe only what was measured. Correct #1578's "bottom
inner shade" line now.

### Automated perceptual gate (where: core `packages/gm-cli`, as `gm look profile`; run by `gm look check` and in PR evidence)

Global SSIM and edge IoU cannot see a rim: here they returned 0.53 and 0.05, a "different" with no reason given. The
gate needs a **structure-aware profile on the part that carries the material**:

- **Rim angular profile** (prototype: `2026-11-29-visual-parsing/rim_profile.py`). For a circle or capsule, take
  the peak luminance above the fill in a band around the edge at 24 angles. Compare the reference and candidate
  profiles by correlation and by modulation ((max−min)/max).

  | Pair | Modulation ref / cand | Correlation | Result |
  |---|---|---|---|
  | Reference back vs PR #1586 back | 1.00 / 0.29 | **0.18** | **FAIL** |
  | Reference back vs reference progress button | 1.00 / 1.00 | 0.99 | pass |

  It names the failure in words a worker can act on: "rim uniform where the reference has top and bottom arcs".
- **Centre-column and row profiles** (inner glow, fill step, shadow below): 1-D luminance curves compared after
  aligning the edges. Report the largest gap with its position ("+12 at 4 px inside the top edge").
- **Windowed SSIM** (7×7 or 11×11) restricted to the edge band mask, instead of a whole-rect SSIM.
- Geometry comes from the component's DOM box, since we render it ourselves, and from a one-time annotation or a
  Hough circle on the reference. Add `--shape circle|capsule --ref-box x,y,w,h --cand-box …`.
- Thresholds to start: correlation ≥ 0.8 and a modulation gap ≤ 0.25 per control. Tune them on the five refs; it
  costs no tokens.

It is a gate for *material* parity. It does not replace looking or the judge, but it turns "flatter than the
reference" from a note into a red check that blocks the PR.

### Where each piece lives (per `docs/layers.md`)

| Piece | Layer |
|---|---|
| Feature-inventory → probe → build → itemised self-check steps | core `skills/gm-verify` ("Match a reference"); one line in gm-design-loop and gm-prototype pointing to it |
| Single gm-verify copy and preload size | core repo (delete or redirect `.claude/skills/gm-verify`) + `.aiur/config` mapping |
| `gm look probe` / `gm look profile` (rim, column, edge-band SSIM) | core `packages/gm-cli/src/look/` |
| "Reference work is never `model:low`", ticket text says only measured features | `/gm` skill + `executor/file-ticket.sh` (Executor) |
| Per-label effort floor; a visual-review persona among the PR review sub-agents for design-lane tickets | aiur (generic) |
| Review-before-ship for a mock rung (`Refs`, never `Closes`) | already in gm-prototype step 7; enforce via `gm check --body` |
