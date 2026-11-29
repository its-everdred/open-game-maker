# Ops root causes: what keeps breaking and the fix plan

2026-11-29. Sources in this folder: `01-incidents.md` (every hourly log, 11-01 → 11-29), `02-scripts.md` (the Executor's scripts, read line by line), `03-session-bound.md` (what dies with my session) and `04-external-patterns.md` (how others run fleets like this). Ticket drafts: `tickets.md`.

## What keeps breaking

Hours are lower bounds from times in the logs. The classes overlap, so don't add them up.

| Class | What it looks like | Hours lost | How often |
|---|---|---|---|
| Old code keeps running | A fix merges but the live loop, stack, core copy in Open-Games or aiur build is older (stack missing today's publish fixes; aiur 17 days off main; auto-update on 3-day-old code) | ~45 h, plus a game 8 days stale on prod | 18 incidents |
| Hung or leaked processes | Waiters that never see their marker, locks held for hours, `pgrep` matching itself, orphan preview servers (one broke 59 captures over 3 days) | ~25 h | 19, several 3–5 times |
| Agents on finished or blocked tickets | Merged PR but the ticket holds a slot; ci-wait tickets that never take a turn; orphaned claims after every daemon restart | ~30 h of fleet idle, ~300 ticket-hours stuck | 13, orphan claims on 8+ days |
| Duties lost with my context | Hourly pass, pick relay, listeners and Khala watch die at compaction, login switch or interrupt | ~190 h with no hourly audit, ~60 h of picks and briefs undelivered | listener died 6 times; relay restarted 47 times |
| Stuck periods nobody saw | Prod serving no game for ~27 h; play broken 26 h; you found it first, "3rd time in 2 days" | ~120 h (11-20 → 11-29) | 13 |
| Checks that pass while the real path is broken | Merged counted as shipped; the licence check never ran; 471 alert lines unread | (inside the rows above) | 9 |

Smaller classes: host overload (10+ episodes, caps edited by hand 65 times), quota and budget holds (9), my unverified "it works" claims (8), PC role changes (8).

## Why the patches didn't hold

1. **Code has many live copies and nothing checks they match main.** At least seven: the Executor scripts, `~/ogm-stack`, the core copy inside Open-Games, the aiur release, the global claude/aiur-claude binaries, each worker's `gm`, and host indexes and builds. The Executor scripts aren't in git at all: 134 `.bak` files, 41 copies of `host-steps.sh`, no review, no tests. Two copies of the same publish retry drifted apart, and one did the opposite of what its own comment said. The health checks run from the `research` branch, not main. Each fix lands in one copy and the bug returns through another.
2. **State is guessed from past events instead of read from what's true now.** Ticket labels, "done" key files, log tails, log file dates and `pgrep` stand in for facts. Nothing asks on each pass "is this PR merged? is this ticket closed? is this build live?". aiur fixed one stuck path at a time (seven fixes, and one class came back after two of them were closed). prod-freshness dates a publish by when its log file was last touched.
3. **Always-on duties run inside one Claude session.** That session compacted 52 times in two weeks, and it switches logins, hits limits and gets interrupted. The steps to re-arm a duty sit in the context that was just lost. Your 491 picks, the relay ledgers and the relay code live in a RAM folder named after this session id, which a reboot wipes. Two Claude lanes burn ~5.5 M fresh tokens a day, mostly waiting.
4. **Alerts go to files nobody reads, and checks test stand-ins.** The play check failed 19 times over 2 days and went to a scratchpad file. The notifier logged 10,131 errors that nobody read. The QA account owns no games. "Published" was counted as "playable". When the session is down, nothing tells you.

The 52 rules in `CLAUDE.md` that describe hand recovery (listed in `01-incidents.md` §3) are the result: each patch became a rule an agent has to remember.

## The design that removes them

- **Reconcile from real state.** Small loops compare "what should be" with "what is" on every pass, and act on the difference: running sha vs main, published build vs main, ticket labels vs PR and issue facts. A missed event heals on the next pass. This replaces edge chains such as "on merge, publish".
- **One source of truth for code.** `executor/` moves into the core repo under `ops/executor/`, so every change goes ticket → branch → PR. Each release is built once per sha, and a check alarms whenever a running sha differs from main for too long.
- **Deterministic work in systemd, the model only for judgment.** Every loop is a unit or timer with restart and runtime limits. State lives on disk under `~/.local/state/ogm/`, never in a session folder. A model wakes only for a judgment: looking at stills, root-causing a new failure, or deciding what goes on a card.
- **Symptom and age alerts, plus a dead-man's switch.** Alert on what you feel: oldest waiting ticket, oldest open question, time since the last merge, review drought, code behind main. Every job checks in, so silence itself raises an alert, and a second watcher checks the first.
- **Move generic pieces to their layer** (`docs/layers.md`). Core already ships its own core bump, service units, publish-by-sha and shell capture; the host scripts that copy them get deleted. aiur gets ticket reconciliation, a per-label slot cap, the Executor wake feed, daemon self-heal and a local merge queue. About 75 % of the host glue goes, from ~1,700 lines to ~450.

## Already done today (not new work)

- the meta-pass systemd timer that types into the session;
- the hourly health audit timer;
- the hourly review-relay snapshot to `~/.local/state/ogm/review-backup`;
- the auto-update SAFE-sha gate for aiur swaps;
- og-merge and og-batch retrying publishes only on dropped connections;
- the Open-Games dispatch watchdog using the config cap instead of 10;
- the games-host grant and CORS fix (#1576);
- the publish sandbox fixes (#1561, #1573);
- the rights check (#1585).

`executor/` is still **not** in git; that is Tier 1 item 1.

## Tier 1: before Monday 09:00 PT

Each item is small, changes no merge or publish logic, and removes a loss risk or a stall that would hit launch day.

| # | Item | Owner | Proof it worked |
|---|---|---|---|
| 1 | Put the live Executor scripts into core git at `ops/executor/`, with an install script, and move the `.bak` and dead scripts to a salvage folder (not deleted) | Executor host step + core PR | `ls executor/*.bak* \| wc -l` = 0; the health audit prints `EXECUTOR-DRIFT none` |
| 2 | Move the review relay off the RAM scratchpad: code into core, ledgers and picks into `~/.local/state/ogm/review/`, the 5-second relay loop as `ogm-review-relay.service` | Executor host step + core PR | Unit active; a pick made after `systemctl --user restart ogm-review-relay` reaches its ticket within 1 min; no unit or script names the scratchpad |
| 3 | One alert inbox on disk (`~/.local/state/ogm/inbox/attention.log`, path set once in `~/.config/ogm/executor.env`); the attention count shows only unhandled lines | core ticket | `grep -rn /tmp/claude-1001` over units, jobs and scripts = 0; health audit count = unhandled count |
| 4 | Run `automerge.sh` as a systemd unit; today it lives in a tool shell and dies with the session | Executor host step | `systemctl --user is-active ogm-automerge` = active; its parent pid is the systemd user manager |
| 5 | Two one-line bugs: follow-up tickets get the source ticket's game label instead of always `game:blobs`; prod-freshness fetches into its own ref, not `FETCH_HEAD` | core ticket | The next Dusk Helm follow-up carries `game:dusk-helm`; `grep FETCH_HEAD scripts/meta/prod-freshness.py` is empty |
| 6 | "Running ≡ main" check: stack, Open-Games core pin, aiur release, Executor scripts and each game's live build, alerting when one is behind main for over 60 min outside deploy caps | core ticket | Replaying today's case (stack at ec458738 after the publish fix merged) prints `STALE-CODE stack`; current state prints a real list |
| 7 | Ticket-state report, read-only: every 15 min, list tickets whose labels contradict the facts (merged PR on an open ticket, ci-wait with a red or conflicting PR, orphaned claim, human-review with no card) with the exact fix command | core ticket | The first run lists the known cases (Open-Games #1107 orphan); it changes no labels |
| 8 | Dead-man's switch: a 5-min timer checks each unit's heartbeat (host-steps, auto-update, relay, health audit, meta pass done within 20 min of its trigger) and restarts a dead unit once; a second failure becomes an inbox line and a tmux nudge | core ticket | Stop the relay unit by hand: restarted within 5 min, and the second stop raises `DEADMAN ogm-review-relay` |

Item 1 also moves the health scripts (`host-pipeline-health.sh`, `prod-freshness.py`, `silent-misses.py`) from the `research` branch to main, so workers can change them. Items 2, 3, 5–8 land their code under `ops/executor/`, so item 1 goes first. Workers write the code by PR; the Executor installs it on the host after the merge. A launch-day hot fix may still be edited in the live folder, but it needs a back-port PR within the hour, and item 1's drift line flags it until that lands.

## Tier 2: after launch, at 20 % of capacity

**How the 20 % is held.** The core fleet's cap is 5, so one standing `lane:ops` slot is 20 %. The Open-Games fleet stays all product work, and the aiur tickets go to the PC aiur session one at a time.
- **Ordering:** `lane:ops` tickets sit in one aiur build queue named `ops`, ranked by wave.
- **At most one at a time:** the queue's serial `--start-on pr_merged` default, which idled the games fleet when misused, gives exactly that here.
- **The interim feeder:** queues are turned off on core until the boot-hang fix lands (aiur #8264). Until then, a small feeder timer keeps exactly one `lane:ops` ticket in `agent:todo` and the rest queued.
- **At least one:** the hourly pass treats "no `lane:ops` ticket running while one is ready" as a miss, the same way the voice-review slot is checked.
- **Later:** a real per-label slot cap in aiur (W4) retires the feeder.

| Wave | Items | Code removed | CLAUDE.md rules retired |
|---|---|---|---|
| **W1 Foundation** | Executor runs straight from the main release, with state moved out of the script folder; stack services as core's own units; loops become timers with runtime caps; one shared `lib.sh` and `executor.env` (ports, daemon ids, node path, a daemon-pid helper, no `pgrep -f`) | 134 `.bak` files (14,653 lines) gone for good, re-exec code, ~30 lines of daemon lookups, four `status` wrappers | `mv`-over and kill-by-pid; never edit in place; restart host-steps once no og-merge runs; "run executor scripts from that directory"; never kill the four auto-update subshells; `pgrep -f` / `procs.sh`; never file host-script work to workers |
| **W2 One of each** | One merge path (the core bump joins the batch); one rework path that reads success from exit codes, not English words; one aiur upgrade path with no pin support; one health check reading a publish ledger instead of log dates | ~280 lines of code, ~100 of runbook | most of the 132-line aiur swap runbook; `aiur-keep-current` every audit; `stack-health` every audit; rework fallback paths |
| **W3 Reconcile, don't remember** | A job ledger with leases and retry-only-on-transient errors; a deploy reconciler that publishes or redeploys whatever main has that prod lacks; the ticket reconciler from Tier 1 now acts; review relay, page builds and the stills judge as services (both Claude lanes retired); age alerts and a two-level dead-man's switch | ~120 lines of locks, waiters and retries; 106 KB of successor notes; both lanes (~5.5 M → ~2 M fresh tokens a day) | lock-holder hunts; terminal-marker waits; `retry.sh`; recover `claim_released` each audit; idle-fleet audit; keep the relay agent running; grep the inbox for `qa-game-play failed`; merged is not shipped (check prod the same day) |
| **W4 Move to the right layer** | Core: core bump via `services/core-bump`, publish from a sha (no shared checkout), stills via `gm look shell` run by workers, mock broker as a core service. aiur (via PC): ticket reconciliation in the daemon, per-label slot caps, Executor wake feed and daemon self-heal, a local merge queue with automerge | ~700 lines (stills alone ~525) | `FETCH_HEAD`; never `gm publish` by hand in open-games; bump deferral; shell-games.tsv and "Executor: shell stills"; orphan claims after restarts; AIMD reset trick; lower caps by hand; slot:voice-review by hand; `decide.sh` vs `message` |

End state: ~450 lines of host glue (down ~75 %), and `CLAUDE.md` loses about 30 of its 52 recovery rules.

## Rules to delete or rewrite in CLAUDE.md

Each change waits until its mechanism has landed and been checked once. Delete only then.

| When this lands | Delete or rewrite |
|---|---|
| Now (doc only) | The meta-improve listener paragraph ("silent background shell … no cron … re-arm after every compaction"), replaced by: the pass is `ogm-meta-pass.timer`. Delete "resume any `max_agent_duration` ticket" (the limit has been 0 since 11-27). Check whether the ci-wait fix (aiur #7407) is on main, then drop that "once aiur-main is rebuilt" clause. |
| T1-1 executor in git | "Every `executor/` script … run them from there" becomes: code is `ops/executor/` on core main; edit by PR; hot fixes need a back-port PR within the hour. |
| T1-2, T1-3 off the scratchpad | "HS_ATTENTION lines land in the scratchpad aiur-replies.md" and "Keep that agent running (restart it after a compaction)" now point at `~/.local/state/ogm/inbox/` and the relay unit. |
| W1 run from release + timers | The `mv`/kill-by-pid/never-edit-in-place sentences in "Scripted edits" and "Scripted waits"; "re-execs itself at the loop boundary … restart once no og-merge.sh is running"; "the four auto-update.sh subshells … are never killed"; `pgrep -f`/`pkill -f`/`procs.sh`. |
| W2 one merge / rework / upgrade / health | The `og-merge.sh` by-hand paragraph; "Deliver every Executor decision with decide.sh"; the `aiur-keep-current.sh` and `stack-health.sh` "every audit" lines; `aiur-release-swap.md` cut to a short recovery note. |
| W3 reconcilers, ledger, alerts | "A merge or publish stuck 20+ min: find who holds the lock"; "Wrap RPCs in retry.sh"; "Each audit, recover any claim_released"; "Idle fleet is never nothing to do"; "Every audit: aiur-main commands --filter open"; "read provider capacity … above 80 % tell Kevin" (becomes an alert); the HS_ATTENTION grep in the hourly pass; "When a core feature merges, check its prod path the same day". |
| W4 core moves | "Scripts that check out main … never FETCH_HEAD"; "never `gm publish` by hand in open-games"; the core-bump deferral sentence; the shell-stills and `shell-games.tsv` paragraph; "Workers always run the newest gm (gm-latest-shim)". |
| W4 aiur moves | Orphaned-claim recovery after restarts; the Codex-reset six-step chain; "AGENTS n/N counts loopers … park"; the AIMD `set max-agents <cap>` reset trick; the `slot:voice-review` hand check; the `executor-answer` `dispatch_pending` recovery. |
