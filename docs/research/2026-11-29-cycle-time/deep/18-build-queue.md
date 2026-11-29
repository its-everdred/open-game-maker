# 18 The end-to-end build queue: from ask to slot

Read-only study, 2026-11-29 ~19:10Z. Builds on [02-where-time-goes.md](../02-where-time-goes.md) (causes 2, 3, 4, 9) and its CSVs; it does not redo them. Repos: **core** = its-everdred/open-game-maker (daemon e110d74831), **games** = its-everdred/open-games (daemon 940a3884be). "OG #n" is a games ticket, "core #n" a core ticket.

## Short version

- **Slots sit empty while work waits, and it is not a capacity problem.** Right now (19:08Z, the evening before launch) core runs 3 of 7 slots and games 0 of 3. 24 tickets are held on a dependency, 7 on a decision, and 38 are untriaged.
- **In the last 44 h the daemons themselves logged "empty despite free slots" for 24.2 h on core and 18.9 h on games** (55 % and 44 % of wall time). Every one of those cycles named `dependency` or `optimistic_ref_unavailable` as the reason. None named capacity.
- **The dependencies are mostly rotten, not real.** Of the dependency-held hours of today's 24 held tickets since 11-26, the blocker was in `agent:error` for ~270 ticket-h, in human-review for ~210, owned by another repo or the PC daemon for ~205, and never started for ~80. A blocker that was actually being worked on accounts for ~165 of ~960.
- **One errored ticket holds eleven.** Core #1449 (shared component library, the launch redesign's root) has been in `agent:error` since 11-28 15:23Z (27+ h) with a draft, conflicting, 113-file PR. It blocks 11 tickets. aiur's own alert said so at 11-29 02:53Z ("1449 (error) holds 11"); nothing acted on it.
- **Launch tickets lost 15–20 h each to non-launch blockers and then finished in about 2 h** once the dependency was removed by hand: Goblin Cellar UI (OG #1133) 19.2 h held then 1.8 h to prod; Demo flag (core #1528) 19.9 h held then 2.4 h to merge; Player-only audit (core #1533) 14.8 h held in rework.
- **The queue is off on core.** `build_queue.enabled: false` since 11-28 ~21:01Z for aiur #8264 (still open, no update since 21:02Z). The 19 ranked lists made for Monday (`core-protected`, `monday-player`, …) order nothing; core dispatches by priority label and age only.
- **Over the whole window, 409 idle slot-hours on core and 592 on games could have been matched one-to-one to a ticket that was waiting unheld in todo or rework** (label-based estimate). Core used 30 % of its configured slot-hours and games 45 %.

## Method and sources

| What | Source | Coverage | Confidence |
|---|---|---|---|
| Live queue and fleet | `aiur-main queue show` and `aiur-main status` in both checkouts, 19:07–19:12Z | now | exact |
| Queue semantics | aiur source at the running build 191c6493d (`~/.aiur/ogm-release-src/src/lib/aiur/build_queue/*`, `orchestrator/dispatch_candidates.ex`, `dispatch_policy.ex`, `queue_set_slots.ex`, `optimistic_dispatch.ex`, `optimistic_start.ex`, `dependency_gate.ex`, `slots.ex`, `config/schema/build_queue.ex`) | running build | exact |
| Empty dispatch cycles | `orchestrator.dispatch outcome=empty despite free slots` lines in `~/.aiur/logs/*/log/aiur.log` (2,381 lines; core 1,378, games 995). Logged once per dispatch cycle (about every 60 s) when ≥1 candidate is ready, a slot is free, and nothing started (`dispatch_outcome.ex:16–35`). Each line is credited the gap to the next line, capped at 6 min | core 11-27 23:18Z → 11-29 19:11Z; games 11-28 00:10Z → 11-29 19:10Z (older logs are gone) | exact for the period |
| Blocker lists | `gh api …/issues/<n>/dependencies/blocked_by` for the 24 tickets held now (24 calls) | now | exact |
| Blocker state over time | `notes/02-eff-states-{core,games}.csv` from the first audit, sampled every 10 min | 11-26 → 11-29 18:30Z | estimate (labels) |
| Idle slot-hours by day | `notes/02-label-intervals-*.csv` + `.aiur/config.bak-*` caps, 10-min samples. Busy = `agent:in-progress` or `agent:retrying` without a hold label. Waiting = `agent:todo` or `agent:rework` without ci-wait, human-review, error, done or a hold label | core 11-15 →, games 11-17 → | estimate: labels, not processes; hold labels are sparse in the games CSV, so some held Dusk Helm tickets count as waiting |
| Stage medians | `data/ledger-{core,games}.csv` | tickets filed 11-15 → | as in 01 |
| Queue alerts | `*.alerts.ndjson` of both daemons (`feature_supply_low`, `focus_starved`, `queue.attention.*`, `dispatch.candidate_declined`) | dense from 11-27 | exact |
| Queue history | `docs/meta/2026-11-26…29`, `docs/research/2026-11-29-ops-root-causes/01-incidents.md` | | as written |

Working files and scripts (not committed): `~/.cache/ogm-cycle-time/q18/` (`outcomes.py`, `blockers.py`, `daily2.py`, `deps-core.txt`, `deps-games.txt`, `dispatch-outcomes.txt`, `games-status.txt`). GitHub calls used: 31.

## 1. The queue as it is right now

### Core (queue disabled)

`aiur-main queue show`: `build queue disabled`, `queue order actual / declared unavailable`. `status`: `AGENTS 3/7 (binding: dispatch selection, reasons=[:dependency] candidates=3)`; AIMD envelope at the cap of 7; CPU PSI 30 %.

- Running: play-view regression (core #1618), real-path game health check (core #1619), title-screen "Tap for sound" (core #1626).
- Awaiting dispatch: 21 tickets. 17 say `dispatch_decline=dependency`, 1 `blocked_on_decision` (editor dev panel, core #1472, open 51 h), 1 parked, 1 owned by the PC daemon.
- `TRIAGE needs-triage >1h 19 (oldest #861 289h)`. `WAKES … PENDING 8307`.
- Stored lists (`~/.config/aiur/e110d74831/open-game-maker/build-queue/queue.json`, last written 11-28 12:55 local): 19 lists, 79 items. Three launch lists are empty, and four `phase-*` lists from 11-05 still hold 40 items. None of it is applied while the queue is off.

### Games (queue running)

`AGENTS 0/3 (binding: dispatch selection, reasons=[:optimistic_ref_unavailable, :dependency] candidates=2)`; `optimistic 0/1`. Config says `max_concurrent_agents: 6`; the live cap reads 3.

| List (rank) | Progress | State |
|---|---|---|
| monday-games (0) | 2/8 | ready 0, startable 0, started 4. Blobs faces build (OG #1135) "waiting on #1134" with attention `optimistic_blocker_failed, merged`; Blobs faces animation (OG #1136) waiting on #1135; two items "held" |
| launch-blobs (1) | 5/10 | ready 1, startable 0. Two-phone versus check (OG #1025) waiting on core #1406 |
| dusk-helm-p0 (2) | 1/2 | on hold until after Monday |
| phase-6-dusk-helm (3) | empty | held since 11-05 |
| phase-4-versus-puzzle (4) | 0/28 | `STALLED >1h with free slots`, parked; a list from 11-05 that nobody will run |

Awaiting dispatch on games: 54 rows, 41 of them `paused_operator` (the Dusk Helm hold), 5 `waiting_for_human` (blocking Commands; `DECISIONS open 6 … oldest 79h41m`), 4 parked, 3 active. `TRIAGE needs-triage >1h 19 (oldest #629 302h)`.

So ten configured slots, three busy, and the only "active" waiting tickets are held by a blocker in another state or another repo.

## 2. Measured: empty dispatch with free slots (daemon truth, last ~44 h)

From `outcomes.py`:

| | core | games |
|---|---|---|
| Period | 11-27 23:18Z → 11-29 19:11Z (43.9 h) | 11-28 00:10Z → 11-29 19:10Z (43.0 h) |
| Hours with ≥1 ready candidate, ≥1 free slot, nothing started | **24.2 h** (16 episodes) | **18.9 h** (10 episodes) |
| Reasons logged | `dependency` only 16.7 h; `dependency + optimistic_ref_unavailable` 6.6 h; everything else 0.9 h | `dependency + optimistic_ref_unavailable` 18.6 h |
| Longest episode | 11-29 04:54Z → 17:45Z, 13.0 h | 11-29 07:00Z → 19:10Z, 12.2 h (still running) |
| Tickets named most | review-page retirement (core #1415) 24.2 h; bug reports by permission (core #1530) 19.1 h; Gas percentages (core #1532) 19.1 h; Player-only audit (core #1533) 10.9 h | two-phone versus check (OG #1025) 18.9 h; controller-only menus (OG #1150) 16.1 h; Blobs faces animation (OG #1136) 3.9 h |

`fleet_capacity` appears in 0.3 h of core's reasons and never in games'. `dispatch.candidate_declined` counts since 11-27: controller-only menus (OG #1150) declined 885 times for `optimistic_ref_unavailable`; core #1399 282 times and core #1418 230 times for the same reason.

aiur's `feature_supply_low` alert ("free=N, feature_ready=M for 30 minutes") was raised and left open for:

- games: 11-27 17:45Z → 11-28 02:33Z (8.8 h, free=4), 11-29 02:46Z → 10:09Z (7.4 h, free=3), 11:10Z → 17:51Z (6.7 h, free=3), 18:58Z → now (free=2). About 23 h of the last 49.
- core: 11-27 18:41Z (free=3, "dependency ⇒ 17"; "1449 (in-progress) holds 6"), 11-28 09:09Z (free=7, "unauthorized ⇒ 14"), 11-29 02:53Z → still open after 16 h (free=4; "1449 (error) holds 11").

The alert is the pull signal a queue needs. Nothing consumes it.

## 3. Measured: idle slot-hours against waiting tickets (whole window, labels)

From `daily2.py`. "Matchable" = min(free slots, unheld tickets in todo or rework) summed over time, so one idle slot is matched to at most one waiting ticket.

| | core 11-15 → 11-29 | games 11-17 → 11-29 |
|---|---|---|
| Configured slot-hours | 2,370 | 1,792 |
| Used | 719 (30 %) | 805 (45 %) |
| Free | 1,651 | 987 |
| **Free and matchable to a waiting ticket** | **409** (348 todo-only) | **592** (538 todo-only) |
| Fleet at zero with a ticket waiting | 77.8 h | 20.3 h |

By day (cap, mean busy, matchable idle slot-h):

| day | core cap | busy | idle matchable | games cap | busy | idle matchable |
|---|---|---|---|---|---|---|
| 11-15 | 12 | 0.6 | 22 | | | |
| 11-16 | 12 | 0.4 | 26 | | | |
| 11-17 | 12 | 1.5 | 28 | 10 | 2.3 | 27 |
| 11-18 | 12 | 1.6 | 36 | 10 | 1.7 | 33 |
| 11-19 | 10.9 | 3.6 | 35 | 10 | 3.2 | 76 |
| 11-20 | 5.5 | 2.0 | 26 | 6.7 | 6.2 | 12 |
| 11-21 | 4.9 | 0.4 | 12 | 5.8 | 4.8 | 25 |
| 11-22 | 2.6 | 1.7 | 23 | 3.1 | 2.2 | 22 |
| 11-23 | 2.9 | 2.6 | 9 | 2.9 | 2.3 | 16 |
| 11-24 | 3.0 | 1.3 | 38 | 3.0 | 1.8 | 30 |
| 11-25 | 3.0 | 0.5 | 60 | 3.0 | 1.6 | 33 |
| 11-26 | 3.8 | 3.6 | 4 | 4.3 | 2.9 | 35 |
| 11-27 | 4.3 | 4.2 | 2 | 6.0 | 1.3 | 114 |
| 11-28 | 5.9 | 4.7 | 28 | 6.0 | 2.4 | 86 |
| 11-29 | 5.0 | 1.7 | 60 | 6.0 | 1.6 | 82 |

Longest waiters while a slot was free: pause menu (core #803) 75 h; the 11-24/25 batch core #1336–#1351 30–40 h each (Codex quota, cause 12 in 02); Hero rig spike (core #1282) 36 h in rework; site two-phone section (core #1362) 35 h; games' held Dusk Helm set (OG #36, #44, #32) 142–158 h; saves for review scenarios (OG #1085) 64 h; two-phone versus check (OG #1025) 58 h.

Caveats: this differs from 02's "1,207 free slot-h while something sat in todo" because a free slot is matched to one ticket and held tickets are dropped. It still overstates games after 11-28, because most `agent:paused` label events are missing from the games CSV. The AIMD envelope and the PC daemon are not modelled.

## 4. Why the held tickets are held

Blocked-by lists of the 24 tickets held at 19:08Z (`deps-core.txt`, `deps-games.txt`):

| Blocker | Its state | Holds |
|---|---|---|
| Shared component library and tokens (core #1449) | `agent:error` since 11-28 15:23Z; PR #1509 draft, `mergeable=dirty`, +5,826 lines, 113 files, last pushed 11-28 14:22Z; 18 rework rounds | 11: menus (core #1419, #1420, #1421), activity page (#1451), build-order view (#1452), fidelity ladder (#1485), asset catalogue (#1521–#1525) |
| Outcome gate (core #1396) | human-review since 11-27 04:04Z (62 h), no PR | review-page retirement (core #1415) |
| Tester bug triage (core #1408) | human-review since 11-28 17:13Z (25 h), no PR | bug reports by permission (core #1530) |
| Minerals/Gas usage (core #1414) | `pc:error` on the PC daemon | Gas percentages (core #1532) |
| New Game form questions (core #1351) | `pc:queued`, not started | rendered 3D packs (core #1519) |
| iPad device proof (core #340) | `agent:queued`, never `agent:todo` | phone performance gate (core #1409), held 76 h since 11-26 |
| Public rooms (core #1406) | human-review since 11-28 05:05Z (37 h), PR #1443 open | two-phone versus check (OG #1025), which in turn holds the site section (core #1362) |
| Controller layer (core #1394) | human-review since 11-29 00:10Z (18 h), PR #1440 open | controller-only menus (OG #1150), in rework 16.5 h |
| Blobs face mocks (OG #1134) | first PR merged 11-28 19:22Z; ticket still open, `agent:retrying` 13 h | Blobs faces build (OG #1135), in rework 22 h |
| Blobs faces build (OG #1135) | rework, itself held | Blobs faces animation (OG #1136) |

Dependency-held `agent:todo` hours of these 24 tickets, 11-26 → 11-29 18:30Z, by the state their open blockers were in at that moment (`blockers.py`, 10-min samples; a ticket with several open blockers is counted once, under the first class in this order: error, human-review, other repo or PC, queued, parked, moving):

| Blocker state | ticket-h | Meaning |
|---|---|---|
| error | ~270 | nothing will move until someone recovers the blocker |
| human-review | ~210 | waiting on a review of a different ticket; three of the five have no PR, so no start trigger can ever fire |
| no state in this repo (other repo or PC daemon) | ~205 | the daemon cannot see or act on the blocker |
| in progress, rework, ci-wait, retrying | ~165 | a real, moving dependency |
| queued, never started | ~80 | the blocker is not even in the ready queue |
| parked, or todo (a chain) | ~10 | |
| no open blocker at all | 19 | Goblin Cellar UI (OG #1133) was held by the list, not by GitHub |

About 795 of ~960 ticket-h (83 %) were waits on a blocker that was not being worked on.

### Mechanisms found in the code

1. **A blocker in error fails its dependents and nothing restarts it.** `build_queue/readiness.ex:34–38`: "An error must win over any competing lifecycle label". The dependents correctly do not start. There is no rule that ranks the errored blocker itself for recovery by how much it holds. `feature_supply_low` prints the count and stops there.
2. **Human-review without a PR can never satisfy `pr_opened`.** The start trigger needs "a ready, non-draft PR" (`config/schema/build_queue.ex`, `start_trigger`). Core #1396 and #1408 sit in human-review with no PR, so their dependents wait for an event that is not coming.
3. **Cross-repo blockers cannot start optimistically.** `optimistic_start.ex:44–57` needs the blocker's `refs/heads/aiur/<n>` head from `BranchRefStore`, which holds only this repo's refs. OG #1150 (blocker core #1394) and OG #1025 (blocker core #1406) have open PRs on core, so the trigger passes, and then the ref lookup fails: `optimistic_ref_unavailable`, 885 declines for OG #1150 alone. The ticket is re-selected and re-declined every cycle.
4. **The dependency gate applies to rework turns too.** `dispatch_policy.ex:388–390` checks `issue_held_by_dependency?` for every state. A ticket that already started and has an open PR is refused its own rework turn when a blocker is still open: Player-only audit (core #1533) 14.8 h in rework; tabletop filter (core #1549) 17.3 h; catalogue browse (core #1521) 30.4 h; OG #1135 22 h; OG #1150 16.5 h.
5. **"Blocker merged, rebase and resume" is an attention, not an action.** `ticket.1135.queue.attention.optimistic_blocker_failed` fired 11-28 19:31Z ("Blocker #1134 merged. Rebase #1135 on the default branch to include it, then resume"). It is still on the list 23.5 h later. Same class for OG #1107 and OG #972 on 11-29 02:29Z.
6. **Priority does not flow to blockers.** Ready tickets sort by `{priority, fixer, list member, set rank, position, …}` (`dispatch_candidates.ex:24–28`). A `priority:1` launch ticket blocked by a no-priority ticket waits for it at the blocker's own rank. Meta pass 11-29 11:15Z found three such: Demo flag (core #1528) on #1449, Goblin Cellar UI (OG #1133) on #1132, Player-only audit (core #1533) on #1530.
7. **No ageing.** Age is only the last tie-break (`dispatch_policy.ex:131`). Nothing raises a ticket, or an alarm, because it has waited long.
8. **Queue off means ordering off.** `BuildQueue.Server` init reads GitHub and can hang the boot (aiur #8264), so the workaround is `enabled: false`, which "removes its server and hints table" (schema doc). Lists, set ranks and list holds all stop applying.
9. **Stale lists stay "unfinished".** `phase-4-versus-puzzle` (28 items, 11-05) shows `STALLED >1h with free slots` on every `queue show`. With `max_active_sets` or `spill_reserve_slots` set, an earlier unknown or stale set blocks later sets (`queue_set_slots.ex:47–49`), so stale lists are a trap for those two controls.
10. **Untriaged work is invisible to the queue.** 19 + 19 tickets carry needs-triage for over an hour (oldest 289 h and 302 h). They are not candidates, so an empty ready queue never pulls them.

Already fixed in the running build: `priority:0` ranks first (`dispatch_policy.ex:143–145`, commit 767f6b671, aiur #8279); members with unobserved blockers no longer hold forever (aiur #8176, closed 11-27); the default start trigger is `pr_opened`. `.claude/skills/gm/SKILL.md:48` still says to avoid `priority:0`; that line is stale.

## 5. Per-ticket timelines

Times are UTC, from `data/ledger-*.csv` and `notes/02-eff-states-*.csv`.

**Goblin Cellar UI rebuild (OG #1133), Monday list.** Filed 11-28 13:31. Todo 13:32 → 11-29 08:42 (**19.2 h**, held by the list on a non-launch ticket; GitHub shows no blocker). Dispatched 08:42, PR 08:53, merged 10:39, published 10:43. Work and delivery: 2.0 h. Queue wait: 91 % of the ticket's life.

**Demo flag per game (core #1528), launch.** Filed 11-28 12:04, dispatched 12:06, back to todo 12:23 → 11-29 08:18 (**19.9 h**, blocked by errored core #1449 until the Executor removed the dependency at the 08:15 pass). PR 08:56, merged 10:42, on prod 13:31.

**Player-only launch audit (core #1533), launch.** Filed 11-28 13:34, dispatched 13:37, PR 18:20, human-review 19:45, rework 20:30 → 11-29 11:16 (**14.8 h**, rework refused on the dependency on core #1530; the core fleet was at 0/7 per the 11:15 pass). Merged 14:21, prod 15:00.

**P0 publish fix (core #1548).** Filed 11-28 19:08. Todo 19:09 → 20:32 (1.4 h), in progress 0.6 h, todo again 21:09 → ~22:30 (1.4 h), PR 23:31, merged 11-29 00:10, prod 00:56. 2.8 of 5.0 h filed → merged was waiting for a slot as a P0. Causes on record: `priority:0` ranked last and fenced dead workers held slots (meta 11-29 02:30, aiur #8279 and #8268), plus the daemon stall 19:00–21:30Z.

**Blobs faces chain (OG #1134 → #1135 → #1136), Monday list.** Mocks (#1134) filed 11-28 13:32, first PR merged 19:22. Build (#1135): queued 1.2 h, todo 2.9 h, in progress 17:41, PR 19:07, rework from 20:30 for **22 h** behind the unhandled rebase attention. Animation (#1136): queued 6.0 h, todo 10.7 h, one 0.4 h turn at 11-29 06:16, todo again 11.5 h. Three tickets, about 54 h of queue wait between them, about 5 h of agent time.

**Two-phone versus check (OG #1025).** PR merged 11-25 23:52 within 3 h of filing. Re-queued 11-27 06:47 and in todo ever since (**59.7 h**) behind core #1406, which is in human-review. The site's two-phone section (core #1362) waits behind it: 90 h in todo.

**Fast path for comparison, Coming Soon pill (core #1621).** Filed 11-29 17:36:10, todo 17:36:15, dispatched 17:36:57, PR 18:24, ready 18:27. Filed → dispatched 47 s. When a ticket is truly ready, the queue adds under a minute.

## 6. What the queue adds to a typical ticket

From the ledgers, merged tickets filed in the window:

| Stage | core median / p75 / p90 | games median / p75 / p90 |
|---|---|---|
| filed → todo | 0 / 0.01 / 1.9 h | 0.02 / 0.17 / 0.49 h |
| todo → dispatched | **0.29 / 2.9 / 19.6 h** | 0.07 / 0.76 / 2.9 h |
| dispatched → first PR | 1.27 / 2.7 / 9.1 h | 0.55 / 1.2 / 2.3 h |
| PR ready → green | 0.56 / 1.3 / 3.1 h | 0.56 / 3.4 / 15.0 h |
| green → merged | 0.03 / 0.05 / 1.6 h | ~0 |
| merged → on prod | 0.76 / 1.3 / 2.4 h | 0.11 / 0.30 / 2.2 h |

In the fast half (filed → merged under the median) todo → dispatched is 0.02 h on both repos. So the queue is nearly free for the median ticket and is the main cost for the slower half: a quarter of core tickets wait 2.9 h or more for their first turn, a tenth wait 19.6 h.

Two queue waits remain inside the fast path:

- **Core merged → on prod, median 0.76 h.** The app deploys at most once an hour (Netlify cap, Kevin's rule), so a merge waits 30 min on average for the next window.
- **Games ready → batch start, median 80 min since 11-23** (02b, 15 min before). The batch starts at the host-steps loop boundary, and core-bump merges held the lock 29 % of the time.

## 7. Queue history, 11-26 → 11-29

| When (UTC) | What happened | Cost | Source |
|---|---|---|---|
| 11-26 20:45 → 22:15 | New lists defaulted to start-on `pr_merged` (serial); members held on `blockers_not_observed`; hints kept a removed hold | games 0/4 for 1.5 h | meta 11-26/2200; 01-incidents row 115 |
| 11-27 03:00 | Every remaining games ticket dependency-blocked, paused or in review | games 0/4 | meta 11-27/0300 |
| 11-27 05:35 → 06:09, 11-28 05:07 → 05:28 | `focus_starved`: top list had startable members (core #1449, #1502, #1505) while lower lists held the slots; 6 episodes | minutes each | core alerts |
| 11-27 11:00 | games 0/6, "dependency- and decision-bound" | | meta 11-27/1100 |
| 11-27 18:00 | Launch tickets unstarted on list holds; taken off the lists by hand | | meta 11-27/1800; aiur #8176 |
| 11-28 19:00 → 21:30 | Both daemons hung at boot in the queue's GitHub read; core queue switched off | ~2.5 fleet-h, then no ordering on core for 22 h and counting | meta 11-29/0230; aiur #8264 |
| 11-28 19:09 → 22:30 | P0 publish fix waited 2.8 h for a slot | publishes down meanwhile | §5 |
| 11-29 02:53 → now | core `feature_supply_low` open 16 h: "1449 (error) holds 11" | 13 h episode in §2 | core alerts |
| 11-29 08:15, 11:15 | Executor removed dependencies by hand on core #1528, OG #1133, core #1533 | 15–20 h each before that | meta 11-29/0815, 1115 |

Pattern: each fix was a hand edit to one list or one dependency, found by an hourly pass. The same shape (ready-looking work, free slots, nothing starts) came back the next day on a different edge.

## 8. Proposed queue semantics

Goal: **no slot stays free while any ticket could usefully run**, and a launch blocker or small fix never waits behind planned work.

### 8.1 One ranked ready queue, pull-based

- The daemon keeps one ordered list of *startable* tickets per fleet (both repos, see 8.6). A free slot pulls the head. Nothing is pushed by labels.
- Rank key, in order: lane (expedite, then standard), **effective priority** (8.3), list rank and position, critical-path weight (open tickets downstream), age.
- "Startable" is recomputed from facts every cycle: open, not held, every blocker past its trigger, a base ref that exists.
- **Empty-queue rule:** when a slot has been free for 10 minutes and the ready queue is empty, the daemon works down a fixed ladder instead of only alerting: (1) recover the highest-weight blocker in error; (2) start the highest-weight blocker that is queued but not todo; (3) give the oldest rework ticket its turn even with an open blocker; (4) pull the top triaged backlog item; (5) raise one "supply empty" alert with the list of what it could not unblock and why.

### 8.2 Dependencies that cannot rot

- **Blocker health:** every edge carries the blocker's state. An edge whose blocker is in error, parked, paused, in human-review without a PR, unstarted, or owned by another daemon is *stalled*. A stalled edge raises the blocker to its dependents' best priority and, after a set time (suggest 2 h), is put to the Executor as one decision: keep, drop, or re-point. Today 22 declared blockers got 2 decisions (02, cause 2).
- **Rework is never dependency-held.** A ticket with an open PR takes its own rework turns; the dependency is enforced at merge time instead (merge order already exists: `merge_order_audit.ex`).
- **Blocker merged ⇒ rebase and resume automatically.** The `optimistic_blocker_failed, merged` case has one right answer; do it and log it.
- **Cross-repo blockers:** resolve the head from the other repo's PR, or treat a cross-repo edge as satisfied at `pr_merged` only and never try an optimistic start, so the ticket is cleanly *held* rather than selected and declined 885 times.
- **Backoff on repeated declines:** a ticket declined for the same reason N times leaves the candidate set until its inputs change, and is listed under "stalled".

### 8.3 Priority inheritance and ageing

- A ticket's effective priority is the best priority among itself and everything it transitively blocks. Core #1449 would have run as `priority:1` work with weight 11.
- Ageing: after a class-of-service budget in the ready or stalled state (suggest expedite 15 min, launch 2 h, standard 24 h), the ticket moves up one priority step and appears in an "over budget" list in `status`. That is the missing tail alarm from 02 ("no one owns the tail").

### 8.4 WIP limits per stage

| Stage | Limit | When full |
|---|---|---|
| In progress | the slot cap (exists) | — |
| Human-review (waiting on Kevin) | per game, suggest 5 open cards | workers ship their recommendation and move to the next rung; no new mocks start for that game |
| Human-review without a PR | 0 | not a valid resting state; return to rework with the reason |
| CI-wait / ready to merge | per repo, suggest 6 PRs | the merge step runs now rather than at its next loop |
| Blocked on a decision | Executor-audience: 0 older than 30 min | escalate; 29 engineering questions sat 280 h (02, cause 6) |
| Stalled blockers | 0 older than 2 h | the 8.2 decision |

The point of the review and merge limits is to stop starting work that will queue behind an already-full downstream stage, and to send the free slot to whatever drains that stage.

### 8.5 Expedite lane

- One slot above the cap is reserved for `lane:expedite` (P0s, prod-down, a fix under ~30 lines). It is never used by standard work, so a P0 starts within one dispatch cycle. If the host is saturated, the lane pauses the lowest-ranked running worker instead.
- Expedite tickets skip list order and optimistic share, merge alone (no batch), and deploy outside the hourly app window when they are labelled as a prod fix (needs Kevin's OK against the Netlify cap).
- Limit: at most 2 expedite tickets open at once, or the lane stops meaning anything.

### 8.6 One queue across core and games

Two daemons, two queues and cross-repo edges produced the #1406 → OG #1025 → core #1362 chain that neither daemon can see whole. Either a shared read model of both repos' tickets and PR heads, or one daemon for both repos. Until then, cross-repo blockers should be `pr_merged`-only (8.2).

### 8.7 The end of the line: merge and deploy

- **Games:** start a batch when a PR becomes ready and none is running (event, not loop boundary); let the core-bump ride inside the worker batch instead of taking the lock alone; expedite PRs merge singly. Target ready → batch start under 10 min (was 15 min before batching, 80 min since).
- **Core:** green → merged is already 2 min at the median. Merged → prod is bounded by the hourly deploy cap; an expedite deploy is the only lever that does not spend more Netlify credit on routine work.
- **Stale lists:** a list with no start in 7 days is archived automatically (`phase-*` lists from 11-05 still show on both daemons).

## 9. What aiur has today, and the gaps

| Semantics | In the running build | Gap |
|---|---|---|
| Ranked lists | `set_order: ranked`, list rank and position, `queue reorder/order` | off on core (aiur #8264); no fallback ordering when the queue server is off |
| Pull-based start | dispatch cycle picks ordered candidates each poll | candidates are whatever carries `agent:todo`; no pull from backlog or triage when empty |
| Start triggers | `issue_closed`, `pr_merged`, `pr_approved`, `pr_ci_green`, `pr_opened`; per list `--start-on` | human-review without a PR never fires; applies to rework turns as well |
| Optimistic start | on the blocker's branch head, share 0.5 of the fleet | same-repo only; cross-repo ends in `optimistic_ref_unavailable` every cycle |
| Priority | `priority:0–4` first in the sort (fixed by #8279); main-CI fixer tickets ahead | no inheritance from dependents; `gm` skill line about `priority:0` is stale |
| Critical path | downstream count orders the optimistic tier; `queue show` prints "critical path: #n gates k" | not used to rank or recover a stalled blocker |
| Supply signal | `feature_supply_low`, `focus_starved`, `STALLED >1h with free slots`, the `empty despite free slots` log | alerts only; they land in an Executor wake backlog of 8,307 + 9,288 unread |
| WIP limits | fleet cap, AIMD envelope, per-state agent caps (`state_capacity`), `max_active_sets`, `spill_reserve_slots` | none on waiting stages (review, CI-wait, decisions, stalled blockers) |
| Expedite / reserved slot | `spill_reserve_slots` reserves for the top list only | no expedite class, no slot above the cap, no preemption ("running agents are never preempted") |
| Ageing | created-at as the last tie-break | none |
| Automatic unblocking | merged-blocker reconciliation alerts; declared blockers with `blocker confirm/dismiss` | decisions are manual and mostly never made; no auto-rebase, no stalled-edge expiry |
| Cross-repo | none | no shared view of two repos |
| Merge queue | landing watcher for GitHub merge queues | GitHub merge queue is unavailable on these user-owned repos; games use host scripts (`og-batch.sh`) outside aiur |

## 10. Findings and fixes

| # | Finding | Measured | Fix | Layer | Saving (estimate) |
|---|---|---|---|---|---|
| 1 | Dependencies on blockers nobody is working on | ~795 of ~960 dependency-held ticket-h since 11-26 (24 tickets); 24.2 h core and 18.9 h games of empty dispatch with free slots in 44 h | blocker health, stalled-edge expiry and decision, empty-queue ladder (8.1, 8.2) | aiur | 15–20 h per affected ticket; ~20 fleet-h per 2 days |
| 2 | One errored root holds 11 tickets | core #1449 in error 27+ h; core alert open 16 h | recover highest-weight errored blocker first; today: split #1449 into a small tokens-and-kit PR and the parity gate | aiur; core for the split | 11 tickets × up to 27 h; unblocks the launch redesign lists |
| 3 | Rework turns refused on an open dependency | core #1533 14.8 h, #1549 17.3 h, #1521 30.4 h, OG #1135 22 h, OG #1150 16.5 h | never dependency-hold a ticket with an open PR; enforce order at merge | aiur | ~100 ticket-h in 2 days |
| 4 | Cross-repo blockers | OG #1150 885 declines, 16.1 h; OG #1025 59.7 h in todo; core #1362 90 h | resolve the other repo's PR head, or `pr_merged`-only cross-repo edges; shared two-repo view | aiur | ~165 ticket-h in 4 days |
| 5 | No priority inheritance | three launch tickets held 14.8–19.9 h by non-launch blockers | effective priority = best of self and dependents | aiur | ~18 h per launch ticket hit |
| 6 | Core queue off | no list ordering on core since 11-28 21:01Z; aiur #8264 open, untouched 22 h | make the queue server's GitHub read async at boot; keep last-known ranks when it is unavailable | aiur | restores Monday ordering; removes a 2.5 h boot-hang class |
| 7 | Supply alerts with no consumer | `feature_supply_low` open ~23 of 49 h on games, 16 h on core; 38 untriaged tickets, oldest 302 h | empty-queue ladder; auto-triage into a ranked backlog | aiur; executor-host until then | up to 30–35 idle slot-h/day per repo put to work |
| 8 | No expedite lane | P0 publish fix waited 2.8 of 5.0 h for a slot | reserved slot above the cap, single-PR merge, off-window deploy | aiur; executor-host for merge and deploy | ~2.5 h per P0 |
| 9 | "Blocker merged, rebase" left as an attention | OG #1135 23.5 h; OG #1107, OG #972 | do the rebase and resume automatically | aiur | ~20 h per case |
| 10 | Human-review without a PR as a blocker | core #1396 62 h, core #1408 25 h, each holding a ticket | invalid resting state; return to rework; WIP limit 0 | aiur | ~85 ticket-h now |
| 11 | No ageing, no tail alarm | core todo → dispatched p75 2.9 h, p90 19.6 h | class-of-service budgets and an over-budget list | aiur | cuts p90 pre-dispatch wait; size unknown |
| 12 | Stale lists | `phase-4-versus-puzzle` 28 items stalled since 11-05; four `phase-*` lists on core | archive lists idle 7 days | aiur; executor-host can `queue clear` today | noise; removes a trap for `max_active_sets` |
| 13 | Games batch start at loop boundary | ready → batch start median 80 min since 11-23 (02b) | event-triggered batch; bump rides in the batch | executor-host | ~65 min per games PR |
| 14 | Stale rule text | `gm` SKILL.md line 48 forbids `priority:0`, fixed in the running build | update the line | core | avoids mis-ranking P0s by hand |

## 11. Could not measure

- Empty-dispatch hours before 11-27 23:18Z: daemon logs are gone. The label-based table in §3 is the only cover for 11-15 → 11-27.
- How many slots were free during each empty cycle: the log line carries no count. `feature_supply_low` gives samples (2–7).
- Fenced or paused-reserved slots holding capacity: the incident is on record (meta 11-29/0230, aiur #8268), and the logs hold only 32 fence lines with no durations.
- The AIMD envelope's contribution: only 42 `envelope_hold` lines, no hours.
- Whether each dependency was right to exist. The numbers show the blocker's state, not whether the edge was needed; three were removed by hand as wrong.
- Cross-daemon effects of the PC core daemon (`pc:*` labels): its logs were out of scope.
- The games live cap reading 3 against a configured 6: seen in `status`, cause not traced.
- Ask → filed: the ledger has dates only for most asks (02's gap stands).

## Verification

Adversarial check, 2026-11-29 19:35–19:50Z, read-only. Re-ran `outcomes.py` and `blockers.py`, recomputed the ledger percentiles and the 02b batch waits, read the cited source at the running build 191c6493d, the alert files of both daemons, live `status` (core) and `queue show` (games), and made 16 GitHub calls. Verdicts: **confirmed** (numbers and cause hold), **corrected** (the wait is real, the number, cause or fix is not as written), **refuted**, **unverifiable**.

Three things apply to the whole note:

- **Findings 1, 2, 4, 5 and 10 are the same hours cut five ways.** The ~795 "rotten blocker" hours of finding 1 contain finding 2's ~270 h (the errored component library, core #1449), finding 10's ~86 h (core #1415 and #1530 behind human-review tickets) and finding 4's ~143 h (core #1362 and OG #1025). Finding 5's three tickets are inside 1, 2 and 3. Do not add the savings.
- **"Empty dispatch" hours are wall hours with at least one free slot, not fleet-hours and not idle-fleet hours.** By `agent:in-progress` labels, core had zero workers at 30 % of the 1,335 empty-cycle lines and one or more at 70 %. The games label count is unusable for this (it shows 3+ in progress while the daemon reports 0/3). The "ready candidate" in the log line is ready by cached evidence only (`dispatch_outcome.ex:37–43`); every one was then declined on a dependency, so nothing startable was passed over in those cycles.
- **The 24 tickets are survivors.** They are the ones still held at 19:08Z, measured backwards. Tickets whose blockers moved are not in the sample, so "83 % rotten" describes the stuck set, not all dependency holds.

| # | Finding | Verdict | What I checked and what changes |
|---|---|---|---|
| 1 | Tickets wait on blockers nobody is working on | **corrected** | Reproduced: 24.2 h core and 18.9 h games of empty cycles, reasons `dependency` 16.7 h and `dependency + optimistic_ref_unavailable` 6.6 h / 18.6 h, episodes 13.0 h and 12.2 h; the raw line count is now 2,435. Blocker split reproduced: error ~270, human-review ~208, no state here ~205 of ~960. Corrections: the saving "20 fleet-hours per 2 days per repo" is wrong in unit (see above; core was fully idle for roughly 7 of the 24 h, label estimate). "Human-review" blockers are not unowned: core #1394 and #1406 have draft PRs waiting on the Executor's review. The 15–20 h per ticket holds only for the three tickets whose edges were removed by hand. |
| 2 | One errored root holds eleven | **corrected** | Confirmed: core #1449 `agent:error` since 11-28 15:23:33Z, untouched since (GitHub `updated_at`), 18 rework rounds, PR #1509 draft, dirty, +5,826, 113 files; 11 dependents in the blocked-by lists; supply-low alert 02:53:13Z unresolved. Root cause corrected: it did not error from size alone. The worker reported it was blocked outside the ticket ("approved landscape references for 22 screens are unavailable, and real-game Editor CI provisioning requires Executor-owned changes", `draft_handoff` 15:16:09Z); aiur refused the hand-back four times ("PR head is unchanged and required checks are failing", `no_op_rework` 15:13–15:23Z) and stopped it after three no-change turns (`noop_turns_bounded` 15:23:35Z). An automatic retry of the errored blocker would loop again. The Executor has to supply the two inputs or split the ticket. "Up to 27 h on each of 11" is an upper bound: some dependents also have other open blockers (core #1420 on #1334, #1525 on #1522). |
| 3 | Rework turns refused on an open dependency | **corrected** | Intervals confirmed: #1533 14.8 h, #1549 17.3 h, #1521 30.4 h, OG #1135 22.0 h, OG #1150 16.5 h. Corrections: the gate covers `todo` and `rework` only, not "every state", and it is deliberate (`dispatch_policy/eligibility.ex:131–136`: "a dependent PR stacked on an open blocker's PR cannot progress, so dispatching it only burns no-op rework turns (#4898)"). Catalogue browse (core #1521) has no PR at all, so the proposed rule would not free its 30.4 h; with-PR tickets total ~71 h, not ~100. Only #1533 is shown to have had useful rework to do (it merged 3 h after release). OG #1150 and #1549 may have nothing they can do until their blockers land. A safer rule: allow a rework turn when it carries a new reason (review ask, red CI on its own diff), keep the hold for stack-only waits. |
| 4 | Cross-repo blockers never start optimistically | **corrected** | Confirmed: 908 `optimistic_ref_unavailable` declines for controller-only menus (OG #1150) by 19:40Z; 1,468 on games in total; the lookup is same-repo (`optimistic_dispatch.ex:20–33`, `optimistic_start.ex:44–52`). Three corrections. (a) It is not cross-repo only: core logged 823 of the same declines, on tickets whose blockers were same-repo (core #1399 on #1395, #1418 on #1412/#1349/#1402, worked by the PC daemon) or sat in human-review with no PR (core #1415 92 declines, #1530 73). (b) The blockers' PRs are drafts: #1440 (controller layer) and #1443 (public rooms, not pushed since 11-27 09:32Z). (c) The saving is overstated. A games ticket cannot build on an unmerged core branch (games take core through the vendored bump after merge), and the two-phone check (OG #1025) is a verify-on-prod ticket, so resolving the other repo's head saves nothing there. The 59.7 h and 90 h are waits on core #1406 sitting in human-review for 37 h. Real saving of the proposed fix: the decline noise, plus at most the 16.5 h of OG #1150. |
| 5 | Priority does not flow to blockers | **refuted** (as the cause of the three cases) | The waits are real (19.2 h, 19.9 h, 14.8 h confirmed). The sort key is as cited. But in all three cases the blocker already had top priority or could not be dispatched at all: core #1449 is `priority:1` + `launch:2026-11-30` and in error; Goblin Cellar design pass (OG #1132) is `priority:1` + `launch:2026-11-30` and was an Executor-owned ticket with no agent label ("nobody ran" it, meta 11-29/0815); #1530's blocker #1408 is `priority:1` in human-review. Inheritance would have changed no rank. Also: GitHub's timeline shows the edges were added after dispatch (core #1528: filed 12:04:58Z, dispatched 12:06, `blocked_by_added` 12:09:59Z; core #1533: dispatched 13:37, `blocked_by_added` 15:14:57Z) and both tickets merged within 2.4–3 h of removal. The cause is edges that were not needed, plus blockers nobody could run. |
| 6 | Core build queue switched off | **confirmed** | `.aiur/config:41–42` `enabled: false`; the 21:01:34Z backup has no `enabled` line; `queue.json` holds 19 lists and 79 items (four `phase-*` lists from 11-05 with 40; three empty launch lists), last written 11-28 20:55Z; aiur #8264 open, last updated 21:02:16Z. Caveat the note already gives: no measured cost. With 3 of 7 slots busy and every waiting ticket dependency-held, order is not what is holding core today. |
| 7 | Supply-low alerts with no consumer | **corrected** | Alert times confirmed (games 8.8 + 0.7 + 7.4 + 6.7 h and open since 18:58Z; core open since 02:53Z). TRIAGE 19 + 19 and WAKES 8,377 / 9,307 pending confirmed live. Corrections: on games every alert since 11-29 02:46Z lists `paused => 4, parked => 1`, which is Kevin's Dusk Helm hold, so there is little the daemon should pull there. The "409 / 592 matchable idle slot-hours" count any todo or rework ticket without a hold label (`daily2.py`), which includes dependency-held tickets and the 11-24/25 Codex-quota days; they are not hours a pull could have filled. The backlog that could be pulled is about 48 open core tickets (24 never `todo`, 24 with no agent label) and 27 on games. Saving: unverifiable. |
| 8 | No expedite lane: a P0 waited for a slot | **corrected** | 2.8 h of 5.0 h confirmed. The causes in the log are not a missing lane. First wait (19:10 → 20:32Z): the core daemon was stalling and restarting (runs ended 19:56Z and 20:27Z; the only decline logged is `handoff_hold` at 19:55Z); it dispatched 4 min after the 20:28Z boot. Second wait (21:09 → 22:35Z): the 21:05Z restart released its running worker (`orphan_claim_released` 21:09:40Z), then the P0-ranked-last bug (fixed by #8279, in the running build). A reserved slot does not help when the daemon is down or restarting. n = 1; saving unverifiable. |
| 9 | "Blocker merged, rebase and resume" left as an attention | **corrected** | The 19:31:08Z attention on Blobs faces build (OG #1135) exists and is still on `queue show`. Corrections: OG #1107 and OG #972 are a different case ("started on #n before it merged; #n is paused … Choose"), which has no single right answer, so this is one occurrence, not three. And the rebase is not what holds OG #1135: its blocker, the face mocks ticket (OG #1134), is still open after its mock PR merged and Kevin approved (17:42Z), because the fidelity ladder keeps one ticket through every rung; it then sat 8.1 h in-progress and 13.4 h retrying and is now in human-review and "held" on the list. The gate reports `dependency` for #1135. An automatic rebase alone would not have released it. |
| 10 | Human-review without a PR used as a blocker | **corrected** | Hours confirmed: outcome gate (core #1396) 62.4 h and tester bug triage (core #1408) 25.3 h in human-review, no PR in the ledger. The stated mechanism is wrong: a `human-review` or `rework` label alone counts as stage `pr_ci_green` (`start_trigger.ex:95`), so the trigger does fire, and the dependent then fails for want of a branch head. That is why core #1415 and #1530 alternate `dependency` (102, 78) and `optimistic_ref_unavailable` (92, 73). The fix (no resting in human-review without a PR) still removes the case. |
| 11 | No ageing or tail alarm | **corrected** | Recomputed: core 0.29 / 2.85 / 19.0 h (n = 200), games 0.07 / 0.75 / 2.88 h (n = 122); fast half 0.02 h on both. 49 core tickets waited 2.9 h or more, 941 h of the 1,017 h total. A rank bump for age would not have started them: slots were free and the holds were dependencies and quota (02: capacity under 1 % of waiting time). Only the over-budget alarm half of the fix does anything. |
| 12 | Stale lists stay open | **confirmed** | `queue show` (games, 19:39Z): `phase-4-versus-puzzle 0/28 STALLED >1h with free slots`, `phase-6-dusk-helm empty held`; core `queue.json` as in 6; `queue_set_slots.ex:47–51` as cited. No hours, as the note says. |
| 13 | Games merge batch starts at the loop boundary | **corrected** | Recomputed from `02b-pr-stages.csv`: ready → start median 15.5 min single (n = 206) and 78 min batched (n = 110); p90 3.3 h and 7.5 h (the note quotes 3.0 and 9.5). Cause not as written: `host-steps.sh` sleeps 120 s and already starts a batch whenever none is running and the merge lock is free (lines 73–76, 234). Batches ran 29.8 h of 154 h (19 %) and bump merges held the lock about 29 %, so about half the time nothing held the lock, yet the median wait is 78 min. The rest is unexplained here (loop body time on stills, the visual and `judged:` gates, a PR arriving just after a batch began). "Event-triggered batch" is mostly built; folding the bump into the batch is the part with evidence. The 65 min saving is unverifiable. |
| 14 | Stale `priority:0` rule in the gm skill | **confirmed** | `.claude/skills/gm/SKILL.md:48`; commit 767f6b671 is in the running build; `dispatch_policy.ex:143–145`. |

### Waits this lens missed

- **Dependencies added after a ticket started, then never needed.** Core #1528 (Demo flag) and core #1533 (Player-only audit) got their blocked-by edge 5 min and 1.7 h after filing, both after dispatch; each then sat 19.9 h and 14.8 h and merged within 3 h of the edge being removed. Nothing checks an edge when it is added (is the blocker startable, does the dependent really need its code?). Checking at creation is cheaper than expiring the edge later. The single shared GitHub identity hides whether a worker or the Executor added them.
- **Executor-owned tickets as blockers.** The Goblin Cellar design pass (OG #1132, `priority:1`, launch) had no agent label, so no daemon could run it and no audit listed it; it held the UI build (OG #1133) 19.2 h (meta 11-29/0815). The component library (core #1449) is the same shape: it stopped on two Executor-owned inputs that nobody supplied.
- **Draft PRs resting in human-review.** Controller layer (core #1394, PR #1440 draft, 18 h) and public rooms (core #1406, PR #1443 draft, 37 h, no push for 58 h) wait on an Executor review. They are the real head of the cross-repo chain (OG #1150, OG #16, OG #1025, core #1362). This is a review-queue wait, not a dependency defect.
- **Ladder tickets that never close.** A mock ticket that stays open through later rungs (OG #1134) keeps holding the build ticket that depends on its first rung (OG #1135, then OG #1136): about 44 h across the two.
- **Daemon restarts.** In the 48 h of logs the core daemon ran 16 times and games 11, with 11 more boots that never loaded a repo; 41 running claims were released (core 30 on 22 tickets, games 11 on 8). The P0's second wait came from one. Covered in 17; not counted here.
- **Decline noise.** 2,291 `optimistic_ref_unavailable` alerts in two days go into wake backlogs of 8,377 and 9,307 unread, the same stream that carries "1449 (error) holds 11".
- **Inside the median:** 69 of 200 merged core tickets waited 5 min to 3 h for a first turn while slots were free (25 of them 5–30 min). The cause per ticket was not traced by this note or by me.

Not checked: whether each remaining edge to core #1449 is truly needed; who added the late edges; the split of the 78 min games batch wait; the PC daemon's logs.
