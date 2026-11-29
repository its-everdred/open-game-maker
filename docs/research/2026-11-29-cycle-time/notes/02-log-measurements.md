# 02 Log measurements: where fleet time went, 2026-11-15 → 2026-11-29

Measured from machine logs on 2026-11-29 (read-only). This is the quantitative layer under `docs/research/2026-11-29-ops-root-causes/01-incidents.md`, which built its incident classes and hours from the hourly logs. Two companion notes cover the parts that live outside the daemons:

- `02b-host-steps.md`: merge lock, og-merge and og-batch runs, publishes, post-deploy QA.
- `02c-ci.md`: core GitHub Actions.

Their headline numbers are repeated in §7–9 below.

**Repos.** "core" is `its-everdred/open-game-maker` (aiur instance e110d74831). "games" is `its-everdred/open-games` (aiur instance 940a3884be). Ticket numbers are given as core #n or OG #n.

**Units.**
- **Ticket-hours** add up across tickets: ten tickets waiting one hour is 10 ticket-h.
- **Fleet-hours** count wall-clock time when the whole fleet stood still.
- **Slot-hours** count configured worker slots × time.

## 0. Sources and how they were read

| Source | What it gives | Coverage | Read with |
|---|---|---|---|
| GitHub issue events, both repos (`gh api repos/<r>/issues/events`, paced 1 call/s, 147 + 300 pages) | Every `agent:*` label add and remove with timestamps, closes and merges | core: full window from 11-13 21:32Z. games: only from **11-17 01:22Z**, because GitHub caps this endpoint at 300 pages. Label states set before 11-17 that never changed again are missing, so games numbers are lower bounds | `02-scripts/fetch_events.py`, `labels.py` |
| `gh pr list --state all` (2 calls) | PR ↔ ticket mapping (`aiur/<n>` branches), created and merged times | 11-08 → now | `prs-*.json` |
| `~/.config/aiur/<inst>/<repo>/*.alerts.ndjson` | Dispatch declines, stalls, orphan releases, no-op caps, takeover advisories, restarts | Whole window, but dense only from **11-26/27**; before that the file holds few alerts | `alerts.py`, `decline_hours.py` |
| `~/.config/aiur/<inst>/<repo>/decisions.ndjson` + `decisions.json` | Every Command: requested, routed, mooted, expired or answered, with blocking flag, kind and audience | Whole window | `decisions2.py` |
| `~/.config/aiur/<inst>/<repo>/ticket-events/*.events.log` | Agent self-reports (`agent.blocked: …`) | Whole window | `selfblocked.py`, `blockedidle.py` |
| `~/.aiur/logs/<run>/log/aiur.log` (39 run dirs, 1 GB) | Daemon starts and gaps, orchestrator crashes | Only **11-26 19:02Z → now**; older run dirs are gone | `runs.py`, grep |
| `.aiur/config.bak-<UTC>` in both checkouts | `max_concurrent_agents` over time (a `.bak` holds the value in force *before* its timestamp) | Whole window | `todo_split.py` |
| Wake journals `~/.aiur/repo/its-everdred/<repo>/executor/*.executor.wakes.ndjson` | Executor wakes emitted | core from 11-27 07:04Z, games from 11-26 22:01Z | inline python |
| Executor session transcript (`~/.claude/projects/…/40d2abe5….jsonl`, main thread only) | When the Executor session was active | Whole window | inline python, `02-executor-session-gaps.txt` |

**Unusable sources.**
- `aiur-main analytics --since 2026-11-15 --json` returns telemetry last observed 2026-11-20T12:54Z, with 4 of 41 runs included ("skipped_large": 37), so it is stale and partial.
- `aiur-main history export` lists tickets but no timings.
- The events export feed (`events/export/seg.*.ndjson`) starts on 11-28.

**How states are counted.** Each ticket's *effective state* is its highest-priority `agent:*` label at each moment:

in-progress > retrying > rework > ci-red > ci-wait > human-review > error > paused > todo > parked > queued

