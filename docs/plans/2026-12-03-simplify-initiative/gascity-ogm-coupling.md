# OGM ↔ Aiur coupling map, for the Gas City / Beads spike

Kevin's handoff 2026-12-03, section 12 ("Map the real coupling"). OGM lead: NUC (this document). The Gas City and
Beads capability checks and the overall effort estimate are PC-Aiur's, so every "Gas City/Beads" column below repeats the
research and is marked **unverified** wherever PC-Aiur still has to confirm it.

Read at: OGM `main` d0f8a02ef, Open-Games `main` a940f184, aiur-team/aiur `main` (Yegge research merged in #8604),
`docs/research/2026-12-03-yegge-factory/{gascity,beads,aiur-mapping}.md`. Line numbers are on those commits.

## Gas City Round 1: trial vs control (morning report)

<!-- gascity-round1-summary -->
State at 02:00Z on 2026-12-04, all controls merged. **Trial (Gas City, NUC):** #1677 and #1869 merged (92.01 h and
17.36 h creation→merge, 3.95 h and 4.32 h dispatch→merge); #1401 closed as not reproducible (no code needed).
**Control (Aiur):** #1908, #1666 and #1800 merged (12.14 h, 97.71 h and 32.85 h creation→merge; 1.02 h, 1.45 h and 1.53 h
dispatch→merge). They waited 8.4 h behind Monday work in the NUC queue, then ran on PC-Aiur's fleet from 00:27Z, so
they ran on different hardware from the trial (section 4a). p50 creation→merge: matched pairs 54.69 vs 54.93 h (even),
all merged 54.69 vs 32.85 h. Dispatch→merge: control faster (1.45 vs 4.14 h p50), with the trial capped at 1 core.
Interventions: trial 1, 2, 2; control 2, 2, 2. **Pass bar:** no safety fail (0 double work, 0 label writes, host
inside caps). Not a pass yet: whether 2 merges + 1 no-code close meets "≥ 3 of 4 merged", and which p50 basis
counts, are Executor calls; the 48 h defect and upkeep checks run until 12-05. Full table: section 8.
At 02:35Z: no issue filed against #1942/#1949 since their merges; the city idle and healthy (0.21 cores over
60 s, 612 MiB, no open beads, no sessions, both Dolts inside the unit). Round 2 proposal and Kevin's questions:
section 4b, now runnable step by step (exact `aiur-main queue reorder <id> --to 0..3` commands). New since 03:32Z: aiur
has no per-worker cap, so Kevin also picks where the controls run (decision 4: NUC same host, default, or the PC core
lane at cap 1, which the NUC offered PC-Aiur and which keeps the hardware confound). Control active/no-progress hours
from the PC logs: requested from PC-Aiur at 03:32Z, pending.
<!-- /gascity-round1-summary -->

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

> **Superseded in part (Kevin 2026-12-03 ~14:25Z):** "you are switching to gas city for factory automation, keeping
> aiur for additional features like usage etc." The trial below is now Phase 1 of the switch (section 7), and the
> controls give its before/after. The target split is section 6. Kevin's answers to the open points: machine NUC,
> GitHub identity its-applekid.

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

#### Round 1 tickets (picked 2026-12-03 14:45Z)

