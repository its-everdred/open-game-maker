# 24 The hybrid case: keep Elixir, move the state and the edges

2026-11-29. Read-only study; nothing built, tested or changed. Inputs: [24a-aiur-codebase-facts.md](24a-aiur-codebase-facts.md) (aiur at `191c6493d`), [02-where-time-goes.md](../02-where-time-goes.md), [05-design.md](../05-design.md), [ops-root-causes](../../2026-11-29-ops-root-causes/README.md). Source paths are relative to `~/.aiur/ogm-release-src`. Six web searches and one page fetch; no gh calls. Anything marked **estimate** is one.

## The case in one paragraph

aiur's lost time comes from where ticket state lives and from a few process boundaries, not from the language. 49 % of the fleet-hitting defect families are design-class and 26 % are plain bugs (24a §8); a Rust or TypeScript rewrite touches neither. So don't rewrite. Do three smaller things, in this order: (1) put the daemon under systemd, build each release once in CI, and make the CLI a plain HTTP client; (2) make a SQLite store the source of truth for ticket state, claims, holds and timers, with GitHub labels written from it as a display; (3) move GitHub sync and the dashboard's reads out of the orchestrator's call path. The language question can be asked again afterwards, for one small piece at a time, with data.

## The three moves

### 1. Fix the edges (about a week)

