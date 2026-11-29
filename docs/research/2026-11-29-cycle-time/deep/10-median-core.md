# 10 Minute-level forensics of the fast path on core

2026-11-29. Lens: the *median* core ticket, not the slow tail. Builds on [02 Where the time goes](../02-where-time-goes.md) and the ledger in `../data/`. Read-only; nothing was changed on GitHub, the daemons or the host.

## The short version

22 core tickets that merged 3–8 h after filing (11-22 → 11-28) were rebuilt minute by minute, from filing to the build being live on the stack.

- **Median filed → live: 355 min (5.9 h). The agent thinks and edits for 34 of them (about 10 %).**
- **Half the time is queues** (median 189 min): 99 min waiting for a worker slot, 42 min waiting for the deploy loop to look at main, the rest small.
- **28 % is waiting on machines** (median 100 min): CI 28 min per run, local tests and builds on the loaded NUC 33 min, the stack rebuild 19 min.
- **Rework is 0 at the median but 38 min on average**: 10 of 22 tickets had a red first CI run, and each of those lost 30–144 min.
- **Waiting on a person is 3 min.** Green → merged is 2 min. Kevin and the Executor are not in the fast path.

Top recurring waits inside the 5 h, in order of minutes per ticket:

1. A free worker slot: 99 min median (cap 2–3 on 11-23/24, 5 later; 4–35 tickets ready).
2. The deploy loop noticing the merge: 42 min median here, 30 min across all 242 core merges since 11-20. The loop sleeps 30 min after a body that often runs for an hour.
3. CI: 28 min per run, two runs per ticket at the median. The browser job runs 16 packages one after another.
4. Local builds, typechecks and tests in the workspace: 33 min median, 27 commands hit the 10-minute tool timeout.
5. A red first CI run (45 % of tickets), usually a cheap cross-package check the worker did not run.
6. The stack rebuild after a merge: 19 min median here (full install and full build every time).
7. Slots held by "check CI once" wake turns: 21 slot-minutes per ticket, 52 turns in all, because core's rewake timer is 5 min and CI takes 25–35.

## Method

**Sample.** From `../data/ledger-core.csv`: 55 core tickets filed on or after 11-20 merged 3–8 h after filing. 18 of those (filed 11-20/21) have no `agent:*` dispatch labels in the ledger and no local rollouts; the one checked, #1078 slot image variants, carries `pc:*` labels, so they appear to have run on the PC fleet, and a few are research or intake tickets. I took the 22 code tickets that ran on the NUC with `agent:*` labels and have rollouts: 16 from 11-22/23/24 (Claude workers, during the Codex quota bridge), 1 from 11-27 and 5 from 11-28 (2 Codex, 3 Claude, 1 finished by the Executor). The task asked for 20; I kept all 22 rather than drop two arbitrarily. **Bias to know:** 16 of 22 come from the three days when the core cap was 2–3, so the slot wait here is higher than on a day with Codex capacity.

**Sources per ticket.**
- Labels, comments, PR events and commits: `gh api repos/its-everdred/open-game-maker/issues/<n>/timeline` for the 22 issues and 22 PRs (44 calls), cached in `~/.cache/ogm-cycle-time/median/gh/`.
- CI runs: `../notes/02c-core-runs.csv` (run created, ended, result, attempt) matched by branch. Step times: `actions/runs/<id>/jobs` for 8 green runs (8 calls).
- Deploy: `executor/auto-update.log` lines `ogm: main X != stack Y` (the loop noticed), `ogm: services on X`, `ogm: web deployed X` / `deferred web deploy done X`, matched to the merge commit by first-parent position on `origin/main`.
- What the worker did: its rollouts (Claude: `~/.claude/projects/-home-orangekid--aiur-w-its-everdred-open-game-maker-<n>/*.jsonl`; Codex: `~/.aiur/accounts/codex/gamebuilder/sessions/2026/11/*/` and `~/.codex/sessions/`, matched by `cwd`). Every tool call's start and end were extracted and classed by command (install, build/typecheck, test, capture, git/gh, sleep/poll, review subagent).
- Total GitHub calls: 53.

**Classification.** Each minute from filing to live gets one class:
- *work*: the agent is generating, reading or editing, or a review subagent runs (rollout records less than 150 s apart, or a short tool call).
- *wait-on-machine*: a local command of 45 s or more (install, build, typecheck, test, capture, git/gh, sleep loop); a CI run in progress after the PR opened; the stack install, build and restart.
- *wait-on-queue*: `agent:todo` before dispatch; no worker activity while labelled in-progress, rework, todo or ci-wait; merged but the deploy loop has not looked; the web deploy wait.
- *wait-on-person*: filed but not released; green CI waiting for the merge.
- *rework*: every minute between the end of the first red CI run and the merge (its own machine, queue and work parts are listed separately below).
- "Live" is `services on` for the ticket's merge commit, or the web deploy when the PR touched `apps/web` or `prototypes`.

Scripts: `~/.cache/ogm-cycle-time/median/scripts/` (`rollouts.py`, `raw.py`, `classify.py`, `rle.py`, `abc.py`, `tables.py`). They are outside the repo because the task allowed one notes file.

## Results

### Minutes per interval class (22 tickets)

| class | median min | mean min | share of all minutes |
|---|---|---|---|
| work (agent thinking, editing, review subagents) | 34 | 34 | 9.6 % |
| wait-on-machine | 100 | 99 | 28.1 % |
| wait-on-queue | 189 | 177 | 50.5 % |
| wait-on-person | 3 | 4 | 1.1 % |
| rework (after a red CI run) | 0 | 38 | 10.8 % |
| **total filed → live** | **356** | **352** | |

Rework is 0 at the median because 12 of 22 tickets had none. For the 10 that did: 30, 52, 59, 72, 82, 88, 90, 102, 114, 144 min.

### Minutes per detailed class

| class | median | mean | tickets with any |
|---|---|---|---|
| queue: `agent:todo`, waiting for dispatch | 99 | 103 | 22 |
| queue: merged, deploy loop has not looked | 42 | 45 | 22 |
| work: agent thinking and editing | 30 | 32 | 22 |
| machine: CI running (first pass) | 28 | 30 | 22 |
| machine: local tests | 23 | 27 | 19 |
| machine: stack install, build, restart | 19 | 19 | 22 |
| machine: local build and typecheck | 10 | 10 | 18 |
| queue/machine: web deploy (13 web PRs: median 10) | 4 | 11 | 13 |
| queue: no worker activity while labelled in-progress | 3.5 | 7 | 21 |
| person/daemon: green, waiting for merge | 2 | 2 | 18 |
| person: filed, not yet `agent:todo` | 1 | 2 | 22 |
| work: review subagents | 1 | 2 | 15 |
| machine: git/gh call of 45 s or more | 0 | 5 | 7 |
| machine: worker sleep/poll loop | 0 | 5 | 7 |
| queue: orphaned (label todo or none, mid-ticket) | 0 | 10 | 2 |
| rework: CI running again | 0 | 15 | 10 |
| rework: waiting for a rework turn | 0 | 10 | 9 |
| rework: local tests | 0 | 6 | 7 |
| rework: agent thinking and editing | 0 | 5 | 10 |

