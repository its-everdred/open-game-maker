# 01 — Inventory of every SmallScaleInt pack on disk (2026-11-29)

Audit only (Dusk Helm is on hold). Read-only: no pack, card, ticket or config was changed. Scripts and contact sheets used are in `~/.cache/ogm-ssi-audit/` (`classify.py`, `fam.py`, `sheet.py`, `overlap.py`, `classified.json`, `meta.json`, `*.png`); nothing was uploaded or sent to any service.

## Answers first

- **Is "Zombie Rural HD Isometric Tileset" on disk? Yes.** Exact folder: `assets-local/packs/smallscaleint-2d-hd-zombie-rural-tileset/` (pack.json title "2D HD Zombie Rural Tileset", source file `new asset packs/2D HD Zombie Rural Tileset.zip`, added 2026-11-01, 12,907 PNG, 442 MB). Tiles are in `2026-11-01/extracted/Isometric Tiles/` (1,838 PNG = 457 distinct pieces × 4 facings, plus shadows).
- **30 SmallScaleInt pack folders** (`assets-local/packs/smallscaleint-*`), 399,482 extracted files, 15 GB. 94 % of the files (376,637) are character animation frames. Only **5 packs hold environment art**: Zombie Rural, Zombie City, Zombie Interior, Fantasy tileset, Desert Fantasy tileset.
- **Environment variety we own, counted as distinct designs (a design = one piece, ignoring its 4 facings):** 49 trees, 232 bush/ivy/foliage pieces, 51 grass pieces, 28 plants/flowers, 52 rocks/cliffs, 288 ground and ground-transition tiles, 50 water pieces, 961 building pieces, 613 props. See the totals table.
- **Two art styles inside the one set.** Rural/City/Interior are the "HD" look (photo-like rendered conifers, dark soil, 128×256 px tiles). Fantasy/Desert are the flat-shaded 16-bit look (256×256 px tiles). They are all tagged the same (`set: smallscaleint`, `style_family: isometric-2d`), so nothing tells an agent which pieces match which. Judged from my contact sheets, not measured.
- **Catalogue gaps:** all 30 are in `catalog.json`; 28 have a collection card in the cards index and 27 have asset cards. **Zombie City tileset and Dinosaurs have no cards at all** (not searchable). **Character Creator Modern** has a collection card only: no asset cards, no set, no world, no rights block in pack.json. 
- **The tiles that are carded are not findable by subject.** All 2,135 SSI tile cards are `status: measured`, their `describe` holds only `set`, `style_family`, `world`, the tile layer is `decor` on 2,045 and empty on 90 (ground included) and the title is the vendor code ("Flora B10", "Ground G4", "Object12", "Misc B37"). `gm assets search <word> --set smallscaleint` returns **0 for bush, flower, rock, plant, foliage**; "grass" returns only 4 explosion animations; "tree", "flora", "ground" return 10 rows, all from the Desert pack (alphabetical, default limit 10), so the Rural pack never shows.
- **A new SSI pack arrived today and is not unpacked:** `assets-local/inbox/quarantine/20261129-230512-sprites-1BiGbkP7/files/Sprites/2D Fantasy Dungeon v1.0.zip` (234 MB, 4,739 entries; `Environment/` has Ground 766, Walls 1,178, Objects 847, Stairs 232, Doors 225 files; it ships a `License.txt`: "Copyright (c) 2026 SmallScaleInt", use in personal and commercial projects and modification allowed, no standalone redistribution, no AI clause). Not in `packs/`, not in the catalogue. It is the first SSI pack with a licence file inside the archive.
- **Set name:** the id on disk is `smallscaleint` (pack.json `set`, card `describe.set`, `gm assets search --set smallscaleint`). The name `smallscaleint-isometric` exists only in a memory note; no pack, card or repo file uses it.

## Method and limits

- File counts: every file under each pack's `<current>/extracted/` (matches the sum of pack.json `extracted_files`, 399,480, plus 2 doc files).
- "Variations" = distinct designs. Tiles: file name with the facing suffix (`_N/_E/_S/_W`) removed, so `Tree A3_E.png … _W.png` is 1 variation, 4 files. Characters: one per character folder (all its animations and 8 directions count once). Effects: one per effect folder/sheet.
- Tile category = my mapping of the vendor's family names (Flora A, Ground G, Misc B …) to the categories asked for, made by looking at contact sheets of every Flora/Tree/Ground/Stone/Cliff/Object/Misc family in the five packs. Families that mix kinds were split by piece number (listed below). This is a visual judgement at thumbnail size: expect ±a few pieces per category. Shore tiles (water meeting land) are counted under Water, not Ground.
- "Other" = packed-sheet or shadow duplicates of things already counted, shadow tiles, Unity `.anim/.controller` files, black/preview tiles.
- Not determined: per-piece pixel quality; which pieces a game actually uses (see `03-actual-use.md`; `index/used-in.json` names the Fantasy tileset 100 times and the Rural tileset once); whether the store versions are newer than ours (see `05-store-compare.md`); the terms on each itch page (only Character Creator Fantasy has a licence file on disk).

