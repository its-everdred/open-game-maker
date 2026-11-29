# 24a aiur codebase facts (input to "rewrite in Rust or TypeScript?")

2026-11-29. Read-only measurement. No builds, no tests, nothing changed outside this file.

**Measured commit:** `191c6493d` (2026-11-29 03:19Z). It is aiur `main` (GitHub API, `commits/main`) and the release both OGM daemons run (`~/.aiur/ogm-release/AIUR_BUILD_STAMP`, `source_sha=191c6493d…`). Source read from the worktree `~/.aiur/ogm-release-src`; history from `~/github/aiur` (its own checkout is 372 commits behind and was not touched).

**How counted:** lines = `git grep -c ''` per file at that commit (physical lines, blanks and comments included). Churn = `git log --since=2026-09-30 --numstat`. "60 days" = 2026-09-30 → 2026-11-29. Anything marked **estimate** is one.

## 1. Size

### By language (whole repo, 10,773 tracked files)

| language | lines | files | what it is |
|---|---|---|---|
| Elixir `.ex` | 475,080 | 3,261 | product code (443,687 in `src/lib`, the rest in `packages/elixir`, test support) |
| Elixir `.exs` | 542,727 | 3,187 | tests and config |
| Markdown | 220,633 | 1,476 | docs, plans, skills |
| JSON | 78,788 | 555 | fixtures, component registry |
| Python | 63,082 | 378 | `analytics/` reducers, CI and repo scripts |
| JS `.mjs` / `.js` | 61,014 | 482 | Playwright browser tests, CLI tests, scripts |
| Shell `.sh` / `.bash` | 31,191 | 197 | the `aiur` CLI launcher (7,752 lines in `packaging/npm/aiur-cli/libexec/engine/`), CI scripts |
| TypeScript | 21,697 | 218 | `packages/` (contracts, conversation, mobile, streamdeck, style) |
| CSS | 18,493 | 113 | dashboard and `aiur-style` |

So aiur is already five languages. The daemon is Elixir; the CLI the operator types is **bash** that calls into the daemon; analytics is Python; embeddable UI packages are TypeScript.

### Elixir product code by area (`src/lib`, 443,687 lines, 2,979 files)

Exact, by directory:

| directory | lines | files |
|---|---|---|
| `aiur/orchestrator/` (state, dispatcher, CI lifecycle, rework, status) | 58,015 | 288 |
| `aiur_web/` (Phoenix endpoint, LiveView dashboard, API, channels) | 52,757 | 441 |
| `aiur/github/` (tracker, budget broker, PRs, CI poll) | 36,204 | 202 |
| `aiur/build_order/` + `build_queue/` + `build_gate/` | 28,856 | 209 |
| `aiur/events/` | 13,392 | 84 |
| `aiur/agent_runner/` | 11,372 | 65 |
| `aiur/config/` | 9,517 | 91 |
| `aiur/opencode/` (OpenRouter-style backend) | 8,953 | 54 |
| `aiur/experiments/` | 8,767 | 97 |
| `aiur/landing_watch/` (merge queue watch) | 8,351 | 48 |
| `aiur/workspace/` | 8,297 | 45 |
| `aiur/run_telemetry/` | 8,237 | 43 |
| `aiur/decision_store/` | 7,902 | 40 |
| `aiur/claude/` | 7,869 | 43 |
| `aiur/commands/` | 5,615 | 49 |
| `aiur/codex/` | 5,447 | 31 |
| `aiur/usage/` | 5,295 | 46 |
| top-level `aiur/*.ex` (271 single files) | 57,808 | 271 |

Grouped by function (path-keyword grouping, so an **estimate** of the split, total exact):

| area | lib lines | test lines |
|---|---|---|
| tracker / GitHub / CI / merge | 71,057 | 84,308 |
| agent backends + runner (Codex, Claude, opencode/OpenRouter, app-server) | 53,395 | 58,346 |
| dashboard / web | 51,481 | 55,797 |
| orchestrator (without dispatch) | 50,728 | 73,266 |
| build order / queue / gate | 29,061 | 35,167 |
| decisions / Commands | 27,824 | 33,482 |
| usage / telemetry / meters | 23,575 | 18,279 |
| workspace / tmux / process | 18,915 | 21,662 |
| events / alerts / journal | 17,279 | 20,766 |
| executor / handoff / conversation / voice | 15,691 | 18,216 |
| dispatch (dispatcher, slots, capacity, queue store) | 15,627 | 20,733 |
| config / workflow | 11,771 | 14,201 |
| CLI / control (Elixir side) | 11,048 | 9,482 |
| experiments | 7,401 | 7,003 |
| other | 38,834 | 77,727 |

