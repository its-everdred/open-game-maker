# Experiment pre-registration: shared core, request-only bumps + per-game pins

## Morning summary (updated 2026-12-03 23:40Z; descriptive, the confirmatory read is T0 + 7 d = 12-10 17:17Z)

| Ticket | Before (baseline 11-19 → 12-03 05:00Z) | After (so far) | Status |
|---|---|---|---|
| **og#1364** per-game pins (+ og#1393 selective `bump-core.sh`, merged 23:24:22Z) | every bump moves all 5 pins and republishes all 5 games | 3 bumps since (#1351, #1385, #1395): each moved 5 of 5 pins, 5 of 5 games published | **pending:** a requested bump after 23:24Z whose core diff touches fewer than 5 games |
| **core#1873** bumps only on request (live 10:09:15Z) | 26 % of merges are bumps; 9.6 bump pushes/day; bump run in flight 56 % of hours | `core-bump-metrics.py` 10:09–23:40Z (13.5 h): 2 bump pushes, both requested (#1385, #1395), 0 unrequested; bump share 2 of 20 merges (10 %); bump run in flight 7 of 14 h (51 %); bump start → last publish n=2, median 209 min (the script counts #1395 from its killed 21:03Z start; from the 21:18Z restart it is 135 min); bump publishes 10 ok / 0 fail; game PR publishes 4 / 6 (67 %); game PR open→merge median 184 min (n=18) | **measured (mechanism)**; rates n<10 until 12-10 |
| **core#1874** rebuild/publish only affected games (host 14:15:54Z) | every bump and game batch republished every game | 2 bumps selected 5 of 5 (all pins moved, correct); scripts-only batch #1396 published 0 games | **measured** for non-game PRs (0 publishes); **pending** for a partial bump |
| core#1941 publish asset cache (merged 18:42:59Z, host 19:27Z) | Blobs `gm build assets` 8.8 min empty cache; fill runs: Blobs install+build 7.7 min, Dusk Helm 14.4 min | Blobs reuses (no asset change in either): lock → kept cache written 9.0 min (#1397, load ~105) and 15.0 min (batch #1372+#1399, load ~75) vs 10.5 min on the 22:08Z fill run; wall 18.7 and 25.5 vs 17.5 min | **measured (Blobs, n=2): no consistent saving** (−1.5 and +4.5 min); Dusk Helm reuse pending |
| core#1940 publish lock wait / wall time | Blobs 43 min queue + 27.5 min work (#1385) | #1395's five publishes waited 0; Blobs batch publish 00:25Z waited 0 (its automerge twin coalesced) | **pending:** PR #1957 merged 01:12:38Z but changes publish preparation only (per-game card index cache, sparse checkout), not the `.og-publish.lock` queue; the queue part stays open on #1940. Lock wait needs a contended publish; #1957's prep saving is read from the first Blobs publish after it reaches the host gm |

Kevin's handoff 2026-12-03, sections 5 and 11. Owner: OGM Claude (NUC metrics lane). Registered 2026-12-03 ~07:50Z,
before any post-period result was read. Format follows the `aiur-experiment` spec mode (preregistration.v1 fields); it is
not yet in the Experiments store (see "Registration" at the end).

## Treatment

| Part | Change | Status at registration |
|---|---|---|
| T1 | **core #1873** (PR #1878): `auto-update` bumps Open-Games' core only on an explicit request, and skips a request when no vendored package changed | PR merged 2026-12-03 06:05Z. **Not yet installed** on the host: the running `executor/auto-update.sh` has no request gating (checked 07:35Z); the last automatic bump run started 02:49Z |
| T2 | **open-games #1366** (for issue #1364): each game pins its own core version set | merged 2026-12-03 06:38Z (`ea3059886`) |

**Not part of this treatment:** core #1874 (rebuild and republish only the games whose core changed, SC-3). Until it
lands, a requested bump still runs CI for every game and republishes every game. It is a separate later experiment and a
confounder here (below).

## Hypothesis

With bumps made on request only and each game on its own pin, core bumps stop being a large share of Open-Games merges
and stop holding the merge lock most of the day, and this does not make game publishes slower or less reliable.

## Baseline (frozen)

Window **2026-11-19 00:00Z → 2026-12-03 05:00Z** (341 h, 14.21 d), the shared-core.md §2 window. Computed with
`scripts/meta/core-bump-metrics.py --start 2026-11-19T00:00Z --end 2026-12-03T05:00Z` at `1e2fd92e8`; the output is
in the appendix (sha256 prefix `8bea9c19f23f8045`). The guardrails use the ticket baseline in `baseline-metrics.md`
(window 2026-11-19 05:00Z → 2026-12-03 05:00Z, definitions aligned with PC-Aiur).

## Metrics

| Role | Metric (script line) | Definition | Baseline (n, window as above) | Expected direction | Success threshold |
|---|---|---|---|---|---|
| **Primary** | Bump share of merges (`[A]`) | merged open-games PRs with head `executor/core-bump` ÷ all merged open-games PRs | **110 / 424 = 26 %**; 7.7 bumps/day | down | **≤ 10 %** of merges **and** ≤ 2 bumps/day |
| Secondary 1 | Bump-lock hold % (`[B2]` in flight) | wall-clock hours with a bump run in flight (last `og-merge started for bump PR` → merge or last publish, union of intervals) ÷ window hours | **190 of 341 h = 56 %** | down | **≤ 15 %** |
| Secondary 2 | Publish time (`[B2]` start → last publish) | (a) summed bump-run hours per day; (b) per run, start → last publish | (a) **200 h / 14.21 d = 14.1 h/day**; (b) n = 110, median 75, p90 135 min | (a) down; (b) unchanged until #1874 | (a) **≤ 4 h/day**; (b) median no more than 25 % above 75 min |
| Secondary 3 | Bump publish success (`[D]` bump total) | `exit=0 og-publish <slug>` ÷ all `exit=<n> og-publish` lines in each bump's final og-merge log | **198 ok / 333 = 59 %** (Blobs 68 %, Dusk Helm 58 %, Goblin Cellar 60 %, RestoreBound 48 %) | up or unchanged | **≥ 59 %**, reported only when n ≥ 10 publishes; below that, descriptive |
| Guardrail | Game-PR publish success (`[D]` game total) | same, in game-PR batch logs | 71 / 105 = 68 % | not down | ≥ 60 % |
| Guardrail | Game PR open → merge (`[B3]`) | merged non-bump open-games PRs | n = 314, median 199 min | not up | median ≤ 240 min |
| Guardrail | Games creation → final merge, p50 (baseline-metrics.py) | tickets closed in the window with a merged PR | n = 147, p50 23.4 h | not up | p50 ≤ 23.4 h |
| Guardrail | Games abandoned tickets (baseline-metrics.py) | closed in the window with no merged PR | 27 per 14 d | not up | ≤ 27 per 14 d, prorated |