## Pack table: identity, rights, catalogue state

Licence is `LicenseRef-smallscaleint-itch` for all 30. Rights (pack.json `usage_rights.uses`, mirrored in `collection.card.json` `rights.uses`) are `in-game, placeholder, style-reference, vision-input`, audience private, processing local-only, redistribution in-build, confirmed by Kevin 2026-11-01 ("no licence file in the archives, itch page terms apply"), except where noted. Store URL: **only Character Creator Fantasy has one recorded in its pack record**; the others below are the URLs cited in repo docs (mostly `05-store-compare.md`), not verified by me.

| Folder (`assets-local/packs/…`) | Product name (pack.json) | Version | Files | Store URL | In cards index | Asset cards | Card `set` / `world` | Notes |
|---|---|---|---:|---|---|---:|---|---|
| `smallscaleint-2d-animals-mega-pack-1` | 2D Animals mega Pack 1 V2 | 2026-11-01 | 67,954 | https://smallscaleint.itch.io/8direction-animated-animals-mega-pack-over-50-top-down-pixel-2d-animals (docs only) | yes | 55 | smallscaleint / creatures |  |
| `smallscaleint-2d-character-knight` | 2D Character Knight | 2026-11-01 | 87 | not recorded | yes | 1 | smallscaleint / fantasy |  |
| `smallscaleint-2d-character-pack-1` | 2D Character pack 1 | 2026-11-01 | 32,846 | https://smallscaleint.itch.io/8-directional-top-down-character-pack (docs only) | yes | 9 | smallscaleint / fantasy |  |
| `smallscaleint-2d-character-pack-2` | 2D Character pack 2 | 2026-11-01 | 32,606 | https://smallscaleint.itch.io/8-directional-top-down-character-pack-2 (docs only) | yes | 9 | smallscaleint / fantasy |  |
| `smallscaleint-2d-demons-topdown-assetpack` | 2D Demons - TopDown assetpack v1.1 | 2026-11-01 | 2,976 | https://smallscaleint.itch.io/top-down-demons (docs only) | yes | 136 | smallscaleint / fantasy |  |
| `smallscaleint-2d-desert-fantasy-tileset` | 2D Desert Fantasy tileset v1.0 | 2026-11-01 | 3,927 | https://smallscaleint.itch.io/2d-desert-tileset (docs only) | yes | 695 | smallscaleint / fantasy |  |
| `smallscaleint-2d-dinosaurs-pack-1` | 2D Dinosaurs Pack 1 | 2026-11-02 | 27,816 | https://smallscaleint.itch.io/8-directional-top-down-dinosaurs (docs only) | **no** | 0 | — / — | No `collection.card.json`, no `cards/`; came as .rar a day later (version 2026-11-02). Rights are in pack.json only. |
| `smallscaleint-2d-hd-barbarian-pack-1` | 2D HD Barbarian pack 1 | 2026-11-01 | 34,292 | https://smallscaleint.itch.io/hd-8-directional-top-down-barbarian-pack-1 (docs only) | yes | 9 | smallscaleint / fantasy |  |
| `smallscaleint-2d-hd-character-knight` | 2D HD Character Knight | 2026-11-01 | 29 | not recorded | yes | 1 | smallscaleint / fantasy |  |
| `smallscaleint-2d-hd-character-pack-1` | 2D HD Character pack 1 V1.2 | 2026-11-01 | 33,302 | https://smallscaleint.itch.io/hd-8-directional-top-down-character-pack-1 (docs only) | yes | 9 | smallscaleint / fantasy |  |
| `smallscaleint-2d-hd-enemy-pack-1` | 2D HD Enemy pack 1 | 2026-11-01 | 17,568 | https://smallscaleint.itch.io/hd-8-directional-top-down-enemy-pack (docs only) | yes | 13 | smallscaleint / modern-zombie |  |
| `smallscaleint-2d-hd-undead-pack-1` | 2D HD Undead pack 1 | 2026-11-01 | 34,382 | https://smallscaleint.itch.io/hd-8-directional-top-down-undead-pack-1 (docs only) | yes | 9 | smallscaleint / fantasy |  |
| `smallscaleint-2d-hd-zombie-city-tileset` | 2D HD Zombie City Tileset | 2026-11-02 | 12,723 | https://smallscaleint.itch.io/zombie-city-hd-isometric-tileset (docs only) | **no** | 0 | — / — | No `collection.card.json`, no `cards/`; came as .rar a day later (version 2026-11-02). Rights are in pack.json only. |
| `smallscaleint-2d-hd-zombie-individual-sprites` | 2D HD Zombie individual sprites | 2026-11-01 | 64,950 | not recorded | yes | 46 | smallscaleint / modern-zombie |  |
| `smallscaleint-2d-hd-zombie-interior-tiles` | 2D HD Zombie interior tiles | 2026-11-01 | 2,192 | https://smallscaleint.itch.io/zombie-interior-hd-isometric-tileset (docs only) | yes | 513 | smallscaleint / modern-zombie |  |
| `smallscaleint-2d-hd-zombie-pack-1` | 2D HD Zombie pack 1 V1.1 | 2026-11-01 | 1,100 | https://smallscaleint.itch.io/hd-8-directional-top-down-zombie-pack (docs only) | yes | 76 | smallscaleint / modern-zombie |  |
| `smallscaleint-2d-hd-zombie-rural-tileset` | 2D HD Zombie Rural Tileset | 2026-11-01 | 12,907 | https://smallscaleint.itch.io/zombie-rural-hd-isometric-tileset (docs only) | yes | 471 | smallscaleint / modern-zombie |  |
| `smallscaleint-2d-orcs-and-goblins-topdown` | 2D Orcs and Goblins - TopDown - V1.0 | 2026-11-01 | 2,000 | https://smallscaleint.itch.io/top-down-orcs-and-goblins (docs only) | yes | 118 | smallscaleint / fantasy |  |
| `smallscaleint-2d-projectiles-character-pack-1` | SmallScaleInt 2D Projectiles Character Pack 1 | 2026-11-01 | 307 | not recorded | yes | 20 | smallscaleint / fantasy |  |
| `smallscaleint-2d-projectiles-character-pack-2` | SmallScaleInt 2D Projectiles Character Pack 2 | 2026-11-01 | 459 | not recorded | yes | 26 | smallscaleint / fantasy |  |
| `smallscaleint-2d-topdown-archer-character` | 2D TopDown Archer Character | 2026-11-01 | 3,742 | not recorded | yes | 1 | smallscaleint / fantasy |  |
| `smallscaleint-2d-zombie-pack-2-top-down` | 2D Zombie pack 2 - Top down v1.1 | 2026-11-01 | 2,160 | https://smallscaleint.itch.io/top-down-zombie-pack-2 (docs only) | yes | 126 | smallscaleint / modern-zombie |  |
| `smallscaleint-character-creator-fantasy` | Character Creator 2D - Fantasy | 1.0 | 3,937 | https://smallscaleint.itch.io/character-creator-2d-fantasy (recorded in pack.json + License.txt) | yes | 134 | smallscaleint / fantasy | Rights also allow `derive-layout`; redistribution not-allowed; basis `1.0/extracted/License.txt` (verified on store page 2026-11-23). |
| `smallscaleint-character-creator-modern` | smallscaleint-character-creator-modern | 1.0 | 1,834 | https://smallscaleint.itch.io/character-creator-2d-modern (docs only) | collection card only | 0 | — / — | pack.json has no `set`, no `usage_rights`, no source, title = folder id; card rights present, flags missing-preview. |
| `smallscaleint-fantasy-tileset-2d-isometric` | Fantasy tileset - 2D Isometric V1.1 | 2026-11-01 | 2,970 | https://smallscaleint.itch.io/2d-fantasy-tileset (docs only) | yes | 532 | smallscaleint / fantasy |  |
| `smallscaleint-free-character-16-bit-thug-outlined` | FREE Character 16-bit Thug Outlined | 2026-11-01 | 21 | not recorded | yes | 1 | smallscaleint / modern-zombie |  |
| `smallscaleint-free-character-hd-survivor-w-bike` | FREE Character HD Survivor W Bike | 2026-11-01 | 23 | not recorded | yes | 1 | smallscaleint / modern-zombie |  |
| `smallscaleint-knight-demo-character` | Knight Demo character | 2026-11-01 | 72 | not recorded | yes | 3 | smallscaleint / fantasy |  |
| `smallscaleint-projectiles-2d-hd-character-pack-1` | Projectiles - 2D HD Character pack 1 | 2026-11-01 | 150 | not recorded | yes | 10 | smallscaleint / fantasy |  |
| `smallscaleint-projectiles-barbarian-pack-hd` | Projectiles - Barbarian pack HD | 2026-11-01 | 150 | not recorded | yes | 10 | smallscaleint / fantasy |  |
| **Total: 30 folders** | | | **399,482** | | 27 with asset cards | 3,034 | | |

