# Using aiur's message bus without its ticket state machine

2026-12-09 ~13:40–14:05Z. This answers Kevin's question: "can you still use the aiur message bus, cli etc and just
unplug the ticket state machinery?" It also covers how the NUC Executor should drive Codex workers.

**Sources.**

- Code is cited as `path:line` at **b647ed64a8**, the running release (`~/.aiur/ogm-release/AIUR_BUILD_STAMP`). Read a
  file with `git -C ~/.aiur/ogm-release-src show b647ed64a8:<path>`. That checkout's HEAD has moved on to e65ab6d55b,
  and `~/github/aiur` is stale.
- Live probes ran read-only against both paused daemons: games 940a3884be (`~/games/open-games`, port 4011) and core
  e110d74831 (`~/games/open-game-maker-2000`, port 4010). Each used `AIUR_CONTROL_RPC_TIMEOUT_SECONDS=90`.
- Nothing was answered, resumed, unpaused or messaged.
- Host load average was 51–72 during the probes. Raw output is in the scratchpad `probes/` directory.

## Short answer

**Partly, and it already works today.** A global pause (`aiur pause` with no ids) only stops new workers from
starting. Commands, the events export, usage, build queues, alerts and the Executor wake feed all keep answering.

The pause does **not** unplug the state machine, though. The daemon keeps polling GitHub and keeps writing `agent:*`
labels:

- It still runs the merged-ticket, CI-wait and claim reconcilers.
- At 07:50:44Z, 8 s after og #1567's PR merged, the paused games daemon labelled #1567 `agent:done` and removed its
  `agent:in-progress` and `agent:paused` labels.

No config key turns off only the state machine. The closest supported combination is global pause plus
`instance.ignore.labels` for the tickets we drive by hand (§2). Commands with media for Kevin already work from outside
aiur, through `aiur command request --ticket <n> --non-blocking --media …`. `message` to a hand-driven worker does not
work, and neither do per-ticket alerts or events. The fix for those is one small aiur component (§3).

## 1. What keeps working while dispatch is globally paused

**What the pause gates.**

- The pause is one flag. `PauseGuard.paused?` (`src/lib/aiur/orchestrator/pause_guard.ex:15`) is true for the local
  switch, a fleet pause or a gateway pause.
- The module states its intent: "Pausing stops provisioning … while existing agents continue to be observed by the
  normal poll cycle" (`src/lib/aiur/orchestrator/global_pause.ex:5-7`).
- The flag is persisted to `global-pause.json` and reloaded at boot (`global_pause_store.ex:5-6`, `lifecycle.ex:122`).
  If that file can't be read, the daemon boots paused (`lifecycle.ex:220`). **So a restart by the watchdog or
  auto-update keeps the pause.** This settles the open question in `state-contract.md` §2.6.
- The full list of code that reads the flag (`git grep 'PauseGuard.paused?'`) covers the following, and nothing else:
  - dispatch candidates (`dispatcher/candidates.ex:237`)
  - retries (`retry_engine/lookup.ex:28,83`)
  - queued resumes (`pause_resume/queued_resumes.ex:23`)
  - individual `resume`, refused with `:globally_paused` (`pause_resume/control_calls.ex:112-117`,
    `tracker_control.ex:133-137`)
  - auto-resume (`auto_resume.ex:354`)
  - override resume (`override_resume.ex:135`)
  - feature supply (`feature_supply.ex:18`)
  - fleet capacity alerts (`issue_sync/fleet_capacity.ex:65`)
  - message-driven un-pause and Command wakes (`operator_messages/enqueue.ex:296-297`, `command_wake.ex:13`)
  - the daemon's local merge queue (`local_merge_queue/admission.ex:31-36`)

**How the probes were run.** Times are wall-clock for a single serial call (load ~72), with the concurrent time (8
calls at once) in brackets. Every CLI call starts a `bin/aiur rpc` BEAM (`engine/control.sh:228-256`), so each one
costs about 8–18 s on this host no matter what the daemon does.

