# 11. The median Open-Games ticket, minute by minute (2026-11-20 → 11-29)

Lens: 20 Open-Games tickets whose filed → merged time sits nearest the 5 h median, every interval classified, plus fleet-wide checks of each wait that showed up. Builds on [02 Where the time goes](../02-where-time-goes.md) and [02b host steps](../notes/02b-host-steps.md); nothing there is redone. Read-only; 0 GitHub API calls (all GitHub data came from the first audit's cache).

## Short version

A median games ticket took **5.5 h from filed to merged** and 7.7 h to the post-publish check. Of the 5.5 h:

| where the time went | median per ticket | share of the 20 tickets' filed → merged time |
|---|---|---|
| waiting for a worker slot (todo → first turn) | 84 min | 34 % |
| waiting for the merge queue to start (PR ready → CI start) | 70 min | 26 % |
| the agent's own turns (to PR ready) | 41 min | 18 % |
| filed → todo (follow-ups parked until the host loop queues them) | 3 min (p75 33) | 6 % |
| CI and merge | 15 min | 5 % |
| waiting for a rework turn, host stills, early ready pulled back | 0 min (three tickets carry it all) | 11 % |

Then merged → published 20 min and published → checked 10 min (7 of 16 checks failed).

- **About 60 % of the median ticket is two queues.** The work itself is under an hour.
- **Inside the agent's hour, 84 % is the machine, not the model**: builds, tests, captures, clones and waits on background jobs (15 Claude-run tickets, 943 session-min, 796 in tools).
- **On an unloaded afternoon the same pipeline does it in about 2 h**: five tickets filed 11-26 12:13–15:51Z went filed → merged in 106–174 min with 2–32 min of merge queue and 1–45 min of slot wait (table in "Good-day comparison").
- With the fixes below the estimate is **about 60–110 min filed → merged** (agent 25–41, CI 6–15, merge queue 10–15, slot wait 5–15, start-up 1–6).

## Method

- **Selection.** `data/ledger-games.csv`: tickets filed ≥ 11-20 with a merged PR and a dispatch time (n = 74 with a merge; their own median is 14.4 h because the window includes the held Dusk Helm set). Kevin's "5 hours" is the 15-day median (5.0 h), so I took the 20 tickets nearest 5.0 h on a log scale: range 2.9–8.3 h, median 5.5 h. 11 of the 20 were filed on 11-23/24, so the set over-weights those two days (fleet cap 2–3, first days of batch merge). A second set of 8 later tickets checks whether the waits persist.
- **Events.** Per ticket, merged into one timeline (`11-scripts/tl.py`, full output `11-scripts/timelines-full.txt`):
  - GitHub issue timeline (labels, comments, close): first audit's cache `scratchpad/ct/games/tl/tl-<n>.json`; PR create, commits, ready, merge: `scratchpad/ct/og-prs.json`.
  - Effective label state per minute: `notes/02-eff-states-games.csv`.
  - Host loop: `executor/host-steps.log` (stills, batch starts, follow-up queueing), `executor/og-merge-batch-*.log` (CI set start, merge, publish), `executor/auto-update.log` (core-bump og-merge starts), `og-merge-<pr>.log` mtime (bump end).
  - Publish and check: `notes/02b-pr-stages.csv` (first tested build containing the merge; QA hook log).
  - Worker rollouts: Claude sessions `~/.claude/projects/-home-orangekid--aiur-w-its-everdred-open-games-<n>/*.jsonl` (tool_use → tool_result gaps), Codex sessions under `~/.aiur/accounts/codex/gamebuilder/sessions/` (`11-scripts/roll.py`).
  - Daemon: `~/.aiur/logs/*/log/aiur.log` (11-27 → 11-29 only): hook timings, slot errors.
  - Review cards: `~/.local/state/ogm/review/review-publish-log.txt` (version ids are epoch seconds), `relay-log.txt`.
- **Classes** (`11-scripts/cls.py`): triage (filed → `agent:todo`), slot wait (todo → first `agent:in-progress`), start-up (label → agent's first output), agent turns / rework wait / human-review idle / early ci-wait (label states between first dispatch and the PR's final ready), merge queue (ready → start of the batch or og-merge that merged it), CI + merge, publish (merged → first tested build of the PR's own game), verify (build → QA hook done).
- **"Ready"** is the latest of PR created, last ready-for-review event and last commit date (from 02b). Commit date is not push time, so merge-queue waits can be a few minutes long.
- All times UTC. Minutes unless stated.

## The 20 tickets

- **#834** (PR #843) Blobs test timeouts in local CI
- **#848** (PR #850) Dusk Helm maps to 128x64 cells so the core bump can land
- **#924** (PR #935) Dusk Helm menus with on-screen controller, keyboard, gamepads
- **#926** (PR #933) Goblin Cellar inline cache-worker script moved out of index.html
- **#927** (PR #937) Dusk Helm playable-slice scenarios declared
- **#928** (PR #936) Blobs playable-slice scenarios declared
- **#932** (PR #941) Dusk Helm shorter first load in the app shell
- **#940** (PR #948) Blobs drops its own menu button look
- **#950** (PR #957) Blobs I8 determinism and cast-clearance tests time out under load
- **#952** (PR #965) Dusk Helm select: class label touches the appearance header
- **#976** (PR #981) Dusk Helm in-engine asset gallery scenario
- **#983** (PR #995) Dusk Helm lit dark scenes freeze WebKit
- **#985** (PR #993) Dusk Helm retries the campsite scene import
- **#988** (PR #998) Dusk Helm icon for each touch button
- **#989** (PR #999) RestoreBound check and X icons on touch buttons
- **#994** (PR #1003, first of six) Dusk Helm item library
- **#1025** (PR #1032) Blobs online versus two-phone match check
- **#1039** (PR #1040, first of two) Dusk Helm settled portrait title and capture timeout
- **#1137** (PR #1143) Blobs garbage rules research and fix
- **#1148** (PR #1153) Dusk Helm publish: 8 lock entries give one sprite two rights

### Interval table (minutes)

| ticket | PR | triage | slot wait | start-up | agent turns | turn wait | review idle | early ci-wait | merge queue | CI+merge | publish | verify | filed→merged | filed→live | filed→checked | QA | worker |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| #834 | #843 | 8 | 342 | 5 | 3 | 20 | 0 | 0 |  |  | 16 |  | 487 | 504 |  | none | codex |
| #848 | #850 | 0 | 4 | 5 | 76 | 0 | 11 | 6 | 273 | 30 | 101 | 608 | 401 | 502 | 1110 | no-check | codex |
| #924 | #935 | 126 | 6 | 5 | 114 | 58 | 37 | 40 | 36 | 11 | 33 | 7 | 428 | 460 | 467 | pass | claude |
| #926 | #933 | 77 | 18 | 5 | 27 | 0 | 0 | 0 | 188 | 13 | 25 | 2 | 324 | 349 | 351 | pass | claude |
| #927 | #937 | 54 | 59 | 7 | 85 | 0 | 0 | 0 | 90 | 14 | 7 | 1438 | 302 | 309 | 1747 | pass | claude |
| #928 | #936 | 54 | 61 | 7 | 81 | 0 | 0 | 0 | 92 | 14 | 7 | 1438 | 302 | 309 | 1747 | pass | claude |
| #932 | #941 | 2 | 150 | 5 | 82 | 0 | 0 | 0 | 41 | 11 | 33 | 7 | 287 | 319 | 326 | pass | claude |
| #940 | #948 | 4 | 147 | 6 | 43 | 0 | 0 | 0 | 54 | 15 | 280 | 8 | 262 | 543 | 550 | fail | claude |
| #950 | #957 | 0 | 307 | 6 | 27 | 0 | 0 | 0 | 137 | 29 | 12 | 16 | 500 | 512 | 528 | fail | claude |
| #952 | #965 | 3 | 367 | 16 | 19 | 0 | 0 | 0 | 3 | 30 | 35 | 9 | 421 | 456 | 465 | fail | claude |
| #976 | #981 | 0 | 88 | 6 | 33 | 13 | 0 | 0 | 141 | 17 | 19 | 21 | 292 | 311 | 332 | fail | claude |
| #983 | #995 | 0 | 59 | 5 | 174 | 0 | 0 | 0 | 151 | 24 | 10 | 10 | 408 | 418 | 428 | fail | claude |
| #985 | #993 | 5 | 80 | 5 | 17 | 0 | 0 | 0 | 70 | 27 | 26 |  | 199 | 225 |  | none | claude |
| #988 | #998 | 33 | 174 | 5 | 16 | 0 | 0 | 0 | 82 | 25 | 9 | 10 | 330 | 339 | 348 | fail | claude |
| #989 | #999 | 32 | 193 | 5 | 28 | 0 | 0 | 0 | 52 | 26 | 20 | 8 | 331 | 351 | 359 | pass | claude |
| #994 | #1003 | 0 | 59 | 6 | 151 | 0 | 0 | 0 | 228 | 9 | 6 | 5 | 447 | 453 | 458 | pass | claude |
| #1025 | #1032 | 0 | 113 | 7 | 32 | 0 | 0 | 0 | 21 | 10 | 7 | 13 | 176 | 183 | 196 | pass | codex |
| #1039 | #1040 | 5 | 4 | 7 | 67 | 67 | 41 | 208 | 48 | 10 | 5 | 12 | 451 | 456 | 468 | fail | codex |
| #1137 | #1143 | 2 | 6 | 6 | 172 | 138 | 124 | 0 | 12 | 21 | 742 |  | 473 | 1215 |  | none | codex |
| #1148 | #1153 | 0 | 211 | 26 | 39 | 2 | 0 | 0 | 20 | 12 | 705 |  | 285 | 990 |  | none | claude |
| **median** | | 3 | 84 | 6 | 41 | 0 | 0 | 0 | 70 | 15 | 20 | 10 | 330 | 436 | 462 | | |
| **sum** | | 406 | 2447 | 146 | 1285 | 298 | 213 | 254 | 1739 | 348 | 2100 | 3613 | 7104 | 9204 | 9883 | | |

Notes on the table:
- #834 was merged by a hand og-merge with no logged start, so its 114 min ready → merged is not split.
- "verify" of 1,438 (#927, #928) and 608 (#848) is an artefact: those PRs touched shared files, the QA log found is the one after the last of four games published, a day later. The median (10 min) is the honest number.
- "publish" 742 and 705 (#1137, #1148) is the 11-28/29 publish outage; 280 (#940) is the batch that skipped Blobs because the PR only deleted lines (fixed 11-23, comment in `og-batch.sh`).
- Start-up is inside "agent turns", not added to it.

### Per-ticket timelines, condensed

Full event lists: `11-scripts/timelines-full.txt`. Each line below names the cause of every wait over ~15 min.

- **#834 test timeouts** (11-20). Filed parked 10:15, queued by host-steps 10:24. **Slot wait 342 min** with 6–18 workers busy and ~23 tickets waiting; dispatched 6 min after the Executor commented "this is now blocking every merge" (15:59). Agent 16:05 → PR 16:15 → ready 16:29. Then 4 no-op re-dispatches from ci-wait at ~6-min spacing (25 min of turns), an orphaned claim (17:24). Merged 18:23 by a hand og-merge behind serial og-merges of five other PRs (114 min). Published 18:39.
- **#848 map cells** (11-20). Dispatched in 4 min. Agent 76 min to final commit 21:14. **Merge wait 273 min**: serial og-merge era, 15 og-merges ran ahead of it (`host-steps.log` 21:56 → 01:47), while the worker was re-dispatched **13 times** from ci-wait (109 min of turns). CI 30 min. Merged 02:18; Dusk Helm published 03:59 (101 min).
- **#924 menus** (11-23). Filed parked 07:32, **queued 126 min later** (09:38). Dispatched in 6 min. First turn 89 min, of which 28 waiting on background jobs (core bump 9 min, clean builds 16 min) and 15 on captures. Kevin's A/B pick asked 10:27, card published 10:29, answered 12:46. Host stills 11:35. Second turn lost ~30 min to aiur's GitHub budget hold ("Handoff of #924 refused for 30+ min", Command dec_3f99ea2b; four `sleep 90–240; gh api PATCH` calls in the rollout). Ready 13:53, merge queue 36 min (bump #943 13:50–14:26), CI 11, merged 14:40, published 15:13, check pass 15:20.
- **#926 cache worker** (11-23). Parked 77 min. Slot wait 18. Agent 27 min (12 captures, 7 build). **Merge wait 188 min**: batch 085445Z (12 PRs, 5 red sets, 1 merged) ran to 11:54, then bump #922's og-merge held the lock to 13:18. One no-op 120-min rewake at 12:26. CI 13, publish 25, check pass.
- **#927 / #928 scenarios** (11-23). Parked 54. Slot wait 59 / 61 (cap 2–3). Agent 85 / 81 min: each ran `scripts/bump-core.sh` itself (10 min wait each) and a clean-clone check (6.6 + 5.9 min of `git clone` in #928); #927 spent 52 of 79 session-min waiting on background jobs. Merge wait 90 / 92 (bump #922 lock to 13:18, then loop). CI 14. Own game published in 7 min; because the PRs carried the core bump, all four games had to publish and RestoreBound's build came a day later.
- **#932 first load** (11-23). **Slot wait 150**. Agent 82 min of labels, session 130 min: 25 min in two published builds (`vite build --mode published`, 10 min each), 51 min waiting on background captures, 16 min in `gh` retries. Merge wait 41 (batch 133059Z publishing to 14:14, bump #943 to 14:26). CI 11. Published 33 min after merge. Check pass.
- **#940 menu button** (11-23). **Slot wait 147**. Agent 43. Host stills 16:54 failed ("stuck: bridge-error"). Merge wait 54 (bump #947 from 16:34, stills for #16). CI 15. Blobs not published for 280 min (deletion-only PR skipped by the publish filter). Check fail (bridge error).
- **#950 slow tests** (11-23). **Slot wait 307**. Agent 27 (13 in tests). **Merge wait 137**: batch 224507Z to 00:07, bump #959 23:33–01:16. 120-min rewake at 01:10. CI 29. Publish 12. Check fail.
- **#952 class label** (11-23). **Slot wait 367**. Start-up 16 (one `agent:retrying`). Agent 6 min of session. Merge wait 3 (caught a starting batch). CI 30. Publish 35. Check fail ("could not tap Play").
- **#976 asset gallery** (11-24). **Slot wait 88**. First dispatch flapped to rework for 12 min. Agent 40 min session, 18 in captures. **Merge wait 141**: bump #982 og-merge 06:31–07:41 (CI of all four games, 70 min), host stills for Blobs #693 07:30–08:24 holding the loop, bump #990 08:24–08:40. CI 17. Publish 19. Check fail (page.goto timeout, host load 92).
- **#983 WebKit lighting** (11-24). Slot wait 59. Agent 174 (54 captures, 34 waiting on probes). **Merge wait 151**: batch 100122Z to 10:56, bump #997 10:44–11:30, then the loop sat in three stills captures (#819 11:11, #956 11:56, #962 12:37). 120-min rewake at 12:28 ran 41 min. CI 24. Publish 10. Check fail.
- **#985 import retry** (11-24). Parked 4. **Slot wait 80**. Session 14 min, of which **8 min in two clean-clone `git clone` calls**; code and tests took 4. Merge wait 70 (batch 084947Z to 09:51, host-steps re-exec 09:59). CI 27 for one PR at load 53. Publish 26.
- **#988 touch icons** (11-24). Parked 33. **Slot wait 174**. Session 12 min. **Merge wait 82 with the lock free**: the host loop was inside stills captures for #956 (41 min) and #962. CI 25. Publish 9. Check fail.
- **#989 RestoreBound icons** (11-24). Parked 32. **Slot wait 193**. Session 24 min (13 in captures and gm look). Merge wait 52 (same stills). CI 26. Publish 20. Check pass.
- **#994 item library** (11-24). Slot wait 59. Agent 151 (55 waiting on render jobs). Review Command raised 12:45, card published 13:05. **Merge wait 228**: batch 125442Z to 13:51, bump #1004 13:08–15:30 (CI ~65 min, then 77 min publishing four games under the lock), bump #1007 15:22–16:46; the loop also ran eight stills captures. 120-min rewake at 15:04 ran 113 min. CI 9. Publish 6. Check pass.
- **#1025 two-phone match** (11-25). **Slot wait 113**. Agent 32. Merge wait 21. CI 10. Publish 7. Check pass. After merge: three no-op turns ("worker's last turn changed nothing").
- **#1039 portrait title** (11-26). Slot wait 4. Two host-stills round trips (04:51, 05:19). Marked ready 05:28, then **sat 207 min in ci-wait until the Executor's look** at 08:58 found a blank portrait still; rework waited 66 min for a slot. Ready 10:11, merge wait 48 (batch 095415Z, stills ×5), CI 10, publish 5, check fail.
- **#1137 garbage rules** (11-28). Slot wait 6. Agent 172 (Codex). PR 15:52; host stills 16:31; rework queued but "no free agent slot" (17:58); **next turn started 20:43 (136 min)** and took 10 min. Merge wait 12, CI 21. Publish 742 (outage).
- **#1148 publish rights** (11-28). **Slot wait 211** ("AGENTS 3/3 (binding: session max_concurrent_agents)", usage floor held, load 99). Start-up 26: a daemon restart at 23:11Z cut the first start. Session 21 min. Merge wait 20, CI 12. Publish 705 (outage).

### Review cards

Only two of the 20 raised a card before first merge: #924 (asked 10:27:49, page published 10:29:19: 1.5 min) and #994 (12:45:58 → 13:04:57: 19 min). The other 18 are fixes that closed at merge, so "first review card" does not apply to them. After merge, four "Refs" tickets (#924, #994, #1025, #1039) got the automatic "post the review round for Kevin now" rework; in #994, #1025 and #1039 the next turn ended "PR is merged and the worker's last turn changed nothing".

## Good-day comparison (second set)

Same classes for later tickets (`11-scripts` inline run; minutes):

| ticket | what | triage | slot wait | agent / rework wait / review idle | merge queue | CI | publish | verify | filed → merged |
|---|---|---|---|---|---|---|---|---|---|
| #1056 | Dusk Helm P0: hero ignores input | 1 | 45 | 76 / 0 / 12 | 32 | 8 | 7 | 10 pass | 174 |
| #1062 | Blobs Endless journey check | 0 | 2 | 56 / 20 / 22 | 2 | 5 | 4 | 12 pass | 106 |
| #1063 | Blobs versus CPU journey check | 0 | 1 | 52 / 10 / 26 | 11 | 5 | 4 | 12 pass | 106 |
| #1065 | Dusk Helm screenshot timeout | 4 | 24 | 22 / 4 / 51 | 5 | 9 | 12 | 9 pass | 119 |
| #1069 | slow merchant startup | 2 | 11 | 91 / 0 / 0 | 27 | 7 | 5 | 12 pass | 138 |
| #1172 | RestoreBound release boundary | 0 | 1 | 6 / 8 / 0 | 27 | 2 | 6 | none | 44 |
| #1021 | Dusk Helm Play never appears | 1 | 66 | 113 / 146 / 34 | 79 | 11 | 8 | 13 fail | 949 |
| #1131 | Goblin Cellar stairs | 26 | 49 | 202 / 84 / 847 | 6 | 1 | 2 | none | 1,223 |

On 11-26 afternoon (cap 4, no bump holding the lock, load 9–31) the queues were short and CI took 5–9 min. The waits in the main set are not built into the design; they come from the causes below. A P0 (#1056) still waited 45 min for a slot.

## Findings

Each finding: what was measured, evidence, root cause, fix, owner, saving.

### F1. Merge queue: the merge lock is held while games publish, and every core merge republishes all four games (median 70 min per PR)

- **Measured.** PR ready → CI start: median 70 min in the 20 tickets (19 with a start), and median 70 min over all 97 batch-era worker PRs without a visual gate (285 PR-hours, 11-23 → 11-29; `11-scripts/wide.py`). Minute-by-minute attribution of those 285 h (estimate; priority order batch > bump > stills):

  | what held the PR | PR-hours | share | PRs touched ≥5 min |
  |---|---|---|---|
  | core-bump og-merge publishing four games under the merge lock | 114 | 40 % | 35 |
  | core-bump og-merge waiting and running CI for all four games | 78 | 27 % | 66 |
  | host loop inside a stills capture (F2) | 36 | 13 % | 39 |
  | another batch publishing under the merge lock | 26 | 9 % | 41 |
  | another batch in CI | 21 | 7 % | 26 |
  | other (2-min poll, gh calls, unknown) | 9 | 3 % | 24 |

  Without 11-28/29 (publish outage): 212 h over 80 PRs, median 58 min, bump 63 %, batch publish tail 12 %, stills 13 %.
- **Evidence.** `og-batch.sh` line 23 takes `.og-merge.lock` and holds it to the last line, including the publish loop (3 tries per game, `sleep 120` between) and the close-check (up to 6 × 30 s per PR). `og-merge.sh` does the same and is what `auto-update.sh` runs for the bump PR. `host-steps.sh` line 73 starts a batch only when `flock -n .og-merge.lock` succeeds. 71 bump og-merge runs since 11-23 (10 a day): start → merged median 36 min (p90 135), then a median 48 more minutes before the lock is released. Examples: bump #1004 started 13:08Z 11-24, last CI step 14:12Z, lock released 15:30Z after four `exit=0 og-publish` lines (`og-merge-1004.log`); #994's PR waited 228 min behind it and #1007. Bump #982 06:31–07:41Z was 70 min of CI for four games at load 47 (`og-merge-982.log`); #976 waited behind it.
- **Root cause.** One lock covers three different things: testing, merging and publishing. Publishing is slow (Dusk Helm ~20 min) and fails often (46 % of bump publishes, from 02b), and a bump always touches `vendor/`, so it tests and publishes every game. Bumps run alone through og-merge instead of riding in the batch.
- **Fix.**
  1. Release `.og-merge.lock` right after the merges in `og-batch.sh` and `og-merge.sh`; run publishes detached under their own `.og-checkout.lock` (og-publish.sh already takes it). The next batch can start while games publish.
  2. Stop the standalone bump og-merge: let host-steps put the bump PR in the next batch like any other PR (og-batch already handles the `executor/core-bump` branch).
  3. Coalesce bumps: one bump per batch cycle at most, and skip the bump when the core diff touches no package a game imports (compare the vendored tarballs' file hashes, not the commit).
  4. After a bump, publish only games whose built `dist` hash changed.
- **Owner.** executor-host now (three scripts); the lasting version is aiur's merge queue (18-build-queue).
- **Saving.** Estimate: merge queue from a 70 min median to about 10–15 min (a batch's CI phase), so ~55 min per PR and roughly 190–220 of the 285 PR-hours a week. Confidence: medium; the bump-hold ends come from log mtimes.

### F2. The host loop does stills, triage and batch starts in one thread; a capture blocks everything (median 14 min, p90 40 min, 93 h in ten days)

- **Measured.** 312 host stills captures since 11-20; gap from the `stills #n` line to the next timestamped line: median 13.8 min, p90 39.7, total 93 h (22.3 h on 11-28, 15.7 h on 11-24). Longest: #4 fields fight 129 min (11-27 18:19), #4 96 min, #645 67 min. Round trip for the worker (human-review began → its next turn): median 26 min, p75 111, p90 344 (n = 153); 62 tickets, median 3 captures per ticket (#16: 25, #4: 22, #1027: 22).
- **Evidence.** `host-steps.sh`: batch start at line 73, stills loop lines 94–191 (synchronous `shell-local` runs), follow-up queueing lines 195–212, `sleep 120` at line 234. #988 and #989 were ready at 11:34 and 12:04 on 11-24 with no batch and no bump running; the batch started at 12:54 because the loop was in stills for #956 (11:56) and #962 (12:37). Follow-ups filed parked waited for the same loop: #924 126 min, #926 77, #927/#928 54, #988/#989 33.
- **Root cause.** Sequential loop; captures run a browser on a host at load 50–100; nothing bounds a capture.
- **Fix.** Split the loop: (a) batch starter and follow-up queueing on their own 30 s loop, (b) stills in a separate worker with a 10-min timeout per capture. Then finish core #782 (workers take their own app-shell stills with `gm look shell`, which #927, #932 and #989 already did in their turns) and retire host stills.
- **Owner.** executor-host now; core (#782) for the removal.
- **Saving.** Estimate: 13 % of merge-queue wait (36 PR-hours a week), the parked-follow-up wait (406 min across 12 of the 20 tickets, ~20 min per follow-up ticket), and 20–25 min per stills round (× 3 rounds on tickets that use them).

### F3. Slot wait: the games fleet ran at 2–4 workers, and 38 % of those slot-hours went to tickets that were already merged or only waiting for CI (median 84 min per ticket)

- **Measured.** todo → first turn: median 84 min in the 20 (p75 193, max 367). All games tickets by day (n = 88): 11-23 median 104, 11-24 164, 11-25 66, 11-26 16, 11-27 2, 11-28 77, 11-29 1; window median 50, p75 188. During those waits 3–5 workers ran and 12–27 tickets sat in todo or rework (table in data section).
- **Evidence.** `~/games/open-games/.aiur/config.bak-*`: `max_concurrent_agents` 6 → 4 (11-22) → 2 → 3 (11-23 → 11-26) → 4 (11-26 14:53) → 6 (11-27). `aiur.log` 11-28 evening: "AGENTS 3/3 (binding: session max_concurrent_agents)", "USAGE FLOOR codex/gamebuilder held: 3% left", "load average: 99.00", and 407 `Retrying capacity precondition issue_id=1148 … no available orchestrator slots` lines. Slot use 11-22 → 11-26: 415 slot-hours over 730 turns; **133 h (32 %) on tickets whose last PR had merged, 25 h (6 %) on re-dispatches out of ci-wait**; 54 % of turns lasted under 8 min.
- **Root cause.** (1) The NUC is CPU-bound (load 47–99 in the batch logs), so the cap was cut by hand. (2) Scarce slots are spent on turns that cannot change anything: post-merge "post the review round" turns and ci-wait rewakes (F4). (3) Dispatch is first-come within priority; a fix that unblocked every merge (#834) waited 342 min and a P0 (#1056) 45 min.
- **Fix.** (a) aiur: never dispatch a ticket whose PR is merged unless a new instruction arrived (the "changed nothing → human-review" rule already exists; apply it before the turn, not after). (b) F4. (c) Tickets labelled as fixing red main, a failed publish or a P0 jump the queue (`priority:0` set by `file-ticket.sh` and by host-steps when it files a CI-red rework). (d) Move heavy host work off the NUC so the cap can rise: CI and publish builds to the PC (it already runs core workers), stills removed (F2).
- **Owner.** aiur (dispatch rules), executor-host (labels, load).
- **Saving.** Estimate: 38 % more usable slots on capped days; slot wait from 84 to under 15 min (what 11-26/27 showed with cap 4–6): ~70 min per ticket on capped days, ~35 min at the window median.

### F4. ci-wait rewakes: Open-Games has no GitHub checks, so aiur re-dispatches every waiting ticket on a timer (776 turns at 5-min spacing 11-19 → 11-21, 187 turns at 120 min since)

- **Measured.** Turns entered straight from ci-wait since 11-20: 778, 147 slot-hours. 11-19 → 11-21: 204, 212 and 360 a day at ~6-min spacing (94 h). After `ci_wait_rewake_minutes: 120` (config line 68, set 11-21): 187 turns exactly 120 min after ci-wait began, 60 h, 56 tickets. In the 20: #848 13 turns (109 min), #834 4, #994 one of 113 min, #983 one of 41 min, #926, #950, #1039 one each.
- **Root cause.** CI runs on the host and posts nothing to GitHub, so aiur cannot see pass or fail and falls back to a timer. The 120-min value also shows how normal a 2-hour merge wait had become.
- **Fix.** og-batch and og-local-ci post a commit status (`ci / required`: pending at CI start, success or failure at the end) with `gh api repos/.../statuses/<sha>`; then set the rewake off for this repo. aiur then moves a red PR to rework by itself and never wakes a green one.
- **Owner.** executor-host (post the status), aiur (rewake only when a status changes).
- **Saving.** ~20 no-op turns a day now (60 h of slot time in 8 days); on capped days that is one slot in ten.

### F5. A new Open-Games workspace takes 6 minutes to create, and every clean-clone check pays again (repo pack 3.3 GiB)

- **Measured.** `aiur_perf workspace_hook … hook=after_create`: Open-Games median 351 s, p90 598 s (n = 18, 11-27 → 11-29); core 41 s (n = 53). Label → agent's first output in the 20: median 6 min, every ticket 5–7 except two. Inside turns: #985 spent 8 of 14 session-min in two `git clone --depth 1` clean-clone checks; #928 12.5 min in two.
- **Evidence.** `~/games/open-games/.aiur/hooks` line 2: `git clone "$THIS_REPOSITORY_URL" .` (full clone from GitHub), then `pnpm install`. `git count-objects`: size-pack 3.29 GiB. HEAD holds 2,707 files under `games/*/review/` (1.39 GB) against 2,213 other files (0.44 GB). Hook output tail: "Updating files: 12% (583/4701)".
- **Root cause.** Review media is committed to the game repo, so every clone, checkout and CI worktree moves gigabytes.
- **Fix.** (a) Now: clone with `--reference ~/games/open-games --dissociate` (or `git worktree add` from a bare mirror refreshed by auto-update) plus sparse-checkout that leaves `games/*/review/` out; workers need a game's `src`, `tests`, `public`. (b) Lasting: review media goes to `assets-local/review/` or the blob store (the CLAUDE.md rule "media stays in assets-local"), and a CI check refuses new binaries under `review/`. (c) Clean-clone check uses `git worktree add --detach` on the pushed head instead of a network clone.
- **Owner.** open-games (repo content), executor-host (hook), core (gm-core's clean-clone step).
- **Saving.** ~5 min per fresh workspace (every first dispatch and every re-created workspace). Clean-clone checks are rarer than the two examples suggest: 58 `git clone` calls in 373 Claude sessions since 11-20, median 1.5 min, 3.3 h in total. About 5–6 min per median ticket.

### F6. The agent's hour is 84 % machine time

- **Measured.** 15 Claude-run tickets, sessions before PR ready: 943 min wall, 796 min inside tool calls (84 %), 147 min model. Fleet-wide (373 Open-Games Claude sessions since 11-20, `11-scripts/allroll.py`): 166 h inside tool calls: tests 26 h, waiting on background jobs 26 h, captures 20 h, git 17 h, builds 16 h, `gh` 16 h, gm other 12 h, installs 9 h, typecheck 6 h. (Fleet-wide session wall, 367 h, includes idle gaps between turns of a resumed session, so no fleet-wide share is given.) By kind: waiting on background jobs 229 min (24 %), captures and verify 152 (16 %), tests 94 (10 %), builds 72 (8 %), clones and installs 53 (6 %), gm other 51, git 36, gh 33, typecheck 17. Median tool share per ticket 88 %.
- **Evidence** (rollouts). #932: two `vite build --mode published` runs of ~10 min each, 51 min polling background captures. #927: 52 of 79 min waiting (`until ! pgrep -f bump-core.sh`, 10 min; `gm look shell` captures, 3 × 4–10 min). #924, #927 and #928 each ran `scripts/bump-core.sh` on the same day for the same core. #994: 55 min waiting on render jobs. Claude's Bash tool stops a wait at 10 min, so long jobs become chains of 10-min polls.
- **Root cause.** Workers do full published builds, shell captures and core bumps on a host at load 50–100, with no shared build cache; several tickets repeat the same heavy step.
- **Fix.** (a) Workers never bump core: the bump lands on main first (auto-update), and a ticket that needs a newer core declares it and waits for the pin (a blocked-by link), instead of three workers each spending 10 min and turning their PR into an all-games PR. (b) A content-addressed cache for `gm build assets` and the published build (core #1114 is already open for the asset cache); CI and publish reuse the dist the batch CI just built instead of rebuilding from a fresh checkout. (c) One capture command that returns when the frame is ready, instead of sleeps and polling.
- **Owner.** core (gm build cache, capture), open-games (bump rule in the prompt), executor-host (dist reuse in og-publish).
- **Saving.** Estimate: 10–20 min of a 41-min median agent stage; on #927/#928 also the 14 extra CI minutes for all four games and a day of "not all games published".

### F7. CI is 15 min for a queue of small PRs because it runs on the loaded host, serially per game

- **Measured.** Start → merged median 15 min (11–30) in the 20; 5–9 min on 11-26 at load 9–31. #985: one PR, one game, 27 min at load 53. Batch logs print the load: 33.9, 41.9, 47.4, 52.6, 53.1, 54.0, 67.9, 91.7.
- **Evidence.** `og-local-ci.sh` runs `pnpm install`, then typecheck, test, build per game in sequence. Vitest's own output in `og-merge-982.log`: "193 workers spawned · ~2.57s startup each … at least ~121.58s faster with isolate: false" (Blobs) and "~34.27s faster" (Dusk Helm).
- **Fix.** Take vitest's hint for Blobs and Dusk Helm (`isolate: false`, or `pool: 'threads'` with shared workers) after checking the suites don't depend on isolation; run typecheck and test in parallel with build; run CI on the PC. Lens 15 covers CI in depth.
- **Owner.** open-games (vitest config), executor-host.
- **Saving.** 2–2.5 min per CI run from the vitest change alone (vitest's own estimate); 5–10 min per run under load if CI leaves the NUC.

### F8. Publish rebuilds what CI just built (median 20 min merged → live)

- **Measured.** Merged → own game's tested build: median 20 min (p25 9, p75 35) in the 20; Dusk Helm cases 19–35 min.
- **Evidence.** `og-publish.sh` checks out main fresh and runs `gm publish`, with the build timeout raised to 90 min because "a fresh publish worktree rebuilds every game asset (gm build assets ~25 min under load)". The batch's CI built the same tree minutes earlier in `og-ci-b<id>-0`. Before the publish, `cc()` can sleep up to 6 × 30 s per merged PR.
- **Fix.** Publish from the batch's merged worktree dist when its tree hash equals main's; keep the fresh build as a fallback. Run the close-check after the publish starts, not before.
- **Owner.** executor-host, core (gm publish `--dist`).
- **Saving.** Estimate: 10–15 min per Dusk Helm publish; also shortens the lock hold in F1.

### F9. The post-publish check fails 7 times in 16 for reasons that are the host, and nothing acts on it

- **Measured.** 16 of the 20 had a QA hook result: 8 pass, 7 fail, 1 no-check. Fleet-wide: 36 of 180 `*.play.log` end `exit=1 qa-game-play`. Reasons across all logs: "could not tap Play" 20+2, cover/logo "not shown within 30 s" 5, "check stopped: over 170 s" 4, bridge error 3, one key no frame change 3.
- **Evidence.** `qa/game-publish/build_01M86E3R….play.log` (PR #981): "page.goto: Timeout 30000ms exceeded … host load 92". `build_01M85P57….play.log` (PR #965): "host load 61". None of the 7 failures produced a rework or a comment on its ticket.
- **Root cause.** The check drives a browser on the saturated host with fixed 30 s limits, so its verdict tracks load. A noisy check gets ignored, which is how Dusk Helm's play check failed 19 times unread.
- **Fix.** Run the play check off the NUC (the PC, or the QA phone path lens 16 describes); scale the timeouts by load or retry when load > 40; write the verdict to the ticket and file a P0 only on two consecutive failures of the same step.
- **Owner.** core (QA hook), executor-host.
- **Saving.** No minutes on the median path; it makes "verified working" mean something, which is the last stage of the timeline Kevin asked about.

### F10. "Ready" sits unjudged: a visual PR marked ready waits for the Executor's look

- **Measured.** #1039: ready 05:28Z, Executor's look 08:58Z (207 min), then 66 min for a rework slot. 02b counted 25 gated PRs, median 2 h.
- **Fix.** Per 02b: a timeout on the gate (ship on green after 30 min, Kevin's verdict reworks later). Not re-measured here.
- **Owner.** executor-host. **Saving.** ~2 h on each gated PR (about 1 PR in 8).

### F11. Smaller ones

- **aiur's GitHub budget hold makes workers sleep.** 73 of 2,543 `ticket_transition` writes (11-27 → 11-29) failed with `local_hold` (`shared_budget` 57, `actor_budget` 12, broker timeout 4). #924 lost ~30 min marking its PR ready. Owner: aiur. Fix: queue the write and return success to the agent.
- **Daemon restarts cut starts.** 31 daemon run directories on 11-28; #1148's first start was cut at 23:11Z and restarted 23:26Z. Owner: aiur / executor-host.
- **Orphaned claims after rewake turns** (#834 17:24Z, #848 00:28Z: "Released orphaned in-progress claim"), 13 min each. Goes away with F4.

## What the full timeline looks like after the fixes (estimate)

| stage | now (median of the 20) | after | by |
|---|---|---|---|
| filed → todo | 3 (p75 33) | 1 | F2 |
| slot wait | 84 | 5–15 | F3, F4 |
| start-up | 6 | 1 | F5 |
| agent work | 41 | 25–30 | F5, F6 |
| merge queue | 70 | 10–15 | F1, F2 |
| CI + merge | 15 | 6–10 | F7 |
| merged → live | 20 | 5–10 | F8, F1 |
| live → checked | 10 | 10 | F9 (trust, not time) |
| **filed → merged** | **330** | **~60–110** | |
| **filed → checked** | **462** | **~80–130** | |

The 11-26 afternoon tickets (106–138 min filed → merged with none of the fixes, only a quiet host) show the estimate is not optimistic.

## Data tables

### Slot wait and fleet state per ticket

| ticket | todo → first turn | workers busy min / median / max | tickets waiting (todo + rework), median |
|---|---|---|---|
| #834 | 342 | 6 / 11 / 18 | 23 |
| #848 | 4 | 13 / 13 / 13 | 20 |
| #924 | 6 | 1 / 1.5 / 2 | 14 |
| #926 | 18 | 1 / 2 / 4 | 13 |
| #927 | 59 | 0 / 3 / 4 | 12.5 |
| #928 | 61 | 1 / 3 / 4 | 12 |
| #932 | 150 | 1 / 3 / 7 | 13 |
| #940 | 147 | 2 / 3 / 4 | 18.5 |
| #950 | 307 | 0 / 3 / 5 | 14 |
| #952 | 367 | 0 / 3 / 5 | 14 |
| #976 | 88 | 1 / 2 / 3 | 17 |
| #983 | 59 | 2 / 3 / 4 | 15.5 |
| #985 | 80 | 4 / 4 / 4 | 14 |
| #988 | 174 | 2 / 4 / 5 | 18 |
| #989 | 193 | 2 / 4 / 6 | 17 |
| #994 | 59 | 2 / 3 / 4 | 18.5 |
| #1025 | 113 | 3 / 7 / 8 | 18 |
| #1039 | 4 | 5 / 5 / 5 | 14 |
| #1137 | 6 | 4 / 4.5 / 5 | 24.5 |
| #1148 | 211 | 4 / 5 / 8 | 27 |

(Workers busy = games tickets in `agent:in-progress` sampled every 5 min from `notes/02-eff-states-games.csv`.)

### Merge-queue window per ticket (what ran between ready and CI start)

From `11-scripts/win.py`:

| ticket | wait | what held it |
|---|---|---|
| #848 | 273 | serial og-merge queue, 15 runs ahead (11-20 21:56 → 11-21 01:47) |
| #924 | 36 | batch 133059Z publishing to 14:14; bump #943 13:50–14:26 |
| #926 | 188 | batch 085445Z to 11:54 (12 PRs, 1 merged); bump #922 lock to 13:18; stills #16 ×3, #924 |
| #927 / #928 | 90 / 92 | bump #922 to 13:18; host-steps re-exec 13:03 |
| #932 | 41 | batch 133059Z to 14:14; bump #943 to 14:26 |
| #940 | 54 | batch 155628Z to 16:51; bump #947 from 16:34; stills #16 ×2, #940 |
| #950 | 137 | batch 224507Z to 00:07; bump #959 23:33–01:16; stills #16 ×3 |
| #952 | 3 | none |
| #976 | 141 | bump #982 06:31–07:41; stills #693 07:30–08:24; bump #990 08:24–08:40; stills #4 |
| #983 | 151 | batch 100122Z to 10:56; bump #997 10:44–11:30; stills #819, #956, #962 |
| #985 | 70 | batch 084947Z to 09:51; stills #4 ×2 |
| #988 / #989 | 82 / 52 | lock free; stills #956 11:56, #962 12:37 |
| #994 | 228 | batch 125442Z to 13:51; bump #1004 13:08–15:30; bump #1007 15:22–16:46; stills ×8 |
| #1025 | 21 | batch 230258Z to 23:38 |
| #1039 | 48 | batch 095415Z to 10:45; stills ×5; bump #1047 waiting |
| #1137 | 12 | none (bump #1149 waiting on the lock) |
| #1148 | 20 | none logged |

### Fleet-wide checks (11-20 → 11-29 unless stated)

- First todo → first turn, all games tickets: n 88, median 50, p75 188, p90 1,142 min; 422 ticket-hours.
- Rework label episodes: n 2,406, median 4.3 min, p75 17, p90 58.
- Host stills: 312 captures, median 13.8 min, p90 39.7, 93 h.
- Bump og-merge runs since 11-23: 71; start → merged median 35.7 min, p90 134.8; merged → lock released median 48 min (n 61); 69.8 h in CI, 46.0 h after merge.
- Workspace `after_create`: Open-Games median 351 s (n 18), core 41 s (n 53); `before_run` median 1 s.
- Turns entered from ci-wait: 778 (147 h); at ~120 min: 187 (60 h).

## Proposals in order of minutes saved on the median ticket

1. **Unlock the merge queue** (F1): release the merge lock before publishing; bumps ride in batches; one bump per cycle; publish only changed games. ~55 min per PR. executor-host, then aiur.
2. **Stop spending slots on finished and waiting tickets** (F3, F4): no dispatch on a merged PR without a new instruction; host CI posts a commit status and the timer rewake goes; P0 and red-main fixes jump the queue. ~35–70 min per ticket. aiur + executor-host.
3. **Split the host loop and retire host stills** (F2): batch starter on its own loop now, core #782 after. 13 % of merge wait, 20 min per parked follow-up, 20–25 min per stills round.
4. **Make the machine part of a turn cheaper** (F5, F6, F7, F8): reference clone without review media, no worker-made core bumps, build cache shared by worker, CI and publish, vitest without per-file isolation. ~20–30 min across agent, CI and publish.
5. **Move the play check off the loaded host and make a failure do something** (F9).

On Kevin's four questions, from this lens:
- *Games only testing their own changes:* already true for a game PR since 11-20 (`og-local-ci.sh` selection). What still tests every game is the core bump, ~10 times a day, plus any worker PR that carries a bump (#927, #928). Fixes 1 and 4 remove most of that.
- *Breaking games blocking fixes:* none of the 20 was red in CI; what blocked them was the shared lock, not a red game. The one void batch (085445Z, 11-23) cost #926 91 min. The fix that would have ended the 11-19/20 red wave (#834) waited 342 min for a slot: priority for red-main fixes (2).
- *Stability and testing:* the post-publish check is the weak point (F9).
- *End-to-end lifecycle and build queue:* the queue, not the work, is the timeline (60 % of the median ticket).

## Gaps

- 11 of the 20 tickets are from 11-23/24. The slot-wait and merge-queue medians describe those days more than the whole window; the fleet-wide rows (slot wait median 50, merge queue median 70 over 97 PRs) are the better general numbers.
- Bump lock-hold ends come from `og-merge-<pr>.log` mtimes and are capped at 200 min; a bump PR later appended to by a batch would read long. The 67 % bump share of merge-queue wait is an estimate; the direction (bumps are the largest single holder) holds in every ticket window I read by hand.
- The host loop logs no iteration marker, so "loop busy in stills" is inferred from the gap after each `stills #n` line (an upper bound on capture time).
- Why the daemon declined a dispatch is only logged from 11-27; for 11-23/24 the cause (cap 2–3 with 12–18 waiting) is inferred from label concurrency and the config backups. The backups don't say whether each file holds the value before or after the edit.
- Codex rollouts use one `exec` tool with JavaScript; I could time them but not sort their commands by kind, so the 84 % figure is Claude-run tickets only.
- Ask → filed is not measured here (no clock time for Kevin's ask on these tickets). Review-card timing exists for only 2 of the 20.
- I did not measure CPU by process, so "stills, CI and publishes cause the load that forced the cap down" is a reasoned link, not a measurement.
- Not run: any build, test, browser or gh API call. Nothing on GitHub, the daemons or the scripts was changed.

## Verification

Adversarial check of the findings above, 2026-11-29. Read-only; 3 GitHub API calls (three ticket lookups). Scripts: `11-scripts/verify/v1.py` … `v8.py`. Verdicts: confirmed, corrected (the wait is real but a number, cause or fix is wrong), refuted, unverifiable.

| # | finding | verdict |
|---|---|---|
| F1 | merge lock held while games publish | **confirmed**, three corrections |
| F3 | fleet at 2–4 workers, 38 % of slot-hours wasted | **corrected**: the waits are real, the 32 % "already merged" share is refuted, the cause is mostly the Codex quota, not CPU |
| F2 | one host loop for stills, triage and batch starts | **confirmed**, two corrections |
| F4 | timer rewakes out of ci-wait | **confirmed** |
| F5 | 6-minute workspace creation | **confirmed**, one caveat on the fix |
| F6 | agent's hour is 84 % machine time | **confirmed** for the measurement; part of the fix is already built |
| F7 | CI 15 min on the loaded host | **confirmed**, but where the minutes go inside a run cannot be measured |
| F8 | publish rebuilds what CI built | **confirmed**, and understated |
| F9 | play check fails on host-load timeouts | **corrected**: most failures were a real Dusk Helm defect, not load |
| F10 | visual PR waits for the Executor's look | **confirmed** for the one ticket; the fix has a cost |
| F11 | budget holds and restarts | **confirmed** for the counts; the 30-minute loss on the menus ticket not re-checked |

### F1 merge lock: confirmed

Re-derived with my own script (`v1.py`) from `02b-pr-stages.csv`, `02b-og-merge-runs.csv`, `02b-batches.csv` and the `og-merge-<pr>.log` mtimes:

- 97 worker PRs without a visual gate, 285 PR-hours, median 70 min ready → CI start: **same**.
- Core-bump publishing under the lock 114 h (40 %): **same**. Another batch publishing 26 h (9 %), another batch in CI 21 h (7 %): **same**. Bump waiting plus CI: I get 60 h (21 %) counting only the last run of each bump PR, against 78 h (27 %) in the report, which also counts the 9 earlier runs of re-pushed bumps.
- Merged → lock released for bumps: median 47 min, 46.0 h in total (n = 62): **same**.

Corrections:

1. **71 is runs, not merges.** 71 bump og-merge runs, 62 bump PRs merged (about 9 a day).
2. **The bump's four-game CI is about 18 min, not 65.** Bump #1004 started 13:08Z on 11-24 but batch 125442Z held the lock until 13:51:14Z (`02b-batches.csv`), so it waited 43 min and its CI ran about 22 min (merged 14:13:30Z). Across the 62 merged bumps, CI after the lock was taken is a median 18 min (estimate; lock-acquire time is inferred). The 70-min "four-game CI" of bump #982 and the "about 65 min CI" of #1004 are mostly lock wait.
3. **Code location:** the lock is taken at `og-batch.sh` line 25 (`exec 9>…; flock 9`), not 23.

Things the finding did not say, which change the fix:

- **Half of the publish tail is the post-publish check, run inside the lock.** `gm publish` runs `ops/bin/ogm-qa-review-hook --game-publish` synchronously with a 20-minute limit (`~/ogm-stack/packages/gm-cli/src/commands/publish/index.ts` lines 996–1005). In bump #1004's 77 min after merge, the four checks took 17.8 + 8.8 + 7.3 + 5.9 = 40 min (`02b-publishes.csv`, `min_to_qa`); the next game's build did not start until the previous game's check ended (Blobs check done 14:36:22Z, Dusk Helm build created 14:46:42Z). Since 11-23: 189 publishes, median 6.7 min of check each, **25 h of merge-lock time spent waiting on the check** (estimate: assumes every publish ran under the lock).
- **A waiting bump always wins the lock.** `og-merge.sh` blocks on `flock 9`; `host-steps.sh` line 73 only tries `flock -n` once per loop (2 min or much longer). Bump #1007 started waiting at 15:22Z and took the lock the moment #1004 let go at 15:30Z; the item-library PR (#1003), ready since 13:00Z, waited another 76 min.
- **Releasing the lock is not enough.** Line 73 also refuses to start a batch while any `og-batch.sh` process is alive, so the publish has to move to a separate process, as fix 1 says.
- **Fix 1 alone moves the wait, it does not remove it.** Publishing held the lock 63 h in 6.7 days (46 h bumps, 17 h batch tails), about 39 % of the clock. Detached, those publishes still run one at a time under `.og-checkout.lock`, so a merged PR queues behind bump publishes instead of waiting to merge. **Corrected saving: about 55 min on filed → merged; less on filed → live unless bumps also publish less (fixes 3 and 4) and the check runs outside the publish.** I cannot put a number on the live saving without simulating the queue.
- Not already built: `og-batch.sh` and `og-merge.sh` still publish under the lock; line 142 still publishes every registered game after a shared change; `host-steps.sh` line 67 still skips the bump branch.

### F3 slot wait: corrected

Confirmed: the slot-wait numbers reproduce exactly from the researcher's script (window median 50 min, n = 88; 11-23 104, 11-24 164, 11-26 16, 11-27 2, 11-28 77). Cap history in the config backups is as stated. The test-timeout ticket (OG #834) did wait 342 min and was dispatched 6.5 min after the Executor's "blocking every merge" comment (15:59:24Z → 16:05:51Z, 11-20). 411 "no available orchestrator slots" lines for the publish-rights ticket (OG #1148); the report says 407.

Refuted: **"133 h (32 %) on tickets whose last PR had merged".** The `after_pr_merged` column means after the ticket's **first** merged PR (`notes/02-scripts/labels.py` line 19: `merged[n]=min(…)`). The hours sit on multi-round tickets doing new work: OG #979 32 h (2 merged PRs), #31 13 h (6), #7 8 h (2), #40 8 h (5), #41 7.5 h (8), #14 7.5 h (5). Turns that started with every PR of the ticket merged and produced no new commit or PR: **84 turns, 16 h, 3 %** of 470 in-progress hours 11-22 → 11-26 (`v4.py`; an upper bound, since the cache holds only each PR's last commit). So the "38 % more usable slots" is not there. What remains is the ci-wait rewake share (F4): 51 h, 11 % of in-progress hours in that window by my count.

Root cause corrected: **the cap of 2–3 on 11-22 → 11-26 was a provider-quota decision more than a CPU one.** The config backups carry the reason: `config.bak-20261122T072308Z` "Codex bridge (Kevin ~05:00Z: 'Claude workers, cap 2-3'; Codex 99% used)", then "load 260, swap full: lowered from 3" on 11-23 00:20Z, restored to 3 at 02:15Z. On 11-28 evening the binding limit was a runtime setting ("AGENTS 3/3 (binding: session max_concurrent_agents)") while the file said 6, with the Codex usage floor held. Moving CI and publishes off the NUC would not have lifted the 11-23/24 cap; more provider capacity (or cheaper turns) would.

Fix corrected:
- "aiur: do not dispatch a ticket whose PR is merged unless a new instruction arrived" would not stop the post-merge turns, because a new instruction does arrive: `og-batch.sh` line 149 sends "Post the review round for Kevin now" through `decide.sh` to every merged "Refs" ticket. If those turns are unwanted the change is in that host script, and the prize is 3 % of slot time, not 32 %.
- Priority for red-main, failed-publish and P0 fixes stands. Note OG #834 waited at cap 6–10 with 6–18 workers busy, so this is an ordering problem, not only a small-cap problem.
- **Corrected saving:** slot wait is driven by quota and by ordering. Estimate 0–35 min at the window median, depending on Codex capacity; the 70-min figure needs the cap raised, which these fixes do not do.

### F2 host loop: confirmed

Re-derived (`v2.py`): 312 captures since 11-20, median 13.8 min, p90 39.7, 93.1 h; 22.3 h on 11-28, 15.7 h on 11-24; 62 tickets, median 3 captures. Longest 129 min (OG #4, 11-27 18:19Z). All **same**. The touch-icon example holds: bump #997's log was last written 11:30:17Z, so the lock was free from 11:30Z; `host-steps.log` shows stills for #819 at 11:11Z, #956 at 11:56Z, #962 at 12:37Z, and the batch at 12:54:42Z.

Corrections:

1. **A capture is bounded, loosely.** Each `shell-local/run.sh` call runs under `timeout 1500` (25 min; `host-steps.sh` lines 156–159), and a Blobs capture is up to three calls. So the bound is 25–75 min, not "none".
2. **Core #782 is closed** (closed 2026-11-14, "gm look shell exits 3 without stills in worker sandboxes"). Workers can already take their own stills, as the report itself saw on three tickets. Host stills go on because the Open-Games prompt still tells workers to ask (`.aiur/prompt.md` lines 65–66: "App-shell stills are host-only too … put `Executor: shell stills <dist path> TAP=<taps>` in the workpad") and the visual gate takes them itself (`host-steps.sh` lines 54–56). The removal is a prompt and gate change, not a core ticket.
3. Part of the parked-follow-up wait was the old serial og-merge, gone since 11-23: the menus ticket (OG #924) was filed 07:32Z on 11-23 while the loop sat in `og-merge 918` from 07:23Z to 08:53Z, then three captures. The 33-min cases on 11-24 are stills alone.

Added: **a third of captures fail.** 216 of 636 `exit=<n> host-steps stills` lines in the whole log are exit 1, and each failure sends the worker round again.

### F4 ci-wait rewakes: confirmed

Reproduced exactly: 778 turns entered straight from ci-wait since 11-20, 146.9 h; 187 of them 118–123 min into ci-wait, 60.1 h, 56 tickets. Config line 68 reads as quoted. Neither `og-batch.sh` nor `og-local-ci.sh` posts anything to GitHub. aiur's poller does read commit statuses as well as check runs (`~/github/aiur/src/lib/aiur/github/ci_poll_batch.ex` lines 250–256, `StatusContext`).

Unverifiable: that a posted status makes aiur treat the PR as green. The same config comment says the repo's "required/boundary" check is "always red" with Actions off; a status under another name may not clear that. The fix needs a test on one PR first. Also note the 776 turns of 11-19 → 11-21 were already removed by the 120-min setting; what is left to save is about 7.5 slot-hours a day.

### F5 workspace creation: confirmed

Re-derived from `~/.aiur/logs/*/log/aiur.log` (`v7.py`): Open-Games `after_create` median 353 s, p90 598 s, minimum 321 s, n = 19. Hook line 2 is a plain `git clone` from GitHub. A fresh worker clone is 2.77 GiB of pack (`~/.aiur/w/its-everdred/open-games/996/.git`, 3.0 GB on disk); the 3.29 GiB figure is the shared checkout, which also holds PR refs. Review media on main: 2,705 files, 1.39 GB, against 2,215 other files, 0.44 GB.

Caveat on the fix: workers run sandboxed with only the workspace bound. A `--reference` clone without `--dissociate`, or a `git worktree`, keeps objects or the git dir outside the workspace, which the worker may not be able to read or write. Use `--reference … --dissociate` (as the finding's body says) or a local `git clone` copy; the summary line that offers a worktree is the risky variant. Not measured: how the 6 min split between clone, checkout, install and `materialize-workspace.sh`.

### F6 machine time: confirmed, fix partly built

Re-derived with overlap removed (`v8.py`, 22 Claude sessions of 15 tickets, whole sessions): 1,238 min wall, 1,004 min inside tool calls counted once (81 %; 87 % once idle gaps between turns are taken out). Parallel calls add only 10 min of double counting, so the 84 % stands.

Corrections:

- **The shared asset-build cache already exists.** `gm build assets` caches under `~/.cache/ogm/assets` (171 MB now) since core commits "Share the asset build cache across checkouts" and "Harden the shared asset cache" (2026-11-23). Core #1114 is closed (2026-11-21) and is about a publish build timeout. The comment in `og-publish.sh` ("until the asset cache lands (core #1114 reopened)") is stale. What does not exist is reuse of the built `dist`.
- The two worker bumps I checked were to **different** cores (#924: `b781d5e9`, 09:53Z; #927: `7da56ef2`, 10:45Z), not the same one. The scenario ticket read the stuck bump PR #922 first: workers bump because the automatic bump takes hours to land. "Workers never bump" only helps once F1 makes the automatic bump fast; otherwise it converts 10 min of work into hours of blocked-by wait.

### F7 CI time: confirmed, breakdown unverifiable

The vitest lines are in `og-merge-982.log` as quoted (193 workers, ~121.58 s for Blobs; ~34.27 s for Dusk Helm), and the one-PR batch 100122Z shows ~69 s for Dusk Helm at load 53. In that 27-minute run the vite build took 2 min 43 s, so about 24 min went to install, typecheck and tests, but the CI log has no timestamps per step and the per-step logs in `/tmp` are deleted at the end, so nobody can say which. Two duplications visible in the code: every game's `build` script starts with `tsc --noEmit`, so the typecheck runs twice per game per run; and each batch runs `pnpm install` in a fresh worktree. First step for this finding: a timestamp on each `== <game> <step>` line.

### F8 publish rebuilds: confirmed, understated

`gm publish` (same source file, lines 412–612) makes its own worktree, runs `pnpm install --offline`, the production build, a second `vite build --mode test` for games whose test script is `gm test`, the game's test suite again, a capture, and then the synchronous check. CI's `build` already uses `--mode published` for all four games, so the artefact is the same kind. There is no `--dist` option today (flags are `api`, `checkout`, `sha`, `keep`); the fix is new work in core, not a host-script change.

### F9 play check: corrected

Counts reproduce: 180 play logs, 36 end `exit=1`, 141 `exit=0`.

Root cause refuted for the majority: **24 of the 36 failures are Dusk Helm, and 19 of those are "could not tap Play" on 11-24 → 11-26, which was a real defect.** OG #1021 ("Play never appears on the title (bar stuck ~60%, HUD over title); prod play-check failing since 11-24", closed 11-26) says so in its own body: "19 failures, none acted on". The check was right; nobody read it. The load link is not shown by the data: `host load` is printed only in failing logs (33 of them, values 12 to 129), never in passing ones, so there is nothing to compare against. At most 12–17 failures (Blobs bridge errors and 170-s stops, late "not shown within 30 s") could be load.

So the fix order flips: **write the verdict on the ticket and act on a repeat failure first** (CLAUDE.md gained a P0 rule for this on 11-25); moving the check off the NUC is second, and should not be justified by these counts.

### F10 visual gate: confirmed for the ticket

The portrait-title timeline is as stated (ready 05:28:07Z, Executor's comment 08:58:07Z, next turn 10:04:38Z on 11-26). Fleet numbers from `02b-pr-stages.csv`: 25 gated PRs of 471 in the 15 days, median 104 min; 13 of 262 since 11-20, median 353 min; 12 of 109 batch-era worker PRs. "About 1 in 8" is right only for the batch era.

Cost of the fix: in this very case the look found a blank phone-portrait menu. Shipping on green after 30 min would have put that on prod. A cheaper guard is an automatic blank-frame test on the stills, with the look only when it fails.

### F11 smaller ones: counts confirmed

75 `ticket_transition` lines with `local_hold` (57 `shared_budget`, 8 `actor_budget` by my grep; the report says 73, 57, 12). 31 run directories dated 11-28, though `~/.aiur/logs` holds every daemon on the host, so that is not 31 restarts of one daemon. The 30 min lost on the menus ticket was not re-checked.

### Waits this lens missed

1. **The post-publish check runs inside the publish, inside the merge lock**: 25 h of lock time since 11-23 (see F1). Running the hook after `og-publish` returns would cut the lock hold by about a third on its own.
2. **Bumps jump the queue** by blocking on the lock while batches poll for it (see F1). Nine bumps a day each take the lock ahead of every waiting worker PR.
3. **A PR ready just after a batch starts waits the whole batch, tail included.** The import-retry PR (#993) was ready at 08:52Z on 11-24, 3 min after batch 084947Z started, and entered the next batch at 10:01Z. Median batch length is 30 min, of which 20 min is the publish tail.
4. **Publishes fail a third of the time**: 26 of 72 `og-publish` lines in batch logs since 11-23 are exit 1, and 25 of 71 in `02b-batches.csv`. Each failure leaves a merged change not live until something retries it; this lens counted only the two outage tickets.
5. **Typecheck twice per game per CI run**, and no per-step timing in the CI log (see F7).
6. **Follow-ups are queued with the wrong game label.** `host-steps.sh` line 202 adds `game:blobs` to every worker-filed follow-up, whatever its game; the touch-icon tickets for Dusk Helm and RestoreBound went through that line. The label drives which skills aiur inlines. Not a wait, but wrong context on every such ticket.
7. **PR open → ready.** For non-bump PRs merged since 11-23 the gap is a median 101 min (n = 125, `min_created_to_ready`), though the "ready" time falls back to the last commit date for 51 of them, so this mixes real rework with a measuring artefact. Not broken down here or in the report.
8. **Ask → filed** is still unmeasured for games tickets, as the report's own gaps say.

### Could not check

- Whether a posted commit status would end the rewakes (F4).
- The split of the 6-minute workspace hook and of CI time by step (F5, F7): not logged.
- The live-time saving of F1 after publishes are detached: needs a queue simulation.
- Codex-run tickets' tool time by kind (same gap as the report).