All collection cards are `status: draft` and all but Character Creator Fantasy carry the flag `missing-preview`. Index facts are from `assets-local/index/cards.index.json` (built 2026-11-29T18:27Z): 3,065 SSI cards, all with `set: smallscaleint`, plus the `smallscaleint-generated` set (3 agent-made tiles in `assets-local/sets/smallscaleint-generated/`).

## Counts by category: distinct variations / files

| Pack | Trees | Bushes/foliage | Grass | Plants/flowers | Rocks | Ground+transitions | Water | Buildings | Props | Characters | Effects | Other |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `2d-hd-zombie-rural-tileset` | 18 / 74 | 91 / 364 | 5 / 20 | 5 / 20 | 13 / 52 | 51 / 204 | 13 / 52 | 193 / 775 | 69 / 287 | 6 / 10,680 | 6 / 196 | 6 / 183 |
| `2d-hd-zombie-city-tileset` | 1 / 4 | 58 / 232 | 7 / 28 | — | — | 18 / 72 | — | 114 / 456 | 49 / 240 | 6 / 11,400 | 14 / 108 | 1 / 183 |
| `2d-hd-zombie-interior-tiles` | — | — | — | — | — | 40 / 160 | — | 211 / 844 | 243 / 972 | 6 / 106 | 7 / 77 | 12 / 33 |
| `fantasy-tileset-2d-isometric` | 15 / 54 | 39 / 156 | 18 / 72 | 10 / 40 | 14 / 56 | 85 / 340 | 13 / 208 | 171 / 710 | 121 / 598 | 7 / 168 | 38 / 492 | 17 / 76 |
| `2d-desert-fantasy-tileset` | 15 / 54 | 44 / 176 | 21 / 84 | 13 / 52 | 25 / 100 | 94 / 376 | 24 / 252 | 272 / 1,114 | 131 / 638 | 18 / 420 | 31 / 496 | 17 / 165 |
| `2d-animals-mega-pack-1` | — | — | — | — | — | — | — | — | — | 55 / 66,840 | — | 1 / 1,114 |
| `2d-character-knight` | — | — | — | — | — | — | — | — | — | 1 / 29 | — | 1 / 58 |
| `2d-character-pack-1` | — | — | — | — | — | — | — | — | — | 9 / 32,312 | — | 1 / 534 |
| `2d-character-pack-2` | — | — | — | — | — | — | — | — | — | 9 / 32,072 | — | 1 / 534 |
| `2d-demons-topdown-assetpack` | — | — | — | — | — | — | — | — | — | 34 / 744 | — | 1 / 2,232 |
| `2d-dinosaurs-pack-1` | — | — | — | — | — | — | — | — | — | 21 / 27,360 | — | 1 / 456 |
| `2d-hd-barbarian-pack-1` | — | — | — | — | — | — | — | — | — | 9 / 33,736 | — | 1 / 556 |
| `2d-hd-character-knight` | — | — | — | — | — | — | — | — | — | 1 / 29 | — | — |
| `2d-hd-character-pack-1` | — | — | — | — | — | — | — | — | — | 9 / 32,768 | — | 1 / 534 |
| `2d-hd-enemy-pack-1` | — | — | — | — | — | — | — | — | — | 13 / 17,280 | — | 1 / 288 |
| `2d-hd-undead-pack-1` | — | — | — | — | — | — | — | — | — | 9 / 33,824 | — | 1 / 558 |
| `2d-hd-zombie-individual-sprites` | — | — | — | — | — | — | — | — | — | 36 / 64,800 | 10 / 150 | — |
| `2d-hd-zombie-pack-1` | — | — | — | — | — | — | — | — | — | 36 / 540 | 2 / 10 | 1 / 550 |
| `2d-orcs-and-goblins-topdown` | — | — | — | — | — | — | — | — | — | 31 / 624 | — | 1 / 1,376 |
| `2d-projectiles-character-pack-1` | — | — | — | — | — | — | — | — | — | — | 20 / 307 | — |
| `2d-projectiles-character-pack-2` | — | — | — | — | — | — | — | — | — | — | 26 / 459 | — |
| `2d-topdown-archer-character` | — | — | — | — | — | — | — | — | — | 1 / 3,742 | — | — |
| `2d-zombie-pack-2-top-down` | — | — | — | — | — | — | — | — | — | 42 / 1,440 | — | 1 / 720 |
| `character-creator-fantasy` | — | — | — | — | — | — | — | — | — | 133 / 3,912 | — | 3 / 25 |
| `character-creator-modern` | — | — | — | — | — | — | — | — | — | 89 / 1,695 | — | 1 / 139 |
| `free-character-16-bit-thug-outlined` | — | — | — | — | — | — | — | — | — | 1 / 21 | — | — |
| `free-character-hd-survivor-w-bike` | — | — | — | — | — | — | — | — | — | 1 / 23 | — | — |
| `knight-demo-character` | — | — | — | — | — | — | — | — | — | 3 / 72 | — | — |
| `projectiles-2d-hd-character-pack-1` | — | — | — | — | — | — | — | — | — | — | 10 / 150 | — |
| `projectiles-barbarian-pack-hd` | — | — | — | — | — | — | — | — | — | — | 10 / 150 | — |
| **Set total** | **49 / 186** | **232 / 928** | **51 / 204** | **28 / 112** | **52 / 208** | **288 / 1,152** | **50 / 512** | **961 / 3,899** | **613 / 2,735** | **586 / 376,637** | **174 / 2,595** | **70 / 10,314** |

