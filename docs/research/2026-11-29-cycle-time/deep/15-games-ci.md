# 15. Open-Games testing and merge pipeline: do games only test their own changes?

2026-11-29. Read-only study, built on [02](../02-where-time-goes.md) cause 9/10 and [notes/02b-host-steps.md](../notes/02b-host-steps.md). Window 2026-11-15 → 11-29 ~19:00Z. No GitHub API calls, no builds or tests run. All numbers come from the 02b CSVs, the executor logs and scripts, the leftover per-step CI logs in `/tmp/og-ci-*.log` (2,035 files, mtimes), and `git log`/`git diff` in `~/games/open-games` and `~/ogm-stack`.

Analysis scripts and CSVs (not committed; regenerate from the logs): `~/.cache/ogm-cycle-time/15/` — `steps.py` (per-game step times), `bumps.py` → `bump-affected.csv` (what each core bump changed), `wait.py` → `stage-a-decomp.csv` (who held the lock while each PR waited), `batch-pr-outcomes.csv` (every PR entry of every batch).

## The short answer

**Normal game PRs already test only their own game** (since 11-20, `executor/og-local-ci.sh` lines 21–45). What still couples the games is not the test selection. It is four shared things:

1. **One merge lock for every game and for the core bump** (`.og-merge.lock`, og-merge.sh:6, og-batch.sh:25).
2. **Publishing runs inside that lock**, one game after another, and each publish rebuilds and retests the game from scratch.
3. **One core pin for all games** (`vendor/core.json`), moved ~8 times a day by a bump that tests and republishes all four games whether or not anything they use changed.
4. **Batches test the union of games in one serial run and bisect by PR number, not by game.**

Measured for worker PRs in the batch era (11-23 → 11-29, n=110): of 559 PR-hours waiting from "ready" to "CI starts", **56 % overlapped a core-bump run holding the lock**, 11 % a run for another game, 5 % a run that included the PR's own game, 28 % nothing (the lock was free and nothing started).

## How it works today (from the scripts)

| Step | File | What it does |
|---|---|---|
| Loop | `executor/host-steps.sh` (2-min sleep, line 234) | lists open PRs, applies the visual gate, launches one `og-batch.sh` if `.og-merge.lock` is free (line 73), then takes app-shell stills serially in the same loop |
| Batch | `og-batch.sh` | holds `.og-merge.lock` for the whole run: merge all PRs onto main in a worktree → one CI run for the union of games → bisect in halves by PR order → merge → **publish each touched game (lines 141–146)** → review asks |
| CI | `og-local-ci.sh` | fresh worktree, `pnpm install --frozen-lockfile`, then per game `typecheck`, `test` (one retry), `build`, one game at a time. `games/<g>/**` → that game. Shared files (`vendor/`, `pnpm-lock.yaml`, root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `packages/`) → every game. Neither → nothing |
| Bump | `auto-update.sh` `_bump_open_games` (lines 86–106), every 30 min | rebuilds `vendor/core/*.tgz` from core main, force-pushes `executor/core-bump`, starts its own `og-merge.sh` (same lock), which runs CI for all games, merges, then publishes all four games inside the lock (og-merge.sh:19) |
| Publish | `og-publish.sh` → `gm publish` (`packages/gm-cli/src/commands/publish/index.ts`) | takes `.og-checkout.lock`, checks out main in the shared checkout, then gm makes its own scratch worktree, `pnpm install --offline` (line 512), `pnpm run build` (526), `pnpm run test` (590), uploads |

Repo layout: `games/{blobs,dusk-helm,goblin-cellar,restorebound}`, `packages/` holds only a README, `vendor/core/` has 15 tarballs with fixed names, one lockfile. Per game, the core packages it imports: Blobs `@gm/sdk`, `@ogm/contracts`, `@gm/pack-kaykit`; Dusk Helm `@gm/sdk`, `@ogm/contracts`, `@gm/pack-smallscaleint`; Goblin Cellar and RestoreBound `@gm/sdk`, `@ogm/contracts`. Each closure adds `@ogm/iframe-bridge`. The other 10 tarballs are the `gm` CLI's closure (build tooling, not game runtime).

## What triggers every game's checks, and how often

