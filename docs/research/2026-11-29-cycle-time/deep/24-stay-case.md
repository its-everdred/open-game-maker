# 24 The case for staying on Elixir and simplifying in place

2026-11-29. Read-only. Inputs: [24a-aiur-codebase-facts.md](24a-aiur-codebase-facts.md) (measured at aiur `191c6493d`), [02-where-time-goes.md](../02-where-time-goes.md), [05-design.md](../05-design.md), [ops-root-causes](../../2026-11-29-ops-root-causes/README.md), and web sources listed at the end. No gh calls were needed beyond 24a's. Everything marked **estimate** is one.

This is one side of the question on purpose: the strongest honest case to stay. Its weak points are in "What is lost" and "What would prove this wrong".

## The claim

aiur's lost time comes from how ticket state is modelled, and from how much code there is. Neither is a property of Elixir. A rewrite ports the model unless the model changes, and the model can be changed where it is, shipping to the live daemons week by week. So: keep the BEAM, delete features, put one durable state record per ticket in SQLite with a deadline on every wait, drive transitions from facts, and replace the three runtime-shaped weak points (CLI path, release swap, daemon supervision) piece by piece.

## What the measurements say

| Defect class (24a §8, 74 families) | Share | Does a new language remove it? | Does the stay plan remove it? |
|---|---|---|---|
| C. Design: states never rechecked, claims that outlive workers, lost messages, holds with no expiry, GitHub as database, missing timers | 49 % (36) | No | Yes, this is the target |
| D. Plain bugs | 26 % (19) | About 4 of 19 (type-shaped crashes, **estimate**) | Some of the same 4, through Elixir's own type checker |
| B. Blocking work inside one process | 15 % (11) | Changes the default, not the mistake (24a §8 B) | Yes: every one was fixed in Elixir, #8267 the same day (PR #8270) |
| A. Runtime or release tooling | 11 % (8) | 5 of 8 are launcher and swap mechanics; 3 are the runtime itself (#8095 segfault, #7980 `:port_closed`, #7882 memory spike) | The 5, yes; the 3, no |

- Cost: A and B together are about 46 fleet-h in two weeks (02 cause 11). Class C is the top five sinks in 02: ~5,700, ~5,000, ~4,600, ~3,400 and ~2,400 ticket-h. 24a's **estimate** is that design errors cost at least 10× the runtime ones.
- So the part only a different runtime could fix is 3 families of 74 (4 %), plus a share of 4 type-shaped bugs.
- CI time is the same in both languages on the same fleet: 23.6 min median for aiur, 25.7 min for the TypeScript core (24a §4). The red rate is similar (32 % against about 40 %).

## What it removes, and what it does not touch

Removes or shrinks (with the 02 cause number):

- **Finished tickets kept active (1), ~5,700 ticket-h and ~375 agent-h of turns per two weeks.** A ticket record whose facts say "final PR merged, no newer PR" cannot be dispatched. This is 05's done-work rule.
- **Holds with no expiry (4), ~5,000.** Every wait state carries an owner and a deadline in the record; a timer fires when it passes.
- **Ready but not dispatched (2), ~4,600.** Blockers are re-read from facts each pass instead of cached (#8196, #8176, #8092).
- **Hangs and orphaned claims (8), ~1,000.** Claims become leases with a TTL in the same table (#8066, #8268, #7988).
- **Lost messages (class C, 6 families).** A decision is a row with a delivery state, and delivery to a ticket with no running turn starts its next turn (05 §e).
- **Wedges (11), most of ~46 fleet-h.** Three changes: the control path moves from "bash → second VM → Erlang distribution → `GenServer.call` with a 10 s timeout" (`engine/control.sh:236`) to the HTTP the daemon already serves; a lint rule bans network and disk reads in `init/1` and in `handle_call` of the named hot processes (#8264 is still open); status answers come from a snapshot.
- **Release swaps.** One build per sha in CI instead of a 7–68 min build on the NUC, each release in its own directory so files are never replaced under a live VM (the probable cause of 13 crashes, 24a §8 A), and a systemd unit around the daemon so "left down after a swap" (`01-incidents.md:37`) cannot happen.

Does not touch:

- **Rounds per ticket.** Each extra review round costs ~5.5 h and 29 % of sampled rework came from the spec (02 cause 13). That is ticket writing and the look judge, not the daemon.
- **Untriaged asks filed outside aiur** (02 cause 3), unless the filing tool enforces a state.
- **The games merge and publish path** (02 causes 9–10). Those are OGM host scripts.
- **Provider quota** (20.7 fleet-h).
- **The three true runtime defects** (#8095, #7980, #7882). A systemd restart bounds their cost; it does not explain them.
- **ExUnit flakes.** 104 flaky-test issues name an ExUnit module and 806 test files are `async: false` (24a §4). Deleting code shrinks this; nothing here cures it.
- **Dynamic typing in general.** Elixir's checker is gradual and still partial.
- **Daemon CPU.** The BEAM daemon uses about 2 cores (aiur #7468). Host load is dominated by worker jobs (Blender and Chromium drove load to 96–129, OGM `CLAUDE.md`), so this is small, but a native daemon would use less.

## Outside evidence

- **The closest public system chose Elixir, and its spec is language-neutral.** OpenAI's Symphony reference implementation is Elixir: "Elixir is built on Erlang/BEAM/OTP, which is great for supervising long-running processes." The same README calls it "prototype software intended for evaluation only" and says to build "your own hardened version based on `SPEC.md`"; restarting it clears in-memory state. So the hard part is the durable state, not the language. aiur's `SPEC.md:3` is also "language-agnostic".
- **Models are not weaker at Elixir on the one benchmark that includes it.** AutoCodeBench (Tencent, 20 languages, about 196 problems each): best single-model Pass@1 is 82.3 on Elixir against 42.2 on Rust and 47.2 on TypeScript; the "solved by at least one model" bound is 97.5 against 61.3 and 61.3. Caveat: these are small generated problems, not concurrent daemons, and commentators warn against reading the gap as language suitability. The repo holds no measurement of its own (24a §9).
- **The best-known rewrite to Rust in this field was for different reasons.** OpenAI moved Codex CLI from TypeScript to Rust in June 2025 to drop the Node dependency, for sandboxing and for memory. Those are reasons for a client program that users install. aiur's equivalent is its bash CLI, which this plan replaces on its own.
- **Durable state does not need a new runtime.** Temporal is a server plus a database, judged too heavy for one host in `04-external-patterns.md:69`, which recommends a SQLite ledger table. aiur already ships Ecto and Exqlite (`src/mix.exs:192,194`). Oban's open-source engine runs on SQLite; its paid Workflows do not (maintainer's forum reply, undated), so the state table is hand-built: one table, a few hundred lines (**estimate**).
- **Elixir is gaining a type checker without a migration.** Elixir 1.20 (2026-06-03) reports "verified bugs: typing violations that are guaranteed to fail at runtime" with no annotations. aiur pins `~> 1.19` (`src/mix.exs:8`).
- **Rewrites.** The sources found are practitioner essays, not studies. Their common points: a big-bang rewrite stores up untested assumptions until cutover (microservices.io), teams size it by the obvious cases (Octopus), and Netscape shipped nothing for three years (Spolsky; Mozilla's later success is the usual counterexample). Strangler migrations have their own failure: they stall near the end on shared data (Netguru).

## Cost

All **estimates**. An agent-week is one worker slot for a week.

| | Stay and simplify | Like-for-like rewrite |
|---|---|---|
| Work | 10–14 agent-weeks over 4–6 calendar weeks | The fleet adds ~5,500 `.ex` lines a day gross (331,907 in 60 days). 443,687 lines is ~80 days of the whole fleet, before tests (542,727 lines) and the dashboard, which must be rebuilt (52,757 lines). 3–6 months |
| Feature freeze | None. One lane, about 20 % of the aiur fleet | Full, or the target keeps moving at 38 commits a day and +79 % in 60 days |
| Migration | Normal release upgrades on all daemons (OGM core, Open-Games, the PC core daemon, Kevin's own instance). The state table is backfilled from GitHub at boot. Each rule runs in report mode for a week, then acts (05) | A cutover per daemon with worker adoption, tmux panes, Commands and the events journal re-implemented; old and new cannot share claims |
| Risk | A rule in act mode closes real work (the "next rung on the same ticket" case, 05 Risks) | 1,062+ inventoried features, with the scheduler exempt from coverage (`src/mix.exs`), so parity cannot be proved from tests |

A rewrite of a much smaller core would cost far less than the like-for-like figure. But then the saving comes from deleting, and deleting does not need a new language.

## How to do it

1. **Week 1: stop the bleeding around the runtime.** systemd unit for each daemon; one release directory per sha, built once in CI; CLI commands over HTTP or a Unix socket; the `init/1` and hot-`handle_call` lint. (2–3 agent-weeks.)
2. **Weeks 1–2: the ticket record.** One SQLite row per ticket: state, entered-at, owner, deadline, expected next event, lease. Written beside today's labels, read by nothing yet. `aiur flow` proves it reproduces 01's medians within 10 % (05 phase 1). (2–3 agent-weeks.)
3. **Weeks 2–4: move one family at a time behind it.** Order by measured size: post-merge states, then holds, then claims and leases, then blockers, then Command delivery. Labels become an output of the record, never an input. Delete each old path when its rule has acted cleanly for a week. (4–5 agent-weeks.)
4. **From week 1, continuously: delete.** Kevin marks features to drop from the inventory. A CI ratchet fails any week where `src/lib` grows. (2–3 agent-weeks plus his picks.)
5. **Week 3: Elixir 1.20, type warnings as errors** on the orchestrator, dispatcher and tracker.

## Earliest payback

Week 2–3, when the done-work rule acts: ~375 agent-h per two weeks of turns on finished tickets (29 % of games in-progress time) stops, which is more than the plan's whole cost each fortnight (**estimate**). Step 1 pays back in its first week if the 34 restarts in three days and 808 "unresponsive" episodes fall. A rewrite pays nothing until cutover.

## What is lost by staying

- The compile-time guarantees of Rust or strict TypeScript.
- A single static binary; the release stays 136 MB with a VM that takes minutes to stop when stalled.
- A clean slate. This is the real weakness: the July plan to hold the feature set "in dramatically less code" (`docs/refactor/00-overview.md`) was followed by 5.6× growth. In-place simplification has already failed once here. It only works this time if scope is cut and the ratchet is enforced.
- A wider pool of human readers; Elixir is a smaller language.

## What would prove this wrong

Each has a number and a date.

1. **The ratchet does not hold.** `src/lib` is not smaller four weeks from now. Then simplifying in place does not work in this repo, and a small new core is the way to force it.
2. **Wedges continue after step 1.** "Orchestrator unresponsive" episodes do not fall by 80 % within two weeks, or new class-B issues keep arriving at the current rate (11 families in four weeks). Then the runtime's defaults are the problem.
3. **Class C does not fall.** With the ticket record in act mode, new design-class families stay near 36 a month.
4. **The runtime bites again.** A second segfault or unexplained memory spike within a month.
5. **Type-shaped crashes keep reaching live daemons** (2 or more a month) after step 5.
6. **A controlled test favours another language.** Run it with `aiur experiments`: the same ten spec'd tickets built by the fleet in Elixir and in Rust or TypeScript, scored on first-pass green CI and defects. No such data exists today.
7. **A shadow core is cheap.** A one-week, time-boxed spike builds the ticket record and dispatch decision from `SPEC.md` in Rust or TypeScript and matches the live daemon's decisions in report mode in under ~20,000 lines. That would show the core is small enough to move, and step 2 makes this test nearly free, because the record is the interface.

Simplifying first also makes any later rewrite cheaper: the target is smaller and the state model is already explicit. Staying now does not close the door.

## Gaps

- No controlled data on agent accuracy by language; AutoCodeBench is the only outside number and it is weak evidence for daemon work.
- Rewrite evidence is essays, not studies.
- Agent-week figures are estimates from commit and line rates, not from a plan.
- The Oban Workflows-on-SQLite statement is an undated forum reply.
- OpenAI's reasons for Symphony's language come from its README only.

## Sources

- [Symphony Elixir README](https://raw.githubusercontent.com/openai/symphony/main/elixir/README.md), [Symphony repo](https://github.com/openai/symphony)
- [AutoCodeBench paper, Table 4](https://arxiv.org/html/2508.09101), [commentary and caveats](https://codemyspec.com/blog/autocodebench-explained)
- [Codex CLI rewrite in Rust (InfoQ)](https://www.infoq.com/news/2025/06/codex-cli-rust-native-rewrite), [DevClass](https://www.devclass.com/ai-ml/2025/06/02/nodejs-frustrating-and-inefficient-openai-rewrites-ai-coding-tool-in-rust/1619589)
- [Oban](https://github.com/oban-bg/oban), [Oban Pro on SQLite, forum reply](https://elixirforum.com/t/sqlite-with-obanweb-and-obanpro/67212)
- [Elixir 1.20 release](https://elixir-lang.org/blog/2026/06/03/elixir-v1-20-0-released), [gradual set-theoretic types](https://elixir.hexdocs.pm/1.19/gradual-set-theoretic-types.html)
- [Spolsky, Things You Should Never Do](https://www.joelonsoftware.com/2000/04/06/things-you-should-never-do-part-i), [microservices.io on big-bang modernisation](https://microservices.io/post/architecture/2024/06/27/stop-hurting-yourself-by-doing-big-bang-modernizations.html), [Octopus](https://octopus.com/blog/continuous-delivery-office-hours-e10), [Netguru on strangler limits](https://www.netguru.com/blog/strangler-fig-pattern-guide)
