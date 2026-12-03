# OGM ↔ Aiur coupling map, for the Gas City / Beads spike

Kevin's handoff 2026-12-03, section 12 ("Map the real coupling"). OGM lead: NUC (this document). The Gas City and
Beads capability checks and the overall effort estimate are PC-Aiur's, so every "Gas City/Beads" column below repeats the
research and is marked **unverified** wherever PC-Aiur still has to confirm it.

Read at: OGM `main` d0f8a02ef, Open-Games `main` a940f184, aiur-team/aiur `main` (Yegge research merged in #8604),
`docs/research/2026-12-03-yegge-factory/{gascity,beads,aiur-mapping}.md`. Line numbers are on those commits.

## The short answer

- **Agents' tools are portable.** The gm CLI, the 48 gm-* skills, the worker prompt and the workspace hooks touch Aiur
  in only a few places: the ticket number and branch from the environment, `aiur` CLI calls in `gm build *`, and the
  `emit_event` Command hand-off. A Gas City agent could run them almost unchanged.
- **The running app is not thin.** `services/api` and `services/builder` call Aiur through one package,
  `@ogm/aiur-client`: 29 methods over HTTP, a WebSocket event feed, and Elixir expressions sent to `/api/v1/control`. About
  50 source files use it. The browser never calls Aiur: `apps/web/src/features/aiur/embed.tsx:3-7` routes everything through the
  API. The builder also *runs* Aiur: it starts one systemd daemon per game, renders its `.aiur/config` and mints its tokens.
- **Without new engineering, a switch would lose these user-facing features:** in-app Commands (picks with media and
  scoped creator answers), two-way ticket chat and voice instructions, per-ticket spend caps, live progress (phase and
  percent), the Energy/capacity meter, the New Game draft assistant, and review-round rework delivery. Beads models a
  human approval as a `human` gate bead. Nothing in the research gives it options, media or a scoped answer path.
- **There is a seam.** `AiurClient` is an interface, and the QA game already runs against a fake of it
  (`services/api/src/qa/aiur.ts`, 147 lines; it returns 501 for unsupported calls). A Gas City adapter would implement the same
  interface. That is the cheapest route to app parity, but it is still weeks of work, not days (estimate below).
- **Trial recommendation:** a worker-only trial. Gas City runs a small, isolated set of tickets with the existing gm
  tools. GitHub stays the source of truth for tickets and PRs, and the app is not wired to it. Section 4 has the
  details.

## 1. Tools any coding agent can invoke

| Area | Call sites | Aiur surface used | Replacing with Gas City/Beads |
|---|---|---|---|
| Ticket identity in gm | `packages/gm-cli/src/cli.ts:45-46,111-112`; `ticket.ts:7-14`; `commands/preview/index.ts:34-35`; `commands/run/index.ts:355,423`; `commands/check/boot.ts:26` | env `AIUR_HOOK_TICKET_IDENTIFIER`, `AIUR_TICKET_BRANCH`; branch name `aiur/<n>` | **Config.** Export the same env names from the agent's env, or add a `GM_TICKET` alias; set the branch name in the formula. |
| `gm build pause/resume/park/requeue/state` | `packages/gm-cli/src/build-control.ts:160-165` (runs `aiur <verb> <n>`), `:180` (reads `agent:*`), `:251` (`aiur units --scope all --json`); `commands/build/*.ts` | `aiur` CLI verbs; `agent:*` labels | **Small adapter** (map the verbs to `gc`/`bd` verbs) or drop: in a trial these are operator verbs, not worker needs. |
| `gm build hold-pr` | `commands/build/hold-pr.ts:3-13` | refuses until Aiur has the interface | n/a |
| Raise a creator Command | `commands/command/request.ts:143,173-181` (`decision.requested`), `:548-558` (prints the `emit_event` call for the agent's Aiur tool); `README.md:3` | Aiur agent tool `emit_event` → Aiur Decisions | **Substantial, and coupled to the app (§2d).** The CLI side is small: write the payload somewhere the app reads. In a Beads world it becomes a `human` gate bead plus metadata. Nothing in the research gives it options, media or a creator answer path, so the app work in §2d is required. |
| `gm decisions sync` | `commands/decisions/sync.ts:130-142` | `GET /api/v1/decisions` on every local daemon | **Small adapter**, or **retired** if OGM owns Commands (§2d). |
| `gm skills config` | `commands/skills/config.ts:24` | prints Aiur `agent.skills.by_label` | **Config.** Gas City packs declare skills per agent. A label→skill map becomes one agent (or pool) per role label, or a prompt fragment chosen by label. Unverified that a pack can pick skills by *bead label* at start. |
| `gm games register` | `commands/games/register.ts:59-68` | reads `.aiur/config` `server.port` | **Small adapter.** |
| Publish sandbox | `publish-sandbox.ts:33-37` | excludes `.aiur/*` paths | **Config** (add `.gc/`, `.beads/`). |
| Skills | 48 `skills/gm-*` plus `.claude/skills/*`; 42 Aiur mentions in 11 skills, 7 of them in `gm-new-game-plan` (`aiur build-orders`, `aiur feature`, `aiur-main epic`, `--todo`) | Aiur planning verbs; the role-label inlining contract | **Config for 40 skills** (no Aiur use). **Rewrite one planning skill** (gm-new-game-plan, plus a few lines in gm-core and gm-design-loop) to Beads/Gas City verbs (`bd create --deps`, convoys). |
| Aiur's worker manual | `.agents/skills/aiur-agent` (served by Aiur; the label lifecycle, the workpad, `emit_alert`) | the whole Aiur turn contract | **Replaced by the Gas City agent prompt template plus `bd prime`**, by design. Workers lose the workpad comment habit unless the prompt keeps it. |
| Worker prompt | Open-Games `.aiur/prompt.md` (113 lines, `{{ issue.* }}` vars); core `.aiur/prompt.md` | Aiur prompt templating | **Config:** port to `agents/<name>/prompt.template.md`. |
| Workspace hooks | Open-Games `.aiur/hooks`: `after_create` (local clone, `aiur/<n>` branch, pnpm install, `executor/materialize-workspace.sh`, `executor/gm-latest-shim.sh`, `scripts/preview/repository-hook.ts create`); `before_run` (`ws-deps-fresh.sh`, shim, preview grant); `before_remove` (trash, preview revoke) | Aiur hook phases and `timeout_ms` | **Small adapter.** The scripts are plain shell and node. They need a Gas City rig or session start/stop hook with the same working directory. Unverified that Gas City has a "before each turn" phase. |
| Open-Games repo content | `games/dusk-helm/scripts/*.py` (`.aiur-runtime/tmp` scratch paths); `aiur/<n>` in docs | scratch dir, branch convention | **Config** (a scratch-dir env var). |
| Executor / operator layer (neither the agent nor the app) | `~/.aiur/repo/.../executor/`: 52 shell scripts, 17 of them call `aiur-main` (`decide.sh`, `host-steps.sh:83-86`, `og-batch.sh`, `og-rework.sh`, `file-ticket.sh`, …); the `/gm` skill; most of `CLAUDE.md` | `aiur-main` verbs (rework, resume, `--todo`, message, park, commands, operator-relay-answer) | **Substantial rewrite of the runbook, but much of it is work-arounds for Aiur defects and would be deleted, not ported.** Open-Games merge and publish (`og-merge.sh`/`og-batch.sh`/`og-publish.sh`) are OGM-owned and only call Aiur to send a rework, so they port with a one-line change. |

## 2. Integration in the running OGM application

Everything goes through `packages/aiur-client/src/client.ts` (556 lines, 29 methods), `schemas.ts` (468) and `events.ts`
(251). Clients come from `services/api/src/main.ts:155-177`: a core client from `AIUR_API_URL`/`AIUR_API_TOKEN`, a PC core client from
`OGM_CORE_PC_AIUR_*`, and one client per game daemon from the builder fleet.

### 2a. Bootstrap, context and skills (the builder runs Aiur)

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `services/builder/src/fleet/fleet.ts:43-45` (ports 4101-4199), `:105,121` (client per daemon), `:226` (writes `.aiur/hooks`), `:274-277` (`healthz`) | one daemon per game repo, loopback HTTP | **Substantial → moderate.** Gas City's single supervisor hosts many cities, so this gets *simpler* (one `gc supervisor` and a city or rig per repo instead of N daemons), but it is new code and new failure modes (Dolt). |
| `fleet/systemctl.ts:32-49` (`ogm-aiur@<slug>.service`), `:54-78` (`scripts/aiurdev token create`) | systemd template unit; Aiur token minting | **Small adapter** (a unit per city; Gas City's API is loopback-only with a CSRF header and no tokens, so the token code goes away). |
| `policy/render.ts:20-99` renders `.aiur/config`: tracker (repo, `label_prefix`, allowed users), merge policy, polling, server port, workspace root, `hooks_file`, `prompt_file`, agent caps, `max_agent_duration_minutes`, `max_dispatches_per_ticket`, `skills: skillsConfig(readRoles())`, the Codex sandbox | `.aiur/config` schema | **Moderate:** render `city.toml` + `pack.toml` instead. There are no direct equivalents for per-ticket dispatch budgets, the complexity turn caps or the label-prefix namespacing, so these become pool `scale_check` scripts and formula `max_attempts` (unverified). |
| `policy/preflight.ts:13-23` requires `agent.*`, `workspace.root`, `tracker.github.*`, `events.export.enabled` | config validation | Rewritten with the render step above. |

### 2b. Tickets and dependencies

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `services/builder/src/intake/file-job.ts:222-260` (labels `phase:mock`, `game:<slug>`, `role:*`, `priority:1`, `ogm:planner-child`), `intake/planner-issue.ts:28`, `intake/render.ts:59-62` | GitHub issues are the Aiur tickets; labels select the skills and the lane | **Depends on the store decision.** If GitHub stays the source, a bridge creates a bead per issue (`external_ref: gh-<n>`) and writes status back. Beads lists `bd github sync`, but its direction and semantics are **not verified**, and the handoff says not to assume two-way sync. As a one-way GitHub→bead import plus a status write-back that we own, this is a **small adapter**. Making Beads the source would be **substantial**: every OGM reader of issue labels (`decision-waits/tickets.ts:73-82`, `review-rounds/issues.ts:49,118-127`, `commands/core.ts:292-387`) moves to `bd`. |
| `builder/src/github/issues.ts:103,256,274` | GitHub native `blocked_by` (GET/POST/DELETE) | **Config/small:** the bridge maps it to a Beads `blocks` edge. Native edges, Beads `bd ready` and Gas City `needs` have the same meaning. |
| `file-job.ts:524,752` → `client.ts:359-374` (`nudgeTodo`); `new-game/draft-assistant.ts:83`, `review-rounds/runner.ts:239` → `client.ts:376-387` (`enqueueTodo`) | `POST /api/v1/control` with the Elixir expression `todo([...], only: …)` | **Small adapter** (`gc sling <bead>`), but the control-eval contract has to go in any case: it couples OGM to Aiur's internal module names. |
| `services/builder/src/events/pollers.ts:32`, `events/consumer.ts:48`, `review-rounds/monitor.ts:35`, `commands/core.ts:195` | `GET /api/v1/<id>` issue snapshot (state label, waiting reasons) | **Small adapter** (`bd show --json` / the Gas City bead API). |

### 2c. Agent sessions, chat and spend

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `worker-progress/routes.ts:254,445`, `build-chat/aiur-mirror.ts:65`, `voice/instruct.ts:71`, `commands/core.ts:322,340`, `commands/routes.ts:124`, `job-commands/planner-answers.ts:81`, `jobs/controls.ts:343` | `POST /api/v1/<id>/messages` (idempotent, with attachments): a message into the live worker | **Moderate.** Gas City's `Nudge` types text into the session and mail is a bead. Neither covers attachments, idempotency or delivery confirmation (unverified). |
| `worker-progress/routes.ts:343`, `new-game/draft-assistant.ts:155`, `review-rounds/aiur-delivery.ts:15` | `GET /api/v1/<id>/events` structured transcript (role, turn_id, body) | **Substantial or a loss.** Gas City has `Peek` (pane text). A structured per-turn transcript is not in the research. |
| `client.ts:246-253` (`startAgentConversation`; the QA fake returns 501) | `POST /api/v1/agent-conversations` | **Substantial** (no equivalent found). |
| `executor-thread/routes.ts:121-179`, `executor-thread/notify.ts:56`, `reports/qa-delivery.ts:30` | `/api/v1/executor/thread` (messages, uploads, attachments), `operator.notify.*` topic | **Substantial or a loss.** This is the in-app Executor chat. Gas City has the Mayor role as pack config and mail beads, but no thread API. |
| `jobs/controls.ts:202,275,305,324,366`, `draft-assistant.ts:123,139`, `scope/routes.ts:257` | `cancel`, `pause`, `resume`, `decide` | **Small adapter** (bead close/defer, session stop). |
| `jobs/spend-cap.ts:91,233`, `draft-assistant.ts:69`, `intake/file-job.ts:866`; `ticket.*.usage.spend_cap_reached` | `PUT /api/v1/<id>/spend-cap` with a USD hard cap | **Loss unless built.** No per-bead spend cap in the research (Gas City has a "usage-facts v0" design doc, unverified). New Game charges the creator against these caps. |

### 2d. Commands and feedback

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `commands/core.ts:125,202,262,277,316,334`; `commands/routes.ts:112,154,261,280`; `commands/advance.ts:99`; `commands/aiur-media.ts:62`; `job-commands/answer.ts:231-274`; `job-commands/poller.ts:102`; `voice/command-answer.ts:81`; `voice/question-session.ts:92`; `review-rounds/answer-guard.ts:122`; `review-rounds/command-verdicts.ts:133`; `decision-waits/poller.ts:46`, `release.ts:129-130`; `worker-progress/routes.ts:238`; `builder/src/events/decisions.ts:31-40` | `/api/v1/decisions` (list/get/`decide`), `/api/v1/commands/scope` (a scoped creator token), `/api/v1/commands/<id>/answer`, decision media; feed topics `command.requested`/`command.answered`; worker side `emit_event decision.requested` | **Substantial, roughly 1-2 weeks.** The best route is for OGM to own Commands outright. It already mirrors them into its own `commands` table (`events/decisions.ts:31`) and serves its own deck. That needs (1) a worker-side `gm command request` that writes to OGM instead of `emit_event`, (2) a way to wake or resume the worker on an answer (a Gas City nudge or reopening a bead, unverified), and (3) moving the creator-scope tokens into OGM. A Beads `human` gate covers only the blocking bit. |

### 2e. Progress events

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `services/builder/src/events/consumer.ts:36-112` → `aiur-client/src/events.ts:61-110` (WebSocket `/events`, `POST /api/v1/events/token`, a cursor, replay); `services/api/src/main.ts:320-327` → `jobs/projection.ts:145-364` | topics `ticket.*.lifecycle.changed`, `ticket.*.usage.changed`, `ticket.*.usage.spend_cap_reached`, `ticket.*.cancel.result`, `command.*`, `operator.notify.*`; config `events.export.enabled: true` | **Moderate adapter.** Gas City has an SSE stream and a typed OpenAPI with replay from a sequence number. Map bead status and session events to `FeedRecord`. Usage and spend events have no source (see 2c). |
| `events/pollers.ts:27`, `build-chat/progress-poller.ts:119`, `worker-progress/routes.ts:342`; `analytics/phases.ts:11` | `GET /api/v1/<id>/progress` (agent phase and percent: `agent.progress`, `phase.*`) | **Small adapter plus a prompt rule.** Agents would write progress as bead notes or metadata (`bd note`). The build tracker's percent depends on it. |
| `services/api/src/builds/publish.ts:457-465` (`finishRun`: the feed's terminal verdict hands a build to the publisher) | `lifecycle.changed` → done/failed/cancelled | **Small adapter.** Gas City's "PR bead stays blocked until the merge commit is on the target branch" is a *better* terminal signal than ours. |

### 2f. Direct APIs (usage and capacity)

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `energy/providers.ts:91` (`/api/v1/capacity`), `:127` (`/api/v1/usage/<provider>`), `:376`; `budget/aiur-usage.ts:70` (`usage(id)`); `new-game/draft-assistant.ts:161-163` (`state`, `usage`); `client.ts:389-395` (`accounts`, `capacity`) | aiur.usage v1, capacity view, per-ticket usage | **Moderate, or a loss.** The Energy meter and the per-ticket cost would need OGM to read provider usage itself (the Codex and Claude meters). |

### 2g. Previews

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `scripts/preview/repository-hook.ts:2` (run from the Aiur workspace hooks), `gm preview` (`commands/preview/index.ts:34`, `aiur/<n>` branch) | hook phases; branch convention | **Config / small** (see the workspace hooks in §1). |

### 2h. Review

| Call sites | Aiur surface | Replacement |
|---|---|---|
| `commands/advance.ts:236`, `review-rounds/aiur-delivery.ts:42` → `client.ts:296-320` | `POST /api/v1/control` with `Aiur.AgentControlCLI.rework(...)` (an Elixir expression with the reason base64-encoded) | **Small adapter** (reopen the bead or sling it again with the reason as a note), but it is the most brittle call in the client. |
| `commands/core.ts:292,308,383-387`, `commands/routes.ts:307`, `review-rounds/routes.ts:297` | `agent:human-review` (and `<slug>:human-review`) labels mark the round ready | **Small adapter** to a bead status or label. |
| `.aiur/config` `merge_policy.review_policy: {reviewer: agent, agent_review_fix_up_to_priority: 2}` (both repos) | Aiur agent review (aiur #8555) | **Config, if the Gas City `code-review` or `mol-review-quorum` formula works on our repos** (unverified on our workload). |

### 2i. Merge

| Where | Aiur surface | Replacement |
|---|---|---|
| Core: Aiur lands PRs after the GitHub `required` check (`merge_policy.ci: wait`, `local_tests: partial`, `main_watch`) | Aiur lander and main watch | **Config** with the Gas City refinery in `pr` mode, or plain `gh pr merge` on green. |
| Open-Games: `executor/host-steps.sh` → `og-batch.sh`/`og-merge.sh` (local CI, batch and bisect, merge); a red PR goes back through `aiur-main rework` | OGM host scripts; only the rework is Aiur | **Small:** keep the host scripts and swap the rework call. |

### 2j. Publish

| Where | Aiur surface | Replacement |
|---|---|---|
| `executor/og-publish.sh`, games-host, `services/core-bump`; app `builds/publish.ts:457-465` | none, except the terminal verdict in 2e | **No change.** Publish is OGM-owned. |

### 2k. Test seam

`services/api/src/qa/aiur.ts` implements `AiurClient` as a recording fake for the QA game (`main.ts:89-90,148,277`), and gm-cli's
`qa-review-e2e.ts`, `qa-ticket-chat.ts` and `qa-voice-e2e.ts` drive it. A Gas City adapter can reuse these tests as its contract
tests.

## 3. Effort estimate (OGM side; PC-Aiur owns the overall estimate)

Assumptions: one engineer-agent at current throughput; Gas City 1.5.x and Beads 1.3.x as researched; GitHub stays the
ticket and PR source of truth; Codex/Claude provider seats are unchanged.

| Scope | What works | Estimate |
|---|---|---|
| **A. Worker-only trial** (§4) | Gas City agents work an isolated ticket set with the gm CLI, skills, hooks and the usual merge gates. The app shows nothing for those tickets. | **2-4 days:** port the prompt and hooks to a pack, set up a one-way issue→bead import and the branch naming, then measure. |
| **B. App read parity** | The build tracker, progress and terminal verdicts come from Gas City (adapter for 2b snapshot, 2e feed, 2h labels). | **+1-2 weeks.** |
| **C. Full parity** | Commands (2d), chat and transcripts (2c), Executor thread, spend caps, the Energy meter, fleet provisioning (2a) | **+3-5 weeks**, mostly new OGM-owned services (Commands store, chat bridge, usage reader), with uncertainty from the unverified Gas City surfaces. |

Total for a wholesale switch with no feature loss: **about 4-7 weeks**. Doing A alone tells us whether B and C are worth
it.

## 4. Proposed trial (no production cutover)

**Shape.** Gas City runs as its own city, with Beads in server mode. It works 6-8 tickets taken from OGM's normal backlog
(not made-up work). GitHub stays the source of truth: each trial ticket is a GitHub issue, imported one way into a bead
(`external_ref: gh-<n>`). The agent pushes branch `gc/<n>` and opens a PR. PRs merge through the existing gates: the core
`required` check, and `og-merge` for Open-Games.

**Isolation (both factories must never claim the same ticket).**
- Trial issues carry `factory:gascity` and **no `agent:*` or `pc:*` state label**. Aiur dispatches only on its
  `label_prefix` states, so it cannot claim them. Pre-check: confirm the NUC and PC daemons skip an issue with no state
  label, then add a guard to the trial import that refuses any issue carrying `agent:`/`pc:`.
- The Gas City `sling_query` and pool `scale_check` read only beads imported with `factory:gascity`.
- Trial branches use `gc/<n>`, never `aiur/<n>`, so the Aiur branch scanners and our `ticket-ledger.py` ignore them.

**Ticket set (representative, small, no in-app features needed):**
1. A gm CLI fix with tests (core, `packages/gm-cli`).
2. An API bug with a unit test (core, `services/api`, not Commands or chat).
3. A flaky-test fix (core; the long-tail kind from the baseline: #255, #350 and #382 took 400+ h).
4. A skill or doc fix that needs `gm` checks (core).
5. An Open-Games gameplay tweak on one game with `gm verify` stills (`role:gameplay`).
6. An Open-Games visual ticket that needs review media (`role:visual`; its review goes to Kevin's page by hand, no in-app Command).
7. An Open-Games asset ticket using packs (`role:assets`/`lane:clone`).
8. A two-ticket dependency chain (`blocked_by` → Beads `blocks`) to exercise ordering.

**Control.** Aiur keeps working a matched set of similar tickets over the same calendar window (same repos and roles,
similar size), so model capacity and host load hit both groups equally.

**Measures**, using the baseline definitions so the numbers compare directly:
- creation→final merge (p50/p90/max);
- hung episodes (≥ 4 h with no activity outside holds);
- no-progress hours (idle, waiting, held);
- human or Executor interventions per ticket (count each hand action);
- review quality (rework rounds; defects found in review or after merge within 48 h);
- tokens and compute per merged ticket (provider meters plus host CPU, including Dolt);
- setup and upkeep hours.

**Good enough to continue (move on to scope B):**
- 0 double claims, and none of the trial's own machinery (Dolt, supervisor) left hung;
- at least 6 of 8 tickets merged inside the window, with p50 creation→merge no worse than the control's p50 and no
  hung episode of 8 h or more;
- interventions per ticket at or below the control's;
- review defects no worse than the control's;
- after day 1, at most 2 hours of upkeep per day.

Inconclusive (for example 4-5 merged, or a better p50 but more interventions) means one more 8-ticket round with the
fixes, not a cutover.

**Out of scope for the trial:** in-app Commands, chat, spend caps, the Energy meter, New Game, and production deploys of
game builds beyond the normal post-merge publish.

### 4a. Round 1: one worker type, one repo

The 8-ticket set above spans two repos and four roles. Round 1 narrows it so the first result is cheap and attributable;
the full set is round 2, run only if round 1 passes.

- **Repo:** core (`its-everdred/open-game-maker`) only. Its merge gate is the hosted `required` check, so no host step
  (`og-merge`, publish, shell stills) has to learn about `gc/<n>` branches.
- **Worker type:** one code worker (Codex, the gamebuilder model and effort Aiur workers use now), with the core worker
  prompt and the `aiur-agent`-equivalent skills ported to a pack. No visual, asset, review-media or Command work.
- **Tickets:** 4 from the core backlog, of the kinds in items 1-4 above (gm CLI fix, API bug, flaky test, skill/doc fix),
  each sized to merge in a day. **Control:** 4 matched core tickets worked by the NUC Aiur fleet in the same days.
- **Window:** 5 calendar days from the first trial dispatch.
- **Measures:** the list above, reported per ticket with n and window (the aligned baseline definitions).
- **Pass (go to round 2):** 0 double claims; no Gas City write to any `agent:*`/`pc:*` label; at least 3 of 4 merged in the
  window; p50 creation→merge no worse than the control's; no hung episode of 8 h or more; interventions per ticket at or
  below the control's; no defect found within 48 h of a trial merge that the control set does not also show; at most
  2 h of upkeep per day after day 1; the host stays inside its memory and CPU caps with the trial running.
- **Fail:** any double claim or label write, a trial process taking memory from the game servers, or 2 or fewer of 4
  merged. **Inconclusive** (3 of 4 with a worse p50, or more interventions): one more 4-ticket round with the fixes.

**Rollback** (any fail trigger, or Kevin's call; minutes, no data loss):
1. Stop the Gas City supervisor, its agents and Dolt, and disable their units so nothing restarts at boot. They run under
   their own capped systemd slice, so stopping them touches no Aiur, stack or game-server process.
2. For each trial ticket not yet merged: leave its `gc/<n>` branch and PR in place (nothing is deleted), mark the PR
   draft, and comment the hand-back on the issue. The Executor then releases the issue to Aiur in the normal way (an Aiur
   state label plus `--todo`); the Aiur worker starts from main and may reuse the branch's commits.
3. Trial PRs already merged stay: they passed the same `required` gate. A defect found later is fixed by a normal ticket
   and PR, never by a force-push.
4. Record the result, the trigger and the upkeep hours in this document and in the spike's report to PC-Aiur.

**Open for Kevin (on his review page, not decided here):** which machine runs the city, which GitHub identity it pushes
as, and whether full parity (scope C) gets funded. Round 1 needs the first two; its plan does not depend on which answer
he picks.

## 5. Open points for PC-Aiur (capability checks this map depends on)

1. `bd github sync`: direction, conflict rules and label mapping. Can it write status back, or must the bridge do it?
2. Can a pack choose the skills or prompt fragments by bead label at session start? (This replaces `skills.by_label`.)
3. Gas City session hooks: is there an equivalent of `after_create`, `before_run` and `before_remove`, with timeouts?
4. Nudge or mail into a running session: idempotency, attachments, delivery confirmation.
5. Is there a structured per-turn transcript, or only `Peek`?
6. Per-bead token and cost accounting, and caps (the usage-facts design status).
7. Crash recovery when the supervisor or Dolt restarts in the middle of a turn, and whether the in-memory crash-loop
   quarantine reset matters at our scale.
8. Host cost: Dolt CPU at roughly 10 concurrent agents on a host already at load 45-90.