The priority matters because `agent:queued` stays on a ticket alongside its working labels. Summing raw labels double-counts: core `agent:queued` alone is 8,699 h raw but 2,410 h as an effective state. Output files: `02-eff-states-{core,games}.csv` and `02-label-intervals-{core,games}.csv`.

**Caveats that apply throughout.**
- Labels show what aiur *believed*, not what a process was doing. An `agent:in-progress` label with no live worker counts as in-progress (see §6).
- `agent:rework` and `agent:ci-wait` hours include time a ticket waited for a free slot or a CI turn, not just work.
- Games numbers start at 11-17 02:00Z, about 12 % shorter than core's window, and are lower bounds.

## Summary: the five biggest sinks

| Rank | Sink | Stage | Size | Confidence |
|---|---|---|---|---|
| 1 | **Finished games tickets kept in active states.** After a ticket's last merged PR (no newer PR), games tickets spent 2,506 h in ci-wait, 1,012 h in human-review, 943 h in rework and 344 h in-progress, over **1,108 more agent turns on 76 tickets**. Core: 472 h human-review, 188 h rework, 77 turns on 12 tickets | after merge (no-op) | **~5,000 ticket-h games, ~740 core** | estimate (label-based; games is a lower bound from 11-17) |
| 2 | **Ready but not dispatched (agent:todo)** | before dispatch | core 2,536 h, games 2,046 h of todo. Core used **29 %** of its configured slot-hours and games **53 %**. Since 11-26, ≥ 52 % of core todo time was a `dependency` hold; `fleet_capacity` was under 1 % | todo hours exact; reason split covers 11-26+ only |
| 3 | **Human review that isn't waiting on Kevin.** core 1,336 h, games 2,052 h of human-review in all; about half of each (609 h core, 1,051 h games) came after the ticket's PR had already merged. `human_review_without_pr` alerts: core 17 episodes / 217 h, games 32 / 247 h (11-27+ only) | review | ~1,700 ticket-h after merge | estimate |
| 4 | **Parked / paused tickets** | before dispatch / work | core parked 4,200 h (72 episodes, median 63 h); games paused 686 h, parked 157 h | exact as labels; whether each hold was right is not measured |
| 5a | **Games merge path.** ready → batch start totals 812 PR-h (median 28 min, p90 5.4 h); the visual gate held 25 PRs for 336 h. Core-bump og-merges held the merge lock 29 % of the time. merged → published totals 523 h (p90 2 h, max 43 h). The 11-28/29 publish outage held PRs 22–25 h | green → merge, merge → prod | ~1,350 PR-h | estimate (see 02b) |
| 5b | **Daemon churn, 11-27 → 11-29.** core restarted 19 times in 48 h, games 15 times; 14 orchestrator crashes (13 from one undefined function in a swapped release); 636 + 172 "orchestrator unresponsive" episodes; 77 + 34 dispatch-cycle stalls (core max 9.0 h) | all stages | ~40 fleet-h of stall or down time over 3 days | exact for 11-26+; earlier unknown |

Smaller than expected:
- **CI:** core PR CI is a median 25.7 min push → green. Flakes cost about 47 h, and there was no queueing.
- **Blocking Commands:** 44 in all.
- **Executor session gaps:** 70 h of gaps of 30 min or more, longest 4.2 h.
- **Fleet idle with work ready (games):** only 8.8 fleet-h.

Larger than expected: no-op turns on merged games tickets, and the share of ticket life spent in ci-wait after merge.

## 1. Queueing for slots (stage: before dispatch)

Method: the effective-state `agent:todo` intervals from the labels, set against the configured cap at each moment (from the `config.bak` files) and the label-based in-progress count. Script: `todo_split.py`.

| | core (11-15 → 11-29) | games (11-17 → 11-29) |
|---|---|---|
| todo ticket-h (effective state) | 2,536 (367 + 8 episodes, median 28 min, p90 29.6 h, max 93.5 h) | 2,046 (265 + 35 episodes, median 7 min, p90 13.1 h, max 247 h) |
| … while in-progress < configured cap (a slot was free) | 1,513 h | 982 h |
| … while in-progress ≥ configured cap | 1,023 h | 1,065 h |
| Slot-hours configured / used | 2,373 / 693 (**29 %**) | 1,792 / 951 (**53 %**) |
| Free slot-hours while something sat in todo | 1,207 | 567 |
| Fleet-h with 0 in-progress and ≥ 1 todo | **69.6 h** in 147 episodes | **8.8 h** in 105 episodes |
| Mean concurrent in-progress | 2.17 | 3.87 |

