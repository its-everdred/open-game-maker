# 02c. CI cycle time: GitHub Actions, 2026-11-15 to 2026-11-29 UTC

Repo: its-everdred/open-game-maker (core). Window: runs created 2026-11-15T00:00Z to 2026-11-29T18:25Z (the moment of measurement). Read-only; nothing was rerun or relabelled. Raw run list: `notes/02c-core-runs.csv` (2,494 rows, one per run, latest attempt; `run_attempt` filled for `ci` pull_request runs only).

## Sources (commands)

- **[L] run list:** `gh run list --repo its-everdred/open-game-maker --limit 1000 --created <range> --json databaseId,name,event,status,conclusion,createdAt,startedAt,updatedAt,headSha,headBranch,workflowName,number,displayTitle,workflowDatabaseId`, ranges 11-15..11-18, 11-19, 11-20, 11-21, 11-22 (one day each, because 11-19..11-22 hit the 1,000 cap), 11-23..11-26 and 11-27..11-29. Deduplicated by id: 2,494 runs. `gh run list` has no `attempt` field, and it shows only the latest attempt of each run.
- **[A] attempts:** `gh api 'repos/its-everdred/open-game-maker/actions/workflows/ci.yml/runs?event=pull_request&created=2026-11-15..2026-11-29&per_page=100&page=1..9'` (fields: `run_attempt`, `run_started_at`): 847 runs, the same set as [L].
- **[J] jobs sample:** `gh api 'repos/its-everdred/open-game-maker/actions/runs/<id>/jobs?filter=all&per_page=100'` for 25 runs: 17 reruns (the longest gaps and every run with 3 or more attempts) and 8 ordinary runs (seeded random, one every other day).
- All arithmetic: `python3 -I` over those JSON files. Medians and p90 are linear-interpolated.

## Workflows

The repo has two workflows that ran in the window: `ci` (jobs: detect changes, workspace, browser tests, ops shell tests, voice host, `required`) and `ci-python`. Both run on `pull_request` and `push` to main. No `merge_group` runs. `publish-core-packages` did not run.

| workflow | event | runs | success | failure | cancelled | in progress | red rate* | wall run time median / p90 / max (min) | total wall h |
|---|---|---|---|---|---|---|---|---|---|
| ci | pull_request | 847 | 451 | 223 | 170 | 3 | 33.1 % | 21.8 / 31.1 / 46 | 291.0 |
| ci | push (main) | 400 | 156 | 32 | 211 | 1 | 17.0 % | 18.9 / 30.3 / 46 | 120.0 |
| ci-python | pull_request | 847 | 847 | 0 | 0 | 0 | 0 % | 0.3 / 0.4 / 1 | 4.2 |
| ci-python | push | 400 | 400 | 0 | 0 | 0 | 0 % | 0.3 / 0.4 / 0 | 2.0 |

*Red rate = failure / (success + failure), final attempt only. Source [L]; **exact**. A `ci` success alone takes 25.1 min median, 32.9 p90 (exact, [L]).

- **Red rate on first attempt (PR):** about 40 %. The 223 final failures plus about 52 runs that failed and then went green on a rerun (see Flakes), out of about 674 PR runs that were not cancelled. **Estimate**: attempt-1 conclusions are known only for the 17 sampled reruns.
- **Main is red after 17 % of merges, and 53 % of main CI runs never finish** (211 of 400 were cancelled). `concurrency: group: ci-${{ github.event.pull_request.number || github.ref }}` with `cancel-in-progress: true` puts every push to main in one group, so each merge cancels the CI of the merge before it. Source [L] and `.github/workflows/ci.yml` on origin/main; **exact**.
- **PR cancellations:** 170 PR runs (78 wall hours) were superseded by a newer push to the same PR, through the same concurrency rule. **Exact** ([L]).
- **ci-python** costs nothing: about 20 s, never red.

### Queue time