| Trigger | Merged PRs in window | Game suites run per PR | Source |
|---|---|---|---|
| Core bump (`executor/core-bump`) | 119 (about 8 a day; 120 pin moves on main) | 2 until 11-20, then 4 | `02b-pr-stages.csv`, `git log -- vendor/core.json` |
| Other shared-file PRs (vendor adapter, lockfile) | 4 | 3–4 | `02b-pr-stages.csv` rows with `shared=1`, not bump |
| Single-game PRs | 300 (Blobs 164, Dusk Helm 124, Goblin Cellar 6, RestoreBound 6) | 1 | same |
| Two-game PRs | 2 | 2 | same |
| No game files (docs, review media) | 46 | 0 | same |

So 97 % of "test every game" runs are the automatic core bump. Counting suites: bumps ran about 374 game suites in merge CI (51×2 + 68×4), worker PRs about 310 plus 95 reruns. **About half of all game-suite runs in merge CI came from bumps**, and the same again in publish, because publish reruns build and tests.

### Most bumps change nothing a game runs

For each of the 120 pin moves I diffed the two core commits in `~/ogm-stack` and mapped changed paths to vendored packages (`bump-affected.csv`):

| What the core diff touched | Bumps | Share |
|---|---|---|
| No vendored package at all (web app, services, docs, skills) | 30 | 25 % |
| Only tests or docs inside vendored packages | 3 | 2 % |
| Only the `gm` CLI closure (build tooling), no game runtime package | 39 | 32 % |
| A runtime package of at least one game | 48 | 40 % |

When a runtime package changed it was almost always `@ogm/contracts` (41 bumps) or `@gm/sdk` (24), which all four games import, so 47 of those 48 reach all four games. `@gm/pack-smallscaleint` (Dusk Helm only) changed in 7; `@gm/pack-kaykit` (Blobs only) in none.

**57 % of bumps (72 of 120) could not change any game's shipped code**, yet each ran four suites, merged, and republished four games under the merge lock. Caveat: 11 core diffs also changed the core lockfile or root manifest, which can move a transitive dependency; a content hash of the packed tarballs would settle each case exactly (the tarballs are repacked with new bytes on every run, `auto-update.sh` line 102 comment, so today's bytes cannot be compared).

Bumps are also 40 % of all prod builds: 182 of 451 tested builds have a bump merge as their head commit (Goblin Cellar 54 of 64, RestoreBound 47 of 60, Blobs 41 of 197, Dusk Helm 40 of 130; `02b-publishes.csv` joined to `git log`).

## How long the checks take

Per-game CI time, from step-log mtimes of 129 complete runs (11-15 → 11-29, host load 15–100; `steps.py`):

| Game | test files | typecheck + test, median / p90 | build step, median / p90 | whole game, median / p90 |
|---|---|---|---|---|
| Blobs | 209 | 5.6 / 15.9 min | 1.3 / 2.9 min | 6.9 / 17.8 min |
| Dusk Helm | 158 | 3.2 / 5.9 min | 5.6 / 18.6 min | 9.4 / 22.3 min |
| Goblin Cellar | 3 (+ node tests) | 0.6 / 1.3 min | 0.9 / 2.3 min | 1.6 / 3.9 min |
| RestoreBound | 1 | 0.5 / 1.4 min | 0.5 / 1.6 min | 1.0 / 3.1 min |

- One-game run (install done → last build): median 11.3 min, p90 23.8 (n=61). Four-game run: median 17.0 min, p90 42.5 (n=67). Blobs and Dusk Helm are 94 % of a four-game run.
- Inside the steps (same logs, vitest's own `Start at`/`Duration` lines and vite's `built in`): Blobs `tsc` 74 s, vitest 283 s, vite 28 s. Dusk Helm `tsc` 55 s, vitest 127 s, vite 43 s; the rest of its 5.6-min build step (about 4 min at the median, 1–2 min in the 11-29 runs) is `prebuild` (`stage-media`, `stage-loading`, `gm build assets --tier mobile,desktop`) plus a second `tsc`.
- **Every game typechecks twice per CI run**: the `typecheck` step and again inside `build` (`tsc --noEmit && vite build`, all four `package.json` files). About 3 min of a four-game run at the median (74+55+32+24 s), 18 %.
- Blobs' vitest prints its own hint in every run: "210 workers spawned, ~756 ms startup each … at least ~38.95 s faster with isolate: false" (`og-merge-1179.log`).
- Bump run: og-merge start → install done has a floor of 30 s and a median of 116 s (n=38; includes lock wait and fetch).

### The same commit is built and tested three times

1. The worker runs the game's whole suite and production build before marking the PR ready (`.aiur/prompt.md` line 85).
2. Host CI runs typecheck, test, build on main + the PR.
3. `gm publish` makes a new worktree and runs install, build and test again (`publish/index.ts` 512, 526, 590), with a fresh asset cache directory (line 510).

