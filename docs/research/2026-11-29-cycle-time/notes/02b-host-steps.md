# 02b. Host steps: from "agent done" to "verified on prod", Open-Games and core, 2026-11-15 → 11-29

Read-only measurement. Window: PRs **merged** 2026-11-15T00:00Z → 2026-11-29 ~18:40Z (when the data was pulled). Everything below was computed by the scripts in `02b-scripts/` (scratchpad copies ran against live files; `q.py` regenerates the GitHub JSON, `an.py` the Open-Games CSVs, `lock.py` the lock numbers, `core.py` the core CSV). GitHub calls used: ~26 GraphQL pages.

## Sources and how each timestamp was taken

| Timestamp | Source | Confidence |
|---|---|---|
| PR created / merged, ready-for-review events, force pushes, last commit date, files (first 20), merge commit | GitHub GraphQL (`02b-scripts/q.py`) → `02b-pr-stages.csv` | exact |
| **ready** = latest of: created, last ReadyForReview event, last force push, last commit's committedDate (all ≤ merged) | derived | estimate (commit date ≠ push time; label `agent:ci-wait` events were not fetched) |
| single og-merge start (11-14 → 11-23) | `executor/host-steps.log` lines `<ts> og-merge <pr>@<sha>` (367) and their `exit=<n> host-steps merge <pr>` | start exact; end = next timestamped host-steps line, **upper bound** (host-steps ran og-merge synchronously) |
| bump og-merge start | `executor/auto-update.log` `og-merge started for bump PR` (136), mapped to the open `executor/core-bump` PR | exact start; end = `og-merge-<pr>.log` mtime for the last run of that PR (estimate) |
| og-batch start, CI set start/exit, per-PR exit, publishes | `executor/og-merge-batch-*.log` (52 files, 11-23 → 11-29); end = file mtime | start exact, end exact (file only written by its batch) |
| CI end for a green run | GitHub mergedAt (og-merge / og-batch merge immediately after a green CI) | exact to ~1 min |
| **published** (per game) | API SQLite `~/.local/share/ogm/data/ogm.sqlite3` opened `mode=ro`: first `builds` row with status `tested` for that game, created ≥ merge, whose `git_sha` has the PR's merge commit as ancestor (`git merge-base --is-ancestor` in `~/games/open-games`) | exact (build created_at) |
| **verified** | `~/.local/state/ogm/qa/game-publish/build_<id>{,.boot,.play}.log` (630 files) mtime and `exit=<n> qa-*` lines | exact time; verdict see caveat in (e) |
| failed publish attempts | `exit=<n> og-publish <slug>` in `og-merge-*.log`, `og-merge-batch-*.log`, `og-publish-*.log` → `02b-publish-exits.csv` | **lower bound** (each single og-merge rerun truncates its log) |