Shape of the code: 3,029 `defmodule`, 19,753 `def`, 32,750 `defp`, 13,133 `@spec`. **No file is over 500 lines** (a CI rule, `scripts/test-check-file-size.sh`); median file is 105 lines. So "largest module" has no meaning by file: the orchestrator is one logical module spread over 288 files.

### Growth

Bytes of `lib/**/*.ex` and `test/**` at dated commits (`git ls-tree -l`):

| date | lib files | lib MB | test files | test MB |
|---|---|---|---|---|
| 2026-05-01 | 37 | 0.3 | 19 | 0.3 |
| 2026-07-13 | 466 | 3.2 | 456 | 3.8 |
| 2026-09-30 | 1,060 | 10.0 | 900 | 11.8 |
| 2026-10-31 | 2,803 | 16.0 | 2,985 | 20.6 |
| 2026-11-29 | 3,123 | 17.9 | 3,304 | 22.5 |

Product code grew **79 % in the last 60 days** and 5.6× since 13 July. The file count tripled in October because the 500-line rule split the big files (`dispatcher.ex` −3,066 lines, `dashboard_live.ex` −3,022, `agent_control_cli.ex` −3,812 in the churn data). A July plan to shrink it (`docs/refactor/00-overview.md`: "from vibe-coded sprawl to production-ready: the same complete feature set, in dramatically less code") was followed by 5.6× growth.

`SPEC.md:3` says "Status: Draft v1 (language-agnostic)": aiur began from a language-neutral service spec, and Elixir is the implementation, not the contract.

## 2. Processes and supervision

Static counts in `src/lib` (`git grep`):

| construct | count |
|---|---|
| `use GenServer` | 197 modules |
| `use Supervisor` / `use DynamicSupervisor` | 10 / 5 |
| `Task.Supervisor` references | 74 in 58 files |
| LiveViews | 11 |
| `GenServer.call(` sites | 475 in 164 files |
| `GenServer.cast(` sites | 73 in 45 files |
| `Process.send_after` (timers) | 245 in 173 files |
| `Phoenix.PubSub` subscribe/broadcast | 171 in 83 files |
| `:persistent_term` | 251 in 70 files |
| `:ets.new` | 39 in 30 files |
| `Port.open` / `System.cmd(` | 26 / 112 |
| `:infinity` timeouts | 88 in 50 files |
| `:erpc` / `:rpc` from Elixir code | 0 |