Steps 2 and 3 run on the same tree minutes apart and step 2's `dist` is thrown away. Publish time per game from 02b: Dusk Helm median 20 min, Goblin Cellar 10, RestoreBound 7, Blobs about 5. A full bump therefore holds the lock for CI (median 15 min including lock wait) and then about 40 min of publishing.

## Lock time: who holds it

`wait.py`, using run intervals from `02b-og-merge-runs.csv`, `02b-batches.csv` and bump start (`auto-update.log`) → `og-merge-<pr>.log` mtime:

| Era | Wall hours | Single og-merge | Batches | Bump runs |
|---|---|---|---|---|
| 11-15 → 11-23 08:54Z | 201 | 132.1 h | – | 22.5 h |
| 11-23 08:54Z → 11-29 18:40Z | 154 | – | 29.6 h | **80.8 h (52 % of wall time)** |

Caveat: a bump's interval starts when its og-merge starts, so it includes time it queued behind a batch (at most the 29.6 batch hours). It is an upper bound on pure hold time.

Inside the holds:

- Bump runs (117 with the merge inside the interval): start → merged 53.0 h in total (median 15.2 min, p90 67 min); **merged → end, which is publishing, 50.3 h** (median 8.1 min, p90 66 min).
- Batches (46 that merged something): CI start → first merge 10.8 h; **last merge → batch end (publishing) 17.3 h, 58 % of batch wall time**.

### Where each worker PR's "ready → CI starts" wait went

Each minute of the wait is put in one class, bump first (`stage-a-decomp.csv`):

| Slice | n | Total | Median | Bump holds lock | Another game's run | Run incl. own game | Lock free, not started |
|---|---|---|---|---|---|---|---|
| Single era (11-15 → 11-23) | 205 | 253 h | – | 8 % | 18 % | 57 % | 18 % |
| Batch era, all | 110 | 559 h | – | **56 %** | 11 % | 5 % | 28 % |
| Batch era, started before 11-28 (before the publish outage) | 87 | 357 h | 58 min | **52 % (187 h)** | 14 % | 7 % | 27 % (96 h) |
| Batch era, 11-28 on | 23 | 202 h | 237 min | 62 % | 6 % | 3 % | 29 % |
| Batch era, not held by the visual gate | 97 | 245 h | 57 min | 68 % | 5 % | 6 % | 21 % |

- 72 of 110 batch-era PRs waited more than 5 min behind a bump; for those the median was 106 min, p90 9.4 h.
- 20 batch-era and 32 single-era PRs waited more than 5 min behind a run for another game only (median about 40 min, p90 about 5 h).
- By game over the whole window: Blobs PRs lost 195 h to bumps and 84 h to other games' runs; Dusk Helm PRs 127 h to bumps and 126 h to runs that included Dusk Helm (its own queue).
- "Lock free, not started": for PRs not held by the visual gate the median is 6.4 min but the mean is 31 min and 41 of 97 waited over 10 min. The batch launcher sits in the same loop as the stills captures: 637 captures in `host-steps.log`, each up to a median 9.4 min (p90 28 min; upper bound, next log line).

## How often one game's failure blocks another game's PR

**Inside a batch (11-23 → 11-29):** 53 batches, 158 PR entries, 15 batches held more than one game (`batch-pr-outcomes.csv`).

| Outcome of a PR entry | Entries | First such batch → merged, per PR |
|---|---|---|
| merged | 111 | – |
| conflicts with an earlier PR of the batch | 24 (15 PRs) | median 4.8 h, 127 PR-h |
| CI killed by SIGTERM (exit 143) | 8 (6 PRs) | median 11.4 h, 65 PR-h (inside the 11-28 outage) |
| "an earlier PR of its tested set did not merge" | 5 | 9.8 PR-h for the two measured |
| head moved | 4 | – |
| red on its own | 3 | – |
| green but "tested apart from the merged set" | 2 | 65 min and 7.2 h |

Cross-game cases found:

