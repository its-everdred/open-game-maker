# Game-development baseline: OGM core and Open-Games

## Evening 2026-12-05

Same script and definitions (aligned with PC-Aiur 2026-12-03). Windows end 2026-12-05T18:00Z: **7 days** from
11-28T18:00Z and **24 h** from 12-04T18:00Z; GitHub pulled 18:58Z (24 h) and 19:25Z (7 d). Trend against the baseline,
not an independent sample (6 days overlap the 12-04 read). Detail and readings: `docs/meta/2026-12-05/initiative-lane.md` §2.

| | core 7 d | core 24 h | games 7 d | games 24 h |
|---|---|---|---|---|
| **Creation → final merge: n, p50, p90, max (h)** | 209, **7.5**, **100**, 301 | 20, **2.4**, **33**, 98 | 89, **12.4**, **174**, 424 | 11, **12.4**, **24**, 34 |
| …created in the window / before: n, p50 | 160, 4.5 / 49, 77 | 11, 1.9 / 9, 13 | 62, 6.4 / 27, 49 | 3, 5.4 / 8, 17 |
| Abandoned | 10 | 0 | **27** | 4 |
| **Hung tickets** (≥ 4 h, not held) | **72** | **5** | **58** | **3** |
| **No-progress h** (idle + queue + gate) : active | **3,495 : 1,108 = 3.2** (978 + 1,595 + 922) | 128 : 148 = 0.9 | **1,622 : 741 = 2.2** (499 + 428 + 695) | 77 : 140 = 0.6 |
| Held on purpose, h per day | 1,836 | 2,394 | 1,388 | 1,746 |
| PC lane h (not in totals) | 354 / 615 / 207 | 119 / 52 / 6 | 0 | 0 |

Against the baseline (11-19 → 12-03): p50 core 9.9 → 7.5 h and games 23.4 → 12.4 h; p90 core 158 → 100 h and games
410 → 174 h; hung core 106 → 72 and games 87 → 58 against the 12-04 7-day read; no-progress : active core 4.2 → 3.2 and
games 4.9 → 2.2. **Not yet a clean improvement:** held hours per day are 2.4× (core) and 2.3× (games) the baseline,
mostly the 12-03 triage parking (`needs-triage` + `agent:parked`) and Dusk Helm's hold, which the definitions keep out of
no-progress; and games abandoned 27 in 7 days, the baseline's 14-day count.

**Late read, 24 h to 2026-12-05T21:40Z** (pulled 21:42Z; overlaps the 18:00Z 24 h window by 20 h, so a trend check only):

| | core 24 h | games 24 h |
|---|---|---|
| Creation → final merge: n, p50, p90, max (h) | 23, **2.6**, 27, 98 | 12, **12.9**, 33, 259 |
| …created in the window / before: n, p50 | 14, 1.9 / 9, 13 | 4, 7.2 / 8, 20 |
| Abandoned | 1 | 4 |
| Hung tickets (≥ 4 h, not held) | 5 | 3 |
| No-progress h (idle + queue + gate) : active | 113 : 144 = 0.8 (54 + 19 + 40) | 76 : 131 = 0.6 (7 + 28 + 41) |
| Held on purpose, h per day | 2,419 | 1,755 |
| PC lane h (not in totals) | 132 / 52 / 3 | 0 |

Flat against the 18:00Z read (p50 core 2.4 → 2.6 h, games 12.4 → 12.9 h; no-progress ratios 0.9 → 0.8 and 0.6 → 0.6).
Games p90 and max carry og#1012 (RestoreBound polish, 259 h, final merge 19:48Z). Held hours stay ~2.3× baseline.

## Morning 2026-12-04

Same script and definitions as the baseline below (aligned with PC-Aiur 2026-12-03; no later change to them found).
Windows end 2026-12-04T02:00Z: **7 days** from 11-27T02:00Z and **24 h** from 12-03T02:00Z. GitHub pulled 02:08Z (core
7 d) and 02:20Z (the rest). The 7-day window overlaps the baseline's last 6 days, so it is a trend, not an independent
sample.

**Against the baseline (11-19 → 12-03, 14 d):** p50 flat in core (9.9 → 9.6 h) and better in games (23.4 → 16.7 h);
p90 down in both (core 158 → 119 h, games 410 → 205 h); hung tickets not improving (core 106 in 7 d against 121 in 14 d;
games 87 against 135); no-progress ratio unchanged over 7 d (core 4.1 : 1, games 4.8 : 1), lower over the last 24 h
(2.2 and 1.8 : 1).