| Subsystem | Works while paused? | Probe and time | Evidence and notes |
|---|---|---|---|
| Daemon reachability (`status`) | yes; exits 1 because one supervised child is down | `status` core 18.8 s, games 15.4 s | Prints `GLOBALLY PAUSED (set by CLI pause, 06:01:13Z)`. Polling continues (`POLL last dispatch 112s ago`) and CI-wait reasons are still recomputed. Exit 1 comes from `SUPERVISION 220/221 — Aiur.TicketLedger.ReasonLabelRetirement DOWN`, not from the pause. |
| Commands: list and read | yes | `commands --filter open` core 9.4 s, games 8.6 s; `--json` 11.8/12.6 s | Read from the decision store. Neither daemon has any open Commands (`GET /api/v1/decisions` counts.open=0, 0.8 s). |
| Commands: raise (`aiur command request`) | yes (from code; not run, because it is a write) | — | `ExecutorRequest.submit` writes straight to the decision store (`control_cli/executor_request.ex:88-118`) with no orchestrator or pause check. The Command goes on ticket `executor` with `requester.ticket=<n>`. `--media` files must sit under the workspace root (`~/.aiur/w`), the log root or `decisions.artifact_roots` (`decision_validation.ex:474-482`). |
| Commands: answer, `operator-relay-answer`, `executor-answer`, `executor-moot` | yes for the decision itself; the wake to a **worker** is held | — (writes) | The answer is recorded in the store. For a worker-raised Command, `CommandWake` reads the pause as "held" (`command_wake.ex:13`), so no worker turn starts. For an Executor-raised Command, the answer goes to the Executor wake inbox (`executor_listener.ex:295-307,315-322`), and that path never checks the pause. |
| `message <ticket>` | accepted, but **never delivered** to a worker aiur isn't running | — (write) | When aiur has no running worker for the ticket, the text goes to `enqueue_for_next_worker` (`operator_messages/enqueue.ex:134-136`). Only an aiur-dispatched worker reads it, either in its prompt or through the `aiur_read_messages` tool. A hand-driven Codex process never sees it, and under pause the message cannot resume a worker either (`:296-297`). host-steps.log shows the same: "no worker turn started for 1577 (:globally_paused); the rework label and reason are recorded". |
| `executor-wait` / wake feed | yes | `executor-session --json` core 18.4 s; `executor-subscriptions` 11.6 s | Status shows `LISTENER present (53 bindings: executor.#, …)` and the hook is fresh (`last_hook_at 13:41Z`). The listener never checks the pause. I did not run `executor-wait` itself, because it consumes the live Executor's wakes. |
| Events export (the app reads it) | yes | `GET /api/v1/events?after=…` core **0.11 s**; `/events/catalog` 0.06 s | `head_seq` moved 627152 → 627160 during the probes. `capabilities` reports `events.export: available`. Since the pause the feed carries mostly `system.*` events plus PR-merged and lifecycle events. |
| Build queues | yes | `queue show --json` core 11.7 s, games 13.0 s; `build-orders --json` 11.9 s; `GET /api/v1/build-order` 2.1 s | Read-only views. Items report `state: held` (`reason: parked_marker`), so the queue still orders work, but nothing starts from it. |
| Usage API | yes | `GET /api/v1/usage` core **2.3 s**; `usage --json` 11.5–12.2 s | Returns `aiur.usage` v1 with fresh broker, claude and codex meters. Status adds `USAGE FLOOR claude/default 5% left` and `codex/gamebuilder 2% left`. |
| Skills mapping | the config is readable; it is applied only at dispatch | `config explain agent.skills.by_label` 17.3 s | Skills are injected only when a prompt is built (`agent_skills/preload/prompt.ex:60-110`, called from `PromptBuilder`). With no dispatch nothing applies them, and no CLI renders a ticket's skills block. The driver has to rebuild it from this map (`aiur-codex-worker.md` §2). |
| Alerts (read) | yes | `alerts --limit 5` core 17.5 s, games 13.9 s | 660 and 615 alerts open. Most are stale `needs_attention` items from November. |
| Alerts (emit) | only through Executor topics | — | `executor-emit <topic>` and `notify` work through the CLI. Ticket alerts (`ticket.<n>.agent.*`) come only from the `emit_alert`/`emit_event` dynamic tools inside a daemon-run session (`aiur-codex-worker.md` §3). |
| `aiur pr merge` | yes | not run (it is a write) | `Aiur.PrMerge.run` (`src/lib/aiur/pr_merge.ex:6-40`) is standalone and never checks the pause. CLAUDE.md records it failing here with "unexpected tool failure". We merge with `gh` anyway. |
| `agents --json` | **broken, unrelated to the pause** | core 18.0 s, exit 1 | `no function clause matching in Aiur.Handoff.CLI.agents_payload/1`. `ticket-ledger.py:25` depends on this call. |
| HTTP `GET /api/v1/state` | yes | 11.4 s | Shows 5 retained core entries (#2041, #2156 `in-progress`; #2158, #2159 `human-review`; #2215 `rework`), all `last_event turn_completed`. |

**The 60–70 s waits from this morning were not the pause.**

- No read call took more than 19 s, even with 8 running at once at load 72.
- `resume` is refused immediately under pause (`control_calls.ex:112-117`).
- The waits came from stacking calls. Each `aiur-main` call costs 8–18 s at this load. On top of that:
  - `retry.sh` retries up to 3 times with a 15 s sleep whenever a call prints "timed out".
  - host-steps ran a `resume` per rework ticket plus `commands` and `status` every loop (`host-steps.sh:112-118`), with
    `timeout 60/70` around each.
  - The `rework` writes also hit the GitHub budget hold (host-steps.log: `{:github, :local_hold, … :shared_budget}`).
- Proving which of these cost the most would need timed write calls, which this task ruled out.
- The `.aiur-paused` flag the other agent added to host-steps, decide.sh and og-rework.sh removes all of these calls.

## 2. Is there a supported switch to turn off only the ticket state machine?

**No.** The config schema has no "observe only" or "bus only" mode:

- `instance.mode` is `local` or `hosted` and is read only at boot.
- `instance.role: secondary` only gives up the repository leader lease.
- `tracker.kind` must be `github`, `linear` or `memory`.
- The daemon's purpose is the loop: poll → claim → dispatch → reconcile labels.

The candidates, closest first:

| Option | What it stops | What it leaves running | Hot-reload? | Verdict |
|---|---|---|---|---|
| **A. Global pause (in place now) + `instance.ignore.labels: ["driver:codex"]`** (or `label_prefixes`, or `instance.ignore.tickets: [n…]`) on hand-driven tickets | Pause: new dispatch, retries and resumes. Ignore: "does not transition, land, withdraw, alert on, count, or wake its Executor for them" (`config/schema/instance.ex:9-18`). That covers the merged-ticket reconciler, CI lifecycle and landing paths that use `Instance.skip?`/`foreign?` (14 call sites, including `merge_state_writer.ex`, `comment_wake/merged_pr.ex`, `startup_claim_reconciler.ex`, `review_landing_withdrawal.ex`, `landing_watch/*`). | Commands, the events export, usage, queues, the listener, and Executor-raised Command answers. Those answers still reach us on ignored tickets, because they go to the asking Executor "even when its ticket belongs to another instance" (`executor_listener.ex:315-322`). | Ignore rules: **yes**, documented "Hot-reloadable" (`instance.ex` schema :9-18). Pause: a CLI flip, persisted, survives restart. | **Recommended.** It is the only supported way to stop the daemon writing labels on our tickets. Cost: the daemon also stops waking the Executor for ticket events on those tickets (`executor_listener.ex:228,326,368-371`), and when label data is missing it skips them conservatively (`instance.ex:43-63`), which is the safe direction. Ignore never stops dispatch ("dispatch is unaffected"), so keep the pause on. |
| B. `max_concurrent_agents` at its minimum | at most 1 dispatch | everything else, including all label reconcilers | yes | **Not usable.** The minimum is 1, not 0 (`config/schema/agent.ex:399`, `greater_than: 0`), so one aiur worker would still race the driver. The pause is the only way to get zero. |
| C. A tracker filter that matches no labels: `tracker.active_states: []` or a different `tracker.github.label_prefix` | C1: dispatch eligibility. C2: the daemon's view of every `agent:*` label. | C1: the reconcilers still run on `ci-wait`/`human-review`/merged. C2: Commands, export and usage. | Not documented as hot-reloadable. The prefix is read throughout the tracker. | **Avoid.** C1 is weaker than the pause. C2 would make the daemon treat every open ticket as unlabelled supply (`system.dispatch.unlabelled_supply` alerts) and start writing `<prefix>:*` labels if it were ever unpaused. It also rewires `pc:*` vs `agent:*`. |
| D. Stop the daemon | everything | nothing, including the Commands store, the app's events feed and usage | — | It breaks the app's events feed and the review cards. |
| E. Global pause alone (today) | dispatch | the label reconcilers on **every** ticket, e.g. #1567 above | — | Enough while the driver only touches `agent:todo`/`in-progress` and relabels after the daemon. Unsafe when both write `in-progress`/`done`/`paused` on the same ticket. |

**Safe order for option A** (an Executor step; this agent changed no config):

1. Back up both `.aiur/config` files.
2. Add the following to the `instance:` block:

   ```yaml
   instance:
     ignore:
       labels: [driver:codex]
   ```

3. Check that `aiur-main status` shows `INSTANCE IGNORE labels=[driver:codex] …` and no `CONFIG RELOAD REJECTED`.
4. Then have the driver put `driver:codex` on a ticket before it launches the worker.

## 3. Can a worker started outside aiur use the message bus?

| Need | Through the CLI | Through HTTP | Through MCP / dynamic tools | Today |
|---|---|---|---|---|
| Raise a non-blocking Command with media for Kevin | **yes**: `aiur-main command request "<q>" --option a=… --media <file>,option=a --recommend a --non-blocking --ticket <n> --executor-id codex-<n> --idempotency-key <k> --json`, run from the repo checkout | no: `POST /api/v1/commands` is `method_not_allowed` (`routes/commands_api.ex`), and `/api/v1/decisions/*` only enriches, decides or revises existing Commands | no: `emit_event` decision requests exist only inside a daemon-run session (`frames.ex:63` `dynamicTools`) | **Works, as an Executor Command.** Kevin sees it on the app and the review page (`commands --filter open`). The answer arrives as an Executor wake, not a worker wake. Have the **driver** raise it from a request file the worker writes (for example `assets-local/review/<slug>/<n>/command.json`), not the worker itself (see identity below). |
| Receive `message`s | no: `message` queues for the next aiur worker (`enqueue.ex:134-136`). `message --status <id>` only reads the receipt. | `GET /api/v1/:id/messages/:request_id` reads a receipt; `GET /api/v1/:id/thread/messages` reads the thread. Neither consumes or acknowledges the queue. | `aiur_read_messages` exists only inside a daemon-run session | **Doesn't work.** Instead, the Executor writes the issue comment (what `decide.sh`/`og-rework.sh` do under `.aiur-paused`) and the driver starts `codex exec resume <thread> "<text>"`. |
| Emit alerts or events | only Executor scope: `executor-emit executor.<topic> --payload <json>` and `notify <kind> <text> --ticket <n>` | `POST /api/v1/operator/notify` needs a client token with write scope | `emit_alert`/`emit_event` are daemon-session only | **Partial.** Executor-scoped events and push notifications work. `ticket.<n>.agent.*` alerts don't. |

**Identity.**

- The CLI talks Erlang RPC to the daemon node. That needs the release (`~/.aiur/ogm-release`), the node cookie
  (`~/.config/aiur/cookie`) and epmd on 127.0.0.1.
- A Codex sandbox (`workspace-write`, `networkAccess: true`) could read the cookie and connect, but that hands the
  worker **full operator control**: unpause, resume, answer, merge.
- HTTP reads need a client token (`aiur token create <name> --scope read|write`). The app's token works on core 4010 but
  returns 401 on games 4011, so each instance keeps its own token store.
- No credential exists that is scoped to one worker and one ticket.
- So the driver, which runs as the Executor, should hold the credentials and make every bus call. The worker writes
  request files and the driver relays them.

**Smallest aiur change, as a standalone component for PC-Aiur.**

"**External worker bus: `aiur worker-tools` MCP server.**"

- A stdio MCP server, started as `aiur worker-tools --ticket <n> --token <scoped>`, that exposes the existing dynamic
  tool `Catalog.specs()` subset to any harness:
  - `emit_alert`
  - `emit_event` (including `decision.requested` with media)
  - `aiur_read_messages`
  - `aiur_declare_blocker`
  - `aiur_finish_no_change`
  - optionally `aiur_set_ticket_state`
- Each call maps to the same handlers the daemon uses for its own sessions, with `requester.kind: :worker`,
  `ticket: <n>`.
- Codex and Claude both load MCP servers from config, so a hand-launched worker gets aiur's tools with no
  dispatch or claim.
- It needs:
  1. a ticket-scoped token type (`aiur token create --ticket <n> --scope worker`), so the worker never holds the cookie;
  2. `aiur_read_messages` able to drain `enqueue_for_next_worker` items for a ticket that has no running entry, and to
     mark them delivered;
  3. worker-raised Command answers routed to that ticket's queue whenever no aiur worker is live (today they are held
     under pause, `command_wake.ex:13`).
