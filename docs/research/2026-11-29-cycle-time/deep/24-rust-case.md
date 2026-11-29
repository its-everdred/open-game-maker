# 24 The case for rewriting aiur in Rust

2026-11-29. Read-only study. Internal numbers come from [24a-aiur-codebase-facts.md](24a-aiur-codebase-facts.md) (aiur at `191c6493d`), [02-where-time-goes.md](../02-where-time-goes.md), [05-design.md](../05-design.md) and [ops-root-causes](../../2026-11-29-ops-root-causes/README.md). Outside sources are linked where used. Anything marked **estimate** is my arithmetic, not a measurement. No gh calls were needed beyond those in 24a.

This file argues one side as hard as the evidence allows. Where the evidence runs out, it says so.

## The short version

- **A full Rust port does not pay back from runtime gains.** The defects a runtime change can reach (classes A and B, 26 % of 74 families) cost about 46 fleet-h in two weeks. The waits that dominate cycle time (about 16,300 ticket-h in the same two weeks) are design errors that would be ported along with the code.
- **The strongest honest case is narrower: a small Rust control kernel, built from the spec beside the Elixir daemon.** A single-binary CLI, a daemon supervisor and release swapper, and the flow ledger plus reconciler that 05 says must be new code anyway. Estimate: 8–14 agent-weeks, no feature freeze, first payback in the week the CLI ships.
- **A full rewrite becomes rational only as a vehicle for deletion**, and only after a language-neutral test suite exists. That suite is worth building whatever the language decision.

## Why Rust fits this program