| | core 7 d | core 24 h | games 7 d | games 24 h |
|---|---|---|---|---|
| Tickets in scope / created / closed | 337 / 248 / 202 | 173 / 50 / 45 | 195 / 108 / 111 | 99 / 16 / 15 |
| **Creation → final merge, all merged: n, p50, p90, max (h)** | 192, **9.6**, **119**, 301 | 42, **4.7**, **97**, 210 | 87, **16.7**, **205**, 424 | 11, **46.2**, **163**, 206 |
| …created in the window: n, p50, p90 | 151, 6.1, 50 | 28, 3.1, 8.8 | 58, 8.3, 47 | 4, 1.0, 2.4 |
| …created before the window: n, p50, p90 | 41, 81, 210 | 14, 43, 163 | 29, 116, 275 | 7, 57, 180 |
| Abandoned (closed, no merged PR; outside the percentiles) | 10 | 3 | **24** | 4 |
| Open at the end: n, age p50 / p90 (h) | 135, 128 / 249 | 128, 116 / 263 | 84, 231 / 716 | 84, 231 / 716 |
| **Hung tickets** (≥ 4 h, not held) | **106** | **23** | **87** | **7** |
| …by kind: queue (`todo`) / idle (live state) / gate wait | 64 / 34 / 35 | 17 / 5 / 1 | 18 / 30 / 60 | 4 / 3 / 1 |
| Hung episodes: n, length p50 / p90 / max (h) | 185, 10.4 / 62 / 161 | 24, 7.6 / 22 / 24 | 157, 9.8 / 35 / 125 | 8, 6.2 / 16 / 23 |
| Ticket-hours active | 1,148 | 186 | 670 | 119 |
| **No-progress h** (idle + queue + gate wait) | **4,674** (1,132 + 2,256 + 1,286) | **409** (99 + 230 + 80) | **3,241** (732 + 626 + 1,883) | **209** (58 + 56 + 95) |
| No-progress : active | 4.1 : 1 | 2.2 : 1 | 4.8 : 1 | 1.8 : 1 |
| Per ticket idle+queue h: n, p50 / p90 | 191, 5.2 / 45 | 54, 3.7 / 16 | 106, 4.6 / 38 | 24, 2.1 / 14 |
| Per ticket gate-wait h: n, p50 / p90 | 115, 2.5 / 31 | 41, 0.8 / 5.0 | 116, 10.7 / 39 | 21, 3.5 / 9.3 |
| PC lane h (idle / queue / wait; not in the totals) | 240 / 212 / 613 | 35 / 93 / 77 | 0 | 0 |

