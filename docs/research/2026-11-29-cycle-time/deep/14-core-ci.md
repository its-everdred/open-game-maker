# 14. Core CI anatomy (its-everdred/open-game-maker)

2026-11-29. Read-only. Builds on [notes/02c-ci.md](../notes/02c-ci.md) (run-level numbers) and `data/ledger-core.csv`; this note opens the run up: jobs, steps, packages, specs, and what a PR actually needs to run.

## Short version

- A core ticket on the median path (filed → merged 3–7 h, 65 tickets) spends **53 min from PR ready to green** (p90 163 min), in about two CI runs. That is ~18 % of the 4.6 h median. A green run now takes **29 min** (15.7 min two weeks ago).
- The 29 min is not install, cache or queueing. Install is **7 s**, queue is **5 s**. It is two serial test lists: the `browser tests` job (24 min median, 33 max) and the `workspace` job (18 min, of which unit tests 12.8).
- Inside those, **three packages are almost all of it**: apps/web (e2e 9–13 min, unit 2.3), packages/gm-cli (browser 9.3 min, unit 7.4), services/api (unit 3.8). **Four gm-cli browser tests take 8.4 min** on their own.
- Nothing runs in parallel that could: browser packages run one at a time (`--workspace-concurrency=1`), unit packages effectively one at a time, Playwright on 2 workers, no shards.
- A PR does not run only what it touches. Unit tests, typecheck, lint and build always run for all 52 packages. Only the browser job has a path filter, and the filter is wrong both ways: it skipped a package's own browser tests on **58 of 403 merges**, and it runs gm-cli's 9-minute browser suite on web-only PRs (86 merges).
- **Playwright has no retries.** About 13 % of full runs fail on a flake (estimate), each costing a 25-min run, a median 15 min until the next push (p90 3.6 h), another run, and a worker turn.
- A red result is slow: `required` reports only when the slowest job ends. A prettier failure found at minute 1.1 was reported at minute 26–29 when the browser job ran.
- Main: 32 red runs, 22 red episodes, 61 h red in two weeks; 53 % of main runs cancelled. PRs fail no more often while main is red (27 % vs 34 %), so main reds are mostly flakes, not real breakage.
- **Sharding plus retries plus a fast-fail lint job would take the run from ~29 to ~10–12 min and the ready → green stage from ~53 to ~20–25 min per ticket (estimate).**

## Method and sources

- **Workflow and config** read from `origin/main` at d4313f68f (2026-11-29 18:04Z) with `git show`: `.github/workflows/ci.yml`, `ci-python.yml`, root `package.json`, `pnpm-workspace.yaml`, every package's `package.json` scripts, the Playwright and vitest configs.
- **[R] run list:** the cached `notes/02c-core-runs.csv` (2,494 runs, 11-15 → 11-29 18:25Z). No new run-list calls.
- **[J] jobs and steps:** `gh api repos/its-everdred/open-game-maker/actions/runs/<id>/jobs` for a stratified random sample (seed 14) of 68 `ci` runs: 24 green PR runs (first attempt), 30 red PR runs, 6 green main runs, 8 red main runs. 68 calls.
- **[L] logs:** `gh api .../actions/jobs/<id>/logs` for 59 jobs: every sampled failing test job (browser or workspace) and the browser + workspace jobs of 6 green PR runs. 59 calls. Total GitHub calls: 127.
- **[G] merges:** `git log --first-parent origin/main` since 11-15 (403 merges) with `git diff --name-only <c>^1 <c>`, mapped to workspace packages and their reverse-dependency closure from the `package.json` graph. Local git only.
- **[D] ledger:** `data/ledger-core.csv`, tickets filed from 11-15 with a merge (287).
- Raw files: `~/.cache/ogm-cycle-time/ci14/` (`sel.json`, `jobs/`, `logs/`, `failrows.json`, `merges.json`). Arithmetic in `python3`.

## 1. What the workflow does

`ci.yml` runs on `pull_request`, `push` to main and `merge_group`. Concurrency group `ci-<pr number or ref>`, `cancel-in-progress: true`. Jobs:

| job | needs | what it runs | filter |
|---|---|---|---|
| detect changes | | diff of base..head against a hand-written `browser_paths` list and `ops/voice-paths` | |
| workspace | changes | install, lint (all), prettier, 2 check scripts, typecheck (all), test (all), build (all), publish dry run, smoke | **none** |
| browser tests | changes | install, build (all), then if `browser=true`: Playwright install, `pnpm -r --workspace-concurrency=1 run test:browser` | path list; always on main |
| ops shell tests | | install, build (all), Chromium install, `ops/test/*.sh` | **none** |
| voice host | changes | mix deps/compile/format/test | `ops/voice-paths` |
| required | all | passes only if all five passed | |

- No turbo, nx or task cache. No `actions/cache` for pnpm, Playwright browsers or `dist/`. `pnpm -r` everywhere; "all" means 52 of 54 workspace projects.
- The build (`pnpm -r build`) runs **three times per run** in three jobs (workspace 60 s, browser 102 s, ops 100 s).
- The ruleset is non-strict (PR + green `required`), so a PR is tested against the main of its last push, not the main it merges into.

