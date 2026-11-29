# 02 Where the time goes

2026-11-15 → 2026-11-29, core (its-everdred/open-game-maker) and games (its-everdred/open-games). This is the cycle-time layer on top of [ops-root-causes](../2026-11-29-ops-root-causes/README.md): that study counted incidents from the hourly logs, and this one measures elapsed ticket time from labels, PRs, daemon logs and host-step logs.

Sources: [01-ticket-ledger.md](01-ticket-ledger.md) (per-ticket stage clocks, CSVs in `data/`), [notes/02-log-measurements.md](notes/02-log-measurements.md) (daemon logs, alerts, label intervals; scripts and CSVs beside it), [notes/02b-host-steps.md](notes/02b-host-steps.md) (merge, batch, publish), [notes/02c-ci.md](notes/02c-ci.md) (core CI), [03-games-progress.md](03-games-progress.md) (review loop, spec errors).

Units: **ticket-h** = hours a ticket spent in a state, summed over tickets (many tickets wait at once, so this is not wall time). **Fleet-h** = wall hours when the whole fleet stood still. Causes overlap, so don't add the rows.

## The short version

- **The median ticket is fast and the tail is slow.** Filed → merged: median 4.6 h (core) and 5.0 h (games); p90 47 h and 49 h. Filed → prod: median 5.9 h and 5.4 h; p90 49 h and 54 h. Prod deploy is not the problem: merged → prod has a median of 0.8 h (core) and 0.1 h (games).
- **Agents work for about 15 % of a ticket's life.** Up to its first merge, a core ticket spends 15 % of its time in agent turns (median 1.25 h of turns per ticket) and 60 % before dispatch. A games ticket spends 14 % in agent turns; 24 % goes to waiting for a rework turn, 23 % to CI wait and 20 % to review. That is a flow efficiency of about 15 %, normal for human teams ([04](04-external.md)) and poor for a fleet that never sleeps.
- **Slots are not the constraint.** Core used 29 % of its configured slot-hours and games 53 %. Since 11-26, `fleet_capacity` explains under 1 % of the time ready tickets waited. The 65 hand edits to the cap moved a ceiling the fleet rarely reached.
- **Kevin is not the constraint either, once he sees something.** Card visible → his pick: median 11 min, p90 79 min. The time goes to everything around him: rounds reaching the page, workers taking the next round, and tickets that stay "in review" after their work merged.
- **The biggest sinks are state errors and holds, not work:** finished tickets kept active, ready tickets held by dependencies or the optimistic-ref check, untriaged tickets nobody labelled, and parked tickets with no expiry.

## Where a ticket's time goes before merge

Tickets filed in the window, each hour counted once under its highest-priority label (from `data/ledger-*.csv`, `pm_*` columns):

| state before first merge | core ticket-h | share | games ticket-h | share |
|---|---|---|---|---|
| filed, no agent label yet (untriaged, or an Executor-made PR) | 915 | 21 % | 1,518 | 41 % |
| `agent:todo`, not dispatched | 1,388 | 31 % | 322 | 9 % |
| `agent:queued` | 126 | 3 % | 244 | 7 % |
| paused / parked | 507 | 11 % | 85 | 2 % |
| in progress (agent working) | 601 | 13 % | 363 | 10 % |
| human-review | 304 | 7 % | 499 | 14 % |
| rework (waiting for or in a rework turn) | 290 | 7 % | 271 | 7 % |
| ci-wait | 116 | 3 % | 354 | 10 % |
| error, ci-red, retrying | 211 | 5 % | 2 | 0 % |
| **total** | **4,458** | | **3,658** | |

Counting tickets filed before 11-15 too, deliberate holds dominate: parked is 64 % of core's pre-merge hours (old flake and test tickets parked ~395 h), and queued plus todo is 70 % of games' (the Dusk Helm tickets held until 11-19).

## Causes, measured

Stage key: **pre** = before dispatch, **work** = agent work, **CI** = PR → green, **merge** = green → merged, **post** = after the final merge, **pub** = merged → published, **verify** = published → checked on prod.

### 1. Finished tickets kept active (post): ~5,000 ticket-h games, ~740 core

After a ticket's last merged PR (no newer PR followed), games tickets still spent 2,506 h in ci-wait, 1,012 h in human-review, 943 h in rework and 344 h in progress, over **1,108 agent turns on 76 tickets**. Core: 472 h human-review, 188 h rework, 77 turns on 12 tickets.