All are open, non-Monday core follow-ups filed by agents, `needs-triage`, never dispatched (each sat `agent:parked`, no
`aiur/<n>` branch, no PR). No pool ticket fits the "gm CLI fix" or "skill/doc fix" kinds without a `hold:after-monday`
label, so Round 1 uses two flaky-test pairs, one API-test pair and one code-bug pair. Pairs are matched by area, size
and origin, and avoid overlap (a control never touches the trial ticket's spec or code).

| Pair | Gas City (`factory:gascity`) | Aiur control | Kind |
|---|---|---|---|
| 1 | #1736 audio-mirror browser test cannot bind port 43176 | #1260 host cache browser test fetches a blob twice | flaky harness test |
| 2 | #1401 API publish display-variants test times out | #1800 design-route 50-writer test times out | API test timeout |
| 3 | #1677 RestoreBound landscape e2e test times out while loading | #1666 844x390 game-editor system test times out | web e2e flake |
| 4 | #1869 non-audio previews ignore the private audience | #1908 job reservation released before usage reconciliation | code bug from a creation review |

- Trial tickets: `factory:gascity` added and `agent:parked` removed (14:45Z), with a hand-off comment on each.
- Controls: still `agent:parked` on Aiur. At T0 the Executor unparks them (`--todo`), so both sets start together.
- **T0** (first trial dispatch): see section 8.
- **Control hardware confound (2026-12-04 00:27Z).** The controls sat 8.4 h behind ~20 Monday kevin-order items on
  the full NUC core fleet, so the Executor moved them to PC-Aiur's `pc:*` core fleet (`pc:queued` + `pc:todo`). They
  stay on Aiur dispatch, but the control workers now run on the PC (16 cores, RTX 4080; PC load ~65-80 at 00:32Z)
  while the trial worker ran on the NUC (12 cores, capped at 1 core / 2 GB per session; NUC load 75-100). Read any
  dispatch→merge difference with that in mind: it compares factory *and* host. Creation→merge for the controls also
  carries the 8.4 h NUC queue wait (counted, per decision (b) in section 8). The PC daemon's ticket-event logs are not
  on the NUC, so `baseline-metrics.py` counts the controls' PC time as `pc_*` buckets, not as active minutes.

### 4b. Round 2 proposal (2026-12-04; not started)

Round 1 answered the safety questions (0 label writes, 0 double work, host inside caps) but not the speed question:
n = 2 vs 3, and the controls ran on a different machine after 8.4 h in another queue. Round 2 repeats it with the
confound removed. Nothing starts until Kevin answers the questions below (or lets the defaults stand).

**Decisions for Kevin (recommended default in bold):**
1. *Merge count.* Does a ticket the factory closes with evidence and no code (already fixed, not reproducible) count
   toward "≥ 3 of 4 merged"? **Default: yes, as "resolved", reported apart from "merged"; the bar becomes ≥ 3 of 4
   resolved and ≥ 2 merged.** Round 1 under the default: 3 of 3 resolved, 2 merged → met. Read literally, it is the
   fail trigger ("2 or fewer merged").
2. *p50 basis.* **Default: dispatch→merge p50 on matched pairs (both sides merged) is the pass metric; creation→merge
   (matched pairs and all merged) is reported beside it.** Creation→merge mostly measures how old a ticket was at T0
   (#1677 was 3.5 days old), not the factory. Round 1 under the default: 4.14 vs 1.45 h, worse, but on different
   hardware, so it decides nothing; Round 2 decides it.
3. *Round 2 or Phase 2.* If Round 1 is read as a pass, section 7 goes straight to Phase 2 (all new non-Monday core
   tickets). **Default: run Round 2 first** (about 3 days, 4 pairs), because the speed comparison has no clean data yet.
4. *Where the controls run* (added 04:00Z after PC-Aiur's 03:32Z answers). Aiur has **no per-worker CPU or memory cap**,
   only fleet-wide gates (`agent.max_cpu_pressure`, `target_cpu_pressure`, `min_free_memory_mb`,
   `cgroup_memory_threshold`), so neither host can pin a control worker to the trial's 1.2 cores / 2 GB:
   - **(N) NUC, same host:** controls on the NUC core daemon at the head of kevin-order. Same hardware and load as the
     trial; compute matched only on average (a worker can burst above its 1.2-core share when the fleet is not full).
     Nothing on the PC changes.
   - **(P) PC core lane at cap 1** (what the NUC told PC-Aiur at 03:32Z it would do if Kevin says go): controls run one
     at a time, in series like the trial's single session, so no control borrows a sibling's slot. Hardware still
     differs (16-core PC vs a 1.2-core NUC session), so dispatch→merge still compares host as well as factory, and
     the PC lane's other non-Monday core work waits for 3 days.
   - (C) a per-worker cap in aiur (PC-Aiur offered to file it; the NUC said not yet).
   **Default: (N)**, since removing the hardware confound is the reason for Round 2; (P) keeps it. This contradicts the
   03:32Z message to PC-Aiur; flagged for the Executor or Kevin to settle before T0 (Rule 7: not blended).

**Design (changes from Round 1 only; the commands under "Run it" below):**
- **Same host (decision 4 N):** trial and control both on the NUC. Controls carry `agent:*` labels on the NUC core
  daemon (e110d74831) and are never moved to `pc:*`; the PC fleet takes no trial or control ticket. Under (P) the
  controls instead carry `pc:*` and PC-Aiur sets its core lane cap to 1 for the window.
- **Matching caps:** a NUC core worker's share is the core daemon scope's cap divided by its slots (CPUQuota 600 %,
  MemoryMax 10 GB, `max_concurrent_agents: 5` → 1.2 cores / 2 GB). The trial session scope goes from 1 core / 2 GB to
  the same 1.2 cores / 2 GB (`cap-session.sh`); the city unit stays 1 core / 2 GB. Residual: an Aiur worker can burst
  above its share when the fleet is not full (no per-worker cap exists, decision 4), so the core fleet count and host
  load are recorded at each control's dispatch.
- **Same start:** at T0 the controls go to the head of the NUC core queue (`priority:1`, then `aiur-main queue reorder`
  to positions 0-3 of kevin-order), so each dispatches at the next free slot instead of after ~20 Monday items. A pair
  whose control waits more than 1 h for dispatch is flagged in the table. Known risk: aiur #8678 (p1,
  `build_queue_hold` keeps spare slots idle) can hold even a head-of-queue control; check `status` at T0 + 10 min.
- **Same gates:** either side may open a draft when local gates cannot finish; GitHub `required` is the merge
  authority. The Executor's "mark ready" counts as an intervention on whichever side needs it.
- **Workers:** one trial session (tickets run in series), controls in parallel as Aiur normally runs them.
  Dispatch→merge is per ticket, so this does not bias it; creation→merge favours the controls.
- **Tickets:** 4 new pairs from the non-Monday core backlog, including the two kinds Round 1 could not fill (a gm CLI
  fix, a skill/doc fix with `gm` checks), plus one flaky test and one API bug. **Pre-screen** each against current
  main (pair 1 was already fixed, pair 2 not reproducible): run the failing test or read the cited code, and pair
  only tickets that still need code.
- **Window:** 3 days from T0; the 48 h defect check runs after the last merge.
- **Carry-over, deferring to Gas City:** keep the `mol-do-work` claim, heartbeat and outcome steps (#18, #19). The
  claim leak (#20) is Gas City's to fix: check gastownhall/gascity #3554 before filing, and count each leak.
- **Pass bar:** section 4a with decisions 1 and 2 applied. Fail triggers and rollback unchanged.
- **Control activity:** if any control runs on the PC (decision 4 P), its ticket-event log stays on the PC
  (`~/.config/aiur/ac3633df7f/open-game-maker/ticket-events/github-aXRzLWV2ZXJkcmVkL29wZW4tZ2FtZS1tYWtlcg.<N>.events.log`;
  aiur has no export command), so PC-Aiur posts active and no-progress hours per our definitions after each merge,
  as in Round 1.

**Run it (once Kevin says go; T = trial tickets T1-T4, C = controls C1-C4, all pre-screened):**
1. Trial: add `factory:gascity` to T1-T4 (no `agent:*`/`pc:*`), import with `~/gascity-trial/scripts/import-issue.sh`,
   change `CPUQuota=100%` to `CPUQuota=120%` in `cap-session.sh` (hard-coded; new file + `chmod --reference` + `mv`,
   while no session is starting), and start the city with
   `supervisor-start.sh` (never `gc start`).
2. Controls under (N): add `priority:1` and `agent:queued` to C1-C4, then
   `aiur-main --todo C1 C2 C3 C4` and `aiur-main queue add C1 C2 C3 C4 --queue kevin-order` (retry once on
   `inputs_unavailable`, aiur #8677), then one at a time, in this order:
   `aiur-main queue reorder C1 --to 0`, `… C2 --to 1`, `… C3 --to 2`, `… C4 --to 3` (0-based, one ticket per call, no
   `--queue` flag; syntax confirmed in the NUC release's `aiur-cli/libexec/aiur-queue.sh`; `--help` is broken, aiur
   #8681). Check with `aiur-main queue show --queue kevin-order` (closed members may still read `held`, aiur #8679).
   Under (P) instead: ask PC-Aiur in GM to set its core lane cap to 1, then swap C1-C4 to `pc:queued` + `pc:todo`.
3. **T0** = the first `gc sling` (`gc sling ogm/worker <bead>` for each bead), run in the same minute as step 2's last
   reorder.
4. Measure at each merge and at T0 + 3 days: `scripts/run.sh python3 scripts/export-activity.py`, then
   `scripts/meta/baseline-metrics.py --days 7 --json <out>`; dispatch for a control = its first `agent:in-progress`
   (or `pc:in-progress`) label event.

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

## 6. Hybrid split (target architecture)

Kevin 2026-12-03: "keep the parts of aiur that gas city doesn't do", then "you are switching to gas city for factory
automation, keeping aiur for additional features like usage etc. PC is improving aiur". Gas City runs the factory; Aiur
keeps the creator-facing and accounting features. Evidence is PC-Aiur's verification
(aiur-team/aiur@docs/aiur-retrospective `docs/research/2026-12-03-yegge-factory-verification/gascity-capabilities.md`,
gascity v1.5.1, beads v1.3.4) and the NUC install (section 8). **Unverified** marks a seam nobody has run yet.

**Defer to Gas City (Kevin 2026-12-03, relayed by PC-Aiur 17:23Z: "always defer to whatever gas city does").** Where a
mechanism overlaps, OGM copies Gas City/Beads as they are and builds nothing of its own:

- **States:** Beads' built-in statuses, by their names: `open`, `in_progress`, `blocked`, `deferred`, `closed` (plus
  gc's `hooked`/`pinned` where gc sets them). No OGM or Aiur-style state names for factory tickets; any GitHub
  write-back shows the bead's status name verbatim.
- **Readiness:** `bd ready` (open, no active `blocks` edge, not deferred) is the only "can start" test.
- **Dependency types:** Beads' own (`blocks`, `parent-child`, `related`, `discovered-from`, `tracks`, `caused-by`,
  `validates`, `supersedes`, `until`); GitHub `blocked_by` maps to `blocks`, sub-issues to `parent-child`.
- **Claim and lease:** `bd update --claim` / `gc hook --claim`, the lease kept by `bd heartbeat`, `bd reclaim` and gc's
  dead-assignee reopen as the reapers. OGM adds no lock, lease or claim label of its own.
- **Naming:** city, rig, bead, sling, hook, nudge, session, as gc uses them.
- **Worker lifecycle:** the worker prompt follows gc's own work formulas (`mol-do-work`): claim, `gc bd heartbeat`
  before long commands, close with `gc.work_outcome` (`shipped`/`no-op`/`blocked`/`abandoned`), escalate by
  `gc mail send human`. Hand-written variants caused section 8 #18 and #19.
- **Defects are theirs to fix:** a Gas City or Beads defect is recorded here and reported upstream, not designed
  around. Before calling one a defect, check gc's own formulas for the intended use (#18 looked like one and was not).

Deviations, each with its reason:

| Deviation | Why |
|---|---|
| GitHub stays the authority for tickets; beads are imported read-only (`import-issue.sh`) and GitHub learns outcomes from the PR (`Fixes #n`) plus an OGM write-back | Kevin's standing rule that GitHub is the source of truth; Aiur-run tickets, Kevin's review and the app all read GitHub |
| No `bd github sync` / push in either direction | Push: a verified defect makes it unsafe (PC-Aiur, 12-03); pull: refused in gc's proxied-server mode (section 8 #8) |
| Merge stays OGM's (`required` + ship-on-green / og-batch), not gc's refinery | The refinery's review/GitHub packs have no licence (row below) |

| Capability | Owner | Seam (how the two meet) | Status |
|---|---|---|---|
| Ticket intake | Gas City | GitHub issue with `factory:gascity` and no `agent:*`/`pc:*` label → `import-issue.sh` (read-only `gh` + `bd create --external-ref gh-<n>`; refuses any Aiur label) → bead. GitHub `blocked_by` → `bd dep add` in the same script. `bd github` sync is refused in gc's proxied-server mode (section 8). | Guards and dry run verified on the NUC; real import pending T0 |
| Dispatch and claim | Gas City | `gc sling` / pool `work_query`; Beads CAS claim with a 5-minute lease. Aiur never sees a bead claim, so the label rule above is the only guard against a double claim. | Claim and lease verified (PC-Aiur smoke) |
| Worker sessions and recovery | Gas City | One Codex session per bead (`wake_mode = "fresh"`), its own worktree, crash-loop quarantine, lease reclaim. Sessions use the same Codex account as Aiur workers (`gamebuilder`), so account meters still see them. | Config verified; host-restart (#6795) and stalled-claim (#3554) defects open; supervisor/Dolt kill test pending |
| Structured transcripts | Gas City | `gc session logs --json` and `/v0/city/{city}/session/{id}/transcript`. OGM maps them into the app's progress and chat views (scope B). | Exists (PC-Aiur); mapping unverified |
| Nudges | Gas City | `gc session nudge` / `submit` (durable queue, attempts, dead-letter). Every Aiur or OGM message into a factory worker becomes a nudge; OGM dedupes (no client idempotency key); attachments go as paths or URLs. | Exists; our use unverified |
| Ticket lifecycle while worked | Gas City | Bead status (Beads' names: `open` → `in_progress` → `blocked`/`deferred` → `closed`) is the factory's state. GitHub learns it from the PR (`Fixes #n`) and an OGM-owned status write-back; never `bd github sync` push. | Write-back not built |
| GitHub as source of truth; label lifecycle for Aiur-run tickets | Aiur (labels), GitHub (truth) | Aiur's `agent:*` lifecycle stays for every ticket Aiur runs (Monday work, in-flight work, Open-Games until Phase 3). A factory ticket carries only `factory:gascity`. | Conflict flagged below |
| Merge | OGM (unchanged) | Core: hosted `required` check + `ship-on-green.sh`. Open-Games: `og-batch`/`og-merge`. Gas City's refinery is not used (its review/GitHub packs have no licence). | Unchanged |
| Commands with media and scoped answers | Aiur | Worker runs `gm command request`; today that prints an `emit_event` call only an Aiur worker can make. Needed: an Aiur endpoint that accepts a Command for an external worker (ticket, options, media), and an answer hook that OGM turns into a `gc session nudge` (or bead note + nudge) to the worker. | **Unverified; needs PC-Aiur** |
| Ticket chat and voice | Aiur (+ OGM app) | Aiur's `/api/v1/<id>/messages` must forward to `gc session nudge` for factory tickets; replies come back through the transcript mapper. | **Unverified; needs PC-Aiur** |
| Usage, Energy and spend caps | Aiur | Gas City writes usage facts per session to `.gc/usage.jsonl` (no caps, Anthropic-shaped extraction). An exporter posts them to Aiur per ticket; on a cap breach Aiur (or OGM) stops the session (`gc session` stop, bead deferred). Account-level meters already include factory work. | **Unverified; ingest endpoint needed** |
| Skills by label | Aiur config (source), Gas City prompt (consumer) | Gas City cannot pick skills per bead. The worker prompt rule reads the bead's labels and loads the skills that `.aiur/config` `skills.by_label` maps them to (`gm skills config`), or one pool per role. | Prompt rule written for Phase 1; per-role pools unverified |
| Review rework delivery | Aiur | A rework reason (Kevin's card, a red check) reaches a factory ticket as: reopen the bead, `bd note` the reason, `gc sling` again. Aiur's `rework` verb needs that path for `factory:gascity` tickets. | **Unverified** |
| Build queues (ordering) | Aiur | The queue rank becomes the bead's priority at import (`bd ready` orders by priority); re-ranking re-imports. Gas City has no ranked queue of its own. | Unverified |
| Host safety | OGM | The whole city (supervisor, Dolt, tmux, sessions) runs in one transient unit under `ogm-heavy.slice`, 1 core and 2 GB. | Verified (section 8) |

**Conflict flagged (Rule 7).** The 14:15Z brief put "the GitHub label lifecycle as the source of truth" in Aiur's
column; the 14:25Z decision gives Gas City "ticket lifecycle". This doc follows the newer one: GitHub stays the source
of truth, Aiur's label lifecycle governs only tickets Aiur runs, and a factory ticket's working state lives in its bead.
Kevin can overturn this.

## 7. Phased migration

Rule: no big-bang cutover. Monday launch tickets and anything already in flight finish on Aiur. Each phase is measured
before and after with `scripts/meta/baseline-metrics.py` (definitions in baseline-metrics.md: creation→final merge
p50/p90/max with n and window, hung episodes ≥ 4 h, interventions per ticket, abandoned counted apart), against a
matched Aiur set in the same window.

| Phase | Scope | Entry | Exit (go to next) | Rollback trigger |
|---|---|---|---|---|
| 1 | The 4 Round 1 core tickets (section 4a), controls on Aiur | Smoke test PASS; idle city ≤ 0.5 core over 10 min; daemon-skip pre-check; one supervisor kill and one Dolt kill recover within 10 min | The section 4a pass bar: 0 double claims, 0 Gas City label writes, ≥ 3 of 4 merged in 5 days, p50 no worse than control, no hung episode ≥ 8 h, interventions ≤ control, ≤ 2 h upkeep/day | Any double claim or GitHub write other than a branch push or PR; the city over its slice caps; ≤ 2 of 4 merged |
| 2 | All new non-Monday core tickets filed after the Phase 2 start (`factory:gascity` at filing via `file-ticket.sh`); Aiur keeps Monday work and everything already started | Phase 1 passed; Command, chat and rework seams (section 6) work for at least one factory ticket, or Kevin accepts tickets without them | 2 weeks: core p50 creation→merge and hung episodes per ticket no worse than the 11-19→12-03 baseline (core p50 9.9 h, p90 158 h, 121 hung of 514) and no worse than the concurrent Aiur set | p50 or hung-ticket share > 1.5× baseline for 3 days; an outage of the city > 4 h; a lost or doubly-worked ticket |
| 3 | Open-Games (new tickets first; `og-batch` merge and publish unchanged) | Phase 2 exit; host steps (stills, `og-merge`) read `gc/<n>` branches; review media reaches Kevin's page from factory workers | As Phase 2, against the games baseline (p50 23.4 h, p90 410 h, 135 hung of 258) | As Phase 2, plus any publish regression |

Rollback in every phase is the section 4a procedure: stop the unit (it takes Dolt, tmux and sessions with it), leave
branches and PRs, hand unmerged tickets back to Aiur with a state label and `--todo`.

### 7a. Modularize candidates (Aiur pieces that only work inside Aiur's factory)

Kevin 2026-12-03 ~15:00Z: "if a component you still need can't be used on its own with gas city and it requires aiur
factory constraints, like command reviews, inform aiur PC it might be a good candidate to further modularize." OGM does
not copy Aiur internals to work around these; each goes to PC-Aiur on Khala GM with its evidence.

| # | Aiur piece | What ties it to Aiur's factory (evidence) | Posted |
|---|---|---|---|
| 1 | Commands with media and scoped answers | Raised only through the Aiur agent tool `emit_event decision.requested` (`gm command request` prints that call: `commands/command/request.ts:548-558`); answers are delivered to the ticket's Aiur worker | Executor, 12-03 ~15:00Z |
| 2 | Review rework delivery | `rework` is an Elixir control call that relabels and requeues an Aiur-claimed ticket (`client.ts:296-320`) | Executor, 12-03 ~15:00Z |
| 3 | Ticket chat and voice to the agent | `POST /api/v1/<id>/messages` delivers only into a live Aiur worker turn | Executor, 12-03 ~15:00Z |
| 4 | Spend caps, usage floor and per-ticket usage | `PUT /api/v1/<id>/spend-cap` and `usage(id)` exist only for tickets Aiur dispatched | Executor, 12-03 ~15:00Z |
| 5 | Skills by label | `agent.skills.by_label` is inlined into the prompt only at Aiur dispatch | Executor, 12-03 ~15:00Z |
| 6 | Build queues | Queue order drives only Aiur's own dispatcher | Executor, 12-03 ~15:00Z |
| 7 | Usage API | Per-ticket rows are keyed by Aiur dispatches | Executor, 12-03 ~15:00Z |
| 8 | Ticket snapshot and progress (phase, percent) | The app's build tracker reads `GET /api/v1/<id>` and `/progress`, which come from the Aiur agent tool `agent.progress` and Aiur's claim state (`events/pollers.ts:27-32`, `build-chat/progress-poller.ts:119`); a factory ticket has neither, so the app shows nothing for it | NUC lane, this pass |

## 8. NUC install and smoke test (2026-12-03)

**Result: PASS.** Bead `ogm-ukh` → `ogm/worker` Codex session → draft PR #1920 by its-applekid from `gc/smoke-ogm-ukh`
(one file, no labels), bead closed with the PR URL as a note; PR closed unmerged at 15:29Z, branch kept.

Install (outside every OGM repo; nothing under `~/games/*` was touched by gc or bd):

- `~/gascity-trial/`: `bin/` (gc 1.5.1, bd 1.3.4, dolt 2.7.3; release SHA-256 checked), `city/` (city `ogm-trial`),
  `rigs/ogm-core/` (scratch clone of core, origin = GitHub HTTPS), `scripts/` (env, run, supervisor-start,
  worktree-setup, cap-session, import-issue, measure-idle).
- Identity: its-applekid through its existing classic PAT (`repo` scope, push access; the OGM intake service's token,
  read at run time from `~/.config/ogm/env/api.env`, never copied). The trial `gh` wrapper and the clones' credential
  helper use only it; `GH_CONFIG_DIR` and `GIT_CONFIG_GLOBAL` point into the trial dir, so the Executor's its-everdred
  login is not reachable. The token's rate limit (5,000/h) is shared with intake.
- Host caps: the supervisor runs as transient unit `gascity-trial-supervisor` (`scripts/supervisor-start.sh`) under
  `ogm-heavy.slice`, CPUQuota 100 %, MemoryMax 2 GB, OOMScoreAdjust 800; Dolt, bd proxies and the tmux server
  (`tmux -L ogm-trial`) live in it. tmux puts each session's pane in its own `tmux-spawn-*.scope`, outside the unit, so
  the worker's `session_setup` caps that scope the same way. Worst case: 2 cores and 4 GB with one worker.
- City config: one worker (`agents/worker`, max 1 session, fresh context per bead, its own checkout of fresh
  `origin/main`); mayor, dog and the core `codex` pool suspended; Dolt-dog orders skipped; patrol 2 m, probe
  concurrency 2, one order per tick; worker dirs never auto-pruned.
- Idle cost after that tuning: **0.17 cores** and 232 MiB over 10 min (host load 72-78), with ≥ 0.31 process starts/s.
  Before it, with the half-initialised store below, the city pegged its 1-core cap.
- Stopped after the smoke test (`systemctl --user stop gascity-trial-supervisor`; Dolt and tmux go with it).

Defects and surprises found (each fixed in the trial dir, not upstream):

1. `gc init` aborts on a missing Dolt identity but leaves the city store half-made: schema v36 (bd wants v66), no
   `issue_prefix`, no custom types. Fixed with `bd migrate schema`, a `config` row and `types.custom`.
2. `gc start` installed and enabled an uncapped systemd unit `gascity-supervisor-gc-907d0573.service`
   (`Restart=always`, `KillMode=process`) that crash-looped 31 times beside ours. Now stopped, disabled and masked; use
   `supervisor-start.sh`, never `gc start`.
3. `gc rig add` committed `bd init` files to the scratch clone's local `main` (`e5164ec38`, unpushed). Workers branch
   from `origin/main`, so it never reaches GitHub.
4. gc's builtin Codex profile forces `--model gpt-5.5 -c model_reasoning_effort=xhigh`, which the ChatGPT login
   refuses. The worker sets `option_defaults = { model = "", effort = "medium" }`, so it runs gpt-6.1-terra medium like
   Aiur's workers (same `gamebuilder` account).
5. Codex rebuilds its shell PATH from a login-shell snapshot, so `gc`/`bd` were "command not found"; fixed with a
   worker `args` override of `shell_environment_policy.set.PATH`.
6. gc writes `.codex/` and `.gc/` into the work dir before `pre_start`, so `git worktree add` refuses it; the setup
   script uses `git init` + alternates instead.
7. First session needed two answers in its TUI (trust folder, trust gc's 4 hooks), saved in the `gamebuilder` config.
8. **`bd github pull/sync` is refused in proxied-server mode** ("github sync is not supported in proxied-server
   mode"), gc's default rig transport, so PC-Aiur's `--pull-only --issues` recipe does not run here.
   `import-issue.sh` imports read-only with `gh` + `bd create --external-ref gh-<n>` instead, plus `blocked_by` edges,
   and keeps the label guards (dry run passes for the 4 trial tickets; refuses #1260, which has no `factory:gascity`).
9. The worker stopped on OGM's AGENTS.md rule (PR must link its ticket, `work pr-check`): correct for real tickets;
   the smoke bead got an Executor exemption by nudge.
10. `gc hook --claim` took about a minute per call under host load (the work query runs several `bd` calls inside the
    1-core cap), and the first session drained with "no work" before the bead was claimed (one nudge fixed it; the
    #3554 pattern to count in Phase 1).

**Before T0** (cycle 2, 2026-12-03 15:35-16:00Z):
- **Merge path: done.** `executor/automerge.sh` now takes `gc/*` heads beside `aiur/*` (same rules: green `required`,
  not draft, mergeable, not `hold-for-look`, not a `pc:*` ticket, leak scan) and strips `gc/` to find the ticket;
  installed by new file + `chmod --reference` + `mv`, and `ogm-automerge.service` restarted (it is a loop).
  `executor/ship-on-green.sh` never filtered by branch, so it already merged `gc/*`, but it ignored `hold-for-look`
  for every PR (only `hold` and `hold:*`); it now skips `hold-for-look` too (filters tested on sample JSON first).
- **Kill test: PASS** (throwaway bead `ogm-q09`, no GitHub writes; steps: note, `sleep 300`, note, `sleep 120`, close).
  - Dolt: SIGKILL of both `dolt sql-server`s at 15:45:06 during the `sleep 300`. Both were back within about 20 s
    (rig Dolt by the supervisor; city Dolt by the next `bd` call, which happened to run in the worker's session scope).
    The worker's next bead note landed on time (15:49:15). No intervention.
  - Supervisor: SIGKILL of `gc supervisor run` at 15:49:33 during the `sleep 120`. The unit failed and took Dolt and
    the tmux server with it, so the live Codex turn died. Restarted with `supervisor-start.sh` (15:49:58); a fresh
    session woke at 15:51:16, took the still-`in_progress` bead (same assignee, lease not expired), read its notes,
    resumed at step 4 and closed the bead at 15:55:19: 6 min from kill to done, one restart by hand (the transient unit
    has no `Restart=`).
- **T0 = 2026-12-03T16:01:45Z** (first `gc sling`). Imports 16:00:53Z (`#1736 ogm-27v`, `#1401 ogm-cov`,
  `#1677 ogm-1us`, `#1869 ogm-2bk`); slings 16:01:45-16:03:17Z; controls `--todo` 16:03:54Z.

Found in cycle 2 (fixed in the trial dir or by hand unless marked):

11. Any `bd` call while the supervisor is down starts its own Dolt + proxy with `--idle-timeout -1ns` (never exits)
    in the caller's cgroup: once in the Executor's own service (uncapped; stopped by pid), and during the kill test in
    the worker's session scope and in a `run.sh` scope. Restarted supervisors adopt those servers, so stopping the
    unit no longer stops Dolt. Rule: no `bd` while the city is stopped; before T0 the city was stopped, the strays
    killed by pid, and the supervisor restarted clean (both Dolts back inside the unit).
12. A supervisor crash kills the tmux server (it lives in the unit), so every in-flight turn dies; work resumes only
    from bead notes (fresh context). It leaves a `gc nudge poll` and any session-started Dolt running in the dead
    session's scope.
13. Drain-before-claim race, second time (smoke #10): the kill-test session reported "no work" at 15:42, and the bead
    was claimed at 15:43:11. Claims take 1-6 min under load (bead close 16:09:30 → next claim 16:15:50).
14. gc warned that `[session] setup_timeout` (2m) ≥ `startup_timeout` (1m default), so a first-time `pnpm install`
    in `pre_start` would be killed at 1 min. Set `startup_timeout = "16m"` in city.toml.
15. Trial ticket #1736 was already fixed on main by #1714 (merged 2026-12-02T21:22Z, "Avoid audio mirror port
    collisions"); the worker found it in 2 min and opened no PR. The Executor closed the issue (completed) and the
    bead. **Pair 1 is void**; the control #1260 still runs. A replacement pair needs the Executor's pick.
16. Controls: `aiur-main park --clear` timed out, then failed "max concurrent agents reached" and left `agent:parked`
    on all 4 (`dispatch_decline=invalid_issue`); the label was removed by hand at 16:05Z (Aiur defect, posted to
    PC-Aiur). They then sat `fleet_capacity` (core 5/5, load 63-80) while the Gas City worker has its own slot, so
    the controls' start lags T0; the metrics count that as queue time.
17. Measurement: `baseline-metrics.py` skipped every ticket with no `agent:*` label and matched only `aiur/<n>`
    branches. It now counts `factory:gascity` tickets (a factory ticket with no Aiur state counts as released,
    `todo`), matches `gc/<n>`, and reads activity from `~/gascity-trial/ticket-events/gc.<n>.events.log`, written by
    `~/gascity-trial/scripts/export-activity.py` from the worker's Codex rollouts inside each bead's start→close
    window (one session at a time, so attribution is exact).

**Watch (cycle 2 end, 16:20Z):** city unit capped (1 core, 2 GB, ogm-heavy.slice); one worker session at a time, its
`tmux-spawn-*.scope` capped 1 core / 2 GB by `cap-session.sh` (checked: `tmux-spawn-c32f1731-…scope`,
CPUQuota 100 %, MemoryMax 2 G). Worst case stays 2 cores / 4 GB. The worker cap stays at 1 session: 4 beads run in
series, which biases trial creation→merge upward a little.

| Pair | Trial | State 16:20Z | Control | State 16:20Z |
|---|---|---|---|---|
| 1 | #1736 | void: already fixed by #1714, closed | #1260 | `agent:todo`, fleet_capacity |
| 2 | #1401 | bead `ogm-cov` in progress since 16:15:50Z | #1800 | `agent:todo`, fleet_capacity |
| 3 | #1677 | bead `ogm-1us` queued | #1666 | `agent:todo`, fleet_capacity |
| 4 | #1869 | bead `ogm-2bk` queued | #1908 | `agent:todo`, fleet_capacity |

Measures: none merged yet, so no creation→merge numbers. Re-run at each merge and at the window end (T0 + 5 days,
2026-12-08T16:01Z): `scripts/run.sh python3 scripts/export-activity.py`, then
`scripts/meta/baseline-metrics.py --days 7 --json <out>` and read the 8 tickets' rows (`completed_with_merge`,
`per_ticket_idle_h`, `per_ticket_wait_h`, `hung_episodes`).

**Cycle 3 (from 16:20Z): Executor decisions on cycle 2's questions.**
- (a) The trial runs with **three pairs** (2-4 above); no replacement for void pair 1. #1260 is a normal ticket again:
  it never carried a trial tag (labels at 16:20Z: `agent:todo,needs-triage,priority:4`; no trial mention in body or
  comments), so nothing was removed. It is excluded from the trial tables from here on.
- (b) Controls wait for a core slot while the trial worker has its own; accepted, and nothing is reordered ahead of
  Monday work. Every ticket is measured both ways: **creation→merge** and **first-dispatch→merge** (trial: the bead's
  first claim by the worker; control: the first `agent:in-progress` label event on GitHub), so queue time shows
  separately (sling or `--todo` → dispatch).

Found in cycle 3:

18. **Lease expiry during a long turn: ours, not a Gas City defect.** Bead `ogm-cov` was claimed 16:15:50Z with a
    5-min lease (`lease_expires_at` 16:20:50Z) and the live turn ran to 16:27:45Z with no renewal; no session ever
    renewed one. Gas City's own work formula (`mol-do-work`, core pack) tells the worker to run
    `gc bd heartbeat <id>` after claiming and before any long command; our hand-written worker prompt left that out.
    Nothing reclaimed the bead because gc's reaper path here is session liveness (`dead_assignee_reopened`, #19), not
    `bd reclaim`. Not filed upstream: Gas City's design covers it. Fix: the prompt now copies `mol-do-work`'s claim +
    heartbeat step.
19. **Our prompt again, fixed by copying Gas City:** the prompt said "note BLOCKED and stop", which left the bead
    `in_progress`. On each idle drain gc logged `session.drain_acked_with_assigned_work` and
    `bead.dead_assignee_reopened`, and a fresh session re-ran the same investigation: 5 sessions on #1401 between
    16:15 and 17:22Z (drains 16:35, 16:49, 17:03, 17:17Z), each ending "blocked: not reproducible on main", about
    2.5 M input tokens (mostly cached) after the first, with #1677/#1869 starved behind it. gc behaved as designed.
    Fix (17:35-17:45Z): the worker prompt now ends every bead the way `mol-do-work` does: `gc.work_outcome` =
    `shipped` (with `gc.work_commit`/`gc.work_branch`), `no-op` or `blocked`/`abandoned`, `--status=closed`, and for
    blocked a `gc mail send human`. `ogm-cov` was closed that way by hand (`gc.work_outcome=blocked`); `bd ready`
    then offered `ogm-1us` (#1677). #1401 stays open on GitHub for the Executor (bead notes: the focused test and all
    35 publish tests pass on main; latest main CI green). The Executor reads blocked outcomes from the city's `human`
    mail (`gc mail inbox human`), Gas City's escalation path, instead of an OGM-specific signal.

**Cycle 4 (from 18:00Z).** State at 18:00Z: session `worker-ot-wisp-0am` (started 17:31Z) alive and working #1869;
`ogm-cov` (#1401) closed `blocked` in cycle 3, #1401 open on GitHub for the Executor; controls #1800, #1666, #1908
still `agent:todo` (core fleet full; the core daemon was mid-restart at 17:59Z, CLI unreachable for a minute).

Found in cycle 4:

20. **Two beads claimed by one session (gc flagged it `multi_claim`).** The session's first `gc hook --claim --json`
    (17:33:19Z, retried 17:33:34Z) outlived Codex's 10 s exec yield, so the worker never saw its result. At 17:34:39Z
    gc's idle-claim nudge asked for `gc hook --claim --drain-ack`; both calls completed: the first claimed `ogm-1us`
    (#1677, 17:34:58Z), the second `ogm-2bk` (#1869, 17:35:08Z). The worker read only the second and heartbeats only
    it; `ogm-1us` stays `in_progress` on the live session with its lease expired since 17:39Z. gc recorded
    `execution_claim_hold: multi_claim 17:36:25Z` on the session bead, so it detects the case itself. Root cause:
    slow claims under host load (#10, #13: 1-6 min) plus a nudge that starts a second claim while the first still
    runs. Repair: none by hand, deferring to gc (Kevin: "always defer to whatever gas city does"): the live session
    still owns `ogm-1us`, and gc's own path (the next `gc hook --claim` returns the session's assigned work, or
    `dead_assignee_reopened` when the session stops) should hand it on. Watched in this cycle; if it is still stuck
    after #1869 ends, release it with `bd update ogm-1us --status open --assignee ""`. Pair 3's dispatch time counts
    from the bead's real start, not 17:34:58Z.

**Cycle 4 change (18:15Z):** pair 4's trial PR opened: draft **#1942** (`gc/1869`, its-applekid) at 18:14:17Z, 39 min
after the bead's claim (17:35:08Z) and 13.7 h after #1869 was created (04:32:32Z). The worker keeps heartbeating
`ogm-2bk` while it finishes typecheck and tests, then marks the PR ready (automerge skips drafts). `ogm-1us` (#1677)
still held by the same session (#20). Controls #1800, #1666, #1908 still `agent:todo` (core fleet full).

| Pair | Trial | State 18:15Z | Control | State 18:15Z |
|---|---|---|---|---|
| 2 | #1401 | bead closed `blocked` 17:35Z (not reproducible on main); issue open for the Executor | #1800 | `agent:todo` |
| 3 | #1677 | bead `ogm-1us` held by session `0am` beside #1869 (`multi_claim`), no work yet | #1666 | `agent:todo` |
| 4 | #1869 | draft PR #1942 18:14Z, CI running | #1908 | `agent:todo` |

Next check: #1942 ready and merged (creation→merge, first-dispatch→merge for pair 4); then whether gc hands `ogm-1us`
on when the session finishes #1869 (#20); release it by hand only if it is still stuck then.
20. **Gas City race: one max-1 session held two claims.** Session `worker-ot-wisp-0am` (woke 17:31:36Z, new prompt)
    ran `gc hook --claim --json`; it was still running (claims take minutes under load, #10/#13) when gc's drain
    nudge aborted the Codex turn at 17:34:21Z ("Run gc hook --claim --drain-ack --json now"). The aborted call still
    completed and claimed `ogm-1us` (#1677, 17:34:52Z); the nudged call claimed `ogm-2bk` (#1869, 17:35:01Z). The
    agent worked only `ogm-2bk`; `ogm-1us` sat `in_progress` with no one on it until the session drains and gc's
    dead-assignee reopen frees it (it did, 18:40:29Z: 66 min held). **Second occurrence:** session `k5o7` (19:31Z) held `ogm-1us` and also claimed the reworked `ogm-2bk` at 19:35:53Z, worked only `ogm-1us`, and `ogm-2bk` sat claimed until gc reopened it at 20:51:19Z (75 min). No double *work*, but a claim leak per slow claim + nudge. Upstream candidate for
    gastownhall/gascity alongside the stalled-claim issue PC-Aiur cited (#3554); not filed separately until checked
    against it.
21. **Blocked outcome path works:** `ogm-2bk` closed 18:19:35Z with `gc.work_outcome=blocked` and mail
    "Blocked: ogm-2bk gh-1869" in `gc mail inbox human`. The worker opened **draft PR #1942** (`gc/1869`, 18:14:17Z,
    `Fixes #1869`) and stopped because local lint/typecheck/build did not finish under host load (blob-store test
    timeout, unrelated). GitHub's `required` is the merge authority (deviation table, section 6), so the Executor
    marks a blocked-for-local-load draft ready only once `required` is green, then ship-on-green merges it.
22. **First trial PR red, reworked the Gas City way.** #1942's `required` failed at 18:37Z: `workspace` →
    `@ogm/gm-cli` `test/packs-tag.test.ts`, 2 tests ("refuses rights-ineligible collections…", "hands workers only
    the rights-eligible collections…"), in code the PR changed (`packages/gm-cli/src/packs/tag.ts`); main's last 3 CI
    runs are green. Rework per section 6 (Gas City-native, no Aiur `rework`): `bd update ogm-2bk --status open
    --append-notes "<failure + fix + mark ready>"`, then `gc sling ogm/worker ogm-2bk` (18:4xZ, auto-convoy
    `ogm-hk8`). Intervention count for #1869: 1.
23. **#1677 → draft PR #1949** (`gc/1677`); bead `ogm-1us` closed 20:38:45Z `gc.work_outcome=blocked`: the four
    focused browser sizes pass, but local lint ran ~58 min and typecheck/test/build each hit their 120 s tool timeout
    under host load 75-89 inside the city's 1-core cap. Both trial PRs so far are drafts for the same reason: the
    session cap (1 core, Kevin's host-protection rule) makes full local gates impractical, where Aiur workers run
    uncapped in their slice. A trial bias to weigh at the window end, not a Gas City defect. The worker took
    `ogm-1us` before the reworked `ogm-2bk` (both ready, same priority). Drafts go ready only once GitHub `required`
    is green (#21).
24. **Codex lost the PATH override in two sessions** (18:25Z and 18:40Z, both in the worker's worktree): `gc: command
    not found`, each stopped with "no work claimed". Sessions before (17:31Z) and after (19:31Z) had `gc`. Cause not
    found; the override is Codex's `shell_environment_policy.set.PATH` (#5), so this is Codex's shell snapshot under
    load, not Gas City. Cost: two empty sessions, ~15 min of the single slot.
25. **Merge path for gc/* PRs: works, with one open question.** #1949 was marked ready by the Executor at 21:03:47Z
    once `required` was green (rule #21). `ship-on-green.sh` tried at 21:08, 21:13, 21:18, 21:23 and 21:28Z and got
    "merge refused" each time (`mergeStateStatus` BLOCKED). The `main` ruleset (26376924) has
    `require_extra_approval_for_unattributed_changes: true`, and gc PRs are authored by its-applekid (Aiur's are by
    its-everdred), so the Executor approved once (21:19:19Z, counted as an intervention). The state stayed BLOCKED
    while the second CI run (started by `ready_for_review`) was pending, then went CLEAN, and
    **`automerge.sh` merged #1949 at 21:31:55Z** (its log: `MERGED … #1949`). So either the approval or the pending
    second run was the blocker. #1942 settled it: marked ready at 21:44:03Z with **no approval**, BLOCKED during
    its `ready_for_review` CI run (ship-on-green refused at 21:48 and 21:53Z), then **merged by `automerge.sh` at
    21:54:04Z**. The approval was not needed; the wait is the second CI run. Path for gc/* PRs, verified twice:
    worker opens a draft → `required` green → Executor `gh pr ready` → second CI run (~10 min) → automerge. Cost:
    one Executor step per PR while workers open drafts (#23). The "merge refused" lines during the second run are
    noise, not a fault.

**Metrics at the trial merges** (#1677 at 21:31Z; #1869 at 21:54Z) (`export-activity.py`, then `baseline-metrics.py --days 7`, window
2026-11-26T21:43Z → 2026-12-03T21:43Z; per-ticket rows read from `analyse()` on the cached pull):

| Ticket | Role | Created | Queue entry | First dispatch | Merge | Creation→merge | Dispatch→merge | Active (gc rollouts) | Idle/queue h | Hung ≥ 4 h |
|---|---|---|---|---|---|---|---|---|---|---|
| #1677 | trial | 11-30 01:31Z | sling 16:02Z | claim 17:34:52Z | 21:31:53Z (#1949) | **92.0 h** | **3.95 h** (worked from 19:35Z; #20 leak) | 124 min | 3.9 | 0 |
| #1869 | trial | 12-03 04:32Z | sling 16:03Z | claim 17:35:01Z | 21:54:03Z (#1942, after 1 rework) | **17.36 h** | **4.32 h** | 149 min | 3.7 | 0 |
| #1401 | trial | 11-26 13:37Z | sling 16:02Z | claim 16:15:50Z | none: bead closed `blocked` (not reproducible on main) | - | - | 30 min | 5.7 | 1 (4.2 h, todo) |
| #1800 | control | 12-02 17:08Z | `--todo` 16:03:54Z | not dispatched (fleet_capacity) | - | - | - | - | 5.6 | 1 (5.6 h, todo) |
| #1666 | control | 11-30 00:12Z | `--todo` 16:03:54Z | not dispatched | - | - | - | - | 5.7 | 1 (5.7 h, todo) |
| #1908 | control | 12-03 13:20Z | `--todo` 16:03:54Z | not dispatched | - | - | - | - | 5.7 | 1 (5.7 h, todo) |

Core context in the same window: 186 merged, creation→merge p50 10.0 h, p90 122.3 h (n 186); 185 hung episodes.
Interventions so far, trial: #1401 1 (closed blocked by hand after the loop, #19), #1869 2 (rework sling, ready),
#1677 2 (ready, approval). Controls: 1 each (the 16:05Z `agent:parked` removal, #16). The trial-side "hung" rows are
the baseline script reading a `factory:gascity` ticket with no Aiur label as `todo`; the beads were queued or
in progress then (sling → claim), so these episodes are queue time, not stalls.

Re-run at the #1869 merge (window 2026-11-26T21:57Z → 2026-12-03T21:57Z): `baseline-metrics.py` gives #1677 92.01 h
and #1869 17.36 h in `completed_with_merge`; controls unchanged (not dispatched, idle 5.8-5.9 h each, one `todo`
hung episode each); core p50 10.0 h, p90 122.3 h (n 186).

**State at 22:00Z (cycle 3 end).** Trial: 2 of 3 merged (#1677, #1869) by `automerge.sh`; #1401 closed `blocked`
in its bead (not reproducible on main; no PR; the GitHub issue stays open for the Executor's decision). Its gc
session is idle with no ready beads. Controls #1800, #1666, #1908: `agent:todo`, never dispatched in the 6 h since
T0 (core fleet full with Monday work, per decision (b)). Pass-bar check against section 4a so far: 0 double *work*
(2 double *claims*, #20), 0 Gas City label writes, ≥ 3 of 4 → 2 of 3 merged at 6 h of a 5-day window. The p50
comparison waits on the controls.


**From 22:00Z (trial lane, next cycle).**
- **#1401 closed as not reproducible** (Executor decision, 22:08:57Z, `not planned`), with the bead's evidence in the
  closing comment: the focused display-variants test passed on main `4d4230311`, `5d7f260c9` and `ef74416ac`, the full
  `publish.test.ts` 35/35 on `4d4230311`, every completed main CI run green since (latest `a3bf841a7`, run 47207615139),
  and the original failure (run 45822384799, docs-only PR #1400) names no stalled step, so the ticket's quarantine
  condition is unmet. Pair 2 has no trial merge: it counts as a closed no-PR outcome (like void pair 1, the trial
  found the ticket did not need code), not as a failure to merge. Its control #1800 keeps running.
- **Controls queued** (22:10-22:11Z): `aiur-main queue add 1800 1666 1908 --queue kevin-order` appended them at
  positions 43-45, after every Monday kevin-order item (previous last: #1946), nothing paused or parked. #1908 came back
  `inputs_unavailable` on the first call and `added` on the retry a minute later: the daemon's tracker observation was
  momentarily missing (`queue show` printed `observation_unavailable` for the next minutes; host load 100-107).
- **No new trial tickets.** Round 1 is down to three pairs by decision (a); the trial side is finished (2 merged, 1 closed
  not reproducible) and Phase 2's entry needs the Round 1 comparison, which needs the controls. The city is idle (no
  open beads, no session).
- **Controls at 23:36Z: still not dispatched.** In the queue they read `held` (kevin-order positions 43-45), and
  `status` shows each `awaiting-dispatch`, `dispatch_decline=build_queue_hold` ("the build queue promotes the
  ticket") since 22:39:54Z. kevin-order promotes one item at a time (`ready 4 / startable 1 / started 4`) with about 20
  held items ahead and the fleet at 5/5 (`config max_concurrent_agents`), so the controls start only after those.
  Joining the queue swapped `fleet_capacity` for `build_queue_hold`: with the fleet full it costs nothing now, but a
  freed slot goes to the next kevin-order item, not to a control. Queue time keeps counting for them (decision (b)).
- **00:26Z:** controls still `agent:todo` + `build_queue_hold`, none dispatched (8.4 h after T0). Trial side unchanged
  (2 merged, #1401 closed not reproducible); the p50 comparison still waits on the controls.
- **00:27Z: controls moved to PC-Aiur** (Executor). `agent:todo`/`agent:queued` swapped for `pc:queued` + `pc:todo` at
  00:27:21-30Z; the PC core daemon claimed all three within 25 s: `pc:in-progress` on #1666 00:27:42Z, #1800
  00:27:43Z, #1908 00:27:45Z (each with an Aiur "Overlap review" comment). First dispatch→merge for the controls is
  measured from those labels. Confound (different hardware, PC logs not on the NUC): section 4a.
- **NUC kevin-order membership: none left.** `aiur-main queue show --queue kevin-order` at 00:31Z lists 43 items
  (positions 0-42, last #1946) and none of #1800, #1666, #1908, so no `queue remove` was needed: they were already out
  when the Executor moved them. NUC `status` still lists each as `QUEUE … candidate listing unavailable`; with no
  `agent:*` state label the NUC daemon cannot claim them.

#### Trial vs control (Round 1)

<!-- gascity-round1-table -->
Measured with `baseline-metrics.py --days 7` (core, window 2026-11-27T02:00Z → 2026-12-04T02:00Z; per-ticket rows from
`analyse()` on the cached pull, re-run after the last control merge). Dispatch: trial = first bead claim on the NUC
(1 core / 2 GB session cap, one session at a time); control = first `pc:in-progress` label on the PC (section 4a
confound). Idle/queue h is time spent waiting for a slot; for the controls it is all NUC queue time before the move.

| Pair | Ticket | Side | Created | First dispatch | PR | Merge | Creation→merge | Dispatch→merge | Idle/queue h | Hung ≥ 4 h | Interventions |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 2 | #1401 | trial | 11-26 13:37Z | 12-03 16:15:50Z | none | closed not reproducible | - | - | 6.2 | 1 (queue) | 1 |
| 2 | #1800 | control | 12-02 17:08Z | 12-04 00:27:43Z | #1960 | 12-04 01:59:43Z (1 PC `pc:retrying` + CI round, no human) | 32.85 h | 1.53 h | 8.2 | 1 (6.0 h NUC queue) | 2 |
| 3 | #1677 | trial | 11-30 01:31Z | 12-03 17:34:52Z | #1949 | 12-03 21:31:53Z | 92.01 h | 3.95 h | 3.9 | 0 | 2 |
| 3 | #1666 | control | 11-30 00:12Z | 12-04 00:27:42Z | #1959 | 12-04 01:54:44Z (no rework) | 97.71 h | 1.45 h | 8.3 | 1 (6.0 h NUC queue) | 2 |
| 4 | #1869 | trial | 12-03 04:32Z | 12-03 17:35:01Z | #1942 | 12-03 21:54:03Z (1 rework) | 17.36 h | 4.32 h | 3.7 | 0 | 2 |
| 4 | #1908 | control | 12-03 13:20Z | 12-04 00:27:45Z | #1958 | 12-04 01:29:05Z (no rework) | 12.14 h | 1.02 h | 8.3 | 1 (6.1 h NUC queue) | 2 |

| Aggregate | Trial | Control |
|---|---|---|
| Merged | 2 of 3 (+1 closed, no code needed) | 3 of 3 |
| Creation→merge p50, all merged | 54.69 h (n 2) | 32.85 h (n 3) |
| Creation→merge p50, matched pairs 3-4 | 54.69 h | 54.93 h |
| Dispatch→merge p50 | 4.14 h (n 2) | 1.45 h (n 3) |
| Interventions per ticket | 1, 2, 2 | 2, 2, 2 |

Control interventions: the 16:05Z `agent:parked` removal and the 00:27Z move to PC; the PC fleet itself needed no
human step (all three merged by `its-everdred` automerge within 1.5 h of claim). Trial interventions: section 8 #19-25.
Dispatch→merge favours the controls by ~2.7 h, but it compares a capped NUC session against uncapped PC workers on a
second machine (section 4a) and the trial's ready→second-CI-run step (#25). Core context in the same window:
192 merged, creation→merge p50 9.6 h, p90 118.9 h; 185 hung episodes.

**Pass bar (section 4a), at 02:00Z, all controls merged:**

| Criterion | Status |
|---|---|
| 0 double claims | met for work; 2 claim leaks (#20, 66 and 75 min), no double work |
| No Gas City write to `agent:*`/`pc:*` | met (0) |
| ≥ 3 of 4 merged in the window | needs the Executor's reading: 2 merged + 1 closed not reproducible, of 3 pairs (pair 1 void). Read literally ("2 or fewer merged") it is the fail trigger; read per decision (a) and the #1401 note (a no-code close is not a failure to merge) it is 3 of 3 resolved |
| p50 creation→merge no worse than control | met on matched pairs (54.69 vs 54.93 h); not met against all controls (54.69 vs 32.85 h, since pair 2 has no trial merge) |
| No hung episode ≥ 8 h | met (trial 0 stalls; the hung rows are queue time) |
| Interventions ≤ control | met (1, 2, 2 vs 2, 2, 2) |
| No defect within 48 h of a trial merge | **met** (read 12-05 21:55Z: no issue names PR #1942 or #1949, no later commit to their files, no revert, every main CI run since green) |
| Upkeep ≤ 2 h/day after day 1 | **met** (0 h on days 2-3; city idle at 0.27 cores average, 612 MB, inside its cap) |
| Host inside memory/CPU caps | met (city 1 core / 2 GB) |

**Status: no fail trigger hit on safety (claims, labels, host). Not yet a pass:** the merge-count reading and the
p50 basis are the Executor's call, and the 48 h defect and upkeep checks stay open until 12-05.
<!-- /gascity-round1-table -->
