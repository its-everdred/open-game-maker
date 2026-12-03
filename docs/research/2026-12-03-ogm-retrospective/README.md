# OGM + Open-Games retrospective: issues, snags and failure patterns (research spike, 2026-12-03)

Input for a possible rewrite (Rust + TypeScript) of Open Game Maker and its agent fleet. A sibling spike covers aiur's
own development (aiur repo); a later handoff document combines both for a voice conversation about the rewrite.

## Scope (requirements)

| Item | Status |
|---|---|
| Catalogue issues, snags and failure patterns over the life of OGM core and Open-Games, with evidence and cost | decided (Kevin) |
| Public document in this repo; no secrets, private personal details or private decision files | decided (Kevin: "public git document") |
| Purpose: research input for a rewrite, aligned with the Rust + TypeScript goal; no rewrite decision here | decided (Kevin) |
| Three lanes, researched in parallel: operations (`ops.md`), core code and tracker (`core.md`), games and publish pipeline (`games.md`) | proposed default |
| Each pattern: examples with sources, frequency, cost, fixes tried and recurrence, root cause, what a rewrite does differently | proposed default |
| No implementation tickets are cut from this spike until Kevin chooses a rewrite direction | proposed default |
| External reference: Steve Yegge's software-factory lessons (Gas Town, Beads, "Fences, not Sandboxes"); researched in depth by the aiur session | proposed default |

## Synthesis

Three lane documents: [ops.md](ops.md) (Executor, fleet, host, deploys, review loop), [core.md](core.md) (core code
and tracker) and [games.md](games.md) (Open-Games, publishing, QA, assets). Scale over ~6 weeks: 929 core issues and
909 merged core PRs; 525 games issues and 792 merged games PRs.

### Combined top 10 (by cost; estimates labelled in the lane docs)

| # | Pattern | Lanes | Headline cost |
|---|---|---|---|
| 1 | **Ticket state remembered, never reconciled with facts**: finished tickets kept active, holds/parks/gates with no expiry, labels drifting | ops 1–2, core 10, games 2 | ~5,700 ticket-h after final merge; ~4,600 ticket-h ready but undispatched; 160 no-op review bounces; 614 manual `todo` events |
| 2 | **Prod broken or stale while checks passed** (checks on a stand-in path, services shipped out of order) | ops 5, core 1, games 5 | 6+ outages, ~14–16 days of broken prod surface; 53% of post-deploy play checks failed, mostly harness |
| 3 | **Look and UI rework loops** | core 2, games 1 | 442 rework events on 203 core issues; five Blobs visual directions in 25 days |
| 4 | **Review loop latency** (verdict → next round) | ops 3, games 2 | median 2–5 h vs a 15 min target; ~81% of it waiting |
| 5 | **Core vendored into every game; one shared merge/publish lock** | core 3, games 3–4, ops 8 | 28% of games merges were core bumps; ~1.5 h lock per bump; ~1 in 3 publishes failed |
| 6 | **Supervision lives in one chat session** (duties die with compaction) | ops 4 | ~190 h with no audit; 71 relay successors |
| 7 | **Flaky tests, slow CI, load-sensitive timeouts** | core 4, games 10, ops 10 | `ci` 21% failed; median green run 34 min; 58 flake tickets |
| 8 | **Unversioned ops glue edited while it runs; tooling and rule sprawl** | ops 6, 11, 12 | 56 Executor scripts outside git; CLAUDE.md 0.9 KB → 40.9 KB in five weeks; ~45 h of stale code running |
| 9 | **Gates shipped as hard blocks with no dry run** | core 7, ops 2 | 4+ fleet- or prod-wide blocks |
| 10 | **Duplicate layers and contract drift** (bridge, controllers, tokens, saves paths) | core 6, 8 | 3 gamepad readers, 4 bridge layers, 2 token systems; 3 prod 500/404s |

### Root causes under most rows

1. **State is remembered from events, not read from facts.** Labels, done keys, log tails and process lists stand in
   for "is the PR merged / is prod on main / is the worker alive". Nothing reconciles desired against actual state.
2. **Supervision and production glue live outside versioned, tested software**: in one chat session's memory and in
   scripts edited in place.
3. **Coupling by copying**: core vendored into every game, one checkout and lock for everything, services that each
   carry their own copy of a contract.
4. **Checks that are not the real path**: Chromium instead of iPhone Safari, a stub instead of the signed-in app.
5. **Fences without expiry**: every incident added a gate, hold or rule; few were ever removed (compare Steve Yegge's
   factory: 100+ fences cut back to 14 unblocked it; "Fences, not Sandboxes", 2026-08).

### What a rewrite (Rust + TypeScript) should do differently

- **Reconciling loops** in a supervised service: desired state (main sha, ticket intent, published build) compared with
  actual state on a timer, with drift fixed or surfaced. No state that only an event log remembers.
- **One versioned home for ops code**, tested and deployed like product code; no chat-session duties.
- **Core as a runtime the host serves**, games as thin packages against a versioned contract (core #1849), and
  standalone game repos (core #1378); per-game publish with its own lock.
- **One IDL for every contract** (bridge, saves, controls), generated into Rust and TypeScript; the contracts package
  with positive/negative fixtures is the seed.
- **The real-path check is the release gate** from day one (WebKit iPhone, signed-in roles).
- **Gates ship in dry-run first**, each with an owner, an expiry and a measured cost; holds are typed blockers that
  release themselves.
- **Fewer languages and services**: the Python and Elixir islands were where CI skipped and prod went dark.

### Keep

Small PRs and ticket → branch → PR; contracts as data with fixtures; consistency tests that encode a lesson; measured
look gates; host-drawn controls with game-declared layouts; per-game layout and content-addressed assets with rights;
batch merge with bisect and per-game CI; unlimited per-game publishes with an hourly freshness check; scenario deep
links in reviews; the fidelity ladder; non-blocking picks with shipped defaults; systemd units with memory and CPU caps.
