# 20 Merged → live → verified

Lens: what happens to a change after its PR merges. Core: merge → on the stack (auto-update) → Netlify app deploy → pinned into Open-Games → game publish → prod check. Games: merge → publish → release gate → prod check. Window 2026-11-15 → 2026-11-29 ~19:30Z. Read-only; no gh API calls were used (everything came from host logs, the cached CSVs and the API database opened `mode=ro`).

Builds on [02](../02-where-time-goes.md) cause 10 and [notes/02b-host-steps.md](../notes/02b-host-steps.md), which already give the stage medians. This note splits each median into its parts, adds the publish-attempt record the first audit did not have, and finds the code paths that cause the waits. Sibling notes that overlap: [10-median-core](10-median-core.md) (the 30-min sleep), [15-games-ci](15-games-ci.md) (bumps, triple build), [16-game-breakage](16-game-breakage.md) (the 11-28/29 outage hour by hour). I cite them instead of repeating them.

All times UTC. The host clock is Pacific (UTC-8), so file mtimes shown by `ls` are 8 h behind the log timestamps.

## Short version

1. **A merged core change waits a median 29 min for a loop that is asleep, then 9 min to build.** 75 % of merged → on the stack is polling wait, not work. 242 PR-hours in 15 days.
2. **The deploy loop is one serial chain**: aiur build (38–93 min when it runs) → stack build → Netlify deploy plus two post-deploy checks (up to 7.7 min) → core bump (waits on the publish lock) → sleep 30 min. Detect-to-detect gap: median 79 min, p90 190 min, not the 30 min the script comment says.
3. **A core fix that a game needs takes a median 109 min to be pinned in Open-Games (11-26 on), then 35 min more to be in a published Blobs build.** About 2.4 h from merge to playable, with no work in it beyond ~25 min of builds.
4. **The release gate and the publish checks first run after merge.** Games CI runs install, typecheck, test, build. Publish then runs a different install (sandboxed), build, test, a source-integrity check, an asset-rights check and the release gate. Anything only those catch is found on main, by a failed publish, with nobody reworked. Right now Goblin Cellar (the launch demo) cannot release because a PR merged at 18:54Z today committed review screenshots the gate refuses.
5. **Since 11-28 09:07Z (when attempts started being recorded): 189 game publish attempts, 162 failed (86 %), 80 of them an identical repeat of the failure before it on the same commit.** About 11.5 h of failed attempts in 34 h, most under the merge lock.
6. **A deferred Netlify deploy can be skipped while the cap is open.** If the next pass's commit range has no web change, the pending deploy is not run. This happened on 10 passes.
7. **The web deploy failed silently for 10 h** (six instant "source integrity" failures, 11-28 14:46 → 11-29 00:56). Three merged PRs waited 19–20 h.
8. **"Verified" is weak**: post-deploy checks ran on 13–56 % of stack deploys; New Game's check has never passed (0 of 28); the play check failed on the last two deploys today and nothing rolled back.
9. **No ticket carries a "live" time.** A P0 fix deployed by hand today (core PR #1620, iPhone "Try again") has no record of when it reached prod.

## Method and sources

| What | Source | Confidence |
|---|---|---|
| Loop passes: detect, services on, web deployed/deferred/failed, bump pushed/deferred/failed | `executor/auto-update.log`, timestamped lines from 11-15 (195 passes) | exact |
| Per core PR: merged, web flag, web deployed, minutes to games pin | `notes/02b-core-prs.csv` (400 PRs) joined to the passes | exact |
| Games PR → build per game | `notes/02b-pr-game-publish.csv`, `02b-pr-stages.csv`, `02b-batches.csv` | exact |
| Every publish attempt, its checks and outcome | API SQLite `~/.local/share/ogm/data/ogm.sqlite3`, table `publish_checks` (196 rows, **starts 11-28 09:07Z**) | exact, short window |
| Builds, releases per game | same DB, `builds`, `releases`, `games` | exact |
| Gate refusal reasons | `~/ogm-stack.api.log`, `build_auto_publish_failed` events (33) | exact |
| Netlify deploys actually made | `~/.local/share/ogm/netlify-deploys.log` (32 lines, from 11-23) | exact |
| Web deploy step times | `~/ogm-stack.deploy.log` (overwritten each deploy: one sample, the 16:55Z run today) | one sample |
| Post-deploy checks | `~/.local/state/ogm/qa/<check>/<sha>.log` mtime and `exit=` line | exact time; verdict as logged |
| Code paths | `executor/auto-update.sh`, `og-publish.sh`, `og-merge.sh`, `og-batch.sh`, `og-local-ci.sh`, `~/ogm-stack/apps/web/tools/deploy.sh`, `packages/gm-cli/src/commands/publish/index.ts`, `scripts/meta/prod-freshness.py` | read |

Analysis scripts (short, python3): `~/.cache/ogm-cycle-time/20/au.py` (passes), `core.py` (per-PR split), `web.py` (deferrals, starvation). Not copied into the repo because this step may write only this file.

## 1. Core: merged → on the stack

`auto-update.sh` line 117–119: `update_aiur; update_ogm; bump_open_games` then `sleep 1800`.

Per core PR (n=400), minutes:

| stage | median | p75 | p90 | max | total h |
|---|---|---|---|---|---|
| merged → the loop notices (`ogm: main X != stack Y`) | **29** | 46 | 73 | 286 | **242** |
| notice → services restarted (install, build, restart) | 8.7 | 16 | 25 | 49 | 78 |
| merged → services on | 40 | 60 | 91 | 302 | 321 |

By era the polling wait barely moves (median 29, 31, 25 min), so no change made since 11-15 touched it.

Why the wait is longer than 15 min (half of a 30-min sleep): the loop body is long. Gap between consecutive detects: median 79 min, p90 190, max 896 (n=194). What sits in the body:

- **aiur release build and swap, in line, before the OGM update** (`update_aiur`, lines 15–39; the build is `nice -n 15 … aiur-release-build.sh`, line 33). Three examples: 11-28 13:48 → 14:26 (38 min), 11-28 21:46 → 23:19 (93 min), 11-29 04:19 → 04:59 (40 min). OGM main is not looked at during these.
- **Netlify deploy plus post-deploy checks, in line** (line 81, `timeout 5400 deploy.sh`). Services on → web deployed: median 9.4 min, p90 24, max 32 (n=81). The one step log available (today 16:55Z): upload finished at 119 s; load check 45 s; frame check 300 s; done at 464 s. The app was live after 2 min and the loop stayed blocked 5.7 min more.
- **Core bump, in line, behind a blocking lock** (line 85: `flock 7` on `.og-checkout.lock`, the lock every `og-publish.sh` holds). Services on → bump pushed: median 14 min, p90 49, max 174 (n=78 passes without a web deploy).
- Then `sleep 1800`.

Worst waits (merged → noticed): core PRs #1249–#1259 on 11-22 17:19–22:14 (147–286 min; the loop was stuck behind the 19-h bump of that day), #1500 and #1547 on 11-28 20:39/20:54 (160 and 145 min; the 93-min aiur build), #1496 and #1479 on 11-28 06:28/06:36 (128 and 119 min).

Service restarts that did not come back, logged and left: `service api DOWN after restart` 25 times, rooms 12, voice-host 11 (by day: 11-20 api ×5, 11-24 api ×7 and rooms ×4, 11-28 api ×3). The line is written after a fixed `sleep 20` (line 57), so some are slow starts, not outages; the log cannot tell them apart. There is no health gate and no step back to the previous build (16-game-breakage root cause 3 covers this).

## 2. Core: on the stack → Netlify app

172 web-touching PRs. Merged → web deployed: median 74 min, p90 3.6 h, max 20.3 h, 359 h total. Before 11-22: median 58 min. From 11-26 (quiet hours added): median **166 min**, p90 14 h (n=39).

96 deploys in 15 days by the log (6.4 a day; the cap allows 18). The Netlify ledger shows 32 since 11-23, with two long holes: 11-25 17:58 → 11-27 13:11 (43 h) and 11-28 06:42 → 11-29 02:41 (20 h).

36 deferral episodes (first "deferred" or "FAILED" → next deploy): median 83 min, p90 185 min, max 1,079 min, 74 h total.

| cause | evidence | size |
|---|---|---|
| 1-per-hour cap alone (no failure, no quiet hours) | 23 episodes | median 83 min, p90 132, max 401 |
| Quiet hours 07:00–13:00Z | 11-27 10:10 → 13:14 (185 min), 11-29 08:40 → 13:31 (291 min) | by design; costs up to 6 h |
| Deploy failed | 8 `web deploy FAILED` lines; six in a row 11-28 14:46 → 11-29 00:56 | 1,079-min episode |
| Pending deploy skipped | 10 passes, below | +1 loop (30–100 min) each |

**The cap-only wait should average under 60 min and is 83.** Two code reasons:

- The deferred deploy runs only at the top of a pass where main has not moved (`update_ogm` lines 66–69). When main moved, the pass goes down the other branch.
- In that branch, line 79: if the cap is open **and this pass's range has no web diff**, nothing is deployed, even though `.pending-web-deploy` exists. Passes where a deploy was pending, the cap was open, it was not quiet hours and no deploy was attempted: 11-19 19:29, 11-19 23:45, 11-20 00:25, 11-20 07:02, 11-20 09:33, 11-20 14:53, 11-21 15:19, 11-21 19:58, 11-22 01:34, 11-29 05:06 (10 passes). On a busy day main moves every pass, so a pending deploy can starve for several loops (11-22 17:25 → 11-23 00:05, 401 min, with no failure and no quiet hours).

**The silent failure.** `publish_checks` row 11-29 00:56:49, surface `app`: `source integrity: failed` (deploy.sh refuses when the stack checkout is dirty: "commit or source files changed"). All six failures came 1–4 s after `services on`, so each died in the script's first steps. Only the sixth has a row. The first five left none, which means they exited before recording is switched on (deploy.sh lines 73–103: the games-origin reader, the redirects writer, or a missing host-local directory) or the record write itself failed; their cause is not recoverable, because the deploy log is overwritten on every run. Nothing alerted: the only signal was a log line. Core PRs #1496 (live workspace prototypes), #1470 (publish after recorded checks) and #1501 (bounded New Game plans) merged 11-28 06:28–07:59 and deployed 11-29 02:45: 19–20 h, of which 6 h quiet hours and about 12 h failures.

## 3. Core → pinned in Open-Games → in a game

193 PRs touching `packages/`. Minutes, 11-26 → 11-29 (n=51):

| stage | median | p75 | p90 | max |
|---|---|---|---|---|
| merged → services on | 34 | 54 | 122 | 183 |
| services on → bump PR pushed | 20 | 28 | 80 | 147 |
| bump pushed → pin on Open-Games main (lock wait, 4-game CI, merge) | 27 | 50 | 87 | 221 |
| **merged → pinned** | **109** | 171 | 216 | 304 |

Before 11-26 it was far worse (median 245 min, p90 21 h, n=142), mostly the Goblin Cellar and 11-19/22 episodes already in 02b.

Then the bump's own publish of all four games: bump merged → Blobs build median 35 min, Dusk Helm 35, RestoreBound 54 (02b). So **core merge → playable in Blobs ≈ 2.4 h at the median** (sum of medians, estimate).

Bump outcomes over 194 passes: pushed 134, skipped (nothing to pin) 32, failed 15 (`lockfile FAILED to pick up gm-pack-smallscaleint.tgz` ×11, `bump script failed` ×11 lines), deferred because the previous bump's og-merge still held the lock 13 passes (27 log lines). A deferral costs one more loop.

Why it is slow, from the scripts:

- The bump can only start after the stack build and the Netlify deploy of the same pass (serial loop).
- The bump og-merge takes `.og-merge.lock`, runs four games' CI, merges, then **publishes four games while still holding the lock** (`og-merge.sh` line 54, `og-batch.sh` line 145). 15-games-ci measured 57 % of bumps as unable to change any game's shipped code.
- A new core commit cannot be pinned while that og-merge runs (line 96).

## 4. Games: merged → published

02b has the stage numbers (worker PRs: median 8 min, p90 2 h, 523 PR-h). New here: what a publish does, and the attempt record.

**A publish rebuilds what CI just built.** `gm publish` (`commands/publish/index.ts`): new git worktree (line 412) → `pnpm install` in a sandbox (513) → `pnpm run build` (527) → `pnpm run test` (591) → upload (699) → API checks and release gate. CI ran install, typecheck, test, build on the same tree minutes earlier in another worktree (`og-local-ci.sh` lines 20–45), and each game's `build` script runs `tsc` again. Duration of a successful publish (gap between consecutive attempts, estimate, small n): Blobs ~15 min, Dusk Helm ~12, Goblin Cellar ~4.

**Attempts since 11-28 09:07Z** (`publish_checks`, surface `game`, 189 rows to 19:13Z today):

| game | failed a check | passed checks, release gate refused | ok |
|---|---|---|---|
| blobs (private) | 47 | – | 9 |
| dusk-helm (private) | 41 | – | 6 |
| goblin-cellar (listed) | 23 | 14 | 12 |
| restorebound (listed) | 18 | **19** | **0** |
| total | 129 | 33 | 27 |

First failing check: `dependency install` 72 (Blobs 30, Goblin Cellar 22, RestoreBound 18, Dusk Helm 2), `pnpm run build` 28, `asset rights and files` 24 (all Dusk Helm), `source integrity` 3, `pnpm run test` 2.

- 80 attempts were the same failure, on the same commit and game, as the attempt just before. The pattern on 11-28 is three tries per game, about 3 min apart, for every bump: e.g. commit 0a62270b 11:31–12:07, twelve attempts, twelve failures. The 3-try loop retried any failure until it was narrowed to connection errors on 11-29 ~06:2xZ (meta 0715).
- Time in failed attempts: about **11.5 h of the 34 h** (attempt count × median gap per kind: check failures 3.0–4.4 min, gate refusals 4.9–8.0 min; estimate).
- The failure reason does not reach the merge logs: `og-merge.sh`/`og-batch.sh` keep `tail -3 | tail -2` of the publish output. Batch logs of 11-28 show three bare `exit=1 og-publish blobs` lines with blank lines between (`og-merge-batch-20261128T124742Z.log` lines 21–26, `…T210403Z.log` lines 23–28). Meta 1015 names this as why six blockers were found one at a time.

**Listed games: built is not released.** RestoreBound has 60 builds and no release (`games.published_release_id` is null; `releases` has 12 rows, all Goblin Cellar, all 11-29). Every RestoreBound attempt that reached the gate was refused, 19 of 19, with the same verdict (`api.log`: `pii` email address in `games/restorebound/public/sprites.js` line 3811; `rights` on `assets/restorebound/card.png` and `logo.png`, "not vendored"). Every bump and every batch that touches shared files runs that doomed publish again.

**Live now: Goblin Cellar.** Batch `20261129T185416Z` merged PR #1186 and #1187 (Goblin Cellar HUD, tickets #1183/#1184) on green CI. The publish at 18:58Z and the retry at 19:13Z were refused: `rights: games/goblin-cellar/review/1183/hud-update/play-1180x820.png … asset bytes are not in assets.lock.json` (`api.log`, job `j_37889a8a…`). The files are on main (`git ls-tree publish-base/main games/goblin-cellar/review`). The refusal depends only on the files in the commit, so the PR could have gone red before merge. Meta 1915 lists it as "auto_publish_failed, no reason in the log".

**The checks that exist only after merge:**

| check | at PR (og-local-ci) | at publish |
|---|---|---|
| install | plain `pnpm install --frozen-lockfile` | sandboxed install (failed 72×) |
| typecheck, test, build | yes | build and test again |
| boot to a visible frame | yes (`gm check boot`) | – |
| source integrity | – | yes |
| asset rights and files | – | yes (failed 24×) |
| release gate (PII, vendored assets, lock) | – | yes, in the API (refused 33×) |
| play on prod shell | – | hook, after the build is already live |

**Long gaps with no build of a game** (`builds` table): Blobs 27 h from 11-28 07:11, 19 h from 11-22 04:50, 16 h from 11-20 18:39; Dusk Helm 28 h from 11-28 07:34; Goblin Cellar 26 h (11-22), 25 h (11-23), 19 h (11-28); RestoreBound 29 h (11-23), 26 h (11-22), 20 h (11-28).

**How often merged did not reach prod** (worker PR × game, merged → first build containing it): over 6 h: Blobs 14 of 170, Dusk Helm 6 of 129, Goblin Cellar 2 of 10, RestoreBound 2 of 8; over 24 h: 3 in all. For bumps: over 6 h Blobs 16 of 119, Goblin Cellar 73 of 119 (53 over 24 h). "Never" is zero only because a later publish always swept the commit in; for listed games "a build exists" is not "players get it" (RestoreBound: never).

## 5. Verified

**Post-deploy checks per stack deploy** (a log named for the deployed sha exists; counted from each check's first log):

| check | stack deploys since it existed | ran | pass | fail |
|---|---|---|---|---|
| review E2E | 168 | 52 | 34 | 18 |
| play every game in the prod shell | 79 | 44 | 22 | 22 |
| game boot | 99 | 24 | 21 | 3 |
| New Game E2E | 138 | 28 | **0** | **28** |
| voice E2E | 154 | 22 | 7 | 15 |
| paid APIs stay refused | 83 | 76 | 63 | 13 |
| ticket chat | 18 | 6 | 6 | 0 |

Most are path-filtered on purpose, so "ran" under 100 % is expected; the point is the verdicts. A check that has never passed (New Game, 11-19 → 11-29) cannot gate anything. Services on → check finished: median 6–22 min, p90 14–72 min.

**A failed check changes nothing.** The play check passed on stack ec2297006 (13:47Z today), then failed on ca656d8f9 (core PR #1546, Player catalogue restriction; services 14:53Z, log 15:19Z) and on 4da3de9c9 (17:13Z): "Blobs cover: not shown within 30 s (broken)", and the same for Dusk Helm and RestoreBound covers and logos. The Netlify deploys of 14:54Z and 16:57Z are both recorded `frame-check: failed` and `published`. Prod stayed on the failing build; the response is an attention line and a later agent. (Meta 1915 attributes it to a CSP change and a check that looked at the wrong list; core PR #1623 changed the check at 18:46Z. Either way, for 4 h the gate said "broken" and the pipeline kept shipping.)

**Per game build** (02b): 211 of 451 builds have no check log; 166 pass, 39 fail.

**`scripts/meta/prod-freshness.py` blind spots** (read, not run):
- It dates every result line by its log file's mtime (lines 26–31), so an old success in a file that was appended to later looks new.
- It compares against commits under `games/<slug>/` only (line 37); a core bump (`vendor/`) that fails to publish does not make a game stale.
- It reads Executor logs, not prod: it would call RestoreBound fresh after any `exit=0`, and it cannot see "built but gate-refused" except as a failure count.
- It fetches into `FETCH_HEAD` of `~/games/open-games` (line 21), which the project rules forbid for that checkout.

**No "live" time per ticket.** Nothing writes back to the PR or ticket when a commit is on the stack, on Netlify, pinned, published or checked. Core PR #1620 (iPhone "Try again" fix) merged 18:04Z; at 18:52Z the loop found the stack already on d4313f68f (its merge commit), so someone moved the stack by hand, and no log says when. Every number in this note had to be rebuilt by joining five logs.

## 6. Timelines

**A. The publish outage fix chain (11-28 → 11-29).** Cause merged: core PR #1470 "publish games after recorded checks", 11-28 06:44, on the stack 08:46 (122 min), first failed publish 09:07. Fixes, merged → on the stack:

| core PR | what | merged | on stack | wait |
|---|---|---|---|---|
| #1561 | sandboxed install may register in the pnpm store | 00:10 | 00:56 | 46 min |
| #1573 | install may add vendored tarballs | 02:09 | 03:35 | **87 min** |
| #1585 | rights check judges the build's files | 06:03 | 06:39 | 36 min |
| #1589 | sandbox stages loading art | 07:30 | 07:45 | 15 min |
| #1601 | log which gate refused | 07:47 | 08:40 | 53 min |
| #1607 | publish tests with loopback only | 08:28 | 08:40 | 12 min |
| #1608 | release boundary allows Effekseer files | 09:23 | 09:44 | 20 min |

First good Blobs publish 09:47. Of the 9.6 h from the first fix merging to the last one landing, **4.5 h was a merged fix waiting for the loop** (sum of the last column). #1573 merged 17 min into a pass that then ran a 38-min build, a 15-min Netlify deploy and a 13-min bump before sleeping 30 min. Each layer could only be discovered after the previous fix reached the stack, because none of these checks runs anywhere but the prod publish.

**B. Core PR #1609, per-game Demo setting (launch item).** Merged 10:42 → services 11:15 (33 min) → Netlify deferred 11:15 (quiet hours) → deployed 13:31 → pill checked on prod 14:15 (meta 1415). 3.5 h, 2.3 h of it the quiet window and the loop coming round after it ended at 13:00.

**C. Core PRs #1496, #1470, #1501.** Merged 11-28 06:28–07:59 → services 08:46 → quiet hours to 13:00 → `web deploy FAILED` at 14:46, 16:02, 19:51, 20:58, 23:42, 00:56 → deployed 11-29 02:45. 19–20 h.

**D. Games PRs #1186/#1187, Goblin Cellar HUD.** Batch 18:45:24: CI green for [#1185 #1186 #1187], then #1185's head had moved, so all three were dropped ("an earlier PR of its tested set did not merge") → batch 18:54:16: green again, merged → publish refused by the release gate 18:58, again 19:13 → Goblin Cellar's release is stale as of this note. One wasted CI run (9 min), then merged-but-not-live with no rework sent.

**E. Core PR #1620, iPhone "Try again" P0.** Merged 18:04. The loop's next look would have been ~18:10–18:52. Deployed by hand before that; time unknown.

## 7. Findings and fixes

Layer in brackets. Savings are estimates from the tables above.

**F1. Poll-and-sleep deploy [executor-host → aiur].** 29 min median wait per core PR, 242 PR-h in 15 days. Fix: trigger on merge (the daemon already sees the merge; or a `gh run`/webhook; or simply `inotify` on a marker the merge step writes), keep a 5-min poll as a backstop. Saves ~25 min per core PR, ~110 PR-h a week.

**F2. One serial loop [executor-host].** Split into four independent units, each with its own trigger and lock: (a) aiur build/swap, (b) stack build + restart, (c) Netlify deploy, (d) core bump. Post-deploy checks run detached, never inside (b) or (c). Saves the 38–93 min stalls behind aiur builds, ~6 min per Netlify pass, and most of the 14-min median between services on and bump pushed. Core → pinned drops from 109 min to roughly 35 min (estimate: 9 build + 27 bump CI).

**F3. Pending Netlify deploy skipped [executor-host].** Line 79 of `auto-update.sh`: test `.pending-web-deploy` before the "no web diff" short-circuit, and run the deferred deploy from a timer at the minute the cap or quiet hours open, not on the next loop. 10 skipped passes; cap-only wait 83 → ~35 min median (estimate).

**F4. Web deploy failure is a log line [executor-host/core].** After two consecutive failures raise a P0 with the failing check's name (it is already recorded in `publish_checks`). Would have cut the 11-28 episode from ~12 h to ~1 h for three PRs.

**F5. Release gate and publish checks at PR time [core + executor-host].** Add one step to games CI that runs exactly what publish runs short of upload: the sandboxed install, source integrity, `gm check assets` (rights), and the boundary rules of `services/commit/src/boundary` as a CLI (`gm check release`, new). Red goes back to the author as a normal rework. Prevents: Goblin Cellar now, RestoreBound's 19 refusals, Dusk Helm's 24 rights failures, and the one-layer-at-a-time discovery of timeline A. Also run the gate over every existing game before a new rule is switched on (16-game-breakage proposal).

**F6. Build once, publish the CI artifact [core].** CI already builds `dist` for the merged tree. Let `gm publish --from-dist <dir> --sha <merge>` upload it after a hash check, instead of worktree + install + build + test again. Saves ~4–15 min per publish (451 builds in 15 days: ~50 h of lock and CPU, estimate) and removes the "passes CI, fails in the publish sandbox" class entirely.

**F7. Publish outside the merge lock, per game [executor-host → aiur].** Merge, release the lock, enqueue `publish <game>@<sha>` on a per-game queue that keeps only the newest commit. A bump then costs CI time only; four doomed publishes no longer hold merges (11.5 h in 34 h). Pair with: no retry of a deterministic failure, and a per-game circuit breaker (after 2 identical failures stop publishing that game, file one P0 with the verdict, resume when main changes under `games/<slug>/` or the pinned core changes).

**F8. Keep the failure reason [executor-host].** Write the full publish output to `og-publish-<game>-<sha>.log` and put the first failed check or gate verdict in the merge log line. One-line change; it is why six blockers took a day.

**F9. Preview environments that cost no Netlify deploy [core].** The API, games host and rooms already run on this host; only the static app is on Netlify. Serve each stack build of the app from the host as `next.` (and optionally per-PR builds from the PR's CI output) behind the existing ingress. Checks and Kevin's review can use it minutes after merge; the capped Netlify deploy becomes an hourly promotion of an already-checked build. Games already have this shape for PR builds (`executor/shell-local/run.sh`, core PR #1496 live workspace prototypes). Not checked: whether auth cookies and frame-ancestors allow a second app origin.

**F10. Deploy batching rule for Netlify [executor-host].** Promote at most hourly, only a sha whose post-deploy checks passed on `next.`; at quiet-hours end promote immediately at 13:00Z by timer. Under F3 + F9 the cap stops being a wait for verification and only delays the public URL.

**F11. Health-gated promote with rollback [core + executor-host].** Keep the previous stack build directory and the previous game build id. After a switch, run the real-path smoke (owner on WebKit: core #1619); on failure switch back and mark the sha bad. For games the API already has releases with `restores_release_id`; for the stack it is a symlink flip. First remove or fix checks that never pass (New Game 0 of 28, voice 7 of 22), since a rollback gate needs a check that is green when prod is fine.

**F12. Live timestamps on the ticket [aiur + core].** One event stream, written by the deploy steps: `on_stack`, `on_app`, `pinned`, `published:<game>:<build>`, `released`, `verified:<check>`, each with sha and time, posted to the PR and stored by aiur as ticket facts. `prod-freshness` then reads facts (what prod serves, from the API) instead of log mtimes, and the cycle-time dashboard gets merged → live → verified for free.

## 8. Could not measure

- Publish attempts before 11-28 09:07Z: `publish_checks` did not exist; earlier failure counts are the log-based lower bounds in 02b.
- Why `dependency install` failed 72 times, per attempt: the table stores names, not output; meta 0230/0415 say sandbox read-only errors.
- The first five `web deploy FAILED` causes of 11-28: the deploy log is overwritten each run; "source integrity" is recorded only for the sixth.
- How long the frame check takes when it passes (one deploy log sample, a failing one at its 300-s limit).
- Whether Netlify draft (non-prod) deploys consume the scarce credits; that decides between F9 on the host and Netlify previews.
- Hand deploys and hand publishes: they leave no line in `auto-update.log` (#1620 today), so some "merged → services" values are too long.
- Whether each `service … DOWN after restart` line was a real outage or a slow start.
- Verified-on-prod for the real path (owner, iPhone Safari): no such check ran in the window; the Chromium play check was green on days the real path was broken (core #1619).
- Ask → filed and everything before merge: other lenses.

## Verification

Adversarial check of the findings above, 2026-11-29 ~20:00Z. Read-only. Numbers were re-derived from `executor/auto-update.log`, `notes/02b-core-prs.csv`, the API database (`mode=ro`), `~/ogm-stack.api.log`, `~/ogm-stack.commit.log`, the QA logs and the scripts as they stand now. 6 GitHub API calls. My scripts: `~/.cache/ogm-cycle-time/20v/` (`f1.py`, `f1b.py`, `f2.py`, `f8.py`, `m3.py`).

Labels are the F numbers of section 7; §3 is the core → pinned finding of section 3, which has no F number.

Verdicts: **confirmed** (number and cause hold), **corrected** (measurement holds, but a number, the cause or the fix is wrong), **unverifiable**.

| # | Finding | Verdict | What changed |
|---|---|---|---|
| F1 | Merged core change waits for a sleeping loop | corrected | Wait numbers reproduce exactly. The saving is overstated and needs F2. |
| F2 | The loop is one serial chain | confirmed | "109 → 35 min" also needs F1; alone about 64 min. |
| §3 | Core fix takes ~2.4 h to reach a game | corrected | Stage numbers reproduce. The 75 min saving is the same minutes as F1 + F2. "57 % of bumps skippable" is 27 % per the check in 15-games-ci. |
| F5 | Release gate and publish checks first run after merge | corrected | Counts reproduce. The cause is wrong: a PR-time gate already exists and is ignored; the 129 check failures came from one core change, not from games PRs. |
| F7 | Failed publishes repeat blindly | corrected | The blind retry was removed on 11-29 06:32Z. What is left is republishing known-refused games. |
| F6 | Publish rebuilds what CI built | corrected | Code confirmed. The proposed fix removes a deliberate guarantee. Durations unverifiable. |
| F8 | Failure reason discarded | confirmed | Wrong line cite. Part built since core PR #1601. |
| F3 | Pending Netlify deploy skipped | corrected | 10 passes reproduce. The 401-min example is wrong; the bug is rare since 11-22. |
| F4 | Web deploy failed silently for 10 h | corrected | Timeline confirmed. A check for these lines exists; the watcher that runs it was dead. |
| F11 | Post-deploy checks do not gate | corrected | Counts confirmed. New Game's check did not fail 28 times; it never ran. |
| F9/F10 | Quiet hours and the cap delay verification | confirmed (timeline); saving unverifiable | |
| F12 | No live timestamp per ticket | corrected | A record of the hand deploy exists. Cause stands. |

### F1. Sleeping loop: corrected

- Reproduced (n=400): merged → detect median 29.0, p75 46.0, p90 72.7, max 285.5 min, 242 PR-h; detect → services median 8.7; merged → services median 40.2. Eras 29.1 / 31.4 / 25.3. Worst cases match (core PRs #1249 285 min, #1500 160, #1547 145). `sleep 1800` is at `auto-update.sh` line 119. No trigger exists: the systemd unit `ogm-auto-update` only starts the loop.
- Correction 1, the saving. 284 of the 400 PRs merged while the loop was idle (137 PR-h of the wait, median 22 min). 116 merged while the loop was busy in a pass (105 PR-h, median 46 min). A merge trigger alone removes only the first group. The second group needs the split in F2. (Estimate: "idle" = a gap of 29.5 min or more between stamped log lines; the build before `services on` writes no line, so some idle time is really build time.)
- Correction 2, arithmetic. 25 min × 187 PRs a week is 78 PR-h, not 110. 110 is the whole wait (242 h ÷ 15 × 7). Trigger alone: about 64 PR-h a week (estimate).
- Caveat on the fix: a build per merge is about 27 a day against about 13 now, and every one restarts all four services (see "Missed" 2). Trigger with a debounce and skip the restart when no service changed.
- These are PR-hours after merge. The "5 h to finish" measure ends at merge, so this wait sits on top of it.

### F2. Serial chain: confirmed

- Reproduced: detect-to-detect gap median 79, p90 190, max 896 min (196 detects). Services → web deployed median 9.4, p90 23.8, max 32.3 (n=81). Services → bump pushed median 13.3, p90 46, max 174 for the 78 passes with no web deploy (16.0 over all 134).
- aiur stalls confirmed at `auto-update.log` lines 20966–20991 (11-28 13:48:50 → 14:26:58), 21297–21327 (21:46:43 → 23:19:27), 21481–21501 (11-29 04:19:50 → 04:59:47).
- Code lines 33, 81, 85, 117 say what is claimed.
- "Core → pinned falls from 109 to ~35 min" holds only with F1 as well. Split alone: about 34 + 3 + 27 = 64 min (estimate).

### §3. Core → pinned → game: corrected

- Reproduced: 11-26 on, n=51: merged → services 34, services → bump pushed 20, bump pushed → pinned 27, merged → pinned median 109, p90 216, max 304. Before 11-26: median 245, p90 1,250 min (n=142). `in flight` lines 27, `lockfile FAILED` 11. Bump outcomes by my count: pushed 134, nothing 34, failed 14, deferred 13 (196 passes).
- The 75 min saving is not additional to F1 (25 min) and F2 (109 → 35): they are the same minutes. Count once.
- 2.4 h adds a median from 11-26 on (109) to a median over all 15 days (35). It is an estimate, as stated.
- "Skip CI and publish for games a bump cannot change": the verification in 15-games-ci cut the safe share from 57 % to 27 % (33 of 120), because three of four games run the vendored `gm build assets` in `prebuild`.
- Wrong cite: `og-merge.sh` has 22 lines. The publish loop is line 19, not 54. `og-batch.sh` line 145 is right.

### F5. Release gate first runs after merge: corrected (cause)

Counts reproduce: 189 attempts; 129 failed a check, 33 gate-refused, 27 ok. First failing check 72 / 28 / 24 / 3 / 2. RestoreBound 19 of 19 refused, 60 builds, no release. Goblin Cellar refused 18:58 and 19:13.

Two corrections change the fix.

1. **A PR-time release gate already exists and reported the Goblin Cellar problem before merge.** The commit service posts a check run `ogm/boundary` on every Open-Games PR (`~/ogm-stack/services/commit/src/boundary/poller.ts`, `check-run.ts`). Games PR #1186 (Goblin Cellar counters) carried `ogm/boundary: FAILURE, 8 boundary problems` at its head before the batch merged it at 18:56Z. The eight problems are the eight review screenshots the gate then refused. `og-batch.sh` and `og-merge.sh` never read GitHub checks; they merge on their own local CI.
   Nobody reads it because it is red almost always: of the last 60 merged games PRs, all 31 bumps and 23 of 29 worker PRs were red. Two standing false reds: bump PR #1179 fails on "a pull request may only change one game folder" (no bump or shared-file PR can ever pass that rule), and worker PR #1121 (Blobs host Back) fails on "blocklist unavailable" (the commit log has 118 `boundary blocklist unavailable` warnings and 16,757 `boundary-poll-error` lines).
   So the fix is not a new CLI check first. It is: remove the two false reds, then make the merge step refuse a PR whose `ogm/boundary` is red. A local CLI of the same rules is still useful for workers before they push.
2. **The 129 check failures were not caused by games PRs.** They form one sequence per game: `dependency install` (11-28 09:07 → 11-29 03:06), then `pnpm run build` (03:31 → 11:03), then `test`, then `source integrity`. Dusk Helm's 24 `asset rights and files` failures ran 11-28 09:15 → 11-29 00:27. All of it is core PR #1470 (publish after recorded checks) and the seven core fixes of timeline A. A games-CI step using the same publish code would have turned every games PR red for 25 h; it would not have prevented the outage. The missing gate is on the core side: a core change to the publish path reached prod without one rehearsal publish of a real game.
3. Of the 33 gate refusals, only 2 were caused by a PR's own content (Goblin Cellar today). 19 have no recorded reason (before core PR #1601). 10 are RestoreBound's standing content. 2 are the Effekseer rule bug that core PR #1608 fixed. So "57 refusals and rights failures prevented by a PR-time step" is wrong: a PR-time step prevents about 2 of them. "Run a new rule over every existing game before switching it on" and a rehearsal publish in the core deploy cover the rest.

### F7. Blind repeats: corrected (already partly fixed)

- My count is 89 identical repeats of 162 failed attempts (the note says 80; the definition differs slightly). Commit 0a62270b: twelve attempts, twelve failures, 11:31 → 12:07, confirmed.
- **83 of the 89 happened before 11-29 06:32Z**, when the retry was narrowed to connection errors (file times of `og-merge.sh` and `og-batch.sh`; the code at `og-merge.sh` line 19 and `og-batch.sh` line 145 now breaks on any other failure). After it: 6 repeats in 51 failures. "Never retry a deterministic failure" is built.
- What remains is the circuit-breaker case: each bump and shared-file batch republishes games known to be refused. RestoreBound was built and refused 19 times between 03:57 and 18:41, about 5 min each (estimate from gaps), about 1.6 h of lock.
- "46 min per bump of lock hold" includes the bump's CI (start → merged median 17 min, 02b). Publishing is about 29 min of it.
- The 11.5 h figure: by my gaps 124 × 3.8 + 33 × 5.2 min = 10.7 h. Same size; still an estimate, and it describes the outage, not a normal day.
- Publish still runs inside `.og-merge.lock`. That part of the fix is not built.

### F6. Publish rebuilds: corrected (fix)

- Code confirmed: `publish/index.ts` line 412 (worktree add), 514 (`install --frozen-lockfile --offline`), 528 (build), 591 (test). `og-publish.sh` line 9 raises the timeout to 90 min.
- The rebuild is deliberate. Publish builds from the commit in a sandbox with an offline install and records `source integrity` and `production build integrity`. Uploading a dist that CI built outside the sandbox would drop that guarantee. A fix that keeps it: run the sandboxed build once, at CI time, and let publish upload that artifact by hash.
- Durations (15 / 12 / 4 min) and the 50 h total: unverifiable from what is logged. 453 builds since 11-15 confirmed.
- The 72 install failures belong to the core outage (F5 point 2), not to a standing "green in CI, red in the sandbox" class.

### F8. Failure reason discarded: confirmed

- `tail -3` then `tail -2`: `og-merge.sh` line 19 (not 54) and `og-batch.sh` line 145. `og-merge-batch-20261128T124742Z.log` lines 21–26 show three bare `exit=1 og-publish blobs`. Today's batch log shows only `reason: auto_publish_failed`.
- Part built: since core PR #1601 (on the stack 11-29 08:40Z) the gate verdict is in `~/ogm-stack.api.log`, and the first failed check is in `publish_checks`. Neither reaches the merge log or the attention line.

### F3. Pending Netlify deploy skipped: corrected

- The 10 passes reproduce exactly (same timestamps). The code path is as described (lines 66–69 and 79).
- Cost of each skip: the deploy landed in the next pass, 2 to 58 min later. The 11-29 05:06 case deployed at 05:19.
- 9 of the 10 were 11-19 → 11-22. One since.
- The 401-min example (11-22 17:25 → 11-23 00:05) is wrong. No pass ran between 17:25 and 22:05 (the loop was stuck), the deploy at 22:50 FAILED (log line 16246), and the deploy at 00:05 was by hand for a P0. It is not a starved pending deploy and it is not failure-free.
- "Median 83, p90 132, max 401 (n=23)" for cap-only episodes does not reproduce. 83 is the median of all 36 episodes (83 / 185 / 1,079 reproduces). Cap-only by my split: n=31, median 71, p90 105, max 162.
- Saving now: 8 cap-only episodes since 11-22. About 35 min each is about 5 h a week (estimate). Real, small.

### F4. Web deploy failed silently: corrected (cause)

- Timeline confirmed: six FAILED lines at log lines 20994, 21038, 21192, 21240, 21330, 21386, each 1–4 s after `services on`. Netlify ledger: nothing between 11-28 06:42 and 11-29 02:41. Core PRs #1496, #1470, #1501: 1,218 / 1,201 / 1,126 min merged → web.
- "Only writes a log line" is not the whole cause. `executor/stack-health.sh` line 10 already reports any `FAILED` line in `auto-update.log`. It only runs when the Executor session runs an audit. `docs/meta/2026-11-28/` has four passes (00:00 to 06:00) and the next is 11-29 02:30: the watcher was dead for the same 20 h. The systemd audit `scripts/meta/host-pipeline-health.sh` has no rule for these lines.
- Fix that matches: put the FAILED and publish-outcome rules into the systemd audit, which does not depend on a Claude session. Keeping one deploy log per sha still stands.

### F11. Post-deploy checks: corrected

- Counts confirmed: review 34 of 52, play 22 of 45 logs (note says 44), voice 7 of 22, paid APIs 63 of 76, game boot 21 of 25, ticket chat 6 of 6. App rows 14:53 and 16:55 today are `frame-check: failed`, `published`. `deploy.sh` runs both checks after the upload and only reports attention.
- **New Game E2E did not fail 28 times. 27 of its 29 logs say `missing API, repository, internal token or QA session configuration`.** The check has never run. The fix is to give the hook its configuration, not to repair a failing check.
- "No kept previous build" is only shown for the stack. Game releases have `restores_release_id`. Whether Netlify's own previous deploys can be restored without credits was not checked.

### F9/F10. Quiet hours and cap: confirmed (timeline)

- Core PR #1609 (Demo setting): merged 10:42:19, services 11:15:46, deferred, deployed 13:31:09 (169 min). Log lines 21592, 21638, 21719, 21838 are as cited.
- The cap and quiet hours are Kevin's rules (11-26). The proposal to serve an uncapped `next` origin from the host is reasonable; its saving is unverifiable until someone checks auth cookies and frame-ancestors on a second origin.

### F12. No live timestamp: corrected

- A record exists: `git -C ~/ogm-stack reflog` shows the hand checkout of d4313f68f (core PR #1620, iPhone "Try again") at 18:14:31Z, 10 min after the 18:04:04Z merge. The service restart time is still unrecorded.
- `prod-freshness.py`: fetch into `FETCH_HEAD` is lines 21–22, mtime dating line 27, `games/<slug>` only line 36.
- The cause (nothing writes deploy facts to the PR or ticket) stands.

### Missed by this lens

1. **The PR-time gate exists, is red on 54 of 60 merged PRs, and the merge step ignores it** (F5 above). This is the direct cause of today's Goblin Cellar refusal.
2. **18 % of stack updates restart every service for nothing.** Of 196 updates since 11-15, 35 changed nothing under `services/` or `packages/` (18 docs, skills or scripts only; 17 web only). Each still ran a full install and build (median 8.7 min) and killed and restarted the API, commit, games host and rooms. The log has 28 `service api DOWN after restart` lines. Fix: restart only the services whose inputs changed.
3. **The stack build is a full rebuild every time.** One sample, today 19:37Z: install 20 s, `pnpm -r build` 6 min 4 s, voice build 48 s, restart 52 s. No incremental build. With a merge trigger (F1) this becomes the whole wait.
4. **The loop also stalls on the publish lock.** Today no pass logged between 17:10 and 18:52 (102 min, sleep is 30). Core PR #1620, a P0, would have waited 48 min; by hand it took 10. Cause not proven; the blocking `flock` at line 85 behind the bump's four publishes is the likely one.
5. **Detection depends on one Claude session.** The publish outage and the web deploy failures both ran through the 20 h with no hourly pass (11-28 06:00 → 11-29 02:30).
6. **Review media in game folders will break the next listed game.** Open-Games main carries 2,707 files under `games/*/review/` (Blobs 1,702, Dusk Helm 994, Goblin Cellar 9). The gate refuses exactly this for a listed game. Blobs and Dusk Helm are private, so nothing fails yet.
7. **Core has no rehearsal publish.** A change to `gm publish`, the sandbox or the gate rules goes live on the stack with no trial publish of a real game. That, not games CI, is what let core PR #1470 stop every game for 25 h.

### Could not check

- Successful publish durations per game, and the 50 h of rebuild time.
- Why the first five web deploys of 11-28 failed.
- Whether a red play check today meant the app or the check was broken.
- Share of the 8.7 min build that a build cache would remove (one sample).
