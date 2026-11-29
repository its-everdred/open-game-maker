# 13 Inside the worker: where an agent's own time goes

2026-11-29. Lens: the time between "dispatched" and "PR ready", seen from inside the worker. Builds on [02 Where the time goes](../02-where-time-goes.md), which measured agent time from labels only ("aiur exports no turn timestamps"). This note measures it from the workers' own rollouts.

## Short version

- **Codex workers spend 20 % of their turn time thinking and 69 % waiting on commands.** Tests alone are 31 %. (402.6 h of main-thread turn time, 4,091 turns, 161 tickets, 11-25 16:30Z to 11-29 19:42Z.)
- **Every message aiur delivers into a running turn kills every command the worker has running.** 761 commands died with exit 137, 35.9 h of run time, in 594 kill moments. 415 of them died seconds before a 5-minute "progress check-in" ping arrived. In no case did a command survive a mid-turn message. A command longer than 10 minutes finishes 35 % of the time.
- **81 % of turns do no work.** 3,328 of 4,091 turns made no edit, commit, push or PR; 3,041 of those lasted under 2 minutes. They used 19.6 h of slot time and 1.85 billion tokens. Causes: check-in pings that start a turn (869), "continuation" turns after a turn that ended still waiting (1,242), and refused handoffs.
- **Whole-repo gates almost never finish inside a core worker.** `pnpm lint` succeeded 2 times in 48; whole-repo typecheck 20 %, test 19 %, build 45 %. 33 h spent. AGENTS.md tells workers to run them; CI runs them anyway in 26 minutes.
- **A one-line fix costs the worker 8 to 13 minutes.** The rest of its lead time is outside the worker (CI 20 min, publish 9 min on the fast path; hours of queue on the slow one).
- **26 % of handoffs are refused** (404 of 1,571 `aiur_set_ticket_state` calls), 166 of them for the format of the PR body's "Local tests" bullets. 178 refusals were still unresolved when the turn ended, which feeds the no-op continuation loop.

## Method

Sources, all read-only:

- Codex rollouts: `~/.aiur/accounts/codex/gamebuilder/sessions/2026/11/{25..29}/rollout-*.jsonl`. 759 files, 5 GB: 180 main worker threads (111 core, 69 games) and 579 subagent threads. There are no rollouts for 11-22 to 11-24 on disk.
- Claude worker sessions: `~/.claude/projects/-home-orangekid--aiur-w-its-everdred-*/*.jsonl` modified since 11-24: 169 main sessions and 95 subagent files, 78 tickets. `~/.claude-2` has none in the window.
- Ledger: `../data/ledger-core.csv`, `../data/ledger-games.csv` (filed, dispatched, first PR, merged, published).
- Config: core `.aiur/config`, `.aiur/hooks`, `.aiur/prewarm`; games `.aiur/hooks`; `~/github/aiur/src/lib/aiur/progress_checkin/worker.ex`; `~/.bashrc`.

How each number is made:

- **Turn**: `task_started` to `task_complete` or `turn_aborted` in the rollout. Stray records after a turn ended are dropped (they made 225 false turns of 121 h in a first pass).
- **Command time**: Codex writes a `CommandExecution` record when each process exits, with its command line, exit code and true duration. 50,263 commands (43,391 main, 6,872 subagent).
- **Per-second accounting** of each turn: a second counts as *waiting on a command* if a command was running (heaviest kind wins), else *tool overhead* if a tool call was in flight (aiur tools, edits, polls with nothing running, waiting on subagents), else *model* (thinking, generating, API latency). Model time that overlaps a running command is counted as waiting, and shown separately where it matters.
- **Silent**: a gap over 10 minutes with no activity inside a turn (7.5 h, taken out of model time).
- **No-op turn**: no file change, no shell write to a source file, no commit, push or PR. File changes made with `python3 - <<PY … write_text` or `sed -i` are detected by pattern, so a few real edits may be missed.
- **Kind of command**: by pattern on the command line (install, test, build, typecheck, lint, verify/capture, other `gm`, gh, git, skill read, read, script). A compound command takes its heaviest kind.
- **Claude sessions**: tool time is tool_use to tool_result. Time between an assistant's final message and the next prompt is counted as idle, not model. Two tool calls that span a suspended process (9.6 h and 2.0 h) inflate `git` and `read`.

Scripts and intermediate data: `~/.cache/ogm-cycle-time/w13/` (`an2.py` parser, `rep2.py` painter, `q3.py` to `q11.py` queries, `claude_an.py`, `tickets.md`). Nothing else was written. No GitHub API calls were made.

## 1. Where turn time goes

### Codex main threads (402.6 h)

| share | hours | what |
|---|---|---|
| 69.1 % | 278.6 | waiting on commands |
| 19.9 % | 80.3 | model: thinking and generating, nothing running |
| 9.1 % | 36.7 | tool overhead: aiur tools 10.3, waiting on review subagents 10.1, polls with nothing running 7.9, exec overhead 3.4, edits 3.3 |
| 1.9 % | 7.5 | silent gaps over 10 minutes |

Waiting on commands, by kind:

| kind | hours | share of turn time | commands | median | p90 | failed |
|---|---|---|---|---|---|---|
| test | 124.5 | 30.9 % | 5,288 | 37 s | 234 s | 34 % |
| build | 34.6 | 8.6 % | 984 | 73 s | 468 s | 20 % |
| typecheck | 23.8 | 5.9 % | 1,321 | 43 s | 225 s | 20 % |
| other `gm` (look, build state, live-build) | 16.6 | 4.1 % | 1,188 | 18 s | 185 s | 45 % |
| lint and prettier | 15.6 | 3.9 % | 2,261 | 16 s | 59 s | 10 % |
| scripts (python, node, blender) | 15.5 | 3.8 % | 2,878 | 5 s | 77 s | 14 % |
| git | 10.1 | 2.5 % | 6,515 | 2.8 s | 15 s | 8 % |
| gh | 9.7 | 2.4 % | 4,720 | 6.3 s | 20 s | 10 % |
| reads (cat, sed, rg, ls) | 9.4 | 2.3 % | 13,506 | 2.1 s | 8 s | 6 % |
| verify and capture | 8.9 | 2.2 % | 1,154 | 7.5 s | 84 s | 23 % |
| install | 4.4 | 1.1 % | 400 | 13 s | 82 s | 8 % |
| skill and AGENTS reads | 1.9 | 0.5 % | 2,432 | 2.3 s | 11 s | 3 % |