1. **aiur uses little of what the BEAM is for.** No clustering, no hot code upgrade; distribution is used only for the CLI and tmux pane nodes (24a §7). It is a single-host daemon that polls GitHub, keeps state on disk and shells out to `git`, `gh`, `tmux`, `codex` and `claude` (24a §6). That is the shape of a tokio service.
2. **It pays for the BEAM where it hurts.** A 136 MB release; a daemon that takes about 4 minutes to stop; every CLI command boots a second VM and makes a 10 s `GenServer.call` over Erlang distribution into the busiest process (`engine/control.sh:236`); 13 orchestrator crashes on an "undefined" function after a swap (24a §5, §8 A). OGM's CLAUDE.md records the daemon VM using about 2 cores on a host that ran at load 99 (aiur #7468).
3. **Agents write 98 % of it, at 38 commits a day** (24a §9). A strict compiler is a reviewer that never skips. Exhaustive `match` on a ticket-state enum, no `to_string` on a tuple (#8239), no missing function clause (the 11-23 and 11-27 clause errors).
4. **A port of this size is now weeks, not years, when a test oracle exists.** Bun moved 535,496 lines of Zig to Rust in 11 days: one engineer, about 64 Claude instances, about $165,000 at API prices, 19 regressions, checked by roughly 60,000 tests that do not depend on the implementation language ([Bun](https://bun.com/blog/bun-in-rust)). aiur is 443,687 lines.
5. **Peers have gone this way.** OpenAI rewrote Codex CLI from TypeScript to Rust for a dependency-free install, sandboxing and lower memory ([InfoQ](https://www.infoq.com/news/2025/06/codex-cli-rust-native-rewrite)). Restate ships a durable-execution engine as one Rust binary built around a command log ([Restate](https://restate.dev/blog/the-anatomy-of-a-durable-execution-stack-from-first-principles/)). Vibe Kanban's backend is a Rust workspace ([overview](https://quochuydev.github.io/tech-research/researching/vibe-kanban-overview.html)). The counter-examples are real: OpenAI Symphony's reference implementation is Elixir, with a language-agnostic `SPEC.md` and an invitation to build it in any language ([Symphony](https://github.com/openai/symphony)); Gas Town is Go ([repo](https://github.com/gastownhall/gastown)). No language dominates.
6. **The spec is already language-neutral** (`SPEC.md:3`), and the in-place shrink plan failed: `lib` grew 5.6× after `docs/refactor/00-overview.md` set out to cut it (24a §1).

## What it would remove, and what it would not touch

| Defect or wait | Size | Rust effect | Honest note |
|---|---|---|---|
| A. Release and launcher mechanics (5 of 8 class-A families: #8286, #8053, #8067, the undefined-function crashes, daemon left down) | part of 46 fleet-h / 2 wk | **Removed.** One file, swapped by rename; a running binary keeps its old inode; no node names, cookie or epmd | A systemd unit around the existing release removes most of it too (24a §10.6) |
| A. BEAM segfault (#8095), `:port_closed` on large replies (#7980) | 2 families | Removed | One event each |
| CLI path: bash → second VM → distribution → 10 s call | "first thing to fail under load" (24a §5) | **Removed.** A static client over a Unix socket or HTTP starts in milliseconds (estimate) | The daemon already serves HTTP; the client can be replaced without touching the daemon |
| B. Blocking work in one process (11 families: #8104, #8264, #8267, #8243, #8248 …) | most of 808 "unresponsive" episodes | **Partly.** No `init/1` that blocks a `:rest_for_one` tree; I/O does not queue unrelated callers by default | Tokio has the same trap in other clothes: blocking code on an async worker, a lock held across an `await`, an unbounded channel. Tokio schedules cooperatively; the BEAM preempts. Every B fix so far was a design fix in Elixir, some the same day (#8267 → PR #8270) |
| D. Plain bugs (19) | 26 % of families | **About 4 of 19** rejected at compile time (estimate, 24a §8 D) | The other 15 are logic |
| C. Design (36 families): states that take no turn, claims that outlive workers, lost messages, holds with no expiry, GitHub as the database, missing timers | 49 % of families; about 5,700 + 4,600 + 5,000 + 1,000 ticket-h | **Not touched.** An enum forces a handler for every state; it does not add the timer or the recheck | A port carries these across. Bun's port deliberately kept the architecture |
| Review loop, untriaged tickets, rework rounds, quota, CI time | 02 causes 3, 5, 6, 12, 13, 14 | Not touched | CI is 23.6 min here and 25.7 min in the TypeScript core |
| ExUnit flakes (104 of 169 flaky-test issues; 806 `async: false` files) | CI red rate 32 % | Unknown | Explicit state passing may help; no data |

**Ceiling, estimate:** 46 fleet-h across two daemons of 5–6 slots is at most a few hundred ticket-h (24a §8). Against about 16,300 ticket-h of design-class waits, a runtime change can reach roughly 2 % of the measured delay.

## Cost

**Full port (not recommended on this evidence).**
- Bun's port was about 100 agent-weeks (64 instances × 11 days, estimate from its post). aiur adds three things Bun did not have: a paradigm change (197 GenServers, 475 call sites, 171 PubSub calls become tasks and channels), a dashboard that cannot be ported (52,757 lines of LiveView-side code), and no language-neutral oracle. The 22,847 ExUnit tests are bound to Elixir internals; only the 36,483 lines of Playwright specs and the CLI tests look in from outside.
- **Estimate: 150–300 agent-weeks, 2–4 calendar months** at this fleet's size.
- Feature freeze for the whole period, or the port chases 38 commits a day (2,300–4,500 commits).
- Provider quota is already a measured constraint (02 cause 12: 20.7 fleet-h at zero on 11-24/25). A port spends the scarcest input.
- At Bun's expansion ratio (535k → 780k lines) a literal port lands near 650k lines of Rust (estimate). rust-analyzer's CI took 8 minutes for 200k lines of its own code ([matklad](https://matklad.github.io/2021/09/04/fast-rust-builds.html)); CI would not get faster.

**Rust kernel beside the Elixir daemon (the case I would defend).** Estimates:

| Step | What | Agent-weeks | Verify |
|---|---|---|---|
| 0 | Language-neutral conformance suite: drive the HTTP API and CLI against recorded GitHub fixtures, from `SPEC.md` | 3–4 | Runs green against today's Elixir daemon |
| 1 | `aiur` CLI as one static binary over HTTP or a Unix socket; replaces 7,752 lines of bash and the second-VM RPC | 1–2 | `status` answers under load where the 10 s RPC fails today (#8104) |
| 2 | Supervisor and swapper: atomic release swap, heartbeat, restart, worker adoption check | 1–2 | No start-after-stop failure, no daemon left down, across 20 swaps |
| 3 | `aiur-flowd`: the flow ledger (SQLite) and the report-mode detectors from 05, fed by the daemon's event export and GitHub | 3–6 | Reproduces 01's ledger; keeps reporting while the daemon is wedged |
| Gate | Decide on moving the dispatcher (58k + 15.6k lines) from the spec | — | See "Payback" |

No freeze: steps 0–3 add processes and do not change the Elixir daemon beyond its HTTP surface.

**Migration.** Four daemons are involved: OGM core (e110d74831), Open-Games, the PC `pc:*` core daemon, and Kevin's own aiur-team instance (5c1b32aea9, never stopped per OGM CLAUDE.md). Order: PC daemon first (non-Monday work), then Open-Games, then core, Kevin's last. The CLI and sidecar are per-host installs and can roll back by path. A Rust dispatcher would have to read today's on-disk state (session handles, claims, journals) and speak the worker-adoption protocol (`restart.sh:160`), or cut over on a drained fleet.

## What is lost

- The LiveView dashboard, in a full port: rebuilt as a client app.
- 548k lines of ExUnit tests and the 85 % coverage floor, in a full port.
- Preemptive scheduling and per-process isolation. A CPU-heavy decode on a tokio worker stalls that worker.
- Supervision trees, replaced by systemd plus hand-written task supervision.
- A month of fixes encoded in Elixir (issues #7345–#8286). A rewrite re-earns each one or reintroduces the bug.
- One language. With the kernel route the fleet maintains two.

## Earliest payback

- **Step 1 pays back on the day it ships**, because it replaces bash, not Elixir. It removes the operator path that fails first under load.
- **Step 3 pays back within weeks**, but the credit belongs to the design. Turning the done-work detector to act mode targets 1,108 agent turns on 76 finished tickets (02 cause 1). Rust's own contribution is that the watcher is a separate small process that keeps running when the daemon does not.
- **A full port never pays back on runtime gains.** A+B cost about 23 fleet-h a week, at most 0.6–1.7 agent-weeks a week at 29–53 % slot use (estimate). Against 150–300 agent-weeks that is 2–10 years, and Elixir-side fixes are shrinking the saving meanwhile.
- A full port could pay back only as a deletion project: rebuild the dispatcher from the spec around a reconciler and a durable ledger, and drop most of the 1,062 inventoried features. That argument is about design and holds in any language.

## Evidence that would prove this wrong

Against the kernel:
1. After a systemd unit, an HTTP CLI and the open B fixes land in Elixir (#8264, #8104), A+B fall below about 5 fleet-h in two weeks. Then Rust adds nothing the runtime needs.
2. The Rust pilot's first-attempt CI red rate is no better than Elixir's 32 %, or its PRs take longer from dispatch to green. Nothing measures agent accuracy by language today (24a §9); outside data is mixed. Rust had the highest resolve rate on SWE-bench Multilingual in its first write-up (43 tasks, [swebench.com](https://swebench.com/multilingual)) and single digits on Multi-SWE-bench ([paper](https://arxiv.org/pdf/2504.02605)). Elixir is in neither.
3. The sidecar's idle CPU and memory are not clearly below the daemon's.

For a larger rewrite than I argue:
4. The 05 design ships in Elixir and class-C waits do not fall within a month, because the 288-file orchestrator resists the change. Then the structure is the blocker and a from-spec rebuild earns a hearing.
5. The step-0 suite reaches broad spec coverage and stays green. Then a Bun-style port has its oracle and its cost estimate drops toward 100 agent-weeks.

## Gaps

- No live sampling of the daemon's CPU, memory or process count; the 2-core figure is from OGM's CLAUDE.md.
- All agent-week figures are estimates scaled from Bun's post and aiur's commit rate.
- The Bun figures come from its own team's post; the author works for the model vendor.
- I did not verify how much of `SPEC.md` matches current behaviour.