Reading the totals:
- Fantasy and Desert share the same 467 piece names; Desert is a re-coloured re-draw of all of them plus 153 new ones (only 12 of 1,876 same-named files are byte-identical; `overlap.py`). So their trees/rocks/ground are two palettes of mostly the same shapes, not twice the shapes. No other pair of packs shares any tile bytes.
- Character "variations" count subjects: 55 animals, 21 dinosaurs, 36+36+42 zombies (three packs, partly the same zombies as sheets vs frames), 34 demons, 31 orcs/goblins, 9 each in the five character packs, 13 enemies, plus the two layered character creators (133 and 89 layers/examples).

## The five environment packs, family by family

Vendor family → what it shows (from my contact sheets) → distinct pieces. Each piece has 4 facings unless noted.

### Zombie Rural HD — `smallscaleint-2d-hd-zombie-rural-tileset/2026-11-01/extracted/Isometric Tiles/` (457 pieces, 1,838 files)

| Family | Pieces | What it is | Category |
|---|---:|---|---|
| Tree A | 12 | conifers: pines, spruces, firs, 3 bare/dead, 1 stump (A12) | trees |
| Tree B | 3 | autumn orange trees (2 broadleaf, 1 fir) | trees |
| Tree C | 3 | red-leaf trees (2 broadleaf, 1 fir) | trees |
| Flora A | 18 | small ground plants: grass tufts (1, 2, 15–17), flowering/leafy plants incl. a blue-flower bush and a pumpkin (8, 9, 11, 12, 18), small weeds/shrubs (3–7, 10), 2 large fallen-leaf scatters (19, 20) | grass 5, plants 5, foliage 8 |
| Flora B | 19 | green ground-cover / creeper overlays: full tile, edges, corners, thin trails, pieces that hang over a ledge (12–15) and climb a corner (16–19) | foliage |
| Flora D | 22 | green ivy for wall faces: full, partial, hanging strands, diagonal (stair) pieces | foliage |
| Flora E | 19 | Flora B shapes in autumn orange | foliage |
| Flora G | 23 | Flora D shapes in autumn orange | foliage |
| Cliff A | 10 | stone-faced earth cliff / ledge blocks: straight faces, corners, sloped and ramp pieces | rocks |
| Ground A | 16 | A1 dirt; A2 water; A3–A14 water-to-dirt shore transitions and islets; A15–A16 dirt with ruts | ground 3, water 13 |
| Ground B | 14 | asphalt, 12 asphalt-to-dirt broken-edge transitions, 1 road marking | ground |
| Ground C | 4 | dark rubble / scorched ground | ground |
| Ground D | 5 | wooden plank floors, broken variants | ground |
| Ground E | 10 | dirt with subtle grass/mud blends (soft transitions) | ground |
| Ground F | 5 | concrete slab overlays, broken | ground |
| Ground G | 10 | grass tile and grass-to-dirt transitions | ground |
| Wall A–E | 131 | building walls (26/25/27/26/27) | buildings |
| Roof A–E | 59 | roofs (19/8/7/3/22) | buildings |
| Silo, WaterTower, Windmill | 3 | farm landmarks (each with a shadow sprite) | buildings |
| Object | 44 | props: barrels, crates, benches, hay, tyres piles, signs, tools, a banner; 3 are rocks/rubble (12, 14, 15) | props 41, rocks 3 |
| Car | 10 | wrecked vehicles | props |
| Fence A, Fence B | 11 | wooden fences/gates (6), concrete-and-wire fences (5) | props |
| Boat, Bridge | 6 | 3 boats, 3 bridge pieces | props |
| ShadowTile A | 5 | shadow overlays | other |

