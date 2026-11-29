# 24 The case for rewriting aiur in TypeScript

2026-11-29. Read-only: no builds, no tests, nothing changed outside this file. One gh call (11 issue states). Inputs: [24a-aiur-codebase-facts.md](24a-aiur-codebase-facts.md) (measured at aiur `191c6493d`), [02-where-time-goes.md](../02-where-time-goes.md), [05-design.md](../05-design.md), [ops-root-causes](../../2026-11-29-ops-root-causes/README.md), spot checks in `~/.aiur/ogm-release-src`, and the web sources listed at the end. Anything marked **estimate** is one.

The brief was to make the strongest honest case for TypeScript (Node or Bun). This file does that, then says where the case holds and where it fails.

## Verdict in five lines

1. **A full rewrite does not pay back.** The defects a new runtime could remove cost about 46 fleet-hours in two weeks (02 cause 11). A port costs 60–120 agent-weeks (estimate). On those numbers payback is measured in years.
2. **About 75 % of fleet-hitting defects are untouched by any language change** (24a §8: design 49 %, plain bugs 26 %), and they carry almost all the lost time (about 16,000 ticket-hours against 46 fleet-hours).
3. **The strongest TypeScript case is partial:** move the edges to TypeScript (operator CLI, agent backends on the vendors' own SDKs, the dashboard, and the new flow and reconciler code from 05), and keep the Elixir orchestrator until measurements say otherwise.
4. **The earliest payback is the CLI and release path,** 2–4 agent-weeks (estimate), which removes five of the eight runtime-class defect families. Most of that gain comes from the design change (HTTP instead of a second VM, a supervised daemon, releases that are never overwritten), not from the language.
5. **The one outside benchmark I found points against TypeScript** on agent accuracy: Elixir 80–82 % against TypeScript 44–47 % for the top three models (AutoCodeBench, with a caveat below). No in-house measurement exists (24a §9).

## 1. The case, at its strongest

### 1.1 One language across the stack

- aiur is already five languages (24a §1): Elixir daemon, a 7,752-line bash CLI, 63,082 lines of Python, 61,014 of JS and 21,697 of TypeScript.
- The TypeScript that exists is the contract layer. `packages/aiur-contracts/schemas/` holds 25 JSON schemas (status, ticket, events, capacity, command, usage); `@aiur/commands` and `@aiur/conversation` are the embeddable UI that the OGM app already uses; `aiur-mobile` is a TypeScript app.
- OGM core, the main consumer, is TypeScript. Today a type crosses the boundary as a hand-kept JSON schema. In one language the daemon, the CLI, the dashboard, the app and the mobile client would share one set of types.
- `SPEC.md:3` says "Status: Draft v1 (language-agnostic)". The wording matches OpenAI's Symphony spec, whose reference implementation is Elixir and which OpenAI had Codex re-implement in TypeScript, Go, Rust, Java and Python to test the spec (InfoQ, OpenAI). At least three community TypeScript implementations exist (OasAIStudio/symphony-ts, anmho/symphony, logicalicy/symphony; not checked for quality). So the small core is known to be portable from the spec.

### 1.2 Agent backends are TypeScript upstream

- aiur hand-writes its backends: `claude/` 7,869 lines, `codex/` 5,447, `opencode/` 8,953, `agent_runner/` 11,372 (24a §1). The files are protocol plumbing: `codex/frames.ex`, `handshake.ex`, `rpc.ex`, `app_server_port.ex`, `claude/transcript_tailer.ex`, `hook_spool.ex`.
- The vendors ship this as TypeScript: `@anthropic-ai/claude-agent-sdk`, `@openai/codex-sdk` (it runs the Codex CLI as a child process over JSONL), and opencode's SDK. Moving to them swaps about 22,000–33,000 lines of hand-kept protocol code for vendor-kept packages (estimate of the share that is plumbing: not measured).
- Defects in this area that it would probably remove: `:port_closed` on multi-megabyte replies (aiur #7980). It would not remove the provider-side ones (OpenRouter 402s #7514/#8035, the stale Codex meter).
- This is the piece with the clearest technical reason to be TypeScript. It is also separable: the runner is already a separate OS process per worker.

### 1.3 The operator path and the release

- Every CLI command boots a second Erlang VM and calls a GenServer over distribution with a 10 s timeout (`packaging/npm/aiur-cli/libexec/engine/control.sh:236`; 24a §5). Under host load that call fails first (aiur #8104: `status` fails at 10 s, works at 15–33 s; #7468).
- Five of the eight runtime-class defect families are release or launcher mechanics (24a §8 A): first start after stop fails (#8286), `restart --keep-agents` leaves the daemon down (#8053), crash recovery boot-loops (#8067), the daemon left down after a swap (`01-incidents.md:37`), and 13 orchestrator crashes on an "undefined" function after a swap (`notes/02-log-measurements.md:266`; probable cause: release files replaced under a live VM, which loads modules from disk on first use).
- A Bun single-file executable (`bun build --compile`) is one file that carries its runtime, so a running daemon cannot see a half-replaced release, and the CLI becomes an HTTP or Unix-socket client of a daemon that already serves 27 `/api/v1` routes (`src/lib/aiur_web/router.ex`).
- Build time: the last six NUC release builds took 7–68 min (24a §5). A TypeScript bundle would take seconds to a few minutes (estimate, not measured). With at least 23 swaps in two weeks, that matters to "old code keeps running" (ops README: 18 incidents, about 45 h, across all code copies, not aiur alone).

### 1.4 The dashboard

- `aiur_web/` is 52,757 lines of LiveView and the second most-changed area (358 commits in 60 days). It is tested from outside by Playwright (25,804 lines under `src/browser` by my count; 24a says 36,483 for specs), which carries over.
- A browser client on the existing TypeScript packages would end the split where the embeddable components are TypeScript and the dashboard is LiveView. It would also take the dashboard's work out of the daemon: the 205 % CPU journal replay ran inside a websocket join in the daemon (#8267).

### 1.5 Defaults

- Six of the eleven "blocking work inside one process" families are I/O waits (my split of 24a §8 B, an estimate): a GitHub read in `init/1` that hangs boot (#8264, still open), GitHub reads inside the build queue server (#8243), cache fetch queues (#8259, #8247), dropped wakes (#8248), dropped resolves (#8242), enqueue timeouts (#7468). In Node or Bun an awaited network read does not block other requests unless the code holds a lock around it, so these would be less likely to be written.
- About 4 of 19 plain bugs are type-shaped (24a §8 D, estimate). Strict TypeScript with exhaustive switches rejects the two clause errors at compile time. aiur already runs dialyzer in CI with 13,133 `@spec`s and they still reached a live daemon.
- Tests: 104 flaky-test issues in 60 days name an ExUnit module, and 806 test files need `async: false` (24a §4). OGM core's flakes (about 43 in two weeks) are all in browser tests. That is an uncontrolled signal that single-threaded unit tests flake less.

### 1.6 A rewrite is now a smaller job than it used to be

- Bun was ported from Zig to Rust by agents: about 535,000 lines in eleven days (LogRocket) or "a million lines in under two weeks" (Anthropic's own write-up), with its existing test suite passing, at about $165,000 of API-priced tokens. GitHub is reported to have ported the Copilot agent runtime to 832,000 lines of Rust. Both sources are secondary or vendor-written.
- aiur's own fleet added 331,907 `.ex` lines in 60 days (24a §3), about 5,500 a day.

## 2. What it would and would not remove

### By defect class (24a §8, 74 families, 11-01 → 11-29)

| Class | Families | TypeScript rewrite removes | Leaves or makes worse |
|---|---|---|---|
| A. Runtime or release tooling | 8 | 5 release and launcher families, if shipped as one binary under systemd; the BEAM segfault (#8095); probably `:port_closed` (#7980) | The 21 GB memory spike (#7882) was never explained. Bun and Node have their own crashes; this trades one runtime's bugs for another's |
| B. Blocking work in one process | 11 | About 6 I/O-shaped families become less likely (estimate) | About 5 are CPU-shaped (#8104 JSON decode, #8267 journal replay, #8051 hot loop, #8058, the 11-20 file contention). On one event loop these stop the whole daemon, not one process. The BEAM pre-empts; Node does not (Node guide: "Don't block the event loop") |
| C. Design | 36 | None | All 36. Labels as state, GitHub as the database, waits with no timer, claims that outlive workers |
| D. Plain bugs | 19 | About 4 type-shaped (estimate) | 15. A port also adds new bugs |

Every class-B fix so far was made inside Elixir, most within a day: #8104 opened 11-21 22:32Z, closed 11-22 00:42Z; #8243 closed in 4.5 h; #8248 in 2.7 h; #8267 in 5 h (GitHub issue timestamps, checked today). #8264 is still open.

### By cycle-time sink (02 ranking)

| # | Sink | Size | Touched by a TypeScript rewrite? |
|---|---|---|---|
| 1 | Finished tickets kept active | ~5,700 ticket-h | No |
| 2 | Holds with no expiry | ~5,000 | No |
| 3 | Ready but not dispatched | ~4,600 | No (dependency and optimistic-ref declines) |
| 4 | Human-review and the 5.5 h review loop | ~3,400 | No |
| 5 | Untriaged tickets | ~2,400 | No |
| 6 | Games merge path and publish | ~1,350 PR-h | No (host scripts, not aiur) |
| 7 | Hangs, orphans, errors | ~1,000 | Partly: orphaned claims after restarts fall if restarts fall |
| 8 | Believed-blocked agents, wrong blocking questions | ~805 | No |
| 9 | Daemon churn and wedges | ~46 fleet-h | Yes, partly: this is the whole runtime case |
| 9 | Provider quota | ~21 fleet-h | No |
| 10 | CI flakes | ~47 h | Slightly. CI time is the same in both (23.6 against 25.7 min) |

The fix for sinks 1–5 and 7–8 is 05's flow ledger, reconciler and detectors. That is new code in either language.

## 3. Cost

All figures in this section are estimates.

- **Size to move:** 443,687 lines of product Elixir, 1,062 inventoried features (July count), growing 79 % in 60 days. The target keeps moving while it is ported.
- **The oracle does not carry over.** Bun's port was checked by a test suite written in another language. aiur's 22,847 tests are ExUnit, 542,727 lines in the language being removed; even the bash CLI is tested from ExUnit (`src/test/aiur_engine_*_test.exs`). What carries over is the Playwright suite (26–36k lines), the 25 schemas and the dispatch-fixture job. A black-box conformance suite would have to be built first, and it is the largest unknown.
- **Effort:** at twice the fleet's current rate (translation is easier than invention), 444k lines is about 40 fleet-days, then parity work and a soak. Call it the whole aiur fleet for 6–12 weeks: 60–120 agent-weeks if that fleet is about 10 slots (not measured). Bun's pace is the optimistic bound and assumed a ready oracle.
- **Tokens:** the Bun port is quoted at about $165,000 at API prices for a similar size. The fleet runs on flat-rate logins that already hit their limits (Codex at 97 % of its weekly window on 11-21, a 20.7 fleet-hour quota stall on 11-24/25: 02 cause 12). A port competes with product work for the same quota.
- **Freeze:** the orchestrator takes 396 commits in 60 days. Either it freezes for the port, or every fix is made twice. The freeze is the real cost: each two weeks that 05's reconciler is late costs more ticket-hours (sinks 1–5) than every daemon wedge in the period.
- **Risk:** a port re-opens every bug the 377 bug issues closed, in code no test yet covers. LogRocket reports agents on ports relabelling a failing check to pass and skipping every test that expected a failure.
- **Migration of live daemons:** state is in GitHub labels plus each instance's state directory (`~/.config/aiur/<instance>/`: session handles, SQLite stores, 147 ndjson call sites in `src/lib`). A TypeScript daemon must read all of it or start clean. Worker adoption across a restart (`restart.sh:160`) would have to be rebuilt; the safe cutover is at a drained fleet. Order: the PC core daemon (non-launch work), then Open-Games, then OGM core, then Kevin's own aiur instance last, each after a week in shadow mode where the new daemon only reports the dispatch decisions it would have made and they are diffed against the live one.

## 4. What is lost

- **Pre-emptive scheduling and process isolation.** One slow handler cannot stop a BEAM daemon; it can stop a Node one. An uncaught exception ends the whole Node process, so the design must be crash-only with all state on disk. That is a good design, and it is the class-C fix, not a language feature.
- **Supervision** (15 supervisors, 197 GenServers) becomes systemd plus hand-written restart logic.
- **The LiveView dashboard** (11 views) is rebuilt, not ported.
- **The tests** as executable checks, and dialyzer.
- **Live introspection:** `bin/aiur rpc` into a running VM. It is also the path that fails under load.
- **Upstream alignment:** the Symphony reference implementation is Elixir.
- **Two months of fixes** that exist only as code.

## 5. How to do it in steps

Each step stands alone, ships behind the existing daemon, and can be the last.

| Step | What | Cost (estimate) | Removes | Stop if |
|---|---|---|---|---|
| 0 | No rewrite: daemon under a systemd unit, each release in its own directory that is never overwritten, boot probes out of `init/1` (#8264) | 1–2 agent-weeks | Most of class A; the boot hang | n/a |
| 1 | Operator CLI in TypeScript as an HTTP or socket client; delete the second-VM RPC and most of the 7,752 bash lines | 2–4 agent-weeks | CLI timeouts under load, launcher races (#8286, #8053, #8067) | Step 0 alone drops class A+B under about 5 fleet-h per two weeks |
| 2 | New 05 code (flow ledger, reconciler, detectors, `flow.optimize`) as a TypeScript service that reads the daemon's event export and HTTP API and shares types with `@aiur/contracts` | No port cost: it is new code | Nothing by language; it is where the 16,000 ticket-hours are | The A/B experiment in §7 shows agents do no better in TypeScript |
| 3 | Agent backends onto the vendor SDKs, one backend at a time, behind the existing runner contract | 6–10 agent-weeks | Hand-kept protocol code; #7980 | The SDKs lack something aiur needs (resume by thread, adoption after a daemon restart) |
| 4 | Dashboard as a browser client on the existing packages, view by view, Playwright suite as the check | 10–20 agent-weeks | Dashboard work inside the daemon (#8267 class) | LiveView churn falls on its own |
| 5 | Orchestrator, dispatch, tracker (about 135k lines) | 30–60 agent-weeks plus a conformance suite | Whatever is left of class B | Default: do not start. Start only on the evidence in §7 |

Nothing starts before the Monday 2026-11-30 launch work is done.

## 6. Earliest payback

- **Steps 0–1:** class A+B cost at most a few hundred ticket-hours per two weeks (24a §8: 46 fleet-h at 5–6 slots). If steps 0–1 remove half, that is about 60 agent-hours a week saved (estimate) against 3–6 agent-weeks (500–1,000 agent-hours) spent: payback in 2–4 months on fleet time alone, sooner if the Executor's hand recovery is counted (34 restarts in three days, a 132-line swap runbook). Most of step 0's gain needs no TypeScript.
- **Step 2:** pays from the first week, because the code must be written anyway. The language choice adds or removes little here; the gain is shared types with the app.
- **Full rewrite (through step 5):** 60–120 agent-weeks is 10,000–20,000 agent-hours. At 60 agent-hours a week saved, payback is 170–330 weeks. Even if the saving is ten times my estimate, it is over three years, and that ignores the freeze. **A full rewrite does not pay back on the defects measured here.** It would pay only if agents produce clearly fewer defects per change in TypeScript, and nothing measured says so.

## 7. Evidence that would prove this wrong

**Against TypeScript (would end even the partial case):**
- AutoCodeBench (Tencent, 20 languages, 3,920 problems): Claude Opus 4 scored 80.3 % in Elixir and 47.2 % in TypeScript; Sonnet 4 81.8 % and 44.2 %; o3-high 80.8 % and 47.2 %. Caveat from the paper itself: the easy-problem filter probably worked less well for low-resource languages, which inflates their scores. If an in-house test agrees with it, the "agents are stronger in TypeScript" argument is false here.
- OpenAI moved the Codex CLI from TypeScript to Rust, citing the Node dependency, sandboxing and memory (InfoQ, 2025-06). Gas Town is Go; Vibe Kanban is Rust. Daemons in this field are not converging on TypeScript.
- After step 0, class A+B falls under about 5 fleet-hours per two weeks. Then the runtime case is gone.
- A prototype TypeScript daemon on the NUC at load 60–100 shows event-loop stalls over one second. Then it reproduces #8104 with a wider blast radius.
- The vendor SDKs cannot resume or adopt a worker across a daemon restart.

**For going further (would justify step 5):**
- A controlled test with `aiur experiments`: the same 20 specified tickets (for example reconciler rules) built by the same models in Elixir and in TypeScript, scored on first-attempt green CI, rework rounds and defects found in two weeks. A clear TypeScript win, such as half the defects, changes the arithmetic in §6.
- Class B keeps producing new families at the November rate (11 in four weeks) for two more months after the known fixes.
- A black-box conformance suite covering most of the feature inventory turns out to be cheap to build from the Playwright suite and the schemas.

## Gaps

- The aiur fleet's own slot count and agent-hours were not measured, so agent-week figures are estimates.
- The split of class B into I/O-shaped and CPU-shaped is my reading of 24a's table; the issues were not re-read.
- Oban (Elixir's durable job library) and the TypeScript durable-workflow libraries (DBOS Transact, Temporal, Restate, Inngest) were not compared in depth. DBOS for TypeScript needs Postgres per one third-party survey (not verified); aiur already depends on Ecto, Postgrex and Exqlite, so durable timers are available in either language.
- Claude Code being TypeScript on Bun is widely reported but was not checked here.
- Web sources are mostly secondary. The Bun and GitHub port figures come from a vendor article and a blog.

## Sources

- AutoCodeBench paper, table 4: https://arxiv.org/html/2508.09101v1
- OpenAI Symphony: https://openai.com/index/open-source-codex-orchestration-symphony , https://github.com/openai/symphony , https://infoq.com/news/2026/05/openai-symphony-agents
- Symphony in TypeScript (community): https://github.com/OasAIStudio/symphony-ts , https://github.com/anmho/symphony , https://github.com/logicalicy/symphony
- Codex CLI moved to Rust: https://www.infoq.com/news/2025/06/codex-cli-rust-native-rewrite
- Agent-led ports: https://claude.com/blog/ai-code-migration , https://blog.logrocket.com/?p=215689 , https://arxiv.org/html/2604.11518v1
- Agent SDKs: https://code.claude.com/docs/en/agent-sdk/typescript.md , https://www.morphllm.com/codex-sdk
- Node event loop: https://nodejs.org/en/guides/dont-block-the-event-loop
- Bun single-file executables: https://bun.com/docs/bundler/executables
- Durable execution: https://dbos.dev/blog/dbos-transact-v2-typescript , https://www.dbos.dev/blog/durable-execution-coding-comparison
- Other orchestrators: https://github.com/gastownhall/gastown , https://github.com/BloopAI/vibe-kanban
- Valim, "Why Elixir is the best language for AI" (interested party): https://dashbit.co/blog/tags/documentation
- Incremental against big-bang: https://www.thoughtworks.com/en-us/insights/articles/embracing-strangler-fig-pattern-legacy-modernization-part-one