Readings:
- **Core's biggest delay is still dispatch:** 64 of 106 hung tickets (and 17 of 23 in the last 24 h) sat in `todo`
  while the NUC core fleet ran at its cap of 5. The oldest: #1362 (160 h), #1532 (131 h), #1519 (109 h), #1409 (107 h),
  never dispatched. The Round 1 controls (#1800, #1666, #1908) and #1401 are in the 24-hour list as queue time.
- **Games' biggest delay is still the gate:** 60 of 87 hung tickets waited in `human-review`/`ci-wait`; 1,883 of 3,241
  no-progress hours are gate waits.
- **Games abandoned rose:** 24 closed with no merged PR in 7 days, against 27 in the 14-day baseline. By the
  definitions, a better p50 beside more abandoned tickets may be early closing, so the games p50 gain is not yet a clean
  improvement.
- The 24-hour games p50 (46 h, n = 11) is backlog landing (7 of the 11 were created before the window).

Hung tickets, worst episode and its state:
- **core 24 h (23):** #1549 (24 h ci-red/rework), #1532 (24 h todo), #1485 (24 h rework), #1362, #1782, #1421, #1629
  (human-review), #1636 (error), #1260, #1896, #1789, #340, #1772, #1915, #1334 (rework), #1908, #1666, #1451 (rework),
  #1800, #1452, #1946, #1401, #1734; the rest `todo`.
- **games 24 h (7):** #1358 (23 h todo), #1259 (13 h rework), #1274 (10 h rework), #1342 (todo), #1236 (rework),
  #1253 (human-review), #1275 (todo).
- **core 7 d (106), longest 30:** #1362 (160 h), #1532 (131 h), #1549 (121 h), #1519, #1409, #1485, #1420, #1530, #1450,
  #1452, #1451, #1525, #1472, #1348, #1396, #1502, #1421, #1419, #1406, #1524, #1523, #1522, #1521, #1361, #1580, #1408,
  #1449, #932, #1394, #1600.
- **games 7 d (87), longest 30:** #1025 (125 h), #1085 (72 h), #1236, #1150, #17, #16, #9, #5, #44, #32, #1125, #1107,
  #31, #1039, #1008, #1102, #1135, #1010, #12, #29, #1136, #881, #26, #996, #962, #710, #1358, #878, #753, #22.
- Full lists with per-ticket hours and states: re-run with `--cache` and read `hung_episodes` (method below).

Abandoned: core 7 d #932, #1401, #1411, #1527, #1604, #1704, #1736, #1741, #1834, #1928; games 7 d #657, #698, #784,
#827, #1028, #1114, #1132, #1159, #1163, #1182, #1188, #1223, #1224, #1226, #1228, #1232, #1243, #1252, #1257, #1269,
#1284, #1373, #1378, #1388.

Kevin's handoff 2026-12-03, section 5: the OGM side of the Experiments baseline. Re-run with
`scripts/meta/baseline-metrics.py` (read-only; `--end`, `--days`, `--hung-hours`, `--cache`, `--json`).

**Definitions status: definitions aligned with PC-Aiur 2026-12-03.** PC-Aiur adopted NUC's definitions with two changes,
both applied here: (a) **abandoned** tickets (closed without a merged PR) are counted on their own and never inside
creation→final merge; (b) every percentile is shown with its **n and window**. Recomputed 2026-12-03 07:40Z from the same
GitHub pull (taken 05:27Z core / 05:54Z games) and the same event logs, so the window and data match the first run. The only
number that moved is core's open-at-end count (135 → 136): the script had read "open" from the issue's state at pull time, so
core #1860, closed after 05:00Z, was missed; it now reads "not closed by the window end".

## Results (window 2026-11-19 05:00Z → 2026-12-03 05:00Z, 14 days)

### Workload

| | core (its-everdred/open-game-maker) | games (its-everdred/open-games) |
|---|---|---|
| Tickets in scope (open at some point in the window) | 514 | 258 |
| Created in the window | 448 | 187 |
| Closed in the window | 378 | 174 |
| …with a merged PR (the cycle-time set) | 345 (17 spanned 2+ PRs) | 147 (37 spanned 2+ PRs) |
| **Abandoned** (closed with no merged PR; outside the cycle percentiles) | **33** (26 closed as completed, 7 not planned) | **27** (all closed as completed) |
| Open at the window end | 136 | 84 |
| Worked by the PC core daemon (`pc:` states) at some point | 138 | 1 |

### 1. Creation → final merge (hours)

Abandoned tickets are excluded from every row. Windows run 05:00Z to 05:00Z.

| Cohort | Window | core n | p50 | p90 | max | games n | p50 | p90 | max |
|---|---|---|---|---|---|---|---|---|---|
| **All closed in the window with a merge** | 11-19 → 12-03 | 345 | **9.9** | **158** | **453** | 147 | **23.4** | **410** | **521** |
| Created in the window | 11-19 → 12-03 | 300 | 7.2 | 67 | 301 | 110 | 11.1 | 79 | 218 |
| Created before the window (the backlog tail) | 11-19 → 12-03 | 45 | 246 | 401 | 453 | 37 | 388 | 472 | 521 |
| Final merge in week 1 | 11-19 → 11-26 | 182 | 6.8 | 275 | 453 | 68 | 43.2 | 464 | 521 |
| Final merge in week 2 | 11-26 → 12-03 | 163 | 15.6 | 117 | 301 | 79 | 16.7 | 206 | 424 |

**Still open at the window end** (censored, the hidden long tail; ages at 12-03 05:00Z): core n = 136, age p50 116 h,
p90 259 h, max 729 h; games n = 84, p50 210 h, p90 695 h, max 695 h. Most of the games tail is the Dusk Helm work held for the Monday launch
(`hold:after-monday`).

The long tail is mostly old tickets finally landing (core #255, #350 and #382 were flaky-test fixes created Nov 2-3 and merged
Nov 19-21; games #7, #8, #14, #40 and #41 were Dusk Helm foundation tickets from Nov 4). Week 2's p90 is lower in both repos,
but its p50 rose in core (6.8 → 15.6 h), so it is not a clean improvement.

### 2. Hung tickets (≥ 4 h with no activity and no state change, not held)

| | core | games |
|---|---|---|
| **Hung tickets** (≥ 1 episode in the window) | **121** | **135** |
| …waiting for dispatch (`todo`) | 79 | 45 |
| …stalled live work (`rework`, `error`, `in-progress`, `ci-red`, `retrying`) | 47 | 56 |
| …a gate wait (`human-review`, `ci-wait`) | 45 | 94 |
| Hung episodes | 240 | 342 |
| Episode length, h (n = episodes, 11-19 → 12-03): p50 / p90 / max | n = 240: 15.3 / 57 / 176 | n = 342: 8.6 / 48 / 231 |
| Hung at some point and still open at the end | 27 | 48 |

A ticket can appear in more than one kind. Episodes by the state they began in: core `todo` 100, `human-review` 74,
`rework` 32, `error` 12, `ci-wait` 7; games `human-review` 125, `ci-wait` 86, `rework` 54, `todo` 49, `error` 12.

Longest episodes: core #1362 (`todo` 176 h, never dispatched), #1532, #1519 and #1409 (`todo` 107-110 h), #932 (`error`
102 h); games #44 and #32 (`todo` 231 h, from 11-19 until they were held), #9 (`rework` 198 h), #817 (`ci-wait`
188 h), #830 (`ci-wait` 153 h).