Outside the tiles: 5 RuralZombie characters + Survivor 2 (10,680 frames), animated CampFire (15 frames), 5 blood effects + gunfire, 178 packed sheets.

Not found in this folder by name: stairs or a separate "ramp" family (the sloped pieces are inside Cliff A), flowers as their own family (they are inside Flora A). I did not compare against the store page images.

### Zombie City HD — `smallscaleint-2d-hd-zombie-city-tileset/2026-11-02/extracted/Isometric Tiles/` (251 pieces, 1,004 files) — NOT CARDED

| Family | Pieces | What it is | Category |
|---|---:|---|---|
| Tree A | 1 | one broadleaf tree | trees |
| Flora A | 7 | tiny weeds / grass tufts | grass |
| Flora B, Flora E | 22 | ground creeper overlays, dark green (11) and red (11) | foliage |
| Flora D, Flora G | 18 | wall ivy, green (9) and red (9) | foliage |
| Flora C, Flora F | 18 | wall panels overgrown with vines, green (9) and red (9) | foliage |
| Ground A–E | 18 | paving stones 7, asphalt + road markings 8, checker, dark soil, planks | ground |
| Splat | 8 | blood splats and graffiti decals | effects |
| Object, Car, Fence A, StreetLamp | 45 | street props 28, cars 12, fences 3, lamps 2 | props |
| Wall A–D, WallDetail, WallHalf, WallSurface, Roof, Pillar, Ramp, Stairs | 114 | city buildings; Ramp A 3, Stairs A 3 | buildings |

Outside the tiles: 5 CityZombie characters + Survivor (11,400 frames), 4 animated props (fire barrel, 3 chests), blood effects.

