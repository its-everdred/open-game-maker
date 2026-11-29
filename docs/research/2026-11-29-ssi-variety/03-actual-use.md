# 03 — What Dusk Helm actually uses from the SmallScaleInt packs

Audit only, 2026-11-29. Read-only on the game, packs, tickets and config. Dusk Helm stays on hold.

Sources read:

- Game: `~/games/open-games/games/dusk-helm` at open-games main `322b1362` (2026-11-29 14:15 PST).
- `assets.lock.json` (392 entries), `maps/*.json`, `scenes/*.scene.json`, `src/features/world/*.json`, `src/features/{forest,fields,terrain,dusk-journey}/*.ts`, `design/feedback.json`, `docs/dusk-helm/decisions.md`.
- Library: `assets-local/index/cards.index.json` (36,902 cards, 3,066 SSI: 3,037 assets + 29 collections) and `assets-local/index/used-in.json` (dusk-helm built 2026-11-29T22:16Z, 384 asset ids).
- Stills: five from `assets-local/review/dusk-helm/` (listed in section 6).

Method: a source asset counts as "used" when it is a `library` entry in the lock, or appears in the `derived_from` of a game-made (`blob`) entry. Family = the pack's own file prefix (Tree, Flora, Stone, Ground…). "Offered" = asset cards in the card index. Tally script: `~/.cache/ogm-ssi-audit/p03/tally.py`.

## 1. Headline

- Dusk Helm locks **182 distinct SSI source assets out of 3,037 catalogued (6 %)**. 138 of the 182 come from one pack, Fantasy Tileset 2D Isometric.
- **The environment is one pack.** Of 141 environment source assets, 138 are Fantasy Tileset. The HD Zombie Rural Tileset contributes 2 of 471 (one fence, one campfire animation). The Desert Fantasy Tileset contributes 1 of 695 (one chest). The interior tileset contributes 0 of 513.
- **The Fantasy Tileset's nature families are close to exhausted**: 14 of its 18 Tree cards and 11 of its 13 Flora cards are already in the lock. More variety in trees, bushes and plants cannot come from that pack; it has to come from the Rural (101 Flora, 18 Tree, 64 Ground, 10 Cliff) and Desert (19 Tree, 19 Flora, 35 Stone, 135 Ground) packs, which Dusk Helm does not touch.
- **Ground is five textures.** Every world area draws its floor from six 16-tile blend sheets built from 5 base ground tiles (`ground-a1`, `a2`, `a18`, `e1`, `h1`, `j1`: dirt, grass, dark grass, cobble, paving, dry grass). 84 of the Fantasy Tileset's 113 Ground cards are unused, and none of the Rural or Desert ground.
- **Repetition is worst where maps are hand-authored.** The graveyard surround is 729 cells of one grass tile, 155 copies of one tree (`tree-e1`), 89 of one bush and 74 of one shrub: four assets for 1,047 placements.

## 2. SSI assets in the lock, by pack

30 SSI pack folders exist under `assets-local/packs/`. 14 contribute something, 16 contribute nothing.

| Pack | Used / offered | What is used |
|---|---|---|
| fantasy-tileset-2d-isometric | 138 / 532 | all environment (section 3), 4 animations (fire, torch, barrel, water ripples), 2 characters (player, enemy-1) |
| 2d-animals-mega-pack-1 | 11 / 55 | arabian-horse, boar, brown-bear, brown-horse, chicken, cow, deer, pig, sheep, shepherd-dog, work-horse |
| 2d-hd-undead-pack-1 | 9 / 9 | all nine undead |
| 2d-hd-character-pack-1 | 6 / 9 | 1knight, 2archer, 3wizard, 4paladin, 6mage, 9longbow |
| 2d-hd-barbarian-pack-1 | 4 / 9 | 3nomad, 5barbarcher, 6barbarian, 7bowman |
| 2d-orcs-and-goblins-topdown | 4 / 118 | goblin 01, 05, 06, 14 |
| **2d-hd-zombie-rural-tileset** | **2 / 471** | `fence-b1`, campfire animation |
| projectiles-2d-hd-character-pack-1 | 2 / 10 | sword AoE, fire spell |
| **2d-desert-fantasy-tileset** | **1 / 695** | `chest-a1` |
| 2d-hd-enemy-pack-1 | 1 / 13 | 3footsoldier |
| 2d-character-pack-2 | 1 / 9 | 2daywalker |
| 2d-projectiles-character-pack-1 | 1 / 20 | arrow |
| 2d-character-knight | 1 / 1 | 1knight |
| 2d-hd-character-knight | 1 / 1 | knight |