### 3. No-progress time (ticket-hours inside the window)

| Class | core | games |
|---|---|---|
| Active (agent or daemon activity) | 1,524 | 1,854 |
| **Idle: live state, nothing happening** | **1,470** | **2,178** |
| **Queue: `todo`, waiting for dispatch** | **3,181** | **1,959** |
| **Waiting at a gate** (`human-review`, `ci-wait`, `merging`) | **1,744** | **5,011** |
| PC lane (idle / queue / wait; PC logs not on this host) | 272 / 721 / 705 | 0 |
| Held on purpose (paused, parked, `hold:*`) | 10,598 | 8,299 |
| Backlog (filed, not released) | 5,396 | 7,255 |

**No-progress = idle + queue + wait:** core **6,395 h** against 1,524 h active (4.2 : 1); games **9,148 h** against 1,854 h active
(4.9 : 1). Per ticket with any such hours (window 11-19 → 12-03), idle+queue hours p50 / p90 / max: core n = 273,
3.3 / 47 / 176; games n = 181, 7.7 / 61 / 231. Gate-wait hours p50 / p90 / max: core n = 134, 1.8 / 38 / 144; games
n = 176, 11.6 / 65 / 205.

### First reading: the biggest causes of delay

1. **Core: dispatch starvation.** Released `todo` tickets waited 3,181 h, and 79 tickets sat in `todo` for 4 h or more
   (some for 4-7 days) without being picked up. During the same weeks the fleet was gated by load, Monday priorities and
   the NUC/PC lane split.
2. **Games: gate waits.** 5,011 h in `human-review`/`ci-wait`, with 94 hung tickets. Open-Games has hosted Actions off;
   merges run through the host-step batch and Aiur's `ci-wait` re-wake.
3. **Both: stalled rework or error.** 47 core and 56 games tickets sat 4 h or more in `rework`/`error` with nothing running.
   This is the label thrash Kevin named.
4. **The backlog tail.** Tickets filed early in November dominate p90 and the max. Report the "created in the window" cohort
   next to the full set, or the tail hides improvement or regression.

### Proposed thresholds and targets (for agreement with PC-Aiur)

- **Hung:** 4 h for live states and gate waits (used here). A sensitivity flag is in the script (`--hung-hours 2|8`).
  Alert at 2 h for `error`/`rework` with no worker.
- **Comparison window:** rolling 7 days with the workload counts shown, plus this 14-day baseline as the fixed reference.
- **First targets after the cleanup** (all-closed cohort; the created-in-window cohort shown beside it):
  - creation → final merge p90: core 158 → ≤ 72 h; games 410 → ≤ 168 h;
  - p50 no worse than now: core 9.9 h, games 23.4 h;
  - hung tickets per 14 days halved: core 121 → ≤ 60; games 135 → ≤ 65;
  - no-progress : active ratio: core 4.2 → ≤ 2; games 4.9 → ≤ 2.5;
  - none of these may be reached by relabelling to `hold:*` or closing early: held hours and abandoned tickets are
    tracked beside them (core 33, games 27 in this window).


## Definitions

- **Ticket.** An issue that ever carried an Aiur state label (`agent:*` or `pc:*`) or a hold label. Epics, notes and
  Kevin's own issues without one are excluded. It is in scope if it was open at any time in the window.
- **Creation → final merge.** For tickets **closed in the window** with at least one merged PR: the issue's `createdAt` to
  the **last** merged PR linked to it (head branch `aiur/<n>` / `aiur/<n>-slug`, or GitHub's closing references, merged no later than
  1 h after close). A ticket that spans several PRs therefore counts once, at its final merge. Tickets still open at
  the window end are reported as **open ages** (censored), so the long tail is not hidden by only counting finishers.
