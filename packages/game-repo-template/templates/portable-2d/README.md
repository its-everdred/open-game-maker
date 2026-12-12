# Latchlight

Guide the courier to each amber relay and pulse to light it. Light all three to send the signal. A shorter route earns more points.

Game Maker supplies the controls, saves, and household scores. The shared rules live in `src/sim/`. The browser entry uses Canvas2D and SDK menus. The Mini entry uses the same rules with the host's restricted Canvas2D surface and the SDK's Canvas menu.

`pnpm dev` opens the Vite preview for quick keyboard or pointer checks. In Game Maker, a controller and the on-screen controls use the same actions. The real host handles stored progress and scores.

## Checks

```sh
pnpm check
pnpm test
pnpm test:profiles
pnpm exec gm export --profile mini --out export/mini
```

The profile run builds an isolated Chromium fixture for the desktop, the Mini browser shim, and Deck. The Mini export is a compact native game bundle. Its game art and sounds are procedural. The export uses the original SVG icon to generate the standard PNG metadata.
