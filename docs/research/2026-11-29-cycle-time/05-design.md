# 05 Design: a cycle-time system for aiur

Generic to any aiur repo; Open Game Maker is the worked example. Updated 2026-11-29 after the deep dive ([07](07-deep-dive.md), [08](08-solutions.md)): principles 7 to 9, events inside a stage, classes of service, run-cost budgets, more detectors, and sections (f) expedite lane, (g) affected-only testing and merge lanes, (h) canary, promote and rollback, (i) fit with the Autopilot. A critic pass the same day corrected the lines that still rested on the first audit's top cause ("finished tickets kept active"), marked the first phasing table superseded, and moved OGM terms out of the generic rules.

The first version built on the measurements in [02](02-where-time-goes.md), the practice in [04](04-external.md), and two plans already on the table: the PC aiur session's **Aiur Fleet Autopilot** (eight `fleet:` capabilities) and the [ops-root-causes](../2026-11-29-ops-root-causes/README.md) tiers. Where this design reuses one of their pieces, it says so; §5 lists the overlap.

The goal Kevin set: a process that measures every stage of every ticket, sees anything taking longer than it should, and keeps removing the biggest delay, on its own, for any project on the factory.

## Design principles

1. **Clocks from typed events, not from labels.** Labels are what we have today. They are written late, overlap, and can't tell waiting from working. aiur already knows when it dispatches, declines, starts and ends a turn, and when a PR opens or merges; it just doesn't keep it.
2. **Every interval is either work or a named wait.** Flow efficiency, and the question "what is it waiting for?", both fall out of that.
3. **Watch the tail and the age of each item in its stage.** Medians are fine here (about 5 h to merge). The p90 is two days, and nothing alerts on it.
4. **One loop names one constraint at a time.** It changes one thing, writes down a prediction, and checks the result next period (theory of constraints plus Toyota Kata). It does not run a dashboard of 30 alarms.
5. **Code measures, the model judges.** Numbers, ages and detectors are deterministic. The model only classifies: is this question engineering or product? Is this rework a spec error? Is this "blocked" real?
6. **Reconcile, report first.** Detectors start in report mode and switch to act per rule after a clean week. This is the Fleet Autopilot pattern.
7. **A detector that only alerts is not finished.** The deep dive ([07](07-deep-dive.md)) found that aiur already raises most of the alarms this design first proposed (stale triage, missing state labels, unanswered decisions, review without a PR), and about 17,000 Executor wakes sit unread. Every rule here ends in an action or in one decision put to a named owner, ranked by how many tickets it holds.
8. **Measure inside the stage, not only between stages.** In the median path the agent thinks or edits for 10 % of the time. The rest is commands, queues and machines inside "in progress", "CI" and "deploy". The ledger records those too.
9. **Fast because undo is cheap.** A change may ship on its own evidence when a real-path check runs after it and a failing build never replaces a working one. Budgets, the expedite lane and affected-only testing all rest on that.

## (a) Instrumentation: a stage ledger

### The event stream

aiur keeps an append-only **ticket flow ledger** per repo, kept across daemon runs. Today's analytics are per run (4 of 41 runs readable) and daemon logs rotate away after about three days, so this has to be new storage: SQLite or ndjson under the instance state dir, retained ≥ 90 days.

Each event has the same fields: `ticket`, `repo`, `chain_id` (the ticket plus round), `stage`, `kind` (enter/exit/instant), `at`, `actor` (daemon, worker, Executor, human, external), `sha`, `reason`, `detail`. The names follow CDEvents where one exists (`change.merged`, `service.deployed`, `pipelinerun.queued/started/finished`).