Packs that contribute nothing:

| Pack | Cards offered | Note |
|---|---|---|
| 2d-hd-zombie-interior-tiles | 513 | modern interiors; mostly off-theme |
| 2d-demons-topdown-assetpack | 136 | top-down view |
| character-creator-fantasy | 134 | |
| 2d-zombie-pack-2-top-down | 126 | top-down view |
| 2d-hd-zombie-pack-1 | 76 | |
| 2d-hd-zombie-individual-sprites | 46 | |
| 2d-projectiles-character-pack-2 | 26 | |
| projectiles-barbarian-pack-hd | 10 | |
| 2d-character-pack-1 | 9 | |
| knight-demo-character | 3 | |
| 2d-topdown-archer-character, free-character-16-bit-thug-outlined, free-character-hd-survivor-w-bike | 1 each | |
| 2d-hd-zombie-city-tileset | 0 | folder exists, no asset cards in the index |
| character-creator-modern | 0 | collection card only |
| 2d-dinosaurs-pack-1 | 0 | folder exists, no cards in the index |

## 3. Environment variety: used against offered

Counts are distinct catalogue cards. Most cards carry 4 facings (E/N/S/W), which the game mostly draws in one or two.

| Category | Fantasy Tileset used / offered | Rural used / offered | Desert used / offered | Total used / offered |
|---|---|---|---|---|
| Trees (incl. stumps, logs) | 14 / 18 | 0 / 18 | 0 / 19 | 14 / 55 |
| Flora (flowers, bushes, grass, plants) | 11 / 13 | 0 / 101 | 0 / 19 | 11 / 133 |
| Wall flora (vines, climbers) | 3 / 14 | — | 0 / 14 | 3 / 28 |
| Stones and rocks | 11 / 22 | — | 0 / 35 | 11 / 57 |
| Cliffs | — | 0 / 10 | — | 0 / 10 |
| Ground tiles and overlays | 29 / 113 | 0 / 64 | 0 / 135 | 29 / 312 |
| Props (Misc / Object) | 45 / 99 | 0 / 44 | 0 / 107 | 45 / 250 |
| Fences | (wall-b7) | 1 / 11 | — | — |
| Walls | 12 / 104 | 0 / 131 | 0 / 200 | 12 / 435 |
| Roofs | 1 / 57 | 0 / 59 | 0 / 57 | 1 / 173 |
| Doors | 2 / 8 | — | 0 / 12 | 2 / 20 |
| Chests | 4 / 6 | — | 1 / 6 | 5 / 12 |
| Animations | 4 / 58 | 1 / 7 | 0 / 68 | 5 / 133 |

Fantasy Tileset assets used, by family:

- Tree: a1 a2 a3 a4 b1 b4 c1 d1 d2 d3 e1 e3 e4 e5. By the atlas frame sizes in `src/features/fields/atlas.ts`, a4, b1, e4 and e5 are small pieces (under 112 x 75 px: stumps, logs, saplings), so the full-size trees are about ten. Unused: b2 b3 b5 e2.
- Flora: a1–a7, b1 b2 b3 b5. Unused: b4 b6.
- Stone: a1 a2 a3 a4 a5 a6 a9 a10 a13 a14 a15. Unused: a7 a8 a11 a12 a16–a22.
- WallFlora: a1 a5 a9. Unused: 11.
- Ground: a1 a2 a5 a7 a8 a9 a10 a11 a12 a18 a20 a21 a24, d1 d2 d3, e1 e7 e10–e15, f2, h1, j1 j7 j8. Unused: 84, including every b, c, g and i tile and most of e, f, h and j.

"In the lock" is wider than "on screen": 14 `town-reserve` props, the `forest-variety` trees (d2, e1, e3) and the `physics` set are locked for review scenes or reserve, not placed in the played world.

## 4. Ground and transitions

- `src/features/terrain/ground.ts` defines six terrains: dirt, dry-grass, grass, dark-grass, cobble, paving. Each is one dual-grid 16-tile sheet (`t3:dusk-helm/sprite/terrain/terrain-*`), built from `ground-a1` plus one other tile:

  | Terrain sheet | Built from |
  |---|---|
  | terrain-dirt | ground-a1 |
  | terrain-grass | ground-a1 + ground-a2 |
  | terrain-dry-grass | ground-a1 + ground-j1 |
  | terrain-dark-grass | ground-a1 + ground-a18 |
  | terrain-cobble | ground-a1 + ground-e1 |
  | terrain-paving | ground-a1 + ground-h1 |