### Zombie Interior HD — `smallscaleint-2d-hd-zombie-interior-tiles/2026-11-01/extracted/Tiles/` (~505 pieces, 2,009 files)

No nature. Floors (Ground A–G) 40; walls, 13 wallpaper families, doors, windows, stairs 211; furniture and fittings (beds, couches, kitchen, hospital, factory, store, shelves, debris …) 243; 6 character sheets; 5 blood effects.

### Fantasy tileset — `smallscaleint-fantasy-tileset-2d-isometric/2026-11-01/extracted/Environment/` (467 pieces, 1,876 files)

| Family | Pieces | What it is | Category |
|---|---:|---|---|
| Tree A | 4 | 3 round broadleaf trees, 1 stump | trees |
| Tree C | 1 | autumn tree | trees |
| Tree D | 3 | pines | trees |
| Tree E | 5 | 2 bare dead trees, 3 fallen logs (2 mossy) | trees |
| Tree, TreeTrunkBroken | 2 | single sprites (1 facing each) | trees |
| Tree B | 5 | 1 round bush, 4 hedge pieces | foliage |
| Flora A | 7 | light-green creeper ground overlays | foliage |
| Flora B | 6 | tall dark-green grass/fern clumps | foliage |
| WallFlora A | 14 | ivy for wall faces | foliage |
| Ground A | 23 | A1 dirt; A2–A9 grass tile and thinning grass scatter; A10–A12 creeper; A14–A17 dirt-to-sand transitions; A18–A21 dark bush patches; A22–A24 white flower patches | ground 5, grass 8, foliage 7, plants 3 |
| Ground J | 10 | yellow/dry grass tile and scatter | grass |
| Misc E | 11 | 4 hay bales; 7 wheat / dry-grass field pieces | props 4, plants 7 |
| Stone A | 22 | 8 boulders (grey, brown, black, ore, gold), 3 crystal rocks, 3 rubble walls; 5 gravestones/pillars and 3 stone wells | rocks 14, props 8 |
| Ground B, C | 12 | rocky dirt 6, two-tone dirt transitions 6 | ground |
| Ground D, H | 15 | stone blocks 4, flagstone floor and broken edges 11 | ground |
| Ground E | 15 | cobble path overlays: full, edges, sparse pebbles | ground |
| Ground F | 6 | plank floors, 2 pits | ground |
| Ground G | 22 | elevation pieces: 5 dirt ramps, 2 grass slope overlays, 4 cobble ramps, 11 rock cliff faces/corners | ground |
| Ground I | 10 | dirt with worn path transitions | ground |
| Wall A–G, Roof A–G, Door A/C | 169 | walls 104, roofs 57, doors/gates 8 | buildings |
| Chest A/B, Misc A–D, FirePlace, Torch | 98 | chests 6, pots/barrels 9, Misc B 60 (carts, stalls, tents, shop signs, boats, towers, well), statues/anvil/cannon/cages 14, banners 5, fireplace, torches | props |
| Shadow, BLACK TILE, TilePreview | 15 | helpers | other |

Outside the tiles: 13 animated water-ripple tiles, 2 animated windmills, 17 destruction animations, 14 spell effects, 11 animated props (barrels, fires, portal, torch), 7 characters, clouds and god-ray sprites in `Other/`. There is no static water tile in this pack (the Desert pack has Ground W).

### Desert Fantasy tileset — `smallscaleint-2d-desert-fantasy-tileset/2026-11-01/extracted/Environment/Sprites/` (620 pieces, 2,488 files)

Every Fantasy family again in a desert palette (teal creeper, orange grass, red hedges and ivy, sandstone walls), plus:

| Extra family | Pieces | What it is | Category |
|---|---:|---|---|
| Tree A (re-drawn) | 4 | palms | trees |
| Tree C, D (re-drawn) | 4 | cypress 1, cacti 3 | trees |
| Tree E | 6 | 2 small green trees, 1 bush, 2 logs, 1 dead sapling | trees 5, foliage 1 |
| Flora C | 6 | 3 green grass tufts, 3 small leafy plants | grass 3, plants 3 |
| Ground A22–A24 | 3 | red flower patches (white in Fantasy); A25–A26 sand patches | plants / ground |
| Ground J | 13 | green grass tile + scatter (8), yellow (2), 3 branching root/vine pieces | grass 10, foliage 3 |
| Ground K | 7 | cracks, craters, sand pits | ground |
| Ground W | 9 | water tile and 8 sand-to-water shore transitions | water |
| Foam A | 2 | water foam / ripple overlays | water |
| Stone A23–A24 | 2 | statue, obelisk | props |
| Stone B | 11 | sandstone rock formations, cairn, dune shapes | rocks |
| Wall H–K, extra Wall C/G pieces, Door C7–C10, HalfWall | 101 | extra sandstone buildings | buildings |
| Misc B/D extras | 8 | more stalls and banners | props |

