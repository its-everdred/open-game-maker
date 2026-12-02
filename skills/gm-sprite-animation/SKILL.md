---
name: gm-sprite-animation
description: Animate and layer sprite-sheet actors with explicit frame timing and brief hit-stop.
---

# Sprite animation

The SmallScaleInt and LimeZu `createSpriteActor` adapters share `SpriteActor` from `@gm/sdk/phaser`. `sync` selects
position, action and facing; `update(ticks)` advances fixed-step frames. Pass one positive `durationsTicks` value per
frame in the adapter's action or role map to override its FPS-derived timing. Call `freeze(ms)` for hit-stop and
`advanceFreeze(deltaMs)` once per rendered frame so the pause expires in wall-clock time. One-shot actions stay on the
final frame.

Use `layeredSprite(base, ...gear)` to create a Phaser container with the body first and equipment in draw order.
Keep the base sprite's animation as the timing source; gear layers should use the same frame progression.

Before shipping a new sheet, run `gm sprite check <sheet.png> --rows N --cols N`. Add `--palette <file>` when the art has
a declared palette. Inspect the generated review image and JSON reports; the command reports checks but does not replace
looking at the animation at game scale.
