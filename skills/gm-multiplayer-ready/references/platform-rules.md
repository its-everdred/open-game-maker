# Multiplayer platform rules

- No agent-written game code runs on the server; rooms relay and the seats simulate (Kevin, 2026-11-05).
- Netcode is platform work in the SDK and rooms, never inside one game. Authority modes are pluggable: today
  per-seat and host; host prediction with reconciliation and deterministic rollback belong in the same layer when a
  game needs them (Kevin, 2026-11-05).
- Each seat gets its own view: its own board large, a partner's small, its own camera and HUD; hidden data never
  reaches a seat that should not see it (`view(recipient)` in the skill) (Kevin, 2026-11-05).
- When the owner enters edit mode in a shared session, play pauses for that session; watchers see the changes as
  they happen but cannot edit (spec v0.4, v0.5 decisions).

## Offline handheld play

Treat `multiplayer` as an optional host capability. Hide online modes and room entry when the necessary host
capabilities are absent. Declare the local modes in `portable.offlineModes` and keep each playable from boot through
round end with the network off, including CPU opponents where the game offers them. Use seeded local state and the same
action map as online play. Verify the declared modes with the [portable profile journey](../../gm-core/references/context-docs.md#portable-verification).