Outside the tiles: same animations as Fantasy plus 11 animated equipment layers (axe, sword, shield, chest, head, legs, mount, slash).

## Catalogue and index state

| State | Packs |
|---|---|
| In `catalog.json` (629 packs total) | all 30 |
| In cards index with asset cards | 27 |
| Collection card only, 0 asset cards, no set/world | `smallscaleint-character-creator-modern` (1,834 files: 89 layers/examples) |
| **Not in cards index at all** (no `collection.card.json`, no `cards/`; catalogue shows `asset_cards: 0`, `card: null`) | `smallscaleint-2d-hd-zombie-city-tileset` (251 tile pieces incl. 58 foliage, 18 ground, 6 characters) and `smallscaleint-2d-dinosaurs-pack-1` (21 dinosaurs) |
| On disk but not unpacked | `inbox/quarantine/20261129-230512-sprites-1BiGbkP7/files/Sprites/2D Fantasy Dungeon v1.0.zip` |
| Tagged into the set | 27 packs at card level (`describe.set: smallscaleint`); pack.json `set: smallscaleint` on 29 (all but creator-modern). City and Dinosaurs have the pack.json tag only, which the cards index does not read |

Tile card coverage where cards exist is complete: Rural 459 tile cards for 457 pieces, Interior 502, Fantasy 511, Desert 663. The gap is description, not coverage:

- `status: measured` on all 2,135 SSI tile cards; `describe` = `{style_family, set, world}` only. No subject, tags, biome, material, colour, or "what it is".
- `sprite.tile.layer` is `decor` for 2,045 and empty for 90; no card says ground, wall, roof or overlay, and `autotile` is `none`.
- `world` is `modern-zombie` for Rural/City/Interior, so a fantasy game filtering by world would skip the Rural trees, ivy, cliffs and ground blends even though they are theme-neutral.
- Search evidence (run 2026-11-29 from the core checkout, `gm assets search <word> --set smallscaleint`, default limit): bush 0, flower 0, rock 0, plant 0, foliage 0; grass 4 (explosion animations only); tree 10, flora 10, ground 10 (all Desert, then Fantasy by alphabet); cliff 10 (Rural Cliff A, the only family whose vendor name is a real word for it); water 10 (water buffalo + ripple animations). Outputs saved in `~/.cache/ogm-ssi-audit/search-*.txt`.

## What I could not determine

- Whether our Rural zip is the store's current version, or what the store page shows that we lack (`05-store-compare.md`).
- Exact category of every small piece: Flora A / Object / Misc pieces were judged at thumbnail size.
- Why City and Dinosaurs were never carded: the only evidence is that both arrived as `.rar` and were added 2026-11-02, a day after the card build for the other packs (2026-11-01/02 00:18 PST). I found no ticket or log about it and did not search GitHub.
- Store URLs for 11 packs (single-character packs, projectiles packs, zombie individual sprites): none recorded anywhere I searched.


## Verification

Independent re-check, 2026-11-29 ~23:20Z. Counts re-derived from disk with my own script (`~/.cache/ogm-ssi-audit/verify/v1.py`, walk + PIL + md5), `cards.index.json` (built 2026-11-29T18:27Z), `catalog.json`, and fresh `gm assets search` runs. Read-only; nothing uploaded.

