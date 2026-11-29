# 24 Should aiur be rewritten in Rust or TypeScript?

2026-11-29. Judge's ruling on four advocate cases ([Rust](24-rust-case.md), [TypeScript](24-typescript-case.md), [stay](24-stay-case.md), [hybrid](24-hybrid-case.md)) and the facts in [24a](24a-aiur-codebase-facts.md). Read-only: no builds, no tests, nothing changed but this file. 11 gh calls, 3 web lookups. Source read at `191c6493d` (aiur main and the release both OGM daemons run) from `~/.aiur/ogm-release-src`.

## The question

Kevin: "aiur has grown in complexity, would we benefit from a rust or typescript rewrite? etc. nothing is off the table".

## The answer

**No rewrite, in either language. Keep Elixir, fix the release and operator path in one week, move ticket state into one SQLite record per ticket, and cap the code size.** All four advocates, including the two arguing for a new language, reached "a full port does not pay back". The checks below support that. What is left to decide is smaller: where the new cycle-time code goes, whether the SQLite record becomes the source of truth, and how to stop the growth.

## Measured facts

| Fact | Value | Source |
|---|---|---|
| Product code | 443,687 lines of Elixir in `src/lib`, 2,979 files | 24a §1 |
| Tests | 22,847 ExUnit tests, 542,727 `.exs` lines | 24a §4 |
| Growth | +79 % in 60 days; 5.6× since the July plan to shrink it | 24a §1, `docs/refactor/00-overview.md:4` |
| Churn | 38 commits a day, 98 % by agents | 24a §3, §9 |
| Defect families that hit the fleet (11-01 → 11-29) | 74: design 36 (49 %), plain bugs 19 (26 %), blocking in one process 11 (15 %), runtime or release 8 (11 %) | 24a §8, a hand classification |
| Cost of design-class waits | about 5,700 + 4,600 + 5,000 + 1,000 ticket-h in two weeks | `02-where-time-goes.md` causes 1, 2, 4, 8 |
| Cost of runtime-class wedges | about 46 fleet-h in two weeks (an upper bound, see check 2) | `02-where-time-goes.md` cause 11 |
| CI time | 23.6 min median here; 25.7 min in the TypeScript core on the same fleet | 24a §4 |
| BEAM features in use | supervision, per-process state, PubSub, LiveView. No clustering, no hot upgrade | 24a §7 |

## What I checked, and what did not hold

**Confirmed in source**