- **Batch 20261126T085908Z** (3 Blobs + 6 Dusk Helm PRs). Blobs PR #821 (tablet plaques) failed Blobs typecheck (`tests/both-mode-fusion.test.ts` TS2554). The batch bisected by PR number through 7 CI sets. The four Dusk Helm PRs #970, #1022, #1023, #1033 were green as a group about 5 min in but merged at 09:17–09:18, 18 min after CI start. Dusk Helm PR #960 (townsfolk out of the touch buttons) shared a bisect half with #821, passed alone, was "tested apart", and merged at 10:03 in the next batch: **48 min lost to another game's type error**. Had the batch been split by game first, the Blobs set alone would have gone red.
- **Batch 20261129T103337Z**: Goblin Cellar PR #1170 (HUD state) had its head moved during CI; RestoreBound PR #1174 (release media staging) was sent to the next batch only because it was later in the list (og-batch.sh:126). 4 min here; the same rule cost docs PR #923 and Dusk Helm PR #925 4.8 h on 11-23.
- **Batch 20261129T184524Z**: #1185's head moved, #1186 and #1187 (other tickets) retried.

**Through the shared pin:** a red bump blocks every game from every later core fix. Longest gaps between pin moves on Open-Games main: **33.5 h** (11-19 16:48 → 11-21 02:18; bump PR #787 went red 9 times in the Executor inbox) and **22.7 h** (11-21 → 11-22; bump PR #867, the 19-hour bump). Median gap 1.8 h. Core fix merged → pinned: median 3.0 h, p90 16.4 h (02b).

**Through the single queue (11-15 → 11-23):** runs were serial, so a 15-min Dusk Helm run or a 46-min bump delayed whatever Blobs PR was next. That is the 18 % "another game's run" share above.

**Same game, hot files:** of 17 in-batch conflicts I could trace to merged commits, 12 collided on `games/<g>/src/main.ts`, 7 on `src/scenes/World.ts`, 5 on `src/game.ts`, 5 on `docs/dusk-helm/decisions.json`. The second PR then conflicts with main and needs a worker turn (exit 4 rework). In the single era 42 of 355 runs (12 %) ended "conflicts with main".

## Failures by cause

- Single og-merge runs (355): green 67 %, red 14 % (50), conflicts with main 12 % (42), head moved 9, killed 7, fetch/stale 7 (02b). Reds by the PR's game: Dusk Helm 31, four-game PRs 8, Blobs 4.
- Surviving red lines (lower bound, each rerun truncates the log): Blobs typecheck 17, Dusk Helm build 14 (`prebuild` asset staging and rights), Dusk Helm typecheck 1. TS2554 appears 26 times: a branch that was green on its own base and red once merged with main.
- Test retries logged: 10 (5 Blobs). The retry hides the flake rate; nothing counts passes-on-retry.
- 68 of 352 merged worker PRs (19 %) needed more than one host CI run, 95 extra runs.
- Publish attempts in surviving logs: 643, 414 ok, 229 failed. **158 of the 229 show only "exit status 1, signal none"**: both callers keep `tail -3` then `tail -2` of the publish output (og-merge.sh:19, og-batch.sh:145), so the cause is dropped. Classifiable: `auto_publish_failed` 30, conflicting blob rights 22, timeout 8, RangeError 6, connection 5.
- **The blank-build boot gate has never run.** `og-local-ci.sh` line 48 tests `games/<g>/node_modules/.bin/gm` and silently continues when it is missing; `gm` is a root devDependency (`package.json`), so no game has that file (checked in `~/games/open-games/games/*/node_modules/.bin`). Zero of 722 og-merge logs contain `== boot` or the "not vendored yet: skipped" line. Confidence: high that it never ran, medium on the cause (worktrees are deleted).
- Four batch CI runs were killed with SIGTERM seconds after starting (11-27 23:39Z, 11-28 12:33Z, 12:41Z, 14:34Z, "Terminated" in the batch logs). I did not find what sent the signal.

## Example timelines

| PR | What | Ready | CI start | Merged | Published | Where the time went |
|---|---|---|---|---|---|---|
| #1174 | RestoreBound release media staging | 11-29 10:11 | 10:34 | 10:39 | 10:45 | 23 min before any batch started (lock free); first batch lost to #1170's moved head; CI itself under 2 min |
| #960 | Dusk Helm townsfolk vs touch buttons | 11-26 01:32 | 08:59 | 10:03 | 10:34 | 7.5 h before a batch took it; 48 min extra from the Blobs red in its bisect half; 31 min publish |
| #1022 | Dusk Helm weapon outlines | 11-25 21:44 | 11-26 08:59 | 09:18 | 09:38 | 11 h skipped by four batches while eight bumps ran (02b); 18 min in a batch that bisected a Blobs error; 20 min publish |
| #821 | Blobs tablet plaques | 11-26 11:10 | 11-28 10:49 | 10:59 | 11-29 09:48 | red on its own on 11-26 (stale against main), 48 h to the next start (27 h of it behind bumps), then the publish outage |
| #913 | Dusk Helm torchlit dungeon | 11-23 07:00 | 08:55 | 11:04 | 11:47 | 128 min in a 12-PR batch bisecting a Dusk Helm asset-build failure at load 48–60; 43 min publish |
| bump #1179 | core bump, 11-29 | – | 13:41:56 start, install done 13:42:33 | 13:52:03 | first game 13:58, last 14:21:44 (log closed 14:22:01) | lock held 40 min: CI 9.4 min for four games (Blobs 4.5, Dusk Helm 3.7), then 30 min publishing four games one after another; RestoreBound failed |

## Proposals

Ordered by saving. Layer in brackets. Kevin's rule that fleet management belongs to aiur applies: the interim script edits are small, the lasting home is aiur's merge pipeline and host jobs.

**P1. Publish outside the merge lock, per game, from the tested build.** [interim executor-host; lasting aiur host job + core `gm publish`]
- og-batch/og-merge release `.og-merge.lock` right after the last merge and hand each touched game to a per-game publish job (one lock per game, newest main wins, so a queued publish for a game collapses into one).
- `gm publish` already builds in its own scratch worktree and accepts `--sha`; it needs neither the shared checkout nor a global lock.
- Then make publish reuse CI's result: key a game's build by an input hash (the `games/<g>` tree, the tarballs of its closure, the lockfile). CI stores `dist` + a green record under that key; publish uploads it and skips install, build and test when the key matches.
- Saving: lock hold per batch from a median 30 min to about 10; 17.3 h of batch time and 50.3 h of bump time in 15 days leave the lock. Merged → published from 8–21 min to a few minutes (estimate).

**P2. Bump only what changed, per game.** [core for deterministic packing and the affected-set tool; executor-host/aiur for the trigger]
- Pack tarballs deterministically (fixed mtimes and order) or compare unpacked content, so an unchanged package keeps its bytes and its lockfile hash.
- No tarball changed → no bump PR (25–27 % of bumps). Only CLI-closure tarballs changed → merge the pin with a build-only smoke on one game and no republish (32 %). Runtime tarball changed → test and publish only the games whose closure contains it.
- Saving (estimate): 57 % of bumps skip four suites and four publishes: about 270 of ~480 bump publishes in 15 days and roughly 45 h of the 80.8 bump-lock hours of the batch era. Worker PRs lost 187 h to bump holds in five days before the outage; in proportion that returns about 100 PR-h, a little over 1 h per PR on average.

**P3. A lane per game instead of one lock.** [aiur merge pipeline; interim og-batch]
- One queue and one lock per game; a shared-file PR takes all lanes. CI for different games runs in parallel up to the host budget (the existing load rule: 2 sets, 1 above load 60).
- Inside a mixed batch, split by game before any halving. A game's set is independent because CI is per game.
- Drop the "an earlier PR of its tested set did not merge" rule for PRs of other games with no shared files.
- Saving: removes the 11–18 % "another game's run" wait (63 PR-h in the batch era, 46 h before), the 48-min class of #960, and about 7 min from each mixed batch (15 of 53).

**P4. The core bump becomes a canary per game, not one all-or-nothing PR.** [core + open-games]
- `vendor/core.json` gains a per-game pin (or each game names the contract version it builds against). The bump job tests each affected game against the new core separately and moves the pin for every game that is green. A red game stays on its old pin with a ticket carrying its failing lines; the others move.
- Needs pnpm overrides per game, which a single-lockfile workspace does not give directly: either per-game tarball names (`gm-sdk@<hash>.tgz`) or a lockfile per game. That is the cost; decide it with a spike.
- A lighter first step: keep one pin, but when the bump is red on one game, merge it anyway if that game's failure reproduces on the old pin, and otherwise file the ticket and retry without blocking for more than one cycle.
- Saving: the 33.5 h and 22.7 h pin stalls (11-19 → 11-22) would have held back one game instead of four.

**P5. Start merges and bumps on events, not on loops.** [aiur; interim executor-host]
- Split the batch launcher out of the stills loop into its own unit, so a ready PR starts within 2 min when the lane is free. Saving: most of the 96 h "lock free, not started" before 11-28 (mean 31 min per PR outside the visual gate).
- Trigger the bump from the core merge instead of the 30-min sleep, and hand `scripts/bump-core.sh` the already-built stack checkout (it accepts a path) instead of cloning and rebuilding core: the bump build is a median 11.5 min (p90 45) right after the stack build's 5.6 min. Saving: about 10 min per bump and part of the 3.0 h core-merged → pinned median.

**P6. Make the CI run itself shorter and identical for worker and host.** [open-games for scripts and test config; core for `gm ci`]
- Typecheck once: drop `tsc --noEmit` from `build` or skip the separate step (about 3 min per four-game run, 1 min per Blobs or Dusk Helm run).
- Blobs vitest: try `isolate: false` or a threads pool on the pure-logic files (vitest's own estimate: 39 s or more of a 283 s median).
- Reuse the asset cache in CI (`.gm/cache/assets` seeding exists for publish, `publish/index.ts` 122) so Dusk Helm's `gm build assets` is not redone per run.
- One `gm ci <game>` command that merges main first and runs exactly what the host runs, used by workers before "ready". 19 % of PRs needed a second host run; TS2554-type reds are stale-base failures a worker would see with the same command.
- Count flakes: log pass-on-retry per test file.

**P7. Stability gates that do not exist yet.** [executor-host now; core]
- Fix the boot gate path (`node_modules/.bin/gm` at the repo root, or `pnpm gm`), and fail loudly when the gate cannot run.
- Keep the last 40 lines of a failed publish in the log.
- Find the sender of the SIGTERMs.

**P8. Fewer same-game conflicts.** [core game template + open-games]
- Register scenes, features and scenarios by file convention (glob import) so feature PRs stop editing `main.ts`, `World.ts`, `game.ts`.
- One decisions file per ticket, merged at read time, instead of one `decisions.json` per game.
- Saving: 15 PRs × median 4.8 h in six days, plus a share of the 12 % "conflicts with main" runs.

### What a round could cost afterwards (estimate)

Today, batch era before the outage: ready → CI start median 58 min, CI → merged 12 min, merged → published 8–21 min. With P1–P3 and P5: start within about 2 min, own-game CI 2–9 min, publish from the tested build 1–3 min. **About 15 min instead of about 90**, on every round of every games ticket.

## What I could not measure

- Lock acquire and release are not logged; holds are inferred from run spans, and a bump's span includes its own queueing.
- Single og-merge logs are truncated on every rerun, so red causes and publish failures before 11-23 are lower bounds.
- `tsc` time inside `build`, and the split of Dusk Helm's prebuild, are inferred from mtimes and vitest/vite lines, not timed.
- Whether a "gm CLI only" bump is safe to skip CI needs a per-case content check; I classified by path.
- "Ready" is the 02b estimate (last commit, ready event or force push).
- Publish time per phase (install, build, test, upload) is not logged anywhere I could read.
- What killed the four CI runs with SIGTERM.
- How much worker time goes to the pre-PR suite (another lens).

## Verification

2026-11-29, adversarial pass by a second researcher. Read-only. Scripts: `~/.cache/ogm-cycle-time/15v/` (`v1.py` lock holds and waits, `v2.py` visual-gate split, `v3.py` tarball hashes per pin, `v4.py` in-batch conflicts). 3 GitHub API calls. Every code location cited above was opened and says what is claimed unless a row below says otherwise.

### Verdicts

| # | Finding | Verdict | What changed |
|---|---|---|---|
| 1 | Core-bump runs hold the merge lock about half the time | **Corrected** | Share holds, size does not. See "Finding 1" below. Ungated PRs before the outage lost 43 PR-h to bumps, not 187; saving is about 40 min per PR on average, not 2 h. The Dusk Helm weapon-outlines example (PR #1022) is wrong: it waited on the Executor's look, not on bumps. |
| 2 | 57 % of bumps change nothing a game runs | **Corrected** | Path counts reproduce (30 / 3 / 39 / 48 of 120). But three of four games run the vendored `gm build assets` in `prebuild`, so the 39 "CLI only" bumps can change shipped assets. Safe-to-skip by path is 33 of 120 (27 %), up to 72 with a per-case check. Tarballs are already mostly byte-stable: see "Finding 2". |
| 3 | Publishing runs inside the merge lock and repeats the whole CI | **Confirmed** | 17.3 h of 29.6 h batch time is after the last merge (median 20.5 min against 10.2 min of CI); bump merged → end 50.3 h, of which 19.5 h is the 11-28/29 outage. `gm publish` line numbers hold (install 512, build 526, test 591, fresh cache dir 510). |
| 4 | One shared pin: a red bump blocks every game | **Corrected** | Gaps are right (33.5 h, 22.7 h, median 1.8 h). The cause is not shown to be one game's red tests. The 22.7 h stall (bump PR #867) ended in exit 5 three times: the bump script re-pushed its own branch, already fixed in auto-update.sh lines 89–96. Bump PR #787 had 7 red runs; 3 lasted 0.3–1.1 min, too short for any game's tests. The per-game canary saving is unverifiable. |
| 5 | Batches test the union serially and bisect by PR number | **Confirmed** | Batch 20261126T085908Z log matches line by line (7 sets; set 2 with the four Dusk Helm PRs started only at 09:04:20, after the full set went red on Blobs typecheck). 24 conflict entries cover 17 PRs, not 15; I count 19 mixed-game batches, not 15. |
| 6 | Ready PRs wait with the lock free | **Corrected** | Mechanism confirmed and worse than stated: one loop pass ran 10:01 → 12:54Z on 11-24 with six stills captures. Size is smaller: 22.8 PR-h for ungated PRs before 11-28, not 96 (the rest is PRs waiting on the visual gate). The RestoreBound example (PR #1174) is wrong: bump PR #1173 held the lock for 19 of its 23 min (the researcher's own `stage-a-decomp.csv` row says 19.2 bump, 3.2 free). |
| 7 | The bump is slow to start | **Confirmed** | Re-derived from auto-update.log: stack build median 5.6 min, p90 21.8 (n=194); bump build median 11.3, p90 41.6 (n=137); 27 deferrals, 11 script failures, 11 lockfile failures. `bump-core.sh` always passes `--build`; reusing the stack checkout needs that flag dropped (`vendor-core.mjs` line 181). |
| 8 | CI does avoidable work | **Corrected** | Typecheck twice: confirmed in all four `package.json`. Isolation hint: confirmed. The asset-cache item is wrong: CI already shares a host cache (`~/.cache/ogm/assets`, core commits ead84a2d5 and 8456b7c99 of 11-23, 1,680 entries). `seedAssetCache` (publish/index.ts:123) has no caller outside a test; publish does the opposite and forces an empty cache (line 510). Step medians not re-derived; spot checks agree. |
| 9 | Same-game PRs collide on hub files | **Confirmed** | 17 PRs, 15 merged, median 4.8 h, 127 PR-h. Overlap traced for 14: `src/main.ts` 10, `scenes/World.ts` 4, `game.ts` 4, `decisions.json` 3. Same order, slightly lower counts. |
| 10 | 19 % of PRs need a second host CI run; stale base | **Corrected** | 68 of 352 is right, but only 25 of the 68 had a red CI run. The other 43 were rerun for conflicts (39 runs), in-batch retries (32), moved heads or kills. Red CI hit 29 PRs (8 %), 43 runs. All 34 TS2554 lines are one error in one file (`tests/both-mode-fusion.test.ts`, Blobs tablet-plaques PR #821) repeated across 8 logs. The prompt line is right (line 85 asks only for the test suite). |
| 11 | The boot gate has never run | **Confirmed** | 0 of 725 logs. Correction to the cause: `check boot` is in the vendored CLI (`vendor/core/ogm-gm-cli.tgz` holds `dist/commands/check/boot.js`); only the path test in og-local-ci.sh:48 stops it. |
| 12 | Publish failure causes are dropped | **Corrected** | The trim is real (`tail -3` then `tail -2`). The count is not: 36 lines say "exit status 1, signal none", not 158, and 37 more have a blank cause line. 73 of 225 failures (32 %) have no cause. The rest name one: game not registered 32, build wrote no dist 22, sandbox cannot create file 20, conflicting blob rights 18. Bump PR #1149: 10 of 12 without a cause, not 12 of 12. |
| 13 | Batch CI killed by SIGTERM four times | **Unverifiable** | The four logs exist. One lead: batch 20261128T124055Z's log ends 12:44:48Z and the Open-Games daemon's systemd scope ended 12:44:51Z; that daemon was restarted three times between 12:29 and 12:33Z. CLAUDE.md already records that a daemon restart kills an in-flight og-local-ci with exit 143. No match found for the other three. Not "seconds after the first step" in every case: the 11-27 run was killed up to 10 min in. |

### Finding 1 in numbers

- The 559 PR-h and the 80.8 h reproduce exactly. Both overstate.
- **Lock time.** Bump spans overlap each other and include queueing behind batches. With both removed, bumps held the lock 67.6 h of 154 (44 %): 41.8 h of 111 (38 %) before 11-28 and 25.8 h of 43 (60 %) during the publish outage, when 124 of 271 bump publish attempts failed.
- **PR wait.** 33 of the 110 batch-era PRs carry a visual-gate key in `host-steps.done` (`visgate:` or `judgeask:`), and they hold 440 of the 559 PR-h (79 %). A gated PR is not waiting for the lock; batches launched without it. The four Dusk Helm PRs used as examples (#1022 weapon outlines, #960 townsfolk, #1023, #1033) all have `judgeask` then `judged` keys and were skipped by 2–4 batches.
- **The 77 ungated PRs:** 119 PR-h in total, 71 h (59 %) under a bump. Before the outage: 63 PRs, 84 PR-h, 43 h under a bump (51 %), 19 h under a batch, 23 h lock free. Median wait 52 min, mean 80 min. 36 of 63 waited over 5 min behind a bump: median 63 min, p90 168 min.
- **Why bumps win.** host-steps tries the lock once per loop pass without waiting (`flock -n`, line 73); the bump's og-merge blocks on it (og-merge.sh:6). A waiter always beats a poller, and a pass can last hours. Findings 1 and 6 share this cause, so their savings must not be added.

### Finding 2: what the recorded hashes show

`vendor/core.json` keeps each tarball's hash at every pin, so the bytes can be compared (the document says they cannot).

| Bump class (by path) | n | Tarballs changed, mean of 15 | Which |
|---|---|---|---|
| no vendored package touched | 30 | 1.7 | `gm-verify` 20, `gm-cli` 16, `gm-sdk` 13 |
| CLI closure only | 39 | 2.4 | `gm-cli` 38, `gm-verify` 24, `gm-sdk` 16 |
| a game runtime package | 48 | 8.0 | – |

- 12 of 15 packages already pack to the same bytes when unchanged. The auto-update.sh line 102 comment is out of date.
- `@gm/sdk` changed bytes in 29 bumps whose core diff touched no SDK path (one diff was three skill markdown files). Its build is not reproducible, or it reads something outside its folder. Until that is settled, only 38 of 121 pin moves (31 %) provably left every runtime tarball unchanged.
- The fix narrows: make three builds reproducible (`sdk`, `gm-cli`, `gm-verify`), then compare hashes. No new packing work for the rest.

### Fixes: would they remove the wait?

- **Publish outside the lock (finding 3).** Removes lock time, not CPU time. CI and publish would then run at once on a host that is CPU-bound; the same four-game suite took 9.4 min (bump PR #1179) and 27 min (bump PR #1190) on 11-29. Reusing the tested build is the part that saves wall time.
- **Bump on core merge (finding 7).** Core main moved 196 times in 15 days against 137 bumps. Event triggering alone raises bump runs by up to 40 %. Do findings 2 and 3 first.
- **One `gm ci` command (finding 10).** Helps at most 8 % of PRs, not 19 %. Conflicts are the larger rerun cause and grow with queue time.
- None of the proposed fixes is built in the executor scripts as of 11-29 19:40Z. The aiur checkout on this host is from 10-31, so "already in aiur" could not be checked.

### Waits this lens missed

1. **The Executor's look at visual PRs.** 33 PRs, 440 PR-h in six days: the largest ready → start wait in the batch era. host-steps.sh line 60 holds a PR until the Executor writes `judged:<pr>@<sha>`; nothing wakes on it but an inbox line.
2. **The second lock.** The bump build holds `.og-checkout.lock` (median 11 min); og-publish needs it while the batch still holds the merge lock. 18 of 46 batch publish tails overlapped a bump build, 225 min in total (upper bound).
3. **Publish failure rate.** 225 of 633 logged attempts failed (36 %); 46 % inside bump runs. Each failure leaves a merged game off prod until the next publish. Three named causes (not registered, no dist, sandbox file) are 74 of them.
4. **Sleeps inside the lock.** The close-check loop waits up to 6 × 30 s per merged PR (og-batch.sh:122, og-merge.sh:15); a failed publish sleeps 120 s per retry (og-batch.sh:145). Not timed in any log.
5. **CI time depends on host load** (9.4 to 27 min for the same suite, same day). Not measured against load here.
6. **"Published" is not "live".** Private games (Blobs, Dusk Helm) log "automatic release skipped"; the step from tested build to what Kevin opens was not measured.

### Not checked

- Per-game step medians (finding 8) beyond two runs.
- The scratchpad inbox lines for bump PR #787 (red counts taken from `02b-og-merge-runs.csv` instead).
- Whether the `@gm/sdk` byte changes are build noise or real content.