Also reported, not tested: bump requests consumed and retained (`[A2]`); bump pushes per day (baseline 9.6/day); bumps
with no vendored change (baseline 26 of 109 pairs; should now be 0, since T1 skips them); games with a pin older than
14 days (the cost side of per-game pins).

**Statistics.** One primary, α = 0.05, one-sided (a decrease). The test compares the two proportions of bump merges,
run by the Experiments engine (X4) when registered; no p-values or power are computed by hand here. Secondaries use
Benjamini-Hochberg at q = 0.10. Guardrails are pass/fail on the thresholds above. Minimum detectable effect worth
acting on: the bump share halved (26 % → 13 %), in percentage points of merges. Planned n: copied from X4's baseline
power plan at registration, not estimated here.

## Window

- **T0** = the later of (a) the #1873 patch running in the live `auto-update` loop, confirmed by its post-deploy check
  (a requested bump and a retry seen in `auto-update.log`), and (b) T2's merge (06:38Z 2026-12-03). T0 is recorded in
  this document when (a) happens.
- **Post period:** T0 → T0 + 7 days, run with the same script and the same definitions. Rates are per day, so the 7-day
  post period compares with the 14-day baseline.
- **Minimum sample:** if fewer than 100 open-games PRs merge in the 7 days, extend to 14 days (decided now, not after
  looking). One confirmatory read at the end; any earlier look is descriptive and does not stop the experiment.
- **Exclusions (fixed now):** the hours between T2 and T0, when per-game pins were live but bumps were still automatic,
  are excluded. Migration PRs that only move games onto their first pin count as normal game PRs (they are real merges)
  and are listed by number.

## Decision rule

- **Retain:** the primary meets its threshold, no guardrail fails, and secondary 1 meets its threshold.
- **Revise:** the primary passes but a guardrail fails (for example, publish success drops because games drift onto old
  pins). Fix the cause and re-run for 7 days.
- **Revert:** the primary fails while bumps still run automatically (T1 not working), or a guardrail fails in a way the
  treatment caused and cannot be fixed within the revise round.
- **Inconclusive:** a confounder below changes the workload or the publish path mid-window. Say so and re-run the
  window; do not report it as a win.

## Confounders (each gets a row in the report)

1. **core #1874 (SC-3) landing in the window** changes which games are rebuilt and republished. If it lands, split the
   post period at its install and report the part before it as this experiment.
2. **`publish-skip.txt`** suppressed Dusk Helm and RestoreBound publishes in the baseline (24 and 23). RestoreBound left it
   on 12-02. Any change to that file changes publish counts and success; report publish success per game.
3. **Dusk Helm hold** (`hold:after-monday`): resuming Dusk Helm work raises game-PR volume, which lowers the bump share
   without any bump change. Report bump counts per day beside the share.
4. **Launch-week workload.** The baseline includes the Monday 11-30 launch push; the post period follows it. Report merged
   game PRs per day in both periods.
5. **og-merge lock release before publishing** (12-02) already shortens lock holds for the baseline's last day; the
   post period has it throughout. It lowers secondary 1 a little without T1.
6. **Host-latest `gm` and host services** (publish checks, QA hook, games host) change with every core deploy and affect
   publish success for every game, whatever its pin.
7. **Host faults:** the /mnt/data SSD fault (12-03), load spikes and daemon restarts can fail publishes and stretch lock
   holds. Log them from the hourly health records.
8. **Aiur changes** from PC-Aiur's simplification work (lifecycle, dispatch) change how fast game PRs reach the merge
   step. Record the aiur version at T0 and at the end.
9. **Request volume:** request-only bumps are only as rare as the requests. Count who requested each bump and why; a
   share that stays low because nobody asked while games needed a core fix is a guardrail problem, not a win.
10. **Log limits** (same in both periods): reruns overwrite a bump's og-merge log, so publish attempts are undercounted;
    no PR-ready time is logged, so lock wait per game PR stays an upper bound.

## Registration

- Blind: written from the spec, the two baselines and the shared-core plan only. No post-T2 outcome was read.
- Not yet in the Experiments store. When PC-Aiur confirms the shared-core experiment belongs there, register it with
  `aiur experiments create` and `freeze` (or `import-baseline` with the appendix), then copy planned n from X4 into
  this document. Any later change is an amendment with its reason, kept beside this original.

## Install log (host changes, in order; UTC, 2026-12-03)

Every host change to the bump, merge and publish path during the experiment, so the confounders are datable. Live files
are in the Executor folder (`executor/<file>`); each was written as a new file and `mv`-ed over the old one, with a
`.bak-20261203T-*` copy kept beside it.