- `:rest_for_one` root supervisor (`src/lib/aiur.ex:147`).
- Each CLI command runs `bin/aiur rpc` with a 10 s default (`engine/control.sh:166`, `:238`).
- Ecto and Exqlite are already dependencies (`src/mix.exs:192`, `:194`); five modules use SQLite (`asks_store.ex`, `github/budget_ledger.ex`, `repo_base/migration.ex`, `opencode/db.ex`, `opencode/session_writer/event_rows.ex`).
- `SPEC.md:3` says "language-agnostic". `SPEC.md:55-56` says restart works "without requiring a persistent database" and that an implementation MAY persist per-issue state, so a store is inside the spec.
- 25 schemas in `packages/aiur-contracts/schemas/`.
- The boot hang (#8264) is still open. #8104, #8243, #8248 and #8267 are closed.
- Bun's port ([Bun](https://bun.com/blog/bun-in-rust)): 535,496 lines of Zig, 11 days, one engineer, about 64 Claude instances, about $165,000, 19 regressions, checked by 57,000–61,000 tests written in TypeScript.
- Elixir 1.20 shipped on 2026-06-03 with type checking that needs no annotations ([Elixir](https://elixir-lang.org/blog/2026/06/03/elixir-v1-20-0-released), from the search summary; page not opened). aiur requires `~> 1.19` (`src/mix.exs:8`), which allows 1.20. Which version the release is built with was not checked.

**Corrections**

1. **"Class B was fixed in Elixir within a day" is half true.** The issues closed fast: #8104 in 2 h 10 min, #8248 in 2 h 40 min, #8243 in 4 h 32 min, #8267 in 5 h 02 min. But #8104 (orchestrator starves) closed on 11-22, and the logs show 808 "orchestrator unresponsive" episodes from 11-26 to 11-29 (`notes/02-log-measurements.md:267`). Closed is not cured. This weakens the stay case's best argument. It does not prove a language cause: the host ran at load 96–129 on 11-28 and was at 40–50 during this review.
2. **The 46 fleet-h figure is an upper bound.** It adds dispatch stalls (20.7 + 5.1 h), unresponsive episodes (13.0 + 4.0 h) and down time. Those can overlap, and the usage-floor holds of 11-28/29 (8.9 h core, 7.8 h games, `notes/02-log-measurements.md:292`) were not separated from the dispatch stalls. I did not separate them either.
3. **"CLI over HTTP" is cheaper than every case said.** The daemon already serves `POST /api/v1/control` (`src/lib/aiur_web/routes/control.ex:11`) and the CLI already posts to it for remote instances (`engine/remote.sh:390`). Local commands only need to take that path. Two limits: an HTTP request still waits on the same busy process, and while #8264 is open a hung boot never starts the endpoint.
4. **The TypeScript case's "22–33k lines of protocol plumbing" is the whole of the backend directories** (`claude/` + `codex/` + `opencode/` = 22,269 lines; with `agent_runner/`, 33,641). The three files it names total 449 lines. The vendor SDKs would replace part of that, not all. Nobody checked that the SDKs work with the signed-in flat-rate logins (no API keys are allowed here) or can adopt a running worker across a restart. Its step 3 is unsupported.
5. **The TypeScript case's "27 `/api/v1` routes"**: I count 17 literal paths in `router.ex`; more come from route modules. Not recounted. The point stands either way.
6. **The stay case's payback claim is too strong.** It says the turns wasted on finished tickets (about 375 agent-h per two weeks, itself an upper bound in `02`) exceed the plan's whole cost. If an agent-week is one slot for seven days (168 h; no case defined it), 10–14 agent-weeks is 1,680–2,352 agent-h, so payback on turn-hours alone is 9–13 weeks, not 2–3. It is still the fastest payback of any option, and the ticket-hours are not counted in it.
7. **Bun is a weaker precedent than the Rust case says.** Zig to Rust keeps the same shape of program; aiur would go from 197 GenServers to async tasks. Bun had a language-neutral test suite; aiur's tests are ExUnit. Bun's 535k lines became about 780k lines of Rust, so a port grows the code.
8. **Model skill by language is not settled.** Secondary sources put Claude Opus 4 at about 80 on Elixir in AutoCodeBench; I could not confirm the Rust and TypeScript figures the cases quote. The problems are small and generated. It is not evidence about daemon work.

**New measurements from this review**

- **Nothing supervises the daemons.** No aiur service unit exists; the games daemon runs in a transient scope and the core daemon in none (`systemctl --user list-units`). The release ships no unit file.
- **The two OGM daemons use about two cores between them.** Lifetime averages over 14.6 h: 119 % and 83 % CPU, 1.2 GB and 1.0 GB of memory (`ps`). On a 12-core host at load 40–50 that is a real cost, and it is the one argument for a leaner runtime that no advocate measured. It is not yet an argument for Rust: #8267 was a design bug that burned 205 % CPU, and nobody has profiled where the time goes.
- **Design-class issues stay open far longer than blocking-class ones.** #8114 (ci-wait forever) has been open since 11-24 and #8065 (verdicts late, never or twice) since 11-20, against hours for class B.

## The options

Scores are 1 (worst) to 5 (best) and are my judgment.

| Option | Fleet gain | Cost and risk | Payback | Fit for agent-written code | Reversible | Total |
|---|---|---|---|---|---|---|
| Full Rust port | 1 | 1 | 1 | 3 | 1 | 7 |
| Full TypeScript port | 1 | 1 | 1 | 3 | 1 | 7 |
| Rust control kernel beside the daemon | 3 | 3 | 3 | 2 | 4 | 15 |
| TypeScript edges (CLI, new service, SDKs) | 3 | 3 | 3 | 3 | 4 | 16 |
| Stay and simplify in place | 4 | 4 | 5 | 4 | 5 | 22 |
| Hybrid: stay, SQLite as the truth, peel the edges | 5 | 3 | 4 | 4 | 3 | 19 |

- **Full Rust port.** 150–300 agent-weeks (estimate), a feature freeze, no test oracle, the dashboard rebuilt. It reaches the runtime-class defects only: at most 26 % of families and about 46 fleet-h in two weeks. Survived: a single binary would remove the five release-mechanics families. So would a systemd unit.
- **Full TypeScript port.** 60–120 agent-weeks (estimate) with the same freeze and oracle problems. One event loop makes the CPU-shaped wedges (#8104, #8267) worse. Survived: one language with OGM core and the contract packages.
- **Rust kernel.** A static CLI, a supervisor and a watcher that keeps running when the daemon is wedged. Survived: the watcher idea. Not survived: the need for Rust. systemd supervises, and the CLI can use the HTTP path that exists. It adds a sixth language to a repo agents maintain.
- **TypeScript edges.** Step 0 (systemd, releases never overwritten, probes out of `init/1`) needs no TypeScript. Step 3 (vendor SDKs) is unsupported (check 4). What is left is "write the new service in TypeScript", which splits ticket state across two processes.
- **Stay and simplify.** Targets the 49 % design class directly, ships week by week, no freeze. Weaknesses that survived: in-place shrinking already failed once (5.6× growth after the July plan), and closing class-B issues did not end the wedges (check 1).
- **Hybrid.** The same edges week, plus SQLite as the source of truth for ticket state, claims with leases, holds with expiry and a message outbox. It is the base for about 30 of the 36 design families (the advocate's reading, not a per-issue check). Costs that survived: a store that disagrees with GitHub is a new failure class, SQLite has corrupted here once (#8134), and hand fixes with `gh` labels stop working.

## Recommendation

1. **Do not port aiur.** The measured delay is in how ticket state is modelled, and a port carries the model across. A port also needs a freeze while the code moves at 38 commits a day, and it has no language-neutral tests to prove it right.
2. **Run the stay plan with the hybrid's store, as one plan.** They differ in one step: stay writes the SQLite record beside the labels, hybrid makes it the truth. Do stay's order (edges, record in shadow, one family at a time) and take hybrid's end state (labels become output) for claims, holds and done-work once shadow mode agrees with the facts. This is also the storage the `05-design.md` flow ledger needs, so it is one build, not two.
3. **Write the new code in Elixir, inside the daemon.** A second process in another language means two copies of ticket state and two things that can run stale code, which is the top incident class in the ops study (18 incidents). systemd covers "who watches a wedged daemon".
4. **Cap the size.** Growth is the complexity Kevin is describing, and no language stops agents adding 5,500 lines a day. A CI ratchet fails any week `src/lib` grows, and features the live daemons do not use are dropped. Which of the 1,062 inventoried features are in use has not been measured; measure first.
5. **Keep the rewrite priced.** Build the black-box checks (HTTP and CLI) for the new store and reconciler as they land. They are the oracle a later port would need, and they cost nothing extra if written as the acceptance tests.

Start after the Monday 2026-11-30 launch work. Order of daemons: PC core daemon, Open-Games, OGM core, Kevin's own instance last.

## The cheapest experiment, one week

It tests the claim the recommendation rests on: the runtime-class trouble can be removed without changing language.

On the PC core daemon only:

1. **Day 1, read-only:** profile where the daemon's CPU goes for ten minutes (from outside the VM, so no RPC into a loaded daemon). This says whether the two cores are application work or runtime overhead.
2. **Days 1–4:** a systemd unit with restart, one release directory per sha, local CLI commands sent through `/api/v1/control`, and the #8264 boot fix.
3. **Days 4–7:** compare with the NUC daemons over the same days: "orchestrator unresponsive" episodes, dispatch-stall hours, CLI timeouts, failed starts.

- **Baseline:** 808 episodes and about 26 stall-h over three days on the NUC (`notes/02-log-measurements.md:267-268`).
- **Pass:** episodes and stall-hours fall by 80 % or more, and no failed start.
- **Fail:** they do not halve. Then the wedge is inside the orchestrator, the profile from day 1 says where, and the runtime question reopens with evidence.
- **Cost:** 1–2 agent-weeks (estimate), no freeze, and every piece is kept whatever the result.

## What would change the answer

- **The edges week fails** (above), and the profile shows runtime overhead, not application work. Then a small Rust or Go core for dispatch earns a real hearing.
- **A second BEAM segfault or unexplained memory spike within a month** (#8095, #7882). These three families are the only ones that are the runtime itself.
- **`src/lib` is not smaller four weeks after the ratchet starts.** Then in-place simplification has failed twice, and a from-spec rebuild of a much smaller core is the way to delete, in whatever language tests best.
- **Design-class families keep arriving at about 36 a month with the ticket record acting.** Then the 288-file orchestrator structure is the blocker.
- **A controlled trial favours another language.** The same 10–20 tickets through `aiur experiments` in Elixir and one other language, scored on first-pass green CI, rounds and defects. No such data exists today; every case named it as missing.
- **The black-box suite reaches broad coverage.** That gives a port its oracle and brings its cost toward Bun's.

## Gaps

- The class counts are one reader's classification of 74 families, not all 377 bug issues.
- Agent-week figures are estimates from commit and line rates; "agent-week" is assumed to be one slot for seven days.
- Daemon CPU was sampled once and not profiled.
- October is covered only by aiur issues; daemon logs survive from 11-26.
- I did not read #8104's fix PR to see why the symptom outlived it.
