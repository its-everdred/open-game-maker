# Player-owned game data foundations

Some engines need files supplied by the player. The owned-data APIs provide a device-local store, compatibility
checks, and a read-only Emscripten mount helper. They do not import or publish an engine or its original files. There
is not yet a player-facing import or deletion screen, an authorized external-game adapter, or a private data channel;
these APIs are not a complete playable feature.

A game's optional `ownedData` manifest declaration describes a pack ID, title, supported input kinds, required marker
paths, optional SHA-256 edition markers, and an intended mount. It contains metadata, not file bytes. The declaration
is **not an access grant**: games control their own manifests. A future host must approve the exact game, build and pack
before any file is handed over. Do not authorize preview code, an arbitrary matching manifest, or another game on the
same origin. Use the runtime `ownedDataSchema` as well as the emitted JSON Schema: normalized-name uniqueness, edition
ID uniqueness, and relationships between markers and edition hashes require cross-field validation.

The web app's `createOwnedDataStore` stores files under the app origin, keyed by the signed-in account and pack. It
requires OPFS and Web Locks, checks the account and session throughout asynchronous operations, and uses local records
for the player's own-copy statement, edition, file sizes, import time and storage-persistence result. List and delete
operations are scoped to the current account. A failed replacement retains the previous pack; old committed revisions
are retained until deletion so that files already handed to a running game remain readable. This uses extra device
storage. Incomplete staged revisions are reclaimed on a later store access when the current record is intact.
The list identifies damaged metadata or a missing revision by pack ID without hiding other packs. Missing files are
detected when a pack is opened; a damaged pack can be deleted before a fresh import.
Persistence is best-effort and browser eviction requires a fresh import. The account separation is enforced by
app code, not a cryptographic boundary against another script or a person with access to the same browser profile.

`validateOwnedData` checks selected files and folders before storage, strips one selected top-level folder when needed,
checks required marker paths and, when declared, identifies an edition by hashing bounded marker files. This is a
compatibility check, not proof of ownership. ZIP extraction and a file-picker UI are not implemented. No original game
bytes are included in fixtures, source, builds or server requests by these APIs.

In an Emscripten worker with WORKERFS linked and exported, an adapter can use `ownedData.mountOwnedData` from `@gm/sdk`
with the explicit WORKERFS backend and Blob files. Before starting the engine, create the save roots and mount the pack:
the helper creates missing mount parents, resolves symlinks in the parents and save roots, rejects overlap, and creates a
new mountpoint. It returns an unmount function. WORKERFS is read-only, but an adapter must
independently restrict its save exports to known save paths and exclude the data mount from saves, rooms, logs, reports,
captures and builds. Code allowed to read a pack can still copy or transmit it, so only a reviewed and authorized
engine/build can be trusted with it. A read-only mount alone does not enforce that policy.

**Do not send files to a game frame with the existing bridge.** Opaque sandboxed frames cannot prove their document's
identity to that bridge: the same window reference can point to a replacement document after a navigation or redirect.
Published `/g/` frames also share one origin. Before this feature can be enabled, a future integration needs a
host-verified binding between the connected document and the approved build, plus tests for navigation and redirects.
It also needs a player-facing import/delete flow, a compatible adapter, and a save/export audit. These items remain on
#1389; the browser/WASM runtime work is tracked in #1385.

The store and mount helper do not establish licence rights, verify purchases, enable cross-device copies, or resolve the
separate DevilutionX commercial-use restriction.