- **Abandoned.** A ticket closed in the window with no merged PR linked to it (cancelled, duplicate, done elsewhere,
  superseded), whatever GitHub's close reason says. Counted and listed on its own (`abandoned`, `abandoned_by_reason`,
  `abandoned_tickets` in the JSON), **never** inside creation→final merge. A rise in abandoned tickets next to a better cycle
  time is a sign of closing work early, not an improvement.
- **Every percentile carries its n and window** (`{n, window, p50, p90, max}` in the JSON; n and window columns in these
  tables). Open ages are measured at the window end.
- **Ticket-hours.** Each ticket's open time inside the window, in 5-minute buckets, classed in this order:
  1. **active:** an Aiur ticket-event log line (agent command, progress, push, lifecycle) in the bucket or the 10 minutes
     before it, or a state-label change in the bucket;
  2. **held (intentional):** `agent:paused*`, `agent:blocked`, `agent:parked` (and `pc:` twins), or any `hold:*`/`hold-for-look`;
  3. **backlog:** no live state (only `agent:queued`, or none) — filed but not released to the factory;
  4. **waiting (gate):** `human-review`, `ci-wait`, `merging`, `merge-queued` with no activity. This is a legitimate wait on
     review, CI or the lander, until it lasts long enough to count as hung;
  5. **queue:** only `todo` (released, waiting for a dispatch slot) with no activity;
  6. **idle (real inactivity):** any other live state (`in-progress`, `rework`, `ci-red`, `error`, `retrying`,
     `handed-off`) with no activity.
  `agent:queued`, `body-fix`, `needs-triage` and `rate-limit-fallback` are markers that ride along with a state; they are not states.
- **No-progress time** = waiting + queue + idle. Held and backlog time is reported but not counted as no-progress.
- **Hung episode.** A continuous run of waiting, queue or idle buckets of **≥ 4 h** (no log activity and no state change, not
  held). A **hung ticket** has at least one episode in the window. The episodes are broken down by the state they sat in,
  so long human-review waits, dispatch queues and stalled workers can be told apart.

## Method and sources

- **GitHub** (GraphQL search, 100 per page): every issue open now or updated in the window, with its current labels,
  created and closed times. Merged PRs for the window plus 30 days before it (head branch and closing references).
- **Label history:** the repo-wide REST list `repos/<r>/issues/events`, newest first, back to the window start. The labels at the
  window start are rebuilt by undoing each later event from the current set. Not GraphQL `timelineItems`: on
  2026-12-03 it returned 6 of open-games#37's 18 label events and none after 11-19, which would have hidden every
  later hold. This is the same gap aiur #7973 moved to the events endpoint for.
- **Activity:** the Aiur per-ticket event logs, `~/.config/aiur/e110d74831/open-game-maker/ticket-events/` (core, NUC daemon)
  and `~/.config/aiur/940a3884be/open-games/ticket-events/` (games). Any timestamped line counts.
- **Cost:** about 40 GraphQL calls plus REST event pages: about 300 for core over 14 days; for games the 300-page cap plus
  per-issue reads, about 1,000 in total. It ran just after the hourly core-limit reset, because the fleet shares the same token.

## Known gaps

- **PC daemon logs are not on this host.** Core tickets worked by the PC daemon (138) have no activity lines here. Their
  time in a live `pc:` state is reported separately (pc_idle/pc_queue/pc_wait) and kept out of the totals. Neither is it
  added to hung tickets, so PC-lane stalls are not in the hung counts.
- **Tickets with no NUC log** (core 208 of 531, games 58 of 270 issue rows). These are mostly unlabeled rows, PC-lane tickets
  and tickets the NUC never dispatched. Activity before 2026-11-07 for games is not in the logs, which affects only the
  pre-window part.
- **Native `blocked_by` waits are not classed as held.** A ticket waiting on a blocker shows as `todo` (queue). Only the
  `agent:blocked` and `hold:*` labels count as held. This overstates the core queue wherever a native blocker was
  doing its job.
- **Activity is any log line**, including daemon lines such as `usage.changed`, so "active" can include a worker that is
  looping without output (for example a no-op turn loop). It is an upper bound on real work.
- **Games label history:** the repo events list stops at 300 pages, which for games reached back only to
  2026-11-19 16:26Z. Older history comes from each issue's own events list (same data, more calls).
- **Abandoned** (core 33, games 27) are outside the cycle percentiles. 26 of core's 33 were closed as "completed" with no
  merged PR found: done inside another ticket's PR, or a link this method misses. Linking uses `aiur/<n>` branches and
  GitHub closing references, so a PR on another branch name with no closing reference would be missed.

