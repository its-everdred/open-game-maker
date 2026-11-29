# 17 aiur ticket lifecycle, end to end

2026-11-29, read-only. Lens: how aiur moves a ticket between states, what is built in as a wait, and where tickets sat with nothing scheduled to move them. Builds on [02-where-time-goes.md](../02-where-time-goes.md) and [notes/02-log-measurements.md](../notes/02-log-measurements.md); nothing there is redone.

"core" is its-everdred/open-game-maker (daemon e110d74831). "games" is its-everdred/open-games (daemon 940a3884be). Times are UTC unless marked PST (daemon logs are PST, UTC-8).

## Short version

- **On the happy path aiur itself adds about 4–6 minutes per ticket round.** Queue → dispatch is under a minute (median 0.9 min), dispatch → agent session is 35–59 s, a red CI reaches a rework worker in 1.4 min, a green PR merges within 3 min. The fast 5 hours are agent work, CI and deploy, not aiur's state machine.
- **aiur's cost is in states that have no exit.** `agent:error`, a green draft PR in `human-review`, `needs-triage`, a merged ticket that carries a hold label: nothing is scheduled to move any of them, and each one also holds every ticket that depends on it. Right now 9 of core's 15 ready-but-held tickets wait on a blocker in one of those states.
- **Four loops burn turns and GitHub calls without moving anything:** the 5-minute CI-wait re-wake on core (156 no-op dispatches in 48 h), the merged-ticket reconciler retrying a refused write every minute (5,142 refusals in 48 h), games polling hosted CI that does not exist (16,000 "pending" verdicts in 48 h), and games tickets trying to start on a core ticket's branch (1,451 declines in 3 days).
- **Daemon restarts are the largest aiur-owned delay on the fast path.** 34 restarts in 48 h released 41 running workers; a released ticket had been running a median 47 min and waited a median 26 min more for a new worker.
- **aiur's own stale-state detector is unusable today.** `executor-sweep` lists 54 core PRs "waiting for review"; 50 of them belong to tickets that are already closed.

## Method

| Source | What | Coverage |
|---|---|---|
| `~/.aiur/logs/*/log/aiur.log` (38 run dirs, 505 MB) | Every `ticket_transition` line (issue, target state, expected state, writer, outcome); dispatch and session start lines; CI poll verdicts | 2026-11-27 19:34Z → 2026-11-29 19:08Z (47.6 h). Earlier run dirs are gone |
| `~/.config/aiur/<inst>/<repo>/*.alerts.ndjson` | Dispatch declines by reason and day | 11-26 → 11-29 |
| aiur source at `~/.aiur/ogm-release-src/src/lib/aiur` (commit 191c6493d, the build both daemons run) | Timers, defaults, guards. All `file:line` references below are relative to this folder | — |
| `.aiur/config` and `.aiur/prompt.md` of both repos | Configured cadences and worker rules | current |
| `aiur-main status`, `aiur-main executor-sweep` (read-only) | Live state at 19:08Z | now |
| `data/ledger-*.csv` from the first audit | Stage clocks per ticket | 11-15 → 11-29 |
| `gh api` (23 calls) | Blockers of held tickets, state of 6 PRs | now |

Extracted data: [17-transitions.csv](17-transitions.csv) (9,227 transition attempts). Scripts: [17-scripts/](17-scripts/) (`tt.py` extracts transitions, `disp.py` measures dispatch → session and classifies CI wakes, `fast.py` reads the ledger).

A transition "dwell" below is the time between two successful state writes on one ticket. Caveat found during this work: the label is not always what the worker is doing (finding 8), so dwell in `rework` includes working time.

## The state machine as built

Poll cadence first, because every GitHub-observed transition rides it. Both repos run on polling, not webhooks (`aiur-main status`: `POLL class intervals: ci=60s dispatch=60s firehose=60s planning=0s review=60s`). The `review: 300` in both configs has no effect: on a polling repo the review class stays at the dispatch rate (`config/schema/polling.ex:67`). While no agent runs and nothing is dispatchable the tick widens ×5 to 300 s (`orchestrator/tracker_health.ex:140-154`, `:251-256`). CLI actions (`--todo`, `rework`) pull the next tick forward (`orchestrator/lifecycle.ex:386-398`).

