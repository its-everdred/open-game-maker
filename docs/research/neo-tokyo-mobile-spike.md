# Neo Tokyo on mobile: feasibility spike (#1372)

Status: **not started — blocked at source-asset intake.** No scene, numbers or verdict yet.

## Why it is blocked

- The Leartes Neo Tokyo pack (map `/Game/NeoTokyo/Maps/L_MainLevel`) and the UE source-mesh exporter exist only on
  the NUC (`<nuc-host>`).
- The ticket was moved to the PC lane while the NUC was down. The PC has no copy of the pack, no Unreal install and no
  exporter (full-disk search, 2026-12-02).
- The PC cannot reach the NUC: the tailnet SSH policy refuses the PC's user.
- Leartes is NoAI, so a generated or placeholder stand-in is not an option.

## To unblock (one of)

1. Run this ticket on the NUC lane, where the pack and exporter are local (recommended).
2. Allow the PC to SSH to the NUC in the tailnet policy.

## Plan once unblocked

1. Export one street from `L_MainLevel` with the source-mesh exporter (memory-capped heavy slice).
2. Rebuild it in a minimal private three.js scene with a movable camera, no gameplay.
3. Measure load time, download size, draw calls, triangles, FPS and memory under throttled mobile emulation (real
   phone as a post-deploy check).
4. Try KTX2 textures, decimation, merged draws and baked lighting; report runs well / runs after X / not viable, with
   a phone-portrait clip.