Hours here are wall time with overlaps removed. Summed process time is 397 h, because workers run commands in parallel.

By repo: core 281.5 h in 1,745 turns (model 18.9 %, commands 69.7 %: tests 35.3 %, typecheck 7.7 %, build 6.2 %, lint 5.5 %); games 121.6 h in 2,346 turns (model 22.2 %, commands 67.7 %: tests 20.6 %, build 14.1 %, other `gm` 13.6 %, verify 6.0 %). Core workers wait on tests and typecheck; games workers wait on builds and captures.

### Subagent threads (37.3 h, mostly code review)

Model 69 %, reads 11.5 %, git 4.9 %. They read and think; they rarely run anything heavy.

### Claude worker sessions (137.0 h active, 169 sessions, 817 turns)

| share of active | hours | what |
|---|---|---|
| 26.8 % | 36.7 | model |
| 19.8 % | 27.2 | test |
| 7.6 % | 10.3 | `sleep` loops waiting on a background test or build |
| 6.0 % | 8.2 | build |
| 3.7 % | 5.0 | verify |
| 3.4 % | 4.6 | typecheck |
| 3.2 % | 4.4 | other `gm` |
| 4.1 % | 5.6 | gh |
| 9.2 % / 9.1 % | 12.6 / 12.5 | git / reads (inflated by the two suspended calls) |
| 1.9 % | 2.6 | install |

Another 26.8 h sat idle between turns inside open sessions. 126 of 169 sessions made no edit with the Edit tool. Heavy commands plus sleep are 47 % of active time. Claude workers do not show the kill pattern of section 2: their Bash calls run in the foreground.

## 2. Mid-turn messages kill running commands (Codex)

**Measured.** 761 main-thread commands ended with exit 137 (SIGKILL), 35.9 h of run time, in 594 distinct moments. What arrived within 15 s after each kill:

| what followed the kill | commands | run time lost |
|---|---|---|
| `operator.progress_request` (the 5-minute check-in ping) | 415 | 23.2 h |
| "Continuation guidance" message | 175 | 4.0 h |
| nothing within 15 s | 70 | 4.0 h |
| turn aborted | 39 | 1.6 h |
| issue comment event | 26 | 0.2 h |
| rework message | 14 | 1.8 h |
| other | 22 | 1.1 h |

The reverse test: of every message injected into a turn, how many found a command running and left it alive? **None.** Mid-turn pings: 246 killed commands, 259 found nothing running, 0 survived. Mid-turn continuation messages: 124 killed, 140 nothing running, 0 survived. Other mid-turn messages: 9 killed, 615 nothing running, 0 survived. Kernel logs show no OOM kills of worker commands in the window (9 OOM lines, all Unreal, Blender and intake jobs on 11-25).

What was killed: 261 tests, 102 typechecks, 94 lints, 83 builds, 61 scripts. 377 were under a minute old, 144 between 1 and 2 minutes.

Survival falls with length:

| command length | heavy commands | succeeded | killed (137) | failed otherwise |
|---|---|---|---|---|
| under 30 s | 6,807 | 81 % | 172 | 1,090 |
| 30 s to 2 min | 3,537 | 71 % | 230 | 807 |
| 2 to 5 min | 1,492 | 60 % | 96 | 502 |
| 5 to 10 min | 467 | 49 % | 48 | 190 |
| 10 to 20 min | 231 | 35 % | 20 | 130 |
| over 20 min | 62 | 23 % | 8 | 40 |

270 identical commands were run again right after a killed or interrupted run, costing another 16.7 h.

**One trace.** Core #1412 (New Game auto-planner), rollout `27/rollout-2026-11-27T08-18-23-01a21dcc-….jsonl`: two `vitest` runs start at 22:17:15Z in the background; at 22:18:39.76, .80 and .88Z three processes (both test runs and a `cat` writing the workpad) end with exit 137; at 22:18:43.7Z `thread_settings_applied` is logged and at 22:18:43.9Z a user message with three stacked `operator.progress_request` events appears in the same turn. The worker answers the ping, then starts the tests again.

**Root cause (likely, not proven at the Codex source).** aiur's check-in worker publishes `ticket.<id>.operator.progress_request` every 5 minutes for each active agent (`src/lib/aiur/progress_checkin/worker.ex:32`, `@default_interval_ms 5 * 60 * 1_000`). Its own doc says delivery is "non-interruptive: … never interrupting an active tool call" (same file, lines 17-19). aiur delivers mid-turn input to Codex with `turn/steer` (`src/lib/aiur/codex/operator_delivery.ex:11-14`). Codex workers start long commands with a 1-second yield, so the tool call returns at once and the process runs in the background. aiur then sees no active tool call and steers, and Codex 0.172 ends the background processes when the steer lands. The same happens for any other mid-turn message.

1,386 pings reached Codex workers in 4.1 days (11-26: 381, 11-27: 466, 11-28: 301); core #1412 got 41, games #1107 38.

**Fix.**
1. aiur: hold every non-urgent delivery (check-in pings first) while the thread has live exec sessions, or deliver pings without a steer. Better: stop asking the model at all. The daemon already receives `progress.status` events (1,430 in the window) and can read the workpad; a ping that costs a model request and kills a test run buys a number.
2. aiur: add a regression test with a fake Codex session that has a running background command when a steer is sent.
3. Until then: set the check-in interval to 0 or 30+ minutes on both OGM daemons (one config value if exposed; otherwise an aiur ticket).