| From → to | Who triggers it | Event or poll | Built-in latency | Measured, 47.6 h (minutes) |
|---|---|---|---|---|
| filed → `agent:todo` | Executor (`aiur-main --todo`, `file-ticket.sh`) | CLI | none | core median 0.0, p90 1.8 (tickets filed 11-26+) |
| `todo` → `in-progress` | dispatcher | dispatch tick 60 s (300 s idle); CLI wakes the tick | ≤ 60 s; gates: dependency, capacity, AIMD envelope, GitHub budget hold, authorization | same daemon run: n=32 core, median 0.9, p90 6.4. Across a restart: median 90 |
| dispatch → agent session started | dispatcher, hooks, backend boot | — | workspace, `before_run` hook, skills preload, backend start | core Codex median 35 s, p90 152 s; core Claude 59 s, p90 232 s; games 25–32 s, p90 123–211 s |
| `in-progress` → `ci-wait` or `human-review` | the agent (`aiur_set_ticket_state`) | event | none | — |
| `human-review` → `ci-wait` | ci_lifecycle | CI poll 60 s | ≤ 60 s | games n=74, median 1.6 |
| `ci-wait` → `in-progress` (re-wake) | ci_lifecycle timer | timer, `agent.ci_wait_rewake_minutes` default 5 (`config/schema/agent.ex:239`); games set 120 | 5 min | core n=156, median 5.9; games n=11, median 120.3 |
| `ci-wait` → `human-review` (CI passed) | ci_lifecycle | CI poll | ≤ 60 s | core n=14 only |
| `ci-wait` or `human-review` → `rework` + `agent:ci-red` (CI failed) | ci_lifecycle | CI poll | ≤ 60 s | core n=72; then ci-red → next dispatch median 1.4 |
| `human-review` → `rework` (Executor verdict) | Executor (`aiur-main rework`, `decide.sh`) | CLI | none | rework → dispatch median 0.1 (games), 0.3 (core) |
| green PR → merged | core: `executor/automerge.sh`; games: `host-steps.sh` og-batch | loop, `sleep 180` | ≤ 3 min core | core median 1.8 (ledger) |
| merged → `done` | GitHub auto-close on `Closes #n`, then issue_sync; else merged_ticket_reconciler | poll 60 s | ≤ 60 s; reconciler stops trying 24 h after the merge (`orchestrator/merged_ticket_reconciler.ex:55`) | reconciler → done: n=7 core, n=18 games, median 1.3–2.7 |
| merged with `Refs #n` → `human-review` + `needs-triage` | comment_wake / reconciler | poll | ≤ 60 s (`orchestrator/merge_transition.ex:78-90`) | — |
| worker lost at restart → `todo` or `rework` | startup_claim_reconciler | candidate poll after a 60 s grace (`orchestrator/startup_claim_reconciler/observation.ex:8`) | 60 s + boot | released ticket → next dispatch: median 25.6 (todo), 8.1 (rework) |
| 3 no-change turns → `agent:error` | turn loop (`agent.max_consecutive_noop_turns` 3) | event | none | the turn loop wrote `error` 14 times (6 core, 8 games) |
| `agent:error` → anything | **nobody** | — | — | 4 tickets sitting 15–43 h at log end |
| `human-review`, draft PR → anything | **nobody** (alerts only: `agent.draft_handoff`, hourly `executor_takeover`) | — | — | 4 green drafts sitting 33–70 h |
| `needs-triage` → anything | **nobody** (status line `TRIAGE needs-triage >1h N`) | — | — | 19 on each repo, oldest 289 h and 302 h |
| declared blocker → decided | Executor (`aiur-main blocker confirm|dismiss`) | manual | — | 22 raised, 0 confirmed (first audit) |

### Dwell by exit, successful state writes only (minutes)

Core:

| state → next | writer | n | median | p75 | p90 | total h |
|---|---|---|---|---|---|---|
| ci-wait → in-progress | ci_lifecycle (re-wake) | 156 | 5.9 | 6.3 | 7.1 | 16.2 |
| ci-wait → rework | ci_lifecycle (CI red) | 28 | 4.7 | 67.5 | 151 | 22.9 |
| ci-wait → human-review | ci_lifecycle (CI green) | 14 | 4.8 | 7.6 | 28.1 | 2.0 |
| human-review → rework | ci_lifecycle (CI red) | 43 | 21.0 | 30.1 | 129 | 36.9 |
| human-review → rework | executor_rework | 4 | 672 | 1,238 | 1,238 | 50.2 |
| in-progress → ci-wait | agent | 173 | 2.1 | 14.0 | 47.9 | 52.6 |
| in-progress → human-review | agent | 49 | 11.2 | 30.9 | 99.7 | 24.7 |
| in-progress → rework | lifecycle_fence (label flip, finding 8) | 83 | 1.6 | 6.1 | 39.4 | 18.8 |
| in-progress → todo | startup_claim_reconciler (restart) | 21 | 47.2 | 171 | 318 | 43.8 |
| in-progress → rework | startup_claim_reconciler (restart) | 9 | 27.0 | 161 | 333 | 14.5 |
| rework → in-progress | dispatcher | 117 | 9.6 | 48.8 | 98.7 | 100.3 |

Games:

| state → next | writer | n | median | p75 | p90 | total h |
|---|---|---|---|---|---|---|
| human-review → ci-wait | ci_lifecycle | 74 | 1.6 | 3.1 | 42.3 | 37.7 |
| human-review → rework | executor_rework | 30 | 42.2 | 115 | 696 | 72.1 |
| ci-wait → rework | executor_rework | 40 | 21.1 | 56.2 | 143 | 32.9 |
| ci-wait → in-progress | ci_lifecycle (re-wake) | 11 | 120.3 | 120.7 | 120.9 | 22.1 |
| ci-wait → human-review | comment_wake | 11 | 39.0 | 263 | 355 | 24.0 |
| in-progress → human-review | agent | 86 | 8.4 | 18.9 | 42.2 | 26.5 |
| in-progress → rework | lifecycle_fence | 33 | 1.1 | 2.5 | 5.7 | 1.6 |
| rework → in-progress | dispatcher | 108 | 6.1 | 55.3 | 188 | 79.5 |

### Writes that failed (all writers, 47.6 h)