- So the transitions Kevin sees are generated blends between six flat textures. None of the packs' own drawn transition and overlay tiles are used as transitions; the fields scene scatters about 12 of the Fantasy Tileset's overlay patches (a8–a12, a24, e7, e14, e15, j7, j8) as decals.
- Not used at all: the Rural pack's 64 ground cards and 10 cliff cards, and the Desert pack's 135 ground cards and 2 foam cards.

## 5. Per scene: what is placed, and how often

Authored maps (exact counts from the files):

| Scene | File | Placements | Distinct assets | Most duplicated |
|---|---|---|---|---|
| Graveyard surround (27 x 27) | `maps/graveyard-surround.json` | 1,047 | 4 | grass `ground-a2` x729; tree `tree-e1` x155; bush `flora-b1` x89; shrub `flora-b5` x74 |
| Graveyard (11 x 11) | `maps/graveyard.json` | 227 | 16 | grass x111; fence `fence-b1` (Rural) x43; `tree-e1` x15; paving x10; bush x8 |
| Rocky cliffs (14 x 12) | `scenes/rocky-cliffs.scene.json` | 168 | 1 | `ground-a1` x168; wall, decor and roof layers empty |
| Goblin cave (10 x 10) | `scenes/goblin-cave.scene.json` | 144 | 15 | floor `ground-h1` x100; three walls x30 (wall-a10 x11, derived wall-a1 x10, wall-a1 x9); `wall-a6` x4 |
| Town camp | `src/features/world/camp.scene.json` | 68 | 30 | 32 trees of 3 kinds: `tree-a2` x13, `tree-a3` x11, `tree-a1` x8 |
| Village fragment | `src/features/world/village-scene.json` | 12 refs | 11 | palisade `wall-b7` |

Generated scenes (from the code; counts reproduced where the generator is a pure hash):

