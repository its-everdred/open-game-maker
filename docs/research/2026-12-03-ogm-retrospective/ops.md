# Operations retrospective: the Executor, the aiur fleet, the host pipeline, deploys and the review loop

Lane: operations. Period: 2026-10-30 (first hourly log) to 2026-12-03 00:15Z. Siblings: `core.md` (core code and
tracker), `games.md` (games and the publish pipeline).

## Sources and method

- **Hourly logs:** `docs/meta/**` (450 files). There are no logs for 11-03 → 11-07 or 11-10, and only 4 on each of 11-21 and 11-28.
  I skimmed every heading and read a spread across dates. I read 11-29 → 12-03 in full, because the two earlier studies stop at 11-29.
- **Earlier studies, used for counts and hours:**
  - `docs/research/2026-11-29-ops-root-causes/` (`README.md`, `01-incidents.md`): the incident table for 11-01 → 11-29, ten failure
    classes F1–F10, and 52 CLAUDE.md rules that encode workarounds;
  - `docs/research/2026-11-29-cycle-time/02-where-time-goes.md`: ticket-hours by state for 11-15 → 11-29, from labels, PRs and daemon logs;
  - `docs/research/2026-11-20-review-loop/timeline.md`: the first measurement of the review loop.
  This document doesn't recount their numbers. It cites them, groups them by theme, and adds what happened after 11-29.
- **Project rules:** `CLAUDE.md` and its git history (157 commits).
- **The rest:** `docs/layers.md`, `.claude/skills/gm/SKILL.md`, the Executor folder (`~/.aiur/repo/its-everdred/open-game-maker-2000/executor/`, written below as
  `executor/`), `~/.local/bin/ogm-*` and the `ogm-*` systemd user units.
- **Units:** hours are lower bounds taken from times in the logs. Ticket-h means hours summed over tickets. Fleet-h means wall hours when a whole
  fleet stood still. Themes overlap, so don't add their costs together.

### Scale of the operation (2026-12-02/03)

| Thing | Count |
|---|---|
| Executor scripts (`executor/*.sh`, `*.py`, `*.mjs`) | 56, ~2,300 lines; **not in git** (only `prod-freshness.py` reached core main, under `ops/executor/meta/`) |
| Hand backups next to them (`*.bak*`) | 110 (`host-steps.sh` alone ~45 copies; 11-29 counted 134 before some were removed) |
| Logs in the same folder | 962 (610 per-PR `og-merge-*.log`, 88 batch logs, 73 aiur release-build logs) |
| `~/.local/bin/ogm-*` helpers | 11 |
| `ogm-*` systemd user units / timers / slices | 45 files: 13 timers, 2 slices, 1 target, plus drop-ins |
| One-off waiter jobs in `~/.local/state/ogm/jobs/` | 16 (e.g. "publish after PR N merges") |
| Health and metric scripts (`scripts/meta/`) | 6, on the `research` branch, not main |
| `.aiur/config` hand backups | 82 core + 78 Open-Games (each is one live config edit, mostly cap changes) |
| aiur release builds on this host | 73 in about 5 weeks |
| Project `CLAUDE.md` | 917 B (10-30) → 40,919 B (12-02), 95 lines, 90 dated incident references |
| `executor/handoff.md` | 44.8 KB, 238 lines, header still dated 2026-11-09 |
| Auto-memory entries for this project | ~150 |
| Review-relay agent successors | 71 by 12-03 (s46 on 11-29) |

---

## Themes

Each theme lists what happened, how often, the cost, the fixes tried, the root cause in one line, and what a rewrite should do.

### 1. Stale code running

**What happened**
- 11-09: the app API was down 5 h. `tsc -b` left a renamed file's old `.js` in `dist/`, and the API loads every route file there. The log said
  "DOWN after restart" ten times and no check read it. (CLAUDE.md; `01-incidents.md` F1)
- 11-11 → 11-14: `auto-update.sh` ran 11-11 code for 3 days. Edits were `mv`-ed in while the loop kept its old copy. (CLAUDE.md)
- 11-20 → 11-27: aiur ran a pin branch built from unmerged PRs. It drifted 78 commits off main for 17 days, so fixes merged on main stopped
  applying. ("Only aiur main runs here", CLAUDE.md 11-27; `01-incidents.md` F1)