| Writer and write | Outcome | core | games |
|---|---|---|---|
| merged_ticket_reconciler → `done` | refused: `operator_hold` (`needs-triage` or `agent:paused`) | 816 | 4,326 |
| merged_ticket_reconciler → `human-review` | refused: `stale_pr_body_evidence` | 0 | 1,111 |
| merged_ticket_reconciler → `human-review` | refused: `stale_review_base` | 0 | 148 |
| issue_sync → `todo` (heal a missing state label) | `invalid_expected_state` | 294 (core #1503 232 times in 3 h) | 0 |
| comment_wake `Closed` → `human-review` | `no_state_label_written` | 42 | 3 |
| dispatcher `rework` → `in-progress` | `stale_issue_state` | 0 | 32 |
| any | local GitHub budget hold | 31 | 12 |

### Dispatch declines by reason (alerts)

Core, by day 11-26 / 27 / 28 / 29:

| reason | counts | total | tickets |
|---|---|---|---|
| optimistic_ref_unavailable | 0 / 6 / 671 / 144 | 821 | 18 |
| dependency | 0 / 85 / 235 / 382 | 702 | 35 |
| handoff_hold | 0 / 0 / 17 / 18 | 35 | 17 |
| unauthorized | 0 / 1 / 27 / 2 | 30 | 26 |
| fleet_capacity | 0 / 2 / 24 / 0 | 26 | 18 |
| higher_priority_pending | 0 / 0 / 23 / 1 | 24 | 8 |
| github_budget_hold | 1 / 7 / 8 / 2 | 18 | 16 |
| blocked_on_decision | 0 / 4 / 3 / 2 | 9 | 2 |
| state_capacity, dispatch_input_changed, stale_after_revalidation | | 7 | 7 |

Games, by day 11-27 / 28 / 29:

| reason | counts | total | tickets |
|---|---|---|---|
| optimistic_ref_unavailable | 60 / 479 / 912 | 1,451 | 9 |
| dependency | 77 / 81 / 16 | 174 | 14 |
| optimistic_share | 0 / 10 / 53 | 63 | 7 |
| github_budget_hold | 16 / 7 / 1 | 24 | 15 |
| unauthorized | 1 / 16 / 0 | 17 | 17 |
| blocked_on_decision | 6 / 2 / 6 | 14 | 5 |
| fleet_capacity | 0 / 10 / 2 | 12 | 7 |
| other | | 8 | |

`latched_lifetime`, `timeline_unreadable` and budget trips did not appear.

## Per-ticket timelines

### Core #1568, registration bug that blocked Dusk Helm publishes (best case: 2.84 h filed → prod)

| UTC 11-29 | Step | Minutes |
|---|---|---|
| 00:45:25 | filed | |
| 00:45:34 | `agent:todo` | 0.2 |
| 00:45:50 | dispatched | 0.3 |
| 01:52:45 | PR #1574 opened. Inside the work: one vitest run 7 min, one typecheck 7 min, two pushes 28 s each (log 17:34–17:51 PST) | 67 |
| 01:53:45 | agent sets `ci-wait` | 1 |
| 02:00:39 | 5-minute re-wake fires; revalidation fails on a local GitHub budget hold; timer re-armed | |
| 02:05:57 | re-wake: `ci-wait` → `in-progress`, a fresh worker is dispatched; session starts 02:08:49 (2 min 42 s of start-up); it runs `gh pr checks`, sets `ci-wait` again | no-op |
| 02:23:02 | CI green | 30 after ready |
| 02:26:18 | merged by automerge.sh; issue auto-closed 02:26:20 | 3.3 |
| 03:35:59 | live on prod | 70 |

3 dispatches and 7 agent sessions for one PR with no rework. Work 39 %, CI 18 %, deploy 41 %, aiur's own latency under 2 %.

### Core #1552, New Game fonts filter (6.24 h filed → prod)

| UTC | Step | Minutes |
|---|---|---|
| 11-28 20:16 | filed; `agent:todo` 20:21 | 5 |
| 21:08 | dispatched. The core daemon restarted at 20:28Z and 21:05Z (those two boots released 6 and 10 claims) | **47 waiting** |
| 22:26 | PR #1557 ready | 78 |
| ~23:11 | CI red → `rework` → dispatched 23:11:15; lifecycle_fence flips the label back to `rework` at 23:12:13 while the worker runs | |
| 11-29 00:34 | worker sets `ci-wait` after 82 min under the `agent:rework` label | 82 |
| 00:41, 00:48, 00:58 | three CI-wait re-wakes, each a fresh worker (Codex, Claude, Claude), each ends by setting `ci-wait` again | no-op ×3 |
| 01:03 | CI green; merged 01:06 | 3 |
| 02:30 | live on prod | 84 |

### Core #1449, shared component library (open, `agent:error` for 27.8 h, holds 6 tickets)

- 11-27 03:32Z filed; dispatched 06:09Z after 2.6 h in todo.
- 14 dispatches, 18 rework rounds, 12 CI attempts (ledger). On 11-28 the loop ran four times in 2.5 h: agent sets `human-review` 3–7 min after dispatch, CI goes red, `rework` (13:02Z, 13:42Z, 14:27Z, 15:17Z).
- 11-28 15:23:35Z: `noop_turns_bounded` after 3 no-change turns → `agent:error` (log 07:23:35 PST).
- Since then nothing has touched it. PR #1509 is a draft, CONFLICTING, checks FAILURE.
- GitHub blocked-by lists it as the open blocker of core #1419 (approved menus: home and New Game), #1451 (activity page), #1452 (build-order view), #1485 (fidelity ladder skip), #1521 (asset catalogue browse) and #1522 (asset previews). #1549 (tabletop filter) waits behind #1521. About 150 ticket-hours of hold in 28 h (estimate: 6 tickets × 27.8 h, less the hours #1520 also held two of them).

### Games #710, Blobs versus board framing (reconciler loop)

- Its PR merged; the ticket carries `needs-triage`.
- merged_ticket_reconciler tried `rework` → `done` 955 times from 11-28 12:49Z to 11-29 11:00Z, once a minute, each refused `{:operator_hold, "needs-triage"}`.
- Now: `agent:rework, agent:body-fix, agent:paused-decision`, held on a decision.

### Games #1134, Blobs face families (reconciler loop on a formatting rule)

- PR #1151 merged 11-28 19:22Z.
- merged_ticket_reconciler tried to hand the ticket to `human-review` 1,111 times (11-28 21:04Z → 11-29 19:08Z), each refused `stale_pr_body_evidence`: "Local tests command bullet must be exactly - `command` -> result". The PR is merged, so its body can no longer be the gate.
- Now: `agent:todo, agent:body-fix, agent:retrying`. It is the open blocker of games #1135 (build Kevin's picked face family).

### Games #1150, Blobs controller-only menus (cross-repo blocker)

- Blocked-by: core #1394 (OGM is the only controller layer), `agent:human-review` for 60 h. Its PR #1440 is a draft with green CI, MERGEABLE, CLEAN, opened 11-26 21:26Z.
- The games daemon logs "Dependency gate passed … blockers=[{"1394","human-review"}]", tries to start #1150 on the blocker's branch, cannot find `aiur/1394` in the games repo, and declines `optimistic_ref_unavailable` on every poll.

## Findings

### 1. States with no exit hold their dependents too

Measured:
- Of 15 core tickets declined `dependency` at 19:08Z (with 3 of 7 slots in use), 9 trace to a blocker nothing will move:

| Held ticket | Blocker | Blocker state |
|---|---|---|
| #1419, #1451, #1452, #1485, #1521, #1522 | #1449 shared component library | `agent:error` 27.8 h |
| #1415 retire the review page | #1396 outcome gate | `human-review` 62 h, no PR |
| #1530 bug reports by permission | #1408 tester bug triage | `human-review`, no PR |
| #1532 Gas percentages | #1414 Minerals/Gas usage | `pc:error` |
| #1409 phone performance gate | #340 device proof on Kevin's iPad | `agent:queued` only since 11-19, never released |
| #1519 rendered 3D packs | #1351 New Game form questions | `needs-triage` |
| #1549 tabletop filter | #1544 catalogue Adjust flow | `needs-triage` + `agent:parked` |

- `dependency` was 52 % of core's ready-but-undispatched time since 11-26 (755 ticket-h, first audit).
- At log end: `agent:error` core #1449 27.8 h and #1502 (Drive intake) 29.7 h; games #1107 (arena combat effects) 14.7 h and #657 42.6 h.

Root cause: aiur has state transitions but no state-age rules. `agent:error`, `needs-triage` and draft hand-offs only raise alerts; the dependency gate (`orchestrator/dispatcher/dependency_observation.ex`) declines the dependent every poll and never says "the blocker is dead". The alerts exist (`executor_takeover` 184 core, `draft_handoff` 73 core / 115 games, `human_review_without_pr` 108 / 109) and nobody acts on them.

Fix (aiur):
- A state-age table in config, checked by `ExecutorSweep` (`executor_sweep.ex`, 5-minute interval; checks live in `executor_sweep_checks.ex`): `error` older than 30 min → one automatic `rework` with the stop reason, then a blocking Executor Command; `human-review` with a draft PR older than 2 h → Executor Command naming the outside gate; `needs-triage` older than 1 h → Executor Command.
- Fan-out in every such alert and in the status line: "#1449 error 27 h, blocks 6". Rank dead blockers by how many tickets they hold.
- `dispatch_decline=dependency` should print the blocker's state and age.

Saving (estimate): most of the 755 core ticket-h per 3 days of dependency hold that sits behind a dead blocker; #1449 alone is ~150 ticket-h in 28 h.

### 2. Green draft PRs parked in human-review

Measured: four core PRs are draft, CI SUCCESS, MERGEABLE, CLEAN and untouched: #1440 (ticket #1394 controller layer, opened 11-26 21:26Z, ~70 h), #1443 (#1406 public rooms, ~66 h), #1484 (#1450 per-ticket chats, ~47 h), #1513 (#1348 Unity prefab import, ~33 h). About 216 PR-hours. #1394 holds games #1150; #1406 holds games #1025 (two-phone versus check), which holds core #1362 (site multiplayer section).

Root cause: `automerge.sh` skips drafts, and aiur treats a draft hand-off as "blocked outside the ticket" (`orchestrator/draft_alert_lifecycle.ex`, `ci_wait_draft_stall.ex`) with an alert as the only output. The core prompt tells workers to mark the PR ready with the post-deploy look listed, but a worker that keeps a draft is not sent back.

Fix (aiur): when a ticket enters `human-review` with a draft PR whose CI is green, raise one Executor Command with two options (mark ready and merge; rework with reason) instead of an advisory; re-raise on a state-age timer. Fix (executor-host, today): the hourly pass lists green drafts with `gh pr list --draft` and decides each.

Saving (estimate): 1–3 days on each such ticket and on its dependents; 4 tickets now.

### 3. The merged-ticket reconciler cannot close a held ticket, retries every minute, then gives up

Measured: 5,142 refused `done` writes in 47.6 h (816 core, 4,326 games) on 9 tickets: core #1110 (voice review slot work, 816 over 14 h); games #710 (955), #994 item library (807), #1044 VFX bake-off (663), #1006 fields fight (663), #881 plaque values (661), #1001 new assets in engine (577). Plus 1,259 refused `human-review` writes on games #1134 and #23. Each attempt reads the issue from GitHub.

Root cause:
- `orchestrator/merge_state_writer.ex:100-110` (`write_reconciler_transition/4`) always passes `refuse_labels: operator_hold_labels()` (`needs-triage`, `human:todo`, `agent:paused`, `agent:parked`; `:117-121`), including for the terminal `done`. The sibling path at `:18` already exempts terminal targets.
- No backoff: the reconciler runs on every poll (`orchestrator/merged_ticket_reconciler.ex:60-98`).
- After 24 h it ignores the merge for good (`:55`, `merged_ticket_reconciler/closed_repair.ex:8`), so the ticket stays in `ci-wait`, `rework` or `in-progress` with its work merged. This is the mechanism behind the first audit's largest sink (finished tickets kept active: ~5,000 games ticket-h, 1,108 agent turns).
- The PR-body evidence gate (`github/human_review_evidence.ex:24`, `:74`) is applied to a PR that has already merged.

Fix (aiur):
- Terminal writes ignore hold labels (one line at `merge_state_writer.ex:107`, mirroring `:18`), or write `done` and keep the hold label.
- Exponential backoff per ticket after a refusal; one alert carrying the refusing label instead of a retry per minute.
- Drop the 24 h cut-off for tickets whose only PRs are merged; keep it only for tickets reopened by a person.
- Skip the body-evidence and review-base gates when the PR is merged.

Saving (estimate): the bulk of the post-merge sink over time; about 2,600 refused writes a day now, each with an issue read.

### 4. `Refs #n` merges turn into `needs-triage`, and every creator-review round uses `Refs`

Measured: both daemons show `TRIAGE needs-triage >1h 19` (core oldest #861 at 289 h, games oldest #629 at 302 h). `needs-triage` blocks the reconciler (finding 3) and is one of the labels that parks a ticket for the planner (`build_queue/planner_policy.ex:220`).

Root cause: the Open-Games prompt requires `Refs #<ticket>` on every PR of a ticket with a creator review ("closes only when Kevin approves it"). aiur reads a merge that references but does not close a ticket as an anomaly: it adds `needs-triage` and moves the ticket to `human-review` (`orchestrator/merge_transition.ex:78-90`; marker name in `config/schema/agent.ex:242`). The OGM model is many merged rounds per ticket; aiur's model is one closing PR per ticket.

Fix: aiur gets a per-repo setting for "a `Refs` merge is a normal round": no marker, state goes to `human-review` with a "round N merged" note. Until then Open-Games can set `agent.non_closing_merge_marker` to a label that is not in the hold list (check first that nothing else reads the new label).

Not measured: how many of the 38 `needs-triage` tickets came from `Refs` merges and how many from other filers (the flake recorder and tester reports also use the label).

### 5. Core re-wakes every CI-waiting worker every 5 minutes

Measured: 156 of 170 `ci-wait` exits on core were the re-wake timer while CI was still running (last CI verdict `pending: check_runs_incomplete` 140, `required_checks_incomplete` 16). Only 14 were CI passing. Each re-wake is a full dispatch with a new session (alternating Codex and Claude on core #1552), 35–59 s of start-up, one `gh pr checks`, then `ci-wait` again; median 2.1 min of slot time. About 78 no-op dispatches a day and about 2.7 agent-hours a day. Core CI takes a median 25.7 min, so a PR gets 3–5 of them (core #1568: 7 sessions for one clean PR).

Root cause: `agent.ci_wait_rewake_minutes` defaults to 5 (`config/schema/agent.ex:239`; armed at `orchestrator/ci_lifecycle/wait_rewake.ex:27-41`). It is meant as a fallback "when no terminal event arrives", but it fires while the CI poller is healthy and still reporting pending. Core never set it; games set 120.

Fix: core `.aiur/config` → `agent.ci_wait_rewake_minutes: 45` (above CI p90 of 37.6 min). aiur: arm the re-wake only when the CI poller has had no fresh verdict for N polls, or re-arm from the last `pending` verdict instead of waking.

Saving: ~78 dispatches and ~2.7 agent-hours a day; tokens not measured. No lead-time change.

### 6. Games polls hosted CI that is switched off

Measured in 47.6 h: 13,039 CI verdicts `pending: ci_failed_rework_disabled` and 2,989 `stale_ci_evidence`; 77 `human-review` → `ci-wait` flips; 11 re-wakes after exactly 120 min in `ci-wait`. `aiur-main status` shows games tickets as `CI WAIT … ci_failed_rework_disabled` when they are really waiting for the host merge or for Kevin.

Root cause: games `.aiur/config` still has `merge_policy.ci: wait` with two work-arounds (`ci_failed_rework: false`, `ci_wait_rewake_minutes: 120`). The running build has the purpose-built mode `merge_policy.ci: external` (aiur #8098; `merge_policy.ex:13`, `orchestrator/ci_lifecycle/external_ci.ex`): check results never move the ticket or wake the agent, and a ready PR goes from `ci-wait` to `human-review`.

Fix (open-games config): `merge_policy.ci: external`, then drop the two work-arounds. Check one ticket end to end first, because host-steps reads ticket states.

Saving: the no-op wakes and about 8,000 CI verdict evaluations a day (how many are billed GitHub reads was not measured); `ci-wait` stops meaning three different things on games.

### 7. Restarts drop running work

Measured in 47.6 h: 19 core and 15 games restarts (first audit). 41 running claims released (core 30, games 11). A released core ticket had held `in-progress` a median 47 min (to `todo`) or 27 min (to `rework`) and then waited a median 25.6 min (n=11) or 8.1 min (n=7) for its next dispatch. Boot → first dispatch: median ~4 min, max 24.7 min; three runs lasted 30–71 min with no dispatch at all (core 11-28 08:27Z, games 08:35Z, core 19:56Z). `system.restart.handoff.fallback` 6 on core. Core #1552 waited 47 min in todo across two restarts.

Root cause: release swaps and config recoveries restart the daemon with workers live; hand-off adoption does not always hold (`orchestrator/startup_claim_reconciler.ex`); the released ticket re-queues behind boot, the 60 s grace and the next restart.

Fix: aiur makes worker adoption the tested path of `restart --keep-agents` and alerts when a boot releases any claim. Executor-host: one upgrade window a day unless a P0 needs the fix, never two restarts inside an hour.

Saving (estimate): ~50 ticket-hours per 48 h at this week's restart rate; ~1.2 h per affected ticket.

### 8. The label says `rework` while the worker is working

Measured: 83 core and 33 games writes of `in-progress` → `rework` by lifecycle_fence, a median 1.6 min after the dispatcher wrote `in-progress`. Core #1552 then worked 82 min under `agent:rework`.

Root cause: the fence restores its "authoritative state" until the queued rework reason is delivered (`orchestrator/lifecycle_fence.ex:380`), and it undoes the dispatcher's own claim write.

Effect: two extra GitHub writes per rework dispatch, and label-based numbers overstate waiting. The first audit's "rework, waiting for a turn" (24 % of a games ticket's pre-merge time) includes working time.

Fix (aiur): once the dispatcher has claimed the ticket for the worker that will receive the reason, `in-progress` is the authoritative state.

### 9. executor-sweep reports closed work

Measured at 19:08Z: core 61 findings, 54 of them P1 `unreviewed_pr`; 50 of those 54 belong to tickets already closed (for example PR #1489 for #1403 dictation fix, merged 11-27 22:45Z, listed as "waited 46 h 52 m for review", state `agent:unknown`). Games: 75 findings, 47 `unreviewed_pr`, 28 on closed tickets. The real items sit below them at priority 9–12: `error_ticket_open_pr` (core #1449, #1502), `rework_ticket_blocked`, `parked_ticket_closed_blocker` ×8 on games.

Root cause: the sweep's snapshot keeps PRs after they merge (`executor_sweep/snapshot_cache.ex`, `executor_sweep/approved_prs.ex`).

Fix (aiur): drop merged and closed PRs from the snapshot; rank by fan-out. This is the natural home for the state-age rules in finding 1.

### 10. Games tickets try to start on a core ticket's branch

Measured: 1,451 `optimistic_ref_unavailable` declines on games in 3 days across 9 tickets (912 on 11-29). Games #1150 → core #1394 and games #1025 → core #1406 are confirmed cross-repo blockers in `human-review`.

Root cause: `orchestrator/optimistic_dispatch.ex:45` → `optimistic_start.ex:44-52` needs the blocker's head on `aiur/<blocker id>` in this repo. A blocker from another repo can never satisfy that, so the gate passes and the start fails on every poll.

Fix (aiur): a blocker from another repo is a plain dependency (no optimistic start), with a decline that names it. For games tickets the real release point is the core bump that contains the blocker, not the blocker's PR.

Not checked: whether core's 821 declines of this kind (18 tickets) have the same cause.

### 11. Happy-path latency, itemised (small)

- Dispatch tick 60 s, widened to 300 s while idle; no webhooks on either repo (`webhooks.repos` is empty; the server binds 127.0.0.1).
- Dispatch → session: median 35–59 s on core, p90 152–232 s, max 660 s. The median ticket has 2–4 dispatches.
- CI verdict → state change: ≤ 60 s. CI red → rework worker: median 1.4 min.
- Green → merged: `automerge.sh` sleeps 180 s.

Total about 4–6 min per ticket at the median, 10–15 min at p90. Fix: webhooks for label, PR and check events (aiur supports them: `config/schema/webhooks.ex`) and a merge on the `ci.passed` event instead of a 3-minute loop. Saving: 3–5 min per ticket.

### 12. Smaller loops

- issue_sync "missing state label heal" failed 294 times on core with `invalid_expected_state` (core #1503 232 times in 3 h, once a minute).
- comment_wake tried to move at least 13 closed core tickets to `human-review` (42 attempts, `no_state_label_written`).
- `agent:body-fix` was added 65 times and removed 8 times on games; 23 open games tickets carry it now. Hand-off after a body-fix took a median 3.7 min (n=34). The rule text is not in the Open-Games prompt.
- `ci_lifecycle` human-review → rework on a red CI 21 min (median) after the agent handed off: 43 times on core. aiur's part works (rework worker in 1.4 min); the cost is CI attempts, covered in [14-core-ci.md](14-core-ci.md).

## Proposals, by owner

aiur (ticket → branch → PR → merge queue):

1. State-age rules with fan-out, run by ExecutorSweep: `error`, draft-in-`human-review`, `needs-triage`, declared blocker undecided. One auto-rework for `error`, then a blocking Executor Command. (`executor_sweep.ex`, `executor_sweep_checks.ex`, `agent_runner/turn_alerts.ex:166`)
2. Merged tickets always reach a terminal state: terminal writes ignore hold labels, backoff on refusal, no 24 h cut-off, no body-evidence gate on merged PRs. (`orchestrator/merge_state_writer.ex:100-121`, `orchestrator/merged_ticket_reconciler.ex:55`, `github/human_review_evidence.ex`)
3. `Refs` merge as a normal round, per repo. (`orchestrator/merge_transition.ex:78-90`)
4. CI-wait re-wake only when the poller is silent. (`orchestrator/ci_lifecycle/wait_rewake.ex:27-41`)
5. Cross-repo blockers are plain dependencies; declines name the blocker, its state and its age. (`orchestrator/optimistic_dispatch.ex:45`, `optimistic_start.ex`)
6. Restart keeps workers, and a boot that releases a claim alerts. (`orchestrator/startup_claim_reconciler.ex`)
7. lifecycle_fence stops undoing the dispatcher's claim. (`orchestrator/lifecycle_fence.ex:380`)
8. executor-sweep drops merged PRs. (`executor_sweep/snapshot_cache.ex`)
9. Event-driven merge on `ci.passed`; webhook transport.

core config: `agent.ci_wait_rewake_minutes: 45`.

open-games config: `merge_policy.ci: external`; add the PR-body "Local tests" template to `.aiur/prompt.md`.

executor-host, today: decide the four green drafts (#1440, #1443, #1484, #1513); rework or take over core #1449 and #1502; release or re-plan #340, #1351, #1544; one aiur upgrade window a day.

## Gaps

- Daemon logs cover 47.6 h only (11-27 19:34Z → 11-29 19:08Z); every count here is for that window and for a week with unusually many restarts.
- Token cost of the no-op re-wakes was not measured (no turn-level token export).
- The origin of each `needs-triage` label was not traced (it needs issue events; the GitHub budget was kept for blocker checks).
- Core's `optimistic_ref_unavailable` cause was not verified.
- `unauthorized` (30 core, 17 games) and `handoff_hold` (35 core) declines were counted but not traced; the first audit puts them at 15–21 ticket-h.
- The PC core daemon (`pc:*` labels) is outside these logs; core #1414 `pc:error` is visible only as a blocker.
- `merge_policy.ci: external` was read in source, not tried; its effect on host-steps is unknown.
- Rework dwell (core 100 h, games 80 h) could not be split into waiting and working because of finding 8.
- Savings are estimates from 2 days of logs scaled to a day or a week.

## Verification

2026-11-29, adversarial pass by a second reader, read-only. Re-derived from `17-transitions.csv`, the daemon logs, the alert files, `recent_merges.ndjson` of both daemons, aiur source at `~/.aiur/ogm-release-src` (191c6493d) and 7 GitHub GraphQL calls. `executor-sweep` was not re-run. Verdicts: confirmed, corrected (the wait is real, a number, cause or fix is wrong), refuted, unverifiable.

| # | Finding | Verdict |
|---|---|---|
| 1 | Dead blockers hold dependents | confirmed, saving overstated |
| 2 | Green draft PRs in human-review | corrected: 3 of the 4 say they are incomplete; merging is the wrong fix |
| 3 | Merged-ticket reconciler loop | corrected: counts right, cause and fix wrong; the fix as written would close tickets Kevin has not approved |
| 4 | `Refs` merges become `needs-triage` | refuted for the running build: it closes them instead |
| 5 | Core 5-minute CI re-wake | confirmed |
| 6 | Games polls switched-off CI | confirmed, one saving unsupported |
| 7 | Restarts drop running work | confirmed, cost understated |
| 8 | Label says `rework` while working | confirmed |
| 9 | executor-sweep lists closed work | unverifiable (not re-run); the example holds |
| 10 | Games tickets start on a core branch | confirmed with a corrected share |
| 11 | Happy-path latency is small | confirmed |

### 3 and 4 together: the reconciler treats every `Refs` round merge as a closing merge

This changes both findings, so it comes first.

- Every stored merge record since 11-27 has no PR body: `summary: null`, `title: null` on 79 of 79 games merges and 84 of 84 core merges (`~/.config/aiur/940a3884be/open-games/recent_merges.ndjson`, `~/.config/aiur/e110d74831/open-game-maker/recent_merges.ndjson`; source `github_events`). The body is read from the event payload (`recent_merge.ex:168`), which arrives without it.
- aiur #8168 ("Complete tickets after own-branch PR merges", 11-27 17:15Z) treats a merge from the ticket's own branch as closing when the body names no reference (`orchestrator/merged_ticket_reconciler.ex:331-333`). With an empty body, `Refs #n` is never seen, so every own-branch merge counts as closing.
- All seven merged PRs behind the refused writes say `Refs`, not `Closes` (GitHub `closingIssuesReferences` empty): games PR #1081 (`Refs #710`, versus board framing), #1108 (`Refs #994`, item library), #1054 (`Refs #1044`, VFX bake-off), #1078 (`Refs #881`, plaque values), #1139 (`Refs #1134`, face families), #1095 (`Refs #1094`), #1121 (`Refs #1117`).
- Where no hold label stood in the way, the reconciler closed the ticket about 2 minutes after its round merged: 18 games tickets in 47.6 h. Games #1094 (CPU readability) and #1117 (host Back button) closed 07:38Z on 11-29 after PRs merged 07:36Z; alert text "Merged PR #1095 closed ticket 1094; marked it done". Games #994 (item library) was closed 00:18Z on 11-29 and reopened by hand at 01:22Z; #1134 (face families) was closed 19:24:04Z on 11-28 and reopened 2 s later.
- So the 5,142 refused `done` writes are the hold labels stopping a wrong close, not a held ticket that should close. The Open-Games prompt requires `Refs` until Kevin approves (`.aiur/prompt.md` "Ship, then polish").

Corrections to finding 3:
- Counts confirmed exactly (816 core, 4,326 games, 1,111 + 148 refused `human-review`). Code lines confirmed (`merge_state_writer.ex:18`, `:100-121`, 24 h cut-off at `merged_ticket_reconciler.ex:54`).
- The fix "terminal writes ignore hold labels" must NOT ship alone: it would close #710, #881, #994, #1001, #1006 and #1044 mid-review. First fix: fetch the merged PR's body (or use GitHub's closing references) before deciding a merge is closing; treat an unknown body as non-closing.
- "One alert naming the label" is already built: `emit_failed_alert` raises `merged_pr_reconciliation_failed` once per distinct reason (`merged_ticket_reconciler.ex:427-452`). Backoff is still missing.
- Games #1134: the refused gate was on PR #1151, which is an OPEN draft on branch `aiur/1134-prototype`, not a merged PR. The merged one is #1139. "Body gate applied to a merged PR" is wrong; the gate ran on the ticket's remaining open PR.
- Core #1110 (review cards open the ticket's agent) is closed now; games #657 listed as `agent:error` 42.6 h has been closed since 11-28 01:14Z.
- The claimed saving ("bulk of the ~5,000 ticket-h post-merge sink") is unsupported. These tickets stay open by the `Refs` rule; the reconciler loop wastes writes but does not keep them open.

Corrections to finding 4:
- In 47.6 h aiur wrote zero `needs-triage` markers on either repo (no `add needs-triage` row in `17-transitions.csv`). The log line "PR merge carries no closing keyword … target=needs-triage" appears 184 times, but the ticket was then closed by the reconciler or refused.
- `needs-triage` on games #710 and #881 dates from 11-18 and 11-21, older builds. The origin of the 38 labels stays untraced.
- The proposed config stopgap (`non_closing_merge_marker`) would change nothing today. The real per-repo need is the reverse of what was written: stop closing on a `Refs` merge.

### 1. Dead blockers — confirmed

- All 13 blocked-by links and blocker states match GitHub at ~20:00Z: core #1449 (shared component library) is `agent:error` and is the open blocker of #1419, #1451, #1452, #1485, #1521, #1522. Log line 07:23:35 PST 11-28 confirmed. #1396, #1408, #1414 (`pc:error`), #340, #1351, #1544 as stated.
- Saving overstated: "up to ~750 ticket-h per 3 days" is all dependency hold, live blockers included. Only the #1449 part (~150 ticket-h, estimate) is measured.
- Fix weaker than stated for `error`: #1449 already went rework → hand-off in 3–7 min → CI red four times in 2.5 h, and its PR #1509 is CONFLICTING with failing checks. One more automatic rework repeats that loop; it needs a decision (rebase and continue, or split).
- "Nobody" is not fully true on games: `executor/host-steps.sh:90-121` and `:193-202` already move `agent:error`, idle human-review and parked `needs-triage` tickets. Core has no such loop.

### 2. Green drafts — corrected

- States confirmed (draft, SUCCESS, MERGEABLE, CLEAN). "Untouched 33–70 h" is wrong for PR #1440: last commit 11-29 00:05Z, 19 h before the check. Idle since last update: 19 h, 58 h, 43 h, 33 h (153 PR-h, not 216, which is age since opening).
- Three of the four PR bodies say the work is not done: #1443 (public rooms) "**Incomplete:** … This draft cannot satisfy the ticket"; #1484 (per-ticket chats) "does not satisfy the ticket's acceptance criteria"; #1513 (Unity prefab import) "**Incomplete:** the corrected real-building export was killed with exit 137". All four bodies carry `Closes #n`. "Mark ready and merge" would close three unfinished tickets.
- Real causes: #1440 (controller layer) and #1443 need changes in Open-Games, and the worker's GitHub guard refuses a cross-repo push (#1440 body); #1513's export was killed by the memory cap and by restarts. The draft is the worker saying "blocked outside the ticket", and nobody answered for 1–3 days.
- Fix that removes the wait: an Executor decision per ticket within the hour (file the Open-Games half as its own ticket and narrow the core PR; run #1513's export as a host step). The aiur Command on draft hand-off still helps.

### 5. CI re-wake — confirmed

- 156 `ci-wait → in-progress by ci_lifecycle` on core; default 5 at `config/schema/agent.ex:239`; core config has no override; games line 68 sets 120.
- Core #1568 (registration fix) log: wakes at 18:05:57 and 18:17:23 PST, each a new dispatch; session start took 2 min 42 s and 5 min 57 s. The written timeline omits the second wake.
- No lead-time effect, as stated. It does hold one of 5 core slots for ~2 min each time.

### 6. Games CI polling — confirmed, one number unsupported

- 13,142 `ci_failed_rework_disabled` verdicts and 2,989 `stale_ci_evidence` in the games logs. `merge_policy.ci: external` exists (`merge_policy.ex:13`, `orchestrator/ci_lifecycle/external_ci.ex`).
- `external` is read in two places only (`ci_lifecycle/outcome.ex:11`, `wait_rewake.ex:32`). The poller keeps polling, so "removes ~8,000 verdict evaluations a day" is unsupported; it removes the state flips and re-wakes.
- `host-steps.sh:36-41` keys its conflict check on `agent:ci-wait`. Under `external` a ready PR leaves `ci-wait` for `human-review`, so that check needs changing in the same step.

### 7. Restarts — confirmed, and larger than stated

- 41 released claims confirmed (core 21 to todo + 9 to rework, games 4 + 7), plus 4 sent to human-review that were not counted. 15 of 29 boots released at least one.
- Released → next dispatch, my method (next successful dispatcher write): core todo n=19 median 38 min (stated 25.6, n=11), core rework n=9 median 31 min (stated 8.1), games rework n=6 median 69 min. 5 were not re-dispatched inside the window.
- New measurement: a `rework` that is dispatched inside the same daemon run starts fast (core after CI red: n=58, median 0.8 min; games after an Executor rework: n=61, median 0.1 min). When a restart falls between the `rework` write and the dispatch, the median is 42–360 min. 72 of 225 rework dispatches straddled a restart and hold about 262 of 322 h of all rework dwell (81 %). Estimate: some of those tickets were also paused or held; the cause after boot was not traced.
- The fix "one upgrade window a day" conflicts with the standing rule to run aiur at latest main every audit; it needs Kevin's call.

### 8. Fence label flip — confirmed

Core 88 and games 37 successful `in-progress → rework` writes by `lifecycle_fence` (stated 83 and 33). Core #1552 (fonts filter) lines at 15:11:15, 15:12:13 and 16:34:47 PST confirmed. Code at `orchestrator/lifecycle_fence.ex:367-384`.

### 9. executor-sweep — unverifiable

Not re-run. PR #1489 (dictation fix) is merged 11-27 22:45:30Z, as stated. The source has a merged-PR guard in `executor_sweep/approved_prs.ex:29-38` but the `unreviewed_prs` check (`executor_sweep_checks.ex:70`) was not read end to end.

### 10. Cross-repo optimistic start — confirmed

- 1,479 declines by now, 9 tickets. Six of the nine have a core blocker: games #1150 (914), #16 (156), #1102 (148), #1025 (81), #962 (69), #663 (4) = 1,372 (93 %). #9, #44 and #1135 have same-repo blockers.
- Code is `optimistic_start.ex:40-52` at the library root. The check also needs the blocker's branch to be named for the blocker's id, so custom branch names (`aiur/1134-prototype`, `aiur/994-full-item-audit`) fail it too.
- Five of the nine carry `agent:paused` + `hold:after-monday` and are still selected and declined every poll.

### 11. Happy path — confirmed

todo → dispatch in the same run: n=32, median 0.9 min, p90 6.4. Across a restart: n=7, median 98 min (stated 90). Core #1568 ledger row matches (2.84 h; merged → prod 70 min is the largest slice and belongs to [20-merge-to-live.md](20-merge-to-live.md)).

### Waits this lens missed

1. **Tickets closed after their first `Refs` round.** 18 games tickets closed by the reconciler in 47.6 h; later rounds and Kevin's verdicts land on a closed ticket (`comment_wake Closed → human-review` failed 44 times on core, 3 on games). Layer: aiur. Not measured: how many of the 18 Kevin had approved.
2. **Tickets that span both repos have no path.** A core worker cannot push to Open-Games, so it parks an incomplete draft (#1440, #1443), and the games tickets behind it (#1150, #16, #962, #1025, then core #1362) wait. Layer: planning (two tickets, one per repo, at filing) and aiur.
3. **Rework that straddles a restart waits hours** (finding 7 above): the largest measured aiur-side wait in this window.
4. **The PC lane is outside every measurement.** Six open core tickets carry `pc:*` states (#1414 usage charging `pc:error`, #1334 bug-report capture `pc:rework`, #1351 `pc:queued`, #1282, #1361 and #960 `pc:human-review`). No NUC log or sweep covers them. Not measured: whether the PC daemon is running.
5. **A ticket with no state label is invisible.** Core #1503 (preprocess 19 free packs) is open with only `priority:3`; issue_sync failed to heal it 232 times and nothing dispatches it.
6. **Hand-off before CI ends.** Core workers set `human-review` and CI turned red a median 21 min later (n=43), on top of 28 from `ci-wait`. Each costs a rework dispatch and another CI run; see [14-core-ci.md](14-core-ci.md).
7. **Dispatch → session start-up repeats per round.** Core #1568 paid 2 min, 2.7 min and 6 min on its three dispatches (10.7 min in a 101-min filed → merged run). What runs in that gap (hooks, install, backend boot) was not split.

Not checked: token cost of re-wakes, `unauthorized` and `handoff_hold` declines, whether aiur main after 191c6493d already changes any of this (the local `origin/main` ref is older than the running build).