- That is one feature. It also serves aiur's own rewrite (R11), because every hand-driven piece can then switch back
  to aiur's bus with one config line.

## 4. Recommendation

| aiur piece | Decision | Why |
|---|---|---|
| Daemon process (both instances) | **keep running, globally paused** | The app's events feed, Commands, usage and the wake listener live in it. The pause persists across restarts (`global_pause_store.ex:5-6`). |
| Dispatch, claims, retries, auto-resume, auto-pause, before_run gating | **unplug** (pause) | The pause zeroes all of them (§1 list). The hand-driven launcher replaces them. |
| `agent:*` label reconcilers (merged → done, CI-wait, claim release, landing withdrawal) | **unplug for driven tickets** (`instance.ignore.labels: [driver:codex]`, hot-reload) | They keep writing labels under pause (og #1567, 07:50:44Z). The reconciler in `state-contract.md` §3 replaces them. |
| `aiur-main resume`, `rework`, `--todo`, `redispatch`, `message` | **replace with hand-driven** | Under pause they record a label and reason and start nothing, at 8–18 s per call. Keep the `.aiur-paused` short-circuits. |
| `aiur pr merge` | **replace** (already done) | `gh pr merge --match-head-commit` in og-batch, ship-on-green and automerge. |
| Commands: raise, list, answer, relay, moot | **keep using** | Works under pause. Raise through the driver with `command request --ticket <n> --non-blocking --media`, then deliver the answer from the Executor wake into `codex exec resume`. |
| Executor wake feed (`executor-wait`, listener) | **keep using** | Alive, never checks the pause, and carries Executor-raised Command answers. |
| Events export (`/api/v1/events`) | **keep using** | The app needs it. 0.1 s. |
| Usage API (`/api/v1/usage`) | **keep using** | 2.3 s over HTTP and fresh. This is the R6 usage gate's source. Prefer HTTP to the 12 s CLI call. |
| Build queues (`queue show`, `/api/v1/build-order`) | **keep using, read-only** | This is the R5 ordering source. Read it through HTTP (2 s), not the CLI. |
| Skills mapping (`agent.skills.by_label`) | **keep the config, replace the injection** | Read the map from `.aiur/config` directly (no RPC). The launcher rebuilds the skills block (`aiur-codex-worker.md` §2). |
| Alerts | **keep reading** (`alerts`, `/api/v1/state`); **replace emitting** with HS_ATTENTION lines | Ticket alerts can't be emitted from outside a session. |
| `agents --json` | **replace** | It is broken on this build. ticket-ledger needs the driver's pidfiles (`state-contract.md` §3, change 4). |
| Workspace provisioning and guards (`.aiur-runtime`, `gh` guard, skills install) | **replace with hand-driven** | They only run at dispatch (`workspace.md`). |

**Ask Everdred first, in this order:**

1. **The external worker bus** (§3: MCP `worker-tools` with a ticket-scoped token, a drain for queued messages on
   tickets aiur isn't running, and worker-Command answers routed to that queue). This is the only gap that stops a
   hand-driven worker from using aiur's bus as itself.
2. **A supported "bus-only" instance switch**, for example `instance.dispatch: off`. It would turn off dispatch and every
   label reconciler together, hot-reloadable, and leave Commands, export, usage and the listener running. That replaces
   today's pause-plus-ignore combination with one documented switch.
3. **Fix `agents --json`** (`Aiur.Handoff.CLI.agents_payload/1` function-clause error) and the `ReasonLabelRetirement`
   supervision child, which is DOWN. Either one makes `status` exit 1.