**Saving (estimate).** 35.9 h of killed run time plus 16.7 h of immediate reruns in 4.1 days: about 90 h a week of worker time, roughly 13 % of all Codex turn time. On large tickets it is 1 to 1.6 h each (core #1445: 97.8 min killed; games #1056: 78.8; core #1531: 73.5; core #1412: 60.7). It also removes the reason long gates never finish (section 4).

## 3. Turns that do nothing

| what started the turn | turns | hours | median length | no-op turns | no-op under 2 min | tokens, no-op (M) |
|---|---|---|---|---|---|---|
| "Continuation guidance" (previous turn ended, ticket still active) | 1,487 | 162.1 | 14 s | 1,242 | 1,197 | 827 |
| full prompt (dispatch) | 471 | 66.0 | 143 s | 302 | 207 | 500 |
| skills pointer (re-dispatch on an existing thread) | 523 | 60.5 | 38 s | 395 | 355 | 516 |
| `operator.progress_request` ping | 869 | 42.9 | 10 s | 823 | 807 | 415 |
| rework message | 378 | 30.6 | 96 s | 271 | 211 | 652 |
| issue comment event | 147 | 28.3 | 84 s | 96 | 75 | 162 |
| `ci.rewake` | 136 | 2.5 | 35 s | 135 | 126 | 138 |
| other | 80 | 9.7 | | 64 | 62 | 38 |
| **all** | **4,091** | **402.6** | **22 s** | **3,328** | **3,041** | **3,248** |

- 3,041 no-op turns under 2 minutes: 19.6 h of slot time, 1,849 M tokens (7.6 % of the 24,456 M the main threads used; almost all cached input). Median 412,000 tokens per such turn, because each one re-sends the whole thread.
- What the short no-op turns say when they end: waiting on the Executor, a host step or review 1,239; ping answered 785; waiting on CI 308; blocked on a dependency 274; no text 262.
- Chains: 554 runs of back-to-back no-op continuation turns, 31 of them 5 or more long, the longest 13. `max_turns: 12` in `.aiur/config:117` is the only stop.
- Examples: games #1027 (Dusk Helm marketing hero loop) 135 turns, 109 no-op, 105 min; core #1578 (glass buttons) 57 turns, 46 no-op; core #1526 (asset used-in index) 17 turns, 16 no-op; games #1063: "No operator update has arrived. PR #1091 is merged, and the `:no_open_pr` handoff failure remains reported to the Executor."
- 287 longer no-op turns (26.6 h) are real waiting or checking: other `gm` 3.9 h, tests 2.9, builds 2.3, gh 1.9.

**Root cause.** Three things start a turn when the worker has nothing to do: (a) a ping arriving between turns starts one (869); (b) a turn that ends without changing the ticket's state gets a continuation turn, up to 12; (c) a refused handoff (section 6) leaves the state unchanged, so (b) fires. 02's "noop_turns_bounded" alerts (94 games, 53 core) are this loop seen from outside.

**Fix (aiur).**
1. Never start a turn for a check-in ping; answer from the last `progress.status`.
2. After one continuation turn that makes no tool write and no state change, stop continuing: park the ticket as "waiting on <what the worker said>" and wake it only on the event it named (CI result, Executor comment, blocker merged).
3. Give the worker a "nothing to do until X" end state so it can say so once.

**Saving (estimate).** About 33 h a week of slot time and about 3,100 M tokens a week (7 to 8 % of Codex use; the 11-24 quota outage in 02 cost 20.7 fleet-h). It also cuts the false "in progress" time 02 counted after merge.

## 4. Whole-repo gates inside core workers

| command, whole repo | runs | hours | median | p90 | succeeded |
|---|---|---|---|---|---|
| `pnpm lint` | 48 | 9.6 | 466 s | 1,856 s | 4 % |
| typecheck (`pnpm -r … run typecheck`) | 41 | 9.3 | 155 s | 2,627 s | 20 % |
| test | 98 | 7.3 | 122 s | 575 s | 19 % |
| build | 42 | 6.8 | 86 s | 1,863 s | 45 % |

Counting every repo-wide `pnpm lint` form (74 runs, 10.5 h): 33 ended with exit 137, 20 with exit 1, 17 with 0. One form of whole-repo typecheck had a median of 43 minutes over 5 runs, 3 of which failed (longest 63 min, killed, core #1352). Targeted work is the norm and is fine: 3,147 targeted test runs (93.6 h, median 53 s, 61 % pass) and 582 one-package typechecks (median 82 s).

**Root cause.** `AGENTS.md` in the core repo says "Run the repository gates: `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`". On a host at load 40 to 100 these take 8 to 45 minutes, a ping lands every 5 minutes, and CI runs the same gates in a median 25.7 min (02, cause 14) on a quiet runner.

**Fix (core).** Change AGENTS.md and `.aiur/prompt.md`: run lint, typecheck and tests for the packages the diff touches (`pnpm --filter "...[origin/main]" …`), then push and let CI run the whole repo. Add a `gm gate` (or `pnpm gate:changed`) script so the worker runs one command and cannot pick the slow form.

**Saving (estimate).** About 30 h per 4 days, 50 h a week; 20 to 60 minutes on each ticket that tries the full gates (25 tickets ran `pnpm lint`).

## 5. Slow, repeated commands

Core, by total time (process time; runs; tickets; median; failures):

| hours | runs | tickets | median | failed | command |
|---|---|---|---|---|---|
| 5.9 | 34 | 25 | 466 s | 34 | `pnpm lint` |
| 5.1 | 114 | 13 | 118 s | 48 | `pnpm --filter @ogm/api exec vitest run <files> --maxWorkers=1 --testTimeout=N` |
| 4.2 | 77 | 18 | 139 s | 19 | `pnpm --filter @ogm/api typecheck` |
| 3.6 | 220 | 29 | 34 s | 96 | `pnpm --filter @ogm/gm-cli exec vitest run <files>` |
| 3.5 | 53 | 15 | 169 s | 19 | `pnpm --filter @ogm/web exec tsc --noEmit` |
| 3.3 | 26 | 15 | 200 s | 21 | `pnpm --filter @ogm/gm-cli typecheck` |
| 3.2 | 18 | 14 | 586 s | 18 | `pnpm --filter @ogm/api test -- <files>` (runs the whole package; all 18 failed) |
| 3.1 | 149 | 22 | 55 s | 15 | `pnpm --filter @ogm/gm-cli exec tsc -p tsconfig.json --noEmit` |
| 20.3 | 291 | 4+ | | | `playwright test` in all forms (core #1445: 117 runs, core #1449: 69) |
| 1.6 | 79 | 64 | 46 s | 5 | `pnpm install --frozen-lockfile` |

Games:

| hours | runs | median | failed | command |
|---|---|---|---|---|
| 11.5 | 119 | 248 s to 346 s | 32 | `pnpm --filter @game/dusk-helm build` |
| 5.6 | 66 | 204 s to 224 s | 8 | `pnpm --filter @game/blobs build` |
| 6.3 | 105 | 142 s to 271 s | 33 | `pnpm --filter @game/blobs test` |
| 3.7 | 71 | 159 s | 14 | `pnpm --filter @game/dusk-helm test` |
| 12.6 | 303 | 151 s to 328 s | 190 | `gm look shell …` (app-shell capture) |
| 6.8 | 223 | | 66 | `gm check` |
| 3.7 | 21 | 6 to 8 min | 21 | `python3 -m http.server … dist` left running until killed |

Each row adds the two spellings workers use (`OGM_BLOB_ROOT=… pnpm …` and `export OGM_BLOB_ROOT=…; pnpm …`); the median is the range across them.

- **Game builds.** A Dusk Helm build has a median of 248 s (p90 811 s; 14.6 min twice on games #1118). `games/dusk-helm/package.json:11` runs `stage-media`, `stage-loading` and `gm build assets --tier mobile,desktop` before every build, whatever changed. A games ticket builds a median of 4 times (games #1052: 23). When the worker cannot write the asset card index (`EROFS … assets-local/index/.cards.index.*.tmp`, 46 builds), the build rebuilds the index in memory: Dusk Helm median 406 s against 220 s, Blobs 550 s against 183 s.
- **App-shell captures.** 190 of 303 `gm look shell` runs failed (11.2 h), mostly Playwright timeouts waiting for the game under software GL on a loaded host. `gm check` then fails on the missing stills. This is the origin of the "waiting on a host capture" no-op turns.
- **API tests.** A targeted `@ogm/api` run has a median of 118 s; vitest's own summary puts about half in import (`Duration 71.02s (import 52%, tests 43%)`, core #1412).
- **Test failures** (1,813 failed runs, 73.8 h): assertion failures 981 (36.8 h, normal while developing), killed or timed out by signal 307 (11.8 h), tests that hit their own timeout 263 (10.7 h), other 261 (14.4 h). About 30 % of failed test time is the host, not the code.
- **Identical reruns.** 80.7 h of the 293.7 h of heavy command time went to second and later runs of the exact same command on the same ticket. Some are the normal edit-test loop; 16.7 h followed a kill.

**Fixes.**
- Open-Games: make the asset stage incremental (skip `prebuild` when no asset input changed; content-hash stamp), and add a `build:code` script (tsc + vite only) for UI and logic tickets. Estimate: 3 of 4 builds per ticket drop from about 4 min to about 1 min, 9 min per games ticket, about 16 h a week.
- executor-host / core: give workers a writable card-index path (a per-workspace index dir, or add `assets-local/index` to `writableRoots`). Saves about 3 to 6 min on each affected build (46 in the window).
- core: one shared capture service on the host (queue, one browser at a time, hardware GL), called by `gm look shell`, so captures stop failing under load. Estimate 11 h a week of failed runs plus the no-op waiting that follows.
- core: speed up `@ogm/api` test start-up (shared module cache or `--pool=threads --no-isolate` for the unit files; pre-built `dist` of workspace deps). Estimate 30 to 50 % off 62.7 h of core vitest time.
- core: `--bail` and a default per-test timeout that fits a loaded host, so a hung test costs seconds, not 10 minutes.

## 6. Refused handoffs

1,571 `aiur_set_ticket_state` calls; 404 refused (26 %); median call 9 s, p90 26 s, 5.6 h in total.

| refusals | reason |
|---|---|
| 166 | PR body check: "Local tests command bullet must be exactly - `command` -> result" (119), "bullets must be one unbroken list" (28), "Policy must be all, partial or none" (19) |
| 86 | "the latest review's findings could not be read" (`:no_open_pr` 70, GitHub errors 16) |
| 63 | "Aiur tool execution failed." |
| 31 | "PR head is unchanged and required checks are failing" |
| 19 | "PR conflicts with its base" |
| 15 | empty reply |
| 24 | other |

330 refusal episodes; 152 were fixed in the same turn (median 28 s, p90 2 min; 7.5 h in all); **178 were not fixed before the turn ended**. Those leave the ticket in its old state and start the continuation loop of section 3.

**Root cause.** The handoff is a strict gate on text the model writes by hand, and two of its failure modes (`:no_open_pr` after the PR merged; generic tool failure) are aiur's own state errors, not the worker's.

**Fix (aiur).** Generate the "Local tests" section from the commands the worker actually ran (aiur has them), or accept and normalise near-misses. Treat "PR already merged" as done, not as an error. Return a machine-readable reason and the fixed body. **Saving (estimate):** 7.5 h a week directly, and most of the 178 loops (several hours of no-op turns and their tokens).

## 7. Start-up, context and environment

- **Dispatch to first turn**: median 163 s, p90 11 min (102 tickets). Workspace clone, hooks and agent boot.
- **Time to first edit**: median 2.4 min after the first turn starts (p75 3.7, p90 6.2; 78 first turns). 19 commands on the way, mostly reads and `gh`. Workers start fast; orientation is not a sink.
- **Missing dependencies in core workspaces.** Core's `after_create` hook clones and links but does not install (`.aiur/hooks`), and `prewarm.enabled: false` (`.aiur/config:160`). 77 of 97 core tickets ran an install themselves: 288 installs, median 104 s per ticket, p90 313 s, 3.0 h. The usual path is a failed command first: "Command \"prettier\" not found" 31, "\"vitest\" not found" 22, "\"gm\" not found" 10. Games installs in its hook and re-checks in `before_run`; 33 of 64 games tickets still installed (median 29 s).
- **`rg` is not on the worker PATH**: "rg: command not found" 42 times.
- **Every command pays shell start-up.** Codex runs each command as `/bin/bash -lc`. `~/.bashrc:7-9` loads nvm before the interactive guard on line 11. A trivial command (`pwd`, `git rev-parse`) has a median of 1.9 s (p90 6.0 s); a single-file `cat` 2.3 s. With 50,263 commands that is an estimated 15 to 25 h in 4.1 days. The split between nvm and host load was not measured (no benchmarks were run).
- **Skill and context reads**: 2,640 reads, 4.5 h, 30.8 M characters (about 7.7 M tokens before caching). `aiur-agent/SKILL.md` was read 671 times, `AGENTS.md` 180, `ce-code-review/SKILL.md` 134. Of 1,627 `SKILL.md` reads, 844 repeated a read already made in the same thread. Small in time, a real share of fresh input tokens.
- **Polling.** 48,631 of 100,284 model round trips (48 %) were polls of a background command (`write_stdin` with a 1-second yield). 7.9 h were polls with nothing running. The time cost is small; the token cost is half the request count.
- **Sandbox denials** (main threads): timeouts 921, network 299 (128 are `ECONNREFUSED 127.0.0.1` in web tests whose API server was not up), not-found 267, read-only file system 181 on 60 tickets (card index 46 builds; `github-quota/*-secondary-hold.tmp` under `~/.aiur/repo` 25; "Failed to create socket directory" 4), permission 15.
- **Aborted turns.** 451 turns ended `aborted: interrupted`; 128 of them were over 10 minutes long (120.7 h of turn time), 53 had edits and no commit, and 142 heavy commands were cut (9.3 h). 11-27 had 39 and 11-28 had 49, the days 02 counted 34 daemon restarts.

**Fixes.**
- core: install in `after_create` the way games does (`pnpm install --offline --frozen-lockfile`), or turn prewarm on. Saves 2 to 5 min per core ticket and the failed first command.
- executor-host: move the nvm lines in `~/.bashrc` below the interactive guard and put the pinned node on PATH for workers (or set a lean `shell_environment_policy` in the gamebuilder `config.toml`); install ripgrep where the sandbox can see it. Estimate 0.5 to 1.5 s per command, 10 to 20 h a week.
- aiur prompt: tell Codex workers to wait on a long command in one call (a yield as long as the command should take) instead of 1-second polls; this also keeps a tool call "active" so nothing is steered into it.
- aiur: checkpoint (commit to the ticket branch) before any interrupt it sends, and never interrupt for a restart with `--keep-agents`.

## 8. Self code review

- 74 tickets spawned review subagents: 556 spawns, median 6 per ticket (core #1445: 43, core #1412: 37).
- Review window (first spawn to last subagent result, per turn): 124 windows, 65.0 h, median 15 min, p90 81 min. Per ticket: median 23.6 min, p90 99 min (core #1412: 470 min, core #1445: 405).
- The main thread was blocked in `wait_agent` for 11.8 h of that; the rest overlapped with test runs.
- Subagent threads: 35.9 h, 1,849 M tokens. The review skill's own files were read in 1,855 commands (33.7 M characters).
- On small fixes it is already light (core #1611: 3 spawns, 1 minute of subagent time).

Review is not a top sink in time. Its cost is tokens and the long windows on large tickets, where review rounds repeat after each fix. **Fix (core prompt):** one review pass per PR head; re-review only the files changed since the last pass. Estimate 10 to 20 min on tickets over 1 h.

## 9. What a small change costs

PR-creating turns under 20 minutes (48 turns): median 12.1 min, 24 commands, 61 model round trips. Model 24 %, tests 18 %, build 15 %, other `gm` 7 %, gh 5 %, polls 4 %, aiur tools 4 %, install 3 %. Orientation takes a median 2.4 min and the tail after the last edit (final checks, PR body, handoff) 2.5 min (p90 12.9).

**Core #1611, release boundary reads pixel-art '@' rows as email addresses (PR #1612), the fast path:**

| step | clock (11-29 Z) | minutes |
|---|---|---|
| filed | 09:55 | |
| dispatched | 09:56 | 1 |
| first turn starts | 09:57 | 1 |
| first edit | 09:58 | 0.8 |
| PR open (one 7.8-min turn: model 2.4, test 2.1, typecheck 0.9, gh 0.8, install 0.5) | 10:04 | 7 |
| CI green | 10:24 | 20 |
| merged | 10:26 | 2 |
| published | 10:35 | 9 |

40 minutes ask to prod; the worker is 8 of them. Three commands were killed by a ping even here (0.8 min), and 5 no-op turns followed (3.5 min).

**Games #1118, Dusk Helm standard host Back button (PR #1122), the usual path:** filed 11-28 02:41Z, dispatched 04:31 (110 min in queue), first turn 05:04, PR 05:11 (9.6-min turn), rework turn 12:48 to 13:26 (38 min: two Dusk Helm builds of 14.6 and 13.8 min, tests 5.6, a 9-min `gm look shell` that was interrupted), CI green and merged 19:22, published 11-29 12:01. Worker time 48 min of a 33-hour lead time; 28 of those 48 minutes were two builds.

**Core #1615, invited Players see an empty library (PR #1616):** one 13.9-min turn (model 4.7, tests 4.7), merged 70 min after filing.

So inside the worker a one-line fix has a floor of about 8 minutes on core and about 10 on games (one game build). Everything else in the 5-hour median is outside the worker: queueing, CI, merge batches, publish, and no-op turns that keep the ticket "in progress".

Dispatched to first PR, all 102 tickets with both stamps: median 70 min, of which a median 46 min is inside turns (80 % of the elapsed time for the median ticket). The tail is idle between turns: 306 h in total on core (core #1448 Player-only access: 44.7 h elapsed, 8.5 h in turns).

## 10. Per-ticket timelines (sample of 16)

Lengths in minutes unless marked. "Killed" is commands ending with exit 137.

| ticket | what | filed → merged | turns (worked / no-op) | turn time | model / commands / overhead | top waits | killed |
|---|---|---|---|---|---|---|---|
| core #1611 | '@' rows read as emails | 0.51 h | 1 / 5 | 0.19 h | 28 / 56 / 17 % | gh 2.1, test 2.1 | 3 (0.8) |
| games #1172 | RestoreBound release boundary | 0.73 h | 1 / 1 | 0.15 h | 26 / 69 / 5 % | build 4.3 | 0 |
| core #1615 | invited Players see empty library | 1.17 h | 1 / 2 | 0.26 h | 37 / 56 / 7 % | test 4.7 | 4 (1.2) |
| core #1581 | publish rights check runs bare `gm` | 1.28 h | 2 / 1 | 0.82 h | 17 / 72 / 11 % | test 17.3, build 11.4 | 5 (4.1) |
| core #1569 (Claude) | web deploy source integrity | 1.11 h | 3 sessions | 0.55 h | model 5.5 | test 5.1, typecheck 5.0, install 2.4 | n/a |
| games #1118 | Dusk Helm Back button | 16.68 h | 2 / 3 | 0.80 h | 8 / 88 / 4 % | build 23.5, gm 8.1 | 1 (5.2) |
| games #1018 | Blobs HOLD preview and label | 29.86 h | 3 / 4 | 0.70 h | 9 / 79 / 12 % | test 24.2 | 1 (6.3) |
| games #1056 | Dusk Helm hero ignores input (P0) | 2.9 h | 3 / 17 | 1.43 h | 16 / 73 / 11 % | verify 22.7, gm 12.8, build 12.5 | 3 (78.8) |
| core #1495 | standard OGM Back button | 3.38 h | 3 / 6 | 1.56 h | 16 / 77 / 7 % | test 35.1, typecheck 17.9 | 8 (10.9) |
| core #1578 | glass buttons | 2.57 h | 11 / 46 (+1 Claude session, 64) | 1.75 h | 35 / 53 / 12 % | script 20.9, lint 9.9 | 16 (51.1) |
| core #1526 | asset used-in index | 23.47 h | 1 / 16 (+1 Claude session, 87) | 0.28 h | 26 / 57 / 17 % | build 4.1; Claude: sleep 23.6, test 12.6 | 0 |
| core #1531 | Re-review checkbox | 23.26 h | 4 / 3 (+2 Claude sessions, 72) | 4.04 h | 19 / 74 / 7 % | test 108.2, lint 26.1, typecheck 23.6 | 21 (73.5) |
| games #1027 | Dusk Helm marketing hero loop | 27.9 h | 26 / 109 | 4.75 h | 29 / 60 / 11 % | gm 67.7, build 49.8 | 2 (7.8) |
| core #1412 | New Game auto-planner | 41.66 h | 10 / 11 | 12.06 h | 23 / 60 / 17 % | test 214.2, build 95.2, lint 42.8 | 38 (60.7) |
| core #1445 | system-test audit, headless E2E | 41.13 h | 18 / 17 | 27.67 h | 12 / 80 / 8 % | test 1,023.1, script 73.8 | 13 (97.8) |
| core #1618 (Claude) | play view top nav regression | open | 6 sessions | 1.54 h | model 42.3 | test 20.6, sleep 9.7 | n/a |

Notes per ticket:

- **core #1581**: first turn aborted after 1.6 min by an issue comment; the second ran 46.5 min, of which tests 17.3 and builds 11.4. `prettier` was not found (no `node_modules`), then a 75-s install. An `@ogm/api` vitest run took 8.5 min and failed; the worker's last message: "Four tests timed out in the broader run and passed when rerun with a longer timeout … The ticket-state service did not respond to the CI handoff request".
- **games #1056**: the 53-min second turn is captures and builds (verify 19.9, build 12.5, `gm` 10.8). Three killed commands lost 78.8 min, one a 14-min capture. 17 no-op turns after the PR.
- **core #1531**: `pnpm lint` ran 27.2 min and failed, then 11.0 min and was killed. One 140-min turn was 69.6 min of tests. First PR came 9 h after dispatch.
- **core #1445**: 1,713 commands; 17 h of tests; the first edit came 166 min into the first turn; 9 installs; 43 review spawns; whole-repo test runs of 42.6 min (failed) and 37.7 min (killed).
- **games #1027**: 17 rework rounds. Each working turn is short (3.7 to 14.7 min); `gm live-build` and game builds dominate. 109 no-op turns cost 105 min and most of 481 M tokens.
- **core #1578**: 6 rework rounds in 2.5 h; four turns were started by a ping; 16 killed commands lost 51 min; the Claude session that finished it spent 56 of 64 min in model time.

The full generated timelines (every working turn of each ticket) are in `~/.cache/ogm-cycle-time/w13/tickets.md`.

## 11. Thinking, waiting, waste

Codex main threads, 402.6 h. The waste rows overlap (a killed lint run is in two rows), so they are not added up.

| | hours | share |
|---|---|---|
| thinking (model) | 80.3 | 20 % |
| waiting on commands | 278.6 | 69 % |
| tool overhead | 36.7 | 9 % |
| **identified waste inside those** | | |
| commands killed by a delivered message | 35.9 | 9 % |
| reruns right after a kill | 16.7 | 4 % |
| whole-repo gates that rarely finish | 33.0 | 8 % |
| short no-op turns | 19.6 | 5 % |
| shell start-up on every command (estimate) | 15 to 25 | 4 to 6 % |
| failed app-shell captures | 11.2 | 3 % |
| polls with nothing running | 7.9 | 2 % |
| refused handoffs | 7.5 | 2 % |
| installs in core workspaces | 3.0 | 1 % |

A fair reading is that a quarter to a third of worker time is avoidable without making the model any faster, and that the single largest item is aiur's own message delivery.

## 12. Proposals, ranked by saving

| # | change | layer | saving (estimate) |
|---|---|---|---|
| 1 | Never steer into a thread with live commands; stop check-in pings (or 30+ min) | aiur | about 90 h a week; 1 h+ on large tickets |
| 2 | Affected-package gates in the worker, whole repo in CI only; one `gate:changed` command | core | about 50 h a week; 20 to 60 min per ticket that tries |
| 3 | No turn for a ping; stop continuation after one no-op turn; "waiting on X" end state | aiur | about 33 h a week of slots, about 3,100 M tokens a week |
| 4 | Incremental game asset stage and a code-only build | open-games | about 16 h a week; about 9 min per games ticket |
| 5 | Lean worker shell (nvm below the guard), ripgrep on PATH | executor-host | 10 to 20 h a week |
| 6 | Host capture service behind `gm look shell` | core | about 11 h a week of failed captures, plus the waiting turns |
| 7 | Handoff: generate or normalise the PR body; merged PR is "done" | aiur | about 7.5 h a week and most of 178 no-op loops |
| 8 | Faster `@ogm/api` test start-up; bail and sane timeouts | core | 20 to 30 h a week |
| 9 | Install in core `after_create` (or prewarm) | core | 2 to 5 min per core ticket |
| 10 | Writable asset card index for workers | executor-host / core | 3 to 6 min per affected build |
| 11 | Long commands waited in one call, not 1-second polls | aiur prompt | about half of model requests; small in time |
| 12 | One review pass per PR head | core prompt | 10 to 20 min on tickets over 1 h |
| 13 | Checkpoint before interrupts; no interrupt on `--keep-agents` restarts | aiur | 9 h a week of cut commands; less re-orientation |

Weekly figures scale the 4.1-day window by 1.69 and assume the same ticket mix.

## Gaps

- The kill mechanism is shown by timing (379 mid-turn deliveries found a command running and all 379 ended in a kill; 55 % of all kills were followed by a ping within 15 s) and by aiur's delivery code. It was not reproduced, and Codex's own source was not read. A 5-minute test settles it: start `sleep 300` in a worker and let one ping arrive.
- Model reasoning is encrypted in the rollouts, so "thinking" is elapsed time between tool calls. Whether that thinking was useful cannot be judged.
- Model time that overlaps a running command is counted as waiting (52 h of the 124.5 h of test time). Speeding up tests would not return all of it.
- Rollouts exist only from 11-25 16:30Z. 11-22 to 11-24 are missing, and the PC daemon's workers and OpenRouter workers are not covered.
- Claude sessions have no turn boundaries in the file; idle time between turns is inferred, and tool calls that span a suspended process inflate two rows.
- No-op detection can miss edits made by unusual shell forms, and counts a turn that only runs checks as no-op. The under-2-minute subset is the reliable part.
- Shell start-up cost is inferred from trivial commands under load, not benchmarked. Game-build and test speed-ups are estimates; nothing was built or run.
- Whether each interrupted turn lost work was not checked against the branch; 53 long aborted turns had edits and no commit at the abort.
- Token figures are Codex totals including cached input. Cost in quota terms depends on how the provider weighs cached tokens.

## Verification

2026-11-29, adversarial check by a second reader. Read-only. Aggregates were re-derived with my own queries over the first researcher's parsed command and turn records (`~/.cache/ogm-cycle-time/w13/cmds2.*.jsonl`, `p4.pkl`); the raw rollouts, daemon logs and source were read directly for the #1412 trace, a failed lint run, a Dusk Helm build, the vitest quote and every code citation. Daemon logs exist only from 11-27 19:28Z, so the mechanism test below covers 274 of the 594 kill moments. Five GitHub search calls. Scripts: `~/.cache/ogm-cycle-time/v13/` (`join.py`, `kills.py`, `lag.py`, `rev.py`, `v1.py`).

### The main correction: what kills the commands

The count is right (761 commands, 35.9 h, 594 moments). The cause is not the check-in ping and not `turn/steer`.

- In the daemon log, each kill follows a line where aiur treats a thread going idle as the end of the worker's turn. For core #1412 (New Game auto-planner): `aiur.log:182800` (`~/.aiur/logs/20261127T192757Z-2965360/log/`) at 22:18:39.264Z, `"thread/status/changed" … "threadId" => "01a21eb8-…"; treating idle status as turn completion`, then `Codex session completed for issue_id=1412 session_id=01a21dcc-…`. Thread `01a21eb8` is a code-review subagent; the worker's own thread is `01a21dcc`. The three commands die at 22:18:39.76 to .88Z. The six stacked pings are delivered 3 s later (`Delivering queued item … request_id=69 category=coordination_event`, 22:18:42.6Z) because the daemon now believes it is between turns.
- `src/lib/aiur/codex/notification_policy.ex:36-38` (running build 191c6493d) matches any `thread/status/changed` with status idle; it never compares the thread id. `notifications.ex:133` then completes the turn.
- Over the covered window the daemon logged 1,963 turn completions: 629 real `turn/completed`, 963 idle on the worker's own thread, **371 idle on another thread** (42 tickets; #1412 had 49).
- Of those 371, 186 found a main-thread command running: 183 had every command killed, 1 some, 2 none. Of the 274 covered kill moments, 191 (70 %, 9.7 of 16.0 h) follow a subagent-idle completion, 19 an own-thread idle, 22 a real turn end, 42 nothing in the log.
- 66 of the 191 had **no delivery at all** afterwards. The kill happens without any message.
- The kill follows the daemon's log line by 0.05 to 1.3 s (median 0.29 s) even when the daemon handled the notification up to 15 s late.
- No `steer_fallback` lines and no evidence that a steer was sent at these moments. The ping is delivered as a queued item at what the daemon takes for a turn boundary, as `progress_checkin/worker.ex:17-18` says.

Not settled: whether aiur sends something to Codex at "completion" that ends the background commands, or Codex ends them itself when a subagent thread closes. I found no kill in aiur's turn-end code. A 5-minute test settles it: start `sleep 300` in the background, spawn one trivial subagent, let it finish.

What this changes:
- Holding pings, or a longer ping interval, would not stop the kills. The interval is also not a config value (`application/children.ex:296` starts the worker with defaults).
- The fix is in aiur: count an idle status as turn completion only for the session's own thread id, plus the regression test with a fake session that has a subagent and a background command. If the test above shows Codex does the kill itself, the worker prompt must also say: no background commands while review subagents run.
- The trigger is the worker's own code review (finding 11): each reviewer that finishes kills the tests the worker left running.
- The daemon's turn count is wrong too: 2,130 "session started" against 1,510 real Codex turns in the same window. About 620 "turns" were messages pushed into a turn that was still running, and they count toward `max_turns` and the no-op counters.
- No aiur issue for this was found by search.

Corrected saving: wall time lost is 31.5 h in 4.1 days (longest command per kill moment), about 54 h a week. The 16.7 h of reruns should not be added: the rerun is the work that had to happen once. Per ticket: 121 of 161 tickets were hit, median 7 min, p90 42 min. Worst is core #1348 (142 min), then #1445 (94), #1531 (64), #1352 (63).

### Verdicts

| # | finding | verdict | notes |
|---|---|---|---|
| 1 | Mid-turn delivery kills commands | **corrected** | Numbers confirmed. Cause and fix corrected above. Saving about 54 h a week, not 90. |
| 2 | 81 % of turns do no work | **corrected** | 4,091 turns, 3,328 no-op, 3,041 under 2 min, 19.6 h and 1,849 M tokens all reproduce. But 502 of the 3,041 made a successful handoff (`aiur_set_ticket_state`), so about 2,540 did nothing. Tokens are 99 % cached input: fresh input is 21 M of 138 M (15 %), output 0.7 M of 15.8 M (4 %), so "7 to 8 % of quota" is unverifiable. The ping-starts-a-turn cause is confirmed (1,091 `coordination_event` deliveries in 2 days). |
| 3 | Whole-repo gates rarely finish | **corrected** | I count about 28 h, not 33 (lint 10.5, typecheck 7.3, test 5.2, build 5.8); the forms are `pnpm lint` and `pnpm -r --filter '!ogm' --filter '!@ogm/voice-host' --if-present run …`. `AGENTS.md:8` says what is quoted. **`pnpm lint` cannot pass in a worker workspace at all**: its last step `node .github/scripts/check-ignore.mjs` runs `git check-ignore assets-local/x`, and the `after_create` hook makes `assets-local` a symlink ("fatal: pathspec 'assets-local/x' is beyond a symbolic link", core #1406, 11-27 00:26Z, after a 13.7-min run). Real successes: 0 of 57 (36 killed, 9 died at that check, 2 Prettier, 10 other or unknown); the 17 "exit 0" matches are other commands that mention `pnpm lint`. The fix must also change that check or the hook. |
| 4 | Tests are 31 % of worker time | **confirmed** | 5,288 runs, 34 % failed, 73.8 h in failed runs. `pnpm --filter @ogm/api test -- <files>`: 21 runs, 19 failed, 10 of them stopped by the worker (exit 130). The vitest quote exists. 8.4 h of the "host" share is exit 137, which is finding 1. The speed-up is unverifiable (nothing run). |
| 5 | Game builds redo the asset stage | **corrected** | Durations reproduce (Dusk Helm 172 builds, 14.2 h, median 224 s; Blobs 104, 6.7 h, 151 s; read-only index 406 s against 193 s and 529 s against 131 s; 4 builds per ticket). The prebuild lines are as cited. But `gm build assets` already has a content-hash cache (`packages/gm-cli/src/commands/build/assets/cache.ts:71`, `~/.cache/ogm/assets`, 171 MB). Workers cannot write it: it is not in `writableRoots` (open-games `.aiur/config:140-151`). Which stage takes the 4 to 14 min was not measured by either of us (the output has one timing: vite 48 s of an 873-s build on games #1118). Measure the stages before building a "skip" stamp. |
| 6 | 26 % of handoffs refused | **confirmed** | 1,564 calls, 399 refused; 166 PR body, 88 findings unreadable (72 `:no_open_pr`), 63 tool failure, 30 head unchanged, 19 conflicts. The body check is aiur's (`local_test_evidence.ex:75`). 320 of the refusals are handoffs to human-review. Some "could not be read" refusals are aiur's own GitHub budget hold (`:locally_held, reason: :shared_budget`). |
| 7 | 2 s of shell start-up per command | **confirmed** (stronger) | Benchmarked now at load 57 to 63: `bash -lc true` 3.2 to 8.5 s, `bash -c true` 0.04 s, sourcing `nvm.sh` alone 1.1 to 1.8 s. `~/.bashrc:7-9` and `~/.profile:13-15` are as cited. Confidence is high. The fix must keep node 24.14.0 on the workers' PATH. |
| 8 | App-shell captures fail 2 in 3 | **confirmed** (cause partly) | 303 runs, 190 failed, 11.2 h. 33 are browser timeouts (4.9 h, load). 111 are element or tap timeouts (4.8 h), which can also be a wrong tap path or a real game fault; not separated. A host capture path already exists at the Executor layer (workpad line `Executor: shell stills …`, `host-steps.sh`), not behind `gm look shell`. |
| 9 | Core workspaces start without dependencies | **confirmed** | Hooks and `prewarm.enabled: false` (`.aiur/config:160`) as cited. 288 installs, 77 of 96 tickets, median 104 s, p90 313 s; prettier 31, vitest 22, gm 10. Dispatch-to-first-turn (163 s) not rechecked. |
| 10 | Half of model requests are polls | **confirmed** (one claim dropped) | 48,631 polls of 97,006 tool calls. The claim that polling exposes commands to the kill is unsupported (see above). |
| 11 | Self code review | **corrected** | 74 tickets, 556 spawns, median 6, 35.9 h of subagent threads reproduce. "Not a top sink" is wrong in effect: reviewers finishing are the trigger for 70 % of covered kill moments. |
| 12 | Interrupted turns | **confirmed** (cause partly) | 451 aborted, 128 long, 120.7 h, 53 with edits and no commit. In the log-covered window 28 of 80 long aborts ended within 10 min before a restart of their own daemon, so restarts explain about a third. Lost work was not checked against branches by either of us. |
| 13 | A one-line fix costs 8 to 13 min | **confirmed** | Ledger rows for core #1611, #1615, #1581 and games #1118 match the clocks given. |

### Waits this lens missed

- **A finishing subagent ends the worker's turn in aiur's eyes** (above): kills, early deliveries and wrong turn counts.
- **`pnpm lint` is unpassable in every core worker** (finding 3): 10.5 h spent on a gate that can only fail.
- **The shared asset build cache is read-only for workers** (finding 5).
- **Mapped design skills are missing from workspaces.** The core daemon logs `skill preload: unknown skill … no SKILL.md installed in the workspace` on 11-29 for `impeccable` (6 tickets, `lane:web` and `role:ui`), `gm-design-source` (4) and `gm-assets` on `role:setting` (2). Those workers ran without the skill the label promises; the cost shows up later as rework rounds. Not measured.
- **The daemon handles worker notifications late under load**: log time minus Codex's own emit time has a median of 0.4 s, p75 3 s, p95 15 s, and `capability provider … timed out after 501 ms` repeats every second. Every aiur tool call a worker makes waits on this daemon (handoff call median 9 s).
- **Handoffs to human-review are the refused ones** (320 of 399), and part of that is the GitHub budget hold, a wait the worker cannot shorten.
- Not looked at here: the 10.3 h of `sleep` loops in Claude worker sessions, and PC or OpenRouter workers.
