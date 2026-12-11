# External game adapter (`@gm/sdk/external`)

`bootExternalGame` connects an existing browser game's lifecycle and input to the OGM SDK. It exports the
`ExternalGameAdapter`, `ExternalGameContext`, `ExternalGameOptions`, `ExternalInput`, and `ExternalGamepadBinding`
types. An external game keeps its source and build in its own repository.

The adapter publishes an empty editor surface and does not implement saves, snapshots, replay restoration, multiplayer,
or named scenarios. Its optional simulation-state probe supports pause conformance checks.

The game integration and verification instructions live in the
[external adapter guide](../../skills/gm-input/references/external-game-adapter.md), routed through `gm-core` and
`gm-input`.
