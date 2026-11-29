# SmallScaleInt asset variety audit for Dusk Helm (2026-11-29)

Audit and recommendation only. Dusk Helm stays on hold: no ticket was filed, no label, config, pack or game file was changed, and no pack file left the host. Detail and verification for every number is in the five notes beside this file (`01-inventory.md` … `05-store-compare.md`); where a verifier corrected the first pass, this report uses the corrected figure.

Game read at open-games main `322b1362`. Card index built 2026-11-29T18:27Z. Worker `gm` build `~/ogm-stack` at `0bfc6c249`.

## The answer

**Do Dusk Helm agents access the entire set of SmallScaleInt packs? Partly: they can open every file, but they cannot find most of it, and in practice they use one pack.**

- **Readable:** yes. Nothing in the worker sandbox hides a pack; rollouts show workers opening 11 different SmallScaleInt (SSI) folders.
- **Findable by search:** mostly no. No SSI card says what the thing is, the first page of results is always the Desert pack, a search from the game's own folder returns no SSI at all, and one tileset has no cards.
- **Used:** the whole Dusk Helm environment is the [Fantasy tileset](https://smallscaleint.itch.io/2d-fantasy-tileset). 138 of its 141 environment source assets come from that pack. The game uses 182 of 3,034 catalogued SSI pack assets (6 %).

**Zombie Rural HD: owned, current, catalogued, and almost unused.** [Zombie Rural HD Isometric Tileset](https://smallscaleint.itch.io/zombie-rural-hd-isometric-tileset) is at `assets-local/packs/smallscaleint-2d-hd-zombie-rural-tileset/` (12,907 files; 1,838 tile PNGs = 457 pieces × 4 facings; same file name and size as the store download). It has 471 asset cards, all with thumbnails, is in the `smallscaleint` set and its rights allow in-game use. Dusk Helm uses 2 of the 471: one fence and the campfire animation. None of its 18 trees, 101 flora pieces, 64 ground tiles or 10 cliff blocks.

### Owned against findable against used

Counts are distinct pieces (one piece = one design; nearly all come in 4 facings). The four outdoor tilesets: Fantasy, [Desert Fantasy](https://smallscaleint.itch.io/2d-desert-tileset), Zombie Rural HD, [Zombie City HD](https://smallscaleint.itch.io/zombie-city-hd-isometric-tileset).

| Category | Owned on disk | With a card | What a plain-word search returns (`gm assets search <word> --set smallscaleint`, repo root) | Same search from `games/dusk-helm` | In Dusk Helm |
|---|---:|---:|---|---:|---:|
| Trees | 56 | 55 | `tree`: 60 rows, first 10 are Desert and effects; `pine`: 0 | 0 | 14 (7 leafy trees, 2 bare, 5 stumps, logs, hedges) |
| Bushes, plants, flowers, grass (Flora) | 198 | 133 | `bush`, `plant`, `flower`, `foliage`: 0; `grass`: 4 explosion effects; `flora`: 133, first 10 all Desert | 0 | 11 |
| Wall ivy (WallFlora) | 28 | 28 | `ivy`: 0 | 0 | 3 |
| Rocks and stones | 57 (+9 rocks, gravel, logs inside Rural "Object") | 57 | `rock`: 0; `stone`: 68 | 0 | 11 |
| Cliffs, ledges, ramps | 10 Rural + 22 Fantasy + 22 Desert + 6 City | 54 | `cliff`: the 10 Rural only; the Fantasy/Desert ramps and cliff faces are titled "Ground G12" | 0 | 0 |
| Ground and transitions | 330 | 312 | `ground`: 352, first 10 all Desert; `dirt`, `path`, `ground transition`: 0 | 0 | 29 (6 base tiles feed every floor) |
| Props (Misc, Object) | 250 carded + City | 250 | `misc` 218, `object` 44; `barrel`-style words depend on the vendor name | 0 | 45 |

Unused, per pack (cards unused / cards offered):

| Category | Fantasy (in use today) | Desert Fantasy | Zombie Rural HD | Zombie City HD (no cards) |
|---|---|---|---|---|
| Trees | 4 / 18 (3 hedges, 1 log) | 19 / 19 | 18 / 18 | 1 |
| Flora | 2 / 13 | 19 / 19 | 101 / 101 (about 22 free-standing plants, about 80 ivy and creeper overlays, half of them autumn recolours) | 65 |
| Wall ivy | 11 / 14 | 14 / 14 | (inside Flora D/G) | (inside Flora) |
| Stones | 11 / 22 | 35 / 35 | 9 inside Object | 0 |
| Cliffs / elevation | 22 / 22 (Ground G) | 22 / 22 (Ground G) | 10 / 10 (Cliff A) | 6 |
| Ground | 84 / 113 | 135 / 135 | 64 / 64 | 18 |
| Props | 54 / 99 | 107 / 107 | 44 / 44 | 28 objects |

Kevin's read is right. The repetition in numbers:

- Graveyard surround: 1,047 placements from 4 assets (one grass tile ×729, one tree ×155, one bush ×89, one shrub ×74).
- Forest clearing: 327 trees from 6 kinds; a quarter are one small bush sprite.
- Town camp: 32 trees from 3 kinds.
- Every floor: six generated blend sheets made from six flat tiles. None of the packs' drawn transition tiles is used as a transition.
- Image mocks: 215 mocks drew on 42 pack files; three tree files account for 181 attachments (mostly two forest tickets). Rural and Desert: 0 attachments.

Sheets (made locally from our own files, not committed; thumbnails are not to scale, small pieces are enlarged):

- `assets-local/review/dusk-helm/ssi-variety-20261129/used-today.png`: every tree, plant, rock and ground tile the game has.
- `…/scene-today.png`: the fields duel as it plays now (flat dirt, the same round trees).
- `…/unused-trees-foliage.png`, `…/unused-rocks-plants.png`, `…/unused-ground-transitions.png`: 81, 78 and 78 unused pieces.
- `…/ledges-we-own.png`: 60 ledge, cliff, ramp and stair pieces.

## Where the funnel narrows, and why

In order of effect on what a worker actually saw. Workers ran about 95 of 100 searches from the workspace root, so the causes that bite there come first.

1. **No card says what the asset is.** All 2,135 SSI tile cards carry only the vendor's code as a title ("Flora G5", "Object 14", "Ground B12") and a `describe` block of three keys (`style_family`, `set`, `world`). 0 of 3,034 have a description, objects or keywords. Words a worker would type (bush, rock, flower, plant, foliage, dirt, path, pine, ivy) return 0. Unscoped searches for cliff, shore, lantern and brazier returned KayKit 3D models and AI-atlas sprites instead, and workers wrote "no new pack assets" (river banks, open-games #979) or "the library's braziers are another style family" (dungeon, #887).
2. **The first page is always the same pack.** Default limit is 10 rows and ties sort by id, so `smallscaleint-2d-desert-…` fills page one for tree, flora and ground. Rural holds 101 of the 133 flora cards and shows none of them in the first 10. Only 3 of 12 sampled tickets ever passed `--limit`.
3. **"Reuse approved work" comes before "search", and the approved kit is one pack.** gm-core's first asset instruction is "Reuse or extend it, never rebuild it"; tickets since 2026-11-23 open with "Build on approved work" naming the fields and forest tickets (#40, #41); the game's `docs/reuse.md` says to apply "the same field kit dressing" to any area. That kit (`src/features/fields/atlas.ts`) is 11 trees, 11 flora, 7 stones and 17 ground pieces, all Fantasy tileset. The older set kit in `assets-local/sets/smallscaleint/kit/` also covers only that one tileset. Nothing anywhere asks for variety. When Kevin asked for more varied vegetation on the fields ticket, the answer was mirrored and rotated clones of the same trees.
4. **The skills that would send a worker to the set do not load.** `role:setting` maps `gm-assets`, which is not in the worker skill folder (aiur's own notice in the camp ticket's prompt: "Mapped skills not installed here … gm-assets"). The set skill `gm-set-smallscaleint` is not mapped to `game:dusk-helm` at all (only `game:blobs` has a mapping), and when read it names no pack. `role:setting` is on 2 of 100 Dusk Helm tickets.
5. **From the game folder, search returns nothing from the set.** The Dusk Helm lock says family `pixel-art` (the New Game picker family, by design); SSI cards are `isometric-2d`; search drops other families even with `--set smallscaleint`. `--pov iso` also returns 0 because no SSI card records a camera fit. Few searches ran there, so this is a real defect but not the main cause.
6. **The world tag hides Rural from any query containing "fantasy".** Rural and Interior cards say `world: modern-zombie`, and world is matched as required text. `fantasy tree` returns 41 rows, 0 from Rural. This is the likely unstated reason the forest worker saw 12 Rural trees once and picked none.
7. **Catalogue gaps.** Zombie City HD (251 tile pieces: 65 flora, 18 ground, ramps, stairs) and Dinosaurs have no cards; Character Creator Modern has a collection card only. About 42,000 files no search can return. The set's pack list has 26 of the 30 folders.
8. **Search is slow and sometimes fails.** 33–40 s per search today; workers cannot write the index, hit `EROFS` on it in at least 6 tickets and 30–45 s timeouts in 3. Eleven one-word probes take about seven minutes, which discourages browsing.
9. **Lineups and mocks are narrow.** `gm assets sheet` takes 24 cards; no worker ever made a lineup across SSI packs. The mock broker passes at most 4 reference files per image.

Not a cause: sandbox access, usage rights (all carded SSI packs allow in-game and style-reference use), or missing purchases (we own 19 of the 20 store products; the 20th, [2D Dungeon tileset](https://smallscaleint.itch.io/2d-dungeon-tileset), arrived in the Drive inbox today as `2D Fantasy Dungeon v1.0.zip` and is waiting for intake).

## Style caveats (only style-matched assets go into Dusk Helm)

The set holds two looks under one tag, and nothing on the cards tells them apart:

| Look | Packs | Canvas | Notes |
|---|---|---|---|
| Flat-shaded 16-bit (Dusk Helm's look) | Fantasy, Desert Fantasy, and the new Dungeon tileset | 256×256 | Desert is the Fantasy shapes re-drawn in a desert palette plus 153 new pieces |
| HD rendered | Zombie Rural, Zombie City, Zombie Interior | 128×256 (trees 256×512) | The author says on the Fantasy store page that the zombie tiles "share the same size, but the art style and color palette are different" |

- Rural's trees, ivy, cliffs and shores are the pieces Kevin noticed, and they are the different look. They need his eye on a side-by-side before any go in. That is why the second card option is "show me a mock scene first".
- Measured on one ground tile from each pack, both fill the same 128×80 px footprint, so scale may line up without resampling. Not checked in the engine.
- Desert pieces match the look but many are sand-coloured or desert plants (palms, cacti). The neutral ones are the small green trees, cypress, bush, logs, green tufts and leafy plants.
- 190 of Rural's 457 pieces are modern farm buildings and 10 are cars: off-theme. The theme-neutral part is about 193 pieces.
- Kevin's earlier verdict on the world-map chart ("none, send me 2D sprite sheets from other packs") is recorded in the game's `design/feedback.json` as a rule naming Fantasy, Desert and HD Rural after "do not re-offer". It was about map charts only; as written it can read as a ban.

## Recommendation: a lot more variety from assets we already own

Three stages, lowest style risk first. Nothing generated, nothing bought.

**Stage 1: same look, no risk (Fantasy tileset pieces the game does not use yet).**

| Category | Add | From |
|---|---|---|
| Rocks | 11 more stones: black, brown, ore and gold boulders, crystal rocks, rubble | Stone A7–A22 |
| Ground | 84 more tiles: rocky dirt (Ground B, 6), two-tone dirt transitions (C, 6), worn-path transitions (I, 10), more cobble, flagstone and dry-grass pieces | Ground B, C, I and the rest of E, F, H, J |
| Ledges | 22 elevation pieces: dirt ramps, cobble ramps, rock cliff faces and corners | Ground G |
| Wall ivy | 11 more | WallFlora A |
| Props | 54 more, including 5 wheat and dry-grass field pieces and 2 hay bales | Misc A–E |
| Facings | every piece has 4 facings; the game mostly draws one or two | all |

**Stage 2: same look, palette check (Desert Fantasy tileset, neutral pieces).** 2 small green trees, a bush, a cypress, 2 logs and a dead sapling (Tree C1, E1–E6); 6 green tufts and leafy plants (Flora C); 8 green-grass ground pieces (Ground J); a water tile with 8 drawn shore transitions (Ground W, sand-edged); 11 rock formations (Stone B, sandstone-coloured). Where the colour is wrong, a recoloured clone (`gm-asset-variants`, originals untouched) is an option for Kevin to judge.

**Stage 3: the Rural look, after Kevin sees it beside Dusk Helm.** 18 trees (12 conifers including 3 bare and a stump, 3 autumn, 3 red), about 22 free-standing plants (grass tufts, flowering bushes, wheat, a pumpkin), ground-cover and ivy overlays in green and autumn, 9 rocks, gravel patches and logs, 10 stone-faced ledge blocks, water with 12 drawn dirt shores, 10 grass-to-dirt blends and 10 dirt blends. Zombie City adds 65 creeper pieces and grass tufts once it has cards.

**Ground transitions.** Keep the generated blends as the base (they are approved), and lay the packs' drawn pieces over them: worn paths (Fantasy Ground I), two-tone dirt edges (Ground C), rocky dirt (Ground B), and, if stage 3 passes, Rural's shores and grass-to-dirt blends.

**Scene rules (starting values for Kevin to tune).** For any outdoor scene:

- at least 8 tree kinds from at least 3 families (round, pine, autumn, bare), 6 rock kinds, 10 plant or flora kinds, 4 ground textures plus drawn transition pieces;
- no single asset is more than 20 % of its category's placements in a scene (today: one tree is 100 % in the graveyard surround, one small bush 25 % in the clearing);
- no more than 3 identical sprites in one screen view; use the other facings before repeating;
- the workpad lists the palette: how many kinds per category and from which packs.

"Reuse approved work" keeps meaning the systems (ground blending, scatter generators, layouts). The palette those systems draw from is what widens.

## Ledges

Kevin, mid-audit, on the [Rural store image](https://smallscaleint.itch.io/zombie-rural-hd-isometric-tileset): "it even shows native support for ledges, the thing i asked for and we started implementing manually". (The store image was not saved or viewed here; the check is against our files.)

**We own native ledge pieces in three packs and use none.** Sheet: `assets-local/review/dusk-helm/ssi-variety-20261129/ledges-we-own.png`.

| Pack | Pieces | What they are | Cards | Found by search |
|---|---|---|---|---|
| Zombie Rural HD | Cliff A1–A10 (40 files) | stone-faced earth blocks 128 px tall above the ground slab, corners, and sloped pieces (A5, A6, A9, A10) that act as the ramp between levels; no separate stairs family | yes | `cliff` finds them, but an unscoped search ranks KayKit 3D cliffs first |
| Fantasy (the pack the game uses) | Ground G1–G22 (88 files) | 5 dirt ramps, 2 grass slope overlays, 4 cobble ramps, 11 rock cliff faces and corners | yes | no: titled "Ground G12" |
| Desert Fantasy | Ground G1–G22 | the same 22 in sandstone | yes | no |
| Zombie City HD | Ramp A1–A3, Stairs A1–A3 | paved ramps and stone stairs | none | no |

Rural also has the shore and grass-to-dirt transition tiles from the image (Ground A3–A14, Ground G), on the ground sheet.

**What was hand-built.** One ticket: open-games #980 (rocky terrain with small cliffs and ledges, steep edges blocked by invisible walls). It is open, paused with the rest of Dusk Helm, at the build phase. No core ticket has cliff, ledge or elevation in its title. Its body asked for "SmallScaleInt packs first: their rock, cliff and plateau tiles (catalog search)". The worker ran one unscoped `cliff` search, got KayKit models and AI-atlas icebergs, opened only the Fantasy folder, and never reached Rural's Cliff A or Fantasy's own Ground G.

Merged so far (PRs #986 mock options, #1019 "Start rocky cliff prototype", then four more commits through "Round cliff rock contours"):

- `src/features/terrain/cliffs.ts` (143 lines): a level per cell (0–2), ramps, corner heights, which edges are walkable, invisible walls on the rest.
- `src/features/terrain/cliff-contours.ts` (57 lines): joins and rounds the cliff outlines.
- `src/scenes/PhysicsScene.ts`: draws each cliff face by stamping one boulder sprite (Fantasy `stone-a1`) along the outline, flipped alternately and tinted for four materials (slate, granite, sandstone, turf); stairs are one wall sprite (`wall-a12`); raised floors are the dirt tile lifted 28 px per level. `scenes/rocky-cliffs.scene.json` is 168 copies of that dirt tile.
- The river banks ticket (#979) paints its small cliffs in code as colour bands (`src/features/fields/banks.ts`, 271 lines).

**Can the pack pieces replace it?** The faces and ramps, probably yes; the logic, no.

- Keep: levels, ramps, walkable edges and invisible walls. That is gameplay; no pack supplies it.
- Replace: the tinted-boulder faces and the wall-sprite stairs. Fantasy Ground G is the first candidate: same pack, same look, purpose-drawn faces, corners and ramps. Rural Cliff A is the closest to the store image but is the HD look (stage 3 above).
- Not determined: whether the pieces' heights fit the prototype's 28 px level step, and how the editor hook stands. Both need a build, which this audit did not run.

## Proposed tickets (none filed; Dusk Helm stays on hold)

Placed by layer. Core = reusable across games (`its-everdred/open-game-maker`). Open-Games = this game or its config.

**Core: catalogue**

1. Describe the SSI tile cards: subject, objects, keywords, layer (ground, overlay, wall, prop), season and a `look` value (flat-16-bit or HD-rendered) for all 2,135. A family-to-subject table (about 60 vendor families; the tables in `01-inventory.md` are the start) covers most of it with no image processing. Any per-piece pass must stay local: these packs are local-only.
2. Card Zombie City HD, Dinosaurs and Character Creator Modern, and add them and Character Creator Fantasy to the set's pack list (26 → 30). Intake the Dungeon tileset drop through the normal intake ticket.
3. Rebuild the set kit (`assets-local/sets/smallscaleint/kit/`) to cover every tileset, split by look, with cross-pack contact sheets per category.
4. Fill biome and themes on the 2,138 SSI rows of the map tileset index.

**Core: search (`gm assets search`, `gm assets sheet`)**

5. With `--set`, the set wins over the lock's picker family; give SSI cards a camera fit so `--pov iso` works.
6. Treat `world` as a filter a caller opts into, not required text.
7. Spread the first page across packs (round-robin by pack) and end the output with a per-pack count of what was not shown.
8. A category lineup across the set's packs (`gm assets sheet` beyond 24 cards, or paged).
9. Ship a prebuilt read-only index so workers do not rebuild it on every call (33–40 s per search).

**Core: skills and gates**

10. gm-core: after "reuse approved work", add that reuse means systems and that the palette widens; add the scene rules above and the workpad palette line.
11. `gm-set-smallscaleint`: list the packs, the two looks, counts per category and the canvas sizes.
12. Put `gm-assets` in the worker skill folder, or remove it from the `role:setting` mapping.
13. A variety check in `gm check`: distinct kinds per category per scene and the largest share of one asset.
14. Mock broker: accept a category contact sheet as one reference, so a mock is not limited to 4 single sprites.

**Open-Games**

15. `.aiur/config`: map `game:dusk-helm` to `gm-core` and `gm-set-smallscaleint`; put `role:setting` on every setting ticket.
16. Dusk Helm (after the hold): widen the field kit with stage 1, then stage 2; one review card per stage with before and after of the same scene.
17. Dusk Helm (after the hold): a side-by-side mock scene of Rural trees, plants, ledges and shores beside the current look, for Kevin's yes or no on stage 3.
18. Dusk Helm cliffs (#980, when it resumes): build the faces and ramps from Fantasy Ground G; compare with Rural Cliff A in the stage 3 mock.
19. Dusk Helm scene pass: bring the graveyard surround, clearing, camp and journey road up to the scene rules.
20. Dusk Helm records: scope the "do not re-offer" feedback rule to map charts, and list the full palette in `docs/reuse.md`.

## Could not determine

- Whether Rural pieces pass Kevin's eye beside the Fantasy look. No side-by-side exists.
- Whether Rural and Fantasy tiles line up in the engine without resampling (one tile pair measured, no build run).
- Exact placed counts in the forest road and fields scenes (seeded generators; no build run), and the indoor scenes (town, crypt, dungeon, arena) were not tabulated.
- Why Zombie City HD and Dinosaurs were never carded (both arrived as `.rar` a day after the first card build; no log or ticket was searched).
- Why the forest worker passed over the 12 Rural trees it saw; no reason is written down.
- Claude-backend and PC worker sessions were only partly read; figures are mostly from Codex sessions on 12 hand-picked scenery tickets, so "0 of 12 browsed the whole set" is a sample, not a rate.
- Category splits inside mixed families (Flora A, Object, Misc) were judged at thumbnail size: expect a few pieces either way.
- The set id on disk is `smallscaleint`; `smallscaleint-isometric` exists only in a memory note.

## Files

- Notes with evidence and verification: `01-inventory.md`, `02-agent-access.md`, `03-actual-use.md`, `04-search-behaviour.md`, `05-store-compare.md`, `00-kevin-ledges-note.md`.
- Sheets (not committed): `assets-local/review/dusk-helm/ssi-variety-20261129/`.
- Scripts and working data: `~/.cache/ogm-ssi-audit/` (sheet script: `final/sheets.py`).