Biggest core zero-fleet episodes:

- **11-24 19:46Z, 20.7 h.** Fourteen todo tickets, #1336–#1355, while Codex sat at 100 % (cause 12).
- **11-15 11:14Z, 14.3 h.** Only #803 was in todo, and it was held on a blocking Command ("Which pause menu is best?", open 74.7 h; cause 3).
- **11-17 00:23Z, 5.2 h.**

**Why todo tickets weren't dispatched, 11-26 19:00Z → now.** Each todo 5-minute slice is attributed to that ticket's latest `dispatch.candidate_declined` alert within 6 h (`decline_hours.py`). Before 11-26 the alerts file holds no declines.

| Reason | core h | games h |
|---|---|---|
| dependency (GitHub blocked-by) | 755 (52 %) | 149 (31 %) |
| no decline logged within 6 h | 655 (45 %) | 286 (59 %) |
| blocked_on_decision | 4 | 27 |
| unauthorized | 15 | 21 |
| optimistic_ref_unavailable | 9 | 3 |
| higher_priority_pending | 6 | 0 |
| github_budget_hold | 3 | 1 |
| handoff_hold / fleet_capacity / state_capacity | 2 / 2 / 1 | 0 |
| total todo since 11-26 19:00Z | 1,451 | 487 |

Decline alert counts, 11-26+:

- **core:** optimistic_ref_unavailable 815, dependency 696, handoff_hold 35, unauthorized 30, fleet_capacity 26, higher_priority_pending 24, github_budget_hold 18, blocked_on_decision 9.
- **games:** optimistic_ref_unavailable 1,406, dependency 173, optimistic_share 63, github_budget_hold 24, unauthorized 17, blocked_on_decision 14, fleet_capacity 12.

AIMD envelope holds show only as `aiur_perf envelope_hold` (42 lines since 11-26) and can't be turned into hours. `latched_lifetime`, `timeline_unreadable` and budget declines did not appear in the alerts since 11-26.

**Hand cuts to the cap.** The 11-22 → 11-26 "Codex bridge" removed 217 core and 312 games slot-hours below the nominal 5 and 6 (`config.bak` values). Because core used only 29 % of its cap, that is capacity removed, not work lost.

Examples:
- core #1362: 94 h todo (48 h at cap, 45 h with a free slot).
- core #1409, #1415, #1419: 76 h each, behind the #1408/#1412 planner dependencies.
- OG #36, #32, #44: 247 h each, never dispatched in the window.
- OG #1085: 66 h, blocked_on_decision plus an open Executor question (§3).

Confidence: todo hours are exact as labels. The "free slot" split is an estimate, because the AIMD envelope and the PC daemon are not modelled. Reasons are exact only for 11-26+.

## 2. Dependency blocks and declared blockers (stage: before dispatch / agent work)