- 11-21: Goblin Cellar's main from 11-13 was never published, 8 days stale on prod. 11-29: `~/ogm-stack` ran ec458738 while the publish fixes
  (#1573, #1585) sat merged on core, so publishing stayed blocked. 12-03 00:15Z: the Goblin Cellar fix (#1835) was merged and waiting
  for the next stack deploy. (`docs/meta/2026-12-03/0015.md`)

**Frequency:** 18 incidents from 11-09 to 11-29, and it continued after (12-01: the aiur build ran without fix #8405; 12-03: a fix
waited on a stack deploy).

**Cost:** ~45 h of blocked or broken flow. On top: one game 8 days stale on prod, the auto-update loop 3 days on old code, and aiur
17 days off main.

**Fixes tried**
- Rules: kill by pid and relaunch; never edit in place, `mv` over.
- Self re-exec at the loop boundary. One loop could run for hours, so edits stayed unapplied for 4.5 h on 11-23.
- Pins to get aiur fixes early. These made things worse.
- Shims: `gm-latest-shim.sh`, a stable `claude` shim, and skill copies in `.aiur/hooks`.
- `prune-stale-dist.sh`, then a SAFE-sha gate for aiur swaps (11-29).

Every fix closed one copy. The class kept recurring.

**Root cause:** code runs from at least seven live copies, each with its own update path, and nothing compares the running sha
with main:
- the Executor scripts;
- the stack;
- the core vendored into Open-Games;
- the aiur release;
- global CLI binaries;
- each worker's `gm`;
- host indexes and builds.

**Rewrite:**
- Each service reports the sha it runs to one place.
- A reconciler alarms when a running sha lags main past a deadline, and redeploys.
- Build artifacts are immutable and content-addressed, so a stale `dist/` can't exist.
- No vendored copy of core inside the games repo; games pin a published version.
- No live-edited scripts.

### 2. Hung, leaked and self-killing processes

**What happened**
- 11-02: a waiter matched the line after a marker (`grep -A1`). A stray log line came between them, and a render chain stalled 90 min.
- 11-09, 11-13, 11-19/20, 11-28: `pgrep -f` / `pkill -f` matched the calling shell:
  - a retry waited on itself overnight;
  - a shell killed itself;
  - a self-match faked a duplicate daemon.

  CLAUDE.md says it "recurred three times on 2026-11-19/20 despite this rule". A `procs.sh` helper followed, and the self-match
  still happened on 11-28.
- 11-20: a watchdog wrapped `aiur-main restart` in `timeout 300`. A stalled daemon needs ~4 min to stop, so the timeout killed
  the restart and left the daemon down twice. 11-28: a different script had the same timeout shape.
- 11-24 → 11-27: an orphan `vite preview` held a capture port for 3 days, and 59 captures failed. 11-29: an orphan `http.server` was
  found after 19 h. (`01-incidents.md` F2)

**Frequency:** 19 incident rows in four weeks. Several patterns repeated 3–5 times.

**Cost:** ~25 h of blocked merging, publishing or intake, plus 3 days of failed captures.

**Fixes tried**
- Prose rules: match terminal markers, wait on a pid, bind to 127.0.0.1.
- Per-script flocks.
- Timeouts added and removed by guess: 300 s killed restarts, 1,700 s killed working deploys, now 900 s.
- systemd units with `KillMode=process`.

Only the systemd move (11-22) closed its case for good.

**Root cause:** the job system is bash loops that coordinate through log tails, lock files, done-key files and `pgrep`. No owner
holds a job by its pid and handle, no job has a measured deadline, and nothing reaps a job when its parent dies.

**Rewrite:**
- A typed job runner with leases, owner pids, measured per-job deadlines, structured exit status and a reaper.
- Nothing ever waits on a log grep.
- One supervisor per long-running process.
- Ports allocated by the runner, not by convention.

### 3. Workers on finished, merged or blocked tickets (ticket state drift)

**What happened**
- 11-11 → 11-13: drafts couldn't enter human-review. Loopers held 3 of 4 slots for hours, at 12 redispatches an hour.
- 11-16: #541's PR merged at 01:31Z, and the ticket sat in ci-wait for 6.5 h.
- 11-24: core #1013, #1210 and #1215 sat in ci-wait for 1–3 days after their Refs PRs merged. Games PRs red since 11-21 were never
  sent back. (`01-incidents.md` F3)
- 11-27: 12 tickets were stuck in human-review after merge. 11-29: OG #1107 had 21 no-op and orphan events.
- 12-01 06:35Z: a browser-test fixture expired at 00:00Z, and every PR went rework → `agent:error` → sat, because aiur doesn't retry
  errors. Six tickets were stuck for up to 34 h. The fix was already on main at 04:20Z, and nobody re-ran the PRs.
  (`docs/meta/2026-12-01/0615.md`)

**Frequency:**
- Orphaned claims after every daemon restart, on 8+ dates.
- ci-wait with nothing to do, on 6+ dates.
- 52 orphan-claim releases and 40 retries exhausted (11-26 → 11-29).

**Cost:** the cycle-time study measured roughly ten times the earlier estimate:
- **~5,000 ticket-h on games and ~740 on core after the final merge**, including 1,108 agent turns on 76 games tickets
  (29 % of all games in-progress time);
- ~1,000 ticket-h hung, orphaned or errored;
- ~30 fleet-h with the fleet idle or falsely occupied.

(`02-where-time-goes.md` §1, §8)

**Fixes tried**
- aiur fixed one transition at a time: #7407, #7970/#7972, #8016/#8017, #8027, #8066, #8114, #8268. aiur #8114 itself notes that
  earlier fixes closed and the behaviour came back.
- Our side added sweepers, host-steps checks, `fresh-thread.sh`, and per-audit relabel rules (CLAUDE.md "each audit, recover any
  `claim_released`").
- `ticket-ledger.py` (12-01) now prints the dispatch skip reasons.

**Root cause:** a ticket's state is a label set by past events, not recomputed from facts (PR merged, issue closed, blocker open).
States that take no turn (ci-wait, human-review, paused, error) are never looked at again.

**Rewrite:**
- Derive ticket state on every pass from the tracker and git facts; labels are a view of that state, not the state itself.
- A ticket whose PR merged releases its slot.
- Every waiting state has an age alarm and an owner.
- Transient failures (CI infra, an expired fixture) retry automatically once main is green.

### 4. Lost context: compactions, login switches, interrupts, session-bound duties

**What happened**
- 11-02 → 11-08: the hourly listener died at a compaction and stayed dead for 6 days. That alone is 144 h with no audit.
- 11-24 → 11-25: a login switch killed every agent and shell, and the new login couldn't read the review page. About 28 h with no picks relayed.
- 11-28 06:00 → 11-29 02:20: the listener died again. 20 h with no pass, and a day-long review drought went unseen until Kevin asked
  "why is there nothing to review all day?". (CLAUDE.md; `01-incidents.md` F4)
- 12-02: an interrupt killed the relay, the canvas merge and a skill split. Forks return after 52 s because they have no long-wait loop,
  so "lane agents until 15:00Z" must be re-spawned every hour. (`docs/meta/2026-12-02/0615.md`)

**Frequency:**
- 52 compactions in two weeks.
- The listener died 6+ times.
- Relay agent successors went from s46 (11-29) to s71 (12-03).
- Unsent tmux briefs 5 times.
- Interrupts killed agents on 4+ dates.

**Cost:**
- ~190 h with no hourly audit.
- ~60 h of picks, verdicts and briefs undelivered (to 11-29).
- Hourly coverage overall: 450 logs over ~820 h, about 55 %.

**Fixes tried**
- "Re-arm after every compaction" (prose; forgotten 4 times).
- A reminder line (ignored).
- A relay agent (itself bound to the session).
- `MI_ALWAYS=1`.
- `ogm-meta-pass.timer`. It survives the session but still types the pass into the session, so a busy session skips it (11-29 05:15).
- `ogm-review-relay.service`. Now active: the relay *loop* runs under systemd, while its judgment cycles are still agents.
- `ogm-health-audit.timer`, which writes META-STALE and REVIEW-DROUGHT lines.

**Root cause:** always-on duties were built as background shells or subagents of one chat session that compacts ~4×/day, switches
logins, hits usage limits and gets interrupted. The procedure to re-arm them lives in the context that was just lost.

**Rewrite:**
- Every always-on duty is a supervised service with its state on disk.
- A model is called only for a bounded judgment, with inputs passed in. It is never a long-lived poller.
- The chat session is a client of the system, not its host.
- Handoff is generated from live state, not appended prose.

### 5. Gates, holds and fences that stall the fleet

**What happened**
- 11-16: the Blobs fleet sat at 0/10 for ~9 h, gated on 7 blocking Commands to Kevin. Rule since: picks are non-blocking.
- 11-26: aiur queues defaulted to start-on `pr_merged` (fully serial). Members were held forever on `blockers_not_observed`, and the
  games fleet sat at 0/4.
- 12-01 12:15 → 14:15Z: a new aiur `DesignGate` (#8325/#8331) skipped every `role:ui` ticket without a `Design:` line and the
  `design:approved` label. Four priority-1 UI asks sat 6 h. Two passes read the STUCK lines as capacity and paused other work.
  It recurred 12-02 22:15Z: #1700 sat 603 min on `design_required`. (`docs/meta/2026-12-01/1415.md`, `2026-12-02/2215.md`)
- 12-01 22:15Z → 12-02: core dispatch declined Kevin's tickets as `:unauthorized` after an aiur swap. The cause was a broker budget,
  aiur #8458. `hold:ssd-move` kept the 69 GB audio intake (#1734) at priority 4 for a day. (`docs/meta/2026-12-01/2215.md`, `2026-12-02/1415.md`)
- Others:
  - the mock broker refused UI screenshots, and #1578 looped no-op;
  - `hold:after-monday` on all Dusk Helm tickets;
  - an epic kept open for a parity step blocked six dependents (`docs/meta/2026-11-30/0915.md`).

**Frequency:**
- Dependency holds explain 52 % of core's and 31 % of games' todo time.
- `optimistic_ref_unavailable` is the most frequent decline by count (core 815, games 1,406).
- 22 declared blockers: none confirmed, 2 dismissed.
- New gate types kept arriving with aiur upgrades (DesignGate, the unauthorized broker, queue start-on).

**Cost:**
- Ready but not dispatched: core 2,536 ticket-h, games 2,046.
- Core sat at **zero workers with ready work for 69.6 fleet-h**.
- Parked with no expiry: core 4,200 ticket-h (median parked episode 63 h).

(`02-where-time-goes.md` §2, §4)

**Fixes tried**
- Remove each hold by hand when found.
- `file-ticket.sh` adds the design line.
- `ticket-ledger.py` prints skip reasons.
- A gm skill line per gate type.
- Ask aiur for alerts on gate-held tickets.

**Root cause:** gates are added as silent skip reasons. No gate has an owner, an expiry or an alert, and the Executor learns that a
gate exists only by noticing that a ready ticket is not moving.

**Rewrite:**
- Every gate is a declared, named policy with an owner.
- Gates surface as first-class "blocked by X since T" in one queue view.
- Every hold carries an expiry and a re-check.
- Any ready ticket undispatched for N minutes raises an alert naming the gate.

### 6. Merge, CI and publish pipeline contention

**What happened**
- 11-15: the core bump got stuck for 2+ h, twice. The `commit && push && og-merge` chain stopped when the commit was a no-op.
- 11-23: the serial merge queue took 45–75 min per PR, because each og-merge rebuilt the assets. Moving to `og-batch.sh` (batch +
  bisect) helped, but the first batch merged only one PR, because a bump mid-batch voided the set.
- 11-23 → 11-24: the core bump failed on every run for 6 h, because `/tmp` was full. Two runners ran og-merge on the same PR in
  parallel, and a duplicate truncated a log into a false P0.
- 11-29 23:15Z: one core bump held the games merge lock for 3 h. It republished every game serially (~35 min for one game on hold),
  and each core merge queued another bump. (`docs/meta/2026-11-29/2315.md`)
- 12-01: the core browser-test job timed out at 45 min on most PRs (10 of 12 runs cancelled). Together with an `edited` trigger, this left `required` red on every core PR. (`docs/meta/2026-12-01/2215.md`)

**Frequency:** daily. Merge-lock stalls on 11-19, 11-23 (×2), 11-24, 11-29 and 12-03 (an aiur swap deferred twice behind
og-local-ci).

**Cost:**
- In the review loop, stage S4 (delivery) had a median of 103 min for days, from the serial merge queue.
- Blobs publish failed 30 times and Dusk Helm 27 times during the 11-28/29 outage.
- RestoreBound shows 46 failed publishes, most of them deliberate skips, before a rights-gate path bug was found (12-02).

**Fixes tried**
- Batch merging with bisect.
- Per-game CI (11-20).
- Bump deferral while the lock is held.
- Retry publishes only on dropped connections.
- Publish every game a PR touched (after deletion-only PRs and shared-path PRs published nothing).
- Flaky-spec quarantine.

**Root cause:**
- One shared checkout and one lock serialize merge, bump, CI and publish for every game.
- Hosted CI is off for games, so local CI runs on the same loaded host.
- The core → games promotion is an edge-triggered chain of PRs.

**Rewrite:**
- Games pin core by version, so no bump PRs.
- Each game builds and publishes independently from a sha, in its own sandbox, with no shared checkout.
- A real merge queue (aiur's or the forge's) with per-game lanes.
- CI capacity sized apart from the agent host.
- Test fixtures carry no wall-clock expiry.

### 7. Host load and memory

**What happened**
- 11-20: load 100–140, swap full, dispatch stalled 5 times in a day.
- 11-25: two Unreal and two Unity editors plus 6 GB of RAM-backed `/tmp` froze the NUC for 13 min and took down the game server while a
  player was on it.
- 11-27/28: one worker's software-rendered Chromium drove load to 105. Core workers' headless Blender jobs drove load to 110–129.
- 12-02/03: load 79–87 for 6 h. That caused an ffmpeg 120 s kill in a publish, a play-gate re-check dropping a passing link, a test
  timeout, and a health audit over 400 s. (`docs/meta/2026-12-03/0015.md`)

**Frequency:** "load NN" appears in 62 hourly logs. There were 10+ saturation episodes, two OOMs, and `/tmp` filled 3 times.

**Cost:**
- RPC timeouts left state unreadable (11-25, 1 h).
- Relays failed (11-21).
- The game server went down once.
- Caps were edited by hand ~160 times (config backups). The cycle-time study found the fleet used only 29 % (core) and 53 % (games) of
  its slot-hours, so most cap edits moved a ceiling it rarely reached.

**Fixes tried**
- `ogm-heavy.slice`, `ogm-games.slice`, and CPUQuota per scope, each added after an incident (games 800 % on 11-27, core 600 % on 11-28).
- A 4 GB scope for WebKit checks after one grew to 21 GB.
- The one-heavy-editor rule (prose).

**Root cause:**
- One host carries two daemons, up to 14 workers, local CI, renders, intake and a public game server.
- Scheduling counts slots, not the resources a job needs.

**Rewrite:**
- Resource-aware scheduling: jobs declare CPU, memory and GPU class, and the scheduler admits them against a budget.
- Heavy work goes to separate machines or queues.
- Production services that players use never share a cgroup budget with the build fleet.
- Load-sensitive timeouts are measured, not guessed.

### 8. Deploy caps

**What happened**
- 11-01 → 11-26: the Netlify policy changed at least three times: auto-deploy, then "don't waste credits until the morning deploy",
  then hourly with quiet hours. Memory and hourly logs record each correction.
- 11-26: the shared Netlify account's guard refused a deploy at an estimated 1,766 of 1,000 credits.
- 11-29: an urgent iOS audio diagnostic waited ~70 min for the hourly slot, which a routine deploy had taken. That led to "an urgent
  fix takes the slot".
- 11-30: a demo flag merged at 11:05Z had to wait for quiet hours to end at 13:00Z.

**Frequency:** ~15 logs mention caps or deferrals. Each app or site fix that lands in the evening (Pacific) waits up to 6 h.

**Cost:** hours per urgent app fix, plus a credit overrun. Game publishes went to the self-hosted games host, which has no cap (11-26).

**Root cause:** the app and the site deploy to a metered third-party host, and a hand-coded quiet-hours script holds them.

**Rewrite:**
- Self-host the app the way games already are, or deploy static assets by content hash so each deploy costs nothing.
- Keep any cap as a policy in the deploy service with a priority lane, not in shell scripts and memory.

### 9. Review-loop latency and unrelayed picks

**What happened**
- 11-20: the first measurement gave a median 59 min, worst 132 min, with 91 % of the loop waiting. Workers raised **274 Commands on three
  tickets and Kevin judged 9**. (`2026-11-20-review-loop/timeline.md`)
- 11-18: 12 picks sat unrelayed ~4 h, because a rule still named a retired page. 11-22: verdicts went as comments to a closed ticket and sat unread 13 h.
- 11-24 → 11-25: a cross-account share cut the Executor off the page for ~28 h.
- 11-29 → 12-02: 24 h medians ranged from 107 to 216 min, with the worst at 581–988 min. REVIEW-DROUGHT fired in 14 logs. Executor
  questions sat blocking 86–124 min because no lane owned them (12-02 14:15Z).

**Frequency:** measured in every pass since 11-20. The 24 h median never reached the 15 min target.

**Cost:**
- Verdict → next round visible: **median 329 min**, about 20× the target.
- Each extra round costs ~5.5 h.
- 181 of 382 creator-facing Commands never reached the page (115 re-raised in a loop by one worker).
- 29 blocking engineering questions went to Kevin instead of the Executor (280 ticket-h).
- Card → Kevin's pick, by contrast: median 11 min.

(`02-where-time-goes.md` §5, §6)

**Fixes tried**
- A relay agent polling every 60 s, then a 5-second systemd loop.
- `decide.sh` (comment + rework), because tickets in review take no turn.
- Picks made non-blocking.
- A card for every round.
- A metric script.
- The relay sweeping open Commands every 10 min (12-02).

Relay time is now 1–4 min. The worker stage and "round → page" remain slow.

**Root cause:**
- Review lives outside the product, on an artifact page relayed by an agent.
- A verdict reaches the worker only if the ticket happens to take a turn.
- Workers generate more rounds than Kevin can judge.

**Rewrite:**
- Review is in the app. A verdict is an event that starts the worker's next turn directly.
- Rounds are rate-limited per ticket, and only the newest is shown.
- Engineering questions are routed away from the creator by type.
- Every pick is acknowledged on screen when the worker receives it.

### 10. Prod not fresh, and checks that pass while the real path is broken

**What happened**
- 11-06 → 11-18: two-way voice merged and never ran, because CI skipped its service. New Game failed on prod for 12 days unnoticed.
- 11-22 → 11-23: in-app play was broken on prod ~26 h. Kevin found it by screenshot, and called it the "3rd time in 2 days" on 11-24.
- 11-23 → 11-25: `qa-game-play` failed 19 times over 2 days into a file nobody read. 471 unread alert lines were found on 11-27. A notifier
  logged 10,131 errors.
- 11-28 → 11-29: prod served no game for ~27 h. The licence check was dead code. 12-02: the prod game-health timers had never been
  installed (last run 11-30). A card Play link passed the existence check but didn't boot for Kevin (#1249).
  (`docs/meta/2026-12-02/1415.md`)

**Frequency:** 13 stuck periods and 9 "check passes, path broken" cases to 11-29, and at least 3 more since.

**Cost:** ~120 h of fleet- or prod-level outage between 11-20 and 11-29 alone (overlapping). Repeated loss of the creator's trust
("second time I called it fixed on local proof").

**Fixes tried**
- `prod-freshness.py`, post-deploy QA hooks, and a WebKit boot check.
- "Merged is not shipped" (prose).
- The QA account given membership and play invites.
- `host-pipeline-health.sh` writing an inbox.

Each check was added after its outage.

**Root cause:**
- "Done" meant merged or published, not "the creator's path works on his device".
- Alerts went to files with no reader and no deadline.

**Rewrite:**
- Acceptance is a scripted real-path check per feature, on the real device class and account.
- A deploy isn't done until it passes.
- Alerts are pushed, deduplicated and aged, and silence itself alerts (a dead-man's switch).

### 11. Tooling sprawl

**What happened**
- 56 Executor scripts and 110 hand backups, outside git and without tests or review. Two copies of the same publish retry drifted apart,
  and one did the opposite of its own comment (11-29).
- 45 systemd unit files and 13 timers were added one incident at a time. Two units now report `not-found`, and some timers were never
  installed (the QA health timers, 12-02).
- Single-use waiters (`publish-after-1570.sh`, `restorebound-publish-after-1775.sh`, `gc-publish-after-fix2.sh`) and dated logs
  (`og-publish-goblin-cellar-hs19.log`, `-reboot`, `-p0`) record each hand intervention.
- The metric and health scripts run from the `research` branch, so workers can't change them through PRs.

**Frequency:** `host-steps.sh` was edited ~45 times in 12 days.

**Cost:**
- Every theme above recurs through this glue.
- The 11-29 plan estimated ~75 % of it (~1,700 → ~450 lines) could go once its features move to the right layer.
- Tier 1 item 1 ("executor into git") was still not done on 12-03.

**Root cause:**
- Glue grew because each fix was the fastest local patch.
- Kevin's 11-29 rule ("no one-off executor scripts; fleet management belongs to aiur") came after most of it existed.

**Rewrite:**
- No host glue outside a repo.
- Operations code is part of the product (versioned, tested, deployed like any service).
- Generic fleet features go upstream to the orchestrator.
- One-off interventions are commands in a CLI with an audit log, not new files.

### 12. Rule and context bloat

**What happened**
- The project `CLAUDE.md` grew from 917 B (10-30) to 40,919 B (12-02). That is ~1.2 KB a day, over 157 commits, with 11 on 11-25 alone.
- It holds 90 dated incident references. 52 of its rules encode a hand workaround, ~30 of them for aiur or glue defects. Three were found stale
  or contradictory on 11-29 (`01-incidents.md` §3).
- On top of it:
  - the `/gm` skill (17 KB);
  - `docs/layers.md` (12 KB);
  - ~150 memory entries;
  - a 45 KB append-only handoff still headed 11-09;
  - every hourly pass persisting "lessons" into the same files.
- Rules still failed:
  - `pgrep -f` recurred after its rule;
  - the re-arm rule was forgotten 4 times;
  - the 12-01 Command mis-answer came from a regex, despite the "read Commands plainly" guidance that followed.
- The 11-26 request audit found 5 creator requests that lived only as rules, plus preferences that were broadcast as comments rather than
  enforced. (`docs/meta/2026-11-26-request-audit/`)

**Frequency:** continuous. Almost every hourly log has a "Changes made" line that edits CLAUDE.md, memory or a skill.

**Cost:**
- Context spent on every session start and every compaction.
- Rules that conflict with newer ones.
- Workers can't see Executor memory (12-01: a worker asked where a preference record was; it lived only in memory).

**Root cause:** each incident was fixed by teaching an agent, not by changing a mechanism, and nothing retires a rule when its
mechanism lands.

**Rewrite:**
- Rules are enforced by code (checks, gates with owners, a preferences registry that tests read).
- Agent context holds intent and taste, not recovery procedures.
- Each rule links to the mechanism that will retire it, and a lint fails on rules older than their fix.

### 13. Model quotas and budgets (smaller theme)

**What happened**
- 11-01: the Executor's own login hit its 5-hour limit; nothing ran for ~2 h.
- 11-21: Codex at 97 % went unnoticed.
- 11-23 → 11-25: every model backend was limited for ~42 h.
- 12-02: Codex burned 21 % in 9.5 h. A stale summary had been reported as "at its floor all night".
- After Codex resets, a stale usage meter needed a six-step manual chain.

**Frequency:** 9 episodes to 11-29, and more since.

**Cost:**
- ~42 h of external outage.
- Three review loops sat ~1,400 min.

**Root cause:** quota was read by hand during audits, and the meter fails closed and silently.

**Rewrite:**
- Quota is a scheduler input with burn-rate forecasts and alerts.
- Work routes across providers and logins automatically.

---

## Top 10 by cost

Ranked by measured or estimated loss. Ticket-h are summed across tickets; fleet-h and prod-h are wall time.

| # | Pattern | Cost (lower bound) | Main source |
|---|---|---|---|
| 1 | Finished tickets kept active (theme 3) | ~5,700 ticket-h after the final merge; 1,108 + 77 wasted agent turns | `02-where-time-goes.md` §1 |
| 2 | Holds, parks and gates with no expiry or alert (theme 5) | ~4,600 ticket-h ready but undispatched; 4,200 core ticket-h parked; 69.6 core fleet-h at zero with work ready | §2, §4; meta 12-01/12-02 |
| 3 | Review loop latency (theme 9) | verdict → next round median 329 min (target 15); ~3,400 ticket-h in human-review, half after merge | §5; review-loop timeline |
| 4 | Lost context / session-bound duties (theme 4) | ~190 h with no audit; ~60 h of picks and briefs undelivered; 71 relay successors | `01-incidents.md` F4 |
| 5 | Prod not fresh / checks testing stand-ins (theme 10) | ~120 h prod or fleet outage 11-20 → 11-29; New Game broken 12 days; voice never ran | F5, F6 |
| 6 | Stale code running (theme 1) | ~45 h; one game 8 days stale; aiur 17 days off main | F1 |
| 7 | Hangs, orphans and error states (themes 2, 3) | ~1,000 ticket-h hung, orphaned or errored; ~25 h of blocked pipeline | §8; F2 |
| 8 | Merge, CI and publish contention (theme 6) | S4 median 103 min for days; a 3 h lock hold; 57 failed publishes in one outage; red `required` on every core PR (12-01) | meta 11-29, 12-01 |
| 9 | Blocking questions sent to the wrong person (theme 9) | 280 ticket-h on engineering questions sent to Kevin; 86–124 min Executor-question stalls | §6; meta 12-02 |
| 10 | Host saturation (theme 7) | 10+ episodes; a game server down once; ~160 hand cap edits; timeouts cascading into false failures | F7; meta 12-03 |

Not ranked but always there:
- tooling sprawl (theme 11) and rule bloat (theme 12) are how every other cost recurs;
- deploy caps (theme 8) cost hours per urgent app fix, but rarely.

## Three causes under most rows

1. **Unversioned glue edited while it runs.** The production machinery has no tests, review or deploy step, so fixed bugs come back with a new trigger (themes 1, 2, 6, 11).
2. **State is remembered from past events, not read from the facts.** This holds for labels, done keys, log tails and `pgrep`. Nothing
   reconciles desired against actual state for tickets, deploys or jobs (themes 1, 3, 5, 10).
3. **Supervision lives in one chat session's memory.** Duties die with compactions, and their recovery steps live in the context that
   was lost (themes 4, 9, 12).

A rewrite in Rust + TypeScript addresses these only if it changes the shape:
- reconcilers instead of event chains;
- supervised services instead of session agents;
- one versioned home for operations code.

A language change alone does not.

## What worked well: keep it

- **The hourly retro habit.** Measuring the review loop each hour found the real bottlenecks: page wait, then serial merges, then
  worker time. The logs are the only reason this retrospective has data. Keep it, but run it as a service that writes a report, and let a model read the report.
- **Measured studies over impressions.** The ops-root-causes, cycle-time and request-audit studies corrected wrong beliefs:
  - slots were not the constraint;
  - Kevin is fast once he sees a card;
  - finished tickets cost 10× the estimate.

  Keep ledgers and stage clocks in the system from day one.
- **Batch merge with bisect** (11-23). It turned a 45–75 min per-PR serial queue into batches, and was the biggest single throughput gain in the pipeline.
- **Per-game CI and independent game publishes.** A PR runs only its own game's checks. Publishes are uncapped on the self-hosted games host.
- **Moving loops to systemd units** (11-22 onward), with `KillMode=process`, slices and memory caps. This was the one class of fix that
  never recurred. The heavy and games slices kept the game server alive after 11-25.
- **Non-blocking picks with a shipped default.** Since 11-15 the fleet doesn't wait on the creator; it ships its recommendation and
  takes the verdict as a rework. This removed the 9 h gated-fleet case.
- **The relay as a systemd loop with ledgers on disk.** Pick → worker fell from hours to 1–4 min.
- **`decide.sh` (comment + rework)** as the single way to deliver a decision, since `message` alone never reached tickets in review.
- **Build at the right layer** (`docs/layers.md`): a written map of what goes to aiur, core and games, checked hourly. It made the
  rewrite's cut lines obvious.
- **The SAFE-sha gate and "only aiur main runs here".** These ended the pin drift and give a clear upgrade path.
- **The prod-freshness and health-audit inbox.** They arrived late, but they turned "Kevin finds it first" into a P0 line within the hour.