| stage event | source | aiur knows today? |
|---|---|---|
| `requested` (the human's ask, with its time) | ticket body field or `aiur ticket ask-time`; the voice and chat layer stamps it | no |
| `filed` | GitHub | yes (GitHub) |
| `triaged` (entered a dispatchable or held state) | label or queue write | partly |
| `held` / `released` (reason, owner, expiry) | park, pause, hold labels, blocked-by | partly, no expiry |
| `dispatch_declined` (reason) | dispatcher | yes, in logs only |
| `dispatched`, `turn_started`, `turn_ended` (outcome: diff / no-op / blocked-claim / error / killed) | daemon | yes, not kept |
| `blocker_declared`, `blocker_decided` | worker, Executor | yes (alerts) |
| `command_raised` (blocking?, class), `command_answered`, `command_delivered` | Commands | yes |
| `round_raised` (a review round for the human) | worker | partly (Commands) |
| `round_visible` (the human can see it) | external: the review surface emits it | no |
| `verdict` (approve / changes, with a cause tag) | review surface | partly |
| `pr_opened`, `pr_ready`, `ci_queued/started/finished` (pass / fail / flake / cancelled) | GitHub, or the local merge pipeline | partly |
| `merge_queued`, `merge_started`, `merged` | merge pipeline | partly |
| `deployed` / `published` (target, sha) | external: a deploy or publish job emits it | no |
| `verified` (target, sha, check, pass/fail) | external: a post-deploy check emits it | no |
| `closed` | GitHub | yes |

**External stages are generic.** A repo declares its own after-merge stages in config, and any process reports them with `aiur flow emit <stage> --ticket <n> --sha <sha> [--target <t>] [--status pass|fail]`, or the same call over HTTP. For OGM, the publish job emits `published` per game, the QA play check emits `verified`, and the review page emits `round_visible`. For another project, a Netlify or Kubernetes deploy hook does the same. The Fleet Autopilot's "host jobs" are the natural emitters: a job declared with `emits: published` gets the event for free.

```yaml
flow:
  retain_days: 90
  stages_after_merge: [published, verified]   # emitted externally
  round_visible_source: external              # or "command" when the human sees Commands directly
```

### Work or wait

From the events, aiur derives one current **state** per ticket at every moment, with exactly one of these classes. That makes the ticket-h tables in 02 exact instead of estimates.

| class | values |
|---|---|
| work | `agent_turn`, `ci_running`, `merge_running`, `deploy_running`, `human_deciding` |
| wait | `untriaged`, `hold:<reason>`, `slot`, `dependency`, `optimistic_ref`, `quota`, `ci_queue`, `merge_lock`, `round_not_visible`, `human_queue`, `delivery`, `rework_queue`, `host_job`, `deploy_queue`, `verify_queue`, `post_merge_noise`, `error` |

`post_merge_noise` is any active state on a ticket whose final PR merged with no newer PR open. **Corrected:** the first audit put about 5,700 ticket-h in this class. That column counted time after a ticket's *first* merged PR (`notes/02-scripts/labels.py` line 19), and most of it was multi-round tickets doing new work. Turns that started with every PR merged and produced nothing were about 3 % of slot time (16 h in five days, an upper bound; [deep/11](deep/11-median-games.md) F3). The class is kept so it can be measured properly; it is not a top cause.

### Read side

- `aiur flow [--since] [--ticket] [--json]` prints per-ticket stage clocks: the ledger in 01, built by the daemon instead of by a script.
- `GET /api/v1/flow/tickets`, `/flow/stages` (p50/p75/p90 per stage over a rolling window) and `/flow/wip`.
- `aiur history export --flow` for analysis tickets and `aiur experiments`.

### Added by the deep dive: what happens inside a stage

The first version of this ledger stopped at stage boundaries. These events come from [07](07-deep-dive.md), where each was rebuilt by hand from rollouts and host logs.

| event | fields | why (OGM measurement) |
|---|---|---|
| `requested` | the human's words, verbatim, with a time; the filer's reading kept apart | asks are filed in 25 s with a guessed target; one cost 88 min |
| `workspace_ready` | hook phases and seconds | 353 s per games workspace against 41 s on core |
| `skills_mapped` | the list inlined in the first prompt; empty list flagged | 45 % of Codex sessions got none |
| `turn_started` / `turn_ended` | trigger (dispatch, continuation, check-in, rework reason, CI wake), outcome (diff, no-op, waiting-on, refused handoff, interrupted), thread id | 62 % of turns were short and did nothing; the daemon counted 2,130 turns for 1,510 real ones |
| `command` (sampled or summarised per turn) | kind (build, test, typecheck, capture, install, vcs), seconds, exit, killed-by | 69 % of worker time is commands; 761 were killed mid-run |
| `handoff_refused` | reason code | 26 % of handoffs |
| `rework` | cause: creator verdict, reviewer, CI red, conflict, evidence ready, turn ended, restart | one label means seven things; rounds were overcounted 2× |
| `ci_run` | per job and step: queued, started, first failure, finished; flake-on-retry; cancelled-by | a red verdict arrived a median 20 min after the failure; 20 % of runs were cancelled by the next push |
| `merge_lane` | lane, lock taken and released, batch id, why a PR was dropped | 52 min median behind one lock |
| `deploy` | target, sha, noticed, built, switched, health result, rolled back | 29 min before anything noticed a merge |
| `published` / `verified` | target, sha, check name, path checked (engine, role, route), pass or fail | no ticket has a pass record |
| `edge_added` / `edge_stalled` | blocker, who added it, blocker state | two launch tickets sat 15 to 20 h behind edges added after dispatch |
| `daemon` | boot started, ready, first dispatch, claims released, release sha | a release that denied every dispatch ran 71 min |
| `host_sample` (per minute) | load, CPU, memory and IO pressure, swap, workers per daemon | no time series exists |

Two rules for the ledger itself:

- **Turn and command events come from the daemon's own view of the worker's thread**, keyed by thread id. A helper thread's events never end the main turn (the fault in A1 of [08](08-solutions.md)).
- **Every external emitter has a heartbeat.** A silent emitter shows as missing data, not as zero wait.

## (b) Live dashboard and per-stage SLOs

A **Flow** tab next to the Autopilot's Fleet page, built for a two-second look on a phone:

1. **Lead time to merge and to prod**, p50 / p75 / p90, over the last 7 days against the previous 7, per repo and per lane.
2. **A stage strip.** One bar per stage, its width the ticket-h spent there in the window, coloured work vs wait. The widest wait bar is today's constraint candidate.
3. **Oldest item per stage**, with the ticket, its age, and its budget.
4. **WIP per stage** (Little's law: lead time ≈ WIP ÷ throughput), and throughput (merged and on prod per day).
5. **Quality guardrails:**
   - first-pass yield: the share of tickets approved on the first round;
   - rounds per approved ticket;
   - the rework cause mix (spec, execution, taste);
   - the post-merge noise share.
6. **The constraint card:** this period's named constraint, the change made, the predicted effect, and the measured effect (§d).

**SLOs.** Each stage gets a budget, and the SLO is the share of items inside it over a rolling 7 days. The fleet is low volume (about 30 tickets a day), so alerts use long windows and item age, not short-window burn rates ([04](04-external.md)). The starting budgets below are proposals sized from 01's medians and Kevin's 15-minute review-loop target. The optimizer tunes them.

| stage | budget | target share within budget | today (p50 / p90) |
|---|---|---|---|
| filed → triaged | 1 h | 95 % | games 0 / 0.5 h; untriaged tail up to 266 h |
| ready → dispatched, no open blocker | 30 min | 90 % | 0.4 / 17.9 h core |
| dispatched → first PR | 4 h | 80 % | 1.1 / 10.8 h core |
| PR ready → green | 1 h | 90 % | 0.6 / 3.0 h core |
| green → merged | 1 h | 90 % | games ready → merge 0.5 / 8 h |
| merged → on prod | 1 h | 95 % | 0.8 / 2.1 h core |
| on prod → verified | 2 h | 90 % | 1.5 / 4.8 h games |
| round raised → visible to the human | 15 min | 90 % | 45 / 453 min |
| verdict → delivered to the worker | 5 min | 95 % | 12 / 270 min |
| verdict → next round visible | 90 min | 75 % | 329 min median |
| merged → closed, only for a PR known to close its ticket | 10 min | 95 % | not measured: the 132 min games median mixed in review-round merges, which must stay open. Inactive until merges are read correctly (A4 in [08](08-solutions.md)) |
| hold age | renew every 72 h | 100 % renewed | no expiry today |
| headline: filed → merged | 24 h | 90 % | p90 47–49 h |

### Classes of service

One budget does not fit a two-line fix and a feature. Each ticket carries a class; the budget, the lane and the alerts follow from it.

| class | entry | ask → live and checked | first turn | merge | review |
|---|---|---|---|---|---|
| expedite | a P0, or a small diff inside one scope (rules checked at PR time) | 30 min | at once (a reserved slot is unproven, see §f) | alone, front of the lane | review item at first evidence; ships on its own evidence |
| standard | everything else | 2 h for a normal feature (a goal, no measurement behind it); 24 h at p90 | 15 min with a free slot | lane batch | non-blocking card |
| held | an owner's hold with an expiry | none | none | none | no cards |

Stage budgets inside the two active classes (proposals from the measured best times in [07](07-deep-dive.md)):

| stage | expedite | standard | OGM today (median) |
|---|---|---|---|
| ask → ticket, target shown back | 1 min | 1 min | 0.4 min, target guessed |
| ready → worker running | 1 to 3 min | 15 min | 17 to 99 min core; 4 to 84 games, plus a 6-min clone |
| worker → first commit | 8 min | 40 min | 5 min on a small change; 76 min normal |
| local checks | 2 min | 15 min | 16 to 33 min |
| CI or merge check | 2 to 12 min | 15 min, one round | 29 min a run on core, 1 to 2 runs; 52 min of queue plus 15 on games |
| merged → live | 4 to 10 min | 10 min | 40 min core; 8 to 20 games |
| live → verified on the real path | 3 min | 5 min | not a stage |

### Run-cost budgets

A pipeline step has a budget as well as a ticket. The check fails when the 7-day median passes it: a CI run (core's went from 15.7 to 29 min in two weeks unnoticed), a workspace hook, a publish, a deploy, a daemon boot to first dispatch, a capture. One nightly job compares each to its budget and files a ticket on the layer that owns it.

## (c) Detectors

Each detector is a rule in the Autopilot's reconciler/watchdog framework, with the same `report → act` switch, logging and inbox routing. Thresholds come from the SLO table, so the optimizer can tune them in one place.

| detector | fires when | report | act (after a clean week) | 02 cause |
|---|---|---|---|---|
| **stage age** | any item's age in its stage exceeds its budget, or 2× its budget | inbox line naming the ticket, stage, age and wait class | wake the Executor; escalate to the human only at 2× and only for human-owned waits | all |
| **done-work loop** | a turn or dispatch starts on a ticket whose final PR merged with no open PR, or whose issue is closed; or N consecutive no-diff turns | list | only after merges are read correctly (A4 in [08](08-solutions.md)): stop the worker and free the slot; close only when the merged PR is known to close the ticket, never after a review-round merge that only references it; unknown means do nothing | 1 (first audit: 5,700 h; corrected to about 3 % of slot time) |
| **merged not closed** | a PR known to close its ticket merged, issue still open and active > 10 min | list | gated on A4: close only on a known closing reference; a review-round merge keeps the ticket open for the human's verdict. Today's build closes tickets mid-review (18 in 48 h), so this rule stays in report mode until then | 1 (corrected, see above) |
| **false blocked-on-human** | a blocking Command is raised. A classifier (model) tags it product vs engineering, and reversible vs not | tag shown on the Command | route engineering questions to the Executor; turn reversible product questions into non-blocking ones where the worker ships its default; only irreversible, spend, account or licence questions block | 6 (280 h) |
| **believed blocked** | the worker's turn ends with a blocked-claim. Code checks the claim against facts: is the blocker issue closed or merged, does a host job exist for the step, is the quota back | inbox line with the fact that disproves the claim | resume the worker with that fact, or start the host job | 7 (525 h) |
| **declared blocker undecided** | `blocker_declared` with no decision after 1 h | inbox | none (the Executor decides) | 2 |
| **hang** | in progress with no event for 20 min, or a claim with no live worker | list | release the claim and redispatch (Symphony's model) | 8 |
| **untriaged** | an issue open > 1 h with no dispatchable, held or lane state | list | add it to its lane's queue when the filer's labels name one; else inbox | 3 (2,400 h) |
| **hold expiry** | a hold with no owner or expiry, or past its expiry | inbox to the owner | none; the hold drops only on the owner's say | 4 (5,000 h) |
| **decline pattern** | the same `dispatch_declined` reason on a ready ticket for > 30 min (dependency with closed blockers, optimistic-ref unavailable) | inbox with the reason | re-evaluate the blocker; re-fetch the ref | 2 (4,600 h) |
| **review queue over WIP cap** | rounds waiting on the human > cap | Flow page | hold new review-bound rounds in their workers, which keep building | 5 |
| **red main** | main CI red, or no green main run for > 2 h (cancelled runs count as unknown) | inbox | stop merges into a red main; file a ticket | 14 |
| **stale deploy** | a deploy target's sha is behind main for > its budget, outside deploy caps; or N failed publishes in a row | inbox, phone at 2× | rerun the deploy job once | 10 (RestoreBound now) |
| **verify drought** | a build on prod has no passing `verified` within 2 h, or the check logs only failures | inbox | none | 10 |

The **model-judged** detectors (false blocked-on-human, believed blocked, rework cause) use a small fixed prompt with structured output. Each verdict is stored as an event so its accuracy can be audited. This is classification, the one kind of work principle 5 gives the model.

### Detectors added by the deep dive

Same framework and the same `report → act` switch. "Act" is always a real step or one decision with an owner (principle 7).

| detector | fires when | act | OGM evidence |
|---|---|---|---|
| **state with no exit** | a ticket is in error, in review with a draft or no PR, needs-triage, queued without a ready mark, or parked past its expiry, beyond the state's age limit | one decision to the Executor per ticket, ranked by fan-out ("holds 11"); never an automatic retry of an errored ticket whose PR is conflicting or red | 8 of the 25 slowest tickets, 1,166 h; one errored ticket held 11 for 27 h |
| **edge check** | a blocked-by edge is added, or its blocker enters a dead state, another repo, or review without a PR | at creation: refuse or flag an edge whose blocker cannot start; when stalled 2 h: keep, drop or re-point, one decision | about 795 of 960 held hours on the stuck set were behind a blocker nobody was working |
| **false turn end** | the daemon logs a turn completion from a thread that is not the session's own, or a command dies within 2 s of one | never treat it as a turn end; count and report | 371 false completions in 2 days; 761 killed commands |
| **turn that cannot change anything** | a turn is about to start on a check-in, on a ticket waiting on a named event, or after a no-change continuation | do not start it; record "waiting on X" | 2,540 empty turns in 4 days |
| **merge read as closing** | a merge is about to close a ticket and its PR body or closing references are unknown or say "references" | do not close; record a round | 18 tickets closed mid-review in 48 h |
| **gate ignored** | a required or advisory check is red on a PR about to merge, or a check has been red on 80 % of merges for a week | block the merge on a real red; file one ticket for a standing false red | the release check was red on 54 of 60 merged PRs and read by nobody |
| **check that cannot gate** | a post-deploy check has never passed, never run, or been red for 24 h | file a ticket on the check; exclude it from "verified" until fixed | one end-to-end check had never run in 29 logs |
| **identical failure** | the same step fails the same way twice on the same inputs | stop retrying; one ticket with the failing step; resume when the inputs change | OGM: a game whose content its release gate refuses was published again 19 times (RestoreBound). The blind retry behind 83 of 89 identical publish repeats was already removed on the host on 11-29 06:32Z, so only the re-publish case is left |
| **red main** | the main branch has a failed run, or no verdict for 2 h | rerun once; then one fixer ticket; PRs failing only on that test are told to wait, not reworked | 22 red episodes, 61 h; two unrelated PRs lost 72 and 90 min |
| **run over budget** | a step's 7-day median passes its run-cost budget | ticket on the owning layer | CI doubled in two weeks |
| **daemon not dispatching** | no dispatch decision for 10 min with candidates, or status unanswered twice | restart once keeping workers; a second trip rolls back to the previous release and pages | 71, 64 and 149 minutes with no dispatch, found by a person |
| **round not reviewable** | a review round lacks the repo's declared evidence, repeats an answered question, belongs to a held ticket, or is for work the repo does not send to human review | hold it off the repo's review surface; return the round to the worker with the reason | OGM: the declared evidence is media or a play link that opens into the changed scene, the review surface is Kevin's card page, and only creator-facing work is reviewed. 39 of 163 negative verdicts were about the card |
| **ask not confirmed** | more than one target matches the human's words | one tap-choice on the review surface before dispatch | 9 wrong-target verdicts in 11 days |
| **provider forecast** | at the current burn the quota ends before its reset | lower the cap smoothly against a pacing budget per lane; tell the human once with the date. Moving work to the other backend is not the lever: that fallback already exists and failed when both backends were limited ([deep/12](deep/12-slow-tail.md) finding 9). Only more capacity or pacing removes the wait | 42.5 h at the wall (not re-derived) |

Corrections to the first table above, from the verification passes:

- **untriaged**, **decline pattern** and **done-work loop** partly exist in aiur as alerts. What is missing is the action, and for done-work the "merge read as closing" rule must land first.
- **believed blocked** should also cover a blocker the worker declares itself: decide it within 15 minutes or raise it.
- **hang** must tell a lost worker from a label that says "rework" while the worker is running; the cause field on `rework` fixes that.

## (d) The continuous optimizer loop

A daemon job, `flow.optimize`, run daily, plus a light hourly check. It replaces the hand-run "find and remove the biggest delay" part of the hourly meta pass with a measured loop.

1. **Measure.** From the ledger, ticket-h by wait class over the last 24 h and 7 d, per repo and lane, and each stage's SLO attainment and p75 trend.
2. **Name the constraint.** The wait class with the most ticket-h on tickets that reached merge or prod in the window (Kevin's felt delay), cross-checked against the stage with the worst SLO miss. Exactly one is named, written to the constraint card and the inbox.
3. **Look up the playbook.** Each wait class maps to known levers:

   | wait class | levers |
   |---|---|
   | `post_merge_noise` | done-work detector to act mode, only after merges are read correctly; never "close on merge" for a review-round merge |
   | `untriaged` | auto-queue by label; filing tool enforces a state |
   | `hold:*` | expiry; owner nudges |
   | `dependency` | blocker re-evaluation; split the ticket |
   | `slot` | cap or lane shares |
   | `merge_lock` | batch size; bump scheduling |
   | `round_not_visible` | review surface publishes on raise |
   | `rework_queue` | first-pass checks; spec template; effort floor |
   | `human_queue` | review WIP cap; default-and-override |
   | `ci_queue` | runners; flake quarantine |
   | `host_job` | job deadlines; let the worker run it |

4. **Decide.** A lever on the **auto-apply allowlist** (reversible config: a timeout, a detector mode, a batch size, a cap within bounds) is applied with a one-line note. Anything else becomes a proposal to the Executor, or a ticket on the right layer for code changes.
5. **Predict and record.** Every change is created as an `aiur experiments` before/after entry (that CLI exists today), with the metric (the p75 of the constrained stage, plus a guardrail such as first-pass yield) and a written prediction.
6. **Check.** At the next period, the experiment is compared and the change kept or reverted. A constraint that moved on is reported as such ("the constraint is now `human_queue`").
7. **Toil budget.** Every manual Executor intervention of a known class (orphan recovery, a hand label fix, a hand cap change) is logged. A class seen twice in a week gets a ticket to automate. The Executor's share of hand fixes is reported weekly, with the SRE 50 % cap as a ceiling and a target near 0.

The weekly output is one short constraint report: lead time to merge and to prod (p50/p90) against last week, the constraint, what changed, predicted vs measured, and the next constraint. It is meant to replace most of the narrative in today's hourly meta logs.

## (e) How it fits the Fleet Autopilot plan

The Autopilot builds the actuators: reconcile, watchdog, inbox, lanes, merge pipeline, release keeper and host jobs. This design adds the measurement layer and the loop that points those actuators at the biggest delay.

| this design | Autopilot capability | relation |
|---|---|---|
| done-work loop, merged-not-closed, hang | Ticket reconciler (`merged_pr_closes`, `orphaned_claim`, `ci_wait_merged_or_red`, `closed_issue_still_active`) | **reuse**: same rules. Add `consecutive_noop_turns`, and gate the "next rung" case on an explicit label |
| untriaged, hold expiry, decline pattern | Ticket reconciler | **new rules** in the same engine |
| stage-age detectors | Watchdog and age alerts (`oldest_ready_ticket`, `oldest_open_command`, `no_merge_while_ready`, `running_behind_main`) | **generalise**: the Autopilot's ages become four rows of the per-stage SLO table, so all ages live in one place |
| red main, stale deploy | Release keeper and age alerts (`running_behind_main`) | **reuse**; add per-target deploy staleness from `published` events |
| inbox routing, wake the Executor | One Executor inbox and control API | **reuse** as every detector's destination |
| false blocked-on-human, believed blocked | Inbox ("a decision sent to a ticket with no running turn starts its next turn") | **partly**: the Autopilot fixes delivery. Classifying and rerouting questions is **new** |
| review-queue WIP cap | Lanes (reserved and capped slots) | **reuse** the lane mechanism for a cap on rounds waiting for review |
| merge-stage events, batch metrics | Merge pipeline | **reuse**: the pipeline emits `merge_queued/started/merged` and bisect events |
| `published`, `verified` emitters | Host jobs (`after_merge: publish-games`) | **reuse**: jobs declare `emits:` |
| look judge | Look judge | **related**: it raises first-pass yield, which this design measures |
| stage ledger, flow API, Flow page, SLO table | none (Fleet page shows ages and health) | **new** |
| optimizer loop, experiments wiring, toil log | none (ops-root-causes' hourly pass is manual) | **new** |
| rework cause tags, first-pass yield | none | **new** |

The ops-root-causes tickets that map here: T1-7 (ticket-state report) is the reconciler in report mode; W3-03 and W4-05 make it act. W3-05 (age alerts and dead-man) becomes the stage-age detectors. W2-04's publish ledger becomes `published` events.

## (f) Expedite lane

A class of service built once in aiur, so any repo gets it. Detail and the four traced examples: [deep/23](deep/23-small-change-fast-lane.md).

- **Entry.** The filer (Executor or in-app chat) sets `lane:expedite` for a P0 or a small single-element change. That is a judgment, so a model makes it. Code then enforces it at PR time: the diff stays in one declared scope, under a size limit, with no lockfile, vendored, migration, shared-package, CI or config change. A PR that breaks a rule is moved to the standard lane with a comment naming the rule.
- **What changes.** Dispatch on the label write; a warm workspace; a one-phase prompt profile (change, focused tests, evidence, review item, ready); a limit of two in flight. A reserved slot above the cap is unproven (the one measured P0 slot wait was restarts and a ranking bug that is fixed), so it is built only if expedite tickets are seen waiting for a slot; one self-review pass beside the merge check; merge alone at the front of its lane; deploy or publish from the tested commit at once; stage budgets with an alert at 2×.
- **What is never skipped, in any lane.** The scope's own typecheck, tests and build on main plus the change; the repo's release gate before merge; a real-path check of the live build; the repo's declared evidence on the repo's review surface; the scope rules; the way back to the previous build. For OGM the declared evidence is a picture of the changed screen, and the review surface is Kevin's card.
- **Repo config:**

```yaml
lanes:
  expedite:
    reserved_slots: 0          # unproven; raise only if expedite tickets wait for a slot
    max_in_flight: 2
    prompt_profile: expedite
    diff_rules: { max_lines: 150, max_files: 10, one_scope: true, deny: [lockfile, vendor, migrations, ci, config] }
    budgets: { first_turn: 3m, pr_ready: 15m, merged: 20m, verified: 30m }
```

OGM example: a two-line icon change was committed 13.5 minutes after Kevin spoke and was not live two hours later. The measured floor with no queue is about 19 minutes for a game and 25 to 30 for the app.

## (g) Affected-only testing and merge lanes

Generic rule: **a change is tested, merged and published in the smallest scope that can be affected by it, and aiur knows the scopes.**

- **Scopes are declared by the repo** (a game folder, a package and its dependents, a service). A PR's scope set comes from its diff through the repo's dependency graph, not from a hand-written path list. Shared files map to every scope.
- **Three check tiers.** (1) A pre-push gate the worker runs as a fixed step: format, typecheck and the content checks for changed scopes, in seconds to a few minutes. (2) The PR check: tests for affected scopes, sharded, with a first job that fails fast and retries that record flakes. (3) The full suite on the main branch and nightly. aiur marks a ticket red on the first failed check, not when the slowest job ends, and allows a bounded number of CI rounds before it raises the ticket.
- **Merge lanes.** The merge pipeline keeps one lane per scope. A PR takes the lanes of its scope set; a shared-file PR takes all of them for the check and the merge only. Batches are split by scope before any check, bisected inside a scope, and a PR is frozen while it is being tested. Post-merge work (publish, deploy) runs outside the lane, per scope, newest commit wins.
- **Dependency updates between repos are scoped too.** An update that changes none of a consumer's inputs (by content hash) is not tested or published for that consumer.
- **Build once.** The check's build of the merged tree is the artifact that ships, addressed by hash.

OGM example: game PRs already test only their own game; the coupling left is the core bump (about 9 a day, four suites and four publishes each, 27 to 31 % provably no-ops), one merge lock with publishing inside it, and batches bisected by PR position. Core runs all 52 packages on every PR.

## (h) Canary, promote and rollback

One pattern at three levels, each a hook the repo declares and the Flow ledger records.

| level | canary | promote when | roll back when |
|---|---|---|---|
| aiur's own release | boot the new build on a scratch instance and make one real dispatch decision | the dispatch is allowed and starts | the live daemon makes no dispatch for 10 min with candidates, or fails to boot twice: return to the previous release directory |
| a platform deploy (services, app) | a rehearsal of the riskiest path on a fixture before the switch (for OGM: publish a fixture game through the real sandbox and gate) | the real-path check passes on the new build | the real-path check fails twice: switch back, mark the sha bad, open one ticket |
| a product build (a game, a site) | the build's own boot check before merge | its post-publish check passes; until then the last good build stays live | n/a: a failing build is never promoted |

Rules that make it safe:

- **The check must look at the path people use** (engine, role, route) and must be green when prod is fine. A check that is noisy or has never passed is fixed before it gates anything.
- **New gates start in report-only mode** over everything already live, and switch on when the list is empty.
- **Schema changes are forward-compatible for one release**, or the rollback is declared unavailable for that deploy.
- **Every promote and rollback is a ledger event** on the tickets in that deploy.

```yaml
deploy:
  targets:
    stack:   { trigger: on_merge, canary: publish-fixture, verify: real-path, rollback: previous_release }
    game:    { trigger: after_merge, scope: per_game, promote_on: play-check, keep_last_good: true }
  gates_default_mode: report
```

OGM example: three platform PRs merged within four hours on 11-28 and each broke prod differently; player-facing breakage added up to about 160 to 190 incident-hours over eight incidents in a 336-hour window (a sum per incident, not clock time); the play check was green for 17 hours while every game showed "Try again" for the owner on an iPhone.

## (i) How the new pieces fit the Fleet Autopilot plan

| new piece | Autopilot capability | relation |
|---|---|---|
| events inside a stage (turns, commands, CI steps, lanes, deploys) | none | **new** |
| classes of service and run-cost budgets | Lanes (per-label slots) | **extends**: slots become a class with a prompt profile, diff rules and budgets |
| state with no exit, edge check, identical failure, daemon not dispatching | Ticket reconciler, watchdog, self-heal | **extends**: the action and the fan-out ranking are new |
| merge read as closing | Ticket reconciler (`merged_pr_closes`) | **corrects**: must land before that rule acts |
| false turn end, turn that cannot change anything | none | **new** |
| gate ignored, check that cannot gate, run over budget, round not reviewable, ask not confirmed | none | **new** |
| expedite lane | Lanes | **extends** |
| scopes, check tiers, merge lanes, frozen PR | Merge pipeline | **extends**: lanes per scope and the freeze are new |
| aiur release canary and rollback | Release keeper (soak gate) | **extends**: requires a real dispatch |
| platform and product promote and rollback | Host jobs (`after_merge`) | **extends**: jobs declare `canary`, `verify`, `rollback` |
| provider forecast and pacing budget | Age alerts (usage over 80 %), per-label slots | **extends** |

## Phasing

**Superseded.** This table is the first audit's plan. [08](08-solutions.md) holds the current one: two aiur defects first (A1 killed commands, A4 merges read as closing), the ledger in weeks 3 to 5, and no "close on merge" rule in act mode before A4. Struck items below rested on the refuted 5,700 h figure.

| phase | when | build | proof |
|---|---|---|---|
| 0 | now, no aiur code | **Interim:** run 01's `build.py` daily on the host and post its p50/p90 and top wait class into the hourly pass. **Ops fixes from 02:** RestoreBound publish (P0), ~~close merged-but-open tickets~~ (wrong for review-round merges; see A4), decide the 22 declared blockers, triage the 118 never-queued tickets | the daily report exists; RestoreBound on prod |
| 1 | launch week, with Autopilot phase 1 | stage ledger (daemon-known events only); `aiur flow` CLI and API; reconciler rules done-work, merged-not-closed and untriaged, in report mode | `aiur flow` reproduces 01's medians within 10 % for the same week |
| 2 | week 2 | `aiur flow emit` for external stages; the Flow page with the SLO table; stage-age detectors through the inbox; hold expiry; decline-pattern detector; ~~done-work rule in act mode~~ (after A4 only) | ~~post-merge turns near 0~~; untriaged > 1 h = 0; every stage shows p50/p90 |
| 3 | weeks 3–4 | Command classifier (false blocked-on-human), believed-blocked fact check, review-queue cap via lanes, rework cause tags | blocking engineering questions to Kevin = 0; first-pass yield on the dashboard |
| 4 | week 4+ | `flow.optimize` with `aiur experiments`, auto-apply allowlist, toil log, weekly constraint report | two consecutive constraint cycles with a prediction and a measured result |

**Targets after four weeks** (proposals): filed → merged p90 from ~48 h to under 24 h; ~~post-merge agent turns from ~375 h per two weeks to under 20~~ (struck: true empty post-merge turns were about 16 h in five days); verdict → next round visible median from 329 min to 90; flow efficiency from ~15 % to 30 %; no ticket untriaged over 1 h.

**Updated after the deep dive.** [08](08-solutions.md) holds the full phased plan. The order changes in three ways: (1) two aiur defects go first, ahead of any new feature (the false turn end, and merges read as closing); (2) the stage ledger starts with the inside-the-stage events for turns and commands, because that is where the median path loses its time; (3) the expedite lane and the merge lanes land with the Flow page, in weeks 3 to 5. Targets added: a small change live and checked in 18 to 35 minutes; a normal feature in 90 minutes to 2 hours (a goal, no measurement behind it); every ticket with a verified time.


## Risks

- **Event gaps make wrong numbers look right.** Every external stage needs a "last emitted" heartbeat, so a silent emitter shows as missing data, not as zero wait.
- **Act-mode reconciler rules can close real work.** The "next rung on the same ticket" pattern is real (14 of 16 core re-dispatches after merge opened a new PR). Gate it on an explicit marker, keep report mode for a week, and log every act.
- **Goodhart.** Speed targets without the first-pass-yield and verify guardrails would push rounds out unfinished. Every lead-time SLO ships with its guardrail.
- **Ledger cost.** About 50 events per ticket at ~30 tickets a day per repo is trivial for SQLite. The daemon's BEAM load (2 cores) is the thing to watch, so the ledger writes asynchronously.
- **Acting on a wrong fact is worse than not acting.** The running build closes tickets after a review-round merge because it cannot see the PR body. Every act-mode rule names the facts it reads and treats "unknown" as "do nothing".
- **The expedite lane can become the only lane.** Its limit of two in flight and the diff rules are enforced by code; demotion is automatic and logged.
- **Affected-only selection can skip a real dependency.** Undeclared build edges exist (in OGM, one package builds the web app without declaring it). The full suite on main and nightly is the backstop, and a red main after a skipped suite is counted against the selection.
- **A rollback needs a trustworthy check and compatible data.** Noisy checks are fixed first; schema changes are forward-compatible for one release.
- **Retries hide real failures.** Retries always record the flake, and a test that passes only on retry three times in a week is quarantined with a ticket.
