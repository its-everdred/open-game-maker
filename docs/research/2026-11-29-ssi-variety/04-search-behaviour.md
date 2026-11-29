# 04 — How Dusk Helm workers chose scenery assets (search behaviour)

Audit only, 2026-11-29. Nothing was changed: no ticket, label, config, pack or game file.

## Answer in short

Across 12 Dusk Helm scenery tickets (Nov 19–29), **no worker browsed the whole SmallScaleInt (SSI) set for scenery**.
Every scenery pick came from one pack, `smallscaleint-fantasy-tileset-2d-isometric`, or from the kit that earlier
tickets built out of it. The zombie-rural tileset Kevin linked was seen once (12 tree cards in one truncated search
result on the forest ticket) and none of it was picked.

Four causes, in order of weight:

1. **Word search cannot find SSI scenery.** SSI tile cards carry only a code title ("Tree E2", "Misc B55",
   "Ground A1") with no description, tags or subject. A search for `water`, `cliff`, `lantern`, `brazier` returns
   other style families (AI pixel-art atlas, KayKit 3D) and zero SSI rows.
2. **"Build on approved work" is the first instruction** and tickets since Nov 23 list sibling tickets to reuse, so
   the kit from the fields ticket (#40) and forest ticket (#41) is re-drawn everywhere.
3. **The asset skill never reaches the worker.** `role:setting` maps `gm-assets`, which is not in the worker skill
   folder; the SSI set skill (`gm-set-smallscaleint`) is not mapped to Dusk Helm tickets at all.
4. **Searches are cut short.** Default `--limit` is 10; Codex workers read results through a 400–1,500 token
   window; the catalog search hung or failed on at least 3 tickets.

## Method

- Tickets sampled (open-games): #40 fields biome, #41 forest and graveyard biome, #23 forest stage, #878 forest
  clearing HD-2D, #885 town HD-2D, #886 field HD-2D, #887 dungeon HD-2D, #969 dusk journey, #979 river banks,
  #980 rocky terrain and cliffs, #1008 encampment redesign (`role:setting`), #1009 first cave layout (`role:setting`).
- Rollouts: Codex sessions under `~/.aiur/accounts/codex/gamebuilder/sessions/2026/11/` matched by session `cwd`
  (`~/.aiur/w/its-everdred/open-games/<n>`), plus Claude worker sessions under
  `~/.claude-2/projects/-home-orangekid--aiur-w-its-everdred-open-games-<n>/`. Every tool call was extracted
  (input and output) and grepped for `gm assets`, `gm maps`, `gm context`, pack paths and card ids.
- Workpads and ticket bodies: `gh issue view <n> --json title,body,labels,comments` (12 calls).
- Working files: `~/.cache/ogm-ssi-audit/` (`index.tsv`, `t<n>.all.txt`, `t<n>.hits.txt`, `ex2.json`, `wp/<n>.json`).

Limits of the method are listed at the end.

## Per-ticket table

"Card ids seen" = distinct `t1:<pack>/…` ids that appeared anywhere in that worker's tool output, an upper bound on
what it could have looked at. Fantasy = `smallscaleint-fantasy-tileset-2d-isometric` (467 tile cards).
Rural = `smallscaleint-2d-hd-zombie-rural-tileset` (457 tile cards). Desert = `smallscaleint-2d-desert-fantasy-tileset` (620).

| Ticket | What it is | Tool calls | `gm assets search` runs | Queries | `gm assets sheet` lineups | `gm maps search` | SSI scenery card ids seen (fantasy / rural / desert) | Asset ids the worker named in commands | Class |
|---|---|---|---|---|---|---|---|---|---|
| #40 | fields biome | 2,796 | 24 (9 were retries of `water` while the catalog hung or hit EROFS) | `dusk helm fields`, `fields`, `tree`, `grass`, `water`, `river --set smallscaleint --limit 50` | 0 (own script made `40/kit/kit-sheet.png`) | 3 (`--biome fields`, no matches) | 54 / 0 / 7 | 12, all fantasy | B |
| #41 | forest + graveyard biome | 2,636 | 22 | `forest`, `smallscaleint`, `--set smallscaleint grave`, `--set smallscaleint skeleton`, `graveyard`, `tree --set smallscaleint --limit 50`, animals (`deer`, `fox`, `rabbit`, `squirrel`, `wolf`) | 9 (trees, ground, stones, misc, trees + fauna) | 3 (no matches) | 116 / 12 / 19 | 35: 31 fantasy, 3 animals, 1 character | B |
| #23 | forest stage (woodland camp) | 1,012 | 12 (5 hung, exit 124) | `forest`, `smallscaleint`, `tree d1 --limit 20`, `camp --set smallscaleint` | 3 (trees, camp misc, stones) | 3 | 60 / 1 / 0 | 9, all fantasy | B |
| #878 | forest clearing HD-2D | 946 | 7 | `trees` (×4), `fireplace`, a loop over prop words | 0 | 0 | 2 / 1 / 2 | 1 (rural campfire; `gm assets use` failed on a lock-sort error) | C |
| #885 | town HD-2D | 790 | 1 | `lantern` | 0 | 0 | 22 / 0 / 0 | 0 | C |
| #886 | field HD-2D | 351 | 0 | none | 0 | 0 | 4 / 0 / 0 | 0 | D |
| #887 | dungeon HD-2D | 486 | 2 | `brazier`, `fire bowl` | 0 | 0 | 9 / 1 / 0 | 0 | C |
| #969 | dusk journey to the cave | 798 | 0 | none | 0 | 0 | 1 / 0 / 0 | 0 | D |
| #979 | river and water banks | 619 | 4 | `water shore`, `water`, `shore`, `cliff` | 0 | 0 | 0 / 0 / 0 | 0 | C |
| #980 | rocky terrain, cliffs | 835 | 3 | `cliff` (×2), `plateau` | 0 | 3 (`rocky cliffs plateau ramp`, no matches) | 36 / 0 / 0 | 3, all fantasy | C |
| #1008 | encampment redesign (`role:setting`) | 433 | 0 | none (`gm assets info` on 5 fantasy ids on Nov 29) | 0 | 7 (`camp`, `encampment`, a loop of terms; 80 CC3+ map ids seen) | 50 / 0 / 2 | 5, all fantasy | D |
| #1009 | first cave layout (`role:setting`) | 611 | 1 | `cave --json` | 2 (fantasy ground families) | 11 (`cave`, `cavern`, loop; 16 CC3+ map ids seen) | 13 / 0 / 0 | 5, all fantasy | E |

### Classes and counts

| Class | Meaning | Tickets | Count |
|---|---|---|---|
| A | Searched or browsed the whole SSI set for scenery (more than one tileset pack considered) | none | **0 / 12** |
| B | Ran at least one `--set smallscaleint` search, but every scenery pick is from the one fantasy tileset | #40, #41, #23 | 3 / 12 |
| C | Only unscoped one-word prop searches (results from other style families), then fell back to what the game already had | #878, #885, #887, #979, #980 | 5 / 12 |
| D | No asset search; reused the prior kit and sibling work | #886, #969, #1008 | 3 / 12 |
| E | One pack only: one search plus lineups of the fantasy pack's own ground families | #1009 | 1 / 12 |

Lineup sheets through `gm assets sheet`: 3 of 12 tickets (#41, #23, #1009), all of fantasy-pack cards (plus three
animals on #41). Never a lineup comparing trees, flora or ground across SSI packs.

Map-inspiration searches (`gm maps search --maps`): both `role:setting` tickets ran them (7 and 11 runs) and three
others tried (#40, #41, #980: no matches; the map index was empty until core #1352). That rule is being followed;
it selects layouts, not scenery.

## Evidence for each cause

### 1. Word search returns other style families, not SSI

Card facts (`assets-local/packs/<pack>/cards/tiles/**`): all 467 fantasy, 457 rural, 620 desert and 501
zombie-interior tile cards have a code title and `describe` = `{style_family, set, world}` only; **0 have a
description, tags or subject**. Title families:

| Pack | Tile cards | Families |
|---|---|---|
| fantasy tileset | 467 | Ground 113, Wall 104, Misc 99, Roof 57, Stone 22, Tree 18, WallFlora 14, Flora 13, Shadow 13, Door 8, Chest 6 |
| zombie rural | 457 | Wall 131, **Flora 101**, Ground 64, Roof 59, Object 44, Tree 18, Fence 11, Car 10, **Cliff 10**, Boat 3, Bridge 3, Silo, Windmill, WaterTower |
| desert fantasy | 620 | Wall 200, Ground 135, Misc 107, Roof 57, Stone 35, Tree 19, Flora 19, WallFlora 14, Shadow 13, Door 12, Chest 6, Foam 2 |

So `tree`, `flora`, `ground`, `stone`, `cliff` match by title; `grass`, `bush`, `water`, `river`, `shore`, `camp`,
`lantern`, `brazier`, `fields`, `forest` do not.

Observed outputs:

- #979 river banks, Claude worker, 2026-11-24 06:38Z: `gm assets search water | head -30; … shore; … cliff` returned
  `t1:angais-pixel-art-atlas/…  burrowing shore crab [AI-generated]`, `t1:kaykit-forest-nature-pack/…/hill_cliff_a_innercorner_color1 … chunky-low-poly`,
  `iceberg with cliff faces`. Zero SSI rows. Workpad: "Reused #40's riverbank composition and its dual-grid
  ground; the pack has no water surface, so the bank is engine-painted. **No new pack assets.**"
- #980 cliffs: `gm assets search cliff` returned KayKit `Hill Cliff …` models and AI-atlas icebergs. The rural
  pack's 10 `Cliff` cards did not surface in the rows the worker kept (`| head -30`). The ticket body had asked
  for "SmallScaleInt packs first: their rock, cliff and plateau tiles (catalog search)".
- #885 town: `gm assets search lantern | head -20` returned KayKit halloween/holiday lanterns and AI-atlas lanterns.
- #887 dungeon: `gm assets search brazier` returned only AI-atlas braziers. Workpad: "the library's braziers are
  another style family (AI pixel-art atlas); SmallScaleInt fire animation (`town-variants/fire8`, already in the
  game) stands in as fire bowls."
- #40 fields: workpad "`pnpm gm assets search fields`: succeeded; no relevant field art in its results";
  "`gm assets search river --set smallscaleint --limit 50` returned no hits".
- These searches were run from the repo root without `--set`, so nothing held them to the game's set.

The one time a set-scoped title word was used, the other pack did show up and was passed over: #41, 2026-11-21
00:45Z, `gm assets search tree --set smallscaleint --limit 50` (read through `max_output_tokens:600`) listed 12
rural trees (`tree-a4 … tree-c3`). One minute later the lineup and `gm assets use` took fantasy `tree-a4`,
`tree-b4`, `tree-d2`, `tree-e3` plus deer, boar and bear, with
`--exception 'Same SmallScaleInt isometric family; add woodland variety'`. No rural tree was put on a sheet.
The rollout gives no stated reason; rural cards carry `world: modern-zombie`, fantasy cards `world: fantasy`.

### 2. Instructions that steer workers to the same kit

Quoted from the files workers load:

- `skills/gm-core/SKILL.md` ("Choose assets before making them", inlined into every worker's first prompt):
  > Start from approved work: `gm context` lists what this game's earlier tickets got approved (kits, biomes,
  > ground maps, generators); it is inlined below as **Build on this approved work** when it found any. Reuse or
  > extend it, never rebuild it, and say in the workpad what you reused or why none applied. Then use this order …
  > 1. Installed packs: search, inspect, and make a labelled lineup before choosing.

  Reuse comes before search, and nothing asks for variety or for a look across the set's packs.
- `skills/gm-core/SKILL.md`: "Keep one style family per game."
- `skills/gm-prototype/SKILL.md`: "Start from the last approved output"; "Approved assets on main win over anything
  baked into a mock"; phase:prototype "Polishing; drifting from the approved mock" is listed as not allowed.
- open-games `.aiur/prompt.md`: "**Approved assets win over mockups**"; "## Approved looks don't drift (Kevin 2026-11-17)".
- `games/dusk-helm/docs/reuse.md` (added by the forest ticket #41, PR #971):
  > Dusk Helm has approved building blocks. Before drawing a scene, ground, forest, HUD or menu, find the closest
  > entry here and build on it.

  It names `src/features/fields/atlas.ts` ("the liked dense fields … kit trees, shrubs, flowers, rocks, logs") and
  `src/features/forest/dressing.ts` ("the same field kit dressing applied to any grid area").
- Ticket bodies since core #1311 (build on related work, Kevin 11-23): #969, #979 and #980 open with
  "## Build on approved work (don't start from scratch; core #1311)" and list #40/#41 (and #885/#887).
- #1008 body: "Build it from SSI pack assets only (SSI first …)" — it names the set, not which packs.
- `skills/gm-map-inspiration/SKILL.md`: "Use the set adapter for tiles, props, collision, terrain, and dimensions."
  It covers layouts only; it has no step for choosing varied scenery.
- `skills/gm-image-mock/SKILL.md` line 29–30: "Pick the pack assets this scene uses first (`gm assets search`: …)".

The block aiur inlines into the first prompt, verbatim from the #23 forest-stage session
(`rollout-2026-11-26T11-24-14-…768aa.jsonl`):

> ## Build on this approved work
> Related approved work for #23 (`gm context 23`). Reuse or extend it before making a new asset, UI kit, biome or
> system, and say in the workpad what you reused or why none of it applied.
> - #41 Biome direction: forest and graveyard approach … — approved 2026-11-24 … PR #963 Dusk Helm: forest road with
>   #40's blended ground and lush dressing …
> - #40 Biome direction: lush fields … — approved 2026-11-24 … Generators: assets-local/review/dusk-helm/40/kit/compose.py,
>   …/kit/variants/branch-variants.py …
> - #980 Dusk Helm: rocky terrain with small cliffs and ledges … — approved 2026-11-26

It lists tickets, PRs, media folders and generators. It never lists the set's packs or how much of them is unused,
so "reuse or extend it before making a new asset" reads as "use the same pieces".

What workers wrote back:

- #23: "New procedural forest: dropped; reuse the approved #41 road and #40 ground." / "Reused #41's approved
  forest road, palette and scene reference, SmallScaleInt forest assets and the HD knight."
- #969: "Kit ground (`drawGround`, #40 dual-grid terrain), forest trees (#40/#41 forest-review group), village
  stalls/carts/fence (#885 village group), cave wall/torch (#887 cave group) …"
- #1008: "Reused: the existing tree belt, SSI tents, stall, horse, hitch post, trough, fire, log seat and bench from
  the earlier camp. The forest road's earth tile."
- #41 rework note: PR #963 "draws the forest with #40's dual-grid dirt-to-grass ground … and its fields kit dressing".

Size of the kit being reused: `games/dusk-helm/src/features/fields/atlas.ts` holds 11 trees (A1–A4, B1, C1, D1–D3,
E4, E5), 11 flora, 7 stones, 3 wall-flora and 17 ground pieces, all from the fantasy tileset. The game's
`assets.lock.json` lists 100 fantasy-tileset cards, 1 rural (`fence-b1`) and 1 desert (`chest-a1`).

The older set kit points the same way: `assets-local/sets/smallscaleint/kit/audited-index.json` (status
`provisional`) indexes one pack only, the fantasy tileset (2,948 PNGs), and its 12 contact sheets cover that pack.

Kevin already asked for variety once. #40 workpad: "Kevin asked for original-versus-variant comparisons of each
tree and foliage style … more detailed, varied ground"; then "Kevin rejected the plant variants as too close to the
originals and asked for substantially different branches and grass. Executor assigned vegetation variants to the
core sprite pipeline; this ticket uses real pack vegetation until that work arrives." The answer was mirrored and
rotated clones of the same trees; the other SSI packs' trees and 101 rural flora were not looked at.

### 3. Skills that never load

- open-games `.aiur/config` line 86: `"role:setting": [gm-core, gm-map-inspiration, gm-assets, gm-image-mock, gm-verify]`.
  `gm-assets` exists only in the core checkout's `.claude/skills/` (the Executor's skills). The worker skill source
  `~/ogm-stack/skills/` has no `gm-assets`, and no worker workspace has it (checked #23, #40, #1008, #1150, #1196).
  The #1008 worker's first prompt injected `gm-core`, `gm-prototype`, `gm-map-inspiration`, `gm-image-mock`,
  `gm-verify`; its workpad says "`gm-assets` is not installed".
  The same first prompt carries aiur's own notice: "### Mapped skills not installed here — These names are mapped
  to this ticket but have no `SKILL.md` in this workspace, so they are not inlined. Do not stall on them … -
  `gm-assets` (label:role:setting)".
- `gm-set-smallscaleint` (which says "search with `gm assets search --set smallscaleint`, and compare candidates
  with `gm assets sheet`") is in `~/ogm-stack/skills/` but `skills.by_label` has no `game:dusk-helm` entry
  (only `"game:blobs": [gm-core, gm-set-kaykit]`). The #41 worker read it by hand once (`cat`, 2026-11-21 00:47Z).
- Only #1008 and #1009 carry `role:setting`. The other ten scenery tickets carry `role:visual` / `role:assets` /
  `lane:creative` or no role label (#878, #885, #886, #887), so they load no asset-choosing skill beyond gm-core.

### 4. Searches cut short or failing

- Default row limit is 10 (`packages/gm-cli/src/flags.ts`: `limit … default: 10`). Only #40, #41 and #23 ever
  passed `--limit` (20–50).
- Codex workers call `exec_command` with `yield_time_ms:1000` and `max_output_tokens` of 400–1,500 on searches
  (≈ 12–45 rows at most), then poll.
- Catalog search hung or failed: #40 on 2026-11-21 (`exit 124` repeatedly, then
  `EROFS … assets-local/index/cards.index.json`; 9 retries over ~2 h), #41 on 2026-11-19 ("produced no results and
  did not exit", "timed out after 30 seconds"), #23 on 2026-11-26/27 (5 runs `exit 124`; "completed after about 37
  seconds" once).
- Claude workers pipe results through `| head -10…-30`.
- Workers went around the catalog: direct file listings (`rg --files` / `find` / `ls` under `assets-local/packs`)
  hit the fantasy tileset 24 times on #40, 16 on #41, 8 on #23, 17 on #1009, 6 on #1008; the rural pack only on
  #878 (3, for the campfire).

## Could not determine

- Exactly how many result rows each Codex search showed the worker: results arrive in later polling calls, so the
  per-search count is not reliable. "Card ids seen" per ticket is the bound used instead.
- Why the #41 worker passed over the 12 rural trees it saw (no reason is written in the rollout or workpad).
- Whether `gm assets search` applies a `world` or family filter that would hide rural cards for a fantasy game: I did
  not run `gm` (a search writes `assets-local/index/cards.index.json`, and this audit is read-only). The source
  shows a game-family check with `--any-family`; the #41 result shows rural cards are returned with `--set smallscaleint`.
- The inlined "Build on this approved work" block was recovered verbatim for #23 only; for the other tickets the
  workpads' "reused" lines stand in for it.
- Sessions before Nov 19 and the PC daemon's rollouts were not read. #40, #41 began Nov 19 (one day before the
  asked window). #897, #955, #9 and #1006 were skipped (no sessions found or not scenery choice).
- Whether rural or desert pieces would pass Kevin's taste for Dusk Helm; this note covers search behaviour only.

## Verification

Independent re-check, 2026-11-29 (read-only; 2 gh calls). Tool calls were re-extracted from the same rollouts with a
separate script (`~/.cache/ogm-ssi-audit/verify/ex.py`, `q.py`); card, lock, config and skill facts were re-read from disk.

| # | Claim | Verdict | Corrected numbers / notes |
|---|---|---|---|
| 1 | No sampled ticket browsed the whole SSI set for scenery (0 of 12) | confirmed | No command on any of the 12 names the rural, desert, interior or city pack, except #878 (13 commands, all for the rural campfire). No worker passed `--any-family` or `--family`. Set-scoped searches: #40, #41, #23 only. |
| 2 | Every scenery id named in gm commands is from the fantasy tileset | confirmed | My counts: #40 14 fantasy; #41 32 fantasy + 3 animals; #23 10; #980 2; #1008 5; #1009 5; #878 1 rural campfire (ZodError "asset ids must be sorted ascending" confirmed). Lock: 392 entries, 270 game-own (`t3:dusk-helm`); 100 fantasy-tileset (99 tiles + 1 sequence), 1 rural `fence-b1`, 1 desert `chest-a1`. A game-own entry also derives from the rural campfire sequence. |
| 3 | SSI tile cards carry only code titles | confirmed | 467 / 457 / 620 / 501 tile cards; 0 with description, tags or subject; `describe` keys = style_family, set, world. Family counts match. Rural and interior are `world: modern-zombie`; fantasy and desert `world: fantasy`. |
| 4 | Unscoped prop-word searches returned other families and zero SSI rows | corrected | Confirmed for `shore`, `cliff` (#979, #980), `lantern` (#885), `brazier` (#887) and `river --set smallscaleint` (#40, no hits). Not shown for `water` on #979: the transcript kept only the tail of that output ("earlier output omitted"), so the `water` rows are not visible. The sibling run in `funnel.out` shows a bare `water` search from the repo root today has SSI in all top 10 rows (ripple animations), and `cliff` has 10 SSI hits ranked below the top 10. |
| 5 | #41 saw 12 rural trees and picked none | confirmed | Output at 2026-11-21 00:46:17Z lists rural `tree-a4 … tree-c3` (12) and also desert trees. Sheet at 00:46:34Z: fantasy tree-a4, b4, d2, e3 + deer, boar, brown-bear. `gm assets use`: tree-d2, tree-e3, deer, boar, then brown-bear (a4 and b4 were on the sheet only). No reason recorded. |
| 6 | First asset instruction is reuse; nothing asks for variety | confirmed | `~/ogm-stack/skills/gm-core/SKILL.md` line 20, 22, 27 as quoted. No "variety" wording in gm-core. |
| 7 | Inlined block and ticket bodies point at the #40/#41 kit | confirmed | #23 first prompt block read verbatim (it lists #41 with PR #971 and #963, #9, and others). Bodies of #969, #980 carry the heading; #1008 body "SSI pack assets only". Workpad lines for #23, #1008, #887 found verbatim. |
| 8 | Reuse catalog + field kit of 11 trees, 11 flora | confirmed | `atlas.ts`: Tree 11, Flora 11, Stone 7, WallFlora 3 (A1, A5, A9), Ground 17. `reuse.md` was added by commit 1bb06d70 (2026-11-23, "Remove the diamond grid lines", PR #971). |
| 9 | `gm-assets` mapped by role:setting but not installed for workers | confirmed | Config line 86; no `gm-assets` in `~/ogm-stack/skills/` or workspaces 23, 1008, 1150, 1196, 980 (#40 has no workspace on disk now). aiur's "Mapped skills not installed here … `gm-assets` (label:role:setting)" is in the #1008 first prompt. |
| 10 | Set skill not mapped; role:setting on 2 of 12 | confirmed | Labels re-read: role:setting on #1008, #1009 only; #878, #885, #886, #887 have no role label. `gm-set-smallscaleint` is present in each workspace's `.claude/skills` (readable on demand) but not inlined; #980 also read it by hand (2026-11-25 19:31Z), so "read once" is at least twice. |
| 11 | Searches cut short or failing | corrected | Default limit 10 confirmed (`~/ogm-stack/packages/gm-cli/src/flags.ts`; the path does not exist in the core checkout's `research` branch). `--limit` on #40, #41, #23 only. Codex `max_output_tokens` on search calls ranges 400–4,000, not 400–1,500. Failures confirmed: #40 exit 124 and EROFS on 2026-11-21; #41 "timed out after 30 seconds"; #23 "about 37 seconds". EROFS on the card index also appears in #969, #979, #980 outputs (5, 8, 7 outputs), so at least 6 tickets hit catalog trouble, not 3. |
| 12 | Lineups rare, never across SSI packs | confirmed | `gm assets sheet`: #41 9, #23 3, #1009 2, others 0. All ids fantasy tileset plus 3 animals. |
| 13 | Map-inspiration rule followed; selects layouts | corrected | Counts include workpad text. Actual invocations: #1008 about 4 (camp, encampment and unfiltered returned no rows, then a looped query succeeded); #1009 about 7. CC3+ ids seen in outputs: 93 on #1008, 47 on #1009 (claimed 80 and 16). #40, #41, #980: no matches, confirmed. |
| 14 | Kevin asked for vegetation variety on #40; answer was mirrored clones | confirmed | Both workpad passages found verbatim in the #40 rollout. |
| 15 | Older set kit covers only the fantasy tileset | corrected | `audited-index.json` lists 5 packs: the fantasy tileset (2,948 PNGs) plus 4 character packs (hd-character-pack-1, hd-character-knight, hd-undead-pack-1, orcs-and-goblins). The fantasy tileset is the only tileset. 12 sheets on disk: 9 environment sheets (all fantasy), 2 character sheets, 1 assemblies sheet. |

### Missed or under-weighted

- **The family filter is a known cause, not an unknown.** "Could not determine" says the family filter was not checked,
  but `02-agent-access.md` proves it: the Dusk Helm lock says `family: pixel-art`, SSI cards are `isometric-2d`, so any
  search run inside `games/dusk-helm` returns 0 SSI rows, even with `--set smallscaleint`. In the sampled rollouts
  most searches ran from the workspace root (where no lock applies); only about 3 ran in the game folder. This belongs
  in the cause list of this note.
- **Set-scoped results sort by pack id**, so with the default 10 rows a worker sees only the desert pack
  (`smallscaleint-2d-desert-…` sorts first), then rural, then fantasy (`01-inventory.md`, and the #41 output order).
- **`gm-set-smallscaleint` names no pack at all** (no rural, desert, zombie or tileset list in `SKILL.md` or its
  6 reference cards), so even when read it does not tell a worker the set has four carded tilesets.
- **Zombie City tileset (1,004 tile PNGs) has no cards**, so no search can return it (`02-agent-access.md`).
- **Two looks inside the one set** (HD rendered rural/city/interior against flat-shaded fantasy/desert, per
  `01-inventory.md`) and `world: modern-zombie` are the likely unstated reason #41 skipped the rural trees; this note
  should say the mix may need Kevin's eye, not only better search.
- The 12 tickets are a hand-picked sample; no count of all Dusk Helm scenery tickets is given, so "0 of 12" is not a rate.
