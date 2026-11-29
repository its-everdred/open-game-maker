# 02 — What a Dusk Helm worker can actually reach (SmallScaleInt assets)

Audit, 2026-11-29, read-only. Dusk Helm stays on hold; nothing was changed, filed or started.
Core build inspected: `~/ogm-stack` at `0bfc6c249` (the `gm` every worker runs, via `executor/gm-latest-shim.sh`).
Open-Games checkout: `~/games/open-games` at `322b1362`. Card index: `assets-local/index/cards.index.json`, built 2026-11-29T18:27Z.

## Short answer

Workers can **read** every SmallScaleInt (SSI) file on disk; nothing in the sandbox hides a pack. But the **search path is
broken for this game**, so in practice they hand-browse one folder:

1. From `games/dusk-helm`, `gm assets search` returns **zero SSI assets for every query**, with or without `--set smallscaleint`.
   The game's `assets.lock.json` says `family: pixel-art`; every SSI card is `isometric-2d`; the search drops other families.
2. From the repo root (no lock file), search works, but SSI cards carry **no descriptive tags** (0 of 3,037 asset cards have
   objects, keywords or a description). Only the vendor's file name matches: "tree" finds 60, "bush", "rock", "flower", "plant",
   "foliage", "dirt", "path", "mushroom", "log" find **0**, while the rural tileset alone holds 101 "Flora" and 44 "Object" tiles.
3. Results are capped at 10 and tie-break alphabetically by id, so the desert tileset fills the first page; the rural tileset
   never appears in the top 10 for tree or ground.
4. Workers gave up on search and opened pack folders directly: 75% of their direct SSI pack-path references are one pack,
   `smallscaleint-fantasy-tileset-2d-isometric`. The game's lock holds 100 tiles from it, 1 from rural, 1 from desert.

## 1. The path a worker takes

