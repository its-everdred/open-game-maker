# 22 Outside practice: how the fastest teams and agent factories get from request to prod in minutes

2026-11-29. Read-only. Lens: what teams outside do, with numbers and mechanisms, set against our measured minutes. Builds on [02 Where the time goes](../02-where-time-goes.md) and [04 External practice](../04-external.md). 04 covered flow theory (value-stream maps, DORA's clock, Kingman, constraints, review pickup, Symphony, OpenHands). This note does not repeat it. It covers the engineering mechanisms 04 left out: affected-only CI, merge queues, flaky tests, trunk and flags, previews, canary and rollback, contract tests, caching, and what the agent factories published in 2026.

Local numbers come from the ledger (`../data/ledger-*.csv`) and the sibling deep notes: [10 median core path](10-median-core.md), [14 core CI](14-core-ci.md), [15 games CI](15-games-ci.md), [16 game breakage](16-game-breakage.md), [17 aiur lifecycle](17-aiur-lifecycle.md), [18 build queue](18-build-queue.md). I re-checked a few config facts myself (listed under Method). Everything marked "estimate" is arithmetic on those numbers, not a measurement.

## Short version

- **By the industry's usual yardstick we are already "elite" on speed and "low" on recovery.** DORA's elite tier is commit → prod in under a day. Our PR ready → prod is about 1.7 h at the median on core. But a broken game stays broken for a median **26 h** here (12 incidents, note 16), against DORA elite's under 1 h. The fastest outside teams are fast *because* a bad change costs minutes to undo. Ours costs a day, so every gate is tuned for fear and every fix queues behind the breakage.
- **The agent factories that ship in minutes all do the same five things.** They check locally in seconds before any push (Stripe: lint under a second, CI capped at two rounds). They run only the tests a change can affect (Stripe has 3 million tests and runs a selection). They keep merge gates few and treat flakes with a re-run, not a block (OpenAI: "corrections are cheap, and waiting is expensive"). They have the agent prove the change in the running app and attach the proof (Cursor: video, screenshots, logs on the PR). They start work on a warm machine (Stripe: devbox ready in 10 s).
- **We do the opposite on each one, and the minutes are measurable.** Core CI runs all 52 packages on every PR, serially, with no retries: 53 min ready → green at the median, two runs per ticket (note 14). 45 % of fast-path tickets go red on the first CI run and lose 30–144 min each (note 10). Games share one merge lock with the core bump and with publishing: 56 % of 559 PR-hours of waiting overlapped a bump holding the lock (note 15). The deploy loop sleeps 30 min: merged → live is 46 min at the median on core (ledger).
- **Five of twelve game breakages were a host change that broke every game, and Kevin found most of them first** (note 16, incidents 2, 4, 9, 11 plus the tiles break 1). Outside, that class is what consumer-driven contract tests exist for: the host is checked against what each game needs, in seconds, before merge, without building the games.
- **A realistic target from outside practice, on two machines: filed → verified on prod in about 2 h at the median instead of 5–6 h** (estimate, table in "Target timeline"). The biggest single cuts are local pre-push checks plus affected-only CI (about 45 min per core ticket), an event-driven deploy (about 30 min), per-game merge lanes (about 25 min at the median, hours at p90), and one-step rollback (which is what makes the rest safe).

## Method

- **Web research:** 23 searches and 24 page fetches (5 failed) on 2026-11-29. Primary pages fetched and read: Stripe Minions part 2, OpenAI "Harness engineering", Simon Willison on StrongDM, Cognition's Devin 2025 review, Cursor "agent computer use", Uber's 2025 SubmitQueue paper (arXiv 2501.03440), the Morning Paper summary of Uber's 2019 paper, Mergify parallel checks / parallel scopes / monorepo post, Aviator affected targets, pnpm filtering, Turborepo CI guide, Bazel remote caching, Argo Rollouts analysis, DORA trunk-based capability, Trunk's write-up of GitHub's flaky-test system. Search-result summaries only (not fetched): DORA 2024 tier table, Meta predictive test selection, Google flaky-test figures, Netlify and Vercel rollback, Pact docs, Factory agent readiness, Ramp Inspect, Shopify merge queue, Cursor Bugbot, GitHub merge queue settings. Each is marked "(search summary)" where used.
- **Failed fetches:** the DORA 2024 PDF (over the size limit), GitHub's own flaky-builds post (connection dropped twice), GitHub's merge-queue docs page, Nx's reduce-waste page and Graphite's Shopify case study (404).
- **Local facts I checked myself** (no GitHub calls):
  - `git show origin/main:.github/workflows/ci.yml`: `merge_group:` trigger on line 8; `cancel-in-progress: true` line 16; lint, typecheck, test and build each run for every package (lines 103–109, `pnpm … -r --if-present run …`, no changed-since filter); browser tests `--workspace-concurrency=1` (line 140); no `actions/cache`, no shard, no turbo or nx (`turbo.json`, `nx.json` absent).
  - Playwright configs on `origin/main`: `apps/web/playwright.config.ts` has no `retries`; `services/games-host/playwright.config.ts` has `fullyParallel: false`, `workers: 1`.
  - `executor/og-batch.sh` line 25 takes `.og-merge.lock` for the whole run, and line 145 publishes each game inside it with up to 3 tries and `sleep 120` between.
  - `executor/auto-update.sh` line 119: `sleep 1800` between deploy loops. `executor/host-steps.sh` line 234: `sleep 120`.
  - `executor/og-publish.sh`: no rollback or "previous build" path (grep for `rollback|previous build|revert` finds nothing).
- **Ledger arithmetic** (`python3` over `../data/ledger-*.csv`, tickets filed from 11-15 with a merge): the stage table below. GitHub API calls used by this note: 0.

## Our fast path next to the outside numbers

Tickets filed 11-15 → 11-29 that merged 3–7 h after filing (the "median band": 65 core, 44 games). Minutes, median (p75).

| stage | core | games | fastest published practice |
|---|---|---|---|
| filed → released to the fleet | 0 (1) | 1 (5) | — |
| released → worker starts | 67 (141) | 5 (61) | Stripe: a warm devbox in 10 s, from a pre-warmed pool |
| worker starts → first PR | 102 (179) | 42 (73) | Devin's sweet spot: tasks a junior would take 4–8 h; OpenAI sees single runs of 6 h, so this is not out of line |
| PR opened → ready | 1 (3) | 147 (196) | Cursor: the agent's video and screenshots ride on the PR, so "ready" and "reviewable" are the same moment |
| ready → CI starts | 0 (11) | 28 (82) | Mergify scopes, Aviator affected targets: unrelated lanes never wait on each other |
| ready → green | 53 (101) | 36 (104) | Uber, 30–60 min builds: p95 queue wait 10–19 min. Stripe: two CI rounds, then stop |
| green → merged | 2 (2) | 0 (0) | 57.7 % of merged agent PRs on GitHub merge within 6 min (04) |
| merged → live | 49 (82) | 7 (19) | Netlify and Vercel: atomic deploy, live or rolled back in seconds |
| live → verified working | not measured | 92 (111), n=13 | Argo Rollouts: analysis runs on a timer after promotion; failure sends traffic back automatically |
| **filed → merged** | **287** | **290** | |
| **filed → live** | **358** | **310** | |

Other facts from the same rows: CI attempts per ticket, core mean 3.35 (median 2); rework rounds per ticket, games mean 2.2 (median 1). Only 14 % of core tickets and 9 % of games tickets merge within 1 h of filing; 30 % and 24 % within 2 h.

**DORA placement (estimate).** DORA 2024 elite: change lead time under one day, deploys on demand, change fail rate about 5 %, failed-deployment recovery under one hour (search summary of the 2024 report via [Octopus](https://octopus.com/blog/2024-devops-performance-clusters) and [RDEL](https://rdel.substack.com/p/rdel-68-what-are-the-latest-benchmarks); the PDF itself would not load). Ours:

- Lead time by DORA's clock (commit → prod): about 1.7 h on core (53 + 2 + 49 min). Elite, and not a useful bar for a fleet.
- Deploy frequency: on demand. Elite.
- Recovery time: the 12 incidents in note 16 were broken for 4.4, 27, 51, 4.6, 7, 54, 33, 6, 7.1, 25, 36.4 and 34 h. Median **26 h**. That is DORA's "medium to low" band (a day to a week).
- So the industry yardstick says: speed is fine, recovery is where we are an order of magnitude off. The agent-factory numbers below are the bar that matters for speed.

## What outside teams do, mechanism by mechanism

### A. Test only what a change can affect

**Outside.**
- pnpm can do this with no new tool: `pnpm --filter "...[origin/main]" test` runs tests "in all changed packages since master and on any dependent packages"; `--test-pattern` stops a test-only change from pulling in dependents; `--changed-files-ignore-pattern` ignores docs ([pnpm filtering](https://pnpm.io/filtering)).
- Turborepo's `--affected` does the same from the PR's base and head, and falls back to running everything on a shallow clone, so CI must fetch full history ([Turborepo CI guide](https://turborepo.dev/docs/crafting-your-repository/constructing-ci)). `turbo query affected --exit-code` lets CI skip even the install when nothing is affected.
- Predictive selection goes further. Meta's model catches "over 95% of individual test failures and over 99.9% of faulty code changes" while selecting fewer than a third of the tests the dependency graph would pick ([arXiv 1810.05286](https://arxiv.org/abs/1810.05286), search summary). Stripe has "over three million" tests and says "it's infeasible to run all tests locally"; its agents run a selection ([Stripe part 2](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2)).
- The warning from Mergify: static path lists are approximate, and a shared library the list misses gives a "false green" ([Mergify monorepo post](https://mergify.com/blog/monorepo-merge-queue-concurrency-problem)). Derive the set from the real package graph.

**Here.**
- Core: lint, typecheck, unit tests and build run for all 52 packages on every PR (ci.yml lines 103–109). Only the browser job has a filter, and it is a hand-written path list that was wrong both ways: it skipped a package's own browser tests on 58 of 403 merges and ran the 9-minute gm-cli browser suite on 86 web-only merges (note 14).
- Games: a game PR already tests only its own game (note 15). The coupling is the core bump: 119 bump PRs in two weeks, each running all four games' suites, and **57 % of them (72 of 120) could not change any game's shipped code** (note 15).

**Gap in minutes.** Ready → green on core is 53 min at the median over about two runs of 29 min. Note 14 estimates sharding, retries and a fail-fast lint job bring a run to 10–12 min. Affected-only on top removes the two big suites (web e2e 9–13 min, gm-cli browser 9.3 min) from PRs that do not touch them.

### B. Cache what was already built

**Outside.** A remote cache stores each task's outputs keyed by a hash of its inputs, so an unchanged package is restored, not rebuilt ([Bazel remote caching](https://bazel.build/remote/caching)). It can be self-hosted: any HTTP server with PUT and GET, or `bazel-remote` on disk. Turborepo has a self-hosted remote cache API too; Mercari runs one and notes a 10 s cold start can cancel the gain on short tasks ([Mercari](https://engineering.mercari.com/en/blog/entry/20260216-turborepo-remote-cache-accelerating-ci-to-move-fast/), search summary). The catch is hermeticity: an input the hash does not see (a tool on PATH, an env var) gives wrong hits, and "to recover from a poisoned cache, you generally have to wipe it" (Bazel page). Limit writes to CI.

**Here.**
- Core CI builds the whole workspace three times per run, once in each of three jobs (60 s, 102 s, 100 s; note 14). No task cache.
- The stack rebuild after a merge is a full install and full build every time: 19 min median (note 10).
- `gm publish` rebuilds and retests a game from scratch inside the merge lock, after merge CI just did the same build and tests (note 15).
- The vendored core tarballs are "repacked with new bytes on every run", so nothing can tell whether a bump changed anything (note 15). That is the hermeticity problem in its smallest form.

**What two machines can use.** No Bazel. A content hash per package (sources plus lockfile slice) and a local directory cache on each host is enough: skip a game's publish when its input hash equals the live build's, skip a bump when no vendored package's hash moved, reuse `dist/` between the merge check and the publish.

### C. Merge queues: batch, speculate, and keep lanes apart

**Outside.**
- The plain queue is too slow at scale: at 1,000 changes a day and 30 min per build, a single queue gives the last change a 20-day turnaround ([Morning Paper on Uber SubmitQueue](https://blog.acolyer.org/2019/04/18/keeping-master-green-at-scale/)). Before its queue, Uber's iOS main was green 52 % of the time.
- Uber's fix has two parts. A **conflict analyzer** uses build targets: two changes conflict only if they affect a common target, and independent changes commit in parallel. A **speculation engine** builds the likely outcomes ahead of time, choosing with a model that is 97 % accurate. The 2025 follow-up lets a small change land ahead of a large conflicting one and cut CI resource use 53 % and p95 waits 37 %: p95 waiting time is now **18.6 min (Go), 9.9 min (iOS), 17.3 min (Android)** ([arXiv 2501.03440](https://arxiv.org/html/2501.03440v1)).
- The same idea as a product: Mergify "parallel scopes" ("Batches that share no scope run at the same time"; "A failure in one scope queue does not block unrelated scope queues"; a PR touching several scopes gets "one CI run, not one per scope") ([Mergify](https://docs.mergify.com/merge-queue/parallel-scopes)); Aviator "affected targets" (PRs with no overlapping targets are tested and merged "independently in any order") ([Aviator](https://docs.aviator.co/mergequeue/concepts/affected-targets)); Shopify split its queue into partitions matching the zones of its repo (search summary of [Graphite's case study](https://graphite.com/customer/shopify-merge-queu)).
- Speculative batches: with `batch_size: 3` and `max_parallel_checks: 2`, seven queued PRs and a 10-min pipeline, the first six merge in about 10 minutes; a failing batch is split to find the culprit ([Mergify parallel checks](https://docs.mergify.com/merge-queue/parallel-checks/)).
- A fix needs a fast lane. Shopify: "developers can fast track their fix to the front of the line with a single `/shipit --emergency`" ([Shopify](https://shopify.engineering/successfully-merging-work-1000-developers), search summary). Mergify excludes `hotfix` PRs from a queue freeze.
- GitHub's own merge queue has batching and build-concurrency settings, but it is "available in any public repository owned by an organization", or private ones on Enterprise Cloud (search summary of [GitHub docs](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/merging-a-pull-request-with-a-merge-queue)). Our repos are user-owned, which is why the project notes say it is unavailable. Core's `ci.yml` already listens for `merge_group` (line 8).

**Here.**
- Games: one `.og-merge.lock` for all four games, the core bump and the publishes (og-batch.sh line 25, line 145). In the batch era, 56 % of 559 PR-hours of ready → CI-start wait overlapped a bump holding the lock, 11 % a run for another game, 28 % nothing at all (note 15). Bump og-merges held the lock 103 h in 15 days, 29 % of wall time (02b). Ready → all published went from a median 30 min to 185 min when batching replaced single merges (02b).
- Batches bisect by PR order, not by game. Batch 085445Z had 12 PRs, ran 7 CI sets, 5 red, took 180 min and merged 1 (02b).
- No fast lane: a bug fix waits behind whatever holds the lock. During the 11-28/29 publish outage, bump og-merges held the lock 2.4–3.2 h each while retrying publishes that could not succeed (note 16, incident 10).
- Core: no queue. The ruleset is non-strict, so a PR is tested against the main of its last push. Main was red for 61 h in two weeks and 53 % of main runs were cancelled (note 14), so main is rarely proven green.

**Gap in minutes.** Games ready → CI start: 28 min median in the band, p90 3–8 h. With one lane per game and publishing outside the lane, the wait is the CI of the PR ahead in the *same* game: about 8 min (02b's start → merged median).

### D. Flaky tests: retry, record, quarantine

**Outside.**
- Google: about 16 % of tests show some flakiness, and 84 % of pass → fail transitions are flakes, not bugs ([Google Testing Blog](https://testing.googleblog.com/2017/04/where-do-our-flaky-tests-come-from.html), search summary).
- GitHub cut commits with a flaky red build from about 1 in 11 to under 0.5 % (18×). A failed test is re-run in the same process, with a shifted clock, and on a different host; if it passes on a retry it is recorded as flaky and does not sink the build; high-impact flaky tests get an issue assigned to the likely owner ([Trunk's write-up](https://trunk.io/learn/how-github-reduces-flaky-tests); GitHub's own post would not load).
- OpenAI's agent-first team: "Test flakes are often addressed with follow-up runs rather than blocking progress indefinitely" ([Harness engineering](https://openai.com/index/harness-engineering/)).
- Playwright's own guidance: shard across jobs with `fullyParallel: true`; common CI configs use 1–2 retries ([Playwright sharding](https://playwright.dev/docs/test-sharding), search summary).

**Here.** No Playwright retries on core (config check above). About 13 % of full runs fail on a flake; each costs a 25-min run, a median 15 min until the next push (p90 3.6 h), another run and a worker turn; 43 flaked runs cost about 47 h in two weeks (02 cause 14, note 14). Nothing records which test flaked, so nothing can quarantine it.

### E. Check locally in seconds, and cap CI rounds

**Outside.**
- Stripe: before any push, a deterministic step runs a subset of linters locally and the agent loops on it; pre-push hooks fix the common lint issues "well under a second on a push". Then "one full CI run after the first push, then one more after a second push", autofixes applied automatically, and after the second run the branch goes back to its human. The stated reason: "there are diminishing marginal returns if an LLM is running against indefinitely many rounds of a full CI loop" ([Stripe part 2](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2); the last quote via [awesomeagents](https://awesomeagents.ai/news/stripe-minions-coding-agents-1300-prs/)). Result: over 1,300 merged PRs a week with no human-written code.
- The steps that must always happen are code, not prompts. Stripe's "blueprints" mix agent nodes ("Implement task", "Fix CI failures") with deterministic nodes ("Run configured linters", "Push changes") that "invoke no LLM".
- Factory: "Missing pre-commit hooks mean the agent waits ten minutes for CI feedback instead of five seconds" ([Factory agent readiness](https://factory.ai/news/agent-readiness), search summary).
- OpenAI writes custom lint error messages "to inject remediation instructions into agent context", so the fix arrives with the failure.

**Here.**
- 10 of 22 fast-path core tickets (45 %) had a red first CI run, "usually a cheap cross-package check the worker did not run", and each lost 30–144 min (note 10).
- A red result is slow to arrive: a prettier failure found at minute 1.1 was reported at minute 26–29, because `required` waits for the slowest job (note 14).
- Workers do run local builds and tests, but on the loaded NUC that is 33 min at the median and 27 commands hit the 10-minute tool timeout (note 10). They run everything or guess; there is no "affected checks only" command.
- No round cap: core averages 3.35 CI attempts per ticket in the band; core #1449 (shared component library) went 18 rework rounds and core #1028 16 (02 cause 13).

### F. Trunk, small batches and flags

**Outside.**
- DORA's trunk-based capability: three or fewer active branches, branches that "typically last no more than a few hours", at least one merge to trunk a day, no code freezes, and a build and test that finish in "a few minutes" ([dora.dev](https://dora.dev/capabilities/trunk-based-development/)).
- OpenAI: about 1,500 PRs in five months from 3 growing to 7 engineers, "3.5 PRs per engineer per day", "minimal blocking merge gates", short-lived PRs.
- Devin does best on "clear, upfront requirements and verifiable outcomes that would take a junior engineer 4-8 hrs of work", and "usually performs worse when you keep telling it more after it starts the task". Its merge rate went from 34 % to 67 % in a year ([Cognition](https://cognition.com/blog/devin-annual-performance-review-2025)).
- Flags separate "merged" from "turned on", so unfinished or risky work can merge dark and dependants can build on it. (The DORA page does not mention flags; this is common practice, e.g. [LaunchDarkly](https://launchdarkly.com/blog/elite-performance-with-trunk-based-development/), search summary.)

**Here.**
- Core #1449 (shared component library, root of the launch redesign) is a draft, conflicting, **113-file** PR that has sat in error for 27+ h and blocks 11 tickets (note 18). That is the opposite of a few-hours branch.
- The dependency gate is our substitute for flags: a ticket waits until its blocker *merges*. Of about 960 dependency-held ticket-hours on today's held tickets, the blocker was actually being worked on for about 165 (note 18).
- Incident 9 (the artifact gate that left prod serving no game, 7.1 h) was fixed by putting the gate "behind a flag, default off" after the fact; "a clean revert was impossible because later work builds on it" (note 16). Shipping it dark first would have cost nothing.

### G. A preview per PR, with the agent's proof attached

**Outside.**
- Cursor's cloud agents "start dev servers, open the app in a browser, click through UI flows, and verify their changes work before pushing a PR", and attach video, screenshots and logs. Over 30 % of Cursor's own merged PRs come from them ([Cursor](https://cursor.com/blog/agent-computer-use)). Bugbot's fixes are merged into the base PR over 35 % of the time and its bug resolution rate rose from 52 % to 76–78 % ([Cursor Bugbot](https://cursor.com/blog/bugbot-autofix), search summary).
- OpenAI made the app "bootable per git worktree, so Codex could launch and drive one instance per change", with logs, metrics and traces per worktree.
- Ramp's Inspect "verifies all backend and frontend changes on the remote machine" and went from about 30 % to over half of Ramp's merged PRs (search summary of [InfoQ](https://www.infoq.com/news/2026/01/ramp-coding-agent-platform) and [Modal](https://modal.com/blog/how-ramp-built-a-full-context-background-coding-agent-on-modal)).
- Netlify and Vercel build an immutable deploy with its own URL for every PR; production is a pointer to one of them (search summary of [Netlify](https://www.netlify.com/blog/2021/02/23/terminology-explained-atomic-and-immutable-deploys)).

**Here.**
- A games PR sits 147 min (median, band) between "PR opened" and "ready". Much of that is the proof arriving by a slow road: workers ask the host for app-shell stills, the host loop takes them serially on a 2-minute sleep (host-steps.sh line 234), and the visual gate has held 25 PRs for 336 h (02 cause 9).
- Kevin can play a change only after merge and publish. Round raised → card visible is 45 min at the median and 7.5 h at p90 (02 cause 5).
- Local proof has been wrong for days at a time because it is not the real path: local captures strip the host's CSP (incident 3, RestoreBound dead on phones for 51 h), and Chromium QA was green while iPhone Safari failed (incident 11, 36 h).
- Game publishes have no cap (Kevin, 11-26), so a preview build per PR on the real games host costs nothing scarce.

### H. Promote, watch, roll back automatically

**Outside.**
- Argo Rollouts runs an analysis on a timer (`interval`, `successCondition`, `failureLimit`) during and after a rollout. For blue-green, "if the analysis fails or errors, the rollout aborts and traffic returns to the previous stable" version ([Argo Rollouts](https://argo-rollouts.readthedocs.io/en/stable/features/analysis/)).
- Netlify: deploys are atomic and immutable, and publishing an earlier deploy takes "a few seconds"; Vercel reroutes in about a second (search summary of [Netlify](https://www.netlify.com/blog/2021/07/12/how-to-rollback-a-deploy-in-2-seconds-on-netlify/) and [Vercel](https://vercel.com/docs/instant-rollback)).
- Cursor names the direction: agents that "merge PRs, manage rollouts, and monitor production".
- DORA's 2025 finding (04): AI raises throughput and instability together, so the rollback path is what sets the safe speed.

**Here.**
- No rollback path in `og-publish.sh` or `auto-update.sh` (grep above). Every fix is a roll-forward through the full ticket → PR → CI → merge → deploy path.
- The post-deploy play check exists but nothing acts on it: Dusk Helm's failed 19 times over two days unread (project notes, 11-25); in incident 9 it reported every game broken at 05:14 and "nobody acted for ~75 min"; in incident 5 it had failed five runs in a row "into a file nobody read" (note 16).
- Kevin saw 5 of the 12 breakages first (incidents 1, 2, 4, 5, 11).
- Recovery: median 26 h. 211 of 451 builds never got a play check, and the check logs only failures, so there is no pass record to promote on (02 cause 10).

### I. A contract between the host and each game

**Outside.** Consumer-driven contract testing (Pact): each consumer records what it needs from the provider; the provider's CI replays those records against itself. `can-i-deploy` answers "is this version compatible with what is deployed?" with an exit code, so it can gate a pipeline. "Pending pacts" mean a new consumer expectation cannot break the provider's build until the provider has passed it once ([Pact can-i-deploy](https://docs.pact.io/can_i_deploy), [pending](https://pact.io/pending), search summaries). The point is speed: the provider finds out it broke a consumer in seconds, without building or running the consumer.

**Here.** The host (web shell, games host, `@gm/sdk`, `@ogm/contracts`, iframe bridge) is the provider; each game is a consumer. Host-side breaks in two weeks (note 16):

| # | what broke | broken h | first seen by |
|---|---|---|---|
| 1 | game tiles blank (logo and cover URLs dropped by core PR #1073) | 4.4 | Kevin |
| 2 | every game's entry script 404s, then three more play breaks (same PR, then its fix #1213) | 27+ | Kevin |
| 3 | RestoreBound dead on phones: games host CSP blocks its inline script | 51 | an agent, after 49 h |
| 4 | no game playable on the bare domain: frame-ancestors listed one host only | 4.6+ | Kevin |
| 9 | prod serves no game: artifact gate needs a release no game had (core PR #1473) | 7.1 | play check, unread 75 min |
| 11 | every game "Try again" on iPhone Safari: launches lost `allow-same-origin` (core PR #1475) | 36.4 | Kevin |

That is about 130 broken hours (lower bound) from changes core CI passed. Each is a fact a game could have declared and core CI could have checked in seconds: "my entry script is at this manifest path", "I need same-origin for saves and WebGL textures", "I use an inline script", "I am framed by these origins", "the card API returns logo and cover URLs". The same declared surface also answers "does this core change affect this game?", which is what the bump needs to skip the 57 % of runs that change nothing.

### J. Warm starts

**Outside.** Stripe: devboxes ready "within 10 seconds" from a pre-warmed pool, with repos cloned and Bazel and type-check caches warm. **Here:** dispatch → agent session is 35–59 s (note 17), which is fine. The cold part is after: a re-dispatched workspace can come back without `node_modules` (project notes), and local builds take 33 min per ticket on the loaded NUC (note 10). The lever is the same as B: a shared cache so the first build in a workspace is a restore.

### K. Validation in place of human code review

**Outside.** StrongDM's three-person "software factory" has two rules: "Code must not be written by humans" and "Code must not be reviewed by humans". What replaces review is scenarios: end-to-end user stories kept *outside* the repo like a holdout set, run "thousands of scenarios per hour" against behavioural clones of outside services, and scored as a "satisfaction" fraction, not pass/fail ([Simon Willison](https://simonwillison.net/2026/Feb/7/software-factory/)). OpenAI pushed "almost all review effort towards being handled agent-to-agent"; cleanup PRs "can be reviewed in under a minute and automerged". Stripe keeps a human on every PR. Cognition: humans still check Devin's tests because "code quality is not straightforwardly verifiable". One reading that fits all four: a factory can run as much autonomy as its checks can verify.

**Here.** Green → merged is already 0–2 min with no human (ledger). So the limit on our autonomy is not review; it is that the checks did not catch 12 breakages in two weeks. Holdout scenarios per game (boot as owner on a phone profile, play to first input, save and restore) that workers cannot see or edit are the missing sensor. They are also what the promote step in H needs.

## The ten practices that fit a two-machine self-hosted fleet

Ordered by minutes removed from the median ticket, then by tail. "Saving" is an estimate unless marked measured. Per-week figures use the window's rates: about 134 core tickets and 85 games tickets merged a week, about 164 worker games PRs a week.

| # | practice | what to build here | owner layer | saving (estimate) |
|---|---|---|---|---|
| 1 | **Local pre-push gate, then at most two CI rounds** (Stripe, Factory) | One command, `gm check --affected`, that runs format, lint, typecheck and unit tests for changed packages and their dependents (`pnpm --filter "...[origin/main]"`), target under 3 min. aiur runs it as a deterministic step before every push, feeds failures back with the fix hint, and after two red CI rounds raises the ticket instead of looping | aiur (the step and the cap), core (the command) | 45 % of tickets × about 40 of the 30–144 min lost ≈ **18 min per core ticket**, ≈ 40 ticket-h a week; plus the 16- and 18-round outliers end at 2 |
| 2 | **Affected-only CI with shards, retries and a fail-fast first job** (pnpm filters, Playwright, GitHub's flaky system) | Core `ci.yml`: derive the test set from the package graph, not the hand list; shard the two browser suites; `retries: 2` with a JSON report; lint and format as their own required-first job; a quarantine list fed by the flaky record, with a ticket per quarantined test | core | run 29 → 10–12 min and ready → green 53 → 20–25 min (note 14's estimate): **about 30 min per core ticket**, ≈ 65 ticket-h a week, plus ≈ 45 h a week of flake waits |
| 3 | **Deploy on the merge event, not on a 30-minute timer; rebuild only what changed** | A merge writes a marker (or a systemd path unit watches the main ref); the stack build restores unchanged packages from a local content-hash cache. The Netlify cap (once an hour) still applies to the web app only; services and games host are not capped | executor-host now, aiur later | merged → live 46–49 → about 10–15 min: **about 30 min per core ticket**, ≈ 65 ticket-h a week |
| 4 | **One merge lane per game, publish outside the lane, and a fast lane for fixes** (Uber conflict analyzer, Mergify scopes, Aviator affected targets, Shopify emergency) | Lock per game, not per repo. A PR's scope is the games it touches; shared-file PRs take every lane. Publishing happens after the lock is released. A `fix` or P0 label goes to the front. Batches stay small (≤ 4) and bisect by game first | aiur (a merge queue is fleet management; Kevin 11-29: no more one-off executor scripts), executor-host until then | games ready → CI start 28 → about 8 min at the median; the tail is the prize: about 0.67 × 559 PR-h of lock waits in 6 days ≈ **400 PR-h a week** (upper bound; waits overlap) |
| 5 | **Content-hash the core bump; skip it when nothing a game ships changed** (Bazel/Turborepo input hashing) | Make `pnpm pack` output deterministic, hash each vendored tarball, bump only games whose runtime closure changed, and move the `gm` CLI closure out of the game pin (workers already use the host `gm` through the shim) | core (deterministic pack, split pin), executor-host (the skip) | 57 % of 8 bumps a day gone: ≈ 0.57 × 103 h ≈ **27 h of lock time a week**, about 185 game-suite runs and as many republishes a week |
| 6 | **A host ↔ game contract checked in core CI** (Pact, can-i-deploy) | Each game commits a small contract file (entry and manifest paths, sandbox and CSP needs, bridge handshake, API fields it reads). Core CI replays every live game's contract against the host in a real framed page, seconds per game. The deploy step runs the same check as `can-i-deploy` before restarting services | core | incidents 1, 2, 3, 4, 9, 11: **about 130 broken hours in two weeks** caught before merge, and the review rounds that died on them |
| 7 | **Promote, watch, roll back** (Argo post-promotion analysis, Netlify/Vercel atomic deploys) | Keep the last good build per game and the last good stack build. After each publish or stack restart run the real-path check (owner, phone profile, through the real host); pass → mark good; fail twice → repoint to last good, write one P0 ticket with the failing step, and let the fix come through the fast lane | core (release pointer in the games host and API), executor-host (stack) | recovery 26 h median → under 30 min: **about 290 broken hours in two weeks** (all 12 incidents, lower bound); removes "Kevin found it first" (5 of 12) |
| 8 | **Preview build per PR with the agent's own proof** (Cursor, OpenAI per-worktree boot, Netlify previews) | On "PR ready", publish the PR's build to a preview slot on the real games host and attach the play link, a short clip and the console log to the PR and to Kevin's card. The worker makes its own stills from that preview, so no host round trip and no visual-gate wait | core (preview slot, capture), aiur (card on preview ready) | PR opened → ready 147 min median on games is mostly this loop: **about 60–90 min per games ticket**; round → card visible 45 → about 5 min; 336 h of visual-gate holds |
| 9 | **Merge dark behind flags; keep branches to hours** (DORA trunk-based, OpenAI short-lived PRs, Devin's 4–8 h task size) | Risky host changes ship off by default and turn on per game under practice 7. A ticket whose PR passes about 40 files or 8 h is split by the planner. Dependants build on a flagged, merged base instead of waiting for a "done" blocker | core (flag helper), aiur (size alert, dependency on merge of the flagged slice) | of about 960 dependency-held ticket-h on today's held set, about 800 were on a blocker nobody was working (note 18); incident 9's 7.1 h |
| 10 | **Holdout scenarios per game as the merge and promote sensor** (StrongDM, OpenAI agent-to-agent review) | A small scenario set per game, stored where workers cannot edit it, run on the preview (8) and after promote (7), scored as passed/total and recorded for *passes* too | core (runner, store), open-games (each game's scenarios) | makes 7 and 8 trustworthy; fixes "211 of 451 builds never checked" and "no pass record" (02 cause 10) |

Two notes on fit:

- **GitHub's own merge queue would do part of 4 for core at no build cost**, but only if the repo is owned by an organization (public repos qualify on the free plan, per GitHub's docs as summarized by search). Core's workflow already has the `merge_group` trigger. Moving the repo is an account decision for Kevin, and a rename has broken the daemon's tracker writes before (project notes), so it is listed here as an option, not a recommendation.
- **Nothing here needs more hardware.** Practices 1, 2, 5 and the cache in 3 cut load on the NUC (fewer full builds and suites), which also helps the 33 min of slow local commands per ticket.

## Target timeline (estimate)

Median core ticket today against the same ticket with practices 1–3 and 7 in place. Slot wait is another note's subject (note 18) and is left as is.

| stage | today (min) | target (min) | from |
|---|---|---|---|
| released → worker starts | 67 | 67 | unchanged here |
| worker starts → first PR | 102 | about 85 | shared cache, affected-only local checks (33 min of local commands → about 15) |
| ready → green | 53 | about 15 | one run of 10–12 min instead of two of 29 |
| green → merged | 2 | 2 | |
| merged → live | 49 | about 12 | event trigger, incremental build |
| live → verified | not measured | about 5 | promote check, pass recorded |
| **filed → verified on prod** | **about 275 + verify** | **about 185** | |

With the slot wait fixed by the queue work in note 18, the same ticket is about **2 h**. For a games ticket the gain is mostly in "PR opened → ready" and "ready → CI start" (practices 4 and 8): about 290 → about 150 min filed → merged (estimate). None of these targets has been tested here; each should be checked against an equal window after the change, as 04 item 7 says.

## What I could not establish

- **No outside source gives a full ask → verified-on-prod time for an agent fleet.** Stripe, OpenAI, Cursor and Ramp publish volume (PRs a week, share of merged PRs) and mechanisms, not stage clocks. The only stage numbers found are Uber's p95 queue waits (10–19 min) and, from 04, "57.7 % of merged agent PRs merge within 6 minutes".
- **The DORA 2024 tier table** was read from secondary summaries; the PDF would not load. One secondary source lists different thresholds.
- **GitHub's flaky-test mechanics** come from Trunk's write-up, which does not say whether a flaky failure still fails the build. GitHub's post would not load.
- **GitHub merge queue settings and availability** come from search summaries of the docs, not the cloud docs page itself. Check before acting on the "move to an org" option.
- **Savings are estimates.** They take a measured wait from a sibling note and assume the outside mechanism removes most of it. Overlaps are not netted out: practices 1 and 2 both cut red first runs, and 4 and 5 both cut lock time.
- **The contract-test claim is a judgment.** I read the six host-side incidents in note 16 and judged each to be a declarable fact; I did not write the checks or prove they would have failed on the breaking commits.
- **Whether per-game previews fit the games host today** (routing, storage, the release gate) was not checked in code.
- **Predictive test selection, remote build execution, Bors, Launchable, OpenHands, Sweep and Codex cloud** have no usable published numbers in what I found, or do not fit a two-machine fleet; they are left out of the ten on purpose.
- **Core "live → verified"** has no timestamps (02), so the first row of any before/after comparison for practice 7 has to be built first.

## Verification

2026-11-29, adversarial pass by a second reader. Read-only. Re-derived from `../data/ledger-*.csv`, `../notes/02c-core-runs.csv`, `../notes/02b-core-prs.csv`, `../notes/02b-pr-stages.csv`, `executor/auto-update.log`, the executor scripts, `~/.cache/ogm-cycle-time/15/` (`stage-a-decomp.csv`, `bump-affected.csv`), core `origin/main` (27ce5f4cc), aiur `origin/main` in `~/github/aiur` (c3ea974a9, an older checkout than the running build), the API database opened read-only (counts only), and the verification sections that other readers have since added to notes 10, 14, 15, 16 and 18. GitHub calls: 3 (PR #1509, issues #1449 and #1619). No builds, tests or browsers were run.

Verdicts: **confirmed** (numbers and cause hold), **corrected** (the wait is real; the number, cause or fix is not as written), **refuted**, **unverifiable**.

What holds for the whole note:

- **The ledger arithmetic reproduces.** Median band (merged 3–7 h after filing): 65 core and 44 games tickets; every stage median in the table matches to the minute (p75s differ by 1–14 min from a different percentile rule). CI attempts 3.35 mean / 2 median (core band), rework rounds 2.23 / 1 (games band), 14 % / 30 % and 9 % / 24 % merged within 1 h / 2 h.
- **The band is a biased sample.** Picking tickets by a 3–7 h total selects tickets that waited somewhere. Over all 287 core tickets merged in the window, ready → green is a median **34 min** (n = 260), not 53, and released → worker starts is 17 min, not 67. Per-ticket savings built on band medians are high for the typical ticket.
- **Stage medians do not add up to the total.** The core band's stage medians sum to about 225 min against a 287 min median filed → merged. The "Target timeline" subtracts stage medians from a sum of stage medians; treat its 185 min as a rough guide.
- **Every code line cited exists and says what is claimed:** `ci.yml` lines 8, 16, 103–109, 140; `auto-update.sh` line 119; `og-batch.sh` lines 25 and 145; `host-steps.sh` line 234; no `retries` in `apps/web/playwright.config.ts`; no cache, shard, turbo or nx on main.
- **Savings overlap and several fixes are partly built.** Findings 4 and 5 claim the same lock hours; 6, 7 and 11 claim the same incidents; 1 and 2 the same red runs. A rollback route, a preview command, a main watch and a pre-merge check hook already exist and are unused or switched off (details below).

| # | Finding | Verdict | What changes |
|---|---|---|---|
| 1 | No fast local check before push; no cap on CI rounds | **corrected** | Red-first rate is 33 % over all branches, not 45 %. The two outliers are review rounds, not CI rounds. A round cap saves little. "Under 3 min" is not credible on the NUC as specified. |
| 2 | Core CI runs every package, serially, no flake retries | **corrected** | Config facts confirmed. Typical ticket 34 min, not 53; one run, not two. Flake cost is about 24 h a week, not 45. Affected-only by package graph would skip tests that a web change can break. Part of the retry logic is already in aiur. |
| 3 | Deploy on a 30-minute timer, rebuilds everything | **corrected** | The wait is real (29 min median to be noticed). The loop body, not the sleep, is most of it. The rebuild is 9 min, not 19, and is already incremental. Web changes (43 % of PRs) are bound by the Netlify cap: 74 min median. |
| 4 | One merge lock; no lane per game; no fast lane | **corrected** | Lock facts confirmed. 56 % of the 559 PR-hours sit on 13 PRs held by the visual gate. A lane per game removes about 12 PR-h of the ungated wait; the rest is bumps, which would still take every lane. About 180 PR-h in 6.4 days at most, not 400 a week. |
| 5 | Core bump retests and republishes for nothing 57 % of the time | **corrected** | Counts reproduce (72 of 120). Three of four games run the vendored `gm` in their build, so the 39 "CLI only" bumps are not no-ops. Provably skippable: 27–31 %. |
| 6 | No contract between host and games | **corrected** | 130 h sum is right. Guards for four of the six incidents (87 h) merged on 11-23/24. One incident was a prod env value no CI sees; one needs WebKit, not a contract. New saving about 40 h per two weeks, estimate. |
| 7 | No rollback; recovery takes a day | **corrected** | A per-game rollback route has been in the API since 11-01 and has never been called; three of four games have no release to roll back to. About 100 of the 290 h are pipeline breaks a rollback cannot fix. The check that would trigger it is noisy. |
| 8 | Proof arrives by a slow host round trip; no preview before merge | **corrected** | `gm preview` and a preview route on the games host exist since 11-12. The 147 min is driven by rework rounds, not stills. The 336 h visual-gate hold waits on the Executor's look, which a preview does not remove. |
| 9 | Large PRs and merge-gated dependencies stand in for flags | **corrected** (saving unverifiable) | Core #1449 facts confirmed. It is stuck for missing inputs, not size. Flags would not have released its 11 dependents. The 800 h is not supported. |
| 10 | Main never proven green | **corrected** | 61 h and 53 % confirmed (note 14's verification). aiur already ships a main watch and pre-merge checks; both are off or unused here. Count merges into a red main, not hours. |
| 11 | Nothing the workers cannot edit decides whether a build is good | **corrected** (saving unverifiable) | The measured failures are checks on a stand-in path and red results nobody read, not edited checks. One case of a stubbed check exists. The real-path check is already filed and in review. |

### 1. Local pre-push gate and CI round cap: corrected

- **Reproduced:** 10 of 22 in note 10's table; core band CI attempts 3.35 / 2; core #1449 (shared component library) 18 rework rounds and core #1028 (style-matched vegetation) 16, from the ledger's `rework_rounds`.
- **Rate over the whole window is lower.** From `02c-core-runs.csv`: 391 PR branches, first finished `ci` run red on 128 of 387 (**33 %**). Median runs per branch is **1**, mean 2.17 (170 of 847 runs are cancellations by a newer push, which the ledger's `ci_attempts` counts).
- **Share a local gate would catch:** note 10's verification fetched the failing jobs: 5 clearly cheap reds and 1 mixed of the 10; the rest were a red main, a flake and a real layout defect. So about 0.33 × 0.55 × 86 min ≈ **16 min per core ticket** (estimate). The claimed 18 min survives, by a different route.
- **The outliers are not CI loops.** Core #1028 has one `agent:ci-red` label in its life; its 16 rounds are review and rework rounds. Core #1449 has 9, and aiur stopped it after three no-change turns because it lacked inputs (note 18's verification). A two-round cap does not "end" either.
- **The cap saves little.** 21 of 391 branches had three or more red runs; red runs past the second total 41 in two weeks, about 14 h of CI (at the 20.5 min red-run median). Not built in aiur: no CI-round limit exists in `~/github/aiur` `src/lib` (grep), only `max_turns` and the no-op turn bound.
- **Partly built:** a prettier pre-commit hook has been installed in worker workspaces since 11-21 (`.githooks/pre-commit`, root `prepare` script); prettier reds fell from 5 of 14 to 1 of 16 sampled (note 14's verification). aiur has a pre-push hook slot but uses it only for its attribution guard (`workspace/attribution_guard.ex`). `merge_policy.local_tests: partial` is a prompt instruction, not a deterministic step.
- **"Under 3 min" is doubtful.** `pnpm --filter "...[origin/main]"` on a change to `packages/contracts` or `packages/sdk` selects most of the workspace. A whole-workspace typecheck takes 2.9 min on a GitHub runner and about 10 min on the loaded NUC (note 10, F4); one changed-package unit suite (`gm-cli`) takes 7.4 min on a runner. The cheap content checks (skill line cap, codegen freshness) sit inside unit suites today. The gate meets its target only if those are pulled out and it runs off the NUC or from a warm cache.
- **Missed inside this finding:** first commit → PR opened is a median 29 min (note 10). A draft PR at the first commit starts CI that much earlier at no cost.

### 2. Core CI: corrected

- **Confirmed:** all config facts; ready → green 53 min in the band (n = 62).
- **Typical ticket:** 34 min over the window (n = 260); 28 min for tickets with no red label (n = 206); 88 min for tickets with one (n = 54). "Two runs of 29 min" describes the band's mean, not the median ticket: the median non-cancelled PR run is 24.2 min and 151 of 451 green runs took under 21 min because the browser job was skipped (note 14's verification).
- **Saving:** 16 min for a one-run ticket to 35 min at the mean (note 14's verification), not a flat 30. Fleet-wide about 62 h a week if every run is capped at 12 min (estimate).
- **Flakes:** 02 cause 14 says 43 runs and about 47 h **in two weeks**. That is about 24 h a week. The note's "plus about 45 h a week" doubles it. The proven floor is 6 % of non-cancelled PR runs; 13 % is the upper reading.
- **Affected-only is unsafe as written.** `packages/gm-verify` builds `apps/web` in its browser pre-test without declaring the dependency, so a graph-based filter would skip capture tests that a web change can break. Declare that edge first. The path filter also over-runs because it diffs against the tip of main, not the merge base (3 of 16 sampled PRs).
- **Partly built:** aiur reruns failed jobs once when every failing test is a known flake or outside the diff (`events/github_ci_poller/recovery.ex`, `agent.ci_recovery_enabled` default true, not overridden in `.aiur/config`). Playwright `retries` covers only `apps/web`; the vitest browser suites need their own `retry`.
- **Root cause, added:** the serial flag is a deliberate stability change of 11-19 (commit 46c1e04c6); the run median stepped from 15.7 to 24.1 min that day. Shards must be separate runners, not packages side by side again.
- **Side effect:** `retries: 2` triples the time a truly failing test takes to report. The required check already reports 10–24 min after a cheap failure. Pair retries with fail-fast.

### 3. Deploy loop: corrected

Re-derived from `auto-update.log` joined to `02b-core-prs.csv` (399 core PRs with a services time, 11-15 on):

| stage | median | p75 | p90 | total h |
|---|---|---|---|---|
| merged → loop notices | 29 | 46 | 73 | 243 |
| notice → services restarted | 9 | 16 | 25 | 77 |
| merged → services on (all) | 40 | 60 | 90 | 320 |
| merged → web deployed (172 web PRs) | 74 | 123 | 218 | 359 |

- **42 and 19 min are the 22-ticket sample; the population is 29 and 9.**
- **The sleep is not the main cause.** Gaps between consecutive detects: median 79 min, p90 190 (196 detects). The loop runs the aiur build (37–93 min when it runs), the stack build, the Netlify deploy with its checks (about 10 min) and the core bump (median 18 min, waits on a lock) in series, then sleeps. A shorter sleep alone leaves most of the wait. The stack update needs its own unit.
- **"Rebuilds everything, no cache" is overstated.** Install is about 15 s and 33 package builds are `tsc -b`, already incremental (note 10's verification). A content cache saves 3–6 min at the median.
- **The target of 10–15 min holds only for service changes.** 172 of 400 core PRs (43 %) touch the web app, and "live" for them is the Netlify deploy: capped at one an hour and none 23:00–05:00 Pacific by Kevin's rule. An event trigger cannot beat the cap. Their floor is the cap, failed deploys (8 since 11-20, retried only on the next loop pass) and the deploy's own 10 min.
- **Saving:** about 30 min for a service-only change (40 → about 10). For web changes it is unverifiable without a decision on the cap.
- **Costs not stated:** a deploy per merge means about 29 service restarts a day instead of about 14. Each restart takes the API down for about a minute (`og-publish.sh` already retries on `ECONNREFUSED` for this reason), and `auto-update.sh` logs "services on" even when a service is down (api DOWN 25 times since 11-20). Debounce, or restart only services whose output changed.
- **Not counted in "live":** a core change a game needs reaches Open-Games through the bump a median 3.0 h after merge (note 16's verification) or 231 min (note 10's). For SDK and host changes that is the real merged → live.

### 4. Merge lock, lanes and fast lane: corrected

- **Confirmed:** one `.og-merge.lock` for batch, bump and publish (`og-batch.sh` 25, 145; `og-merge.sh` 6); batches sorted oldest PR first, no priority (`host-steps.sh` 75); bisect in halves by list order; batch 20261123T085445Z: 12 PRs, 7 CI sets, 5 red, 180 min, 1 merged. Ledger: ready → CI start 28 min median, p75 80, p90 2.9 h in the band and 7.6 h over the window.
- **The 559 PR-hours reproduce, and 314 of them sit on 13 PRs held by the visual gate** (flag in `stage-a-decomp.csv`; the Blobs goo-motion PR #314 alone is 111 h). Those PRs were waiting for the Executor's look; a bump overlapping the wait is coincidence. Note 15's verification, using the gate keys in `host-steps.done`, puts it higher: 33 PRs, 440 PR-h.
- **Ungated PRs (97, 245 PR-h in 6.4 days):** bump 167 h (68 %), another game's run 12 h (5 %), own game's run 15 h, lock free 50 h. So:
  - A lane per game removes the 12 h. The note's own rule says shared-file PRs take every lane, and the bump is a shared-file PR, so the 167 h stays unless the bump is skipped (finding 5) or publishes outside the lock.
  - Upper bound for lanes + bump out of the way: 179 PR-h in 6.4 days, about **195 PR-h a week**, not 400. Note 15's stricter count gives 71 h under a bump for 77 ungated PRs.
  - Counterfactual median wait (own game's run plus the lock-free residue): **11 min**, close to the claimed 8.
- **Why bumps hold so long:** half of each bump's hold is publishing four games (50.3 h merged → end), and 124 of 271 bump publish attempts failed and were retried with a 120 s sleep inside the lock (02b). The bump also blocks on the lock while the batch launcher only polls it, so a waiting bump always wins (note 15's verification).
- **"30 → 185 min after batching" includes the 11-28/29 publish outage.** For batch-era PRs merged before 11-28 I get a median of about 114 min ready → all published (n = 84). Slower than single merges, but not six times.
- **Publish outside the lock** frees the lock, not the CPU: CI and publish would run together on a CPU-bound host (the four-game suite took 9.4 and 27 min on the same day). Reusing the tested build is the part that saves wall time.
- **Partly built:** the batch already merges green sets of different games together (`og-batch.sh` 111–117). Not built: priority order, per-game locks, bisect by game.

### 5. No-op core bumps: corrected

- **Confirmed:** 120 pin moves; 30 touch no vendored package, 3 only tests or docs, 39 only the `gm` CLI closure, 48 a game runtime package. 27 h a week is 0.57 × 103 h × 7/15.
- **The 39 "CLI only" bumps are not no-ops.** Blobs, Dusk Helm and Goblin Cellar run the vendored CLI in `prebuild` (`pnpm gm build assets`, `pnpm exec gm build assets --tier mobile,desktop`). The worker shim swaps `gm` only in worker workspaces; merge CI and the publish worktree use the vendored one. A CLI change can change shipped assets.
- **Provably skippable today: 33 of 120 by path (27 %)**, or 38 of 121 by the tarball hashes recorded in `vendor/core.json` (31 %, note 15's verification). The researcher's caveat of 11 lockfile changes is 2 inside the 72; the other 9 are runtime bumps.
- **"Tarballs repacked with new bytes on every run" is out of date.** 12 of 15 packages already pack to the same bytes; `sdk`, `gm-cli` and `gm-verify` do not (note 15's verification). The fix is three reproducible builds plus a hash compare, not new packing.
- **Saving at 27–31 %:** about 14 h of lock time a week against the 103 h upper bound, about 65 game-suite runs a week in merge CI and as many in publish. The claimed 185 runs does not reproduce even at 57 % (0.57 × 55 bumps × 4 games ≈ 127).
- **Moving the CLI out of the pin** needs the games' `prebuild` to stop calling the vendored CLI first, in CI and publish as well as in workspaces.

### 6. Host ↔ game contract: corrected

- **Confirmed:** 4.4 + 27 + 51 + 4.6 + 7.1 + 36.4 = 130.5 h; Kevin first on incidents 1, 2, 4, 11; core PRs #1073 (content-addressed display images), #1473 (protect unpublished artifacts, fixed by #1511) and #1475 (opaque frames) exist on main with those dates.
- **Guards for four of the six already merged:** prod CSP in local serving and publish (core PR #1292, 11-23), app domains and frame-ancestors kept in sync (core PR #1302, 11-24), plus the play check and cards check (note 16's verification). That is 87 of the 130 h.
- **Two would not be caught by a contract in core CI:** incident 4 was a value in the prod host's environment, which CI never sees (the deploy-time half of the fix would); incident 11 fails only in WebKit, and core CI installs Chromium only.
- **New saving:** incident 11 (36 h or more, still open) and incident 9 (7.1 h): about **40 h per two weeks**, estimate, and only if a red result is acted on. The play check was red for 20 h on 11-28 with nobody acting.
- Not built: no per-game contract file. The idea stands as the place to record what each game needs; the number does not.

### 7. Rollback and acting on the play check: corrected

- **Confirmed:** 12 incidents, sum 289.5 h, median 26 h; no rollback in `og-publish.sh`, `auto-update.sh`, `og-batch.sh` or `og-merge.sh` (grep).
- **"Builds are replaced, not promoted" is wrong at the API.** Core has a published-release pointer per game and a rollback action: `POST /api/v1/games/:gameId/rollback` and `/rollback-preview` (`services/api/src/releases/routes.ts`, `service.ts` `rollback()`, added 11-01 and 11-03). The database shows it has never been used: zero rows of kind `rollback`. Only Goblin Cellar has releases (12, all since 11-29); Blobs, Dusk Helm and RestoreBound have no published release, so there is nothing to point back to. The missing parts are releases for private games, a caller, and a stack-level rollback.
- **The existing rollback is not seconds.** It re-runs the rights check, writes a restore commit and a release tag, and can be refused by the same gate that is refusing RestoreBound today.
- **290 h is not what a rollback recovers.** Incidents 7, 8, 10 and 12 (about 100 h) are pipeline breaks: nothing bad was live, so there is nothing to roll back. Incidents 3, 4 and 5 (63 h) had no last good state (broken since first import, an env value, a timeout that never suited a real phone). Incident 6 is 24–31 h of failing-live time, not 54. What remains is incidents 1, 2, 9, 11 and part of 6: about **100–110 h**, and only where a check sees the break (incident 2 predates the play check; incident 11 needs WebKit).
- **Auto-rollback on two fails is risky with today's check.** Dusk Helm failed 24 of 61 per-publish plays and Blobs 9 of 42, part of it "bridge error" at host load 56–97; the cards check was red for a day on a wrong list. Rolling back on that signal would revert good builds and block fixes. The check needs a retry on a quiet host and a pass record first.
- **Stack rollback is larger than "keep the previous build":** two database migrations shipped between the 11-28 deploys (note 16's verification).
- "Under 30 min" is the outside norm, untested here: unverifiable.

### 8. Preview per PR: corrected

- **Confirmed:** games band PR opened → ready 147 min (p75 190); `host-steps.sh` 234.
- **The preview slot exists.** `gm preview` ("build the current workspace for creator review without publishing", `packages/gm-cli/src/commands/preview/index.ts`, added 11-12) uploads a workspace build; the games host serves previews under `/p/` and builds by id (`services/games-host/src/server.ts`). The worker prompt names `gm preview --ticket <number>`. I did not measure how often it succeeds or reaches Kevin's card: the database holds no preview verdicts.
- **147 min is rework rounds, not stills.** Band tickets with 0 or 1 rework rounds: PR opened → ready 31 and 29 min (n = 25). With 2 or more: 184 min (n = 19). "Ready" in the ledger is the last commit, so review rounds land in this stage. Note 11 finds host stills at 0 min for the median ticket, with three tickets carrying all of it, and 20–25 min per stills round.
- **The 336 h visual-gate hold is the Executor's look.** `host-steps.sh` lines 59–61 hold a visual PR until the Executor writes `judged:<pr>@<sha>`; nothing wakes on it but an inbox line. A preview link does not release it. A timeout or a default does.
- **Saving:** 20–25 min per stills round on tickets that use them, plus the capture time that blocks the host loop (93 h in ten days, note 11). The 60–90 min per ticket and the 336 h are not supported.

### 9. Flags and small batches: corrected, saving unverifiable

- **Confirmed (1 call each):** core #1449 is open in `agent:error`, last touched 11-28 15:23Z; its PR #1509 is a draft, conflicting, 113 files, +5,826 lines, last pushed 11-28 14:22Z. Incident 9's quote is in the 11-28 05:00 meta log.
- **Cause corrected (note 18's verification):** the worker handed back because approved landscape references for 22 screens and Executor-owned CI provisioning were missing; aiur refused the hand-back four times and stopped it. Size made it slow; missing inputs stopped it.
- **Flags would not have released the 11 dependents:** nothing of the blocker has merged, flagged or not, and a games ticket cannot build on an unmerged core branch. Several dependents have other open blockers. Two of the cited waits (Demo flag, core #1528; Player-only audit, core #1533) were dependency edges added after dispatch that turned out not to be needed.
- The 960 / 165 split describes tickets still held at 19:08Z (survivors), not all dependency holds. The 800 h is not a saving any listed fix produces. Incident 9's 7.1 h is fair for "ship risky host changes off by default".

### 10. Main never proven green: corrected

- **Confirmed** by note 14's verification: 400 push runs, 156 green, 32 red, 211 cancelled; 22 red episodes, 61.1 h. `ci.yml` 8 and 16 as cited.
- **Hours overstate it:** the 15.3 h episode had one merge inside it. Count merges into a red main.
- **Partly built and off:** aiur ships `merge_policy.main_watch` (reruns flakes and cancelled runs on main, can dispatch a fixer); on the core daemon it is off. `merge_policy.premerge_checks` ("commands to run on the merge result before merging") exists in the schema and is unset; OGM merges with `gh pr merge` because `aiur pr merge` fails here. The first step is config and a token, not a new queue.
- "Stop cancelling main runs" is a per-commit concurrency key; not built.
- The claim about GitHub's merge queue and organization ownership rests on a search summary, as the note says: unverifiable here.

### 11. Holdout checks: corrected, saving unverifiable

- **Confirmed:** green → merged 0–2 min; Chromium green while iPhone failed.
- **Cause as measured is different.** Core's merge checks run on GitHub runners and games' on the host loop, not in the worker's hands. The 12 incidents show checks on a stand-in path (Chromium, QA account, published route) and red results nobody read, not checks edited to pass. One case supports the holdout idea: the publish test stubs the game boot check (commit fdeaef0f4).
- **Already in flight:** core #1619 (real-path health check: WebKit iPhone, owner and Player roles, every deploy and hourly) was filed 17:23Z today and is in human-review. A pre-merge boot gate exists and has never run because it looks for `gm` in the wrong folder (0 of 725 logs; a one-line fix, note 16's verification).

### Waits this lens missed

1. **The Executor's look at visual PRs.** 13–33 PRs and 314–440 PR-hours in six days, the largest games ready → CI start wait. No outside practice in the note addresses a judgment gate with no timeout.
2. **Released → worker starts is the largest stage of the core fast path (67 min in the band) and the note leaves it "unchanged".** Note 10's verification: the limits were provider quota and aiur's own load gate, then the hand-set cap. Warm starts do not touch it; host load and provider capacity do.
3. **Rounds, not minutes per round.** Games tickets with 2+ rework rounds take 184 min PR → ready against 30; each extra round costs about 5.5 h (02 cause 5). None of the ten practices targets first-pass yield (spec quality, Kevin's image attached, look approved before the engine).
4. **Pushes that cancel the worker's own CI run.** 170 of 847 PR runs, a median 12.3 min in, 37 h in two weeks (note 14's verification). A push-once rule or CI on ready-for-review removes most.
5. **Red results wait for the slowest job** (10–24 min after a cheap failure) and then for a fresh dispatch (10–89 min in note 10's sample).
6. **CI wake turns hold worker slots** (41 turns over 22 tickets, median 14 min each; core's rewake timer is 5 min against a 25-min CI).
7. **Core change → pinned in the games: median 3 h or more.** The note's "merged → live 49 min" stops at the stack.
8. **The aiur build runs inside the deploy loop** and blocks core deploys 37–93 min, up to four times a day.
9. **Publish failures:** 225 of 633 logged attempts failed (36 %), with 120 s sleeps and close-check waits inside the merge lock; a failed web deploy retries only on the next loop pass; a deferred Netlify deploy can be skipped while the cap is open (note 20).
10. **Before filing and after merging.** Ask → filed is unmeasured; 118 open tickets never got an agent label; core filed → released is 106 min at p90 over the window (0 in the band, which hides it). After merge, finished tickets kept taking turns (02 cause 1). The note's table starts at "filed" and ends at "verified".
11. **"Live" is not proof.** "services on" is logged even when a service did not come back; the play check runs only after a services deploy (median gap 2.1 h, gaps up to 26 h), not hourly.
12. **Worker `gh` calls blocked by the shared GitHub budget** (note 10, F8).

### Could not verify

- How often `gm preview` runs and succeeds in worker sessions (a scan of the session files timed out; not retried, to spare the host).
- Whether a WebKit profile on Linux would have caught incident 11 before merge (not run).
- Whether core's package graph has other undeclared build edges besides `gm-verify` → `apps/web`.
- The outside sources themselves (Stripe, Uber, GitHub, DORA figures): not re-fetched.
- Every "target" time. None has been tested here.