## 2. Where the minutes go in a green run

Median job duration, first-attempt green PR runs (n = 24) and green main runs (n = 6), [J]:

| job | PR median (min) | PR max | main median |
|---|---|---|---|
| browser tests | **24.1** (18 of 24 ran the tests; the 6 skipped took 1.5–2.6) | 33.2 | 26.2 |
| workspace | **18.1** | 26.6 | 16.8 |
| ops shell tests | 3.4 | 8.9 | 3.2 |
| voice host | 0.1 | 1.1 | 0.1 |
| detect changes, required | 0.1 each | | |

Job queue (created → started): median 3 s, max 5 s over every job of the 68 runs. No queueing.

Median step seconds, green PR runs [J]:

| job | step | median s | max s |
|---|---|---|---|
| any | checkout + setup-node + enable pnpm | 8–10 | 15 |
| any | `pnpm install --frozen-lockfile` | **7** | 11 |
| workspace | lint (all) | 41 | 67 |
| workspace | prettier --check . | 24 | 36 |
| workspace | typecheck (all) | 158 | 258 |
| workspace | **test (all)** | **768** | 1,140 |
| workspace | build (all) | 60 | 95 |
| browser | build (all) | 102 | 151 |
| browser | **browser tests step** | **1,332** | 1,824 |
| ops | build (all) | 101 | 112 |
| ops | install Chromium | 37 | 362 |
| ops | the ops tests themselves | 41 | 60 |

So in a 29-min run: install and setup ~0.3 min per job (1 %), builds 1–1.7 min per job, lint + prettier + typecheck 3.7 min, **unit tests 12.8 min, browser tests 22 min**. Caching the install would save seconds. The ops job spends 2.4 of its 3.4 min building and installing a browser to run 41 s of tests.

### Browser job by package (6 green logs, [L]; the 4 from 11-22 on)

| package | minutes | notes |
|---|---|---|
| apps/web | 9.0, 9.9, 10.8, **13.1** | 3 vitest render tests (6 s), then Playwright: 380 tests (258 run, 122 skipped), `fullyParallel`, **2 workers**, 12.4 min; then a system config (2 tests, 15 s). Growing ~1 min every two days. |
| packages/gm-cli | 9.2, 9.2, 9.3, 9.3 | vitest, `fileParallelism: false`. **`play-area.browser.test.ts` 266 s (3 tests: 69 s, 66 s, 132 s) and `image-distortion.browser.test.ts` 235 s (1 test)** = 8.4 of 9.3 min. |
| packages/gm-verify | 2.0–2.8 (9.2–9.6 before 11-22) | |
| packages/sdk | 0.9–1.0 | 46 tests, 1 worker |
| the other 12 packages | ~1.7 together | each under 25 s |
| Playwright install | 0.6 (one run 5.6) | not cached |

Run 46204077453, job 141162677490 (11-29 00:00Z) is the worked example: site 00:00:50, sdk 00:01:07, web 00:03:05 → 00:16:10, gm-verify → 00:18:55, gm-cli → 00:28:14.

### Workspace `test` step by package (same run, job 141162677478, [L])

| package | minutes |
|---|---|
| packages/gm-cli (190 test files) | **7.4** (00:14:50 → 00:22:16) |
| services/api (234 files; vitest reports 228 s) | **3.8** |
| apps/web (124 files) | 2.3 |
| the other ~46 packages | ~4.5 together |

The group timestamps are back to back, so the packages ran one after another. Three packages are 13.5 of 18 min. Several `pretest`/`build:deps` scripts rebuild their dependencies again inside the step (cheap with `tsc -b`, but visible: apps/web `build:deps` ran 7 times in the job).

### Run time over the window (first-attempt green PR runs, [R])

| dates | n | median min | p90 |
|---|---|---|---|
| 11-15..18 | 33 | 15.7 | 19.2 |
| 11-19..21 | 162 | 24.1 | 28.6 |
| 11-22..24 | 92 | 26.7 | 34.0 |
| 11-25..27 | 48 | 27.8 | 37.1 |
| 11-28..29 | 64 | **29.1** | 33.3 |

It nearly doubled in two weeks, with no budget or alarm on it. The job timeout is 45 min; three runs already hit it.

## 3. What CI costs a ticket

From [D], core tickets filed from 11-15 and merged (n = 287):

| stage | median min | p90 min | sum h |
|---|---|---|---|
| dispatched → first PR | 76 | 547 | 804 |
| PR ready → green (= merged minus a few min) | **34** | 185 | **500** |
| green → merged | 1.8 | 95 | 439 |
| merged → live | 46 | 143 | 366 |

Median-path tickets only (filed → merged 3–7 h, n = 65):

| stage | median min | p90 |
|---|---|---|
| todo → dispatched | 67 | 201 |
| dispatched → PR | 102 | 233 |
| **PR ready → green** | **53** | 163 |
| green → merged | 1.8 | 3 |
| merged → live | 49 | 123 |

