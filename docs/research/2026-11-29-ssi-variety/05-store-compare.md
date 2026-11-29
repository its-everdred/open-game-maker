# SmallScaleInt store vs what we own (2026-11-29)

Audit only. Sources: public itch.io pages fetched 2026-11-29 (through a summarising fetch, so page wording is paraphrased unless quoted) and file names and counts under `assets-local/packs/smallscaleint-*`. No pack file left the host.

## Answer

- We own 19 of the 20 packs on the store. The one missing is **2D Dungeon tileset**, released one day before this audit.
- Our Zombie Rural copy is the current store download, not an older or smaller one: same file name, same size (201 MB), and 1,838 tile PNGs against the page's "1800+".
- The variety Kevin saw on the page is on disk: 18 trees, 101 flora pieces, 64 ground tiles (water shorelines, dirt-grass blends, road, planks), 10 cliffs, each in 4 directions.
- Dusk Helm's `assets.lock.json` mentions the Rural pack in only 5 places, covering two assets (a campfire sequence and one fence). None of its trees, flora, ground or cliffs are referenced there.

## Store catalogue (20 products)

Source: <https://smallscaleint.itch.io/>. Sale prices are the 2026 Black Friday minimums; the 20-pack bundle is $89.99.

| # | Store product | Sale price | Store tagline | Our pack id(s) | Owned |
|---|---|---|---|---|---|
| 1 | [2D Dungeon tileset](https://smallscaleint.itch.io/2d-dungeon-tileset) | $19.99 | Isometric dungeon tiles, destructible environment | none | **No** |
| 2 | [Top-down Demons](https://smallscaleint.itch.io/top-down-demons) | $9.99 | 30+ imps and demons | `smallscaleint-2d-demons-topdown-assetpack` (v1.1) | Yes |
| 3 | [Top-down Orcs and Goblins](https://smallscaleint.itch.io/top-down-orcs-and-goblins) | $9.99 | 30+ orcs and goblins | `smallscaleint-2d-orcs-and-goblins-topdown` (V1.0) | Yes |
| 4 | [2D Desert tileset](https://smallscaleint.itch.io/2d-desert-tileset) | $15.99 | Isometric tiles, destructible environment | `smallscaleint-2d-desert-fantasy-tileset` (v1.0) | Yes |
| 5 | [2D Fantasy tileset](https://smallscaleint.itch.io/2d-fantasy-tileset) | $15.99 | Isometric tiles, destructible environment | `smallscaleint-fantasy-tileset-2d-isometric` (V1.1) | Yes |
| 6 | [Character Creator 2D - Fantasy](https://smallscaleint.itch.io/character-creator-2d-fantasy) | $15.99 | Customisable top-down fantasy characters | `smallscaleint-character-creator-fantasy` | Yes |
| 7 | [Character Creator 2D - Modern](https://smallscaleint.itch.io/character-creator-2d-modern) | pay what you want | Customisable top-down characters | `smallscaleint-character-creator-modern` | Yes |
| 8 | [Top-Down Zombie pack 2](https://smallscaleint.itch.io/top-down-zombie-pack-2) | $9.99 | 40+ 8-direction characters | `smallscaleint-2d-zombie-pack-2-top-down` (v1.1) | Yes |
| 9 | [Zombie Interior - HD Isometric Tileset](https://smallscaleint.itch.io/zombie-interior-hd-isometric-tileset) | $13.99 | 2000+ interior tiles | `smallscaleint-2d-hd-zombie-interior-tiles` | Yes |
| 10 | [Zombie Rural - HD Isometric Tileset](https://smallscaleint.itch.io/zombie-rural-hd-isometric-tileset) | $11.99 | 1800+ tiles and animations | `smallscaleint-2d-hd-zombie-rural-tileset` | Yes |
| 11 | [Zombie City - HD Isometric Tileset](https://smallscaleint.itch.io/zombie-city-hd-isometric-tileset) | $11.99 | 1000+ tiles and animations | `smallscaleint-2d-hd-zombie-city-tileset` | Yes |
| 12 | [HD 8-Directional top-down Zombie pack](https://smallscaleint.itch.io/hd-8-directional-top-down-zombie-pack) | $11.99 | 35+ animated zombies | `smallscaleint-2d-hd-zombie-pack-1` (V1.1), `smallscaleint-2d-hd-zombie-individual-sprites` | Yes |
| 13 | [HD 8-Directional top-down Enemy pack](https://smallscaleint.itch.io/hd-8-directional-top-down-enemy-pack) | $7.99 | Animated top-down characters | `smallscaleint-2d-hd-enemy-pack-1` | Yes |
| 14 | [Animals mega pack](https://smallscaleint.itch.io/8direction-animated-animals-mega-pack-over-50-top-down-pixel-2d-animals) | $15.99 | 50+ animals, 8 directions | `smallscaleint-2d-animals-mega-pack-1` (V2) | Yes |
| 15 | [8-Directional top-down Dinosaurs](https://smallscaleint.itch.io/8-directional-top-down-dinosaurs) | $7.99 | 20+ animated dinosaurs | `smallscaleint-2d-dinosaurs-pack-1` | Yes |
| 16 | [HD Barbarian pack 1](https://smallscaleint.itch.io/hd-8-directional-top-down-barbarian-pack-1) | $7.99 | none | `smallscaleint-2d-hd-barbarian-pack-1`, `smallscaleint-projectiles-barbarian-pack-hd` | Yes |
| 17 | [HD Undead pack 1](https://smallscaleint.itch.io/hd-8-directional-top-down-undead-pack-1) | $7.99 | HD undead characters | `smallscaleint-2d-hd-undead-pack-1` | Yes |
| 18 | [HD character pack 1](https://smallscaleint.itch.io/hd-8-directional-top-down-character-pack-1) | pay what you want | HD characters | `smallscaleint-2d-hd-character-pack-1` (V1.2), `smallscaleint-projectiles-2d-hd-character-pack-1` | Yes |
| 19 | [character pack 2](https://smallscaleint.itch.io/8-directional-top-down-character-pack-2) | $7.60 | Second 8-direction character pack | `smallscaleint-2d-character-pack-2`, `smallscaleint-2d-projectiles-character-pack-2` | Yes |
| 20 | [character pack](https://smallscaleint.itch.io/8-directional-top-down-character-pack) | pay what you want | Top-down character pack | `smallscaleint-2d-character-pack-1`, `smallscaleint-2d-projectiles-character-pack-1` | Yes |

The mapping of projectile packs to rows 16, 18, 19 and 20 is by name; I did not open each product's download list to confirm which page ships them.

On disk with no store row of their own (30 `smallscaleint-*` folders in total; most likely extra downloads on the character pages, not confirmed): `smallscaleint-2d-character-knight`, `smallscaleint-2d-hd-character-knight`, `smallscaleint-knight-demo-character`, `smallscaleint-2d-topdown-archer-character`, `smallscaleint-free-character-16-bit-thug-outlined`, `smallscaleint-free-character-hd-survivor-w-bike`.

### The pack we do not own

[2D Dungeon tileset](https://smallscaleint.itch.io/2d-dungeon-tileset): published "1 day ago" (so about 2026-11-28), file `2D Fantasy Dungeon v1.0.zip`, 223 MB, list $39.99, sale $19.99. The page states 3,384 environment PNGs (560 floor, 1,124 wall/corner, 192 roof, 228 stair, 56 bridge, 220 door, 16 entrance, 808 object/prop, 160 wall detail, 20 foundation/abyss), 112 animation sequences in 4 directions (chests, portals, traps, 41 destruction effects, doors, mechanisms, a drawbridge), and 1 player, 3 NPCs and 3 enemies. Canvas 256x256, the same as the Fantasy and Desert tilesets. No `smallscaleint` dungeon folder exists in `assets-local/packs` and `assets-local/inbox/queue.jsonl` has no SmallScaleInt entry. Buying it is a spend decision for Kevin.

## Are our environment copies current?

Sizes are the archive in each pack's `originals/` folder against the size on the store page (itch shows MiB).

| Pack | Store file | Store size | Our archive bytes | In MiB | Store claim | Our tile PNGs | Verdict |
|---|---|---|---|---|---|---|---|
| Zombie Rural | 2D HD Zombie Rural Tileset.zip | 201 MB | 211,663,556 | 201.9 | 1800+ tiles | 1,838 | current |
| Zombie City | 2D HD Zombie City Tileset.rar | 170 MB | 178,950,339 | 170.7 | 1000+ tiles | 1,004 | current |
| Zombie Interior | 2D HD Zombie interior tiles.zip | 108 MB | 113,607,349 | 108.3 | 1800+ / 2000+ | 2,191 PNGs in pack | current |
| Fantasy | Fantasy tileset - 2D Isometric V1.1.zip | 228 MB | 239,449,112 | 228.4 | 1800+ tiles | 2,735 PNGs outside character frames | current (V1.1, devlog 2026-01-27) |
| Desert | 2D Desert Fantasy tileset v1.0.zip | 163 MB | 171,467,961 | 163.5 | 2400+ tiles | 3,603 PNGs outside character frames | current (v1.0) |

The Fantasy, Desert and Interior counts include some animation frames, so they are upper bounds on tiles. The character and creature packs were not checked for version against their pages.

## Zombie Rural: page against our copy

Page: <https://smallscaleint.itch.io/zombie-rural-hd-isometric-tileset>. Devlog "New Asset - Zombie Rural - HD Isometric Tileset", 2025-03-04; no later update listed. List $29.99.

| Page says | Our copy (`smallscaleint-2d-hd-zombie-rural-tileset/2026-11-01/extracted`) |
|---|---|
| 1,800+ isometric tiles: floors, walls, roofs, cliffs, stairs, windows, doors | `Isometric Tiles/`: 1,838 PNGs |
| Flora: plants, trees, grass (no counts given) | Flora 101 variants (404 files), Tree 18 variants (72 files) |
| Cars and many props | Car 10 variants, Object 44 variants, Boat 3, Bridge 3 |
| Fences, generators, water tanks | Fence 11 variants; WaterTower, Silo, Windmill 1 each |
| 1 player, 15+ animations | `Survivor 2`: 1,680 frames |
| 5 zombies, 15+ animations | `RuralZombie 1`-`5`: 1,800 frames each |
| Blood, gunfire, campfire effects | Blood1-5 (15 frames each), Gunfire 121, Animated Tiles 15 (campfire) |
| Tiles 128x256, characters 128x128, 15 frames, 8 directions | matches |
| Rocks: not mentioned | no Rock or Stone family by name |
| Ground transitions: not mentioned; the developer suggests Dirt tiles between biomes | Ground 64 variants |

Tile families in our copy (a variant is one object; nearly all come in N, E, S, W):

| Family | Variants | Files | Sub-series (variants) |
|---|---|---|---|
| Wall | 131 | 524 | |
| Flora | 101 | 404 | A 18, B 19, D 22, E 19, G 23 |
| Ground | 64 | 256 | A 16, B 14, C 4, D 5, E 10, F 5, G 10 |
| Roof | 59 | 236 | |
| Object | 44 | 176 | |
| Tree | 18 | 72 | A 12, B 3, C 3 |
| Fence | 11 | 44 | |
| Car | 10 | 40 | |
| Cliff | 10 | 40 | |
| Bridge, Boat | 3 each | 12 each | |
| WaterTower, Silo, Windmill | 1 each | 4 each | |
| Shadow tiles | 10 | 10 | |

Looked at once on a thumbnail sheet of the 193 south-facing Flora, Tree, Cliff and Ground tiles (`assets-local/review/dusk-helm/ssi-variety-20261129/05-rural-nature-S.png`, not committed):

- Trees: green conifers in several heights, broadleaf trees, orange autumn trees, dark red trees, bare dead trees, a stump.
- Flora: small bushes, white and blue flowers, wheat or dry grass clumps, a pumpkin, grass patches, plus two large series of ivy and creeper overlays (green and autumn orange) shaped for ground, wall and corner.
- Ground: water with dirt shorelines (about 16), asphalt and road with dirt wear, plank floors, plain dirt, dirt-to-grass blends (about 10), pale paving.
- Cliffs: 10 rock-and-earth cliff pieces. These are the only rock-like pieces I saw in the nature families; any loose rocks would be inside the 44 `Object` variants, which I did not view.

## Nature and ground variety across the owned SSI environment packs

Counts from file names (variants, each usually in 4 directions).

| Pack | Tree | Flora | WallFlora | Stone | Ground | Cliff | Canvas |
|---|---|---|---|---|---|---|---|
| Zombie Rural | 18 | 101 | 0 | 0 | 64 | 10 | 128x256 |
| Zombie City | 1 | 65 | 0 | 0 | 18 | 0 | 128x256 |
| Fantasy | 18 | 13 | 14 | 22 | 113 | 0 by name | 256x256 |
| Desert | 19 | 19 | 14 | 35 | 135 | 0 by name | 256x256 |
| **Total** | **56** | **198** | **28** | **57** | **330** | **10** | |

The Rural and City packs are drawn on a 128x256 canvas and the Fantasy and Desert packs on 256x256, so mixing them in one scene needs a scale check. The Rural page claims compatibility only with the HD character packs and Zombie City.

## Dusk Helm usage seen from here

String counts of pack ids in `~/games/open-games/games/dusk-helm/assets.lock.json`:

| Pack | Mentions |
|---|---|
| `smallscaleint-fantasy-tileset-2d-isometric` | 454 |
| `smallscaleint-2d-hd-character-pack-1` | 196 |
| `smallscaleint-2d-hd-barbarian-pack-1` | 150 |
| `smallscaleint-2d-hd-undead-pack-1` | 78 |
| `smallscaleint-2d-animals-mega-pack-1` | 39 |
| `smallscaleint-2d-hd-enemy-pack-1` | 15 |
| `smallscaleint-2d-orcs-and-goblins-topdown` | 12 |
| `smallscaleint-2d-desert-fantasy-tileset` | 5 |
| `smallscaleint-2d-hd-zombie-rural-tileset` | 5 (campfire sequence, `fence-b1`) |
| Zombie City, Zombie Interior | 0 |

This is a string count in one lock file, not a count of distinct assets placed in scenes.

## Not determined

- Whether the six character folders with no store row come from product pages' extra downloads or from another source.
- Which store page ships each projectile pack.
- Whether the character and creature packs are at the store's latest version (only the five environment packs were size-checked).
- The exact publish date of the Dungeon tileset (page says "1 day ago").
- What the Rural page's screenshots show beyond its text; the fetch returns text only, so "rocks" and "fluid ground transitions" are confirmed from our files, not from the page images.
- Whether the Rural `Object` family contains loose rocks.
- How many distinct Rural, Fantasy or Desert nature variants Dusk Helm scenes actually place.

## Verification

Second pass, 2026-11-29, by a separate verifier. Every count below was re-derived from the files (`~/.cache/ogm-ssi-audit/verify_fam.py`, `verify_dup.py`) and the six store pages were fetched again (same summarising fetch, so page wording is still second-hand).

| # | Claim | Verdict | Re-derived |
|---|---|---|---|
| 1 | 19 of 20 store products owned; 30 folders | confirmed | Store index lists 20 products; `ls assets-local/packs \| grep smallscaleint` = 30; all 30 are in `catalog.json`. The mapping is by name only; purchases were not checked. |
| 2 | Missing pack is the 2D Dungeon tileset | confirmed | Page: "1 day ago", `2D Fantasy Dungeon v1.0.zip` 223 MB, $39.99 → $19.99, 3,384 tile PNGs, 112 sequences, 256x256. No smallscaleint dungeon folder; `inbox/queue.jsonl` has 0 lines matching smallscale or dungeon. |
| 3 | Rural copy is current | confirmed | Archive 211,663,556 bytes = 201.9 MiB against 201 MB; 1,838 PNGs in `Isometric Tiles`; only devlog 2025-03-04. Size and name match; contents were not hashed against a fresh download. |
| 4 | Rural has the variety Kevin saw | corrected | Counts hold (Tree 18 + 2 shadow files, Flora 101, Ground 64, Cliff 10, Fence 11, Object 44, Car 10). But "101 flora" overstates plant variety: on the sheet about 22 are free-standing plants (bushes, flowers, wheat, pumpkin, grass tufts) and about 80 are ivy and creeper overlays in green and orange. Ground has almost no plain grass: about 16 water shores, about 20 asphalt, about 15 dirt, 5 planks, 5 paving, about 10 dirt-grass blends. |
| 5 | Rural page names no rocks or transition tiles; our copy has no rocks | corrected | Page text: confirmed (the Dirt-as-transition advice is a creator comment). Our copy does have loose rocks, inside `Object`: 2 boulders, a rock pile, a standing stone ring and 2 gravel patches (`assets-local/review/dusk-helm/ssi-variety-20261129/05v-rural-object-S.png`). |
| 6 | Other four environment packs are current | confirmed | City 178,950,339 (170.7 MiB) vs 170 MB; Interior 113,607,349 (108.3) vs 108; Fantasy 239,449,112 (228.4) vs 228, V1.1 devlog 2026-01-27; Desert 171,467,961 (163.5) vs 163. PNG counts outside `Characters/` are 2,780 (Fantasy) and 3,660 (Desert), not 2,735 and 3,603; Interior `Tiles/` holds 2,008. |
| 7 | Totals 56 / 198 / 28 / 57 / 330 / 10 | confirmed | Rural 18/101/0/0/64/10, City 1/65/0/0/18/0, Fantasy 18/13/14/22/113/0, Desert 19/19/14/35/135/0. Fantasy and Desert are distinct art: only 12 Desert environment files are byte-identical to a Fantasy file (1 tree, 4 Misc, torches, previews). Not counted: `Misc` (Fantasy 99 variants, Desert 107), which is where most props sit. |
| 8 | Dusk Helm barely uses Rural, none of City or Interior | confirmed | Lock file at open-games main 322b1362: fantasy 454, rural 5, desert 5, city 0, interior 0 string hits. By distinct asset id: Fantasy 100, Rural 1 (`fence-b1`, plus one derived campfire), Desert 1 (a chest). `maps/graveyard.json` and `src/features/world/graveyard-map.ts` also name the Rural pack. |
| 9 | Rural/City canvas differs from Fantasy/Desert | corrected | Files: Fantasy 1,875 of 1,876 and Desert 2,487 of 2,488 are 256x256. Rural is 1,685 at 128x256, 148 at 256x512 and 5 at 546x512; City 956 at 128x256 and 48 at 256x512. The Rural page claims compatibility with "my other HD Character packs" only; Zombie City is not named there (the Interior page is the one that names City and Rural). The Desert page text says "128 x256" for tiles, which the files contradict. |

### Missed by the audit

- **Zombie City has no cards, so agents cannot find it.** `catalog.json` has `card: null` for `smallscaleint-2d-hd-zombie-city-tileset`, the pack folder has no `cards/` or `collection.card.json`, and `index/cards.index.json` has 0 entries for it (Rural 945, Fantasy 1,070, Desert 1,393, Interior 1,029). Its 65 flora, 18 ground and 28 object variants are invisible to card search. `smallscaleint-2d-dinosaurs-pack-1` is in the same state (0 cards), and `smallscaleint-character-creator-modern` has a collection card but 0 asset cards.
- **The two Character Creator packs have no recorded usage rights** (`pack.json` `usage_rights.uses` empty), so the mock broker would refuse them as references.
- **The author says the zombie and fantasy lines differ in style.** A creator comment on the Fantasy page: the zombie tiles "share the same size, but the art style and color palette are different." Mixing Rural trees or ground into Dusk Helm is a look question as well as a scale one; nobody has compared them side by side yet.
- **Dusk Helm uses a small share of the Fantasy pack it already depends on.** Distinct ids in `assets.lock.json` against variants on disk: trees 10 of 18, flora 4 of 13, stones 8 of 22, ground 14 of 113, wall flora 1 of 14, Misc 43 of 99. Desert contributes one chest out of 19 trees, 19 flora, 35 stones and 135 ground tiles. The nearest variety is in the same-canvas, same-line packs, before Rural.
- Rural shadow tiles: 10 files (5 `ShadowTile`, 2 tree shadows, 3 building shadows), separate from the families above.

### Not checked

- Whether the lock file's distinct ids equal what scenes actually place (ids were read from `id` fields only).
- The character and creature packs against their store pages.
- The Rural page's screenshots (text only).