Caveats that apply throughout: only games registered in the API at merge time count (Dusk Helm from 11-20, Goblin Cellar/RestoreBound builds from 11-21); private games (Blobs, Dusk Helm) never get an automatic *release* (`automatic release skipped`), so "published" here means a tested build exists on the prod API, not a release. 33 merged PRs had no og-merge/og-batch record (QA cleanup and `game/cozy-adventure-*` branches merged by the app; #731/#734 by hand) and are left out of per-stage numbers.

## Volume

471 Open-Games PRs merged in the window: **119 core-bump PRs** (`executor/core-bump`, ~8/day, each republishing every game) and 352 others (319 with a host merge record). Merge path: 246 single og-merge (11-15 → 11-23), 111 og-batch (11-23 → 11-29), 81 bump og-merges by auto-update, 33 none. (`02b-pr-stages.csv`, column `merge_kind`.)

## Per stage, worker PRs (non-bump, host-merged; n ≈ 319)

| Stage | n | total h | median | p90 | max | confidence | source column |
|---|---|---|---|---|---|---|---|
| (a) ready → first og-merge/og-batch start | 315 | 812 | 28 min | 5.4 h | 111 h (#314) | estimate (ready) | `min_a_ready_to_start` |
| … of which PRs held by the visual gate ("ready without stills; host takes them", then Executor `judged:`) | 25 | 336 | 2.0 h | 42 h | 111 h | estimate | `visgate`, `min_visgate_to_start` |
| … PRs not held by the visual gate | 290 | 476 | 24 min | 4.3 h | 48 h (#821) | estimate | |
| (b) run start → merged (CI incl. lock wait, single and batch) | 319 | 71 | 8.4 min | 26 min | 2.6 h (#921) | exact | `min_bc_start_to_merged` |
| (c) green → merged | — | ~0 | <1 min | | | exact by construction (merge in the same script) | |
| (d) merged → every touched game published | 306 | 523 | 8.2 min | 2.0 h | 43 h (#779) | exact | `min_d_merged_to_all_pub` |
| (e) published → publish-hook QA done | 131 | 15 | 6.2 min | 13 min | 21 min | exact | `min_e_pub_to_qa` |
| ready → all published (a+b+c+d) | 293 | 1,446 | 64 min | 12.5 h | 111 h | estimate | `ready`, `all_published` |

Era split (same columns, `merged` before / from 2026-11-23, when og-batch replaced serial og-merge):

| | before 11-23 (n≈200) | 11-23 → 11-29 (n≈115) |
|---|---|---|
| (a) ready → start, median / p90 | 15 min / 3.0 h | **80 min / 9.5 h** |
| (b) start → merged, median / p90 | 6.2 / 22 min | 11.8 / 26 min |
| (d) merged → all published, median / p90 | 5.1 / 23 min | 21 min / 16.7 h |
| ready → all published, median / p90 (total h) | 30 min / 4.6 h (346 h) | **185 min / 25.7 h (1,099 h)** |

Examples:
- (a) visual gate: **#314** (Blobs goo motion, ticket 293) ready 11-21 18:08 at its last commit; host-steps took stills 4 times (11-20 → 11-22); it entered a batch only 11-26 08:59 (111 h). **#974** (NEXT plaque) ready 11-24 05:47, stills ×4, batched 11-26 08:59 (51 h). **#821** (tablet plaques) ready 11-26 11:10, stills ×3, "already judged" 11-28 04:59, batched 11-28 10:49 (48 h). The `visual PR … waits for your look` HS_ATTENTION line was written 78 times in the inbox.
- (a) no gate line: **#1022** ready 11-25 21:44, skipped by the batches of 23:02, 23:41, 01:56 and 07:24, batched 11-26 08:59 (11 h). Eight bump og-merges ran in that window. The logs don't say why it was skipped; the likeliest cause is the `judged:` gate on a head that already had stills. **#857** ready 11-21 01:40, started 15:05 (serial era: 13 h).
- (b) **#921** started 11-23 08:54 in batch 085445Z, red sets, retried in batch 133059Z, merged 16:05 (2.6 h). **#913** sole survivor of batch 085445Z (128 min to merge). Typical: **#1179** (bump, 11-29) CI 4 games in ~10 min.
- (d) **#779** (vendor SSI adapter, shared files → all 4 games) merged 11-19 18:26; Goblin Cellar first built 11-21 13:56 (43 h; the known "Goblin Cellar main never published" incident, F1). **#953/#1005** (Dusk Helm) merged 11-28 ~11:00, first Dusk Helm build 11-29 ~12:00 (25 h, the 11-28/29 publish outage). **#1082** merged in batch 185531Z with `publish blobs: rc=1`, `publish dusk-helm: rc=1` ("conflicting rights for blob").

## (b) Local CI: duration and red rate

| Runner | runs | outcome | duration | source |
|---|---|---|---|---|
| single og-merge (11-15 → 11-23) | 355 | exit 0: 238 (67 %); **exit 1 red: 50 (14 %)**; exit 4 conflicts with main: 42 (12 %); exit 5 head moved: 9; 143 killed: 7; 2/3 fetch/stale: 7 | start → merged (green) median 6.2 min, p90 22 min, 41.7 h total (exact); whole run incl. publishes median 15 min, p90 58 min, max 2.9 h (upper bound) | `02b-og-merge-runs.csv` |
| red by day | | 11-15..18: 1–3/day; **11-19: 26, 11-20: 31, 11-21: 24, 11-22: 17** (Dusk Helm onboarding, shared-file PRs running every game) | | same |
| og-batch (11-23 → 11-29) | 52 batches, 153 PR entries | merged 109; **exit 2 "retry next batch": 38** (conflict with an earlier PR of the batch, tested apart from the merged set, network); red on own: 3; head moved: 3. CI sets 63, **red sets 13 (21 %)**, bisects 2. 6 batches merged nothing | batch wall time median 30 min, p90 56 min, max 180 min, 29.6 h total; first CI set start → first merge median 10 min, p90 23 min; last merge → batch end (publishing) median 20 min, p90 43 min | `02b-batches.csv` |
| bump og-merge (auto-update) | 136 starts, 119 PRs merged | start → merged median 17 min, p90 86 min, max 6.7 h (#922 on 11-23, raced by host-steps; #867, the 19 h bump of 11-22, merged through host-steps after 7.9 h) | | `02b-og-merge-runs.csv` |

Bisect cost: the two bisected batches ran 180 min (085445Z: 12 PRs, 7 sets, 5 red, load 60, merged 1) and 46 min. Batch 085445Z was voided by an auto-update bump push mid-batch (01-incidents F5, 11-23 12:45).

## Lock holds (`.og-merge.lock`, `.og-checkout.lock`)

- og-merge.sh and og-batch.sh both `flock .og-merge.lock`; og-publish.sh holds `.og-checkout.lock` (shared with auto-update's bump build). No log records lock acquire/release, so holds are inferred from run spans.
- **Bump og-merge holds**: 117 bump PRs' last runs, start (`auto-update.log`) → `og-merge-<pr>.log` mtime: **103 h total in 15 days (~29 % of wall time)**, median 46 min, p90 105 min, max 192 min (#1123 11-28 05:21, #1119 11-28 02:46, #1149 11-29 00:08, #1162 11-29 03:49). The time is mostly publishing 4 games with up to 3 tries each: those runs logged 271 publish attempts, **124 failed (46 %)**; #1149 and #1162 logged 12 of 12 failed. (`lock.py`; estimate.)
- While a bump holds the lock, host-steps starts no batch (`flock -n` check) and pre-11-23 host-steps blocked in its own og-merge. Sum of worker-PR stage-(a) time that overlaps a bump hold: **361 PR-hours over 107 PRs** (upper bound on lock-caused wait; PRs waiting at once are counted separately).
- auto-update deferred its own bump 27 times because a bump og-merge was still in flight (`og-merge of bump PR #N in flight`, `auto-update.log`).

## (d) Publishes

Per game, merged PR → first tested build containing it (`02b-pr-game-publish.csv`, exact):

| Game | worker PRs: n, median, p90 | bump PRs: n, median, p90 |
|---|---|---|
| blobs | 170, 4.7 min, 2.2 h | 119, 35 min, 6.7 h |
| dusk-helm | 129, 20 min, 67 min | 68, 35 min, 7.3 h |
| goblin-cellar | 10, 20 min, 15 h | 119, **15.7 h**, 120 h (unpublished 11-13 → 11-21) |
| restorebound | 8, 19 min, 24 h | 68, 54 min, 16.7 h |

- Publish duration (gap between consecutive builds in one run, estimate): Dusk Helm median 20 min (p90 38), Goblin Cellar 10, RestoreBound 7 min.
- Failed `og-publish` attempts, log lines with mtime ≥ 11-15 (lower bound, includes retries): blobs 54 fail / 185 ok, **dusk-helm 97 / 126**, goblin-cellar 36 / 42, restorebound 35 / 38 (+6 for deleted cozy-adventure QA games). By day: 0–6 fails/day except **11-19: 18, 11-20: 34, 11-21: 12, 11-28: 85, 11-29: 71**. Top reasons in batch/og-merge logs: `auto_publish_failed` 27, `conflicting rights for blob` 18, `RangeError` 6, a music asset not allowed in a published game 6.
- Builds created in the window: 451 (blobs 197, dusk-helm 130, goblin-cellar 64, restorebound 60; `02b-publishes.csv`). Goblin Cellar is the only game with releases (12, all on 11-29).

## (e) Publish → verified on prod

- Post-publish hook (`qa/game-publish`): QA finishes median 5.9 min after the build (p90 12.5, max 26; 240 builds with a log). Of the 451 builds: **211 have no hook log at all** (all builds 11-15 → 11-20, Blobs mostly), 35 ran no check (only `prototype review recorded`), 166 pass, **39 fail**. Dusk Helm fails most (25 of 130). A "fail" means any `qa-*` exit ≠ 0 in that hook run, which can be another game's card or the cards check, so it overstates per-build failure (estimate).
- Worker PRs (319): 65 verified pass, 25 fail, 33 no check, 196 no QA log.
- Hourly play/boot checks (`qa/game-play` 44 logs: 22 ok / 22 fail; `qa/game-boot` 21 / 3; `qa/paid-apis` 62 / 13). Inbox lines `qa-* failed` (`aiur-replies.md`): game-play 111 (43 on 11-24, 22 on 11-28), games-cache 30, paid-apis 21 (all 11-23), cards-check 14, game-boot 10, executor-notify 4. Other HS_ATTENTION in the inbox: 176 `PERSISTING`, 170 `stills round N … ship it`, 90 re-asks, 78 `visual PR waits for your look`, 74 `idle in human-review`, 13 `core bump PR red`.

## Worst episodes

1. **11-28 03:34 → 11-29 ~09:50, publishing down.** Batches merged (#821, #1048, #1081, #953, #1005 at 10:59–11:00 on 11-28) but no Blobs/Dusk Helm build until 11-29: merged → published 22–25 h. Bump og-merges #1119, #1123, #1149, #1162 each held the merge lock 2.4–3.2 h retrying 6–12 failed publishes; 156 failed publish attempts in two days. Matches 01-incidents F5 (11-28 → 11-29) and F2 (bump holds the lock).
2. **The visual gate, 11-20 → 11-28.** 25 PRs waited a median 2 h, 336 PR-hours in total, for stills plus the Executor's `judged:` key. #314 waited 111 h, #974 51 h, #821 48 h. Nothing times out of that gate.
3. **Goblin Cellar 11-13 → 11-21 and the 11-19/20 red wave.** All 119 bumps waited a median 15.7 h for a Goblin Cellar build (#779: 43 h). 11-19 → 11-22 had 98 red single og-merges and 65 failed publish attempts as Dusk Helm joined and shared-file PRs rebuilt every game.
   (Also: batch 20261123T085445Z, 180 min, 12 PRs, 1 merged.)

## Core repo (its-everdred/open-game-maker), brief

`02b-core-prs.csv`; 400 PRs merged 11-15 → 11-29.

| Stage | n | total h | median | p90 | max | confidence |
|---|---|---|---|---|---|---|
| created → merged (GitHub) | 400 | 1,254 | 39 min | 7.1 h | 50 h | exact |
| ready → merged | 400 | 777 | 32 min | 3.1 h | 47 h | exact (ready event) |
| merged → stack services on a sha containing it (`auto-update.log` `ogm: services on <sha>`) | 399 | 320 | 40 min | 90 min | 5.0 h | exact |
| merged → web deployed (PRs touching `apps/web/` or `prototypes/`; `web deployed` / `deferred web deploy done`) | 172 | 359 | 74 min | 3.6 h | 20.3 h | exact |
| merged → pinned in Open-Games main (PRs touching `packages/`; first `vendor/core.json` pin on Open-Games main that contains it) | 193 | 1,169 | **3.0 h** | 16.4 h | 33 h | exact |

- Web deploys: 96 in the window, 39 `deploy deferred` lines (1/h cap + quiet hours), 8 `web deploy FAILED` (six of them 11-28 14:46 → 11-29 00:56). For the 39 web PRs merged after the quiet-hours rule (11-26), merged → deployed median is 2.8 h (vs 65 min before); 37 of their 185 waiting hours fall in the 07:00–13:00Z quiet window (estimate; the failures account for most of the rest). Worst: #1496, #1470, #1501 merged 11-28 06:28–07:59, deployed 11-29 02:45 (19–20 h: quiet hours, then six failed deploys).
- A core fix that games need is therefore pinned in Open-Games a median 3 h after merge, then waits for bump CI (median 17 min) and the 4-game publish (median 35–54 min per game, bump row above).

## Biggest surprise

Switching to batch merge (11-23) did not speed up "agent done → on prod": the median went from **30 min to 185 min**, while CI per PR stayed at 6–12 min. The time went to waiting for a batch to start (median 15 → 80 min). Two causes: core-bump og-merges, about 8 a day, held the shared merge lock about 29 % of the time while they republished all four games (46 % of those publishes failed); and the visual-judgement gate has no timeout. Confounder: the 11-28/29 publish outage falls entirely in the batch era.