- **Run level (createdAt to startedAt) shows no queue.** On attempt 1, `startedAt` equals `createdAt` for every run (p90 0.0 min; push max 0). The only non-zero values are the 70 reruns, where `startedAt` is the start of the latest attempt. All 44 runs with a gap over 30 min, and all 70 with a gap over 0.5 min, have `run_attempt` > 1 ([L] + [A]; **exact**). They are rerun lag, not GitHub queueing.
- **Job level (job created_at to started_at):** the maximum over every job of all 25 sampled runs (all attempts) is 0.1 min ([J]). **Exact for the sample; a lower bound for the fleet.**
- If a runner queue had formed, the wall time would show it, because the wall time includes job queueing. The longest wall time is 46 min (3 runs: 11-20 00:09Z, 11-28 10:29Z, 11-28 11:42Z), which is the 45-min job timeout. Only 8 runs exceeded 40 min, and they were real timeouts (5 failed, 3 cancelled). **Exact** ([L]).

### Runner hours

Wall time is not runner time, because the jobs run in parallel. In the 25 sampled runs, the sum of job durations divided by the run's wall time was 1.77 at the median (1.16 to 2.66) ([J]).

- `ci`: 411 wall h × 1.77 ≈ **730 runner-h**, plus about 91 extra rerun attempts × about 0.6 runner-h ≈ 55 h. Total ≈ **780 runner-h**. **Estimate.**
- `ci-python`: about 6 runner-h. Each run is one short job (**estimate**).
- A public repo's hosted runners are free, so this costs time, not money.

### Run time is growing

The median wall time of a green PR run rose from 21.9 min (p90 27.3; n = 236) on 11-15..11-21 to 27.9 min (p90 34.1; n = 215) on 11-22..11-29: **+27 %** ([L]; **exact**). In the sample, the `browser tests` job, the longest job, went from 10–14 min (11-15/16) to 27–37 min (11-25..29) ([J]; sample).

## Reruns and flakes

- **Reruns:** 69 completed PR runs had `run_attempt` > 1 (attempt 2: 55, attempt 3: 12, then one each at 4, 5 and 7), for 91 extra attempts. Their final results were 52 success, 11 failure and 6 cancelled ([A]; **exact**). There were no reruns of push runs, since their queue time is always 0.
- **Reruns by day:** 11-18: 13, 11-19: 22, 11-29: 9, 11-17: 6, 11-20 and 11-28: 5 each; other days 0–4.
- **Same sha, new run:** each head sha has exactly one `ci` run per event ([L]: 1,242 sha/event pairs, 1 with more than one run). All fail-then-pass evidence is therefore inside reruns.
- **Flake definition:** a rerun whose attempt 1 had a real job failure (not only cancellations) and whose final attempt passed, with the same sha and no code change.
  - In the 11 sampled reruns that ended green, 9 are flakes and 2 started from an attempt 1 in which every job was cancelled. Those 2 are not counted as flakes.
  - **Exact (sample):** 9 flakes, 28.6 hours lost. Hours lost = attempt-1 `required` job end to final green end ([J]).
  - **Estimate (all):** 9 + 41 unsampled green reruns × 9/11 ≈ **43 flakes**. Hours lost ≈ 28.6 + 22.4 × 0.82 ≈ **47 h** (unsampled lost time = run created to final end − 22 min of attempt-1 run time). The median lost per flake is 0.6 h.
- **Where the flakes are:** across all attempts of the 25 sampled runs, `browser tests` failed 20 times and was cancelled 11 times, many of them at exactly 19–20 min, a step timeout. `workspace` failed 7 times and was cancelled 3 times. `ops shell tests` failed 2 times and was cancelled 2 times ([J]). `browser tests` is the flake source.
- **Most hours lost go to waiting for the rerun, not to the rerun.** The CI rerun itself takes about 20 min. The gap between the red result and the rerun is where the hours go.

