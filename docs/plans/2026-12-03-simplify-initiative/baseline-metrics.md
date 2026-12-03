# Game-development baseline: OGM core and Open-Games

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

