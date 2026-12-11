---
title: Handheld export (Miyoo Mini Flip MVP, Steam Deck and retro handhelds later)
type: feat
date: 2026-12-11
origin: Kevin's request of 2026-12-11 (quoted in requirements.md)
artifact_contract: ce-unified-plan/v1
product_contract_source: research-spike (brainstorm decided headless; requirements.md)
execution: code
---

# Handheld export: plan

ce-plan output for the research spike, written headless (scheduled run, Kevin away). The human-readable design is
[architecture.md](architecture.md); this file is the execution contract that points into it.

## Goal Capsule

- **Objective:** an OGM player exports a mini-profile game to a Miyoo Mini Flip, installs it once, gets every later
  update with at most one button press over Wi-Fi, and sees the device's high scores in OGM.
- **Means:** native OGM Player (C + QuickJS-ng + software Canvas2D subset) packaged as `App/OGM/`; `.ogmpak` builds at
  publish; pairing by claim token; library/update and sync APIs; device input profiles in `@gm/host`; a six-layer
  device-free harness. Decisions D1–D18 in [decisions.md](decisions.md).
- **Authority:** Kevin's request and preferences (`controller-layer`, `controller-icons`, `pixel-integer-scale`,
  `no-backwards-compat`, `owned-assets-private-use`) > this plan > ticket deep dives. The companion
  [portable game standard](portable-game-standard.md) owns game-side contracts.
- **Execution profile:** fleet workers in cloud containers; every ticket verifiable without hardware except HX-14 and the
  HX-40 sign-off (gate `kevin-hardware`).
- **Stop conditions:** HX-14 shows the Player cannot hold 30 fps at 320×240 on the Flip with the reference game → stop
  the E2 lane and raise to Kevin with the measurements (fallback: libretro-only or reduce to 30 Hz logic). A rights
  decision (Q1/Q2) that blocks all candidate games → ship House of Loki (ROM) and the template game only.
- **Tail ownership:** the NUC Executor files tickets after Kevin reads the doc; discoveries follow the discovery policy
  in [build-order.md](build-order.md#discovery-policy).

## Product Contract

### Requirements

R1–R20 in [requirements.md](requirements.md), each labelled decided (Kevin), decided (preference) or proposed default.

### Flows

Export and first install, upgrade over Wi-Fi, scores back into OGM, Steam Deck (later): [architecture.md §3.4–3.7](architecture.md#34-flow-a--export-and-first-install-mvp).

### Acceptance examples

- A parent taps Download → Miyoo Mini Flip on the reference game, unzips to the card, opens Apps → OGM, and plays within
  5 minutes; the device appears in Settings → Devices.
- A new build of the game is published; at the next Player launch on Wi-Fi the library says "1 update", one press
  installs it, the old build stays as rollback.
- A score of 4200 set offline appears on the game's OGM tile after Wi-Fi returns, or after the `OGM/` folder is
  dropped on the Import sheet; dropping it again says "Nothing new".
- On a phone with a Bluetooth pad, the first pad press hides the on-screen controls and they stay hidden; disconnecting
  the pad shows them and pauses.

## Planning Contract

- Key technical decisions: [decisions.md](decisions.md) D1–D18, with rejected alternatives.
- Technical design: [architecture.md §3](architecture.md#3-design); API: [§4](architecture.md#4-api).
- Assumptions (provisional): ≤ 48 MB peak per game and 30 fps at 320×240 on the Flip; Wi-Fi usable from `launch.sh`
  on spruceOS; Chrome Flatpak still maps the Deck pad after the udev override.
- Sequencing: [build-order.md](build-order.md) waves; contracts first (HX-01, PGS-01), runtime and controller lanes in
  parallel, sync lane on the critical path.

## Implementation Units

Each HX ticket in [build-order.json](build-order.json) is one unit (U-ID = ticket id) with goal, owner files,
acceptance, test plan and dependencies; per-ticket research docs are in [tickets/](tickets/).

## Verification Contract

- Per ticket: the commands in its test plan, run in a cloud container.
- Lane gates: `pnpm --filter <pkg> test`; `gm verify profile mini` (PGS-09); `ctest` + `scripts/test-arm.sh` for
  `packages/handheld-runtime`; `scripts/perf-gate.mjs`; `gm export handheld validate`; `gm verify profile mini --runtime`
  parity (HX-39).
- PR rules: AGENTS.md `## Local tests`, `## Review`, `## Related work`.

## Definition of Done

- Global: HX-40 passes its scripted end-to-end run in a container and Kevin's on-device checklist; all MVP tickets
  closed; budgets measured and turned from warnings into gates.
- Per unit: every acceptance box checked with evidence in the PR; no skipped tests; docs/skills updated where the ticket
  names them (game-dev direction lives in `skills/`).
