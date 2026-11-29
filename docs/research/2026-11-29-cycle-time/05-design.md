# 05 Design: a cycle-time system for aiur

Generic to any aiur repo, not Open Game Maker. It builds on the measurements in [02](02-where-time-goes.md), the practice in [04](04-external.md), and two plans already on the table: the PC aiur session's **Aiur Fleet Autopilot** (eight `fleet:` capabilities) and the [ops-root-causes](../2026-11-29-ops-root-causes/README.md) tiers. Where this design reuses one of their pieces, it says so; §5 lists the overlap.

The goal Kevin set: a process that measures every stage of every ticket, sees anything taking longer than it should, and keeps removing the biggest delay, on its own, for any project on the factory.

## Design principles

1. **Clocks from typed events, not from labels.** Labels are what we have today. They are written late, overlap, and can't tell waiting from working. aiur already knows when it dispatches, declines, starts and ends a turn, and when a PR opens or merges; it just doesn't keep it.
2. **Every interval is either work or a named wait.** Flow efficiency, and the question "what is it waiting for?", both fall out of that.
3. **Watch the tail and the age of each item in its stage.** Medians are fine here (about 5 h to merge). The p90 is two days, and nothing alerts on it.
4. **One loop names one constraint at a time.** It changes one thing, writes down a prediction, and checks the result next period (theory of constraints plus Toyota Kata). It does not run a dashboard of 30 alarms.
5. **Code measures, the model judges.** Numbers, ages and detectors are deterministic. The model only classifies: is this question engineering or product? Is this rework a spec error? Is this "blocked" real?
6. **Reconcile, report first.** Detectors start in report mode and switch to act per rule after a clean week. This is the Fleet Autopilot pattern.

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

`post_merge_noise` is any active state on a ticket whose final PR merged with no newer PR open. It is the class that cost ~5,700 ticket-h here.

### Read side

- `aiur flow [--since] [--ticket] [--json]` prints per-ticket stage clocks: the ledger in 01, built by the daemon instead of by a script.
- `GET /api/v1/flow/tickets`, `/flow/stages` (p50/p75/p90 per stage over a rolling window) and `/flow/wip`.
- `aiur history export --flow` for analysis tickets and `aiur experiments`.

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
| merged → closed | 10 min | 95 % | 132 min median, games |
| hold age | renew every 72 h | 100 % renewed | no expiry today |
| headline: filed → merged | 24 h | 90 % | p90 47–49 h |

## (c) Detectors

Each detector is a rule in the Autopilot's reconciler/watchdog framework, with the same `report → act` switch, logging and inbox routing. Thresholds come from the SLO table, so the optimizer can tune them in one place.

| detector | fires when | report | act (after a clean week) | 02 cause |
|---|---|---|---|---|
| **stage age** | any item's age in its stage exceeds its budget, or 2× its budget | inbox line naming the ticket, stage, age and wait class | wake the Executor; escalate to the human only at 2× and only for human-owned waits | all |
| **done-work loop** | a turn or dispatch starts on a ticket whose final PR merged with no open PR, or whose issue is closed; or N consecutive no-diff turns | list | stop the worker, close the ticket or move it to its next rung only when a `next-rung` label or body field says so; free the slot | 1 (5,700 h) |
| **merged not closed** | PR merged, issue still open and active > 10 min | list | close, or clear the active labels | 1 |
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

The **model-judged** detectors (false blocked-on-human, believed blocked, rework cause) use a small fixed prompt with structured output. Each verdict is stored as an event so its accuracy can be audited. This is classification, the job CLAUDE.md rule 5 gives the model.

## (d) The continuous optimizer loop

A daemon job, `flow.optimize`, run daily, plus a light hourly check. It replaces the hand-run "find and remove the biggest delay" part of the hourly meta pass with a measured loop.

1. **Measure.** From the ledger, ticket-h by wait class over the last 24 h and 7 d, per repo and lane, and each stage's SLO attainment and p75 trend.
2. **Name the constraint.** The wait class with the most ticket-h on tickets that reached merge or prod in the window (Kevin's felt delay), cross-checked against the stage with the worst SLO miss. Exactly one is named, written to the constraint card and the inbox.
3. **Look up the playbook.** Each wait class maps to known levers:

   | wait class | levers |
   |---|---|
   | `post_merge_noise` | done-work detector to act mode; close on merge |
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

## Phasing

| phase | when | build | proof |
|---|---|---|---|
| 0 | now, no aiur code | **Interim:** run 01's `build.py` daily on the host and post its p50/p90 and top wait class into the hourly pass. **Ops fixes from 02:** RestoreBound publish (P0), close merged-but-open tickets, decide the 22 declared blockers, triage the 118 never-queued tickets | the daily report exists; RestoreBound on prod |
| 1 | launch week, with Autopilot phase 1 | stage ledger (daemon-known events only); `aiur flow` CLI and API; reconciler rules done-work, merged-not-closed and untriaged, in report mode | `aiur flow` reproduces 01's medians within 10 % for the same week |
| 2 | week 2 | `aiur flow emit` for external stages; the Flow page with the SLO table; stage-age detectors through the inbox; hold expiry; decline-pattern detector; done-work rule in act mode | post-merge turns near 0; untriaged > 1 h = 0; every stage shows p50/p90 |
| 3 | weeks 3–4 | Command classifier (false blocked-on-human), believed-blocked fact check, review-queue cap via lanes, rework cause tags | blocking engineering questions to Kevin = 0; first-pass yield on the dashboard |
| 4 | week 4+ | `flow.optimize` with `aiur experiments`, auto-apply allowlist, toil log, weekly constraint report | two consecutive constraint cycles with a prediction and a measured result |

**Targets after four weeks** (proposals): filed → merged p90 from ~48 h to under 24 h; post-merge agent turns from ~375 h per two weeks to under 20; verdict → next round visible median from 329 min to 90; flow efficiency from ~15 % to 30 %; no ticket untriaged over 1 h.

## Risks

- **Event gaps make wrong numbers look right.** Every external stage needs a "last emitted" heartbeat, so a silent emitter shows as missing data, not as zero wait.
- **Act-mode reconciler rules can close real work.** The "next rung on the same ticket" pattern is real (14 of 16 core re-dispatches after merge opened a new PR). Gate it on an explicit marker, keep report mode for a week, and log every act.
- **Goodhart.** Speed targets without the first-pass-yield and verify guardrails would push rounds out unfinished. Every lead-time SLO ships with its guardrail.
- **Ledger cost.** About 50 events per ticket at ~30 tickets a day per repo is trivial for SQLite. The daemon's BEAM load (2 cores) is the thing to watch, so the ledger writes asynchronously.
