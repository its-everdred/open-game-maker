# Editor arena integration

A game can opt into the Arena panel by declaring `arena.enemies` on its `arena` editor panel. Each enemy has a unique `id`, a `label`, and optional game-defined `data`. Implement `GameInstance.screenToWorld` to project a normalized frame point to the game's editable surface; returning `null` rejects the point. Implement `GameInstance.editorArena` to receive the current authored layout. Each placement carries its ID, enemy ID, projected three-dimensional position, and the palette entry's opaque data. Validate game-specific data in the game.

The host sends `edit` after placement or removal, `play` before routing controls to the game, `reset` after returning to edit mode, and `close` when leaving the Arena panel. The game should show the supplied layout in edit, begin combat from it on play, and restore it on reset; it owns all combat and enemy logic. The host retains the layout for the editor session, independent of mutations made by the running test. Closing the panel retains the authored layout for reopening; changing the game or reloading its frame starts a new session.

`editorArena` runs synchronously. Load any assets it needs in advance and complete each update before returning.