| Step | What it is | Where | Effect on variety |
|---|---|---|---|
| Prompt | `.aiur/prompt.md` in open-games | `~/games/open-games/.aiur/prompt.md` | Says `pnpm gm …` from repo root; "Find pack files under `assets-local/packs/<pack>/<version>/` when `gm assets search` has no catalog hits" — the fallback workers now use by default |
| Skills by label | `.aiur/config` `agent.skills.by_label` | `~/games/open-games/.aiur/config` | **No `game:dusk-helm` entry** (only `game:blobs`), so `gm-set-smallscaleint` is not inlined by label; workers read it from `.claude/skills` when they think to. `role:setting` (gm-map-inspiration, gm-assets, gm-image-mock, gm-verify) is on only 2 of 100 Dusk Helm tickets (#1008 camp redesign, #1009 cave layout) |
| `gm-assets` in `role:setting` | skill name | `~/ogm-stack/skills/` has no `gm-assets` folder (35 skills; it exists only in this checkout's `.claude/skills/gm-assets`) | The mapped skill is not in what `materialize-workspace.sh` copies to workers. Not verified how aiur handles a missing mapped skill |
| gm-core | "Choose assets before making them" | `~/ogm-stack/skills/gm-core/SKILL.md` | Opens with "Start from approved work … Reuse or extend it, never rebuild it"; then tier 1 search + lineup. Pushes toward already-approved kits |
| gm-set-smallscaleint | set route | `~/ogm-stack/skills/gm-set-smallscaleint/SKILL.md` | Tells workers to use `gm assets search --set smallscaleint` — which returns nothing inside the game folder (section 3) |
| gm-image-mock | mocks from real pack assets | `~/ogm-stack/skills/gm-image-mock/SKILL.md` | "Pick the pack assets this scene uses first (`gm assets search` …) and attach them" |
| gm-map-inspiration | layouts, then tiles | `~/ogm-stack/skills/gm-map-inspiration/SKILL.md` | "`gm maps search --tilesets --type <style-set>` plus the derived map's biome": all 2,138 SSI tileset rows in `maps.index.json` have `biome: null`, `themes: []`, so a biome filter cannot select SSI tiles |
| `gm assets search` | default `--limit 10` (`packages/gm-cli/src/flags.ts:7`) | `packages/gm-cli/src/commands/assets/search.ts` | Family filter from `./assets.lock.json` (R55); 10 rows; AND match on words |
| `gm assets sheet` | labelled grid of card previews | `packages/asset-cards/src/sheet.ts:8` `SHEET_MAX = 24` | At most 24 cards per lineup |
| Set definition | `smallscaleint` in `isometric-2d` | `~/ogm-stack/packages/asset-cards/data/style-families.json` | 26 packs listed; 4 on-disk SSI packs missing (section 2) |
| Mock broker | `executor/mock-broker.py` | `~/.aiur/repo/its-everdred/open-game-maker-2000/executor/` | Needs ≥2 refs under `packs/` or `sets/` (or the logo); uses at most **4 refs** per image (`req.get('refs', [])[:4]`); refuses packs without `style-reference` |

### Sandbox

- Codex workers: `thread_sandbox: workspace-write`; `writableRoots` (open-games `.aiur/config`) include `assets-local/experiments`, `assets-local/sets`,
  `assets-local/review`, `/tmp`, `/run/user/1001/ogm-verify`. `assets-local/packs` and `assets-local/index` are read-only to them.
  Reads are not restricted: rollouts show workers listing and opening files in 12 different SSI pack folders.
- OpenRouter backend: `read_only_binds: assets-local`. Claude backend: `bypassPermissions`.
- `assets-local` in each workspace is a symlink to this checkout's library (`executor/materialize-workspace.sh`).
- A read-only index bit workers earlier: ticket #40 (lush fields biome) logged `EROFS … assets-local/index/cards.index.json` and
  repeated 30–45 s timeouts (exit 124) on `gm assets search water`; #23 (forest stage) and #41 (forest biome) logged the same hangs.
  Today one `gm assets search tree` took **2 min 41 s** on the host (load 27; the catalogue load alone was 100 s in my replay).

## 2. What is on disk vs catalogued vs in the set

30 SSI packs in `assets-local/packs`, all 30 in `catalog.json`; 3,037 SSI asset cards + 29 collection cards in the index.

| Pack | PNG files | Asset cards | In set `smallscaleint` | Thumbs | Note |
|---|---:|---:|---|---:|---|
| 2d-hd-zombie-rural-tileset | 12,907 | 471 (459 tiles) | yes | 471 | 1,835 of 1,838 `Isometric Tiles` PNGs carded (4 facings per card); 10,680 zombie/survivor frame PNGs uncarded |
| fantasy-tileset-2d-isometric | 2,970 | 532 (511 tiles) | yes | 532 | 2,936 of 2,948 carded |
| 2d-desert-fantasy-tileset | 3,927 | 695 (663 tiles) | yes | 695 | 3,654 of 3,816 carded |
| 2d-hd-zombie-interior-tiles | 2,192 | 513 (502 tiles) | yes | 513 | |
| **2d-hd-zombie-city-tileset** | 12,723 | **0** | **no** | 0 | No cards, no recorded rights; 1,004 `Isometric Tiles` PNGs unreachable by `--set` |
| **2d-dinosaurs-pack-1** | 27,816 | **0** | **no** | 0 | No cards, no rights |
| **character-creator-modern** | 1,834 | **0** | **no** | 0 | Collection card only |
| character-creator-fantasy | 3,935 | 134 | **no** | 134 | Carded but outside the set |
| 2d-animals-mega-pack-1 | 67,954 | 55 | yes | 55 | |
| 2d-hd-zombie-individual-sprites | 64,950 | 46 | yes | 46 | |
| 2d-demons-topdown-assetpack | 2,976 | 136 | yes | **0** | No previews: `gm assets sheet` cannot show them |
| 2d-orcs-and-goblins-topdown | 2,000 | 118 | yes | **0** | No previews |
| 2d-zombie-pack-2-top-down | 2,160 | 126 | yes | **0** | No previews |
| 2d-hd-zombie-pack-1 | 1,100 | 76 | yes | **0** | No previews |
| 16 character / projectile packs | — | 1–26 each | yes | all | |

Card quality, all SSI: status `measured` on every asset card; `describe` holds only `style_family`, `set`, `world`. **0 cards** have
`objects`, `keywords` or a description. Titles are the vendor's opaque names. Every tile's `sprite.tile.layer` is `decor` (ground included).

Tile title stems (cards per stem):

- Rural: Object 44, Wall A–E 131, Flora A/B/D/E/G 101, Roof A–E 59, Ground A–G 64, Tree A–C 18, Cliff A 10, Car 10, Fence A/B 11, Bridge 3, Boat 3, CampFire, Silo, WaterTower, Windmill.
- Fantasy: Misc A–E 99, Ground A–J 113, Wall A–G 104, Roof 57, Stone A 22, Tree A–E 18, WallFlora 14, Flora A/B 13, Water Ripples 13, Door 8, Chest 6.
- Desert: Wall A–K 200, Ground 135, Misc 107, Roof 57, Stone A/B 35, Tree 19, Flora A–C 19, WallFlora 14, Door 12.

So the rural pack's bushes, grass tufts, plants and rocks are filed under "Flora G5" or "Object 14": no query word reaches them.

## 3. Representative searches (same code path as the CLI)

Run with `~/.cache/ogm-ssi-audit/funnel.mjs`: it imports `~/ogm-stack/packages/asset-cards/dist` and calls the functions
`gm assets search` calls (`searchCatalogPage` for a bare search, `search` for `--set`), reading the index without writing it.
Two of the cells were confirmed with the real CLI from `games/dusk-helm`: `gm assets search tree` (10 rows, none SSI) and
`gm assets search tree --set smallscaleint --limit 500` (0 rows).

Cells are `total hits / SSI hits / SSI in the first 10`.

| Query | A: in `games/dusk-helm`, bare | B: repo root, bare | C: in `games/dusk-helm`, `--set smallscaleint` | D: repo root, `--set smallscaleint` | SSI tile cards that are this thing (by title stem) |
|---|---|---|---|---|---|
| tree | 14,433 / 0 / 0 | 16,947 / 64 / 4 | 0 | 60 / 60 / 10 | 55 (18 rural, 18 fantasy, 19 desert) |
| bush | 2,879 / 0 / 0 | 3,225 / 0 / 0 | 0 | **0** | inside Flora (133) |
| grass | 2,284 / 0 / 0 | 4,225 / 4 / 4 | 0 | 4 (explosion effects only) | inside Flora / Ground |
| rock | 4,048 / 0 / 0 | 6,776 / 0 / 0 | 0 | **0** | inside Stone (57), Object, Misc |
| flower | 12,378 / 0 / 0 | 13,322 / 0 / 0 | 0 | **0** | inside Flora |
| plant | 11,632 / 0 / 0 | 12,328 / 0 / 0 | 0 | **0** | inside Flora |
| foliage | 114 / 0 / 0 | 892 / 0 / 0 | 0 | **0** | inside Flora |
| flora | 0 | 407 / 393 / 9 | 0 | 133 / 133 / 10 | 133 |
| ground | 168 / 0 / 0 | 1,638 / 425 / 7 | 0 | 352 / 352 / 10 | 352 |
| ground transition | 0 | 0 | 0 | **0** | unknown (not labelled) |
| dirt, path, mushroom, log | 0 SSI | 0 SSI | 0 | **0** | unknown |
| fence | 940 / 0 / 0 | 2,554 / 23 / 0 | 0 | 11 / 11 / 10 | 11 |
| stone | 10,908 / 0 / 0 | 12,731 / 68 / 10 | 0 | 68 / 68 / 10 | 57+ |
| cliff | 19 / 0 / 0 | 965 / 10 / 0 | 0 | 10 / 10 / 10 | 10 |
| water | 12,392 / 0 / 0 | 15,367 / 1,348 / 10 | 0 | 28 / 28 / 10 | 26 ripples |
| bridge | 638 / 0 / 0 | 979 / 3 / 0 | 0 | 3 | 3 |
| wall | 4,227 / 0 / 0 | 8,845 / 801 / 0 | 0 | 473 / 473 / 10 | 435+ |
| roof | 1,772 / 0 / 0 | 4,164 / 191 / 2 | 0 | 175 / 175 / 10 | 173 |
| object | 20 / 0 / 0 | 621 / 156 / 10 | 0 | 44 / 44 / 10 | 44 |
| misc | 1 / 0 / 0 | 473 / 218 / 9 | 0 | 218 / 218 / 10 | 206 |

What the first page looks like:

- A, `tree`: one Sonniss wind recording and nine AI-generated atlas sprites ("apple tree", "tree frog"…). `grass`: Kenney footstep
  sounds and atlas "grass tuft". `ground`: ten "french press with coffee grounds".
- D, `tree`: 4 tree-explosion effects, then Tree A1–A4, B1, B2, **all from the desert tileset**. `ground`: Ground A1, A10–A18, all desert.
  Order is score, then id; `smallscaleint-2d-desert…` sorts before `…2d-hd-zombie-rural…` and `…fantasy-tileset…`.
- B, `rock` and `bush`: Leartes 3D meshes only.

Why A and C are empty: `search.ts` sets `q.gameFamily` from the lock (`pixel-art`), and `passes()` requires
`card.resolved.style_family === family || 'any'`. SSI cards are `isometric-2d`. The lock's derived sets are `["angais-pixel-art-atlas"]`
only (the one locked pack whose family equals the lock family), so the AI-generated atlas is what a Dusk Helm search is steered to.
`games/dusk-helm/gm.lock.json` also says `family: pixel-art, set: smallscaleint`: the two fields disagree with the set's own family.
Escape hatch: `--any-family --reason "<why>"` or `--family isometric-2d --reason …`; I found no worker using either.

## 4. What workers did instead (rollouts)

Codex sessions for 12 Dusk Helm setting/scene tickets (`~/.aiur/accounts/codex/gamebuilder/sessions`, matched by workspace cwd).

| Ticket | What it is | `gm assets search` runs | `gm assets sheet` | `gm maps search` | Tool calls naming an SSI pack path | Packs opened directly |
|---|---|---:|---:|---:|---:|---|
| #3 | village fragment proof | 15 | 5 | 3 | 65 | fantasy 113, hd-character-pack-1 25, animals 6 |
| #8 | town hub | 11 | 14 | 0 | 118 | fantasy 104, animals 11, **rural 10**, undead 8, desert 6 |
| #10 | goblin cave | 5 | 0 | 3 | 58 | fantasy 45, orcs-goblins 23, hd-knight 19 |
| #23 | forest stage | 12 | 5 | 3 | 31 | fantasy 48 |
| #40 | lush fields biome | 25 | 0 | 4 | 36 | fantasy 42 (only) |
| #41 | forest + graveyard biome | 23 | 14 | 3 | 49 | fantasy 56, animals 7 |
| #878 | forest clearing mock | 4 | 0 | 0 | 19 | fantasy 28, hd-character-pack-1 13 |
| #980 | rocky terrain, cliffs | 1 | 0 | 3 | 10 | fantasy 10 (rural has the 10 Cliff tiles) |
| #1008 | camp redesign (`role:setting`) | 0 | 0 | 7 | 0 | — |
| #1009 | cave layout (`role:setting`) | 1 | 4 | 15 | 43 | fantasy 73 |
| #1027 | marketing hero loop | 0 | 0 | 0 | 1 | — |
| #1001 | Hivemind/Leartes beside SSI | 6 | 3 | 0 | 1 | — |

Direct SSI path mentions across these: fantasy tileset 520 of 697 (75%); rural 10; desert 7.
Search words used were scene words ("forest" ×11, "water" ×8, "town", "fields", "graveyard", "trees", "cliff") and often the vendor
name as a word ("smallscaleint tree", "smallscaleint deer"). Logged outcomes include `no hits`, `no catalog results`, hangs and
exit 124. I did not pair every async search with its output, so I cannot give a per-search hit rate.

Result in the game (`games/dusk-helm/assets.lock.json`, 392 entries):

| Category | Fantasy: available / locked | Rural: available / locked | Desert: available / locked |
|---|---|---|---|
| Tree | 18 / 10 | 18 / 0 | 19 / 0 |
| Flora (+WallFlora) | 27 / 5 | 101 / 0 | 33 / 0 |
| Ground | 113 / 14 | 64 / 0 | 135 / 0 |
| Stone / Cliff | 22 / 8 | 10 / 0 | 35 / 0 |
| Misc / Object | 99 / 43 | 44 / 0 | 107 / 0 |
| Wall | 104 / 12 | 131 / 0 | 200 / 0 |
| Roof | 57 / 1 | 59 / 0 | 57 / 0 |
| Fence | 0 | 11 / 1 | 0 |
| **All tile cards** | **467 / 100** | **457 / 1** | **620 / 1** |

The single rural asset is `fence-b1` (graveyard); the single desert asset is `chest-a1`. Zombie interior and city: 0.

Mock references (`.gm-mock/done/*.json` in `~/.aiur/w/its-everdred/open-games/*`, all games): 215 image mocks with refs
attached 41 distinct pack files in total. `Tree D1_S.png` 68 times, `Tree B1_S.png` 57, `Tree A1_E.png` 56, `FirePlace.png` 37,
`Ground A10_S.png` 24, `Ground J9_S.png` 22. By pack: fantasy tileset 330 refs, rural 0, desert 0. 123 of 215 mocks used 3 refs.
That matches "a couple assets we keep duplicating".

## 5. Where the funnel narrows, in order of effect

| # | Narrowing | Evidence | Layer |
|---|---|---|---|
| 1 | Family mismatch: Dusk Helm lock is `pixel-art`, SSI cards are `isometric-2d`; search in the game folder returns 0 SSI, even with `--set smallscaleint` | columns A and C; real CLI run; `search.ts` + `passes()` | Open-Games (lock) and core (set/family rule) |
| 2 | No tags: 0 of 3,037 SSI cards have objects/keywords/description; only vendor names match | section 2; "bush/rock/flower/plant/foliage" = 0 | core (intake/tagging: `smallscaleint-layout@0.1` writes layout only) |
| 3 | 10-row default, alphabetical tie-break, 24-cell sheet | column D first pages are all desert | core (gm CLI) |
| 4 | Workers bypass search and browse one folder | 75% of direct pack paths are the fantasy tileset | prompt + skills |
| 5 | "Reuse approved work" wording and approved kits (e.g. `games/dusk-helm/review/8/kit.json`) | gm-core "Reuse or extend it, never rebuild it" | core skill (intended, but nothing asks for variety) |
| 6 | Mock broker passes at most 4 refs; 215 mocks drew on 41 files | `mock-broker.py` line 214 | executor |
| 7 | Uncatalogued / outside the set: zombie-city tileset (1,004 tile PNGs), dinosaurs, character-creator-modern (0 cards); character-creator-fantasy carded but not in the set | section 2 | core (intake, `style-families.json`) |
| 8 | No previews for 456 cards (demons, orcs and goblins, zombie pack 1 and 2) | `previews.thumb` missing | core (intake) |
| 9 | Map tileset index has no biome or themes on any SSI row | 2,138 rows, 0 with biome | core (`gm maps index`) |
| 10 | Search is slow or hangs under load; index dir is read-only to Codex | 2 m 41 s today; exit 124 and EROFS in #23/#40/#41 | core + host |
| 11 | Skills mapping: no `game:dusk-helm` label entry; `gm-assets` named in `role:setting` but absent from `~/ogm-stack/skills`; `role:setting` on 2 tickets | open-games `.aiur/config` | Open-Games config |

Not narrowing: sandbox read access (every pack is readable), usage rights (all carded SSI packs carry `in-game`,
`style-reference`), pack presence in `catalog.json` (30 of 30).

## 6. Could not determine

- Whether the running Open-Games daemon's live config equals `~/games/open-games/.aiur/config` (not queried; no aiur calls made).
- What aiur does when a `by_label` skill (`gm-assets`) is missing from the materialized skills.
- Per-search hit rates in the rollouts (most searches were started asynchronously and their output arrived in a later call).
- Claude-backend worker rollouts under `~/.claude*/projects/` were not read; the figures above are Codex sessions only.
- Which rural "Flora"/"Object"/"Ground" tiles are bushes, rocks or transition pieces: titles do not say; needs a look at the sheets (other parts of this audit).
- Whether `pixel-art` in the Dusk Helm lock was chosen on purpose (New Game picker family) or is a leftover from the hand registration.
- `--pov iso` and other specialist filters were not replayed.

## Reproduce

- `~/.cache/ogm-ssi-audit/funnel.mjs` → `funnel.json` (search matrix); `ssi-cards.json` (SSI slice of the index); `dh-asset-calls.json` (worker calls per ticket).

## Verification

Independent re-check, 2026-11-29 ~23:30Z, read-only. Scripts and output: `~/.cache/ogm-ssi-audit/verify/` (`v.mjs` → `v.out` search
replay through `~/ogm-stack/packages/asset-cards/dist` at `0bfc6c249`; `roll.py` → `roll.out` rollout recount; `ssi.json` index slice).
The real `gm` CLI was not re-run (a stale index makes it rewrite `assets-local/index`); the replay calls the same functions.

| # | Claim | Verdict | Re-derived |
|---|---|---|---|
| 1 | In `games/dusk-helm`, search returns 0 SSI, with or without `--set` | Confirmed, but its weight is overstated | Replay: C (`--set smallscaleint` + lock) = 0 for 20 of 20 queries; A `tree` = 14,433 hits / 0 SSI, first page 1 Sonniss + 9 angais atlas. Code path as described (`lockContext` → `q.gameFamily` → `inFamily`). **But workers rarely search from that folder:** in the 12 tickets' rollouts about 5 of ~100 `gm assets search` calls ran in `games/dusk-helm`; the rest ran `pnpm gm …` at the workspace root, which has no `assets.lock.json`, so no family filter applied (#3's `--set smallscaleint 'fence'` and #1001's `barrel` returned SSI rows). The mismatch is real and worth fixing; it is not the main reason workers saw few assets. Tags, ordering and the fantasy-only kit are. |
| 2 | SSI cards carry no descriptive tags | Confirmed | 3,037 SSI asset cards (3 of them are `smallscaleint-generated` AI cards, so 3,034 vendor cards); `describe` keys are only `style_family`, `set`, `world` on all 3,037. Root `--set smallscaleint`: tree 60, flora 133, ground 352, fence 11, cliff 10; bush, rock, flower, plant, foliage, dirt, path, mushroom, log, "ground transition" all 0. Rural tile stems: Flora 101, Object 44. |
| 3 | Rural tileset is catalogued and in the set | Confirmed | 12,907 PNGs; 471 cards (459 tile, 7 character, 5 fx); 1,835 of 1,838 `Isometric Tiles` PNGs in cards; 0 cards without a thumb; rights `in-game, placeholder, style-reference, vision-input`; listed in the set (`style-families.json` line 624). |
| 4 | Cap and ordering show the same pack first | Confirmed, small correction | `limit` default 10 (`flags.ts:7`), `SHEET_MAX = 24`, final sort key `id.localeCompare`. `tree --set smallscaleint` first page: 4 explosion sequences (2 desert, 2 fantasy), then 6 desert trees. `ground`: 10 desert. `flora`: 10 desert although rural holds 101 of 133. Rural does lead the first page where only it matches (`cliff`, `fence`, `object`). |
| 5 | Workers bypass search and browse the fantasy folder | Confirmed, numbers differ slightly | My count of `packs/smallscaleint-*` in tool-call inputs across the same 12 tickets (17 session files, 2.1 GB): fantasy tileset 534 of 718 (74%); rural 10 (all in #8 town hub); desert 7; 11 distinct SSI packs (audit: 520 of 697, 12 packs). #40 fields: fantasy only (42). #980 cliffs: fantasy only (10), one search (`cliff`). Prompt line 49 does say to find pack files under `assets-local/packs/<pack>/<version>/`. |
| 6 | The game uses a small slice | Confirmed | Lock 392 entries: fantasy tileset 100 (99 of 467 four-facing tile cards + 1 other), rural 1 of 457 (`fence-b1`), desert 1 of 620 (`chest-a1`), interior 0 of 501 four-facing (502 tile cards). Trees 10/18, 0/18, 0/19; Flora fantasy 4 of 13 + WallFlora 1 of 14, rural 0/101; Ground 14/113, 0/64, 0/135. 270 of the 392 entries are game-owned derived blobs (`t3:dusk-helm/…`); their `derived_from`/credit text names the fantasy tileset 257 times, rural 3, desert 3, so they do not change the picture. |
| 7 | Mocks attach the same few files | Confirmed, with a caveat | 215 results with `refs`; 42 distinct pack files (audit 41); Tree D1_S 68, Tree B1_S 57, Tree A1_E 56, FirePlace 37; fantasy tileset 330 refs, rural 0, desert 0; 123 mocks with 3 refs. `mock-broker.py:214` `[:4]`. Caveat: 124 of the 215 come from two forest tickets (#23: 68, #878: 56), so the top trio is mostly those two; and the done file stores the requested refs, not the 4 passed (35 requests listed 5–10). |
| 8 | Four packs outside the set, three with no cards | Confirmed | 30 folders, 30 in `catalog.json`, set lists 26. City tileset 12,723 PNGs / 1,004 `Isometric Tiles` / no `cards/`, no `collection.card.json`, `usage_rights` null; dinosaurs 27,816 PNGs, same; creator-modern 1,834 PNGs, collection card only; creator-fantasy 134 cards (their `resolved.set` says `smallscaleint`, but `--set` uses the pack list, so they are excluded). No-thumb: 136 + 118 + 126 + 76 = 456 (459 with the 3 generated cards). |
| 9 | Skill and label wiring does not steer to the set or to variety | Confirmed | `by_label` has `game:blobs` only; `role:setting` → `[gm-core, gm-map-inspiration, gm-assets, gm-image-mock, gm-verify]`; `gm-assets` is absent from `~/ogm-stack/skills` (35 entries) and from live workspaces 23, 980, 1008 (`.claude/skills/gm-assets` missing); `role:setting` on 2 of 100 `game:dusk-helm` tickets (#1008 camp, #1009 cave; 3 repo-wide with Goblin Cellar #1131). gm-core line 20 quote exact. `maps.index.json`: 2,138 SSI tileset rows, all `biome: null`, `themes: []`. |
| 10 | Sandbox is not the limit; speed and a read-only index have been | Confirmed | `thread_sandbox: workspace-write`, writable roots as listed (no `packs`, no `index`). EROFS on `cards.index.json` appears in more rollouts than stated: #40, #41, #980, #1001, #8, #3, #1027. Exit 124 near `assets search` in #23, #40, #41. I did not re-time the CLI; my replay's `loadCatalog` alone took 176 s at load ~20, consistent with the 2 min 41 s figure. |

### Missed or under-weighted

- **`--pov iso` returns 0 SSI.** No SSI card has `resolved.pov_fit`, so `gm assets search <word> --set smallscaleint --pov iso` is empty for all 20 queries (replay column `Dpov`). Dusk Helm's lock is `pov: iso`; a worker following the POV hint loses the whole set.
- **The set's own kit is fantasy-only.** `assets-local/sets/smallscaleint/kit/audited-index.json` names the fantasy tileset 1,895 times and rural, desert, interior and city 0 times. Its contact sheets (`environment-ground-01/02`, `-flora-01`, `-stone-01`) are what #980 attached to mocks (8 each). Any worker starting from "the kit" starts inside one pack. (`04-search-behaviour.md` line 174 mentions this; this note's funnel table does not.)
- **Why the lock says `pixel-art`:** the set definition carries `picker_families: ["pixel-art"]` (`style-families.json`), so the lock value follows the New Game picker by design. The defect is in search: `inFamily` compares the lock's picker family with the card's `style_family` and nothing reads `picker_families` (only the type and schema in `families.ts`). This answers one "could not determine" item and places the fix in core, not in the game's lock.
- **Where workers actually search** (workspace root, unfiltered) should reorder section 5: no tags (#2), id-order first page (#3), fantasy-only kit and approved-work reuse (#5) come before the family mismatch (#1).
- `--family isometric-2d --reason …` from the game folder does work (tree 60 SSI of 63); no worker used `--family`, `--any-family` or `--pov` in these rollouts (0 of ~100 searches); `--set` appeared in about 13.
- A stale index that workers cannot write is rebuilt in memory on every call (`loadIndex` → `buildIndex`, warning `OGM_ASSET_INDEX_READ_ONLY`), which likely explains part of the 30–45 s timeouts. Not verified whether the index is stale now.

### Could not verify

- The real-CLI runs and the 2 min 41 s timing (not re-run, see above).
- Per-search hit rates; my query extraction from rollouts is regex-based and includes plan text, so search counts are ±2 per ticket.
- Claude-backend rollouts (not read); live daemon config.
