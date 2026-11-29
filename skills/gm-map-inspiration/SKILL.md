---
name: gm-map-inspiration
description: Load for every map, level, dungeon, room network, or terrain build. Chooses layout inspiration agent-side, derives a new graph, and renders it only with the game's chosen visual set.
---

# Map inspiration

Map-source selection is agent-only. Never ask the creator to choose a map source, map pack or tileset. The creator may
choose player-facing consequences such as biome, landmarks, density, route shape, scale, and how exploration feels.
Translate those answers into search facts yourself.

## Read first

- The game spec's biome, features, scale, world structure, progression, spawn, goal, and accessibility needs.
- `gm.lock.json` for the game's chosen style family and set. That choice owns the rendered tileset.
- The relevant set adapter and the game-owned design files that define maps or levels.

## Choose a layout

1. Search **all inspiration collections** with `gm maps search --maps`, narrowing by biome, feature, scale, grid, room
   count, loops, secrets, and flow. Never filter map inspiration by the game's style family, set, pack, or vendor.
   Text queries use the locally cached CLIP model when its map-tagging Python environment is installed; a warning means
   results use text ranking only. Rebuild the map index after updating cards or analysis.
2. Compare the returned layout facts against play needs. A result with a thumbnail may be viewed locally for inspiration;
   keep source images private. Kevin’s licensed maps may be shown to Kevin on private review surfaces. Choose the source
   yourself; do not expose ids, packs, or paths to the creator, or publish source previews.
3. Use `--json` to identify rows with `from: "spec"` and a non-null `layout_id`, then retrieve the validated graph with
   `gm maps info <map-id> --json`. Vision-only results can lack a graph. Do not copy or ship the source image.
4. Derive a game-owned layout: resize, mirror, reorder, combine, or omit rooms and routes as the game needs. Inspiration
   supplies topology, not content or art. Check that the result is meaningfully adapted rather than traced.

## Render with the chosen visual set

Search compatible render material with `gm maps search --tilesets --type <style-set>` plus the derived map's biome,
features, and grid. If the exact set has no row, use the selected style family's adapter or variant workflow; do not use
the inspiration source's art and do not ask the creator to pick a different tileset. Escalate an unreachable required
set to the Executor as an asset blocker.

Use the set adapter for tiles, props, collision, terrain, and dimensions. A layout from a tabletop dungeon may become a
3D dungeon, a platform route, or a top-down room graph; only its abstract spatial relationships carry over.

## Natural environment default

Apply [natural environments](https://github.com/its-everdred/open-game-maker/blob/main/preferences/natural-environments.json) to every setting. Use the made smooth-transition
ground tiles for ground, grass and paths, blending their boundaries. For SmallScaleInt use the registered dual-grid 16 terrain sheets
(core #1204) with `TerrainMap` / `renderTerrain` in `@gm/pack-smallscaleint`; see its README and the Dusk Helm
`src/features/terrain/ground.ts` integration for terrain ordering and seam closure. Match the forest-path scene's detail: dress paths
with lush foliage and bushes. For wooded edges, scatter varied tree species at the playable edge and thicken them into a
dense, irregular barrier; fill all visible off-map space with mixed dense clusters and sparser scatter. Collision still
keeps players inside the map. Avoid straight tree lines. Place stones as natural clusters and scatter, not square grids.
Search other tilesets for better stones, then other installed packs; if using 3D rocks in pixel art, apply the pixel shader.
Keep the chosen visual style and rights requirements.

## First-map gate

The scaffold's **first map** is not done until a test build generates it from a selected inspiration graph and the
chosen visual set. In the game-owned design record the source layout id, every transformation, and the tileset card id.
Do not record an image path or copy an inspiration file.

Before handoff:

- Verify spawn-to-goal reachability, every required room and landmark, all connection endpoints, and any promised loop,
  secret, lock, or alternate route.
- Run the game's `gm build`, `gm test`, and `gm run` gates and inspect the generated first map through gm-verify.
- Confirm the build manifest contains only assets allowed in-game and no inspiration image or source-map file.
