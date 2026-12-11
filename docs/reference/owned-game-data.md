# Player-owned game data foundations

Some engines need files supplied by the player. The owned-data APIs provide a device-local store, compatibility
checks, and a separate channel to a trusted game document. They do not import or publish an engine or its original
files. There is not yet a player-facing import or deletion screen or an authorized external-game adapter; these APIs
are not a complete playable feature.

A game's optional `ownedData` manifest declaration describes a pack ID, title, supported input kinds, required marker
paths, optional SHA-256 edition markers, and an intended mount. It contains metadata, not file bytes. The declaration
is **not an access grant**: games control their own manifests. A host must approve the exact game, build and pack before
any file is handed over. Do not authorize preview code, an arbitrary matching manifest, or another game on the same
origin.

The web app's `createOwnedDataStore` stores files under the app origin, keyed by the signed-in account and pack. It
requires OPFS and Web Locks, checks the account and session throughout asynchronous operations, and uses local records
for the player's own-copy statement, edition, file sizes, import time and storage-persistence result. List and delete
operations are scoped to the current account. A failed replacement retains the previous pack; old committed revisions
are retained until deletion so that files already handed to a running game remain readable. This uses extra device
storage. Persistence is best-effort and browser eviction requires a fresh import. The account separation is enforced by
app code, not a cryptographic boundary against another script or a person with access to the same browser profile.

`validateOwnedData` checks selected files and folders before storage, strips one selected top-level folder when needed,
checks required marker paths and, when declared, identifies an edition by hashing bounded marker files. This is a
compatibility check, not proof of ownership. ZIP extraction and a file-picker UI are not implemented. No original game
bytes are included in fixtures, source, builds or server requests by these APIs.

A future approved adapter can use `handoffOwnedData` from `@gm/host` and the `ownedData` namespace from `@gm/sdk`:

1. Pin an approved exact game/build/pack in host-controlled policy and bind the operation to the current account and
   session epoch. Abort it on sign-out, session change, frame disposal or navigation. Retrieve only that account's pack.
2. Use an opaque sandboxed game frame. Published `/g/` frames share a games origin and are not eligible. Wait for its
   first load and `frame.bridge.whenConnected`; pass `frame.initialDocumentLoaded` to the handoff and pass its
   `sendOwnedDataPort` method as `openPort`. Bind the method to the bridge. The channel is transferred over the
   existing document-bound bridge; a `window.postMessage` to the iframe is not equivalent.
3. Register `onOwnedDataPort` in SDK `boot` before the engine mounts and pass the received port to
   `ownedData.receiveOwnedDataPort`. In an Emscripten worker with WORKERFS linked, mount the resulting Blob files with
   `ownedData.mountOwnedData` at a new data-only path and unmount on disposal. WORKERFS is read-only; the helper rejects
   overlapping declared save paths.
4. Independently restrict the adapter's save exports to known save paths, exclude the data mount and avoid including
   its files in rooms, logs, reports, captures or builds. Code allowed to read a pack can still copy or transmit it, so
   only a reviewed and authorized engine/build can be trusted with it. A read-only mount alone does not enforce that
   policy. Audit the engine's network and save behavior before enabling it.

The current data channel and store are infrastructure for that integration. They do not establish licence rights,
verify purchases, enable cross-device copies, or resolve the separate DevilutionX commercial-use restriction.
