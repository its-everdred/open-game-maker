# Freeciv local-worker bridge (experimental)

`@gm/sdk/shim-freeciv` prepares the local worker transport for the Freeciv WASM port investigated in
[#1387](../research/2026-12-10-civ-viability-1387.md). It does not include or install a game, and Freeciv is not yet a
supported OGM game. Kevin's play impressions and the first-game choice are not recorded. The supported-games catalog
must remain empty until an integration has the required evidence.

## Pinned port and host responsibilities

The bridge targets the `wasmgame/freeciv.diff` in `wasmga-me/freeciv-wasm` at
`a71651063b3df0e9df0faaa3c6c1b28e3c1a6b46`, against Freeciv `R3_2_6` at
`2c4304c742aa81f1d73a5d604ed83237d57804a1`. It does not fetch, build or stage that source or its assets. A game fork
must pin and build the port, supply and verify its own data and corresponding source, retain all required notices,
and resolve the menu music's provenance before distributing it (or omit it). Review GPL compatibility for the actual
combined distribution. Do not ship a public build based on this helper alone.

The game frame creates a build-controlled `server-worker.js` in the context required by the real OGM CSP. Before
loading the client script, it installs `bridge.hooks` on the client Emscripten `Module`. `files()` supplies fresh,
trusted, unpacked files for each worker start; the bridge copies and transfers them within `maxFilesBytes`, so a worker
cannot detach the caller's buffers. The caller owns client-side hydration and the port's `--file` restore wiring. Do
not expose this as an arbitrary archive upload or treat the byte limit as an archive-expansion limit.

The bridge waits for the worker's `listening` message before connecting a matching port with a `MessageChannel`.
`wgStopServer` terminates the worker and closes client-side ports; `dispose()` also prevents another start. A host must
dispose the bridge when its frame closes or startup fails, including timeouts. It must handle worker errors and must
not assume this helper detects a missing first frame or an unresponsive worker.

`onSave` receives a copy of a nonempty save up to `maxSaveBytes`. A snapshot request sends the port's `snapshot`
message, but its `snapshotted` acknowledgement can arrive without any save when no game is running. Only a subsequent
`saved` callback carries bytes. This bridge does not bind those bytes to an OGM account, persist them, guarantee the
latest turn was saved, or implement restore. Use a validated save contract and avoid presenting stale bytes as a
successful checkpoint.

The port's `Module.wgHeld` holds the client frame loop; it does **not** stop an AI turn already running in the server
worker. This bridge does not implement host pause, audio, controls, resizing, game lifecycle, save persistence, or
first-frame detection. An overlay or client hold is not a true pause. Do not declare those capabilities until they
are implemented and verified against the running game.

## Verification before support

On an approved game host, build the exact source and data with reviewed licences, launch a standalone editable fork in
the actual OGM frame and CSP, and record the real first frame. Play meaningful turns and test input, audio, resize,
background/resume, worker termination, saves, restore and a second clean start. Verify that host pause also stops an
active AI turn and audio. Exercise corrupt and oversized saves, interrupted snapshots and account isolation. Test
desktop and the advertised device/control combinations. Run the import, edit, preview, publish and rollback flow, and
retain the evidence before adding a supported catalog entry. These are outstanding host checks, not results of the
synthetic unit tests.