- CI runs per merged ticket: median 2, mean 2.8, p90 5, max 42. Per PR branch: mean 2.17; 52 % of branches needed one run.
- First run on a branch (391 branches, [R]): 56 % green, **28 % red**, 16 % cancelled by a newer push.
- After a red run, the next push came a median **15 min** later, p90 **214 min**; summed, 381 h between a red result and the next attempt (218 cases). This includes real fixes, so it is an upper bound for flake cost.
- Example timelines (ledger + [R]):
  - core #1280, in-game menus with on-screen controls (PR #1288): PR 11-23 07:33Z; run 1 red at 26 min; run 2 pushed 08:17, green at 34 min; merged 08:54. **81 min ready → merged, 60 of them inside CI runs.**
  - core #823, review screen in the app (PR #826): 11-16 05:01–05:32Z three runs cancelled by new pushes at ~10 min each, a red run of 17 min, green at 06:20. 79 min, five runs.
  - core #873, hammer panel ticket summary (PR #876): run 1 rerun and cancelled, green run 04:07 → 04:27Z; ready 01:44 → merged 04:27, **163 min for 19 min of useful CI**.
  - core #1297, app domains / frame-ancestors (PR #1302): one run, 24.7 min, merged 26 min after ready. The clean case: CI is still the whole stage.

## 4. Red runs: what fails, and how slowly

Failing step in 30 sampled red PR runs and 8 red main runs ([J]; a run can have more than one):

| failing step | PR runs | main runs |
|---|---|---|
| browser tests | 13 | 7 |
| unit tests (workspace `test`) | 13 | 1 |
| prettier --check | 6 | 0 |
| typecheck | 1 | 1 |
| build | 1 | 0 |

- **Time to a red verdict:** median 20.5 min, p90 30.6 ([R], 223 red PR runs); only 30 came back in under 5 min. `required` needs every job, so one fast failure waits for the slowest job.
  - Prettier failed its job after 1.1–1.9 min in all six cases. The run reported after 3.5–5.5 min when the browser job was skipped, and after **26.3 min** (run 44826535118, aiur/1074 image-slot) and **29.4 min** (run 44836871087, aiur/1077 per-ratio review) when it ran.
  - AGENTS.md says a pre-commit hook formats staged files, yet prettier is 20 % of sampled red PR runs. I did not check whether the hook is installed in worker workspaces.
- **Unit failures that are really content checks:** `packages/gm-cli/test/gm-core.test.ts` ("keeps gm-core short…", "keeps gm-verify short…") failed 3 of the 13 unit-red runs (11-19, 11-26, 11-27), each time in 0–10 ms of test time, after **14.4, 16.8 and 23.2 min** of job time, because gm-cli runs near the end of the serial list. It checks skill text length and wording: a lint, sitting at the back of the slowest queue, in a different package from the files it guards (`skills/`).
- Other unit failures were spread out: gm-cli (assets-list-references, registry, command, checkpoint-alias, options-replay), packages/db (migrate, command-rename), api jobs-state, web router and tokens, games-host server, gm-map-inspiration skill test ("HttpError: forbidden", a network call inside a unit test).

### Flakes

Evidence that a failure is not the PR's fault:

- **Main went red on merges that changed no workspace package:** #897 (2ec087db, 11-18), #1193 (6c2552e0, 11-21), #1516 (b0dde639), #1529 (4bc277e0), #1535 (633eeb88, all 11-28). 5 of 32 red main runs.
- **PRs fail no more often while main is red:** 27 % (35 of 128) of PR runs created during a red-main episode failed, vs 34 % (188 of 546) outside ([R]). A really broken main would push that up.
- 7 of 8 sampled red main runs failed in browser tests; 1 was a real typecheck break (d056d5b7, 11-15).

Failures seen in the browser job (20 sampled jobs, [L]):

| spec / test | runs | what the log says |
|---|---|---|
| apps/web `e2e/build-chat.spec.ts` | 3 (11-27, 11-28, 11-29 main) | `Test timeout of 60000ms exceeded`, `page.screenshot` timeout at :470 (phone project) |
| apps/web `e2e/admin.spec.ts` | 3 (11-16 main, 11-18 main, 11-19) | 5 s expect: row still "pending" not "revoked"; alertdialog still visible |
| apps/web `e2e/studio-menu.spec.ts` | 3 (11-15, 11-19 main, 11-21) | `Test timeout of 30000ms exceeded while setting up "context"`, `browser.newContext: Protocol error` |
| apps/web `e2e/local-stack.case.ts` (system config) | 2 (11-28 main, 11-28 PR) | New Game at 390x844 and 844x390: scope message never appears, 5 s |
| apps/web `e2e/glass-parity.spec.ts` | 2 (11-28, same branch) | probably real |
| apps/web `e2e/review-parity.spec.ts` | 2 | |
| packages/sdk `src/hd2d/fixture/browser.spec.ts` | 2 (11-21 main + PR) | render hash differs between two "deterministic" steps |
| packages/gm-verify `app-capture*.browser.test.ts` | 2 | |
| apps/web webServer | 1 (11-19 main) | `Port 43170 is already in use` |
| one PR (11-27, run 46049854146) | 1 | 28 timeouts across 12 specs in one 41-min job: a starved runner, not 12 bugs |