| Time | Change | Effect on the metrics |
|---|---|---|
| 06:34:32 | `auto-update.sh`: bump commit stages `games/*/package.json`, and the lockfile check reads the target set `vendor/core/<sha12>/` (per-game layout of #1366) | none on counts; without it the first bump after #1366 would have pushed without the game manifests |
| 06:38 | T2: open-games #1366 merged (per-game pins) | treatment |
| 07:33:39 | `og-batch.sh`: releases `.og-merge.lock` after its merges, before its publishes (as `og-merge.sh` has since 12-02). First batch on it: 09:42 | confounder 5 widened: lowers lock hold and bump wait without T1. Bump wait (`[B4]`) before: median 60, p90 132 min (n = 33, baseline window) |
| 08:07–08:19 | one-shot bump (`bump-once.sh`) and the loop's red-bump re-run started og-merge for #1351 at core `baf8d09f4` | last pre-T0 bump |
| 09:35:55 | T1 file installed: core #1878 patch applied to the live `auto-update.sh` (`patch --fuzz=0`, hunks at offset +1 after the 07:03Z ogm-aiur-build PATH edit; `bash -n` clean) plus `executor/core-bump-request.sh` | none until the loop re-execs |
| 09:39:14 | the loop pass already in memory (pre-patch code) was stopped from bumping: its bump subshell, waiting on `.og-checkout.lock`, was killed | prevents one unrequested bump to `478703456` |
| 09:39:24 | open-games #1351 merged (bump to `baf8d09f4`; carries the Goblin Cellar ffmpeg fix, core #1835) | counted before T0 |
| **10:09:15** | **T1 running**: `re-exec edited copy` in `auto-update.log`; that pass and later ones log no bump without a request | |
| 14:03:30 | `ogm-host-steps` stopped so no new batch could start during the install | no game batches 14:03–14:16 |
| **14:15:54** | **core #1874 host patch installed** (PR #1888: `og-local-ci.sh`, `og-batch.sh`, `og-merge.sh` patched with `--fuzz=0`; the og-batch lock release re-applied by hand on top; `og-affected-games.ts` beside them). Batch 1276 was in its publish phase only (lock already released). `ogm-host-steps` started again 14:16 | confounder 1: the post period splits here. `publish-skip.txt` is no longer read by the merge pipeline (left in place, not deleted) |
| 14:16:19 | #1873 post-deploy check, step 1: `core-bump-request.sh 1873` (target main) | a requested bump |
| 14:42–15:27 | the loop took the request after its web deploy (`.core-bump-active` = core `6c3ec47c8`), vendored set `6c3ec47c809b`, and pushed bump PR #1385 with every game's manifest (the 06:34Z fix): `core bump PR updated`, `og-merge started for bump PR` at 15:27:13 | first requested bump |
| 16:31:54 | bump PR #1385 merged (CI green for all five games) | |
| 16:27 → 17:17 | the stack moved to `ade48ee37` meanwhile; the request kept its recorded core `6c3ec47c8` (no second bump to the new main) | request retained across passes |
| **17:17:08** | **#1873 post-deploy check complete**: `requested core bump merged; request consumed`; `.core-bump-request` and `.core-bump-active` gone | **T0 = 2026-12-03 17:17:08Z** |
| 15:34 | og-merge 1385 under #1874: `selection: 1` = blobs, dusk-helm, goblin-cellar, house-of-loki, restorebound (every game's pin moved) | |
| 17:55 | publish profile filed: core #1940 (P1, publish wall time), core #1939 with PR #1941 (per-game publish asset cache). Not installed; it reaches the host gm with the next stack deploy after merge | lowers publish time per affected game (secondary 2b, bump run start → last publish) once deployed: a confounder for the post period, date it at deploy |
| declined | core #1850 web-release gate (`ogm-auto-update-web-gate.patch`) | not installed (decision 2026-12-03 ~13:40Z); root cause moved to core #1909 |

**core #1850 declined** (decision 2026-12-03: the API must stay compatible with the live web build instead; core #1909). The runbook's install rule is to compare the live `auto-update.sh` with the patch's target hash
(`01863814…`, the 04:05Z file) and to rework the patch if it differs. The live file differs (07:03Z PATH edit, RPC
timeout, the per-game-set fix and #1873). The hunks have no context lines, so the first one applies one line early,
before the fetch, unless its line numbers are moved by hand (done in a scratch copy: it then lands after the fetch and
`bash -n` passes). The gate also never starts a web deploy: any service or package change holds the API until someone
deploys the web by hand, and web deploys are capped at one an hour and none 23:00–05:00 Pacific. Installing it now
(quiet hours) would freeze API releases until a manual web deploy. It needs a reviewed patch against the current file
and a decision on who deploys the web first.

**T0 = 2026-12-03 17:17:08Z**: the requested bump (#1385) was pushed, merged and its request consumed. Its CI was green, so
the red-bump retry path did not run; the retry seen is the request being kept across loop passes while main moved and its
og-merge ran, until the merge. Request to push took 71 min (14:16 → 15:27: the loop finished a web deploy, then vendored
the set under load ~85). The post period runs T0 → T0 + 7 d.

### After sample 1 (descriptive, not the confirmatory read)

#1878 running for 6 h (10:09:15Z → 16:10Z, before T0 is set). No bump ran without a request; the only bump push is the
14:16Z verification request. Rates over 0.25 d are noisy and are not compared with the baseline.

```
WINDOW 2026-12-03 10:09Z -> 2026-12-03 16:10Z (6 h, 0.25 d)
[A] merged open-games PRs: 11; core-bump PRs: 0 (0%); 0.0 bumps/day
    bumps merged per day: {}
    bump PR open->merge: n=0
    core main first-parent commits in window: 10
    consecutive bump pairs: 0; no change in any vendored package: 0; no change in game-runtime packages: 0
[B4] bump wait, first deferral -> og-merge start: n=0
[A2] auto-update in window: bump pushes 1 (4.0/day); og-merge starts 1; red-bump reruns 0; deferrals 0; skipped (no vendored change) 0; requests consumed 0, retained 0
[B] lock hold game-batch: n=3 median=63 p90=244 max=244 min; total 5.6 h
[B2] bump final run start->merge (lock wait + CI of every game): n=0
[B2] bump final run start->last publish: n=0; summed 0 h
[B2] wall-clock hours with a bump run in flight: 0 h of 6 h (0%); with a game batch in flight: 5 h
[B3] game PR open->merge: n=11 median=258 p90=2265 max=2556 min
[B3] game PRs with a bump run in flight while open (lock-wait upper bound): 0/11; overlap n=0
[D] publish game blobs          ok=1 fail=0 (100% ok)
[D] publish game goblin-cellar  ok=0 fail=1 (0% ok)
[D] publish game house-of-loki  ok=2 fail=0 (100% ok)
[D] publish game restorebound   ok=0 fail=1 (0% ok)
[D] publish game total ok=3 fail=2 (60% ok); attempts 19.9/day
[D] publishes skipped by publish-skip.txt: {'dusk-helm': 1}
[C] standalone og-publish blobs: n=2 median=48 p90=53 max=53 min
[C] standalone og-publish goblin-cellar: n=1 median=14 p90=14 max=14 min
[C] standalone og-publish restorebound: n=1 median=28 p90=28 max=28 min
[C] vite build step dusk-helm: n=2 median=2.0 p90=2.5 min
[C] vite build step goblin-cellar: n=2 median=0.8 p90=1.0 min
[C] vite build step house-of-loki: n=1 median=0.4 p90=0.4 min
[C] vite build step restorebound: n=2 median=0.3 p90=0.4 min
```

### Per-ticket before/after, cycle 2 (descriptive, 2026-12-03 ~17:50Z)

Same script and definitions as the baseline (`core-bump-metrics.py --start <install> --end 2026-12-03T17:24Z`), one
window per install. Every window is under half a day. Rows marked **n<10** are anecdotes, not a comparison. The
confirmatory read stays at T0 + 7 d. Bump #1385's publishes were still running at the window end (1 of 5 done at
17:47:48Z). So `[B2] start->last publish` (65 min) and `[D] bump` (no lines) understate that run. Its real figure so far
is merged 16:31:54Z, with Blobs live 76 min later and four games still queued.

**open-games #1364, per-game pins** (merged 06:38Z; window 06:38–17:24Z, 10.8 h). 18 open-games merges, 2 of them
bumps (11 %; baseline 26 %, **n<10** bumps): #1351 was the last automatic bump and #1385 was the first requested one.
The pins have not yet produced a partial bump. #1385 moved all five games' pins, so its selection was all five games
(`selection: 1`), the same as a pre-#1364 bump. No game can have a pin older than 14 days yet (cost side: 0 of 5). What
#1364 changes, bumps that leave some games on their old pin, needs a requested bump that targets fewer than five games.
None has happened. **Verdict: no measurable effect yet; nothing to compare.**

**core #1873, bumps only on request** (running in the loop 10:09:15Z; window 10:09–17:24Z, 7.25 h). Core main moved 15
first-parent commits in the window, and the loop pushed **one** bump, which was the post-deploy check's own request
(1 request consumed, 0 retained, 0 bumps without a request, 0 deferrals, 0 red reruns). At the baseline's 9.6 pushes a
day this window would have had about 3 automatic pushes; it had 0. Bump share was 1 of 15 merges (7 %; baseline 26 %).
Hours with a bump run in flight: 1.1 of 7.25 (15 %; baseline 56 %, understated because #1385 was still publishing). That
bump's run took 65 min from start to merge (baseline median 34 min), with all five games in CI at load ~85. Guardrails:
game PR open→merge median 138 min, n = 14 (baseline 199). Game-PR publish success 3 of 5 (60 %; baseline 68 %). One
failure is Goblin Cellar's upload timeout (core #1929); the other is RestoreBound's release gate. Neither is a pin or
bump cause. **Verdict: the mechanism works as designed (no unrequested bump in 7 h). Every rate is n<10.**

**core #1874, rebuild and publish only affected games** (host patch 14:15:54Z; window 14:16–17:24Z, 3.1 h). One bump
(#1385) ran under it. All five games were selected because #1385 moved every pin, so CI and publishes were the same as
before #1874 (5 of 5; the baseline republished every game on every bump). The selection is correct for that bump and
saved nothing on it. One game-PR batch ran in the window, holding the lock 29 min (baseline median 28). The single
`publish-skip.txt` line counted in this window comes from batch 1276, which started at 12:05Z on the pre-install copy.
The new code does not read that file. **Verdict: no bump has yet exercised a partial selection (n = 1, all games
affected). The publish cost per affected game is unchanged by design. See the publish profile below.**

**What does cost time per affected game.** A profile of #1385's Blobs publish (process samples every 10 s; core
#1940, fix for the largest repeated stage in #1939 / PR #1941) shows 27.5 min of work and 43 min of queue on `.og-publish.lock`. The queue sat behind
an automerge publish of the same main, which failed when the API ran out of heap (core #1936). The work splits into:
- 8.8 min re-encoding every asset with an empty cache;
- 6.9 min of game tests;
- 3.8 min parsing the 384 MB card index;
- 3.0 min checking out the whole 2 GB repository;
- 2.4 min of tsc and vite.
House of Loki (no asset prebuild) worked 4.8 min after 25 min in the queue. #1874 reduces how many games publish. The
queue and the repeated work set how long each one takes.

### Per-ticket before/after, cycle 3 (descriptive, windows end 2026-12-03 18:08Z)

Same script, windows from each install to 18:08Z. Still under half a day each; every bump count is **n<10**.

| Ticket | Window | Bump share of merges | Bumps without a request | Bump run in flight | Publishes |
|---|---|---|---|---|---|
| og #1364 per-game pins | 06:38–18:08 (12 h) | 2 of 19 (11 %; baseline 26 %) | n/a | 8 of 12 h (70 %; includes #1351, the last automatic bump) | bump 3 ok / 2 fail, game 6 ok / 3 fail (67 %) |
| core #1873 request-only | 10:09–18:08 (8 h) | 1 of 16 (6 %) | 0 (core main moved 18 commits; 1 push, the requested #1385) | 2 of 8 h (29 %) | game 3 ok / 2 fail (60 %) |
| core #1874 affected only | 14:16–18:08 (4 h) | 1 of 13 (8 %) | 0 | 2 of 4 h (61 %, all #1385) | #1385 selected 5 of 5 games (every pin moved); 0 saved |

Verdicts unchanged: #1873 works as designed (no unrequested bump in 8 h); #1364 and #1874 have not yet seen a bump that
moves fewer than five pins, so they have nothing to compare. Game PR open→merge median 137 min (n = 12; baseline 199).

**#1385 publish run so far** (merged 16:31:54Z): Blobs live 17:47:48Z (76 min after merge, 43 of it queue), Dusk Helm
17:47–18:15Z (27.5 min of work, no queue), Goblin Cellar started 18:15Z, then House of Loki (already republished by the
automerge publish at 18:20:54Z, so it should coalesce) and RestoreBound. The automerge House of Loki publish waited 30.5 min
wall, mostly behind Dusk Helm. Standalone `og-publish` wall time in the #1873 window: Blobs median 53 min (n = 3), House of
Loki 44 min (n = 4), Goblin Cellar 31 min (n = 2).

**Changes this cycle.**
- core #1941 (per-game publish asset cache, #1939) merged 18:42:59Z (`6dec969b7`). Not yet on the host: the stack moved
  to `0516fa74a` at 18:40Z (the deploy took 27 min); #1941 lands with the next deploy. Its saving (up to 8.8 min of
  Blobs' 27.5 min) can only be read from the second Blobs publish after that deploy (the first fills the cache).
- core #1940 (publish queue and wall time, P1) queued: `agent:todo` at 18:09Z, once the core daemon answered.
- 18:05Z: `ogm-automerge.service` drop-in `KillMode=process`. Its publishes (`setsid nohup og-publish.sh`) stayed in the
  unit's cgroup, so the 15:36:14Z restart killed 5 queued publishes. `ogm-auto-update` and `ogm-host-steps` already had
  it. Moving each publish into its own `ogm-heavy.slice` unit stays in #1940.

### Per-ticket before/after, cycle 4 (descriptive, windows end 2026-12-03 18:46Z)

| Ticket | Window | Bump share of merges | Bumps without a request | Bump run in flight | Publishes |
|---|---|---|---|---|---|
| og #1364 per-game pins | 06:38–18:46 (12 h) | 2 of 19 (11 %; baseline 26 %) | n/a | 9 of 12 h (70 %) | bump 4 ok / 2 fail, game 6 ok / 3 fail (67 %) |
| core #1873 request-only | 10:09–18:46 (8.6 h) | 1 of 16 (6 %) | 0 (core main moved 19 commits; 1 push, the requested #1385) | 3 of 9 h (33 %) | bump 2 ok / 0, game 3 ok / 2 fail (60 %) |
| core #1874 affected only | 14:16–18:46 (4.5 h) | 1 of 13 (8 %) | 0 | 3 of 4.5 h (62 %, all #1385) | #1385 selected 5 of 5 games; 0 saved |

No merge since cycle 3 changed a pin; the verdicts stand (#1873 works, #1364 and #1874 still have no partial bump to
read). #1385's publishes were still running at 18:46Z: Blobs and Dusk Helm done, Goblin Cellar running since 18:15Z,
House of Loki and RestoreBound after it, so `[B2] start->last publish` (168 min) is a lower bound. Standalone
`og-publish` wall time since #1873: Blobs median 53 min (n = 3), House of Loki 38 min (n = 5), Goblin Cellar 31 min
(n = 2). Game PR open→merge median 137 min (n = 12, #1874 window; baseline 199).

**Publish asset cache (#1941): pending.** At 18:46Z the stack was still on `0516fa74a` and
`~/.cache/ogm/publish-assets/` did not exist. `auto-update.sh` sleeps 1800 s between passes; the last pass ended about
18:40Z after its 27 min deploy, so `6dec969b7` reaches the host gm at about 19:35–19:45Z. No Blobs publish was queued.
The `gm build assets` time (8.8 min baseline, empty cache) is read from the first Blobs publish after that deploy (fills
the cache) and the second (reuses it).

**core #1940** (P1, publish wall time): `agent:todo` + `priority:1` since 18:09Z, not dispatched at 18:46Z, no PR. The
core daemon was intermittently unresponsive (alerts `system.orchestrator.unresponsive`, up to 90 s, 78 messages waiting;
`aiur-main status` timed out at 18:47Z, load ~75).

**Update 19:44Z.** The next loop pass started 19:16:23Z and logged `services on 6dec969b7` at 19:30:01Z (14 min); the
host gm's `publish/index.js` was rebuilt at 19:27:16Z. The first Blobs publish after the merge (`--sha 03735b7c`) started
19:21:05Z, before that rebuild, so it runs the old code (no `~/.cache/ogm/publish-assets/` at 19:44Z) and does not count
for the cache: it finished at 19:54:45Z (33.7 min wall, ok) and left no kept cache. The cache read stays pending: the next Blobs publish fills it and the one after reuses it. #1940 still
`agent:todo`, no PR.

### Cycle 5 (descriptive, 19:47–20:37Z)

**Bump for og#1236 (core #1938).** Request written 19:44:21Z (`719be06d6`, ticket 1236). The loop pass that started
20:15:58Z put the stack on `719be06d6` (20:26:42Z), deployed web (20:31:24Z), and started `bump-core.sh 719be06d6` at
20:31:33Z; at 20:37Z it was still vendoring, no bump PR yet (last is #1385). Pin movement and publish count stay
pending. Finding from reading the code: this bump **cannot** be partial. Open-games `scripts/bump-core.sh` runs
`core-use.sh <game> <sha>` for every `games/*/package.json`, so all five pins move to `719be06d6` whatever the change
touches; #1874's selection acts only on which games og-merge publishes. The request also spans `6c3ec47c8..719be06d6`
(36 package files: contracts, gm-cli, sdk, blob-store, ...), so every game would count as affected even with per-game
selection. It is not the partial-bump test og#1364/#1874 need; that needs `bump-core.sh` to move only selected games'
pins (ticket candidate) and a request whose diff touches fewer than five games.

**Publish asset cache (#1941).** The old-code Blobs publish (`03735b7c`, gm started 19:21:05Z) ended `exit=0` at
19:54:45Z with no cache. No Blobs publish started on the new code by 20:37Z; `~/.cache/ogm/publish-assets/` still
absent. Cache fill, reuse and the `gm build assets` time vs 8.8 min stay pending (no publish forced).

**core #1940.** Still `agent:todo`, `priority:1`, no PR. `aiur-main status` 19:46Z: `dispatch_decline=fleet_capacity`,
waiting since 18:11:22Z, `AGENTS 5/5 (binding: config max_concurrent_agents)` on Monday work. An expected slot wait,
not a defect.

### Cycle 6 (descriptive, 20:38–21:31Z, waiter capped at 49 min)

**og#1393** (P1, `bump-core.sh` moves only affected games' pins). `agent:todo` 20:38:31Z, `agent:in-progress` by
20:42:23Z (4 min, no decline). The workspace was created 20:46Z, and PR #1396 "Select affected games for core bumps"
opened 21:30:17Z (`scripts/bump-core.sh`, new `scripts/core-affected.mjs` and tests). It was not merged at the cap, so
there has been no partial bump yet and og#1364/#1874 still show no saving. The games daemon restarted around 21:14Z
(`status` 21:14:42Z: `AGENTS 0/6 (has not polled yet)`, #1393 `awaiting poll`, `fallback :snapshot_timeout`), and the
worker carried on through it. Watchdog restarts happened at 20:01Z and 20:47Z. Load was about 93.

**Bump for og#1236 (core #1938), full run so far.** Request 19:44:21Z → loop pass 20:15:58Z → stack on `719be06d6`
20:26:42Z → `bump-core.sh` 20:31:33Z → vendoring plus two pnpm installs until about 21:02:54Z (31 min) → bump PR #1395
opened 21:03:23Z → og-merge started 21:03:24Z. That first og-merge was `Terminated` during `blobs test` at 21:09 (log
kept as `og-merge-1395.killed-2109.log`, exit=143; the killer was not found in host-steps or auto-update logs). It was
restarted at 21:18:25Z. Selection: all five games, as predicted. At 21:31Z it was on `dusk-helm typecheck` after Blobs'
build (41.96 s). So far: 79 min from request to PR, and 107 min from request to the cap with nothing merged and nothing
published. The last-publish time stays pending.

**Publish asset cache (#1941).** No Blobs publish started on the new code by 21:31Z, and
`~/.cache/ogm/publish-assets/` is still absent. The first one will be #1395's og-merge publish. The `gm build assets`
time cannot come from the publish log's timestamps: neither `gm publish` nor the og-merge/og-publish logs stamp stages
(only `built games/blobs ...` and `exit=`). The no-sampling fallback is file times: the birth of
`~/.local/state/ogm/publish/blobs.*/blobs/.gm-assets-cache-*` (before `pnpm install`), and the birth of
`~/.cache/ogm/publish-assets/blobs.next` (after `pnpm run build`). These bracket install + build, not assets alone.

### Cycle 8 (descriptive, 21:38–23:33Z, one waiter sampling every 30 s)

Method: a single background loop recorded when each `og-publish-*.log` appeared (queued on `.og-publish.lock`), when
its `main <sha>` line appeared (lock acquired), and when it ended `exit=<n> og-publish`, plus the birth times of each
publish workdir, its `.gm-assets-cache-*` (after checkout, before `pnpm install`), the kept cache
`~/.cache/ogm/publish-assets/<slug>` (after `pnpm run build`) and the stage dir (upload). Resolution 30 s; birth
times are exact.

**Bump for og#1236 (core #1938), end to end.** og-merge 1395 (restarted 21:18:25Z) merged at 22:08:22Z (50 min: CI
of all five games one at a time) and ended `exit=0 og-merge 1395` at 23:33:14Z. It published all five games, one after
another, all `exit=0`:

| game | queued | lock wait | publish wall | install+build (cache dir → kept cache) | note |
|---|---|---|---|---|---|
| blobs | 22:08:22Z | 0 | 17.5 min | 7.7 min | cache fill |
| dusk-helm | 22:25:48Z | 0 | 22.9 min | 14.4 min | cache fill |
| goblin-cellar | 22:48:36Z | 0 | 28.9 min | 4.7 min | fill; post-publish review build ~18 min of it |
| house-of-loki | 23:17:05Z | 0 | 4.5 min | 1.0 min | fill (4 KB cache) |
| restorebound | 23:21:18Z | 0 | 11.9 min | 1.4 min | reuse of 21:45Z cache (4 KB, so no real saving) |

- Totals: request → PR 79 min; og-merge start → merge 50 min; merge → last publish 85 min; og-merge start → last
  publish 135 min (baseline [B2] median 75, p90 135); request (19:44:21Z) → last publish 229 min. The publish lock
  was released by RestoreBound's automerge publish (#1394) at 21:47:59Z, 20 min before the merge, so none of the
  five waited. The merge lock was released at 22:08:22Z, so game PRs could merge during the 85 min of publishing
  (og#1396 did, at 23:24Z).
- Partial bump: none. All five pins moved and all five games published; this bump predates og#1393.
- **#1941 cache:** every kept cache now exists (blobs 16 MB, dusk-helm 46 MB, goblin-cellar 13 MB, house-of-loki and
  restorebound 4 KB). These five publishes filled it; none logged `asset cache not reused` or `not kept`. Blobs'
  first publish on the new code took 17.5 min against 33.7 min for the old-code one at 19:21–19:54Z, but both filled
  from empty and load differed, so that is not a cache saving. The first real reuse is the next Blobs or Dusk Helm
  publish; compare its install+build against 7.7 min (Blobs) and 14.4 min (Dusk Helm).

**og#1393 / PR #1396 merged 23:24:22Z** (batch `og-merge-batch-20261203T232443Z`, `selection: publish games=[]`, so
a scripts-only change published nothing, which is #1874 working). No `executor/.core-bump-request` exists at 23:33Z, so
the first partial bump has not run; it needs the next core change that touches fewer than five games.

**core #1940** (publish lock wait): this run saw no lock wait, so it gives no reading on it.

### Cycle 9 (descriptive, 23:34Z →)

Method: one background waiter (15 s polls) that exits on the first new `og-publish-{blobs,dusk-helm}-*.log`, a new
bump line in `auto-update.log`, or a merged PR / closed issue for core #1940; it then samples the publish until its
`exit=` line. Install+build cannot be split out of the publish log (no stage stamps). The comparable bracket on both
runs is **lock acquired (`main <sha>` line) → kept cache written** (birth of `~/.cache/ogm/publish-assets/<slug>`,
which is the `.next` copy made right after `pnpm run build`). It includes checkout, asset staging, card index parse,
install and build. The fill runs on that bracket: Blobs 22:08:22 → 22:18:52Z = **10.5 min**, Dusk Helm 22:25:48 →
22:43:22Z = **17.6 min**.

**First real #1941 reuse: Blobs, automerge publish for open-games #1397** ("Restore dark wooden board surface", one
`.ts` file, no asset change, so every asset should hit the cache). Queued 23:36:54Z, lock 23:37:03Z (0 wait), kept
cache written 23:46:04Z, `exit=0` 23:55:42Z. No `asset cache not reused` / `not kept` line; cache 16 MB as before.

| Blobs publish | lock → kept cache | publish wall | load |
|---|---|---|---|
| 22:08Z fill (#1395 bump) | 10.5 min | 17.5 min | not recorded |
| 23:37Z reuse (#1397 automerge) | **9.0 min** | 18.7 min | ~102–110 |

**Correction (c11, 2026-12-04 06:45Z):** the "about 1.5 min saved" below is a single-run difference (10.5 − 9.0 min,
n = 1, load differs), not a measured saving. It was carried as "cache reuse saved about 1.5 min (n=1)" into the 00:15Z
meta pass (`docs/meta/2026-12-04/0015.md`, Shared core line) and is **not supported**: the second reuse ran 4.5 min
*slower* (table below), and the bracket cannot separate asset encoding from install, build or index parse. It is also
not an og-local-ci saving: `og-local-ci.sh` keeps no cache (`~/.cache/og-ci` holds only per-run worktrees); the only
cache in play is #1941's `~/.cache/ogm/publish-assets/<slug>`, used by `gm publish`.

Reading: about 1.5 min saved on the bracket that holds install+build. If the stages before install took the same time
on both runs (2.8 min on the fill run: 10.5 − 7.7), reuse install+build is about 6.2 min against 7.7 min filling, far
from the 8.8 min re-encode in #1385's profile, so most of install+build is not asset encoding at this load. n = 1 and load differs; the per-stage split needs `gm publish` stage timestamps (asked on core #1940). The
waiter missed this run's workdir births (it parsed the `-am1397` log name as a slug; fixed and re-armed).

**Second Blobs reuse: og-batch `20261203T235504Z`** (#1372, #1399; `selection: publish games=[blobs]`). Blobs changed
11 source/test files from `cb1f6bbf7` to `ea380971c` (host pause, board frame), no asset files. Merge lock released
00:25:05Z, publish lock 00:25:15Z (0 wait), kept cache written 00:40:17Z, `exit=0` 00:50:35Z. The automerge publish for
#1398 (queued 00:25:09Z) coalesced: `already published at ea380971c ... skipping`.

| Blobs publish | lock → kept cache | publish wall | load |
|---|---|---|---|
| 22:08Z fill (#1395 bump) | 10.5 min | 17.5 min | not recorded |
| 23:37Z reuse (#1397 automerge) | 9.0 min | 18.7 min | ~102–110 |
| 00:25Z reuse (batch #1372+#1399) | **15.0 min** | **25.5 min** | ~70–80 |

Reading after n = 2: the kept cache gives no consistent saving on the install+build bracket (−1.5 and +4.5 min); run
to run variation (load, tests, card index parse) is larger than whatever asset re-encoding it saves on Blobs. Not a
verdict on #1941 until stage timestamps exist (core #1940). The waiter matched a leftover 12-02 workdir for this run's
cache-dir birth, so that number is not used; it now takes only dirs newer than the publish log.

**core #1940: PR #1957 "Speed up game publish preparation" merged 01:12:38Z** (`4f484ab1a`, "Refs #1940"; the
issue stays open). What changed: `gm publish` stages only the game's locked cards from a validated per-game index cache
(`publish-index-cache.ts`, falls back to the full 384 MB index parse when cold or stale) and skips unused pack
metadata; marked game-repo instances get a sparse worktree (target game, vendor, packages, docs, sibling games'
src/.gm, no sibling media). Targets the 3.8 min index parse and 3.0 min full checkout in #1385's profile; the worker
measured a warm Blobs lookup at 35.1 s under load. It does **not** touch the publish queue (`.og-publish.lock`), so
lock wait is unchanged by design; host queue work remains on #1940. At 01:15:37Z the loop saw `main 4f484ab1a !=
stack a2fdb4645` and began deploying. Every publish after that deploy has #1941 and #1957 together, so later
"cache reuse" readings are no longer #1941 alone (confounder; dated here). Lock wait readings so far: 0 on all seven
publishes since 22:08Z (no contention).

### Cycle 10 (descriptive, 03:06Z →; c9 died in a login switch ~03:00Z)

Method: one background waiter (15 s polls) exits on the first `og-publish-*.log` newer than the #1957 deploy, a bump or
request line in `auto-update.log`, or `executor/.core-bump-request`; a sampler (10 s) then stamps the publish log lines
and the births in `~/.cache/ogm/publish-assets/` and `~/.cache/ogm/assets/publish-index/` (#1957's per-game index
cache) until `exit=`. Note on event 1: `og-local-ci.sh` keeps no cache of its own (`~/.cache/og-ci` holds only the
per-run worktrees), so the "Dusk Helm cache reuse" read is the #1941 kept cache `publish-assets/dusk-helm`.

**#1957 on the host:** `services on 4f484ab1a` at 01:26:33Z (`dist/publish-index-cache.js` built 01:24:50Z); the
stack has been on `cf227d701` since 02:26:36Z and began moving to `cd4632bdf` at 03:02:43Z.

**First publish after #1957: Blobs, og-batch `20261204T024538Z` (open-games #1400 "Replace Blobs roster with Tiny
Swords", 39 files incl. `assets.lock.json`, so assets changed and #1941 reuse is partial).** PR opened 01:41:19Z,
merged 03:07:12Z (86 min; the first batch at 02:21Z ran green but was refused `head moved`, exit 5). Merge lock released
03:07:16Z, publish queued 03:07:17Z, `gm publish` started 03:07:24Z (0 lock wait).

| step | time | from lock |
|---|---|---|
| index cache dir created (empty, cold) | 03:07:53Z | 0.5 min |
| index cache written (16.2 MB JSON, full parse) | 03:09:38Z | 2.2 min |
| kept cache rewritten (after `pnpm run build`) | 03:18:49Z | **11.4 min** |
| `exit=0 og-publish blobs` | 03:26:07Z | **18.7 min** (wall from queue 18.8 min) |

Load ~64–86 during the run. Against earlier Blobs publishes on the lock → kept cache bracket: 10.5 (fill), 9.0, 15.0,
now 11.4 min; wall 17.5, 18.7, 25.5, now 18.8 min. This one was a **cold** #1957 index cache (the parse wrote the
cache 1.75 min after the dir appeared; the #1385 profile had 3.8 min for the parse), so #1957's warm path is read on the
next publish of any game. No lock contention (0 wait), so no #1940 queue reading.

**Second publish after #1957: RestoreBound, og-batch `20261204T031052Z` (open-games #1403 "Declare RestoreBound play
path", one file `gm.manifest.json`).** PR 02:46:17Z → merged 03:17:12Z (31 min; `selection: publish games=[restorebound]`,
so one game, #1874). Publish queued 03:17:59Z, 0 lock wait, its own index cache file written 03:27:40Z, `exit=0`
03:43:23Z: wall **25.4 min** (cycle 8 RestoreBound: 11.9 min), of which the post-publish review, boot and play checks
are part (fallback review posted: no `docs/restorebound/decisions.json`). Load ~90 at CI start. The #1957 cache key is
`sha256([root, scope])` (`publish-index-cache.ts` `cacheFile`), one file per game scope, so this was a **cold fill
too**, not a warm read; a warm #1957 read needs a second publish of the same game (Blobs or RestoreBound next).

### Cycle 11 (descriptive, 06:37Z →; combined metrics lane, replaces c10 and the Gas City lane)

Method as cycle 10 (one background waiter, 10 s samples of the cache births/mtimes and `index/cards.index.json`, exit on
a new publish log, a bump/request line in `auto-update.log`, or `executor/.core-bump-request`). Publish logs carry no
per-line stamps: "queue" is the log name, "kept cache" the birth of `publish-assets/<slug>`, "exit" the log's mtime.

**Second and third RestoreBound publishes on #1957 code** (stack `e69dd5c82` / `ff110a633`, both carry #1957; same
asset ids as 03:17Z: #1409 and #1408 changed only `src/` and tests, no `assets.lock.json`):

| RestoreBound publish | #1957 index cache | queue → index cache written | queue → kept cache | wall | QA steps in log | load |
|---|---|---|---|---|---|---|
| 03:17:59Z (#1403, c10) | cold fill | 9.7 min | not recorded | 25.4 min | review fallback + boot + play | ~90 |
| 05:57:51Z (#1409) | **unknown** (see below) | not sampled | 7.8 min (06:05:38Z) | **10.1 min** | none | ~83 |
| 06:36:14Z (#1408) | **cold** (rewritten 06:37:47Z) | 1.55 min | 3.3 min (06:39:32Z) | **5.8 min** | none | ~57 |
| 07:00:36Z (#1407, `index.html`/`public/` only) | **warm** (06:37:47Z entry kept; global index unchanged since 05:59:59Z) | 0 (no write) | **2.2 min** (07:02:48Z) | 15.3 min | review fallback (playtest capture failed) + boot + play | ~66 |

**Why no warm read yet:** the global card index `assets-local/index/cards.index.json` (384 MB) was rebuilt
05:59:42–05:59:59Z, in the middle of the 05:57Z publish. #1957's cache is valid only while that file's signature
(dev, inode, size, mtime, ctime) matches (`publish-index-cache.ts` `tryLoadPublishIndex`), so the 06:36Z run had to
re-parse (cold, file rewritten 06:37:47Z). Whether the 05:57Z run read warm cannot be told: its entry was overwritten at
06:37Z and the waiter was not yet sampling. The 05:59Z writer is not identified (not `catalog-on-ask`, last rebuild
12-03 14:28Z; not auto-update; no host-steps line). **Every global index rebuild invalidates every game's #1957 entry**,
so the warm path only helps publishes between rebuilds; the rebuild rate is now logged by the waiter.

**First warm #1957 read: RestoreBound 07:00:36Z.** The index cache file was not rewritten (still the 06:37:47Z entry),
the global index had not changed, and the asset ids were the same, so `tryLoadPublishIndex` returned the cached
subset. Queue → kept cache 2.2 min against 3.3 min on the cold 06:36Z run, of which the cold parse was ≤ 1.55 min:
**warm saving ≈ 1.1 min on that bracket (n = 1 pair, load 66 vs 57)**. Wall time is not comparable (15.3 min with the
post-publish review and QA checks vs 5.8 min without).

**Second Blobs publish on #1957: 07:19:19Z (batch `20261204T070250Z`, #1411, no `assets.lock.json` change; "built ...
automatic release skipped", no QA steps): cold.** The Blobs entry (written 03:09:38Z) was stale after the 05:59Z global
rebuild, so the parse re-ran and rewrote it at 07:21:05Z (1.8 min after queue). Kept cache 07:26:38Z (7.3 min), exit
07:34:20Z (15.0 min). Against Blobs' first #1957 publish (03:07Z, also cold): index write 2.2 vs 1.8 min, lock → kept
cache 11.4 vs 7.3 min, wall 18.7 vs 15.0 min (load ~64–86 vs ~74–83; 03:07Z changed assets, 07:19Z did not). Blobs
has no warm reading yet.

**Global index rebuilds seen:** 05:59:42–05:59:59Z and 07:28:56–07:29:12Z (n = 2 in 1.5 h of sampling, writer not
identified). Each one voids every game's #1957 entry, so 2 of the 3 publishes since 06:36Z that could have read warm
read cold.

Reading: the cold 06:36Z run was 4.3 min faster than the 05:57Z run at lower load, so the wall times here are dominated
by load and by whether the post-publish QA steps ran (25.4 min with them, 5.8–10.1 without), not by the index cache.
No lock contention (0 wait on all three), so no #1940 queue reading.

**Dusk Helm #1941 cache reuse: none.** `publish-assets/dusk-helm` is still the 12-03 22:43:22Z fill; there has been no
Dusk Helm publish since 22:25Z (hold). Reading closed as n = 0.

**Requested bump after og#1393 (selective `bump-core.sh`): not partial.** Request `main 1401` (open-games #1401,
"Unify Blobs decision inventory readers") written 06:56:53Z. The loop was mid stack deploy; its next pass deployed
`bd3aa15dd` (07:24:17–07:34:23Z), then cloned core `bd3aa15dd8bd` and `bump-core.sh` reported **`moved` for all 5 games**
(blobs, dusk-helm, goblin-cellar, house-of-loki, restorebound) plus the root. PR #1415 created 07:55:18Z, og-merge
started 07:55:19Z with `selection: 1` and all 5 games. **Request → PR 58.4 min** (≈ 37 min of loop wait + stack deploy,
≈ 21 min of bump build). So it is the 4th bump since og#1364 (after #1351, #1385, #1395) and the first since og#1393 to move 5 of 5; the partial case still needs a
core diff that misses some game's vendored packages. Expected here: from the old pin `719be06d6` to `bd3aa15dd` core
changed 109 package files, including `packages/sdk` (21), `gm-cli` (30), `gm-verify` (14), `contracts` (12) and `host`
(10), which every game vendors, so 5 of 5 is the correct selection, not a selector miss. PR → merge and the publishes follow below.

## Appendix: frozen baseline output

```
WINDOW 2026-11-19 00:00Z -> 2026-12-03 05:00Z (341 h, 14.21 d)
[A] merged open-games PRs: 424; core-bump PRs: 110 (26%); 7.7 bumps/day
    bumps merged per day: {'11-19': 15, '11-21': 1, '11-22': 5, '11-23': 6, '11-24': 8, '11-25': 5, '11-26': 12, '11-27': 10, '11-28': 8, '11-29': 15, '11-30': 9, '12-01': 5, '12-02': 11}
    bump PR open->merge: n=110 median=35 p90=113 max=2066 min
    core main first-parent commits in window: 481
    consecutive bump pairs: 109; no change in any vendored package: 26; no change in game-runtime packages: 60
[B4] bump wait, first deferral -> og-merge start: n=33 median=60 p90=132 max=510 min
[A2] auto-update in window: bump pushes 136 (9.6/day); og-merge starts 136; red-bump reruns 0; deferrals 38; skipped (no vendored change) 0; requests consumed 0, retained 0
[B] lock hold bump: n=110 median=77 p90=153 max=2066 min; total 207.6 h
[B] lock hold bump-batch: n=1 median=180 p90=180 max=180 min; total 3.0 h
[B] lock hold game-batch: n=88 median=28 p90=55 max=102 min; total 43.6 h
[B2] bump final run start->merge (lock wait + CI of every game): n=110 median=34 p90=82 max=2066 min
[B2] bump final run start->last publish: n=110 median=75 p90=135 max=2066 min; summed 200 h
[B2] wall-clock hours with a bump run in flight: 190 h of 341 h (56%); with a game batch in flight: 44 h
[B3] game PR open->merge: n=314 median=199 p90=2368 max=20833 min
[B3] game PRs with a bump run in flight while open (lock-wait upper bound): 270/314; overlap n=270 median=190 p90=2066 max=8129 min
[D] publish bump blobs          ok=65 fail=30 (68% ok)
[D] publish bump dusk-helm      ok=42 fail=30 (58% ok)
[D] publish bump goblin-cellar  ok=58 fail=39 (60% ok)
[D] publish bump restorebound   ok=33 fail=36 (48% ok)
[D] publish game blobs          ok=25 fail=13 (66% ok)
[D] publish game dusk-helm      ok=33 fail=10 (77% ok)
[D] publish game goblin-cellar  ok=12 fail=4 (75% ok)
[D] publish game restorebound   ok=1 fail=7 (12% ok)
[D] publish bump total ok=198 fail=135 (59% ok); attempts 23.4/day
[D] publish game total ok=71 fail=34 (68% ok); attempts 7.4/day
[D] publishes skipped by publish-skip.txt: {'dusk-helm': 24, 'restorebound': 23}
[C] standalone og-publish blobs: n=3 median=33 p90=367 max=367 min
[C] standalone og-publish dusk-helm: n=4 median=173 p90=12911 max=12911 min
[C] standalone og-publish goblin-cellar: n=7 median=31 p90=7589 max=11285 min
[C] standalone og-publish restorebound: n=9 median=31 p90=68 max=10415 min
[C] vite build step blobs: n=131 median=0.6 p90=1.1 min
[C] vite build step dusk-helm: n=137 median=1.0 p90=2.3 min
[C] vite build step goblin-cellar: n=115 median=0.5 p90=1.3 min
[C] vite build step restorebound: n=106 median=0.2 p90=0.5 min
```