- **Native GitHub blocked-by** is the largest named hold since 11-26: 755 core and 149 games todo-hours (table above). Core logged 169 `blocked_by_added` events in the window (issue events).
- **Declared blockers** (`dependency.declared_blocker` alerts, `declared-blockers.json`):
  - core: 15 declarations on 12 tickets; games: 7 on 7.
  - Only 2 were ever dismissed (core #1236→#1178, OG #27→#26) and none confirmed. The others stay "declared".
  - From declaration until the blocker merged, the declaring tickets spent core 62 h in-progress, 65 h rework, 109 h human-review and 65 h todo; games 148 h in-progress, 91 h rework, 106 h ci-wait and 32 h human-review (`declared.py`).
  - So most workers **kept working**. The workers' own words: "continuing independent work" (core #1399), "independent measurement continues" (core #1215).
  - The real cost is the human-review and todo time those declarations led to, about 175 h core and 140 h games (estimate).
  - Examples: core #1485 sat 65 h in todo after declaring #1395 and #1449; core #1361 sat 31 h in human-review waiting on #1355; OG #962 sat 71 h in rework and 54 h in ci-wait waiting on #16.
- Self-reported dependency waits are in §4.

## 3. Agents waiting on Kevin when they didn't need to (stage: review / agent work)

Method: every Command requested since 11-15 (`decisions.ndjson`), from request to the first moot, expiry or answer, joined to `blocking`, `kind` and `audience`. Output: `02-decisions-{core,games}.csv`.

| | core | games |
|---|---|---|
| Commands requested | 413 | 535 |
| Non-blocking, creator | 327 (96 h open, median 3 min) | 340 (1,023 h open, median 19 min, p90 6.8 h, max 85 h) |
| Non-blocking, executor | 53 (149 h, median 35 min) | 54 (127 h) |
| **Blocking, creator** | 9 (23.6 h; median 7 min; max 10.8 h) | 2 (12.4 h) |
| **Blocking, executor (engineering/ops)** | 2 (50.7 h) | 27 (229 h; median 45 min; max 79 h) |
| Blocking, no audience | 2 (76.2 h; core #803 pause menu, 74.7 h) | 2 (0.1 h) |
| How they ended | 311 superseded, 41 expired (agent_not_running), 25 resolved elsewhere, 14 relayed answers | 205 resolved elsewhere, 185 superseded, 72 relayed answers, 34 expired |

- **Product picks that held a ticket.** core #803: "Which pause menu is best?" was blocking for 74.7 h (11-15 → 11-18). It is the only todo ticket during the 14.3 fleet-h zero-dispatch episode on 11-15.
  - Other blocking product picks were short: core #1191 map maker (4 Commands, answered or mooted within 7 min); core #1282 Warrior walk and attack (0–5.8 h); core #1355 factory page (10.8 h); OG #480 and #466 screens (5–7 h).
- **Engineering questions raised as blocking.** These should have gone to the Executor or been answered by tooling: **27 games + 2 core, 280 h open in all**. Most are about host capability:
  - "Can the map index be populated…", "host-frame capture service", "preview upload route", "Which live build contains the merged Footsoldier fight?", "Can an Executor re-run ogm/boundary…".
  - OG #24 alone raised 10 between 11-19 and 11-21.
  - Still open now: OG #5 (79 h), OG #1085 (52.7 h), core #1472 (50.5 h), OG #4 (29 h), OG #881 (18.6 h), OG #710 (7.4 h).
- **Did the ticket do work meanwhile?**
  - OG #4 sat 29 h in rework after asking.
  - OG #1085 sat 66 h in todo (18 h attributed to `blocked_on_decision`).
  - core #803 was idle for the whole 74.7 h.
- **Totals.** Ticket-time spent waiting on a blocking Command is about **400 h** (sum of blocking open time, core 150 h + games 242 h; exact as open time, an upper bound as idle time). About 70 % of it is engineering questions, not product picks.

## 4. Agents believing they are blocked (stage: agent work)

Method: `agent.blocked` / `agent.handoff.blocked` self-reports in ticket-events (deduped by ticket and minute). For each, the time until that ticket's next in-progress turn, capped at the ticket's last label (`blockedidle.py`, `02-self-blocked.csv`).

| | core | games |
|---|---|---|
| Self-reported blocks | 25 | 47 |
| Idle until next turn | **285 h**, median 3.9 h, p90 30.5 h | **240 h**, median 0.8 h, p90 7.7 h |
| What they cite (keyword classes) | dependency on another ticket 9, CI/draft/PR 5, host or capture 3, other 4 | host capture/upload/still/render 20, CI/draft/PR 10, "Executor" 10, asset library write 4, dependency 3 |

Examples:
- **core #997, 47 h** in human-review: "Draft PR #1016 requires host installation into five protected pack directories".
- **core #1522, #1519, #1530, #1532, #1528, 20–30 h each** in todo on 11-28: "shared component exports are needed", "awaits #1408".
- **OG #17, 103 h:** 81 h in ci-wait after "handoff is temporarily blocked by GitHub actor-budget hold".
- **OG #12, 45.5 h** in ci-wait: "Push guard rejected two attempts to push…".
- **OG #4, 29 h** in rework: "Waiting for the Executor to identify the live build".

Related alert classes, with hours from paired open/resolved alerts (11-27+ mostly):
- `pr.human_review_without_pr`: core 17 episodes / 217 h, games 32 / 247 h.
- `agent.draft_handoff` (entered human-review with a draft PR, "blocked outside the ticket"): core 10 / 180 h, games 4 / 81 h. Raw counts are 79 core / 162 games alerts on 31 / 93 tickets.
- `executor_takeover` advisories ("still converging after N h"): core 9 / 299 h, games 34 / 597 h.

Confidence: idle hours are an estimate (the next turn may have come for another reason); counts are exact.

## 5. No-op loops on finished or merged tickets (stage: after merge)

Method: per ticket, find its last merged `aiur/<n>` PR with no newer PR, then sum effective-state hours and in-progress turns after that merge (`postmerge.py`).

| | core (417 tickets with a final merged PR) | games (388) |
|---|---|---|
| ci-wait after final merge | 26 h | **2,506 h** (OG #817 190, #878 180, #12 176, #17 175, #512 168) |
| human-review after final merge | 472 h (core #1223 120, #1202 94, #1282 69, #843 53) | 1,012 h (OG #40 67, #31 63, #980 53, #1039 52) |
| rework after final merge | 188 h | 943 h (OG #26 125, #889 106, #293 81, #4 71) |
| in-progress after final merge | 31 h, **77 turns on 12 tickets** (core #843 23, #1191 9, #1215 8) | 344 h, **1,108 turns on 76 tickets** (OG #26 79, #40 68, #512 65, #4 57, #752 51, #836 49) |
| todo / queued / paused after final merge | 25 h | 242 h |
| PR merged → issue closed | median 0 min, 33 of 270 over 1 h, total 1,291 h (core #1013 192 h, #1202 182, #1215 176, #1282 152) | median 132 min, 76 of 146 over 1 h, total 4,916 h incl. still open |

- Games agent time after the final merge (344 h) is **29 % of all games in-progress time** (1,178 h).
- `noop_turns_bounded` alerts: core 53 on 20 tickets (core #1408 15); games 94 on 25 tickets (OG #26 43).
- `merged_pr_reconciliation_failed`: core 32 (core #1110 31); games 143 (OG #710 45, #1001 39).
- `no_op_rework`: core 32 (core #1502 13).
- `duplicate-dispatch`: 4 log lines, no alerts.

Confidence: estimate. Some post-merge rounds are real follow-up work done without a new PR yet, so in-progress after merge is an upper bound for waste. ci-wait and human-review after the final merge are close to pure waste: a ticket in ci-wait takes no turns, and its PR is already merged.

## 6. Hangs and orphaned claims (stage: agent work)

Daemon logs and alerts, mostly 11-26+:

- `orphaned_claim` lines: 27. `claim_released` lines: 65.
- `orphan_claim_released` alerts: core 35 on 27 tickets, games 17 on 12. Examples: core #1497 ×5, #932, #1013; OG #1107 ×3.
- `tracker retry exhausted`: 2 log lines. `retry_exhausted` alerts: core 11 (core #1405 ×6), games 29 on 18 tickets. Several were HTTP 402 "Prompt tokens limit exceeded" (OG #626, core #840).
- `agent.stalled` ("made no progress for ~21–25 min; terminating"): core 15 alerts / 7 paired episodes / 8.8 h; games 17 / 2 / 0.9 h.
- `max_agent_duration`: 11 lines. exit 143: 17. EPIPE: 32.
- **in-progress labels held over 6 h** (the label says a worker owns the ticket):
  - core: 9 episodes / 80 h (core #1449 13.9 h, #1445 11.6 h, #1348 8.8 h).
  - games: 9 episodes / 319 h (OG #992 78 h + 46 h, #1001 51 h, #996 47 h, #972 34 h, #979 31 h). Those are orphaned or looping claims rather than real work (cf. 01-incidents F3 on OG #992).
- `agent:error` state: core 333 h (core #932 102 h, #819 77 h); games 152 h (OG #1028 38 h).
- `agent:retrying`: core 74 h, games 77 h.

Confidence: counts exact for 11-26+. Hours are lower bounds (alerts before 11-26 are sparse).

## 7. CI time and flakes (stage: PR → green CI). From `02c-ci.md`

- core `ci` on pull_request: 847 runs, median 21.8 min, p90 31.1 min. Push to green `ci / required` takes median 25.7 min, p90 37.6 min, max 8.7 h.
- No queueing: 0 runs waited for a runner, and every gap was a rerun.
- Final-attempt red rate 33 %, first-attempt about 40 %.
- **Flakes:** about 43, about 47 h lost (9 confirmed, 28.6 h). The flaky job is `browser tests`. Examples: aiur/350 8.4 h, aiur/874 6.1 h.
- 53 % of `ci` runs on main are cancelled by the next merge, so main is rarely seen green.
- Green PR CI slowed from 21.9 to 27.9 min over the week.
- In the labels, core `agent:ci-wait` is 310 h in all (median 6 min) and `agent:ci-red` 10 h. CI is not a large sink for core.
- Games has no hosted CI (all runs fail in 2 s with no runner). Games CI is local og-merge, see §8.

## 8. Merge-lock, batch and publish waits (stages: green → merge, merge → prod). From `02b-host-steps.md`

The window is games PRs merged 11-15 → 11-29: 319 worker PRs with a host merge record, plus 119 core bumps. Full method and caveats are in `02b-host-steps.md`.

| Stage (games worker PRs) | n | total h | median | p90 | max | confidence |
|---|---|---|---|---|---|---|
| ready → og-merge or og-batch start | 315 | 812 | 28 min | 5.4 h | 111 h | estimate ("ready" = latest of created, ready, push) |
| … PRs held by the visual gate (no timeout) | 25 | 336 | 2.0 h | 42 h | 111 h (OG PR #314) | estimate |
| merge start → merged (local CI + lock) | 319 | 71 | 8.4 min | 26 min | 2.6 h | exact |
| merged → every touched game published | 306 | 523 | 8.2 min | 2.0 h | 43 h (OG PR #779, Goblin Cellar) | exact |
| ready → published | 293 | 1,446 | 64 min | 12.5 h | 111 h | estimate |

- **Local CI:** single og-merge runs went red 14 % of the time and conflicted with main 12 %; there was a wave of 98 failures on 11-19 → 11-22. og-batch CI sets went red 21 %, and 38 of 153 PR entries were deferred to the next batch.
- **Batches:** median 30 min, p90 56 min. Only 2 were bisected (180 and 46 min); the 180-min batch on 11-23 merged 1 of 12 PRs.
- **Merge lock:** core-bump og-merges held it **103 h over 15 days (~29 % of the time)**, median 46 min, max 3.2 h. 124 of 271 publish attempts failed during those holds. Worker-PR waits overlapping those holds total 361 PR-hours (upper bound).
- **Batching made ready → prod slower:** median 30 → 185 min, p90 4.6 → 25.7 h after the 11-23 switch. CI per PR stayed at 6–12 min; the wait for a batch to start grew from 15 to 80 min. The 11-28/29 publish outage skews the "after" side.
- **Core repo:**
  - PR created → merged: median 39 min, p90 7.1 h.
  - merged → stack services restarted on it: median 40 min.
  - merged → web deployed: median 74 min, p90 3.6 h. Since the 11-26 quiet-hours rule it is a median 2.8 h; 37 of 185 waiting hours fall in quiet hours, and most of the rest come from six failed Netlify deploys on 11-28/29.
  - merged → pinned in Open-Games: median 3.0 h, p90 16.4 h.

## 9. Publish failures and publish → verified on prod

- **Failed publishes** (lower bound, because reruns overwrite logs): Dusk Helm 97 failed / 126 succeeded; Blobs 54 / 185. Failures cluster on 11-19/20 (52) and 11-28/29 (156).
- **Worst episode:** 11-28 → 11-29, when no game published. PRs merged on 11-28 waited 22–25 h (OG PRs #953 and #1005), and four core bumps each held the lock 2.4–3.2 h retrying failed publishes.
- Goblin Cellar went unpublished from 11-13 to 11-21, so its 119 bumps waited a median 15.7 h.
- **Publish → QA hook done:** median 6 min, p90 13 min, for the 131 builds that had a QA run.
- **Builds with no verification:** 211 of 451 builds have no QA log at all; that covers every build from 11-15 to 11-20. 166 passed, 39 failed and 35 had no check run. Unverified publishes are the norm for the first half of the window.

## 10. Daemon wedges and restarts (all stages)

Run dirs under `~/.aiur/logs` start at 11-26 19:02Z; earlier logs are gone (`runs.py`, `02-daemon-runs.csv`).

| | core | games |
|---|---|---|
| Daemon runs 11-26 19:02Z → 11-29 18:39Z | 20 (19 restarts; 17 of them on 11-28) | 19 incl. 3 failed boots (12:16, 12:30, 12:31Z on 11-28) |
| Down time between runs (sum of gaps) | 39 min (max 12.9 min) | 171 min + 13 min (the 11-28 10:12 → 12:33Z gap is 2.4 h) |
| Orchestrator GenServer crashes (`aiur.log`) | 14 in all: 13 × `DispatchPolicy.Eligibility.identity_decision/3 is undefined` (11-28 04:36 onward, 11-29) and 1 `MergedTicketReconciler` FunctionClauseError (11-27) | (in the same logs) |
| `system.orchestrator.unresponsive` episodes | 636, 13.0 h in all (median 0.6 min, max 0.9 h) | 172, 4.0 h (max 2.9 h) |
| `system.dispatch.cycle_stalled` episodes | 77, **20.7 h** (median 1.3 min, max **9.0 h**) | 34, 5.1 h (max 4.5 h) |
| `system.restart.handoff.completed` / `.fallback` | 14 / 6 | 11 / 0 |
| CONFIG RELOAD REJECTED | 2 log lines | — |
| Fleet-h with 0 in-progress while todo existed (labels, whole window) | 69.6 h (see §1; the 20.7 h episode is quota) | 8.8 h |

Earlier restarts (11-15 → 11-26) can't be counted from daemon logs. `executor/` holds 61 `aiur-release-build-*.log` and 2 swap logs, and `~/.aiur` keeps 23 `ogm-release-prev-2026111*/2026112*` snapshots (one per release swap, each a restart of both daemons). That gives **≥ 23 swaps in the window plus the 34 restarts measured since 11-26**. Confidence: exact for 11-26+, lower bound before.

## 11. Executor wakes and session gaps (stage: host steps between all stages)

- **Wake journals:**
  - core: 8,325 wakes since 11-27 07:04Z, of which 5,129 (62 %) are `error-observed_tracker_error` and 1,722 `system.fleet.capacity.starved`.
  - games: 9,505 wakes since 11-26 22:01Z, of which 4,615 (49 %) are `error-observed_tracker_error` and 2,040 `capacity.starved`.
  - The cursor files (`*.executor.wakes.cursor.json`) still point at the first wake id (core 26023, games 34027). No wake was ever acknowledged through the cursor.
  - **Wake → handled time can't be measured from these files.** The Executor handles work through other paths (listeners, relay agent, hourly pass). The journal is mostly noise.
- **Executor session activity** (main-thread message timestamps, 61,826 messages, 11-15 → 11-29T18:30Z):
  - 88 gaps of 30 min or more, 70.4 h in all; only 2 gaps over 2 h.
  - Longest: 4.2 h on 11-22 17:53 → 22:04Z (the reaper incident), 2.4 h on 11-22 02:23Z, 2.0 h on 11-24 06:48Z.
  - The session was rarely absent. The ~190 h "no hourly audit" in 01-incidents comes from listeners dying, not the session being down.
- **Host-step waits** (shell stills, rework notes): see `02b-host-steps.md`.

## 12. Provider and quota holds (stage: before dispatch)

- **Codex 100 % (11-23 22:00 → 11-25 16:28, from 01-incidents):** the core fleet sat at 0 in-progress with 14 todo tickets for **20.7 fleet-h** (11-24 19:46Z onward, core #1336–#1355). The games fleet did not empty; its cap was 3.
- **Codex-bridge cap cuts 11-22 06:53 → 11-26 14:53:** 217 core + 312 games slot-hours removed.
- **`system.agent.usage_floor.codex-gamebuilder` (11-28/29):** core 9 episodes / 8.9 h, games 7 / 7.8 h.
- **`system.usage_ledger.degraded`:** core 5 / 14.5 h, games 4 / 17.0 h.
- **HTTP 402 "Prompt tokens limit exceeded"** retry exhaustion: OG #626, core #840 (`retry_exhausted` alerts).
- **GitHub actor-budget holds:** `github_budget_hold` declines (18 core / 24 games, 11-26+). `system.github.budget_broker_retry`: 131 core alerts.

Confidence: the zero-fleet hours are exact as labels; attributing them to quota relies on the 01-incidents timeline.

## Stage view: where a merged ticket's time went (first PR merge, tickets merged in the window)

`stages.py`, `02-stages-{core,games}.csv`. Effective-state hours from the first label seen in the window up to the ticket's first merged `aiur/<n>` PR.

| Stage | core (269 tickets, median lead 4.8 h, p90 47 h) | games (146 tickets from 11-17, median 13.0 h, p90 74 h) |
|---|---|---|
| Before dispatch: todo | 1,412 h (35 %) | 480 h (11 %) |
| Before dispatch: parked | 689 h (17 %) | 29 h (1 %) |
| Before dispatch: queued (not released) | 308 h (8 %) | 225 h (5 %) |
| Agent work: in-progress turns | 594 h (15 %), median 1.25 h per ticket | 589 h (14 %), median 1.8 h |
| Agent work: rework waiting for a turn | 334 h (8 %) | 1,010 h (24 %) |
| Agent work: error / retrying | 187 h (5 %) | 92 h (2 %) |
| Review: human-review | 389 h (10 %) | 849 h (20 %) |
| PR → merge: ci-wait / ci-red | 152 h (4 %) | 954 h (23 %) |
| Merge → prod (02b) | web deploy median 74 min, p90 3.6 h; services restart median 40 min | publish median 8 min, p90 2.0 h, total 523 h |
| Publish → verified (02b) | — | QA hook median 6 min; 211 of 451 builds had no QA at all |

- **Core:** agents do about 1.25 h of real turns per ticket, but tickets spend most of their time before dispatch, mostly holds (dependency, parked).
- **Games:** time is spread across rework waits, human-review and ci-wait. The last waits on the host-side og-merge/og-batch path (see `02b-host-steps.md`) because games has no hosted CI.
- Merge → prod publish and publish → verified are measured in `02b-host-steps.md`.

## Compared with the ops-root-causes estimates

- **"Agents on finished or blocked tickets, ~30 fleet-h idle, ~300 ticket-h stuck" (F3).** The measured stuck time after the final merge is **~5,000 games ticket-h plus ~740 core**: an order of magnitude larger than estimated. It includes 1,108 agent turns on 76 games tickets whose final PR had already merged.
- **Dispatch / fleet idle.** Core shows 69.6 fleet-h at zero with work ready, of which about 35 h is explained by quota (20.7 h) and one blocking pick (14.3 h). The rest is short episodes. Games barely idles (8.8 h).
- **Capacity.** Configured slots were not the constraint: core used 29 % and games 53 % of their configured slot-hours, and since 11-26 fleet_capacity explains under 1 % of todo time. The many hand edits to the cap (01-incidents F7) moved a ceiling the fleet mostly wasn't touching.
- **CI** is small for core: about 47 h of flakes and no queueing.
- **Executor session downtime** is small: 4.2 h at most. The listener and duty losses in F4 are not session absence.