- Pattern: 5-second expects and 30–60 s test timeouts under SwiftShader (`GM_VERIFY_SOFTWARE_GL=1`) with 2 workers on a 4-core runner. `apps/web/playwright.config.ts` sets **no `retries`** (Playwright default 0) and uses the dot reporter, so one slow assertion fails 25 minutes of work and leaves no per-spec timing.
- **Flake rate (estimate):** main runs fail 17 % of the time (32 of 188 that finished); 7 of 8 sampled were browser-test failures and at least 5 of 32 had nothing to break. 02c found 12 % of green PR runs needed a rerun. I use **~13 % of full runs** (those that run browser tests).
- **Cost per flake (estimate):** a wasted 25-min run + 15 min median (p90 3.6 h) until the next attempt + a 25-min rerun = ~65 min median, plus a worker turn spent "fixing" nothing. 02c measured 28.6 h lost on 9 confirmed flakes (median 0.6 h waiting for the rerun).
- I could not rank specs by duration (dot reporter) or give a per-spec flake rate over all 255 red runs (only 20 browser logs read).

## 5. Does a PR run only what it touches?

No.

- **Unit tests, typecheck, lint, build:** always all 52 packages. [G]: of 403 merges, **66 (16 %) touched no workspace package** (docs, scripts, ops, preferences), 30 of them docs/markdown only; all ran the 18-min workspace job. Only 19 (5 %) touched a file that really needs everything (lockfile, workspace file, root tsconfig, workflows).
- **What an affected-only run would need** (changed packages plus everything that depends on them, [G], with the per-package minutes above): unit tests mean **7.8 min** vs 18 (median 8.1). gm-cli's unit tests are needed on 52 % of merges, api's on 42 %, web e2e on 55 %.
  - `packages/contracts` has 36 dependents and `packages/sdk` 24, so a change there is rightly a full run. apps/web and services/api have none.