Codex tickets (#1446 browser journeys, #1495 Back button) show 0 local test minutes: Codex commands yield after about 10 s and are polled, so their local machine time is counted as "work". Local machine time is therefore a lower bound.

### Stage clocks

| stage | n | median min | mean | min | max |
|---|---|---|---|---|---|
| filed→todo | 22 | 0 | 1 | 0 | 20 |
| todo→dispatched | 22 | 99 | 103 | 1 | 224 |
| dispatched→PR opened | 22 | 84 | 100 | 32 | 200 |
| PR opened→final green | 22 | 44 | 69 | 25 | 158 |
| green→merged | 22 | 2 | 2 | 0 | 4 |
| merged→noticed | 22 | 42 | 45 | 5 | 115 |
| noticed→services on | 22 | 18 | 19 | 4 | 38 |
| services on→web live (web PRs) | 13 | 10 | 19 | 4 | 109 |
| filed→merged | 22 | 280 | 276 | 185 | 456 |
| filed→services on | 22 | 338 | 340 | 215 | 498 |
| filed→live (web when web changed) | 22 | 355 | 351 | 215 | 506 |
| CI runs | 22 | 2 | 2 | 1 | 3 |
| red CI runs | 22 | 0 | 0 | 0 | 2 |

Ask → filed could not be measured: these tickets carry Kevin's words with approximate times in comments, and some of those times are after the filing time.

### Milestones per ticket (UTC, day hh:mm)

CI runs: G green, R red, x cancelled by a newer push; the number is minutes.

| ticket | what | filed | todo | dispatched | first commit | PR opened | CI runs (result, min) | final green | merged | deploy noticed | services on | web live |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| #1261 | Games list: larger logo, never-disabled Play/Edi | 22 23:05 | 22 23:05 | 22 23:56 | 23 02:29 | 23 02:30 | G33 | 23 03:03 | 23 03:04 | 23 04:52 | 23 05:21 | 23 05:32 |
| #1264 | Make the web deploy fast: build only what change | 22 23:55 | 22 23:56 | 23 02:33 | 23 03:08 | 23 03:36 | R33 G26 | 23 05:09 | 23 05:10 | 23 06:02 | 23 06:06 | 23 06:11 |
| #1269 | Edit page: remove the portrait/landscape toggle, | 23 02:02 | 23 02:02 | 23 03:24 | 23 03:53 | 23 04:38 | G26 | 23 05:04 | 23 05:07 | 23 06:02 | 23 06:06 | 23 06:11 |
| #1270 | Edit page chat: messages never appear; wire it t | 23 02:03 | 23 02:03 | 23 03:45 | 23 03:59 | 23 04:16 | R26 x24 G34 | 23 06:05 | 23 06:05 | 23 07:07 | 23 07:12 | no web change |
| #1272 | Post-deploy check plays each game to a first fra | 23 02:38 | 23 02:38 | 23 04:40 | 23 05:54 | 23 06:58 | x11 G26 | 23 07:34 | 23 07:37 | 23 07:42 | 23 07:51 | no web change |
| #1280 | SDK: in-game menus work with the on-screen contr | 23 05:00 | 23 05:00 | 23 06:37 | 23 07:05 | 23 07:33 | R26 G34 | 23 08:51 | 23 08:54 | 23 09:02 | 23 09:11 | no web change |
| #1281 | Playable slices: any game starts at any moment,  | 23 05:06 | 23 05:06 | 23 07:14 | 23 08:42 | 23 09:26 | G29 | 23 09:55 | 23 09:55 | 23 10:37 | 23 11:06 | 23 11:17 |
| #1283 | Local captures use the games host's CSP; publish | 23 05:18 | 23 05:18 | 23 07:39 | 23 08:16 | 23 09:27 | R28 x34 G28 | 23 11:23 | 23 11:25 | 23 12:45 | 23 13:12 | no web change |
| #1284 | Shared asset build cache: og-merge and publish s | 23 05:38 | 23 05:38 | 23 07:42 | 23 08:24 | 23 09:26 | G28 | 23 09:54 | 23 09:56 | 23 10:37 | 23 11:06 | no web change |
| #1287 | Game detail: one row of unique tag icons, room f | 23 07:09 | 23 07:09 | 23 09:29 | 23 10:54 | 23 12:07 | R13 G31 | 23 14:44 | 23 14:45 | 23 15:12 | 23 15:23 | 23 15:34 |
| #1294 | One shared top-right menu for every game (Blobs  | 23 12:08 | 23 12:08 | 23 12:09 | 23 14:51 | 23 15:30 | G33 | 23 16:03 | 23 16:05 | 23 17:05 | 23 17:27 | 23 17:31 |
| #1295 | Editor: game preview fills the available space a | 23 12:12 | 23 12:12 | 23 12:16 | 23 14:52 | 23 15:15 | R25 G29 | 23 17:22 | 23 17:22 | 23 18:01 | 23 18:08 | 23 18:14 |
| #1297 | App domains and the games host's frame-ancestors | 23 12:15 | 23 12:15 | 23 15:19 | 23 15:55 | 23 16:18 | G25 | 23 16:43 | 23 16:45 | 23 17:05 | 23 17:27 | 23 17:31 |
| #1298 | SDK: games choose when the touch controls show ( | 23 13:02 | 23 13:03 | 23 16:23 | 23 17:06 | 23 17:43 | G30 | 23 18:13 | 23 18:14 | 23 19:10 | 23 19:21 | 23 19:25 |
| #1320 | On-screen controller buttons always show icons,  | 24 03:32 | 24 03:33 | 24 07:17 | 24 07:52 | 24 08:16 | x24 G37 | 24 09:17 | 24 09:19 | 24 11:14 | 24 11:50 | no web change |
| #1325 | Two-way voice works on Kevin's iPhone home-scree | 24 05:28 | 24 05:29 | 24 08:22 | 24 09:35 | 24 10:03 | G38 | 24 10:40 | 24 10:43 | 24 11:14 | 24 11:50 | 24 12:22 |
| #1446 | Agents open, play and inspect a build in a real  | 27 03:31 | 27 03:31 | 27 05:01 | 27 05:45 | 27 05:51 | R19 G21 | 27 06:39 | 27 06:42 | 27 07:21 | 27 07:26 | no web change |
| #1495 | Standard OGM Back button: host-drawn top-left, i | 28 02:15 | 28 02:15 | 28 02:30 | 28 02:47 | 28 03:16 | R6 x22 G28 | 28 05:34 | 28 05:38 | 28 05:51 | 28 06:30 | 28 06:57 |
| #1548 | P0: gm publish fails: sandboxed pnpm install can | 28 19:08 | 28 19:09 | 28 20:32 | 28 23:29 | 28 23:31 | x11 G28 | 29 00:09 | 29 00:10 | 29 00:38 | 29 00:56 | no web change |
| #1551 | UI library: smooth the light/dark border blend o | 28 20:11 | 28 20:31 | 28 21:08 | 28 21:45 | 28 22:18 | R21 G35 | 28 23:51 | 28 23:51 | 29 00:38 | 29 00:56 | 29 02:45 |
| #1552 | New Game fonts: descriptive style filters from p | 28 20:16 | 28 20:21 | 28 21:08 | 28 22:00 | 28 22:26 | R68 R27 G30 | 29 01:03 | 29 01:06 | 29 01:52 | 29 02:30 | 29 02:45 |
| #1554 | OGM API's aiur event reads make the games daemon | 28 21:21 | 28 21:22 | 28 22:29 | 28 23:07 | 28 23:57 | G31 | 29 00:28 | 29 00:30 | 29 00:38 | 29 00:56 | no web change |


## Findings

Each finding gives the measured wait, the evidence, the cause, a fix, the layer that owns the fix and an estimated saving. Savings are estimates unless marked measured.

### F1. A ready ticket waits 99 min for a slot (queue)

- **Measured:** todo → dispatched median 99 min, mean 103, range 1–224 (22 tickets). It is the largest single interval in the fast path.
- **Evidence:** on 11-23 the core fleet ran 1–5 workers while 4–8 tickets sat in `agent:todo` all day (label intervals in `../notes/02-label-intervals-core.csv`, sampled every 30 min). The cap was 2–3: `.aiur/config.bak-20261123T005401Z` (`max_concurrent_agents: 3`, "Codex bridge … Claude workers"), `.aiur/config.bak-20261123T005610Z-telemetry` (`2`, "load 260, swap full"), `.aiur/config.bak-20261123T221610Z` (`3`). On 11-27/28 the cap was 5 with 20–35 tickets in todo and 5–8 in progress. Examples: #1320 controller icons 224 min, #1298 touch-control layouts 200 min, #1297 app domains 184 min.
- **Root cause:** two limits at once. Codex was over its weekly window (11-22 → 11-25), and the NUC is CPU-bound, so the cap was cut by hand to protect the host. The work that loads the host is the workers' own local builds and browser tests (F4) and wake turns that hold slots while CI runs (F7).
- **This differs from 02**, which found slots were not the constraint over the whole window (29 % of slot-hours used). For the median ticket on these days they were.
- **Fix:** (a) F7 frees about a fifth of slot time at once. (b) F4 shortens each turn. (c) Run core's heavy checks off the NUC: GitHub's runners build the whole workspace in 1.7 min, the NUC needs 10+ under load. (d) Keep moving non-launch core work to the PC daemon.
- **Layer:** executor-host (cap, PC), aiur (F7), core (F4).
- **Saving:** estimate 20–40 min per ticket on days with a queue; not measurable in advance.

### F2. A merged PR waits 42 min before the deploy loop looks (queue)

- **Measured:** merged → `ogm: main X != stack Y` median 42 min in the sample. Across all 242 core merges 11-20 → 11-29: median 30, p75 53, p90 85, max 286 min. Consecutive "main != stack" lines are a median 81 min apart (p75 124).
- **Evidence:** `executor/auto-update.sh` line 119: `sleep 1800`. Line 116 runs `update_aiur; update_ogm; bump_open_games` in series, so the cycle is 30 min plus the body. #1261 games-list logo: merged 03:04, noticed 04:52 (108 min). #1320 controller icons: merged 09:19, noticed 11:14 (115 min).
- **Root cause:** deploy is polled on a slow serial loop that also builds aiur and bumps open-games. Nothing tells it a merge happened.
- **Fix:** split the stack update into its own unit that starts on merge: the daemon already sees the merge (it closes the ticket within seconds), so emit an event or run a 60 s `git ls-remote` check in a separate systemd timer. Keep the aiur build and the games bump in the slow loop.
- **Layer:** executor-host (the unit); aiur if the merge event is the trigger.
- **Saving:** about 30 min per ticket at the median, 80+ at p90 (measured wait; the fix removes nearly all of it).

### F3. The stack rebuild takes 11–19 min (machine)

- **Measured:** noticed → services on median 19 min in the sample, 11 min across 242 merges (p75 21, p90 29, max 49). By day the median ranged from 4 min (11-26/27) to 24 min (11-24).
- **Evidence:** `auto-update.sh` line 74: `pnpm install --frozen-lockfile` then `pnpm -r --filter "./packages/**" --filter "./services/**" … build` for every package and service, on every change, then a restart of all four services.
- **Root cause:** a full build regardless of what changed, on a host already at load 80–260.
- **Fix:** build only packages changed since the running sha and their dependents (`pnpm --filter "...[<have>]" build`), restart only services whose output changed, skip the install when the lockfile is unchanged.
- **Layer:** executor-host.
- **Saving:** estimate 8–14 min per ticket.

### F4. Local builds and tests cost 33 min a ticket, and 27 commands hit the 10-minute timeout (machine)

- **Measured:** local test 23 min median (max 77), build and typecheck 10 min median (max 32). By command family, median per ticket: workspace build 10.2 min over 4.5 calls, `tsc`/typecheck 10.3 min over 4 calls, vitest 6.0 min, Playwright 2.7 min (mean 9.4, max 51). 27 commands across 16 of 20 Claude tickets ran exactly to the 10-minute tool limit (270 min in all).
- **Evidence:** #1281 playable slices: `pnpm -r --filter "./packages/**" build` 10.0 min at 07:23, six-package typecheck 10.0 min at 07:54; 82 min of tests in a 160-min turn. #1284 asset cache: one full `gm-cli` vitest run took 21 min (08:11 → 08:32). #1294 shared menu: two vitest files took 7.4 min at 14:56; the worker printed `uptime` to explain it. #1552 fonts workpad: "tests need a long timeout: host load ~108". The same full build takes 1.7–2.5 min on a GitHub runner (step 6 of the browser job, 8 runs).
- **Root cause:** every workspace is a fresh clone (`.aiur/hooks` `after_create`: `git clone`, no install, no build), so each ticket installs, builds every package and typechecks from cold, several times, on a saturated host.
- **Fix:** (a) `after_create` restores a prebuilt `node_modules` and `dist`/tsbuildinfo from the stack's build of the same main sha (hard links or a pnpm/tsc cache), so the first build is incremental. (b) One `pnpm check:changed` script in core that builds, typechecks and tests only packages changed against `origin/main` and their dependents; AGENTS.md points at it. (c) The aiur-agent dev loop says: commands over 2 min run in the background with an exit marker, never inline against the 10-min limit.
- **Layer:** core (script, AGENTS.md), executor-host (hook and cache), aiur (dev-loop guidance).
- **Saving:** estimate 15–25 min per ticket, and less host load for everyone else (F1).

### F5. CI takes 28 min a run and tests everything (machine)

- **Measured:** PR opened → final green median 44 min; CI running 28 min median per ticket on the first pass; 2 CI runs per ticket at the median (39 runs for 22 tickets: 22 green, 11 red, 6 cancelled by a newer push; 9 tickets needed only one run).
- **Evidence (8 green runs, step times):** `browser tests` job median 28.0 min, of which the test step is 25.9 min (22–34). `workspace` job 19.1 min, of which `test` is 13.6 min, typecheck 2.9, lint 0.8, build 1.1. `ops shell tests` 3.6 min. Install is 0.1 min, so caching dependencies would save nothing.
- **Root cause:** `.github/workflows/ci.yml` on main runs `pnpm -r --workspace-concurrency=1 --if-present run test:browser` over all 16 packages that declare it, on one runner, whenever any of 11 broad paths changed (`apps/web/`, `packages/sdk/`, `packages/contracts/`, `services/api/` …). `workspace` runs every package's unit tests in one step. Three jobs each rebuild the workspace.
- **Fix:** (a) Shard the browser job as a matrix (4 shards by package, `apps/web` Playwright split with `--shard`). (b) Run only affected packages: `pnpm --filter "...[origin/main]"` for test, typecheck and test:browser, with the full suite on the push to main. (c) Split `workspace` test into 2–3 shards.
- **Layer:** core.
- **Saving:** estimate 15–18 min per CI run (28 → about 10–12), so 15–35 min per ticket.
- **This answers "can a change test only what it changed" for core:** not today. One CSS change in `apps/web` (#1551 border blend, 5 files, +35 −2) ran all 16 browser suites for 21–35 min, twice.

### F6. 45 % of tickets go red on the first CI run, mostly on a cheap check nobody ran locally (rework)

- **Measured:** 10 of 22 red on the first run. Cost from first red to merge: 30–144 min, median 85 for those ten, 38 min averaged over all 22.
- **Evidence, cause of each red:**

  | ticket | red check | what failed | class |
  |---|---|---|---|
  | #1264 fast web deploy | workspace | `netlify.test.ts` still matched the old script text | own unit test not run |
  | #1270 edit-page chat | workspace | two unit assertions | own unit test not run |
  | #1280 in-game menus | (run failed) | fixed by "Move menu notes into gm-input" | docs/skill check |
  | #1283 CSP captures | browser tests | three assertions on capture messages | own browser test |
  | #1287 game detail tags | workspace + browser | assertion, and prototype-fidelity 0.24 over the 0.21 limit | cross-package gate |
  | #1295 editor preview | browser tests | layout defect ("Anchor editor chrome to the workspace") | real defect, caught |
  | #1446 browser journeys | workspace | "expected 82 to be less than or equal to 81": skill file line cap | cheap gate not run |
  | #1495 Back button | ops, workspace, browser | type error in the HUD skill fixture, then a stale generated bridge schema in the next run | typecheck and codegen not run |
  | #1551 border blend | browser tests | New Game smoke already red on main and on unrelated #1555 | broken main |
  | #1552 font filters | browser tests | known flake (build-chat screenshot, core #1508), then two more runs after merging main | flake |

  Six or seven of the ten are checks that run in seconds to a few minutes (unit tests in a sibling package, the skill line cap, a whole-workspace typecheck, codegen freshness). The worker ran only the tests it judged affected, because the full local suite is too slow on the host (F4).
- **Second cost: the rework turn queues again.** After a red run the ticket waits for a new dispatch: 28 min (#1264), 89 min (#1287), 49 min (#1495), 18 min (#1295), 10 min (#1552). The slot was given up at ci-wait.
- **Root cause:** no fast pre-push gate; CI is the first place the cross-package checks run, and it only starts when the PR is opened, a median 29 min after the first commit (22 tickets) and after the worker's own review.
- **Fix:** (a) `pnpm check:fast` in core: whole-workspace typecheck, codegen freshness, skill caps, prettier, and unit tests for changed packages and dependents; target under 3 min on a runner. (b) The aiur-agent workflow opens a draft PR at the first commit so CI runs while the worker reviews; a red result arrives before the PR is marked ready. (c) aiur dispatches a red-CI rework ahead of fresh todo tickets.
- **Layer:** core (a), aiur (b, c).
- **Saving:** estimate 20–25 min per ticket averaged (six avoidable reds × about 80 min ÷ 22), plus 10–15 min from (c) on tickets that still go red.

### F7. "Check CI once" wake turns hold a slot for 21 min a ticket (waste, and it feeds F1)

- **Measured:** 52 wake turns across 22 tickets (median 2, max 6). The in-progress label was held for a median 21 min per ticket while CI was running and nothing could be done (455 slot-minutes in all, about a fifth of the slot time these tickets used).
- **Evidence:** #1298 touch-control layouts, 17:52, 18:05 and 18:13: the prompt is `ticket.1298.ci.rewake: No terminal CI event arrived before the fallback timeout. Check CI once.` Each turn starts a new session, loads the aiur-agent skill, makes 5–10 `gh` calls and sets `ci-wait` again. At 18:07 the worker wrote that "GitHub's rate limit is blocking further calls until 18:07 UTC". #1261: in progress 02:38 → 03:04 while CI ran.
- **Root cause:** `agent.ci_wait_rewake_minutes` defaults to 5 (`~/github/aiur/src/lib/aiur/config/schema/agent.ex:251`). Core's `.aiur/config` does not set it; open-games set it to 120 on 11-21 for the same reason (`~/games/open-games/.aiur/config:68`). Core CI takes 25–35 min, so every run is "late" five times over.
- **Fix:** now: `ci_wait_rewake_minutes: 45` in core's config (hot-reloads). Properly: the daemon polls the check runs itself and wakes the worker only on a terminal result; the default should follow the repo's measured CI p90.
- **Layer:** executor-host (config, today), aiur (default and daemon-side check).
- **Saving:** measured 21 slot-minutes per ticket returned to the queue, about 50 agent turns and 250–500 GitHub calls per 22 tickets.

### F8. GitHub budget exhaustion blocks the worker's own `gh` calls (machine)

- **Measured:** #1294 shared menu: work, review and stills were done by 13:33; the PR opened at 15:30. For most of those 117 min `gh pr list`/`gh pr create` hung or hit aiur's governed deadline (35 "governed gh call exceeded" lines in its rollouts), the worker reached the no-op turn limit at 14:43, and the retry found the PR path at 15:29. #1284 asset cache: 16 such lines. Seven tickets have a git/gh call over 45 s.
- **Evidence:** rollout results at 14:47 (`Exit code 124`), 14:49 ("aiur: governed gh call exceeded 45s deadline; terminated process group"), 14:50 (`progress.checkin` "PR blocked, governed gh hangs on pulls endpoint"); on #1298 the wake prompt carries `{:aiur, :locally_held, %{reason: :shared_budget, resource: "core", reset_at: …}}`.
- **Root cause:** workers, the daemon and the Executor share one GitHub identity and one 5,000/h budget; aiur's broker holds calls when the shared budget is low. F7's wake turns spend that budget on nothing.
- **Fix:** F7 first. Then a separate GitHub App identity for workers (already Kevin's stated order), and PR create as a daemon-side action that queues and retries instead of a worker `gh` call.
- **Layer:** aiur, executor-host (identity).
- **Saving:** rare but large: 117 min on 1 of 22, smaller hits on 6 more; estimate 5–8 min per ticket averaged.

### F9. Orphaned claims lose an hour or more (queue)

- **Measured:** 2 of 22. #1261 games-list logo: one command sat 38 min from 00:14 (host at load 260, swap full at 00:20Z), the claim was released at 01:02 and re-dispatched at 02:13: 79 min with no activity. #1548 publish sandbox fix (a P0): worker lost at 21:09 after a core restart, never re-dispatched; the Executor finished it by hand from the leftover diff at 23:29 (140 min).
- **Evidence:** issue comments "Released orphaned in-progress claim to todo" (01:02:46Z, 21:09:40Z); Executor comment on #1548 at 22:35 ("always declined as fleet_capacity while freed slots go to other tickets"); alert `dispatch.candidate_declined … :handoff_hold`.
- **Root cause:** a released orphan goes to the back of the todo queue with no priority, and a restart can leave it behind a handoff hold.
- **Fix:** re-dispatch a released orphan first, keeping its workspace; alert when a `priority:1` ticket is declined for more than 15 min with free slots.
- **Layer:** aiur.
- **Saving:** about 10 min per ticket averaged (219 min ÷ 22).

### F10. A red main and a known flake block unrelated tickets (rework)

- **Measured:** #1551 border blend lost 72 min because the New Game smoke was already failing on main; its worker fixed main's test inside its own CSS PR ("Register instance daemon in New Game smoke"). #1552 font filters lost 90 min to the build-chat screenshot flake (core #1508) and two extra CI runs.
- **Evidence:** worker comment on #1551 at 22:44:59Z: "The same two tests fail on main at this PR's base c6b3be16 (run 46188826354) and on unrelated #1555". `no_op_rework` alert on #1552 at 23:15:35Z. 02c: 53 % of main CI runs are cancelled by the next merge, so main is rarely seen green or red.
- **Root cause:** nothing watches main. `concurrency: cancel-in-progress` applies to pushes to main too, a PR that breaks a test outside its own run merges, and the next PRs pay.
- **Fix:** (a) Do not cancel main runs (`cancel-in-progress: ${{ github.event_name == 'pull_request' }}`). (b) When main goes red, file one P0 ticket and tell red-CI workers on other PRs "main is red on <test>, wait or rebase", instead of a rework turn each. (c) Quarantine a test that fails then passes on the same sha twice in a day (a tagged skip plus a ticket), so a flake costs one rerun, not a rework round.
- **Layer:** core (a, c), aiur (b).
- **Saving:** 162 min over 22 tickets here, about 7 min per ticket; more on bad days.
- **This answers "can we stop broken things blocking bug fixes" for core:** today one broken test on main turns every open PR red until someone notices.

### F11. Web deploy cap (queue, by policy)

- **Measured:** services on → web live median 10 min for the 13 web PRs, but 109 min for #1551 and 33 min for #1325 (the hourly Netlify cap and quiet hours).
- **Cause:** Kevin's rule (one web deploy an hour, none 23:00–05:00 Pacific). Not a defect; listed so the 5 h has no unexplained minutes.
- **Option:** serve the app from the NUC for the family and keep Netlify for the public site, if the cap starts to matter. Layer: executor-host. Kevin's call.

### F12. "Verified working" is not a stage any ticket passes

- **Measured:** the post-deploy QA hook writes a per-sha log for 52 builds; its last write is a median 14 min after `services on` (p90 45). 34 passed and 18 failed `qa-review-e2e`. The last lines of `executor/qa-review-hook.log` show `qa-game-boot`, `qa-game-play` and `qa-new-game-e2e` at `exit=1` run after run.
- **Cause:** the hook checks the deploy, not the ticket; a red result is not tied to the merge that caused it, and nothing reopens a ticket.
- **Fix:** record per deploy which merges it contained and the check result; a check that turns red on a deploy opens one ticket naming those merges. A ticket's "live and checked" time then exists.
- **Layer:** core (hook output), executor-host.
- **Saving:** none in minutes; it makes the last stage of the timeline measurable.

### What is already fast

- Filed → `agent:todo`: 0–1 min (20 min once, #1551).
- Dispatch → first worker record: 0.9 min median, 2.8 max.
- PR opened → CI starts: 4–6 s. No runner queue.
- Green → merged: 2 min median, 4 max.
- Last commit → PR opened: 4 min median (the outliers are F8).

## What the 5 h could be

Estimates for the median clean ticket if F2, F3, F5, F7 and F4 land (F1 improves as a side effect):

| stage | now (median) | after | how |
|---|---|---|---|
| todo → dispatched | 99 | 40–60 | F7 frees a fifth of slots, F4 shortens turns, PC capacity |
| dispatched → PR opened | 84 | 55–65 | F4 |
| PR opened → green | 44 | 12–25 | F5, F6 |
| green → merged | 2 | 2 | |
| merged → services on | 60 | 5–8 | F2, F3 |
| **filed → live** | **about 290–355** | **about 115–160** | |

That is roughly 2–2.7 h instead of 5–6 h, with the slot wait still the largest piece.

## Gaps

- The sample is 22 tickets, 16 of them from three low-capacity days on Claude workers. Slot waits on a normal Codex day are probably shorter; local build times probably similar.
- Codex rollouts do not expose command wall time (commands yield and are polled), so local machine minutes for #1446 and #1495 are missing.
- "No worker activity while in progress" (median 3.5 min, up to 30) mixes background test waits and real stalls; I did not separate them.
- Commit times are committer dates, not push times.
- Ask → filed is unmeasured.
- Decline reasons exist only from 11-26; for the 11-23/24 tickets the slot wait is attributed to the cap from config backups and worker counts, not from a logged reason.
- The QA hook lines carry no timestamps; the 14-min figure is from log file modification times.
- Savings are estimates from the measured waits; none was tested.

## Appendix: per-ticket timelines

Segments of 4 min or more, UTC. Shorter segments are left out, so the rows do not add up to the total.

**#1261 Games list: larger logo, never-disabled Play/Edit, branded loading scr (PR #1271)**

- 11-22 23:06 · 50 min · queue: todo, waiting for dispatch
- 11-22 23:57 · 6 min · work: agent thinking/editing
- 11-23 00:04 · 11 min · work: agent thinking/editing
- 11-23 00:15 · 38 min · machine: git/gh call >45 s
- 11-23 00:55 · 8 min · queue: no worker activity (label in-progress)
- 11-23 01:03 · 71 min · queue: no worker activity (label todo)
- 11-23 02:20 · 9 min · machine: local test
- 11-23 02:31 · 33 min · machine: CI running
- 11-23 03:05 · 108 min · queue: merged, auto-update has not looked yet
- 11-23 04:53 · 29 min · machine: stack install+build+restart
- 11-23 05:22 · 11 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1264 Make the web deploy fast: build only what changed, verify after upload (PR #1275)**

- 11-22 23:56 · 158 min · queue: todo, waiting for dispatch
- 11-23 02:34 · 8 min · work: agent thinking/editing
- 11-23 02:42 · 4 min · queue: no worker activity (label in-progress)
- 11-23 02:49 · 4 min · machine: local test
- 11-23 03:00 · 14 min · work: agent thinking/editing
- 11-23 03:17 · 17 min · work: agent thinking/editing
- 11-23 03:37 · 33 min · machine: CI running
- 11-23 04:11 · 28 min · rework queue: no worker activity (label rework)
- 11-23 04:39 · 5 min · rework work: agent thinking/editing
- 11-23 04:44 · 25 min · rework machine: CI running
- 11-23 05:10 · 53 min · queue: merged, auto-update has not looked yet
- 11-23 06:06 · 5 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1269 Edit page: remove the portrait/landscape toggle, follow the device ori (PR #1277)**

- 11-23 02:03 · 82 min · queue: todo, waiting for dispatch
- 11-23 03:25 · 4 min · work: agent thinking/editing
- 11-23 03:31 · 4 min · work: agent thinking/editing
- 11-23 04:14 · 7 min · machine: local build-typecheck
- 11-23 04:21 · 4 min · work: agent thinking/editing
- 11-23 04:25 · 6 min · machine: local verify-capture
- 11-23 04:31 · 5 min · work: agent thinking/editing
- 11-23 04:39 · 26 min · machine: CI running
- 11-23 05:07 · 56 min · queue: merged, auto-update has not looked yet
- 11-23 06:03 · 4 min · machine: stack install+build+restart
- 11-23 06:07 · 5 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1270 Edit page chat: messages never appear; wire it to an agent conversatio (PR #1276)**

- 11-23 02:04 · 101 min · queue: todo, waiting for dispatch
- 11-23 03:47 · 6 min · work: agent thinking/editing
- 11-23 04:06 · 5 min · work: agent thinking/editing
- 11-23 04:17 · 26 min · machine: CI running
- 11-23 04:44 · 7 min · rework queue: no worker activity (label rework)
- 11-23 04:51 · 11 min · rework machine: local test
- 11-23 05:08 · 9 min · rework machine: CI running
- 11-23 05:20 · 6 min · rework work: review subagents
- 11-23 05:31 · 34 min · rework machine: CI running
- 11-23 06:05 · 62 min · queue: merged, auto-update has not looked yet
- 11-23 07:07 · 5 min · machine: stack install+build+restart

**#1272 Post-deploy check plays each game to a first frame and one input (PR #1286)**

- 11-23 02:39 · 122 min · queue: todo, waiting for dispatch
- 11-23 04:49 · 4 min · work: agent thinking/editing
- 11-23 05:00 · 7 min · work: agent thinking/editing
- 11-23 05:11 · 4 min · work: agent thinking/editing
- 11-23 05:16 · 8 min · machine: local build-typecheck
- 11-23 05:25 · 15 min · machine: local build-typecheck
- 11-23 05:40 · 6 min · work: agent thinking/editing
- 11-23 05:46 · 7 min · machine: local build-typecheck
- 11-23 05:56 · 4 min · work: review subagents
- 11-23 06:14 · 4 min · work: review subagents
- 11-23 06:25 · 14 min · queue: no worker activity (label in-progress)
- 11-23 06:40 · 4 min · machine: local test
- 11-23 06:45 · 4 min · queue: no worker activity (label in-progress)
- 11-23 06:54 · 4 min · queue: no worker activity (label in-progress)
- 11-23 06:59 · 9 min · machine: CI running
- 11-23 07:09 · 26 min · machine: CI running
- 11-23 07:38 · 5 min · queue: merged, auto-update has not looked yet
- 11-23 07:43 · 8 min · machine: stack install+build+restart

**#1280 SDK: in-game menus work with the on-screen controller, keyboard and ga (PR #1288)**

- 11-23 05:01 · 97 min · queue: todo, waiting for dispatch
- 11-23 06:38 · 6 min · work: agent thinking/editing
- 11-23 06:44 · 5 min · machine: local test
- 11-23 06:56 · 8 min · machine: local test
- 11-23 07:08 · 6 min · work: agent thinking/editing
- 11-23 07:14 · 9 min · machine: local test
- 11-23 07:27 · 6 min · machine: local test
- 11-23 07:37 · 23 min · machine: CI running
- 11-23 08:18 · 34 min · rework machine: CI running
- 11-23 08:55 · 8 min · queue: merged, auto-update has not looked yet
- 11-23 09:03 · 9 min · machine: stack install+build+restart

**#1281 Playable slices: any game starts at any moment, embedded in reviews (PR #1290)**

- 11-23 05:07 · 127 min · queue: todo, waiting for dispatch
- 11-23 07:15 · 6 min · work: agent thinking/editing
- 11-23 07:24 · 10 min · machine: local test
- 11-23 07:34 · 4 min · work: agent thinking/editing
- 11-23 07:38 · 6 min · machine: local test
- 11-23 07:45 · 9 min · machine: local test
- 11-23 07:54 · 10 min · machine: local build-typecheck
- 11-23 08:04 · 4 min · machine: local test
- 11-23 08:13 · 5 min · machine: local test
- 11-23 08:19 · 22 min · machine: local test
- 11-23 08:45 · 4 min · work: review subagents
- 11-23 08:51 · 4 min · work: agent thinking/editing
- 11-23 09:11 · 5 min · machine: local test
- 11-23 09:19 · 4 min · machine: git/gh call >45 s
- 11-23 09:26 · 29 min · machine: CI running
- 11-23 09:56 · 42 min · queue: merged, auto-update has not looked yet
- 11-23 10:38 · 29 min · machine: stack install+build+restart
- 11-23 11:07 · 10 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1283 Local captures use the games host's CSP; publish fails CSP violations (PR #1292)**

- 11-23 05:19 · 141 min · queue: todo, waiting for dispatch
- 11-23 07:41 · 6 min · work: agent thinking/editing
- 11-23 07:47 · 9 min · machine: local build-typecheck
- 11-23 07:56 · 7 min · machine: local test
- 11-23 08:03 · 6 min · machine: local build-typecheck
- 11-23 08:09 · 4 min · work: agent thinking/editing
- 11-23 08:15 · 8 min · work: agent thinking/editing
- 11-23 08:26 · 6 min · work: agent thinking/editing
- 11-23 08:39 · 8 min · machine: local test
- 11-23 08:49 · 4 min · machine: local test
- 11-23 09:08 · 19 min · queue: no worker activity (label in-progress)
- 11-23 09:28 · 28 min · machine: CI running
- 11-23 10:07 · 6 min · rework machine: CI running
- 11-23 10:13 · 5 min · rework work: agent thinking/editing
- 11-23 10:18 · 10 min · rework machine: CI running
- 11-23 10:28 · 4 min · rework work: agent thinking/editing
- 11-23 10:32 · 7 min · rework machine: CI running
- 11-23 10:40 · 5 min · rework machine: local test
- 11-23 10:46 · 10 min · rework machine: local test
- 11-23 10:56 · 28 min · rework machine: CI running
- 11-23 11:26 · 80 min · queue: merged, auto-update has not looked yet
- 11-23 12:46 · 27 min · machine: stack install+build+restart

**#1284 Shared asset build cache: og-merge and publish stop rebuilding every a (PR #1289)**

- 11-23 05:39 · 124 min · queue: todo, waiting for dispatch
- 11-23 07:44 · 5 min · work: agent thinking/editing
- 11-23 07:50 · 10 min · machine: local test
- 11-23 08:03 · 5 min · machine: local test
- 11-23 08:14 · 10 min · queue: no worker activity (label rework)
- 11-23 08:25 · 8 min · queue: no worker activity (label rework)
- 11-23 08:34 · 9 min · queue: no worker activity (label rework)
- 11-23 08:58 · 4 min · machine: local build-typecheck
- 11-23 09:03 · 6 min · machine: git/gh call >45 s
- 11-23 09:09 · 6 min · queue: no worker activity (label rework)
- 11-23 09:15 · 4 min · machine: git/gh call >45 s
- 11-23 09:20 · 4 min · queue: no worker activity (label rework)
- 11-23 09:27 · 28 min · machine: CI running
- 11-23 09:56 · 42 min · queue: merged, auto-update has not looked yet
- 11-23 10:38 · 29 min · machine: stack install+build+restart

**#1287 Game detail: one row of unique tag icons, room for thumbnails below (PR #1293)**

- 11-23 07:10 · 140 min · queue: todo, waiting for dispatch
- 11-23 09:32 · 8 min · machine: local install
- 11-23 09:43 · 14 min · work: agent thinking/editing
- 11-23 09:57 · 7 min · machine: local test
- 11-23 10:05 · 15 min · machine: local test
- 11-23 10:21 · 15 min · machine: local test
- 11-23 10:37 · 4 min · machine: local test
- 11-23 10:47 · 8 min · machine: local test
- 11-23 10:58 · 30 min · queue: no worker activity (label in-progress)
- 11-23 11:30 · 15 min · machine: local test
- 11-23 11:45 · 21 min · machine: worker sleep/poll loop
- 11-23 12:08 · 13 min · machine: CI running
- 11-23 12:22 · 89 min · rework queue: no worker activity (label rework)
- 11-23 13:54 · 14 min · rework machine: local test
- 11-23 14:09 · 4 min · rework machine: local test
- 11-23 14:14 · 31 min · rework machine: CI running
- 11-23 14:46 · 27 min · queue: merged, auto-update has not looked yet
- 11-23 15:13 · 11 min · machine: stack install+build+restart
- 11-23 15:24 · 11 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1294 One shared top-right menu for every game (Blobs shows the old one) (PR #1301)**

- 11-23 12:11 · 4 min · work: agent thinking/editing
- 11-23 12:15 · 5 min · machine: local build-typecheck
- 11-23 12:23 · 10 min · machine: local verify-capture
- 11-23 12:37 · 4 min · work: agent thinking/editing
- 11-23 12:41 · 7 min · machine: worker sleep/poll loop
- 11-23 12:48 · 7 min · work: agent thinking/editing
- 11-23 12:57 · 10 min · machine: local build-typecheck
- 11-23 13:08 · 5 min · machine: local test
- 11-23 13:13 · 6 min · work: agent thinking/editing
- 11-23 13:25 · 5 min · work: agent thinking/editing
- 11-23 13:36 · 4 min · machine: git/gh call >45 s
- 11-23 13:40 · 12 min · machine: worker sleep/poll loop
- 11-23 13:52 · 4 min · machine: git/gh call >45 s
- 11-23 13:56 · 4 min · machine: worker sleep/poll loop
- 11-23 14:00 · 4 min · machine: git/gh call >45 s
- 11-23 14:05 · 4 min · machine: git/gh call >45 s
- 11-23 14:12 · 4 min · machine: worker sleep/poll loop
- 11-23 14:17 · 4 min · machine: git/gh call >45 s
- 11-23 14:44 · 6 min · machine: git/gh call >45 s
- 11-23 14:51 · 28 min · machine: local test
- 11-23 15:19 · 10 min · machine: local build-typecheck
- 11-23 15:31 · 10 min · machine: local test
- 11-23 15:41 · 23 min · machine: CI running
- 11-23 16:06 · 60 min · queue: merged, auto-update has not looked yet
- 11-23 17:06 · 22 min · machine: stack install+build+restart
- 11-23 17:28 · 4 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1295 Editor: game preview fills the available space at every aspect ratio (PR #1300)**

- 11-23 12:13 · 4 min · queue: todo, waiting for dispatch
- 11-23 12:18 · 5 min · work: agent thinking/editing
- 11-23 12:23 · 8 min · machine: local test
- 11-23 12:31 · 6 min · machine: local build-typecheck
- 11-23 12:38 · 9 min · machine: local test
- 11-23 12:50 · 5 min · machine: local build-typecheck
- 11-23 12:56 · 8 min · work: agent thinking/editing
- 11-23 13:10 · 4 min · machine: worker sleep/poll loop
- 11-23 13:15 · 5 min · machine: local test
- 11-23 13:21 · 8 min · machine: local test
- 11-23 13:36 · 7 min · machine: worker sleep/poll loop
- 11-23 13:51 · 5 min · work: agent thinking/editing
- 11-23 13:56 · 9 min · machine: local test
- 11-23 14:10 · 10 min · machine: worker sleep/poll loop
- 11-23 14:21 · 5 min · machine: worker sleep/poll loop
- 11-23 14:29 · 20 min · queue: no worker activity (label in-progress)
- 11-23 14:52 · 22 min · machine: local test
- 11-23 15:16 · 25 min · machine: CI running
- 11-23 15:42 · 6 min · rework queue: no worker activity (label rework)
- 11-23 15:49 · 10 min · rework machine: local test
- 11-23 16:00 · 4 min · rework machine: local test
- 11-23 16:05 · 16 min · rework machine: local test
- 11-23 16:23 · 4 min · rework machine: local test
- 11-23 16:28 · 12 min · rework queue: no worker activity (label rework)
- 11-23 16:44 · 9 min · rework machine: local test
- 11-23 16:54 · 27 min · rework machine: CI running
- 11-23 17:23 · 39 min · queue: merged, auto-update has not looked yet
- 11-23 18:02 · 7 min · machine: stack install+build+restart
- 11-23 18:09 · 5 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1297 App domains and the games host's frame-ancestors stay in sync (PR #1302)**

- 11-23 12:16 · 184 min · queue: todo, waiting for dispatch
- 11-23 15:21 · 6 min · work: agent thinking/editing
- 11-23 15:40 · 5 min · machine: worker sleep/poll loop
- 11-23 15:59 · 7 min · work: agent thinking/editing
- 11-23 16:06 · 7 min · machine: local test
- 11-23 16:19 · 25 min · machine: CI running
- 11-23 16:46 · 20 min · queue: merged, auto-update has not looked yet
- 11-23 17:06 · 22 min · machine: stack install+build+restart
- 11-23 17:28 · 4 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1298 SDK: games choose when the touch controls show (hide on title, loading (PR #1303)**

- 11-23 13:03 · 200 min · queue: todo, waiting for dispatch
- 11-23 16:33 · 4 min · machine: local test
- 11-23 16:42 · 9 min · machine: local build-typecheck
- 11-23 16:51 · 10 min · machine: local test
- 11-23 17:01 · 4 min · machine: local build-typecheck
- 11-23 17:11 · 6 min · machine: local test
- 11-23 17:18 · 6 min · machine: local test
- 11-23 17:24 · 4 min · work: review subagents
- 11-23 17:31 · 6 min · work: agent thinking/editing
- 11-23 17:37 · 4 min · machine: local test
- 11-23 17:43 · 30 min · machine: CI running
- 11-23 18:15 · 55 min · queue: merged, auto-update has not looked yet
- 11-23 19:10 · 11 min · machine: stack install+build+restart
- 11-23 19:21 · 4 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1320 On-screen controller buttons always show icons, never letters (PR #1331)**

- 11-24 03:33 · 224 min · queue: todo, waiting for dispatch
- 11-24 07:26 · 10 min · machine: local test
- 11-24 07:36 · 4 min · work: agent thinking/editing
- 11-24 07:40 · 8 min · machine: local test
- 11-24 08:02 · 11 min · machine: local test
- 11-24 08:19 · 19 min · machine: CI running
- 11-24 08:42 · 36 min · machine: CI running
- 11-24 09:20 · 115 min · queue: merged, auto-update has not looked yet
- 11-24 11:15 · 35 min · machine: stack install+build+restart

**#1325 Two-way voice works on Kevin's iPhone home-screen app (prod proof + po (PR #1332)**

- 11-24 05:29 · 173 min · queue: todo, waiting for dispatch
- 11-24 08:23 · 7 min · work: agent thinking/editing
- 11-24 08:30 · 12 min · machine: local test
- 11-24 08:51 · 5 min · machine: local verify-capture
- 11-24 08:57 · 6 min · machine: local test
- 11-24 09:03 · 5 min · work: agent thinking/editing
- 11-24 09:13 · 6 min · work: agent thinking/editing
- 11-24 09:20 · 10 min · machine: local build-typecheck
- 11-24 09:30 · 5 min · machine: local test
- 11-24 09:38 · 4 min · work: agent thinking/editing
- 11-24 09:42 · 8 min · machine: local test
- 11-24 09:50 · 8 min · machine: worker sleep/poll loop
- 11-24 10:03 · 37 min · machine: CI running
- 11-24 10:43 · 31 min · queue: merged, auto-update has not looked yet
- 11-24 11:14 · 36 min · machine: stack install+build+restart
- 11-24 11:50 · 33 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1446 Agents open, play and inspect a build in a real browser with a reusabl (PR #1463)**

- 11-27 03:32 · 89 min · queue: todo, waiting for dispatch
- 11-27 05:04 · 47 min · work: agent thinking/editing
- 11-27 05:51 · 19 min · machine: CI running
- 11-27 06:11 · 6 min · rework queue: no worker activity (label rework)
- 11-27 06:19 · 21 min · rework machine: CI running
- 11-27 06:42 · 40 min · queue: merged, auto-update has not looked yet
- 11-27 07:22 · 4 min · machine: stack install+build+restart

**#1495 Standard OGM Back button: host-drawn top-left, in line with and styled (PR #1498)**

- 11-28 02:16 · 14 min · queue: todo, waiting for dispatch
- 11-28 02:31 · 62 min · work: agent thinking/editing
- 11-28 03:33 · 7 min · machine: CI running
- 11-28 03:41 · 49 min · rework queue: no worker activity (label rework)
- 11-28 04:31 · 17 min · rework work: agent thinking/editing
- 11-28 04:48 · 14 min · rework machine: CI running
- 11-28 05:02 · 4 min · rework work: agent thinking/editing
- 11-28 05:06 · 28 min · rework machine: CI running
- 11-28 05:34 · 4 min · person/daemon: green, waiting for merge
- 11-28 05:38 · 13 min · queue: merged, auto-update has not looked yet
- 11-28 05:51 · 39 min · machine: stack install+build+restart
- 11-28 06:30 · 27 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1548 P0: gm publish fails: sandboxed pnpm install cannot write the store's  (PR #1561)**

- 11-28 19:09 · 83 min · queue: todo, waiting for dispatch
- 11-28 20:33 · 5 min · work: agent thinking/editing
- 11-28 20:40 · 10 min · machine: local build-typecheck
- 11-28 20:51 · 7 min · machine: worker sleep/poll loop
- 11-28 20:58 · 5 min · work: agent thinking/editing
- 11-28 21:03 · 6 min · queue: no worker activity (label in-progress)
- 11-28 21:09 · 86 min · queue: no worker activity (label todo)
- 11-28 22:35 · 56 min · queue: no worker activity (label none)
- 11-28 23:31 · 39 min · machine: CI running
- 11-29 00:10 · 28 min · queue: merged, auto-update has not looked yet
- 11-29 00:38 · 19 min · machine: stack install+build+restart

**#1551 UI library: smooth the light/dark border blend on raised-glass buttons (PR #1556)**

- 11-28 20:11 · 21 min · person: filed, not released (no agent:todo)
- 11-28 20:32 · 37 min · queue: todo, waiting for dispatch
- 11-28 21:10 · 5 min · work: agent thinking/editing
- 11-28 21:15 · 10 min · machine: local build-typecheck
- 11-28 21:29 · 6 min · work: agent thinking/editing
- 11-28 21:47 · 4 min · machine: worker sleep/poll loop
- 11-28 21:51 · 4 min · machine: local test
- 11-28 21:55 · 5 min · work: agent thinking/editing
- 11-28 22:02 · 4 min · work: agent thinking/editing
- 11-28 22:11 · 8 min · work: agent thinking/editing
- 11-28 22:19 · 21 min · machine: CI running
- 11-28 22:47 · 10 min · rework machine: local test
- 11-28 23:01 · 10 min · rework queue: no worker activity (label in-progress)
- 11-28 23:11 · 5 min · rework work: agent thinking/editing
- 11-28 23:17 · 35 min · rework machine: CI running
- 11-28 23:52 · 47 min · queue: merged, auto-update has not looked yet
- 11-29 00:39 · 18 min · machine: stack install+build+restart
- 11-29 00:57 · 109 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1552 New Game fonts: descriptive style filters from pre-processing, plus Bo (PR #1557)**

- 11-28 20:16 · 6 min · person: filed, not released (no agent:todo)
- 11-28 20:22 · 46 min · queue: todo, waiting for dispatch
- 11-28 21:10 · 8 min · work: agent thinking/editing
- 11-28 21:20 · 4 min · work: agent thinking/editing
- 11-28 21:25 · 5 min · work: agent thinking/editing
- 11-28 21:46 · 5 min · machine: local test
- 11-28 21:53 · 6 min · work: agent thinking/editing
- 11-28 22:03 · 9 min · machine: local test
- 11-28 22:12 · 7 min · machine: local build-typecheck
- 11-28 22:19 · 4 min · machine: local test
- 11-28 22:26 · 68 min · machine: CI running
- 11-28 23:37 · 4 min · rework machine: local install
- 11-28 23:41 · 6 min · rework machine: local test
- 11-28 23:51 · 7 min · rework work: agent thinking/editing
- 11-28 23:58 · 7 min · rework machine: local test
- 11-29 00:05 · 4 min · rework work: agent thinking/editing
- 11-29 00:09 · 10 min · rework machine: local install
- 11-29 00:20 · 9 min · rework queue: no worker activity (label rework)
- 11-29 00:29 · 4 min · rework machine: local test
- 11-29 00:34 · 30 min · rework machine: CI running
- 11-29 01:07 · 46 min · queue: merged, auto-update has not looked yet
- 11-29 01:53 · 38 min · machine: stack install+build+restart
- 11-29 02:31 · 15 min · queue/machine: web deploy (hourly cap, Netlify build)

**#1554 OGM API's aiur event reads make the games daemon replay its whole jour (PR #1563)**

- 11-28 21:22 · 67 min · queue: todo, waiting for dispatch
- 11-28 22:30 · 7 min · work: agent thinking/editing
- 11-28 22:37 · 13 min · machine: local test
- 11-28 22:54 · 10 min · machine: local build-typecheck
- 11-28 23:04 · 5 min · work: agent thinking/editing
- 11-28 23:14 · 10 min · machine: local install
- 11-28 23:25 · 15 min · machine: local test
- 11-28 23:46 · 5 min · machine: local test
- 11-28 23:51 · 6 min · machine: local build-typecheck
- 11-28 23:58 · 30 min · machine: CI running
- 11-29 00:30 · 8 min · queue: merged, auto-update has not looked yet
- 11-29 00:38 · 19 min · machine: stack install+build+restart

## Verification

2026-11-29, second reader, read-only. Each finding was re-derived from the raw data where possible: `../notes/02-label-intervals-core.csv`, `../notes/02c-core-runs.csv`, `../notes/02b-core-prs.csv`, `executor/auto-update.log`, `executor/auto-update.sh`, `executor/qa-review-hook.log`, `.github/workflows/ci.yml` on origin/main (27ce5f4cc), the running aiur source (`~/.aiur/ogm-release-src`, 191c6493d), the cached issue timelines and rollout extract in `~/.cache/ogm-cycle-time/median/`, and 8 GitHub calls for failing CI jobs. Scripts: `~/.cache/ogm-cycle-time/v10/`.

| # | finding | verdict | what changed |
|---|---|---|---|
| F1 | 99 min for a worker slot | corrected | Wait is right; the hand-set cap was not always the limit |
| F2 | 30–42 min before the deploy loop looks | confirmed | Reproduced on 277 merges |
| F3 | Full install and build on every merge | corrected | Install is 15 s and `tsc -b` is already incremental; saving is smaller |
| F4 | Cold local builds, 27 ten-minute commands | confirmed | 4 of the 27 are sleep loops, 3 are not builds |
| F5 | CI 28 min, every browser suite | confirmed | Reproduced |
| F6 | 45 % red on first run | confirmed | 5–6 cheap reds, not 6–7; a missed 10–24 min inside each red |
| F7 | CI wake turns hold slots | corrected | 41 wake turns, not 52; median 14 min held, not 21 |
| F8 | GitHub budget blocks worker `gh` calls | confirmed (cause medium) | Event verified; budget as the cause is supported, not proven |
| F9 | Orphaned claims | confirmed | Two cases verified; cause in aiur ordering not proven |
| F10 | Red main and a flake | corrected | Both tickets were hit by the same broken test on main |
| F11 | Hourly web deploy cap | corrected | Neither cited example was the cap |
| F12 | No "verified working" stage | confirmed | Stronger than stated: the New Game check never passed |

### F1 slot wait: corrected

- **Numbers hold.** First `agent:todo` → first `agent:in-progress` for the 22 tickets: median 98.9 min, mean 103, range 1.3–224.
- **The cap was not always the limit.** On 11-24 from 03:30Z to 07:10Z core ran 1 worker (2 from 06:30Z) with the cap at 3 and 2–5 tickets ready. That is the window where #1320 controller icons waited 224 min and #1325 iPhone voice 173 min. The hourly logs for that day say why: "Codex until 11-25 16:28Z, and the Claude worker login is at 96%" (`docs/meta/2026-11-24/1210.md`) and "both daemons were held by their own CPU PSI gate (89.5% > 88%) at load 61" (`docs/meta/2026-11-23`). So the limits were provider quota and aiur's own load gate, with the cap third.
- **Effect on the fix.** Raising the cap or freeing slots does nothing while the load gate or a provider limit holds dispatch. Lower host load (F4) and more provider capacity (PC, a second login) are the levers. The 20–40 min saving stays an estimate that cannot be checked.
- On 11-23 the label count shows 4–5 tickets in progress at 04–08Z against a cap of 2–3. The in-progress label includes wake turns, so label counts overstate live workers.

### F2 deploy loop: confirmed

- 277 core merges 11-20 → 11-29 (the report had 242; more have merged since): merged → next "main != stack" line median 30.4 min, p75 51.5, p90 83.4, max 285.5. Gaps between those lines: median 80 min, p75 125.
- Code: `sleep 1800` is at `auto-update.sh:119`; the serial call `update_aiur; update_ogm; bump_open_games` is at line 117 (the report says 116).
- **The body, measured (new):** the games core bump takes a median 18 min (p90 51, max 95; 21 of 85 over 30 min). The web deploy runs inline, median 11.6 min (p90 27). The aiur build runs first and inline: 83 min on 11-28 (21:46Z → 23:09Z) and 37 min on 11-29 (04:19Z → 04:57Z), and no core deploy can start while it runs.
- Not already built: the only OGM systemd units are auto-update, host-steps, drive-sync, review-relay and five timers; none watches main.
- The fix removes the wait. One gap: a merge that lands during a build still waits for that build, so the floor is the F3 time, not zero.

### F3 stack rebuild: corrected

- **Numbers hold.** Noticed → services on, per merge: median 10.3 min, p75 19.1, p90 28.9, max 48.8. Per deploy cycle (131 cycles): median 7.5 min. Daily medians 4.0 (11-26) to 23.7 (11-24).
- **The cause is not a full install plus a full build.** One cycle timed live at load 40 (noticed 19:37:16Z, services on 19:45:20Z, 8.1 min): install about 20 s (`ogm-stack.install.log`: "Done in 15.3s"), build 6.1 min, voice host build 0.8 min, restart 0.9 min. 33 of the package builds are `tsc -b`, which already skips unchanged code. The fixed cost is the steps that are not incremental (the `apps/web` build inside `packages/gm-verify`'s `build:unlocked`, `services/api` `build:starters`, the `packages/sdk` build script, each run more than once per build) plus host load.
- **Saving.** "Skip the install" saves about 15 s. A changed-only filter saves most of the 6 min only when the change misses `contracts`, `sdk` and `gm-verify`. A fair estimate is 3–6 min at the median and 10–20 min on loaded days, not 8–14 min at the median.

### F4 local builds and tests: confirmed

- 27 commands of 9.8–10.2 min on 16 of the 22 tickets, reproduced from the rollout extract. Of the 27: 4 are sleep or poll loops waiting on something else, 1 set its own `timeout 590`, 1 is a tree-wide `grep -r` (#1294 shared menu, 12:57Z) and 1 a Python file walk. About 20 are builds, typechecks or tests.
- `.aiur/hooks` `after_create` is a `git clone` with no install or build: verified. The 1.7–2.5 min runner build: verified (build step of the browser job, 8 runs, median 1.7, max 2.5).
- No `check:changed` or similar exists in core's `package.json`; the only git hook is a prettier pre-commit. The fix is not already built.
- Not checked: whether a command cut off at 10 min loses its work or keeps running.

### F5 CI time: confirmed

- 8 green runs: browser job median 28.0 min, its test step 25.9; workspace job 19.1. The 22 tickets: 39 runs (21 + 1 green, 11 red, 5 + 1 cancelled, counting #1548's two from the report), 9 tickets with one run, PR opened → last green median 48.8 min by my match (report: 44).
- `ci.yml`: 11 browser paths, 16 packages with `test:browser`, `--workspace-concurrency=1`, three jobs that each build. All verified.
- [14 Core CI](14-core-ci.md) has the per-package split this finding lacks: `apps/web` Playwright 9–13 min and `packages/gm-cli` browser 9.3 min are most of it, so the shard plan must split those two, not only split by package.

### F6 red first run: confirmed, with one missed wait

- 10 of 22 red on the first finished run; first red → merge 32–145 min, median 86, 38.6 averaged over 22. Reproduced.
- Failing jobs fetched for 6 runs: #1264 fast web deploy, #1270 edit-page chat, #1280 in-game menus and #1446 browser journeys failed in the workspace job; #1495 Back button in all three; #1287 game detail tags in workspace and browser. That is 5 clearly cheap reds and 1 mixed, not "six or seven".
- **The "under 3 min" gate is doubtful.** #1446's skill line cap failed inside a unit-test step that ran 14 min on a runner (05:56Z → 06:10Z). Changed-package unit tests for `gm-cli` take 7.4 min on a runner and several times that on the NUC. The fast gate needs the content checks (skill caps, codegen freshness) pulled out of the unit suites to meet its target.
- **Missed inside this finding:** a red result is reported only when the slowest job ends. #1264: the unit test failed at 03:45:54Z, the run reported at 04:10:20Z (24 min of dead wait). #1270: 11 min. #1280: 10 min. A fail-fast `required` job gives that back.
- Rework order in aiur (`dispatch_policy.ex:126`): priority, then fixer tickets, then queue position, then filing time. There is no rank for "has an open PR and a red run", so fix (c) is not built. An older ticket in rework does go ahead of newer ready tickets at the same priority.

### F7 CI wake turns: corrected

- The setting, its default of 5, the open-games value of 120 and its absence from core's config: all verified (`config/schema/agent.ex:239` in the running source, `:251` in `~/github/aiur`, which is an older checkout).
- **Count.** `ci-wait` → `in-progress` before merge happens 41 times across the 22 tickets (median 2, max 5). 39 of the 41 start 5–8 min after `ci-wait` began, which matches the 5-min timer. The report's 52 counts every removal of the `ci-wait` label, including red results that go straight to rework.
- **Minutes.** In-progress time after those wakes totals 440 min, 18 % of the sample's in-progress time, median 14 min per ticket (report: 455 and 21). It is an upper bound for waste: when the wake turn is still open as CI turns red, the same interval holds the real fix (#1280 in-game menus 34 min, #1283 CSP captures 53 min).
- The wake prompt, the 18:07Z rate-limit line and the `shared_budget` hold on #1298 touch-control layouts: verified in its rollouts.
- **The fix works, with two notes.** aiur already polls CI itself (`events/github_ci_poller.ex`); the rewake is only its fallback, so the "proper" fix is a default change, not a new poller. The same setting also times the draft-PR stall alert (`ci_wait_draft_stall.ex:50`), so 45 delays that alert to 45 min.

### F8 GitHub budget: confirmed, cause medium

- #1294 shared menu: the no-op comment at 14:43:05Z is in its timeline; the "governed gh call exceeded" text is in 2 of its rollout files (61 string hits, which double-count tool results); `locally_held … shared_budget` appears 9 times. #1284 asset cache: 27 hits.
- Not proven: that every 45 s deadline was a budget hold and not a slow call on a host at load 80–150.

### F9 orphaned claims: confirmed

- Both "Released orphaned in-progress claim" comments (11-23 01:02:46Z, 11-28 21:09:40Z) and the Executor's 22:35Z comment on #1548 publish sandbox fix are in the cached timelines. Label gaps match: #1261 games-list logo back in todo 01:02Z → 02:13Z, #1548 from 21:09Z until the Executor merged it.
- #1261's orphan was caused by the host (load 260, swap full), so its fix is host load, not queue order. Why #1548, a P0, was not re-dispatched is not shown by any log I could read; "no priority for a released orphan" is a guess.

### F10 red main: corrected

- Main did fail at c6b3be16 (run 46188826354, 20:54Z → 21:17Z) and 51 % of main runs since 11-20 were cancelled (142 of 277; report: 53 %).
- **#1552 font filters was hit by the same broken test, not only the flake.** The log of its rerun (ended 23:33Z) shows `e2e/local-stack.case.ts:74` "New Game at 390x844" and "844x390" failing: the test #1551 border blend reported as red on main. Its first attempt failed at 22:53Z and the rerun started at 23:15Z, so the "68 min" run is 27 min, 22 min idle, 18 min.
- **Main's failure was not hidden by a cancel.** The red run finished and nothing acted on it for about two hours; main was next green at 23:38Z (371aabc1). So fix (a) alone would not have helped here. The part that matters is (b): one owner and one ticket when main goes red, and no rework turn for PRs that fail only on that test.
- Cost is at least 162 min over these two tickets, and one more PR (#1555) is named in the worker's comment.

### F11 web deploy cap: corrected

- The 13-PR median of 10 min is the deploy script's own run time. Services on → "web deployed" in the same cycle: median 11.6 min, p90 27 (48 deploys). That is machine wait, not policy.
- **#1551 border blend, 109 min:** the log says `2026-11-29T00:56:52Z ogm: web deploy FAILED, will retry`, 3 s after services on, at 16:56 Pacific. The retry only runs on the next loop pass, which found a new main and rebuilt first; the deploy landed at 02:45Z. Cause: a failed deploy plus the slow loop (F2).
- **#1325 iPhone voice, 33 min:** no "deferred" line; the deploy itself ran 32 min (11:50Z → 12:22Z).
- Web deploys failed 8 times since 11-20, 6 of them on 11-28/29. The cap did defer 25 deploys, but this finding does not measure what that cost.

### F12 no verified stage: confirmed

- 52 per-build logs: verified. The hook log has no timestamps: verified.
- Tally of every result line in `executor/qa-review-hook.log`: `qa-new-game-e2e` failed 41 times and never passed; `qa-games-cache` failed 30 of 43; `qa-voice-e2e` 22 of 34; `qa-game-play` 22 of 51; `qa-review-e2e` passed 52, failed 30 (the report's 34 and 18 count builds, not lines).
- The 14-min timing rests on file times only, as the report says.

### Waits this lens missed

1. **Core changes reach games hours later.** "Live" here means the stack services. For SDK, host and template changes the game only gets them when the core bump PR merges in open-games. Merged → games pin: median 231 min, p75 546 (136 merges with a pin in `02b-core-prs.csv`); 202 min for 15 of the 22 sample PRs. #1280 in-game menus, #1298 touch-control layouts and #1320 controller icons are this kind.
2. **"Services on" is logged even when a service is down.** `auto-update.sh:58` logs "service X DOWN after restart" and line 76 then logs "services on" regardless. Since 11-20: api DOWN 25 times, rooms 12, voice-host 8 (example 11-24 11:49:38Z, then "services on" at 11:50:36Z). The check waits 20 s, so some may be slow starts under load; either way the "live" timestamp is not proof.
3. **Red CI results wait for the slowest job** (10–24 min, see F6).
4. **A push while CI runs restarts the 28-min clock.** Six cancelled runs in the sample ran 126 min in all before being thrown away (#1283 CSP captures 34, #1270 edit-page chat 24, #1320 controller icons 24, #1495 Back button 22, #1272 post-deploy check 11, #1548 11).
5. **A failed first attempt sat 22 min before its rerun** (#1552 font filters, 22:53Z → 23:15Z).
6. **Failed web deploys retry only on the next loop pass** (see F11).
7. **The aiur build blocks core deploys** for 40–85 min, up to four times a day (see F2).
8. **First commit → PR opened is a median 29 min** (in the report's F6 text, not a finding). CI could run during it with a draft PR.

Not measured by either pass: ask → filed, Codex workers' local command time, and whether a ticket's change worked for Kevin on his phone.