| PR branch | run id | attempts | first failing job | hours lost (red end to green end) |
|---|---|---|---|---|
| aiur/350 | 44525956148 | 2 | browser tests | 8.39 |
| aiur/874 | 44229795859 | 2 | workspace (browser cancelled) | 6.11 |
| aiur/843-review-rework | 44177291107 | 4 | browser + workspace | 3.07 |
| aiur/869 | 44516173000 | 2 | browser tests | 2.88 |
| aiur/1361 | 45822384799 | 2 | workspace | 2.59 |
| aiur/781 | 44523023191 | 3 | ops + browser | 2.48 |
| aiur/77 | 44595547893 | 2 | workspace | 1.70 |
| aiur/1416 | 46148963338 | 2 | browser tests | 0.87 |
| aiur/830 | 43896117023 | 3 | workspace | 0.48 |

Source: [J] + [A]; exact.

- **Rerun storms that never went green:** run 44325896730 (11-18) took 7 attempts, all red in `browser tests` (2.2 h of retries). Run 44314465933 (11-18) took 5 attempts, also all red. These were real failures retried as if they were flakes.

## PR wait from last push to green `ci / required`

A `pull_request` run is created when its head is pushed, so run created to final green end approximates last push to green `required` ([L]; **exact** under that proxy):

- All green PR runs (n = 451): **median 25.7 min, p90 37.6 min, max 523 min** (8.7 h, the aiur/350 flake above).
- Green on the first attempt (n = 399): median 24.8 min, p90 32.7 min.
- So about 12 % of green PRs (52 of 451) needed a rerun, and those carry the long tail.
- **PR-blocking wall hours** (sum of created to end over PR runs): 362 h in all; 317 h without the superseded (cancelled) runs. This includes rerun lag. **Exact** ([L]).

## Actions outages (runs queued > 30 min)

**None in the window.** No push run was ever delayed, the job queue was at most 0.1 min in the sample, and no run's wall time went past the 45-min timeout ([L], [J]). The incident in `docs/research/2026-11-29-ops-root-causes/01-incidents.md` ("11-11 Actions runs queued 1 h 40 min") is before this window, so the two sources agree. **Confidence: high for 11-15..11-29.** The only evidence of an outage would be a run that sat queued and was then cancelled before it started, and every cancelled run's wall time is accounted for by concurrency. The 44 apparent "queued > 30 min" runs in a naive createdAt→startedAt reading are all reruns (see Queue time).

## its-everdred/open-games

Sources: `gh run list --repo its-everdred/open-games --limit 1000 --created 2026-11-15..2026-11-20` and `--created 2026-11-21..2026-11-29`, both capped at 1,000. Plus one `runs/46295341878` and one `runs/46295341878/jobs` call.

- **Hosted Actions still create runs there; they do not stop after 11-22.** The repo has at least 2,000 runs in the window (**lower bound**: both ranges hit the cap). There are 46–160 a day through 11-29, the last at 11-29 18:27Z. **Every one ends `failure`**, after 0–128 s (all but 2 under 60 s; none over 60 s after 11-23 15:07Z).
- The sampled run has one job, `required`, which failed in 2 s with no runner assigned. No work runs on GitHub, which matches "hosted Actions off for good". Each push and PR still produces a red `ci` run, which is noise on every Open-Games PR. Real checks run locally through `executor/host-steps.sh` / `og-merge.sh`, which this note does not measure.

## Biggest surprises

1. **On core, CI takes about 25 min. The hours go to the wait before a rerun.** Flakes (mostly `browser tests`) cost about 47 h over two weeks, with a median wait of 0.6 h and up to 8.4 h before someone reran them. No outage occurred in the window.
2. **Main CI is cancelled by the next merge 53 % of the time.** A red main can therefore go unseen, and 17 % of the main runs that did finish were red.
3. **Green PR CI got 27 % slower in a week** (21.9 → 27.9 min median), driven by `browser tests`.
