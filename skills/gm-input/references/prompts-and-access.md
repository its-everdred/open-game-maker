# Prompts and input access

The host draws every control and owns devices; the game owns its action names, its control sets and the words and
icons it shows in its own HUD. Layout of prompts on screen (bottom centre, clear of the control corners) is gm-ui-hud's.

## Control sets and icons

- Each `inputs.controls` set lists at most five buttons in display order; each button names its `action`, an `icon`
  from the contract's shared set, a spoken `label` and `tap` or `hold`. Put the most-used action first: the host draws it
  largest (64 px; the rest 44 px). `inputs.touchGroups` splits gameplay buttons between the left and right edges.
- Pick the icon that means the action (`attack`, `block`, `roll`, `jump`, `use`, `talk`, `cast`, `potion`, `map`,
  `inventory`, `confirm`, `back`, `swap`, `rotate-cw`, `hard-drop` ...). When none fits, use `action` and file a core
  ticket for a new shared icon; never draw one in the game.
- Switch sets by context, not by screen only: `host.controls?.set({ layout: 'talk' })` near an NPC, back to
  `'gameplay'` when the context ends. A set change sends `cancelPending`; release held state on it.

## Prompts in the game's HUD

Kevin's rule is icons, never letters, for controller buttons, and games never draw the controller.
`host.controls?.glyph(action)` returns `{ icon, svg }`: the icon the host overlay draws for that action in the current
control set (an action in no set gets the icon guessed from its name). The SVG strokes in `currentColor` at 100% of
its box. Show it beside the action's words; without `host.controls`, show the words alone.

- DOM: `iconBox.innerHTML = glyph.svg` in a sized element whose `color` sets the stroke.
- Canvas: an image ignores `currentColor`, so set it first:
  `img.src = 'data:image/svg+xml,' + encodeURIComponent(glyph.svg.replace('<svg ', '<svg color="#fff" '))`, then
  `ctx.drawImage(img, x, y, 32, 32)` once it loads.

- Word prompts by intent: the verb and the object ("Open chest", "Talk") with the action's glyph. Never a key name, a
  face-button letter, or a drawn picture of a pad button; `gm check controls` fails on "Press E to open" or "Hold X"
  anywhere in source (comments too): reword it.
- Never show a device-specific glyph set the game draws itself (an Xbox A, a PlayStation cross): the player's device and
  bindings are the host's, and a remap would make it lie.
- Show a prompt only while it applies (contextual layer), at most one at a time, and keep it inside the safe insets.
- Ask for the glyph again after `host.controls.set`: a set can give the same action a different icon.

## Remapping and keys

- Keyboard: declare the whole code-to-action map in the manifest's `controlBindings`, the same map passed to
  `runtime.attachInput`; the host's controls menu sends `keyboardBindings` and the runtime applies them. Escape is the
  host's. List other runtime hotkeys in `controlReservedKeys`.
- Mouse: `pointer.buttons` in the `runtime.attachInput` mapping; touch never triggers them.

## Handheld input

In `gm.manifest.json`, map declared actions to physical positions with `portable.pad`, for example
`{ "jump": "south", "dodge": "r1" }`. These assignments take priority over rig and fallback mappings. The default
button order is `south`, `west`, `east`, `north`, `l1`, `r1`, `l2`, `r2`, `select`, assigned in declaration order.
The left stick action also reads the D-pad unless the game gives the D-pad its own action. Explicitly assign `select`
when a game action needs that button. Select can serve as host Back when enabled and left unbound. Leave `start` and
the dedicated Menu/Home button to the host. Let the active profile decide menu Confirm and Back and use the host's
glyphs. Run the portable check for the intended profile to catch unreachable actions.

## Handheld text entry

Declare the kinds the game requests in `portable.text`. Await the host's optional `textEntry` API for `initials`,
`name` or `code` so the active profile can offer a text entry surface reachable by pad. Declare the maximum length
and pass `charset` or `initial` when the form needs them. Keep the current screen and value when the player cancels.
On profiles without the `host.textEntry` capability, keep the flow usable without a required text prompt.

```ts
const code = await host.textEntry?.open({ kind: 'code', maxLength: 6 });
if (code == null) return;
await joinRoom(code);
```

## Forgiveness windows

Buffer, coyote and other feel windows (frame counts and sources) are gm-game-feel's `references/controls-feel.md`;
deadzone and menu repeat ranges are the [action-map card](cards/action-map.md). Keep every window in `src/tunables.ts`.

## Access

- Holds: a `hold` button that lasts longer than about 0.5 s gets a tap-to-toggle `gameOptions` toggle (`holdToggle`).
- No mashing as the only way through; a mash prompt accepts holding as well.
- No simultaneous presses of more than two buttons on touch; chords map to one declared button.
- Timing-critical inputs offer a slower game speed or wider window in `gameOptions` when the scope allows assists.
- Every screen works with only a pad, only a keyboard, and only touch (the three-device default in SKILL.md).

## Check

`gm check controls`, then the gm-qa `phone-touch.json` and `laptop-keys.json` journeys. For a prompt, capture it with
`gm look shell` on a phone viewport and a desktop viewport and confirm it carries no key or letter.