- Real compute waste is the turns: games agent time after the final merge is **29 % of all games in-progress time**. The ci-wait and review hours cost no compute, but they make finished work look in flight. They hide the real queue and keep cards and nudges pointed at done work.
- Merge → issue closed: games median 132 min, 76 of 146 over 1 h; core median 0 min but 1,291 h in total (core #1013 192 h, #1202 182 h).
- Examples: OG #26 (79 turns after merge), OG #40 (68), OG #512 (65), OG #817 (190 h in ci-wait after merge), core #843 (23 turns), core #1223 (120 h in human-review after merge).
- Alerts already fire and are not acted on: `merged_pr_reconciliation_failed` 143 on games (OG #710 ×45, OG #1001 ×39) and 32 on core; `noop_turns_bounded` 94 on games (OG #26 ×43) and 53 on core.
- ops-root-causes estimated ~300 ticket-h for this class. Measured, it is about ten times that.
- Confidence: estimate. Some post-merge turns are real next-rung work on the same ticket (the fidelity ladder keeps one ticket from mock to build), so turn hours are an upper bound for waste. In ledger terms, 14 of 16 core re-dispatches after a merge opened a new PR. On games, 10 of 17 did not (OG #1065, #1062, #1056, #1025, #817, #768, #723, #707, #664, #520).

### 2. Ready but not dispatched (pre): core 2,536 ticket-h, games 2,046

- Episodes: core 367, median 28 min, p90 29.6 h, max 93.5 h; games 265, median 7 min, p90 13.1 h, max 247 h.
- Since 11-26 the daemon records why it declined: `dependency` is 52 % of core's todo time and 31 % of games'. `fleet_capacity` is under 1 %. `optimistic_ref_unavailable` is the most frequent decline by count (core 815, games 1,406), so it needs its own look.
- Core sat at **zero workers with ready work for 69.6 fleet-h** (147 episodes); games 8.8 fleet-h.
- Examples: core #1362 (94 h), core #1485 (65 h in todo on a dependency), OG #36, #32 and #44 (247 h each, the held Dusk Helm set).
- Declared blockers: 22 raised, **none confirmed, 2 dismissed**. From declaration until the blocker merged, the declaring tickets spent 600+ ticket-h in progress, review and rework anyway. No one decides a declared blocker, so it lingers.

### 3. Untriaged: filed, never given an agent label (pre): ~2,400 ticket-h before merge, 118 open tickets never queued

- 915 ticket-h on core and 1,518 on games before merge, among tickets filed in the window. 80 open core tickets and 38 open games tickets have never had `agent:todo`.
- The games share mixes two things: tickets filed without `agent:todo` (CLAUDE.md already warns that `gh issue create --label agent:queued` never dispatches), and Executor-made PRs labelled after the fact.
- Examples, the slowest tickets of the window: OG #663 Blobs back/settings buttons (266 h with no agent label, 280 h to prod), OG #711 "GO" overflows the board (245 h), OG #710 versus board floats (236 h), OG #881 plaque values (182 h), core #1050 SDK verify gaps (168 h), core #1087 re-pin the conversation package (168 h). 17 Blobs visual follow-ups (OG #629–#670) waited ~200 h for the 11-26 triage.

### 4. Held and parked with no expiry (pre): core 4,200 ticket-h parked, games ~840 paused or parked

- Core: 72 parked episodes, median 63 h. Games: 686 h paused, 157 h parked.
- Deliberate holds, such as Kevin's 11-22 reorder, are right to have. What's missing is an expiry and an owner: nothing asks "is this hold still true?". The 44 researched Dusk Helm tickets were held until 11-19 and then took a median 84 h to merge.
- Examples: core flake and test tickets #255, #350 and #382 (~395 h parked each), OG #22 Dusk Helm first half (paused by the 11-22 reorder, 531 h ask → still open).

### 5. The review loop and human-review (review): ~3,400 ticket-h in human-review, half of it after merge

- Total human-review: core 1,336 h, games 2,052 h. About half (core 609 h, games 1,051 h) came **after the ticket's PR had already merged**, so it was not waiting on a decision that gates the code.
- `human_review_without_pr` alerts: core 17 episodes / 217 h, games 32 / 247 h (11-27 on).
- Review loop stages (minutes, from 03):

  | stage | median | p90 | worst |
  |---|---|---|---|
  | round raised → card visible | 45 | 453 | 6,738 (OG #293) |
  | card visible → Kevin's pick | 11 | 79 | 315 |
  | pick → relayed to the worker | 2 | 40 | 355 |
  | relayed → next round visible | 282 | 1,487 | 11,477 (core #1013) |
  | ↳ delivery to the worker | 12 | 270 | |
  | ↳ the worker's work | 116 | 962 | |
  | ↳ page publish | 7 | 52 | |
  | **verdict → next round visible** | **329** | ~11,350 | |

- Kevin's 11-20 target was a 15-minute loop; the median is about 20× that. About 65 % of the loop is the worker's own work, and each extra round costs about 5.5 h at the median. That is why big Dusk Helm tickets take 4–5 days to merge: OG #31 merchants ran 36 rounds and is still open at 540 h.
- 181 of 382 creator-facing game Commands never reached the page. 177 were mooted, 115 of them from one worker (OG #994) re-raising in a loop.
- Card → Kevin is fast. The loop's cost is round count multiplied by worker time per round, so fewer rounds per ticket is the lever (cause 13).

### 6. Blocking questions that weren't Kevin's (review/work): ~390 ticket-h open, 280 h of it engineering questions

- 44 blocking Commands were open for about 390 h in total. 29 of them (280 h) were engineering or ops questions that should have gone to the Executor, not product picks.
- Example: core #803 pause menu, blocked 74.7 h on a question with an engineering answer. Still open today: OG #5 (79 h), OG #1085 (53 h), core #1472 (51 h).

### 7. Agents believing they are blocked (work): ~525 ticket-h idle (core 285, games 240)

- Core: 25 reports, median 3.9 h, p90 30.5 h. Games: 47 reports, median 0.8 h, p90 7.7 h.
- What they cite on games: a host capture, upload, still or render (20), CI, draft or PR state (10), "the Executor" (10), asset library writes (4). On core, mostly a dependency on another ticket (9).
- Examples: core #997 (47 h, waiting on a host pack install), OG #17 (103 h, a budget hold it never rechecked), OG #4 (29 h).
- Most of these are host steps the worker can't do itself, plus the belief that it must wait. The Fleet Autopilot "host jobs" and "decision starts the next turn" items cover the first part. Nothing detects the second.

### 8. Hangs, orphaned claims and errors (work): ~1,000 ticket-h

- In-progress label held over 6 h with no live worker: core 80 h (core #1449 13.9 h), games 319 h (OG #992 78 h + 46 h, OG #1001 51 h).
- `agent:error`: core 333 h (core #932 102 h, #819 77 h), games 152 h. `agent:retrying`: core 74 h, games 77 h.
- 52 orphan-claim releases (core #1497 ×5, OG #1107 ×3); 40 retries exhausted, several on HTTP 402 "prompt tokens limit exceeded" (OG #626, core #840); 32 stall kills after ~21–25 min without progress.
- Confidence: counts exact from 11-26; hours a lower bound.

### 9. The games merge path (merge/pub): ~1,350 PR-h

- Ready → batch start: 812 PR-h, median 28 min, p90 5.4 h.
- The visual gate has no timeout: it held 25 PRs for 336 h.
- Core-bump og-merges held the merge lock 29 % of the time (103 h).
- Batch merging (from 11-23) made games ready → prod slower: median 30 → 185 min, p90 4.6 → 25.7 h. The 11-28/29 publish outage skews the "after" side, so re-measure once it clears.
- Examples: PR #314 (111 h), PR #974 (51 h).

### 10. Publish failures and unverified prod (pub/verify)

- Merged → published: 523 PR-h in total, median 8 min, p90 2 h, max 43 h (PR #779). The 11-28/29 outage held PRs #953 and #1005 for 25 h.
- Failed vs successful publishes: Dusk Helm 97 vs 126, Blobs 54 vs 185.
- **RestoreBound is not live right now.** 34 publishes have failed since 11-28 08:33Z. The release gate finds an email address in `games/restorebound/public/sprites.js` and a rights failure on `card.png`. Its fix ticket (OG #1172) closed at 10:39Z, and the 15:58Z publish failed the same way. That is a P0 today.
- 211 of 451 builds never got a QA play check (all of 11-15 to 11-20). The play check logs only failures (111 since 11-23, mostly "bridge error" under host load), so "verified on prod" has no pass record. Published → first passing check: median 1.5 h, p90 4.8 h, on the 66 builds where it can be measured.

### 11. Daemon churn and wedges (all stages): ~46 fleet-h

- Core dispatch stalls: 20.7 h, the longest 9 h. Games: 5.1 h, and down 2.4 h on 11-28.
- 11-27 → 11-29: core restarted 19 times in 48 h and games 15 times. There were 14 orchestrator crashes, 13 of them from one undefined function in a swapped release. The logs also show 808 "orchestrator unresponsive" episodes and 111 dispatch-cycle stalls.
- Daemon logs survive only from 11-26, so earlier churn is unknown (at least 23 release swaps).

### 12. Provider quota (pre): 20.7 fleet-h

Core sat at zero for 20.7 fleet-h on 11-24/25 with 14 tickets waiting (core #1336–#1355) while Codex was over its weekly window. Cap cuts removed 217 + 312 slot-h. Usage-floor holds cost about 8 h per repo on 11-28/29.

### 13. Rework rounds, and the share caused by the spec (work/review)

- 54 core tickets and 67 games tickets went through 3 or more rework rounds. Worst: OG #585 ×44, OG #836 ×31, core #1449 ×18, core #1028 ×16. Rework labels total core 1,789 ticket-h and games 5,112 (overlapping).
- In a random sample of 24 needs-changes verdicts with notes, 50 % were execution defects, **29 % spec errors** and 21 % direction or taste changes.
- The spec errors came in three patterns:
  - Building the engine before the look was approved (OG #831, OG #833, core #1120).
  - Kevin's own image, or a sibling's approved work, not attached (OG #30 title: "I already sent the image I want"; OG #41: "in #40 we already made lush forests").
  - Style rules missing from the ticket (OG #12, OG #41).
- Each pattern is now a standing rule, so the share today is probably lower. Nothing measures it continuously.
- At ~5.5 h per extra round, one avoided round saves more than an hour shaved off any other stage.

### 14. CI (CI): small

- Core PR CI: push → green median 25.7 min, p90 37.6 min, no runner queueing.
- About 47 h lost to flakes (43 runs, all in the `browser tests` job; 9 confirmed, 28.6 h).
- 53 % of main-branch CI runs are cancelled by the next merge, so main is rarely seen green. That is a visibility problem, not a time sink.
- Games CI and merge median 8 min once a batch starts.

### 15. Executor wakes and session gaps (between stages): small in hours, large in noise

- Session gaps of 30 min or more: 70 h, the longest 4.2 h (the 11-22 reaper).
- About 17,800 wakes, half of them "tracker error" noise. None was acknowledged through the cursor, so wake → handled time cannot be measured.
- Lost duties come from listeners dying, which ops-root-causes covers. The session itself was rarely down.

## Ranking

By size, with what the hours mean:

| # | sink | ticket-h | stage | what it costs |
|---|---|---|---|---|
| 1 | Finished tickets kept active | ~5,700 (games 5,000, core 740) | post | ~375 agent-h of turns on done work; false WIP everywhere |
| 2 | Holds with no expiry (parked/paused) | ~5,000 (core 4,200) | pre | old work forgotten; whole lanes idle |
| 3 | Ready but not dispatched | ~4,600 | pre | 69.6 fleet-h of core at zero with ready work; dependency and optimistic-ref declines, not slots |
| 4 | Human-review, half after merge, and a 5.5 h review loop | ~3,400 | review | rounds × worker time; cards late (p90 7.5 h) |
| 5 | Untriaged tickets | ~2,400 before merge, 118 open never queued | pre | the slowest tickets of the window |
| 6 | Games merge path and publish | ~1,350 PR-h plus failures | merge/pub | RestoreBound off prod now; batch slower than single merges |
| 7 | Hangs, orphans, errors | ~1,000 | work | |
| 8 | Agents believing blocked + blocking questions that weren't Kevin's | ~525 + ~280 | work/review | |
| 9 | Daemon churn, quota | ~46 + 21 fleet-h | all | whole fleet stops |
| 10 | CI flakes | ~47 | CI | |

Ranked by Kevin's felt delay (the time from his ask to something he can play), the order changes: untriaged asks, the review-loop round count, and holds come first, because they sit on the tickets he is waiting for. Finished-ticket noise mostly costs compute and attention.

## What changes in the picture

- **The constraint is state, not capacity or Kevin.** Most lost time is a ticket in the wrong state: done but active, ready but undispatched with nothing to wait for, held with nobody checking, filed with no label. A reconciler that reads facts (the Fleet Autopilot's first item) attacks causes 1, 3, 5 and 8 at once.
- **The second constraint is rounds per ticket.** Card → Kevin is 11 min; each round costs ~5.5 h of worker and pipeline time. First-pass yield (rounds per approved ticket) belongs on the dashboard next to lead time.
- **No one owns the tail.** Medians look fine. p90 is two days, and nothing alerts on a ticket's age in its current stage.
- **aiur can't see any of this today.** `aiur-main analytics` covers one daemon run (it read 4 of 41 runs, latest data 11-20). `history export` has no dispatch or turn times. Daemon logs survive only from 11-26. Every number here came from rebuilding timelines out of GitHub labels and host logs.

## Gaps

- Games label history starts at 11-17 (GitHub's 300-page events cap), so games hours are lower bounds.
- Decline reasons, alerts and daemon logs cover 11-26 onward only.
- Agent time comes from labels, not turns, because aiur exports no turn timestamps.
- "Verified on prod" can't be measured for core (QA hook lines carry no time or commit), and only from 11-20 for games.
- Only 16 tickets give a clock time for Kevin's ask, so ask → filed is mostly unmeasured.
- Whether each hold or re-dispatch was right is a judgment the numbers can't make.
