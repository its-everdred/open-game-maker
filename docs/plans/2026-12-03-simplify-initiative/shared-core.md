# Shared, versioned core: removing core-update churn from Open-Games

Kevin's 2026-12-02 handoff, section 11 (P1, simplify initiative). Owner: OGM Claude. Written 2026-12-03 ~05:00Z.
Evidence: open-games `origin/main` a940f184, core `origin/main` on the same date, the Executor folder
`~/.aiur/repo/its-everdred/open-game-maker-2000/executor/` (outside git; cited as `executor/<file>:<line>`).

## Summary

- Games already bundle core at build time: each published build is self-contained, which makes it a known-good version.
  The churn comes from three host rules, not from the bundling: (1) every core commit triggers a bump of the single
  shared pin, (2) one workspace-wide pin forces every game onto that bump, and (3) the merge/publish scripts treat any
  `vendor/` or lockfile change as a change to every game.
- Baseline (2026-11-19 → 12-03, 14 days): 110 of 424 merged PRs were core bumps (26%, ~8 a day). 55% of them
  changed nothing a game bundles. A bump run was in flight for 190 of the 341 wall-clock hours, and bump-driven
  publishes succeeded 59% of the time.
- Design: keep build-time bundling. Each game pins its own immutable core version set inside open-games (proven
  on pnpm 10.33). A core change reaches a game only when that game asks for it, and only that game rebuilds and
  republishes. The host keeps a compatibility window for the wire protocol and manifest. The host-served runtime
  (core #1849 plan) is deferred until this is measured.
- Filed: open-games #1364 (per-game pins), core #1873 (bump on request only), core #1874 (select games by the
  core they resolve; blocked by #1364).

## 1. How games consume core today (verified)

| Channel | What | Where (file:line) | Coupling |
|---|---|---|---|
| Bundled runtime | `@gm/sdk` subpaths, `@ogm/contracts`, `@gm/pack-kaykit`, `@gm/pack-smallscaleint` (and `@ogm/iframe-bridge` through the SDK) are installed from tarballs and bundled into each game's `dist` by Vite | `games/<g>/package.json` (e.g. `games/blobs/package.json:20` `"@gm/sdk": "file:../../vendor/core/gm-sdk.tgz"`) | Build-time. A published build doesn't change when core changes until the game is rebuilt. |
| One shared pin | `vendor/core.json` pins one core sha. `vendor/core/*.tgz` holds 15 packed packages, all version `0.0.0`. `pnpm-workspace.yaml:9-24` `overrides` map every core *name* to that one tarball, so every game and every transitive core dependency resolves to the same copy | open-games `vendor/core.json`, `pnpm-workspace.yaml`, `scripts/vendor-core.mjs` (ROOTS line 35), `scripts/bump-core.sh` | No game can be on a different core. |
| Build tooling | `@gm/sdk/vite` plugin (manifest, design, credits), `@gm/sdk/test` helpers, TypeScript types, root devDependency `@ogm/gm-cli` | `package.json` (root), game `vite.config`/tests | Build-time. This is where #1351 broke: test fakes and sprite types no longer matched the SDK interfaces. |
| CLI used by workers and publish | The *host's* latest `gm`, not the vendored one: `executor/gm-latest-shim.sh` points each workspace's `node_modules/.bin/gm` at `~/ogm-stack`. `executor/og-publish.sh:20` runs `~/ogm-stack/packages/gm-cli/dist/index.js publish` | as cited | Already "latest core" by design. A manifest valid for the game's pinned contracts can fail the host's newer validation (RestoreBound `ManifestInvalid`, OG #1294). |
| Host ↔ game wire | The app's `packages/host` (iframe and bridge) talks to the game's bundled SDK over `@ogm/contracts/bridge`, `SDK_PROTOCOL = 1` (`packages/contracts/src/bridge.ts:20`). `services/games-host` serves `dist` and injects observer scripts on request | core, deployed by auto-update | Runtime, already decoupled from rebuilds. The host must stay backward compatible with every live build. |
| Host services at publish | API publish checks, rights and the blob store, post-publish QA hook | `gm publish`, core API | Run at host-latest for every game. |
| House of Loki | No `package.json`: `games/house-of-loki/display/` only, so it consumes no vendored package and isn't in CI's game list (`og-local-ci.sh:32`) or `shell-games.tsv` | open-games tree | Its core needs are host-side (OG #1270 `hold:blocked-core`), which reach it through the stack deploy, not a bump. |

What each game imports (counted `from` specifiers on main): Blobs uses contracts (96), sdk/test (23), menu, net, audio,
scenery, assets, three, core, camera and pack-kaykit. Dusk Helm uses contracts (49), sdk/assets (34),
pack-smallscaleint (32), hd2d (18), core, audio, menu, input, camera and vfx. Goblin Cellar and RestoreBound use a
handful each. The #1849 research (`docs/research/2026-12-02-core-runtime-from-host.md`, core main) has the same
inventory.

**Triggers that create a bump or a republish:**
1. `executor/auto-update.sh:96-117` (`bump_open_games`, called every 30 min at `:132`) runs whenever the
   `~/ogm-stack` HEAD differs from the pin. It builds all 15 tarballs, refreshes the lockfile, force-pushes
   `executor/core-bump`, opens or updates the PR and starts `og-merge.sh` on it. *Any* core commit qualifies.
2. `executor/og-local-ci.sh:29-44` treats `vendor/`, `pnpm-lock.yaml`, root `package.json`, `pnpm-workspace.yaml`,
   `tsconfig.base.json` and `packages/` as shared, so it runs typecheck, test and build for every game, serially.
3. `executor/og-merge.sh:22` and `executor/og-batch.sh:141-145` publish every registered game after a shared change,
   through `og-publish-all.sh`. The `publish-skip.txt` stopgap (Dusk Helm; RestoreBound until 12-02) suppresses part of
   that.
4. Publishes serialize on `.og-publish.lock` (`og-publish.sh:9`). Since 12-02, og-merge releases the merge lock before
   publishing (`og-merge.sh:20`), but a bump's 3–4 publishes still queue ahead of game publishes.
5. Separate and not running: core `services/core-bump` (W4-01, core #1596), a second implementation of trigger 1.

## 2. Baseline

**Window:** 2026-11-19 00:00Z → 2026-12-03 05:00Z (14 days, 341 h), except where marked. The numbers are separate
measures and must not be added together. The method is in the appendix; inputs are `gh pr list` (merged PRs), git
history of both repos, `executor/auto-update.log`, `og-merge-<pr>.log`, `og-merge-batch-*.log` and `og-publish-*.log`.

| Measure | Value | How |
|---|---|---|
| Core bumps merged | **110 of 424 merged PRs (26%)**, mean 7.9/day, max 15/day (11-19, 11-29) | `headRefName == executor/core-bump` |
| Bump pushes / og-merge starts | 136 / 136 (26 extra runs of red or superseded bumps) | `auto-update.log` lines |
| Core commits behind those bumps | 481 first-parent commits on core main | `git rev-list --first-parent` |
| Bumps that changed nothing a game bundles | **60 of 109 consecutive pairs (55%)** had no diff in `packages/sdk`, `contracts`, `iframe-bridge` or the two pack adapters. 26 (24%) changed no vendored package at all | `git diff --name-only <pin_n> <pin_n+1> -- <dirs>` in core |
| Bump PR open → merge | median 35 min, p90 113 min, max 34 h | gh timestamps |
| Bump run (CI of every game) | start → merge median 34 min, p90 82 min (includes waiting for the lock) | last `og-merge started for bump PR` before merge → `mergedAt` |
| Bump run incl. publishes | start → last publish median 75 min, p90 135 min | same start → log mtime |
| Merge-lock occupancy | **a bump run was in flight for 190 of 341 h (56%)**. Game batches (from 11-23, when og-batch began) held the lock for 43 h, median 28 min, p90 55 min per batch | union of intervals |
| Merge-lock *wait* per game PR | **not measurable from current logs**: host-steps skips a batch silently while the lock is held and records no "ready" time. Upper bound only: 270 of 314 game PRs had a bump run in flight while they were open (median overlap 190 min) | open→merge overlap with bump intervals |
| Publish success, bump-driven | **198 ok / 135 failed (59%)**: Blobs 68%, Dusk Helm 58%, Goblin Cellar 60%, RestoreBound 48% | `exit=<n> og-publish <slug>` in the final og-merge log of each bump (reruns overwrite the log, so this undercounts attempts) |
| Publish success, game-PR batches | 71 ok / 35 failed (67%), RestoreBound 1/8 | same lines in batch logs (11-23+); og-batch retries on network errors, so these count attempts |
| Publishes suppressed by the stopgap | Dusk Helm 24, RestoreBound 23 | `publish skipped (publish-skip.txt)` |
| Game build vs publish time | Vite build step median Blobs 0.6, Dusk Helm 1.0, Goblin Cellar 0.5, RestoreBound 0.2 min. A standalone publish takes a median of 31–33 min for Blobs, Goblin Cellar and RestoreBound (n = 3–9), and 173 min for Dusk Helm (n = 4) | `built in` lines; single-run `og-publish-*.log` birth → mtime |

Reading: compiling a game is cheap, but publishing it costs ~30 min of serialized publish time (fresh worktree,
assets, checks, QA hook). That cost recurs for every game on every bump, and half the bumps changed nothing the games
contain. The retrospective's figure (28% over 30 days, `games.md` §5) covers a different window and is consistent.

**Gaps to close for the "after" comparison** (folded into the tickets below): builds record no core version
(`builds.sdk_version` is `*` for every build in the API DB), and no PR-ready timestamp exists for lock wait.

## 3. Interfaces and their stability

Churn over the same 14 days (core merges touching each path):

| Interface | Merges touching it | Verdict |
|---|---|---|
| `@ogm/iframe-bridge` | 0 | stable |
| `@gm/pack-kaykit` / `@gm/pack-smallscaleint` adapters | 0 / 10 | stable / moderate |
| Bridge wire `contracts/bridge` | 13, `SDK_PROTOCOL` still 1 | additive changes. The host must keep accepting old builds; that's the real global-break risk, and it exists with or without vendoring |
| Manifest schema `contracts/game` | 15 | churning; validated at publish by host-latest `gm` (the RestoreBound #1294 failure) |
| SDK JS API (`sdk/hd2d` 17, `sdk/core` 16, `assets` 6, `audio` 3, …) | 43 for the whole package | not versioned. Interface changes break game code at the next rebuild (#1351: `GmAudio`, timed `SpriteActor`) |
| App/API contracts in the same `@ogm/contracts` package (review-rounds, decision-inventory, card, commands, energy, chat, jobs…) | 7, 7, 7, 5, 4, 3, 3… | irrelevant to games, but every change moves the games' pin |
| `gm-cli` (vendored but not used: workers and publish use host-latest) | 135 | the biggest source of no-op bumps |

## 4. Design

**Principle:** a game builds against an explicitly chosen, immutable core set. Its published build carries that
code, the host keeps a compatibility window for the few runtime interfaces it shares with live builds, and nothing
moves a game's core except a change to that game.

1. **Versioned core sets in open-games (build-time, no registry needed).** `vendor/core/<sha12>/` holds one
   immutable set per core commit, with packages versioned `<v>-core.<sha12>` (core's existing `packages/core-release`
   scheme) and internal dependencies pinned exactly. Overrides in `pnpm-workspace.yaml` are keyed by version, so sets
   coexist. Each `games/<g>/package.json` names its set. Verified with pnpm 10.33 and two fake sets: each game resolved
   its own set, and moving one game's pin changed only that game's lockfile importer plus the added/removed package
   entries. Publishing to npm (CP-01, core #490/#545; needs Kevin's npm org) can replace the in-repo sets later
   without changing this model.
2. **Upgrades are per game and on request.** `scripts/core-use.sh <game> <sha>` gives a one-game PR. The game's own
   ticket does it when it needs a core feature. A held game (Dusk Helm) stays where it is: no rebuild, no publish.
   Until per-game pins land, the shared bump runs only on an explicit request (#1873).
3. **CI and publish follow what a game resolves**, not paths. Lockfile importers plus the game's own files decide the
   game set. Adding a vendor set or an override key is not a shared change (#1874). This retires `publish-skip.txt`.
4. **Known-good versions and rollback.**
   - A game's known-good version is its pin plus its live release; the API keeps releases with
     `restores_release_id`.
   - Rollback is reverting the pin PR, or restoring the previous release, which needs no rebuild.
   - Retention: keep every set that a pin or a retained release references. Deleting a set needs Kevin's OK.
   - Builds record their core set (fixes `sdk_version = *`).
5. **Compatibility window on the host side.** This is the only place a global break remains.
   - Host app, games-host and publish validation accept every bridge protocol and manifest schema version that a
     pinned set or a live build uses (N and N-1 at least).
   - Core CI runs the contract fixtures of the oldest pinned set.
   - Publish validates a game's manifest against its pinned contracts version, not host-latest.
6. **Less coupling where it's cheap.**
   - Split the app/API contracts out of the game-facing `@ogm/contracts`, so app churn never touches a game's set.
   - Drop the vendored `@ogm/gm-cli`, since workers and publish already use host-latest.
7. **Deferred: host-served runtime** (core #1849 plan, R1–R11, `docs/research/hosted-game-runtime/`).
   - It adds patch delivery without a rebuild.
   - It costs integrity, CSP and offline work and a new global-update path.
   - Re-evaluate once 1–3 are measured. If per-game pins remove the churn, R1–R11 stays parked.

**What this is not:** no uncontrolled global update. A core release reaches no game until that game's PR moves its pin
and passes its own CI. The host-side window (point 5) is the explicit, tested exception.

## 5. Problem-to-ticket plan

| # | Ticket | Layer | Problem → evidence | Smallest change | Mechanism removed | Measure |
|---|---|---|---|---|---|---|
| SC-1 | **open-games #1364** (filed) | open-games | One pin for all games → 26% of merges are bumps; #1351 blocked every game | Versioned sets + per-game pins + `core-use.sh`; migrate today's pin as set 1 | the single shared override pin | core version per game; with SC-3, games rebuilt per core change |
| SC-2 | **core #1873** (filed) | Executor host step (patch in core `ops/patches`) | Every core commit bumps → 7.9/day, 55% no-op, 190 h in flight | `bump_open_games` runs only on a request file; skips when no vendored package changed | the automatic bump trigger | bumps/day, bump-run hours, bump publish attempts |
| SC-3 | **core #1874** (filed, blocked by #1364) | Executor host step | `vendor/`/lockfile → every game CI and publish; ~30 min publish each | Select games from lockfile importers + own files; one helper for og-local-ci, og-batch, og-merge | blanket rebuild/republish; `publish-skip.txt` | games built/published per core change; publish-lock h/day |
| SC-4 | **core #2074** (filed 12-05) | core (API + gm publish) | `builds.sdk_version` is `*`; no way to say which core a live build runs | Record the core set sha per build; print it in `gm publish`; feed #1591's running ≡ main check | guessing from logs | every live build names its core |
| SC-5 | **core #2075** (filed 12-05) | core (contracts, host, gm publish) | Manifest validated by host-latest → RestoreBound `ManifestInvalid` 4 days (OG #1294) | Validate against the game's pinned contracts; host accepts N and N-1 of bridge and manifest; contract fixtures of the oldest pinned set in core CI | host-latest-only validation | publish failures with a manifest/contract cause → 0 |
| SC-6 | later | core | App/API contracts share `@ogm/contracts` with games | Split game-facing contracts (bridge, game, input, assets, browser) from app contracts | app churn in game sets | share of core releases that touch the game-facing packages |
| SC-7 | **open-games #1459** (filed 12-05) | open-games | Vendored `@ogm/gm-cli` is never used (the shim and publish use host-latest), yet it changed 135 times in 14 days | Remove it from the sets; root `gm` script points at the host CLI the way the shim does | a vendored copy nobody runs | set size, set count |
| SC-8 | **core #2076** (filed 12-05) | Executor/metrics | Lock wait per PR can't be measured | host-steps logs a PR-ready time and a batch start; the metric script (appendix) moves into `scripts/meta/` | log-tail inference | ready → merge-start per game PR |

**Existing work, reconciled:**
- **core #1849** (closed, research done): its plan is the deferred point 7. Its "quick fixes" (release the lock
  before publishing: done 12-02; rebuild only games whose inputs changed: SC-3) are covered here.
- **core #1596** (W4-01, core-bump through `services/core-bump`): **superseded** by SC-1–SC-3. Two implementations
  of a trigger we're removing. Recommend closing it as superseded (left open for the Executor).
- **core #506** (Kevin 2026-11-03: "must always run on the latest core"): superseded by the 12-02 handoff ("explicitly
  selected core … no blanket bumps"). The newer instruction wins.
- **core #490/#545** (npm publishing, CP-01): optional later backend for the sets; not needed now.
- **core #1591** (running ≡ main check): uses SC-4's per-build core record. Its "open-games core pin" item becomes
  "each game's pin".
- **core #1378, #1855, OG #1358** (standalone repos, GBA shim, Loki out): a standalone game pins a core set the same
  way (or an npm version). SC-1 adds no new dependency for them.
- **OG #1360/#1361** (Blobs fake audio, Dusk Helm sprite actors for the next core) and **OG #1351** (red bump): the
  current bump still needs them. Under SC-1, a game takes that interface change only when it moves its pin.

**Order:** SC-2 first, because it is small and stops ~8 bumps a day at once. SC-1 runs in parallel. SC-3 follows
SC-1 and makes per-game pins pay off. SC-4 and SC-5 come next and harden rollback and the host window. Re-measure the
section 2 table 7 days after SC-3 is installed, using the same script and the same definitions.

## 5a. Install status and before/after (shared-core lane, 2026-12-05 13:50Z)

**Host install: all done, nothing pending.** Checked on the live Executor files on 2026-12-05:
- core #1873 (PR #1878, request-only bumps): live in `executor/auto-update.sh` since 2026-12-03 10:09:15Z (`_bump_open_games` returns unless `.core-bump-request` exists; `executor/core-bump-request.sh` beside it). The loop has re-exec'd onto every later edit, last at 2026-12-05 13:23:46Z.
- core #1874 (PR #1888, affected-games selection): live since 2026-12-03 14:15:54Z. `og-local-ci.sh`, `og-batch.sh` and `og-merge.sh` call `executor/og-affected-games.ts`, and `publish-skip.txt` is no longer read.
- core #1850 (web-release gate patch): declined 2026-12-03, superseded by core #1909 (experiment-shared-core.md, install log). Not installed.
- og #1364 / og #1393 (per-game pins, selective `bump-core.sh`): merged.

Command: `scripts/meta/core-bump-metrics.py`, same definitions as §2 and the frozen baseline in experiment-shared-core.md. Every after value is descriptive. The confirmatory read is at T0 + 7 d = 2026-12-10 17:17Z.

| Measure | Before (11-19 → 12-03 05:00Z, 341 h) | After: last 24 h (12-04 13:48Z → 12-05 13:48Z) | After: since T0 (12-03 17:17Z → 12-05 13:48Z, 45 h) | Threshold |
|---|---|---|---|---|
| Bump share of merged open-games PRs | 110 / 424 = 26 % | 3 / 28 = 11 % | 5 / 48 = 10 % | ≤ 10 % |
| Bumps merged per day | 7.7 | 3.0 | 2.7 | ≤ 2 |
| Bump pushes per day | 9.6 (all automatic) | 2 (both requested) | 2.7 (5 pushes, 6 requests consumed, **0 unrequested**) | 0 unrequested in 24 h (#1873): **met** |
| No-op bumps (no vendored change) | 26 of 109 pairs | 0 | 0 of 4 pairs | 0 |
| Hours with a bump run in flight | 190 / 341 h = 56 % | 4 / 24 h = 16 % | 11 / 45 h = 24 % | ≤ 15 % |
| Bump run hours per day | 14.1 | 4 | 5.9 (11 h / 1.85 d) | ≤ 4 |
| Bump run start → last publish | median 75, p90 135 min | median 118, p90 135 min (n = 2) | median 135, p90 149 min (n = 5) | median ≤ 94 min (not met: five publishes per bump, see below) |
| Games built and published per bump | every game | 5 of 5 on all 3 | 5 of 5 on all 5 (#1395, #1415, #1423, #1426, #1437); `selection: 1` (shared) every time | fewer than 5 when a bump affects fewer games (#1874): **not yet observed** |
| Bump publish success | 198 / 333 = 59 % | 15 / 16 = 94 % | 25 / 26 = 96 % | ≥ 59 % |
| Game-PR publish success (guardrail) | 71 / 105 = 68 % | 20 / 22 = 91 % | 31 / 33 = 94 % | ≥ 60 % |
| Game PR open → merge (guardrail) | median 199 min | median 146 min (n = 25) | median 87 min (n = 43) | ≤ 240 min |
| Game PRs with a bump run in flight while open | 270 / 314 | 10 / 25 | 18 / 43 | down |
| Publishes skipped by `publish-skip.txt` | 47 | 0 | 0 | retired |

**Why every bump is still 5 of 5.** Each requested bump moves the root `@ogm/gm-cli` devDependency to the new set, because gm-cli changes in almost every core diff. Every game's `prebuild` runs that root `gm build assets`, so the root importer change is correctly shared and every game builds and publishes. That includes Dusk Helm, which is on hold. Requests also carry no game scope: `core-bump-request.sh <ticket>` moves every game whose closure changed. Filed **open-games #1459** (SC-7: each game resolves `gm` from its own set). Game-scoped requests follow it. Until #1459 lands, #1874's one-game acceptance can't be observed and the start → last-publish time stays above baseline.

**After measurement:** rerun `core-bump-metrics.py --start 2026-12-03T17:17Z --end 2026-12-10T17:17Z` at 2026-12-10 17:17Z (the confirmatory read in experiment-shared-core.md), and read #1874's one-game case from the first `core-use.sh` or partial bump after #1459 merges.

**Interim, 2026-12-05 18:44Z** (same script; since T0 = 49 h, last 24 h in brackets): bump share 10 % (5 %), 2.4
bumps/day (1.0), 0 unrequested pushes, bump run in flight 22 % of hours (7 %), bump start → last publish median 135 min
(101, n 1), 5 of 5 games per bump, bump publish 96 % (83 %), game-PR publish 94 % (88 %), game PR open → merge median
87 min (**181 min**, n 20). The last-24 h slowdown is the game-batch lock (held 15.5 of 24 h; og-batch 160208Z running
since 16:02Z, no open-games merge since 12:14Z), not bumps (5 of 20 PRs overlapped one). Next steps filed: core#2074
(SC-4), core#2075 (SC-5), core#2076 (SC-8). Detail: `docs/meta/2026-12-05/initiative-lane.md` §1.

## 6. Decisions

None needs Kevin now. For the record:
- Ending "always on the latest core" follows his 12-02 handoff.
- Deleting old vendor sets will need his OK when retention matters.
- npm publishing (his org) stays optional.

## Appendix: baseline method (script)

Run read-only from any directory after `gh pr list -R its-everdred/open-games --state merged --search
"merged:>=2026-11-19" --limit 700 --json number,headRefName,createdAt,mergedAt,mergeCommit > prs.json`:

- Bumps = merged PRs with head `executor/core-bump`. A bump's pin is `vendor/core.json` at its merge commit. A pair is
  "no-op for games" when `git diff --name-only` between consecutive pins is empty for the runtime package dirs.
- Bump run interval = the last `og-merge started for bump PR` line in `auto-update.log` before the PR's merge →
  `mergedAt` (CI) or → the PR's og-merge log mtime (with publishes). Occupancy = the union of those intervals.
- Game-batch hold = the batch id timestamp → its log mtime.
- Publish rate = `exit=<n> og-publish <slug>` lines in bump og-merge logs and in batch logs whose mtime falls in the
  window.
- Build time = `built in` lines after `== <game> build`. Standalone publish time = birth → mtime of
  `og-publish-*.log` files holding exactly one exit line.
- Known limits: reruns overwrite a bump's og-merge log (attempts undercounted), and the batch era starts 11-23.