- **The browser path filter is wrong in both directions:**
  - It lists `apps/web/`, `packages/sdk/`, `packages/contracts/`, `packages/design-log/`, `services/api/`, `services/games-host/`, `templates/`, the lockfile, and one gm-cli file. It does **not** list `packages/gm-cli/` (bar that file), `packages/gm-verify/`, `packages/host/`, `packages/pack-adapters/`, `packages/voice-client/`, `apps/site/` or `services/repair/`, all of which have `test:browser`.
  - **58 of 403 merges (14 %)** changed one of those with the browser job skipped on the PR (gm-cli 45, gm-verify 10, pack-smallscaleint 5, site 3). Their browser tests first ran on main. 4 of those 27 main runs that finished were red (#791, #928, #1115, #1487).
  - When the filter does fire it runs **every** browser package. 86 merges touched apps/web and nothing gm-cli or gm-verify depends on; each waited ~12 min for gm-cli and gm-verify browser suites that could not be affected. Because the list is serial, that is 12 min on the critical path.
- **Workers repeat the gates locally.** AGENTS.md tells them to run `pnpm lint`, `typecheck`, `test`, `build` before the PR (aiur `merge_policy.local_tests: partial`), on a NUC at load 30–55. I did not measure that time; it sits inside dispatched → PR (median 76–102 min).

## 6. Main branch

- 400 push runs: 156 green, 32 red, 211 cancelled (the next merge cancels the previous run; median 9.6 min in, 41 h of runs thrown away). Median gap between merges 25 min, the same as a run, so half of all merges never get a verdict.
- **22 red episodes, 61 h red in total** (first red verdict → next green verdict): longest 15.3 h (11-15 11:32Z, after merge #817; partly a quiet night), 9.9 h (11-18 13:27Z, 4 red runs, #870 → #897), 6.3 h (11-19 13:34Z, #955).
- Stretches with no verdict at all: 16.7 h (11-17 20:47Z →), 12.2 h (11-25), 10.9 h (11-24).
- Nothing reacts to a red main: `auto-update.sh` deploys main without reading its CI state, no script reruns or bisects, no revert. With a non-strict ruleset and cancelled runs, a real break is found by the next PR's worker or by the post-deploy QA hook.

## 7. Proposals

Minutes are estimates from the measured parts above. "Per ticket" uses 2.2 runs per PR branch.

### A. Shard the two serial lists (core; ~16 min per run)

- Browser matrix: `web-e2e 1/2`, `web-e2e 2/2` (`playwright test --shard`), `gm-cli`, `everything else`. Unit matrix: `gm-cli`, `api`, `rest` (rest includes lint, prettier, typecheck).
- Each shard pays setup + build ≈ 2.2 min (+0.6 Playwright install). Longest shard: gm-cli browser 9.3 + 2.8 ≈ **12 min**; web shard ≈ 6.5 + 2.8 + system test ≈ 10; gm-cli unit ≈ 7.4 + 2.2 ≈ 10.
- Run: **29 → ~12 min.** Then split the two slow gm-cli browser files (`play-area`, `image-distortion`; 4 tests, 8.4 min) into their own shard or speed them up: **→ ~10 min.**
- Hosted runners are free on this public repo, and the sampled queue is 5 s, so more parallel jobs cost nothing measurable. Risk: 20 concurrent-job limit on the free plan; at 8 jobs per run, three simultaneous PR runs start to queue. Watch job queue time after the change.
- Saving: ~16–18 min per run; **~35 min per ticket; ~90 h of PR wait per week** (337 non-cancelled PR runs a week × 16 min).

### B. Retries, quarantine and a flake report (core; ~65 min per flaked run)

- `retries: 2` in CI for every Playwright config and `retry: 2` for the vitest browser configs; reporter `list` + `json` (or blob) so "flaky" tests and per-spec durations are recorded; upload the report as an artifact.
- Quarantine: a `@quarantine` tag (Playwright `grepInvert` in the required job) and a non-required job that still runs the tagged specs. A nightly script reads the JSON reports, files one ticket per spec that passed only on retry 3+ times in 7 days, and tags it. First candidates from this sample: `build-chat.spec.ts:470` (phone), `admin.spec.ts` revoke and save-dialog cases, `studio-menu.spec.ts` context setup, `local-stack.case.ts` New Game, sdk `hd2d/fixture/browser.spec.ts`.
- Raise the 5 s expect timeout for CI (`expect: { timeout: 15_000 }` under SwiftShader), and give the system test its own webServer port check (the `Port 43170 is already in use` failure).
- Saving: ~13 % of full runs stop failing: ~44 flaked runs a week × ~65 min ≈ **45 h of PR wait a week and ~44 wasted worker turns** (estimate; assumes retries absorb most timing flakes). Per ticket: 2.2 runs × 13 % × 65 min ≈ **19 min expected**, and a much shorter p90.

### C. Fail fast, and put the cheap checks first (core + aiur; ~15–20 min on a quarter of red runs)

- A `lint` job that runs first and alone: prettier, eslint, the two check scripts, and the skill-text checks now in `gm-core.test.ts` (move them to a `lint:skills` script). 2 min to a verdict instead of 14–29.
- `required` fails as soon as any needed job fails (`if: failure()` fast path, or `fail-fast` + cancel), and aiur moves the ticket to `agent:ci-red` on the **first failed check run**, not on run completion. The second half is an aiur change.
- Make the prettier failure impossible: run `prettier --write` on changed files in aiur's pre-push step (or verify the hook in `before_run`), since 20 % of sampled red PR runs were formatting.
- Saving: ~25 % of red PR runs (prettier 20 % + skill-text ~8 % of 223 ≈ 60 runs in two weeks) × ~18 min ≈ **9 h a week**; and those 60 runs mostly disappear if formatting is fixed before push (~60 × 25 min = 25 h per two weeks of CI wait, plus a worker turn each).

### D. Affected-only CI (core; saves most on PRs that skip the browser job)

- Replace the hand-written `browser_paths` with the dependency graph: `pnpm --filter "...[origin/main]"` (changed packages and their dependents) for lint, typecheck, test, build **and** `test:browser`; full run when the lockfile, workspace file, root tsconfig or workflow changes, on `main-fix`, and nightly. This closes the 58-merge hole and stops the 86 web-only PRs from waiting on gm-cli.
- Or adopt turbo with `--affected` and a remote cache: same selection, plus the three builds per run and the post-merge main run become cache hits. Bigger change; do it after A.
- Docs-only and no-package PRs (16 %): lint job only, ~2 min instead of 18.
- Saving on top of A: wall time changes little for PRs that still need web e2e (55 %). For the rest: 18 → ~4–8 min. Mean unit time 18 → 7.8 min. Fewer tests per run also means fewer flakes per run. **~8 min per ticket on average (estimate), and ~45 % fewer runner-minutes.**
- Test impact analysis below package level (vitest `--changed`, Playwright `--only-changed`) is a later step; package-level selection gets most of it because three packages hold the time.

### E. Required vs nightly (core)

- Keep in `required`: lint, typecheck, affected unit tests, affected browser tests minus quarantine.
- Move to nightly + on main: the 4 slow gm-cli `gm check` browser tests (unless gm-cli/gm-verify changed), the system `local-stack` New Game test (it also runs post-deploy as the QA hook), ops shell tests unless `ops/` changed (3.4 min, 2.4 of it setup).
- A run-time budget: fail a nightly check when the green PR median passes 15 min, so the next doubling is seen.

### F. Main: a verdict for every merge, and automatic repair (core + executor-host/aiur)

- Concurrency for `push`: group by sha, no cancel (`group: ci-${{ github.event.pull_request.number || github.sha }}`), so every merge gets a verdict. With A the main run is ~12 min, about half the merge gap.
- On a red main verdict, a workflow (or an aiur job) reruns the failed jobs once. Still red: the range since the last green sha is known; with a verdict per merge it is one merge, otherwise bisect by dispatching the workflow on the midpoints. Then open a revert PR for that merge, label it `main-fix`, and re-queue the ticket with the failing log. A flake costs one rerun (12 min) instead of an episode.
- Hold deploys of a sha whose main run is red (auto-update reads the check before deploying).
- Saving: the 61 h of red main in two weeks falls to roughly one run per episode (22 × ~25 min ≈ 9 h): **~26 h of red main a week removed.** Its effect on ticket time is small today because main reds are mostly flakes; the gain is trust in main and no silent broken deploys. A merge queue would give the same, but GitHub's is not available on this user-owned repo (CLAUDE.md); aiur's own queue is the alternative.

### G. Small things

- One build per run: build once, upload `dist/` as an artifact (or use the turbo cache) for the browser and ops jobs: −1.7 min on the critical path.
- Cache Playwright browsers (`~/.cache/ms-playwright`, keyed on the Playwright version): −0.6 min, and removes the 5.6 and 6.0 min install outliers.
- `workers: 4` for apps/web e2e on a 4-core runner is worth one experiment; under SwiftShader it may raise flakes, so only with B in place.

### Order

1. B (retries + reporter) and C (lint-first, fail fast): config-only, a day.
2. A (shards).
3. F (per-sha main verdict, rerun-once, revert PR).
4. D (affected-only from the graph), then E.

Combined estimate for a median-path ticket: PR ready → green **53 → ~20–25 min**, and the red-run tail (p90 163 min) shrinks most.

## 8. Gaps

- Per-spec Playwright durations and a full flake ranking: the dot reporter prints none, and I read 20 failing browser logs, not all 255 red runs. `build-chat.spec.ts` is in the top three by count (3 of 20) but the ranking is from a small sample.
- Flake vs real failure for red **PR** runs is inferred (main reds with no package change, equal fail rate under red main, rerun data from 02c), not proven per run.
- Attempt-1 results of rerun runs: not fetched again (02c sampled 17).
- Local gate time in worker workspaces before the PR, and whether the pre-commit hook is installed there: not measured.
- How fast aiur notices a red or green check (poll interval), and green → merged beyond the ledger's median 1.8 min / p90 95 min: another lens.
- Shard timings are arithmetic on measured parts, not a trial run (no builds or tests were run on this host).
- The 20-concurrent-job limit is from memory of GitHub's free-plan limits; check it before sizing the matrix.
- Open-Games CI runs on the host (`og-merge.sh`, `og-batch.sh`) and is not covered here.

## Verification

2026-11-29, adversarial pass, read-only. Re-derived from `notes/02c-core-runs.csv`, `data/ledger-core.csv`, the cached jobs and logs in `~/.cache/ogm-cycle-time/ci14/`, local git (`origin/main` at 27ce5f4c), the aiur source (`~/github/aiur`, `origin/main`) and one `aiur-main status`. 2 new GitHub calls. My scratch data: `~/.cache/ogm-cycle-time/v14/`.

| # | finding | verdict |
|---|---|---|
| 1 | Two serial test lists set the 29-min run | **Corrected** (measurements hold; saving is smaller) |
| 2 | Four gm-cli browser tests take 8.4 min | **Confirmed** (fix scope corrected) |
| 3 | A PR runs everything; path filter wrong both ways | **Corrected** |
| 4 | No Playwright retries; ~13 % flake | **Corrected** (rate is a range; part is already built in aiur) |
| 5 | Red verdict takes 20 min | **Corrected** (prettier part is already mostly fixed) |
| 6 | Main gets no verdict; nothing repairs red main | **Corrected** (aiur ships a main watch; it is switched off here) |
| 7 | Setup overhead repeated per job | **Confirmed** |

### 1. Serial lists, 29-min run: corrected

- Reproduced exactly: green first-attempt PR medians 15.7 / 24.1 / 26.7 / 27.8 / 29.1 min by date band; job medians 24.1 (browser), 18.1 (workspace), 3.4 (ops); install 7 s; queue median 3 s, max 5 s; ledger 53 min ready → green on the median path (n = 62 of 65), p90 163; 2.17 runs per branch.
- Small slips: 17 of the 24 sampled green runs ran browser tests and 7 skipped (not 18 and 6); the browser job median among the 17 that ran is **25.6 min**, not 24.1.
- **Saving is overstated.** "337 runs a week × 16 min = 90 h" assumes every non-cancelled PR run is 29 min. The median non-cancelled PR run is 24.2 min, and 151 of 451 green runs took under 21 min (browser skipped). Capping each of the 674 real runs at 12 min saves **about 62 h a week** (52 h at a 14-min cap, 73 h at 10). Estimate.
- **Per ticket:** 35 min is the mean case (2.2 runs). 19 of the 65 median-path tickets had one CI run; their ready → green is 27.9 min, so they save about 16 min. Honest range: **16 min (one run) to 35 min (mean)**.
- **Root cause, added:** the serial flag is recent and deliberate. `--workspace-concurrency=1` entered `ci.yml` in commit 46c1e04c6 (11-19 12:57Z, "Prepare browser builds before startup"), the day the median stepped from 15.7 to 24.1 min. The job timeout was raised 20 → 30 (0e5fa6b19, 11-18) → 45 min rather than the run shortened. So the doubling is a step from a stability change, not slow growth; parallelism must come from separate runners (the proposed matrix), not from putting packages back side by side on one runner.
- **Concurrent-job limit:** checked. The peak was 10 overlapping `ci` runs (11-19 15:25Z). Jobs of two runs that started at that peak (44554599086, 44554264996) queued 2–4 s. With 3 or more runs overlapping for 25 % of busy time today, an 8-job matrix needs watching, but no limit bit at about 30 live jobs.
- Not already built: no matrix, shard or task runner on `origin/main`.

### 2. Four slow gm-cli browser tests: confirmed

- Log of job 141162677490: `play-area.browser.test.ts` 266,353 ms (68.7, 65.7, 131.9 s) at 00:23:44Z; `image-distortion.browser.test.ts` 235,161 ms at 00:27:50Z; suite 558 s. `packages/gm-cli/vitest.browser.config.ts`: `fileParallelism: false`, `testTimeout: 120_000`. All as claimed.
- **Fix scope corrected:** these tests are not independent of the web app. They copy `apps/web/e2e/fixtures/bridge-game/` and run `gm check` through the app shell that gm-verify builds from `apps/web` (see 3). "Run only when gm-cli or gm-verify change" must also include `apps/web` shell changes, which shrinks the set of PRs that can skip them. Why one capture takes 66–235 s is still the better question.

### 3. Affected-only and the path filter: corrected

- Reproduced from git: 403 merges; 67 touch no workspace package (the note says 66); 30 docs-only (23 of them touch no package); 58 changed a package with `test:browser` outside the filter list (gm-cli 45, gm-verify 10, pack-smallscaleint 5, site 3); 86 touch `apps/web` and nothing in the gm-cli / gm-verify dependency closure. Red on main after a skipped-browser merge: #791, #928, #1115, #1487, as claimed.
- **"Could not be affected" is wrong for gm-verify, repair and gm-cli capture tests.** `packages/gm-verify/scripts/build-app-capture.mjs:7-8` runs `vite build` on `apps/web`, and gm-verify's `pretest:browser` runs that build (the browser log shows "989 modules transformed" three times: web, gm-verify, repair). `@ogm/web` is not in gm-verify's `package.json`. So a web change can break `app-capture.browser.test.ts`, and **`pnpm --filter "...[origin/main]"` would skip it** because the graph does not know the edge. Declare the dependency (or list it by hand) before switching to graph selection. The "86 web-only PRs waited 12 min for nothing" becomes "waited about 8–9 min for the four slow gm-cli tests", at most.
- **The 58 is an upper bound.** The detect step runs `git diff "$base" "$head"` with the base branch tip (two-dot), so every change on main since the branch point counts as the PR's change. In the sample, **3 of 16 PR runs whose own commits touched no browser path still ran the full browser job** (runs 44625321557, 44886584109, 44628064441; 17–22 min each) because main had moved 1–5 merges. Some of the 58 therefore did get browser tests on the PR, and the filter over-runs for a new reason the note missed.
- 4 red of 27 finished (15 %) is the same as main's overall red rate (17 %), so the skipped tests are not shown to cause main reds.
- Not already built in core CI. (aiur's `merge_policy.local_tests: partial` and `full_ci_paths` are set in `.aiur/config`; they steer the worker's local tests, not the workflow.)

### 4. Retries and flakes: corrected

- Confirmed: `apps/web/playwright.config.ts` has no `retries`; no vitest browser config sets `retry`; main red 32 of 188; 7 of 8 sampled red main runs failed in browser tests; PR fail rate 27 % (35/128) under red main vs 34 % (188/546); after-red gap median 15.1 min, p90 214 min, 218 cases.
- **The 5 "nothing to break" main reds are 2 clean cases.** #897, #1193 and #1535 went red when main was already red from the merge before (an ongoing episode); only #1516 and #1529 turned a green main red with no package change.
- **Rate:** the proven floor is 02c's 43 fail-then-green reruns in two weeks: 6 % of non-cancelled PR runs, about 9 % of runs with browser tests, **about 21 a week**. The note's 13 % / 44 a week is about twice the proven floor. Treat it as a range, **9–17 % of full runs, 21–44 flaked runs a week, 20–45 h a week**. Unverifiable beyond that without reading all red logs.
- **Partly built already:** aiur has automatic PR CI recovery (`src/lib/aiur/events/github_ci_poller/recovery.ex`: one exact-head rerun of failed jobs when every failing test is a known flake or outside the PR's diff; `agent.ci_recovery_enabled` defaults true and is not overridden in `.aiur/config`). The 69 reruns in 02c are consistent with it. So some flakes already cost a rerun (02c: median 0.6 h) rather than a worker turn. I did not check whether its failure digest can name tests from the dot reporter; if not, the list reporter in fix B also unlocks this.
- The config already has `timeout: 60_000` with a comment about slow context setup; the "30000ms while setting up context" failures (11-15 to 11-21) predate it.
- **Side effect not stated:** `retries: 2` triples the time a truly failing test takes to report, which lengthens the red verdict that finding 5 wants shortened. Pair it with `maxFailures`.

### 5. Slow red verdict: corrected

- Confirmed: red PR runs median 20.5 min, p90 30.6, 30 of 223 under 5 min; runs 44826535118 (prettier failed at 1.2 min, run 26.3 min) and 44836871087 (1.9 min, 29.4 min); `gm-core.test.ts` failures in jobs 135927137049, 140156897278, 140463299373.
- **Prettier is mostly fixed already.** The pre-commit hook landed 11-21 13:30Z (7bf42161f, a68b44b23; installed by the root `prepare` script; `core.hooksPath=.githooks` in 34 of the 40 newest worker workspaces). Sampled red PR runs with a prettier failure: **5 of 14 before the hook, 1 of 16 after** (run 45407971518, 11-24). "About 45 red runs per two weeks disappear" has largely happened. What is left: the 6 workspaces without the hook.
- Only 2 of the 6 prettier reds waited on the browser job; the other 4 reported in 3.5–5.5 min. Late verdicts for a cheap failure are 5 of 30 sampled reds (17 %, not 25 %): about **6 h a week**, estimate.
- **Part of the fix does not work as written.** A job with `needs` cannot start before every needed job ends, so `required` with `if: failure()` still reports at the end. It needs an explicit cancel of the run on first failure (a step with `actions: write`), or aiur acting on the first failed check run. The aiur half is not built: its CI poller waits for the required check.

### 6. Red main: corrected

- Confirmed: 400 push runs = 156 green, 32 red, 211 cancelled (41.0 h discarded, median 9.6 min in); 22 red episodes, 61.1 h; longest 15.3, 9.9, 6.2 h; no-verdict gaps 16.7, 12.2, 10.9 h; `executor/auto-update.sh` (121 lines) never reads a run or check state.
- **Hours overstate the harm.** The 15.3 h episode had 1 merge inside it and the 12.2 h gap had 1; the 16.7 h gap had 9 merges and the 9.9 h episode 5. Count by merges, not hours.
- **"Nothing repairs a red main" is true here but the tool exists.** aiur ships `merge_policy.main_watch` (`src/lib/aiur/main_watch.ex`, `config/schema/merge_policy.ex`): it watches base-branch CI, reruns flakes and single-test failures the merge did not touch, reruns the newest cancelled run after `canary_minutes` (default 45) with no verdict, and with `on_red: dispatch_fixer` files and dispatches a `main-fix` ticket. On the core daemon it is off: `aiur-main status` prints `main_watch=off watcher=not_running`, and `.aiur/config` has no `main_watch` block. Status also prints `CI readiness: … inspection unavailable: configure operator-only AIUR_CI_READINESS_TOKEN`. So the first step is a config change plus a token with Actions write, not new code. An automatic revert PR and a deploy hold are not built anywhere.
- The per-sha concurrency key is valid and not built.

### 7. Setup overhead: confirmed

- Step medians reproduce (browser build 102 s, ops build 100.5 s, Chromium 37 s with a 362 s outlier, ops tests 40.5 s, ops job 3.4 min, max 8.9).
- Unverifiable: whether a browser cache removes the 5–6 min outliers. The step is `playwright install --with-deps`, which also runs apt; if the slow part was apt, a cache of `~/.cache/ms-playwright` does not help.

### Waits this lens missed

- **Runs cancelled by the worker's own next push.** 170 of 847 PR runs (20 %) were cancelled, on 93 of 391 branches, a median 12.3 min in: 37 h of started CI thrown away in two weeks, and about 12 min added to ready → green each time. In 103 of 162 cases the superseding push changed 3 files or fewer ("Format …", "Fix … lint", "Fix … test setup"). Workers push, then push a fix-up. A debounce (CI starts on ready-for-review, or the worker pushes once after local lint/format) removes most of it.
- **The two-dot diff in `detect changes`** (see 3): the browser job runs because main moved. Use the merge base.
- **aiur's main watch is off and its PR rerun is on but unmeasured** (see 4 and 6). Both are closer than the note's "build it" proposals.
- **Hidden build edge gm-verify → apps/web** (see 3): blocks safe affected-only selection until declared.
- **The 11-19 step change** (see 1): one commit added most of the 13 minutes. Nobody measured the run time before and after a CI change.
- **Still unmeasured:** time workers spend on local lint/typecheck/test/build before the PR (inside dispatched → PR, median 76–102 min, likely larger than the CI stage); how long aiur takes to see a red or green check (`polling.intervals.review: 300` s, and 26 "Dispatch cycle has not completed for 120s (stage: :ci_poll)" alerts in the core alert log).
- Seen in passing: `aiur-main status` reports the core daemon build as `NOT ON MAIN (77 commits ahead)`.