- **Daemon under a systemd unit.** Today nothing supervises it: it was left down after a swap on 11-26 (`01-incidents.md:37`), and start-after-stop fails (aiur #8286, #8053).
- **Build once per sha in CI and download the artifact.** The last six NUC builds took 7–68 min, and 13 orchestrator crashes followed a swap where a running VM saw mismatched code (`notes/02-log-measurements.md:266`; cause probable, not proven).
- **CLI over HTTP or a Unix socket.** Each command now boots a second Erlang VM and calls a GenServer over distribution with a 10 s timeout (`packaging/npm/aiur-cli/libexec/engine/control.sh:236`). The daemon already serves an API (`src/lib/aiur_web/router.ex`, 27 `/api/v1` lines). Read commands should answer from a snapshot, never from a call into the orchestrator.

### 2. SQLite as the source of truth

- Today state is spread over GitHub labels, 76 files that touch ndjson journals, 39 ETS tables and process memory. `SPEC.md:55` says restart recovery works "without requiring a persistent database; exact in-memory scheduler state is not restored". That sentence is the origin of orphaned claims after every restart (#8066, #8268, #7988).
- Ecto and Exqlite are already dependencies (`src/mix.exs:192-194`) and five modules already use SQLite (for example `lib/aiur/github/budget_ledger.ex`). This adds no new technology.
- Tables: ticket state, claims with leases, holds with owner and expiry, an outbox for messages to workers, and a jobs table where **every wait is a row with a deadline**. The flow ledger in 05-design §a ("this has to be new storage: SQLite or ndjson") is the same store, so that work is not extra.
- Labels become a projection: the daemon writes them for humans, and reads a human's label edit as a request, not as state.

### 3. Peel the periphery

- GitHub polling and sync run as their own OS process (or at least outside the `:rest_for_one` start order, `src/lib/aiur.ex:147`) and write to the store. A GitHub read can then never block boot (#8264, still open) or the build queue (#8243).
- The dashboard reads the store. A websocket join then runs an indexed query, not a replay of the whole journal (#8267, 205 % CPU).
- Later and optional: agent backends (Codex, Claude, opencode; 53k lines) as separate runner processes. This is the natural place to try another language on a small scale.

## What it removes

| Defect class (24a §8) | Families | Effect |
|---|---|---|
| A. Release and runtime tooling | 8 | Move 1 addresses 5 (#8286, #8053, #8067, the unsupervised daemon, the swap crashes). Not the segfault (#8095), `:port_closed` (#7980) or the 21 GB spike (#7882). |
| B. Blocking work in one process | 11 | Moves 1 and 3 address about 7: #8264, #8243, #8267, #8259/#8247, the CLI timeouts (#7468), #8058, the 11-20 file contention. #8104 (the orchestrator itself) needs its own design fix. |
| C. Design | 36 | The store is the base for 30 of them: claims that outlive workers (4), holds with no expiry (5), GitHub as database (6), missing timers (6), messages that never arrive (6, via the outbox), and it makes "recheck every state each pass" (9) one query. The rules still have to be written. |
| D. Plain bugs | 19 | Untouched. |

In cycle-time terms (02): it is the foundation for causes 1, 2, 4 and 8 (~5,700 + 4,600 + 5,000 + 1,000 ticket-h) and for cause 11 (~46 fleet-h). The share actually recovered depends on the reconciler rules in 05-design; the store alone recovers nothing.

## What it does not touch

- Rounds per ticket and the worker's time per round (cause 13; 65 % of the 329-min review loop).
- Untriaged tickets (cause 5), spec errors (29 % of sampled needs-changes verdicts), blocking questions (cause 6).
- The games merge and publish path (cause 9, 10), provider quota (cause 12).
- CI time: 23.6 min median here against 25.7 min for the TypeScript core, so no language gain is visible.
- Code size. 443,687 lines grew 5.6× after a plan to shrink it. Which of the 1,062 inventoried features the live daemons use was not measured; a cull may be worth more than any of this.

## Why not a durable workflow engine

The strongest argument for one: a ticket lifecycle is a long-running workflow with waits (CI, a verdict, a blocker), and these engines give durable timers, retries and signals for free.

Against, for aiur today:

- **No Elixir SDK.** DBOS lists Python, TypeScript, Go and Java. Temporal's official list is .NET, Go, Java, PHP, Python, Ruby and TypeScript. Adopting either means moving the lifecycle code (orchestrator 58k lines, build order and queue 29k) to another language, which is the rewrite by another name. Restate's SDK list was not confirmed in this pass.
- **Weight and licence.** Temporal is a server plus a database; the earlier study already judged it "too heavy" for one host (`HANDOFF-aiur-architecture.md:345`). Restate is BSL 1.1 and Inngest SSPL (from one aggregator; check before relying on it).
- **It does not cure the main defect.** A workflow waiting on a signal that never comes waits forever unless someone wrote the timer, which is today's bug. The useful ideas (a deadline on every wait, idempotency keys, retry only what a retry can fix) fit in one jobs table. Oban has a SQLite engine and unique jobs if a library is preferred; its workflow feature may be paid-only (not verified).
- Not checked in this pass: how each engine handles code changes to in-flight workflows. aiur swaps releases 23+ times in two weeks, so this would matter.

## What comparable systems do

- OpenAI's Symphony ships a language-agnostic `SPEC.md` and an Elixir reference implementation, and keeps internal claim states apart from tracker states (04-external §76). aiur's own `SPEC.md:3` says "language-agnostic". Same runtime, with claims separate from labels: that is move 2.
- Gas Town is Go, with its own git-backed store (Beads, JSONL or Dolt) as the control plane and one OS process per worker. The tracker is its own store, not GitHub.
- On rewrites: the searchable evidence is practitioner writing, not controlled studies. It agrees that a big-bang rewrite delivers nothing until cutover and chases a moving target; aiur's target moves 38 commits a day.

## Cost

All **estimates**. The fleet lands about 38 commits a day on aiur, so typing is not the limit; proving the same behaviour is.

| Phase | Calendar | Agent-weeks | Freeze |
|---|---|---|---|
| 1. Edges: systemd, CI-built release, CLI over HTTP | 1 week | 1–2 | none |
| 2a. Store in shadow mode (written beside labels, compared daily) | 2 weeks | 3–4 | none |
| 2b. Store becomes truth for claims, holds, timers, outbox | 2–3 weeks | 5–7 | `orchestrator/state.ex`, `dispatcher.ex`, `application/children.ex` (47, 48 and 71 commits in 60 days) |
| 3. GitHub sync and dashboard reads out of the call path | 2–4 weeks | 3–6 | `github/` tracker |
| **Total** | **7–10 weeks** | **12–19** | partial, about 3 weeks |

For comparison, a full rewrite means 443,687 lines, 542,727 lines of tests and a rebuilt dashboard (52,757 lines, not portable), with features frozen or built twice. **Estimate:** 3–6 months and no payback before cutover.

**Migration.** Shadow mode needs none. Cutover order: the PC core daemon first (non-launch work), then Open-Games, then OGM core (`e110d74831`), then Kevin's own aiur instance (`5c1b32aea9`) last, because that daemon builds aiur and a break there blocks its own fix. Cutover imports state from labels once. Labels keep being written, so rollback is a flag.

**Risks.** A store that disagrees with GitHub is a new failure class. SQLite files can corrupt (the budget broker's did, #8134). A second OS process is one more copy of code that can run stale, and "old code keeps running" already has 18 incidents.

## What is lost

- Fixing a ticket by editing labels with `gh`. OGM's `CLAUDE.md` holds a dozen such recipes; each needs a CLI verb or becomes a request the daemon may refuse.
- Restart with no database, and the simplicity of having no schema to migrate.
- Nothing BEAM-specific: supervision, PubSub and LiveView all stay.

## Payback

- Phase 1 pays back in its first week: it targets 5 of 8 class-A families and the CLI timeouts, part of ~46 fleet-h per two weeks and 34 restarts in three days.
- Phase 2a costs nothing extra if 05-design's ledger is built anyway.
- Phase 2b is where the large numbers are. Earliest visible payback is about week 4–5 (**estimate**), measured as post-merge turns, orphan claims after a restart, and holds past expiry.

## What would prove this wrong

1. The Fleet Autopilot reconciler, running on labels alone, takes post-merge turns (1,108 on 76 games tickets) near zero and keeps them there for two weeks. Then the store is not needed for cause 1.
2. In shadow mode the store and the labels disagree on under 1 % of ticket-hours. Then labels are good enough as truth.
3. After phase 1, "orchestrator unresponsive" episodes (808 in the logs) do not fall by half. Then the wedge is inside the orchestrator, and the case for a runtime whose I/O does not block by default gets stronger.
4. New class-B families keep arriving at the same rate (11 in a month) after GitHub I/O is out of process.
5. A controlled trial (the same 20 tickets specified for Elixir and for TypeScript) shows a clearly higher first-pass green rate in TypeScript. No such data exists today (24a §9). That would justify writing the peeled-off pieces (CLI, runners) in TypeScript, not rewriting the core.
6. GitHub API use does not drop once the store holds state (#8054, #8108). Then "GitHub as database" was a polling problem, not a storage one.

## Gaps

- Restate's deployment shape and SDK languages, Oban's free-tier workflows and Inngest's and Restate's licences come from one search each and were not confirmed on primary pages.
- Why Symphony chose Elixir is not stated on its repo page.
- The "30 of 36" and "7 of 11" counts are my reading of 24a's family lists, not a per-issue check.
- Feature usage on the live daemons was not measured.

## Sources

- [openai/symphony](https://github.com/openai/symphony) and [OpenAI's Symphony post](https://openai.com/index/open-source-codex-orchestration-symphony)
- [gastownhall/gastown](https://github.com/gastownhall/gastown)
- [DBOS cross-language docs](https://docs.dbos.dev/explanations/portable-workflows), [DBOS vs Temporal (vendor)](https://dbos.dev/compare/dbos-vs-temporal)
- [Temporal getting started](https://docs.temporal.io/getting-started.md), [Temporal SDKs](https://docs.temporal.io/encyclopedia/temporal-sdks)
- [Durable workflow engines compared (Upstash)](https://upstash.com/blog/durable-workflow-engines-compared-every-major-option-in-2026), [Durable execution engines 2026](https://www.youngju.dev/blog/culture/2026-05-14-durable-execution-engines-2026-temporal-restate-inngest-trigger-dev-dbos-deep-dive-2026.en)
- [oban-bg/oban](https://github.com/oban-bg/oban)
- [Thoughtworks on the strangler fig](https://www.thoughtworks.com/en-cl/insights/articles/embracing-strangler-fig-pattern-legacy-modernization-part-one), [microservices.io on incremental replacement](https://microservices.io/post/refactoring/2023/06/21/strangler-fig-application-pattern-incremental-modernization-to-services.md.html)
