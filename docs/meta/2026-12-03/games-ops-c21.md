# Games-ops lane, cycle 21 (23:38Z–00:52Z)

## og#1393: partial core bumps (Executor decision applied)
The rule: a bump moves the root gm CLI pin, and with it the root lockfile importer, only when the gm CLI's own
dependency closure changed between the root's pin and the new core. Otherwise the root stays put, and only the games
whose own pins moved are affected.

- **open-games PR #1399** (`exec/1393-partial-bump`):
  - `scripts/core-affected.mjs` prints a last line, `moved|kept\t.`, for the root CLI. It uses the same closure test
    as the games, applied to the root's `@ogm/gm-cli` pin.
  - `scripts/bump-core.sh` rewrites root `package.json` only on `moved\t.`. `vendor/core.json` is still always
    written, because auto-update uses it as "what is pinned".
  - Tests cover both outcomes. The test fails against the old bump-core.sh and is now in the CI test step.
  - README updated.
- **Host-only (executor dir, .bak copies):**
  - `og-affected-games.ts` (`.bak-20261203T-pre1393root`): `vendor/core.json` is no longer shared. Lockfile
    `packages`/`snapshots` count as shared only when an existing entry changed, not when one was dropped: a set's
    entries drop when its last game moves.
  - `auto-update.sh` (`.bak-20261203T-pre1393body`):
    - It keeps bump-core output in `~/.cache/ogm-bump-tmp/bump-core.out`.
    - The tarball integrity check covers only tarballs the lockfile resolves or a manifest names. Before, every
      tarball in the set had to be in the lock, which a partial bump never satisfies.
    - It writes the PR body from the new `executor/bump-pr-body.sh`. On create it uses `--body-file`; on an already
      open bump PR it PATCHes the body through the REST API.
- **Dry run** (nothing pushed):
  - Setup: core clone at the current pin 719be06d67c0, plus commit da2b9c036 touching only
    `packages/pack-adapters/kaykit`. The set was repacked from 719be06d67c0 with versions renamed, so there was no
    core build at load 116.
  - Run: bump-core.sh from PR #1399, as unit `ogm-1393-dry` in ogm-heavy.slice.
  - bump-core printed `moved blobs`, `kept` for the other four games, and `kept .`.
  - Changed files: `games/blobs/package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` (overrides added),
    `vendor/core.json` and the new set. Root `package.json` was untouched.
  - The auto-update integrity check passed for the 4 resolved tarballs and skipped 11.
  - New selector: `0 blobs`. Old selector on the same commit: `1` with all five games.
  - PR body:
    > Moved to da2b9c036e2f: blobs / Kept on their own pins: dusk-helm, goblin-cellar, house-of-loki, restorebound /
    > Root gm CLI: kept on 719be06d67c0 (its closure did not change), so only the moved games are tested and published.
- Current core main (8dc8a4f14) against the current pins still moves all five games and the root, because the
  `packages/sdk` README changed. The next real bump will be a full one.
- Dry-run leftovers in `~/.cache/og-1393-dry` (core clone and instance worktree). Not deleted (no-delete rule).

## Fleet
- 23:47Z: AGENTS 5/6, envelope at the cap of 6 (not held), so no `set max-agents` was needed. At 23:42:40Z status showed
  "dispatch cycle stalled … at :ci_poll" again. PSI sampled=376s ago is the same stale-sample symptom seen for PC-Aiur.
- og#1157 dispatched at 23:43:42Z (its after_create hook was running).
- og#1236's PR #1372 is non-draft. host-steps batched it with #1399 in `og-merge-batch-20261203T235504Z` (main
  cb1f6bbf7).
- The batch ended with `exit=0 og-batch` at 00:25Z:
  - #1372 and #1399 merged (main 9c0b31b1).
  - Blobs published: build_01M8Z8FFXN631D001FVWRQE4E4, `exit=0 og-publish blobs`.
  - og#1236 is closed.
  - GitHub shows #1372 merged at 23:55:45Z, before the batch's CI ran. Unexplained; the batch's head check passed.
- og#1157 is running (agent:in-progress).
- og#1393: commented with the result and closed as completed.

## Side task: health HOST-FAULT "loading-layer" (coordinator ask, 00:20Z)
- **Not the fixture's missing routes.** The 404s (`analytics/events`, `telemetry/client-events`, `/play`, `/published`,
  `me/commands`, …) appear in every capture since `play.spec.ts` last changed, clean ones included. 1236-auto/4226493f
  (12:50Z) has 119 of them and no stuck still. In the app both calls are fire-and-forget: `void postAnalyticsEvent(...).catch`
  and `track()`'s batched flush. Neither can hold `.game-loading-layer`.
- **The pattern:**
  - Stuck stills are always the first viewport test (play-390x844), once also the second. The other viewports in the
    same run boot fine.
  - The stuck still shows the load bar about 95 % full, on runs at load ~85–100.
  - The 3 stuck runs are 1253/33a4ecaa (08:53Z), 1369/4005ae23/both (13:47Z) and 1369/0c696160/blocks (15:11Z). The
    other 9 runs in 24 h are clean.
  - This is a cold first load under host load, past the load-scaled first-frame wait.
- **What I did:** no stub routes (they would not change the cause) and no re-capture (load ~95; the clean 1236 run
  already shows that the 404s are harmless).
- **What still fires:** the audit keeps firing on these pre-existing runs until they leave its 24 h window (15:11Z on 12-04).
- **Suggested fix (not done):** a warm-up load before the first viewport in `play.spec.ts`, or one reload-and-rewait
  of a stuck first still.