| Scene | Source | Tree kinds | Other dressing | Counts |
|---|---|---|---|---|
| Forest clearing | `src/features/forest/clearing.ts` | 6 (a1 a2 a3 d1 b1 c1) | 3 ground terrains | 327 trees: a1 x86, b1 x83, a3 x78, d1 x30, a2 x26, c1 x24 |
| Dusk journey road | `src/features/dusk-journey/map.ts` | 6 (a1 a2 a3 b1 d1 c1) | one rock, one stall, one cart, one fence | 139 pieces: rock `stone-a2` x40, `tree-a3` x33, `tree-a1` x26, `tree-d1` x14 |
| Forest road | `src/features/forest/approach.ts`, `dressing.ts` | 6 (a1 a2 a3 c1 d1 d2) | 7 flowers, 5 shrubs, 7 floor pieces, 5 patches, 1 tuft, 3 graves | not computed (seeded SDK RNG; no build run) |
| Fields (#40, the lush fields) | `src/features/fields/composition.ts` | 9 (a1 a2 a3 c1 d1 d2 d3; a1 and a2 weighted double) | 49 Fantasy Tileset sources in two atlases | scatter of 520 shrubs, 520 flowers, 90 floor pieces requested; exact placed counts not computed |
| World obstacle default | `src/features/world/tiled.ts` | 1 (`tree-b4`) | | |

The same three round trees (`tree-a1`, `a2`, `a3`) are in every outdoor scene; `tree-e1` alone fills the graveyard.

## 6. Stills read

| Still | Scene | What it shows |
|---|---|---|
| `review/dusk-helm/1052-auto/791ce0e7/ingame-1180x820.png` (11-28) | town camp, class select | flat dark grass with no flora, one tent, one barrel, one fire, one horse |
| `review/dusk-helm/4-auto/bb549be7/ingame-1180x820.png` (11-27) | fields duel | a flat brown dirt diamond with a hard edge, ringed by the same orange and green round trees repeated, two pines, one hedge block |
| `review/dusk-helm/979-auto/main-published-river-bank/ingame-1180x820.png` (11-28) | river bank (lush fields) | the richest scene: water, stones, shrubs; trees are still the same green round, orange round and pine |
| `review/dusk-helm/969-auto/6eaa4772/ingame-1180x820.png` (11-27) | dusk journey, town end | three identical market stalls, two identical carts, one fence piece repeated, two paving textures |
| `review/dusk-helm/972-auto/5aa516af/play-1180x820.png` (11-28) | — | a "Try again" error screen, not a scene; no evidence either way |

The stills match the counts: Kevin's "a couple of assets we keep duplicating" is accurate for trees (three round trees plus one pine), for props in the journey town and for ground.

## 7. One recorded rule that may steer agents away from the other two tilesets

`design/feedback.json` and `docs/dusk-helm/decisions.md` (line 1713, decision `dec_79609fd254acfb86`) record Kevin's verdict on the world-map chart options as the rule: "Map pack options must be 2D sprite sheets from packs outside Dusk Helm's own SmallScaleInt art; do not re-offer Fantasy Isometric, Desert Fantasy or HD Rural." It was about the map chart only, but as written it names the Rural and Desert packs after "do not re-offer". Whether any worker read it as a ban on those packs for scenes was not determined here.

## 8. Not determined

- Exact placed counts for the forest road and the fields scene (their generators use the SDK's seeded RNG; no build or run was allowed).
- Whether the published build matches main (lock and maps were read from the main checkout only).
- Which full-size trees `tree-b4`, `tree-e1` and `tree-e3` are by look (no pack sprite was opened in this part).
- Why `2d-hd-zombie-city-tileset`, `2d-dinosaurs-pack-1` and `character-creator-modern` have no asset cards.
- How well Rural and Desert art sits next to the Fantasy Tileset in Dusk Helm's dusk palette (style match was not judged here).
- `design/look-scope.json` (6.2 MB) holds no SSI asset ids; its content was not otherwise read.

## Verification

Independent re-derivation, 2026-11-29, read-only. Scripts: `~/.cache/ogm-ssi-audit/v03/` (`v.py`, `v2.py`, `v3.py` tally the lock, card index and maps without reusing `tally.py`; `gen.js`, `gen2.js` re-run the two hash generators). Game read at open-games main `322b1362`.

| # | Claim | Verdict | Re-derived numbers and corrections |
|---|---|---|---|
| 1 | 182 of 3,037 SSI assets used (6 %), 138 from Fantasy Tileset | confirmed | 392 lock entries; 182 distinct SSI ids (107 library entries, 75 only in `derived_from`); all 182 in the card index; 138 Fantasy Tileset. 3,066 SSI cards = 3,037 assets + 29 collections. 3 of the 3,037 belong to `smallscaleint-generated`, which is not a pack folder, so pack assets are 3,034. |
| 2 | Rural 2/471, Desert 1/695, interior 0/513 | confirmed | Rural: `fence-b1` (lazy:graveyard) and the campfire sequence in `t3:dusk-helm/asset-tmp/camp-props`. Desert: `chest-a1` (also the source of `loot/kit-chest`). Rural families: flora 101, tree 18, ground 64, cliff 10, object 44, fence 11, all 0 used but the fence. Rural also has 19 cards the table leaves out: 10 cars, 3 boats, 3 bridges, silo, water tower, windmill. |
| 3 | Fantasy Tileset nature families nearly exhausted | corrected | Counts all match (tree 14/18, flora 11/13, stone 11/22, wallflora 3/14, ground 29/113, misc 45/99, wall 12/104, roof 1/57; unused trees b2 b3 b5 e2, unused flora b4 b6). True for trees and flora only. The same pack still has 11 unused stones, 11 unused wall flora, 84 unused ground cards and 54 unused props, so "more variety cannot come from that pack" holds for trees and plants, not for rocks, ground or props. Atlas sizes confirm a4 (49x42), b1 (64x63), e4 (105x71), e5 (111x54) are small; seven trees are confirmed full size (a1 a2 a3 c1 d1 d2 d3); b4, e1, e3 are not in the atlas, so "about ten" is an upper bound. |
| 4 | 14/55 trees, 11/133 flora, 11/57 stones, 0/10 cliffs, 29/312 ground, 45/250 props | confirmed | Same figures. Props = misc 99 + object 44 + misc 107; the 19 Rural vehicles and structures are extra. |
| 5 | Ground is six generated blend sheets from six base tiles | confirmed, one part unverified | `groundTerrains` in `ground.ts` and the six `terrain-*` lock entries derive exactly as stated (a1 alone; a1 + a2, j1, a18, e1, h1). Unused ground: 84 Fantasy, 64 Rural, 135 Desert. Section 1 says "five textures" and "5 base ground tiles" while listing six: it is six. Not checked here: which pack ground cards are drawn transition tiles. |
| 6 | Graveyard surround: 1,047 placements from 4 assets | confirmed | Floor 729 grass; decor 155 `tree-e1`, 89 bush, 74 shrub; wall and roof layers empty. |
| 7 | Other authored scenes repeat a handful | confirmed | Graveyard: 227 placements, 16 distinct, 111 grass, `fence-b1` 43 (39 wall + 4 decor), `tree-e1` 15. Rocky cliffs: 168 x `ground-a1` only. Goblin cave: 144 placements, 100 x `ground-h1`, walls a10 x11, derived a1 x10, a1 x9. Camp: 68 placements, 30 distinct, trees a2 x13, a3 x11, a1 x8. |
| 8 | Generated scenes share one six-tree list | corrected | Lists and counts reproduce exactly: clearing 327 (a1 86, b1 83, a3 78, d1 30, a2 26, c1 24); dusk journey 139 (stone-a2 40, a3 33, a1 26, d1 14, c1 4, a2 3, b1 1, stall 4, cart 2, fence 6, cave wall 6). Two corrections: `tree-b1` is a 64x63 small piece, so a quarter of the clearing's "trees" are one small sprite; and a1/a2/a3 are not in every outdoor scene: both graveyards use only `tree-e1` and rocky cliffs has no trees. They are in every generated outdoor scene and the camp. |
| 9 | Fields scene most varied, Fantasy Tileset only | corrected | Both kits derive from the same 49 Fantasy Tileset sources (11 flora, 11 tree, 7 stone, 17 ground, 3 wallflora). `composition.ts` scatters 7 full-size tree kinds (a1 a2 a3 c1 d1 d2 d3), not 9; the other four tree cards are small pieces (b1 with the shrubs; e4, e5, a4 with the stones). The "7 floor pieces" are 4 stones and 3 logs or stumps. |
| 10 | 16 of 30 SSI pack folders contribute nothing | confirmed, with an important addition | 30 folders, the same 16 at zero. The three "no cards" folders are not empty: `2d-hd-zombie-city-tileset` holds 12,723 PNGs (379 MB), `2d-dinosaurs-pack-1` 27,816 PNGs (402 MB), `character-creator-modern` 1,834 PNGs (239 MB). City and dinosaurs have only `pack.json` and a dated folder, no cards and no collection card, so `gm assets search` cannot return them. |
| 11 | Stills confirm the repetition | confirmed for the two viewed | Viewed `4-auto/bb549be7` (flat dirt diamond, hard edge, orange and green round trees repeated, two pines, one hedge) and `969-auto/6eaa4772` (identical stalls and carts, one fence). The frame shows 4 stalls; the code places 4. The other three files exist; not re-viewed. |
| 12 | A recorded rule names Rural and Desert after "do not re-offer" | corrected | The quoted rule is in `games/dusk-helm/design/feedback.json` line 744 (`fb_01M81NAK9C3X2N6DKBV4QKH0Z5`, 2026-11-22, scope `options`). `docs/dusk-helm/decisions.md` line 1713 holds a paraphrase ("Prior verdict: none of Fantasy Isometric, Desert Fantasy or HD Rural…"), not that text. Kevin's words were "none, send me 2D sprite sheets from other packs, not the same as dusk helm". Whether it steered any worker: not determined. |

Missed by the audit:

- **About 42,000 SSI sprites are on disk but not catalogued** (city tileset, dinosaurs, modern character creator: claim 10). For "what do agents have access to" this matters more than the usage count: no agent can find them through the catalogue.
- **Scenes not tabulated.** `src/features` also holds town, crypt, dungeon, arena, boss, miniboss, merchant, armory and map; none is in section 5. The per-scene picture covers the outdoor scenes only.
- **Lock is wider than screen, and one review folder is wider than the lock.** `review/994-full-catalog/` (gear catalogue review data) names 32 SSI ids that are not in the lock (25 from character-creator-fantasy, 5 Desert equipment animations), so those packs were looked at for gear even though they ship nothing.
- **No unmerged work changes the picture.** Of 151 Open-Games worker workspaces, none has a Dusk Helm lock with more than 1 Rural id; a few older ones have 3 Desert ids against main's 1.
- **Card coverage of the Rural pack was not checked**: 12,907 PNGs against 471 cards (cards group facings and frames, so the ratio alone proves nothing).