Layout:
- One root supervisor, **`:rest_for_one`** (`src/lib/aiur.ex:147`), with about 109 child entries in `src/lib/aiur/application/children.ex` (**estimate** from a pattern count; the list is conditional). Order matters: a child whose `init` blocks stops every later child from starting.
- Per project: a `:rest_for_one` supervisor with `max_restarts: 3, max_seconds: 5` (`src/lib/aiur/project/supervisor.ex:23`), 17 children (`application/project_children.ex`), under a `DynamicSupervisor` (`project/supervisors.ex:22`).
- A live VM held 964 processes in the one retained crash dump (`docs/measurements/2026-08-03-daemon-saturation-root-cause.md`, July).
- `children.ex` is the second most-edited file in the repo (71 commits in 60 days), and its comments record ordering incidents (#2531, #2557, #4664).

## 3. Churn, last 60 days

- **2,278 commits** on main (38 a day), 9,052 files touched. Total history is 4,360 commits since 2026-03-04, so more than half of all commits are from the last 60 days.
- Lines added / deleted: `.ex` +331,907 / −119,025; `.exs` +420,567 / −187,901.
- 508 of the newest 1,000 issue numbers are PRs (GitHub API), i.e. about 500 PRs a month.

Most-changed areas (commits touching, lines added + deleted):

| area | commits | churn |
|---|---|---|
| `src/test` | 1,827 | 633,339 |
| `src/lib/aiur/orchestrator` | 396 | 80,424 |
| `src/lib/aiur_web` | 358 | 70,536 |
| `src/browser` (Playwright) | 287 | 48,498 |
| `src/lib/aiur/github` | 198 | 31,888 |
| `src/lib/aiur/config` | 163 | 7,679 |
| `src/lib/aiur/events` | 150 | 12,565 |
| `packaging/npm` (bash CLI) | 149 | 22,327 |
| `src/lib/aiur/agent_runner` | 117 | 13,017 |
| `src/lib/aiur/build_order` + `build_queue` | 91 + 79 | 23,485 |

Most-touched single files: `agent_control_cli.ex` 73, `application/children.ex` 71, `orchestrator/dispatcher.ex` 48, `orchestrator/state.ex` 47, `aiur.ex` 42, `config/schema/agent.ex` 41, `build_queue/server.ex` 39, `control_call/allowlist.ex` 39, `orchestrator.ex` 36.

## 4. Tests and CI

- **22,847 ExUnit tests** in 3,030 files, plus 33 property tests. 806 test files are `async: false`; 1,267 are `async: true`. Test code is 1.24× product code.
- Coverage threshold 85 %, with about 100 modules exempt, including `Aiur.Orchestrator`, `Aiur.AgentRunner`, `Aiur.CLI`, `Aiur.Application`, `Aiur.GitHub.Tracker` (`src/mix.exs`, `ignore_modules`). The core scheduler is on the exempt list.
- CI (`.github/workflows/ci.yml`): tests run as 4 coverage partitions (35-min timeout each), plus lint, build, dispatch-fixture, browser tests. 19 workflow files.
- **CI time** (last 60 `ci` runs, 11-28 22:37Z → 11-29 16:21Z, created → updated): green median **23.6 min**, p90 34.1, max 66.8. Of 60: 28 success, 13 failure, 11 cancelled, 8 skipped. Red rate 13 / 41 = 32 % in this sample.
- **Flakes:** of 377 `bug`-labelled issues filed since 09-30, **169 are flaky-test reports** (104 name an ExUnit module, 25 a browser spec); 34 still open. The repo carries retry and quarantine tooling (`scripts/ci-flake-retry.py`, `run-quarantined-tests.py`, `src/browser/quarantine.txt` 13 entries).
- For scale: OGM core (TypeScript, same agent fleet) has green CI at median 25.7 min and ~43 flakes in two weeks, all in browser tests (`notes/02c-ci.md`). CI time is the same in both languages.

## 5. Release and upgrade

- A `mix release` (`src/mix.exs:216`), 136 MB on disk: 57 MB Erlang runtime, 76 MB for 65 OTP applications. No system Erlang needed on the host.
- Build time on the NUC, last six builds (`executor/aiur-release-build-*.log`, file birth → last write): 7, 10, 12, 21, 33, 68 min. It depends on host load and on whether deps are cached.
- **Upgrade = stop the VM and start a new one.** There is no hot code upgrade. `restart --keep-agents` leaves worker OS processes running and the new daemon adopts them (`packaging/npm/aiur-cli/libexec/engine/restart.sh:160`).
- A stalled daemon takes about 4 min to stop (`01-incidents.md` F2, 11-20), which is how wrapper timeouts killed it mid-restart twice.
- The operator CLI is bash. Each command runs `bin/aiur rpc "<expr>"` (`engine/control.sh:236`, `:470`), which **boots a second Erlang VM, connects over Erlang distribution (epmd, cookie; `engine/identity.sh:358`) and calls a GenServer**, with a 10 s default timeout. Under host load that call is the first thing to fail.
- ≥ 23 release swaps on the NUC in two weeks plus 34 restarts in the last three days (`notes/02-log-measurements.md` §10).

## 6. External dependencies

- 28 direct Hex deps, 53 locked (`src/mix.lock`). Runtime: Phoenix 1.8, LiveView 1.1, Bandit, Req, Jason, Ecto + Postgrex + Exqlite (SQLite), yaml_elixir, Solid, jose, assent, wax_, mint_web_socket, Owl. Two in-repo path deps (voice).
- Elixir `~> 1.19`, OTP 28.5 / ERTS 16.4.
- Host programs the daemon shells out to: `git`, `gh`, `tmux`, `codex`, `claude` / `aiur-claude`, `opencode`, Python 3 for analytics, Node for packages and browser tests.

## 7. What is BEAM-specific, and what is not

| feature | uses the BEAM for | portable? |
|---|---|---|
| Supervision tree (15 supervisors, 197 GenServers) | restart on crash, start order | Needs a replacement in any other runtime (systemd units, a task supervisor crate, or hand-written). The fleet's incidents were not "a process crashed and nothing restarted it"; see §8. |
| One process per stateful service, calls with timeouts | serialised state without locks | Portable as actors/channels (Rust tokio) or a single event loop (Node). Same hazards: see §8. |
| LiveView dashboard (11 views, `aiur_web` 52,757 lines) | server-rendered live UI over a websocket | **Not portable.** A rewrite means a new client app. 36,483 lines of Playwright specs test it from outside and would mostly carry over. |
| Phoenix PubSub (171 call sites) | in-VM event fan-out | Portable (channels / an event bus). |
| Erlang distribution | only the CLI → daemon RPC and tmux pane nodes (`lib/aiur/distribution.ex`, `pane_manager.ex:181`); no clustering between daemons | Portable, and arguably better as a local HTTP or Unix-socket API (the daemon already serves HTTP). |
| "Hot config reload" | not a BEAM feature here: a poll of file `mtime`/size/digest (`workflow_store/reload.ex:194`) | Fully portable. |
| Hot code upgrade | not used | n/a |
| Ports (`Port.open` ×26) for agent subprocesses | child process I/O | Portable. |
| ETS / `persistent_term` (39 tables, 251 uses) | shared read caches | Portable (maps behind locks). |

## 8. Defects that hit the fleet, classified

Sources: `ops-root-causes/01-incidents.md` (F1–F8), `HANDOFF-aiur-architecture.md` §2 and its issue table, `notes/02-log-measurements.md` §10, and aiur issues #7345–#8286 (191 non-PR issues since 11-09 read by title; 10 read in full). The list is every aiur defect I could tie to a fleet stall, a stuck ticket or a lost message in OGM's records, 11-01 → 11-29 (OGM has no hourly log before 11-01). **Classification is my judgment from the issue text**; a defect family that produced several issues counts once.

| class | count | share |
|---|---|---|
| A. Runtime or release tooling | 8 | 11 % |
| B. Blocking work inside one process (the "wedge" family) | 11 | 15 % |
| C. Design: state machine, labels as state, GitHub as database, missing timers | 36 | 49 % |
| D. Plain bugs | 19 | 26 % |
| total | 74 | |

### A. Runtime or release tooling (8)

| defect | evidence |
|---|---|
| BEAM segfault in a dirty CPU scheduler, no crash dump, fleet lost (PC, 11-21) | aiur #8095 |
| 13 orchestrator crashes: `DispatchPolicy.Eligibility.identity_decision/3 is undefined` after a release swap (11-28/29). The function exists in source (`dispatch_policy/eligibility.ex:19`), so a running VM saw mismatched code. **Probable cause**, not proven: release files replaced under a live VM | `notes/02-log-measurements.md:266` |
| First start after `stop` fails (old node name / startup capture race) | aiur #8286 |
| `restart --keep-agents` leaves the daemon down when signalled mid-start; daemon needs ~4 min to stop | aiur #8053; `01-incidents.md` 11-20, 11-28 |
| Daemon left down after a swap, nothing supervises it (11-26) | `01-incidents.md:37` |
| Crash recovery boot-loops a daemon older than a day (argv file swept) | aiur #8067 |
| Codex workers die with `:port_closed` on a multi-megabyte reply | aiur #7980 |
| Daemon memory 3 GB → 21 GB in a minute, cause never found (RPC diagnostics would not answer) | aiur #7882 |

### B. Blocking work inside one process (11)

Each is the same shape: slow I/O or heavy decoding runs inside a process that others call synchronously, so callers time out and the daemon looks dead.

| defect | evidence |
|---|---|
| Orchestrator starves under load: sync calls, file stats and JSON decode inside it; 224 "unresponsive" alerts in 21 h; `status` fails at 10 s, works at 15–33 s | aiur #8104 |
| Boot hangs 22+ min: `BuildQueue.Server.init/1` does a GitHub read, and `:rest_for_one` start order means the web endpoint never starts (**still open**) | aiur #8264 |
| A dashboard websocket join replays and decodes the whole events journal inline: 205 % CPU for hours, 1.98 billion reductions | aiur #8267 |
| Build queue server does GitHub reads in-process; its call timeouts rose ~20× | aiur #8243 |
| Cache fetch queues under load; dashboard shows "status unknown" | aiur #8259, #8247 |
| Executor wakes dropped when the inbox `enqueue` call times out | aiur #8248 |
| Optimistic-attention resolves dropped while the build queue is busy | aiur #8242 |
| Wake inbox hot loop (15,000 log lines a minute); a blocked orchestrator leaves no evidence of where | aiur #8051 parts 2–3 |
| Dispatch stalls ×5 on 11-20: file-server contention from per-event `mkdir_p` and directory walks | `01-incidents.md:109` |
| Usage ledger wedges once its checkpoint passes a size cap | aiur #8058 |
| Subscription-store enqueue timeouts, silent CLI RPC timeouts under load | aiur #7468 |

Is class B "caused by the language"? Partly. The BEAM makes this failure easy to write: `GenServer.call` hides a queue, the default is a 5 s timeout that kills the caller, and `init/1` blocks the supervisor. But every fix in these issues is a design fix inside Elixir (move the I/O to a task, answer from a snapshot, do the probe in `handle_continue`), and several merged within a day (#8267 → PR #8270, same day). The same mistake has a direct twin elsewhere: a 21 MB JSON parse on Node's single event loop stops the whole daemon, not one process; an `await` inside a held lock in Rust wedges the same way. What another runtime would change is the default: I/O in Node and async Rust does not block unrelated requests unless the code makes it.

### C. Design (36)

Ticket state is a label written by a past event, the tracker is polled, and waits have no timer. Families:

- **States that take no turn and are never rechecked (9):** ci-wait never reads review asks (#7407); drafts cannot enter human-review, no-op loop (#7970, #7976); merged PR, open ticket, no-op loop (#8016, #8255); merged tickets stay in human-review (#8161); ci-wait forever after a Refs PR merges (#8114, open; "#6248 and #8102 are closed, but the behaviour recurs"); ci-wait with no PR (#8102); red unchanged head handed to ci-wait (#7998); human-review configured active takes no-op turns (#8007); stall watchdog retries finished work (#7965).
- **Claims and slots that outlive their worker (4):** orphaned claims after every restart (#8066, #8268, #7988); adopted agent's restart window never lapses (#7996); overlap-review pauses hold slots for hours (#8228); `max_agent_duration` pauses nothing resumes (`CLAUDE.md`, 11-12).
- **Messages that never arrive (6):** non-blocking Commands park the ticket (#8062); Commands expire at turn end (#7872); verdicts late, never or twice (#8065, open); relayed operator words never reach the worker (#8041, open); `executor-answer` stuck `dispatch_pending` (`CLAUDE.md`, 11-09); a restart imports the daemon's own alerts as creator Commands (#8012, #8022).
- **Holds with no expiry or owner (5):** queue default `pr_merged` makes lists serial (#8162); members with unobserved blockers held forever (#8176); decision hold with no Command (#8163); stale cached `blocked_by` (#8196); ready tickets never dispatch, `:dependency` with free slots (#8092).
- **GitHub as the database (6):** dispatch authorisation fails on large timelines, 512 KB read cap (#7971); the daemon spends the shared GitHub budget on polling and dispatch stalls (#8054, #8051 part 1; 11-17, 11-20); leaked lease renewers hold budget slots (#8108); a momentary zero-label window escalates to error (#7450); the daemon denies dispatch on labels it applied itself (#8186); a foreign-prefix label silently deactivates a ticket (#8191).
- **Missing timers and refresh (6):** AIMD envelope never grows back (#7470, #7412); Codex usage meter stale after a weekly reset until restart (`CLAUDE.md`, 11-02, 11-09); prewarm stuck in `:checking` (#8100); a restored max-agents override outranks later config edits (#8005, open); open-PR tickets re-wake every 9 min (#8098); freed slots go to lower-priority tickets (#8142, #8276).

### D. Plain bugs (19)

`to_string` on a tuple crashes the orchestrator on every poll, 15 crashes in 30 min, 0 dispatch (#8239); `CaseClauseError` stall on 11-23 (`01-incidents.md:109`); `MergedTicketReconciler` `FunctionClauseError` (11-27, `notes/02-log-measurements.md:266`); single-account mode denies every dispatch (#8227); feature create refused by the allowlist (#8137); `resume` crashes on a pending reply (#7982); refused no-op handoff crashes the run (#7978); build queue server crashes on a budget hold (#8234); OpenRouter 402 errors every worker (#7514, #8035); Codex liveness probe trips the 80-dispatch latch (#7963); MCP socket path over 108 bytes (#7377); `aiur pr merge` fails on single-account installs (#7379, #7378); usage compaction halts (#8253); event feed errors once a second after restart (#8014); CI poller holds every PR pending (#8020); draft pulled to ci-wait when checks cannot be read (#8003); trusted relabel window denies resume (#7984); status shows `reason=unknown` (#8177); budget broker SQLite store corrupt (#8134).

Four of the 19 (#8239, the two clause errors, #7982) are the kind a static type checker rejects at compile time. **Estimate.**

### What the classes cost

From `02-where-time-goes.md`:
- Classes A + B show up as cause 11, "daemon churn and wedges": **~46 fleet-hours** in two weeks (core dispatch stalls 20.7 h, games 5.1 h, 808 "orchestrator unresponsive" episodes, 34 restarts in 3 days). When they hit, the whole fleet stops.
- Class C shows up as causes 1–5 and 8: finished tickets kept active **~5,700 ticket-h**, ready but not dispatched **~4,600**, holds without expiry **~5,000**, hangs and orphans **~1,000**.

Units differ (fleet-hours stop every ticket at once; ticket-hours overlap), so they cannot be divided into one ratio. With 5–6 slots per daemon, 46 fleet-h is at most a few hundred ticket-h. **Estimate:** design-class state errors cost at least ten times what runtime-class wedges cost in this window.

## 9. Who writes aiur, and in what are they strong

- **Agents write it.** 2,232 of 2,278 commits in 60 days (98 %) are authored by the bot identity "Apple Kid"; 46 by "everdred". Trailers name Claude Sonnet 5.5, Opus 5.5, Haiku 4.5 and Fable 5.1 on 101 commits; OGM's workers are Codex (`gpt-6.1-terra`, OGM `CLAUDE.md`).
- **Per-language strength: no measurement exists in the repo.** I searched `docs/`, `AGENTS.md` and `.claude/` (261 docs mention Elixir) for any statement or data on model accuracy by language and found none. `aiur experiments` records nothing by language.
- Indirect signals only, none controlled:
  - 169 flaky-test issues in 60 days, 104 of them ExUnit; 806 test files need `async: false`. Concurrency-heavy tests are where agent-written Elixir is weakest here.
  - 13 of the last 41 completed CI runs were red (32 %); OGM core (TypeScript, same fleet) runs ~40 % red on first attempt (`notes/02c-ci.md:25`). No visible advantage either way.
  - Class D has 4 type-shaped crashes in a month that reached a live daemon despite 22,847 tests.
  - Throughput is not limited by the language: 38 commits a day land on main.

## 10. Facts that bear on a rewrite (no recommendation here)

1. The thing to rewrite is **443,687 lines of product Elixir and 548,435 lines of tests**, growing 79 % in 60 days, against a `feature-inventory.md` of 1,062 features (July count; larger now).
2. The dashboard (52,757 lines of LiveView-side code) cannot be ported; it would be rebuilt.
3. BEAM features in real use are supervision, per-process state and PubSub. Clustering and hot code upgrade are not used. Config reload is not a BEAM feature here.
4. 49 % of fleet-hitting defects are design-class and 26 % plain bugs; a language change leaves both untouched. 26 % (A + B) have a runtime shape, and of those, class B (15 %) was fixed in Elixir by moving I/O out of processes, usually within a day or two.
5. The single most runtime-specific weak point is the operator path: bash → a second VM → distribution → a `GenServer.call` with a 10 s timeout into the busiest process. It can be replaced (the daemon already serves HTTP) without touching the rest.
6. Release mechanics (136 MB, 7–68 min builds, stop/start of a VM that takes minutes to stop, no supervisor for the daemon itself) produced 5 of the 8 class-A defects. A single static binary under systemd would remove most of that class; so would a systemd unit around the existing release.
7. The 500-line rule spreads each subsystem over hundreds of files (orchestrator: 288). Reading one behaviour end to end costs many file hops in any language the code is moved to unless the structure changes too.

## Gaps

- OGM's hourly logs start 11-01 and daemon logs survive only from 11-26, so October defects are counted from aiur issues alone and are under-represented.
- The class counts are a hand classification of 74 defect families, not of all 377 bug issues.
- The "undefined function after swap" cause is probable, not proven.
- Live process counts were not sampled (it would mean an RPC into a loaded daemon).
- CI duration uses run created → updated, which includes queueing.
- No controlled data exists on agent accuracy by language.
