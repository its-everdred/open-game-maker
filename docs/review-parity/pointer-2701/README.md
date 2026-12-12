# Host pointer controls parity

The comparisons use the signed Handheld export at `f79b884c8585428ff416d816a9684581b2c269a6`, canvas `1797068688-cfe1`. Each image shows the artboard, the running host fixture at the same size, and the absolute RGB difference amplified three times. The fixture runs the production host and SDK with the approved scene image as its background. [R6 export](https://github.com/its-everdred/open-game-maker/tree/f79b884c8585428ff416d816a9684581b2c269a6/docs/design/ux-canvas) · [Executor release](https://github.com/its-everdred/open-game-maker/issues/2701#issuecomment-7649430626)

| Artboard | Running state |
| --- | --- |
| [Cursor](Cursor-844x390-parity.png) | Relative touch moves the cursor from its current position. The trackpad trail identifies the touch point. |
| [CursorDrag](CursorDrag-844x390-parity.png) | Drag holds one primary press while the cursor moves. The outline follows the drag bounds, and the Drag button announces its pressed state. |
| [CursorPad](CursorPad-844x390-parity.png) | A claimed pad moves the same cursor and brings up its legend. |
| [CursorPortrait](CursorPortrait-390x844-parity.png) | Click, Right-click, Drag and Zoom use the same accessible controls above the phone safe area. |

At the signed sizes, the cursor, the action buttons and the zoom group match the artboard bounds. The pad legend measures `481.109375×44` at `(16,330)` in both captures. The running picture uses the fixture's working host menu button. Its icon treatment differs from the canvas example.

The browser journey also runs mouse and keyboard input inside a `1000×600` frame and checks touch targets at `820×1180`. The `1180×820` capture shows the wider layout. It uses synthetic gamepad input for the pad journey. The host test records one engine action and catches the duplicate action from a deliberately unsuppressed native reader. [Input scenarios and compatibility](https://github.com/its-everdred/open-game-maker/blob/68f755b91bd024b59a44e5698d6aac5f1b62d6e2/docs/research/2630.md#pointer-control-set-2701)

## Adapter verification

An imported game declares the `tap` layout with `kind: 'pointer'` and its five pointer actions. The SDK checks the `host.pointerControls.v1` capability before mounting pointer-only gameplay. `connectExternalPointer` attaches to the ordered host samples. Its required `disableNativeReaders` hook is supplied by the staged game, and its `receive` callback chooses one DOM event family or the game engine's mouse adapter. The synthetic fixture pairs Escape and Start with the host pause and verifies that neither reaches a native pause reader.

Repeat the journey on an Executor host with a physical pad and a staged imported game with its approved native-reader hook. Verify first entry, a held drag across a layout change, disconnect, and the game's private preview frame before approving a release that requires pointer controls.
