# Fixed step, pools and warm-up: code

## Fixed step with render interpolation

The SDK runtime owns the loop: `FixedClock` steps at `STEP_MS` (1000/60) and the live loop clamps each real frame to
50 ms, so at most three steps run per frame. Simulation goes in `onStep`, drawing in `onFrame`.

```ts
import { STEP_MS } from '@gm/sdk/core';

type Body = { prevX: number; prevY: number; x: number; y: number; sprite: { setPosition(x: number, y: number): void } };

runtime.onStep((dt, frames) => {
  for (const b of bodies) { b.prevX = b.x; b.prevY = b.y; }   // first, every step
  simulate(dt, frames);                                       // rules, movement, hit-stop ticks
});

runtime.onFrame(() => {
  const alpha = (runtime.clock.elapsedMs % STEP_MS) / STEP_MS; // 0..1 through the current step
  for (const b of bodies) b.sprite.setPosition(b.prevX + (b.x - b.prevX) * alpha, b.prevY + (b.y - b.prevY) * alpha);
  camera.follow(interpolated(player, alpha));
});

function teleport(b: Body, x: number, y: number) { b.x = b.prevX = x; b.y = b.prevY = y; } // never slide across
```

Blobs (Open-Games `games/blobs/src/main.ts`, `alpha()`) computes the same alpha. Rotation interpolates on the short
arc (or slerp in 3D). Hit-stop pauses the step for the frozen actors only, counted in ticks (gm-game-feel), and the
render keeps drawing at the frozen positions. Detail on step size and tunnelling: `vendor/gamedev/physics-tuning`,
`references/timestep-and-ccd.md`.

## Pools with hard caps

```ts
export class Pool<T> {
  private readonly free: T[] = [];
  readonly live: T[] = [];
  constructor(private readonly make: () => T, private readonly reset: (item: T) => void,
              readonly cap: number, private readonly recycleOldest: boolean) {
    for (let i = 0; i < cap; i += 1) this.free.push(make());   // allocate while loading, never in play
  }
  acquire(): T | undefined {
    let item = this.free.pop();
    if (!item && this.recycleOldest) item = this.live.shift(); // cosmetic: the oldest makes room
    if (!item) return undefined;                               // gameplay: refuse past the cap
    this.reset(item);
    this.live.push(item);
    return item;
  }
  release(item: T): void {
    const i = this.live.indexOf(item);
    if (i >= 0) { this.live[i] = this.live[this.live.length - 1]!; this.live.pop(); this.free.push(item); }
  }
}
```

- Debris, sparks, damage numbers: `recycleOldest = true`. Shots that can hit: `false`, and a `gm test` that fires past
  the cap proves the refusal is graceful.
- Phaser: a `Group` with `maxSize` and `get()` / `killAndHide()` is the same pool; sprites in one atlas batch into one
  draw. three.js: one `InstancedMesh` per mesh with `count` set to the live total and unused instances scaled to zero
  (the pattern `Fx3d` uses).
- Release on leaving the screen or the end of life, never by `destroy()`.
- Expose `live.length` per pool from the instance's `probes()` so tests and the frame-time report can read it.

## Warm-up on the title or loading screen

Queue each first-use cost as a task and run tasks until about 6 ms of the frame is spent, so the title keeps moving:

```ts
const tasks: Array<() => unknown | Promise<unknown>> = [];
async function warm(budgetMs = 6) {
  while (tasks.length) {
    const start = performance.now();
    while (tasks.length && performance.now() - start < budgetMs) await tasks.shift()!();
    await new Promise(requestAnimationFrame);
  }
}
```

| First-use cost | Warm it with |
|---|---|
| three.js shader programs | add every material variant (skinned, morphs, transparent, each light and shadow set) to the scene with the production lights, then `await renderer.compileAsync(scene, camera)`; hidden objects are skipped, so compile before hiding |
| three.js textures | `renderer.initTexture(texture)` per texture |
| Phaser shaders and filters | render one frame with every filter, light and pipeline the game uses, on objects inside the camera at near-zero alpha (`alpha = 0` objects are skipped) |
| Phaser textures | draw one frame of each atlas the same way, then hide them |
| sounds | decode every effect sound during load (Phaser's loader decodes; for raw WebAudio `decodeAudioData`); audio unlock on the first tap is gm-audio's |
| video | load muted, `play()` to the first frame, `pause()`; keep the element |
| Effekseer | `vfx.load` every effect, then `play` each once off camera and `stop()` it |
| pixelfx | `renderEffect` each effect and seed during load, never on first use |
| outfits, gear layers, palette swaps | build and draw each combination the first scene can show once, off screen |
| first fight, first boss | run each enemy's attack effect once off screen |

`KHR_parallel_shader_compile` makes `compileAsync` truly async where the browser has it (Safari does); without it
the work still moves to the loading screen, which is the point. Prove the warm-up with the frame-time probe on a
scenario that starts with the first hit.

## Sources

- Glenn Fiedler, "Fix Your Timestep!": https://gafferongames.com/post/fix_your_timestep/
- three.js `WebGLRenderer.compileAsync`: https://threejs.org/docs/pages/WebGLRenderer.html
- Phaser `maxAliveParticles` vs `maxParticles`: https://docs.phaser.io/api-documentation/class/gameobjects-particles-particleemitter