| # | Claim | Verdict | What I measured |
|---|---|---|---|
| 1 | Zombie Rural is on disk | confirmed | pack.json title, source file, added date as stated; 12,907 files on disk; `du` 442M; `Isometric Tiles/` 1,838 PNG. 462 names after removing the facing suffix: 457 pieces + 5 `ShadowTile A` (452 pieces have 4 files, 5 have 5 incl. a shadow, 5 have 1). |
| 2 | Rural nature variety: 18 trees, 91 foliage, 51 ground, 13 water/shore, 10 cliff | confirmed | Family counts match exactly (Tree A/B/C 12/3/3; Flora A/B/D/E/G 18/19/22/19/23; Cliff A 10; Ground A–G 16/14/4/5/10/5/10 = 64). Contact sheet viewed: categories read as described. The 18 trees include 3 bare trees and 1 stump; half of the 91 foliage pieces are autumn recolours of the green ones (Flora E = B, Flora G = D). |
| 3 | 30 folders, 399,482 files, 15 GB, 5 environment packs | confirmed | 30 folders, all with `vendor: smallscaleint`, no SSI pack under another name. pack.json sum 399,480; on disk 399,482 (the 2 extra are in creator-fantasy). `du` 15G. 376,637 character frames is the audit's own classification total (matches `classified.json`; not recounted by me). |
| 4 | Set totals by category | confirmed as arithmetic, approximate as stated | Every column sums to the stated total. The split is the auditor's visual mapping. The totals overstate distinct looks: Fantasy and Desert are counted separately (see 5), and "characters 586" includes 222 Character Creator layers. |
| 5 | Fantasy and Desert are the same shapes in two palettes | corrected | 1,876 shared file names, 12 byte-identical, Desert adds 153 pieces: all confirmed. "No other pair shares tile bytes" is wrong by one file: `BLACK TILE.png` is identical in Interior, Fantasy and Desert. No effect on the conclusion. |
| 6 | Two art styles under one tag | confirmed | Rural/City/Interior tiles are 128×256 (about 8 % of Rural, the trees and landmarks, are 256×512); Fantasy/Desert are 256×256. Rendered vs flat-shaded look confirmed on the contact sheets. Every tile card has `set: smallscaleint`, `style_family: isometric-2d`. |
| 7 | City tileset and Dinosaurs are not in the cards index | confirmed | No `collection.card.json` or `cards/` in either folder; catalogue `card: null`, `asset_cards: 0`; no index input or collection key for either. Both `.rar`, version 2026-11-02. City: 251 pieces (Flora B–G 58, Ground 18), 5 CityZombie + Survivor. Dinosaurs: 21. |
| 8 | Character Creator Modern is half-registered | confirmed | pack.json has only id, vendor, title (= folder id), license, versions; no set, rights or source. Collection card exists (rights present, describe has only a description), no `cards/` folder, 1,834 files. |
| 9 | Tile cards have no subject description | confirmed | 2,135 pack tile cards (Desert 663, Fantasy 511, Interior 502, Rural 459), all `measured`, describe keys exactly `set, style_family, world`; layer `decor` 2,045, empty 90; autotile `none`. Re-ran the searches: bush, flower, rock, plant, foliage 0; grass 4 (2 Desert + 2 Fantasy explosion sequences). Also 0 for `pine` and `ivy`. |
| 10 | Default results hide Rural behind Desert | confirmed, with a limit | At the default 10 rows: tree = 8 Desert + 2 Fantasy, flora and ground = 10 Desert, cliff = 10 Rural. With `--limit 200`, `tree` returns 60 rows: 21 Desert, 20 Fantasy, 19 Rural. So Rural trees are reachable, but only by an agent that raises the limit and already knows the vendor word. |
| 11 | Rural/City/Interior are tagged `modern-zombie`, which would exclude them from a fantasy filter | corrected (now tested) | Tag confirmed on the Rural and Interior cards (City has no cards, so it has no tag). There is no world filter flag in `gm assets search`, but `describe.world` is a matched text field and every query word must match (`packages/asset-cards/src/search.ts`, `scoreFields`). Tested: `gm assets search fantasy tree --set smallscaleint --limit 200` returns 41 rows, 0 from Rural. |
| 12 | New pack 2D Fantasy Dungeon v1.0 arrived, not unpacked | corrected | Zip present, 234,451,985 bytes, queued 2026-11-29T23:05Z (`inbox/queue.jsonl` revision 8), not in `packs/`. 4,739 is zip entries including 185 folders: 4,554 files. The per-folder numbers also counted folders; files are Ground 761, Walls 1,168, Objects 840, Stairs 228, Doors 220 (also Roofs 192, Wall Details 156, Bridges 72, Foundations and Abyss 52). Licence text as described: no AI clause either way. |
| 13 | Rights consistent, store URLs not | confirmed | 30/30 same licence id; 29/30 pack.json carry `usage_rights` (inside `versions.<current>`), uses as stated, creator-fantasy adds `derive-layout`; creator-modern has rights on its card only. Only creator-fantasy has `source.official`. |
| 14 | Set id is `smallscaleint` | confirmed | pack.json, card `describe.set`, and the `--set` help all say `smallscaleint`. `smallscaleint-isometric` appears only in the memory note (and this notes file); not in the core checkout, Open-Games or any card. 29 pack.json carry the set. |

### Missed by the audit

- **The 3 AI-generated tiles are in the same set.** The `smallscaleint-generated` cards carry `describe.set: smallscaleint`, so `--set smallscaleint` returns them next to pack originals unless `--exclude-ai-generated` is passed. (This is why a raw index count gives 2,138 tile cards and 2,048 `decor`.)
- **Every search costs 33–40 s.** Each `gm assets search` took that long on this host (189 MB index, load ~36). Eleven one-word probes took about seven minutes, which discourages the broad browsing that would surface variety.
- **The world tag is live, not hypothetical.** Any query that includes "fantasy" drops all 961 Rural and Interior tile cards (459 + 502; row 11).
- **The usable Rural palette is smaller than 457 suggests for a fantasy game.** 190 of the pieces are Wall/Roof families of modern farm buildings and 10 are cars; the theme-neutral nature and terrain pieces are about 193 (18 trees, 101 flora, 10 cliff, 64 ground/water), and 42 of the flora are autumn recolours.
- **Tile sizes differ between the two styles** (128×256 vs 256×256), so mixing Rural pieces into a Fantasy-tile scene needs a scale decision, not only a style one. The audit states the sizes but not this consequence.
- **Not checked by me either:** per-category piece splits inside mixed families (Flora A, Object, Misc, Stone A), store-page comparison, and why City and Dinosaurs were skipped at card build.
