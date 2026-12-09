# What aiur did for the Blobs priority-1 work, 2026-12-08 to 2026-12-09

Measured at 2026-12-09T05:55Z. All times UTC.

**Start of the clock:** Kevin's voice return on 2026-12-07 (Pacific) became the "2026-12-07 reconciliation". The Executor filed the restore group at **2026-12-08T06:33Z** (22:33 Pacific on the 7th). That filing is t0 below: about **23 h 20 min** before this measurement.

**Sources:** GitHub issue and PR timelines; the games daemon (940a3884be) alerts file, per-ticket event logs and the 1567 relay journal; the core daemon (e110d74831) event log for 2155; `aiur-main agents`; `~/.local/state/ogm/aiur-incidents.jsonl`; the scratchpad `aiur-replies.md`.

**Fleet conditions over the window:**
- Codex (gamebuilder) sat at its usage floor (2–3 % left) from 06:27Z on the 8th, apart from three short recoveries (16:57–16:59, 17:34–17:55, 18:44–20:17). Workers ran on the second Claude login.
- The default Claude login hit its floor at 00:02Z on the 9th.
- The games orchestrator reported "unresponsive" 66 times (06:46Z on the 8th to 05:35Z on the 9th).
- GitHub core quota ran low twice (20:24Z, 21:17Z), and dispatch held for it once ("github_budget_hold").
- Host load ran at 44–100 (Executor notes; og-merge log 05:44Z load 52, 05:52Z load 66).

## Summary

| Ticket | What | Filed | First agent work | Agent working time | Idle / blocked | State now |
|---|---|---|---|---|---|---|
| og 1520 | anime flow end to end | 06:33Z | never | **0** | 23 h 12 min | paused; Claude baseline started 05:46Z |
| og 1521 | restore connected blobs + faces | 06:33Z | never | **0** | 22 h 33 min | paused; Executor PR #1589 opened 05:43Z |
| og 1567 | fighters in the anime HUD | 19:42Z | 21:15Z | 8 h 30 min (about 3 h 10 min of it waiting on captures) | 1 h 31 min before dispatch | draft PR #1574, never marked ready; paused 05:45Z |
| og 1528 | two-account multiplayer proof | 06:34Z | never | **0** | 23 h 11 min (blocked on 1520 and 1521) | paused for the Claude baseline |
| og 1529 | new trailer | 06:34Z | never | **0** | blocked on 1520 and 1521 | queued (priority 3) |
| core 2155 | one menu family | 06:35Z | 08:53Z | about 15 h 30 min | 2 h 07 min before dispatch, 5 h 43 min waiting on Kevin's design verdict | PR #2170 red (browser tests (web)); in ci-wait |

**Bottom line:** in 23 hours, aiur produced no code for three of the four Blobs P1 tickets (1520, 1521, 1528). For the other two (og 1567, core 2155) it pushed 8 and 15 commits. Neither PR has merged.

## Root causes of the idle stretches, ranked by ticket-hours lost

| # | Cause | Tickets | Hours lost | Whose |
|---|---|---|---|---|
| 1 | **Preflight failure on the skills byte budget, then a silent pause.** The labels on 1520 (role:visual, role:ui, design:approved, game:blobs) map 10 mandatory skills totalling 108,034 B. The labels on 1521 total 131,049 B. Our `.aiur/config` sets `agent.skills.preload_max_bytes: 106496`. aiur retried 5 times in 10 minutes and then paused the ticket with `before_run_failure`. It added no `agent:paused` label (GitHub kept showing `agent:in-progress`), raised no Command, and `aiur-main agents` shows only "paused · PauseResume". | 1520, 1521 | 2 × ~23 h = **~46 h** | **Our config** (the budget, plus skills that keep growing: gm-core went from 27,648 to 28,934 B over the day). **aiur defect:** retrying a deterministic failure 5 times, and a pause that is invisible on GitHub and in status. **Our monitoring:** the needs-attention alert was ignored and the wrong diagnosis was recorded. |
| 2 | **A cascade from cause 1.** 1528 and 1529 carry native GitHub blocked-by links to 1520 and 1521 (set at filing, 06:35Z), so dispatch declined them with reason "dependency". | 1528, 1529 | 2 × ~23 h = **~46 h** (pure waiting) | Our planning: multiplayer proof and trailer were chained behind the two tickets that never started. |
| 3 | **Slow verification loops on a loaded host.** og 1567 spent about 3 h 10 min in gaps of 20–45 min waiting on Playwright capture runs. Core 2155 spent about 5 h (18:32–23:36Z) rerunning local e2e suites of about 20 min each. It then went through six CI runs of about 40 min each: three cancelled by newer pushes, three failed on "browser tests (web)". | 1567, 2155 | **~10 h** | Mixed: host load and our capture tooling (ours); no gate to stop a worker from re-capturing over and over (aiur and our skills). |
| 4 | **Waiting on design approval.** Core 2155 was filed with `hold:executor-design`. The worker pushed an "Await menu family design export" placeholder and went to human-review at 09:00Z. The Executor's design prototype went out at 09:04Z, and Kevin said "Looks good" at 14:36Z. | 2155 | **5 h 43 min** | Waiting on Kevin (by design) |
| 5 | **Dispatch delay.** 1567 sat in todo for 1 h 31 min (19:42–21:13Z). The causes were a label race at filing ("issue had no agent:* state label at dispatch time"), the Codex usage floor from 20:17Z, repeated "focus queue starved" alerts for #1444, and full slots. | 1567 | **1.5 h** | Provider capacity (ours), plus aiur queue fairness |
| 6 | **No convergence on 1567.** One agent turn ran 7 h 35 min (22:10Z–05:45Z) and was never marked ready. It made five layout fixes (portrait keys, landscape combo plate, mirror match), merged main twice with conflicts, and worked around a vitest cache problem. The workpad was last updated at 21:59Z. aiur's takeover advisory fired only at 05:17Z (8 h threshold). | 1567 | (included in its 8.5 h) | aiur (no convergence check before 8 h) and our skills (capture-per-tweak loop) |

Hours lost in causes 1 and 2 overlap in wall time: they are ticket-hours, not clock hours.

**Detection of cause 1:**
- At 06:54Z and 06:56Z aiur raised `before_run_resume_exhausted` alerts with needs_attention set to true. Nothing on our side read them.
- The Executor's unstick pass logged 1520 and 1521 at 16:42Z, 17:47Z and 18:56Z as "agent:in-progress 593m+ no unstick rule matched" and took no action.
- At 22:08Z the Executor logged incident `before-run-pause-no-retry` with the diagnosis "transient, load ~100", and resumed both tickets. Both failed again within a minute on the same byte budget: 110,135 B for 1520 at 22:09Z and 133,536 B for 1521 at 22:40Z. They then sat another 7 h 30 min.
- The incident's "no alert" claim is wrong. The alerts file has the exact reason: `Mandatory skills block dispatch … over agent.skills.preload_max_bytes`.

## og 1520: Blobs vs Blocks anime-action look end to end on prod

| Time (UTC) | Event |
|---|---|
| 12-08 06:33:17 | Filed by the Executor: priority:1, game:blobs, role:visual, role:ui, design:approved |
| 06:33:20 | agent:todo |
| 06:35:07 | Set as the native blocker of 1528 and 1529 |
| 06:42:43 | Claimed (agent:in-progress); overlap review "Build" |
| 06:44:44 – 06:54:05 | Preflight fails 7 times: "Mandatory skills block dispatch of #1520: over agent.skills.preload_max_bytes: 108034/106496 bytes (gm-core 27648, gm-design-review 9837, impeccable 13128, gm-verify 3923, gm-pixel-art 11936, gm-ui-hud 10900, gm-image-mock 9799, gm-dream-loop 3915, gm-design-loop 9354, gm-input 7594)" |
| 06:54:30 | aiur stops auto-resume: "still fails after 5 automatic resume attempts … stays paused for operator recovery" (alert, needs_attention). The GitHub label stays agent:in-progress. |
| 07:28 / 07:30 | Workers on 1454 and 1458 declare 1520 as their blocker |
| 16:42, 17:47, 18:56 | Executor unstick sees it: "no unstick rule matched" |
| 19:44 – 19:45 | Executor re-queues it into the t1-blobs build queue (agent:queued removed and re-added) |
| 21:49 – 22:49 | Executor fixes the game-select card background itself in PR #1572 (merged 22:49) and tells the ticket |
| 22:08 | Executor logs the incident (misdiagnosed as transient) and resumes |
| 22:09:29 | Preflight fails again: 110,135/106,496 B. Paused. |
| 12-09 05:45:43 | Executor adds agent:paused; a Claude agent takes the ticket as a baseline |

Agent turns: **none**. No workpad, branch or PR. Wall time 23 h 12 min, all idle: 22 h 52 min paused on cause 1, plus 9 min to claim.

## og 1521: restore the approved connected 3D blobs and previous faces on main

| Time (UTC) | Event |
|---|---|
| 12-08 06:33:24 | Filed: priority:1, game:blobs, role:visual, role:gameplay |
| 06:33:26 | agent:todo |
| 06:44:53 | Claimed |
| 06:46:50 – 06:54:33 | Preflight fails 6 times (131,049/106,496 B, 23 % over) |
| 06:56:09 | Auto-resume stops; paused (alert, needs_attention); GitHub still says agent:in-progress |
| 07:28 / 07:30 | 1454 and 1458 declare it a blocker |
| 16:42 – 18:56 | Executor unstick: "no unstick rule matched" (three passes) |
| 22:08 | Executor resumes |
| 22:40:00 | Preflight fails again: 133,536 B. Paused. |
| 12-09 05:43:01 | Executor PR #1589 (Claude) references it |
| 05:44 | Incident: "never retried, no alert; ticket never got a workpad in 2 days" (an alert did exist) |

Agent turns: **none**. Wall time 23 h 10 min to the Executor's PR, all idle.

## og 1567: chosen characters stand and attack during combos in the anime HUD

| Time (UTC) | Event |
|---|---|
| 12-08 19:42:26 | Filed: priority:1, game:blobs, role:ui, design:approved |
| 19:42:54 | aiur: "Dispatch authorization could not be confirmed … no agent:* state label at dispatch time" (label race at filing) |
| 19:42:55 | agent:todo |
| 19:47 – 20:40 | Repeated "focus queue starved (#1444)" alerts; Codex usage floor from 20:17 |
| 21:13:15 | Claimed (1 h 31 min after filing); overlap review "Build" |
| 21:15:34 | Turn 1 interrupted with no items (the thread restarted) |
| 21:15 – 22:09:39 | Turn 2 (181 items, 6.48 M tokens, mostly cache reads): plan, fighters built, unit tests, tsc |
| 21:59:19 | Workpad posted (the last update to it) |
| 22:10:28 | Turn 3 (3 items): check-in |
| 22:10 – 12-09 05:45:41 | Turn 4: one turn lasting **7 h 35 min**, ended by the Executor's interrupt |
| 22:41 | First push (56fbadfb6) |
| 22:57:37 | Draft PR #1574 opened; at 22:57:52 aiur flags "stale Tested head evidence" |
| 23:15, 23:33 | Fixes: mirror match and rematch; landscape combo plate |
| 23:34 – 00:46 | Capture and playtest runs: waits of 10, 10, 20 min |
| 12-09 00:58 | Fix: fighters between the portrait keys |
| 00:58 – 01:18 | 20 min waiting on a capture |
| 01:19 – 01:41 | Main merged with conflicts; a vitest scenario-cache problem worked around ("cache bust") |
| 01:41 – 04:05 | Recaptures: gaps of 40, 23 and 45 min waiting on Playwright |
| 04:05 | Fix: landscape fighters beside the combo plate |
| 04:11 – 04:20 | Main merged again with conflicts; vitest cache again |
| 04:22 – 05:02 | 40 min waiting on a capture |
| 05:12 | Stills copied; playtest 5 started |
| 05:17:43 | aiur takeover advisory: "converging for 8.1 h" |
| 05:45:47 | Executor pauses it for the Claude baseline |

Agent working time: 8 h 30 min (21:15–05:45). About 3 h 10 min of that was waiting on capture runs (gaps over 15 min). There were 8 commits and no ready PR. The only CI check is `ogm/boundary` (success at 04:21).

## og 1528: two-browser, two-account local multiplayer match proof

| Time (UTC) | Event |
|---|---|
| 12-08 06:34:27 | Filed at priority:2 |
| 06:35:07 – 06:35:08 | Native blocked-by links to 1520 and 1521 |
| 06:35:34 | agent:todo |
| through the day | "Dispatch declined for 1528: dependency"; 10:28 "selected 3 times without starting"; 19:47 hold cleared, then declined again on dependency |
| 19:44 – 19:50 | Re-queued; raised to priority:1 |
| 12-09 05:45:52 | Executor pauses it for the Claude baseline |

Agent turns: **none**. Its blockers never started (cause 1).

## og 1529: new trailer after the visual refresh

| Time (UTC) | Event |
|---|---|
| 12-08 06:34:29 | Filed at priority:3, blocked by 1520 and 1521 |
| 06:35:39 | agent:todo |
| 19:44 – 19:50 | Re-queued |

Agent turns: **none**. It waits on the same blockers.

## core 2155: one menu family (the glossy Blobs pause design for every game's menus)

| Time (UTC) | Event |
|---|---|
| 12-08 06:35:42 | Filed with `hold:executor-design` |
| 06:42:38 | agent:todo |
| 08:49:41 | Claimed (2 h 07 min after todo) |
| 08:55 | Worker: "Waiting on Executor Claude Design export"; pushes a placeholder commit and opens PR #2170 at 08:58 |
| 09:00:36 | human-review |
| 09:04 | Executor posts the interactive design prototype |
| 14:36:21 | Kevin: "Looks good" (5 h 32 min after the prototype) |
| 14:43:11 | Claimed again |
| 15:53 | "Build one glass menu family"; CI fails at 16:00 (5 min) |
| 16:49, 18:31 | Two more pushes; no CI run is recorded for either |
| 18:32 – 23:36 | 5 h of local e2e loops: about eight runs of 20–30 min, fixing other specs the menu broke |
| 23:34 – 00:45 | Pushes, a main merge, a review-findings fix |
| 12-09 00:00 – 01:32 | CI on e9f707f52 and 10c2123bf cancelled by newer pushes; f617313c7 failed (46 min) |
| 02:25 | aiur review moves it to rework |
| 02:41 – 03:24 | CI on 57b4c275a failed (43 min) |
| 03:36 – 04:30 | Two CI runs cancelled by newer pushes |
| 04:30 – 05:10 | CI on 5043cd281 failed (40 min); the worker's check-in says the "prod check needs Kevin's deploy go-ahead" |
| 04:37 – 05:12 | ci-wait, in-progress, ci-wait, in-progress, rework |
| 05:14 – 05:50 | CI on 8054c6557 failed (browser tests (web), 26 min) |
| 05:42 | ci-wait |

Agent working time: about 15 h 30 min (08:53–09:00, then 14:43–05:42). There were 15 commits, 10 CI runs (4 failed, 5 cancelled, 1 green: the placeholder), and the PR is still red.

## Context: og 1410 and og 1514 (before the voice return)

**og 1410 (retarget the review targets to the anime-battle design).** Filed 12-04 06:42Z, closed 12-09 05:40Z: 4 days 23 h.
- 12-04 20:51Z to 12-05 02:43Z: **6 h of dispatch thrash.** The ticket flipped between todo and in-progress about 60 times, every 2–3 minutes. aiur kept re-dispatching after rejecting its human-review handoff ("review card already posted; human-review transition rejected with no_pr_for_human_review"; its PR #1425 had already merged). Each turn only posted "Creator review posted; awaiting verdict." This is an aiur defect.
- PR #1480 (versus board) went red on the design-parity gate from 12-06 07:30Z. Kevin's pause added a hold from 12-06 23:06Z to 12-08 06:26Z (31 h, on 1514). #1480 merged 12-08 21:35Z, about 62 h after it first went red. Causes: our parity gate (it lacked Kevin's recorded exceptions; core 2144) and Kevin's pause.

**og 1514 (versus boards sized wrong on landscape, tablet and desktop).** Filed 12-06 20:56Z, closed 12-09 05:42Z.
- PR #1517 was stacked on #1480.
- Local CI went red at 22:21Z on the 6th, then Kevin's pause hit (31 h).
- After resuming 12-08 06:44Z it went through:
  - local CI red at 15:39Z ("game frame was not ready")
  - a parity-exception decision at 20:05Z
  - a merge at 00:28Z on the 9th
  - an interrupted turn (exit 137) at 00:30Z
  - follow-up PR #1581, merged 03:48Z
  - Kevin's verdict at 05:32Z
  - done at 05:42Z, as "no code change needed"

## Claude-agent baseline

Reference runs by the Executor's Claude agents. Each starts when the aiur worker was paused or bypassed. Source: `~/.local/state/ogm/scratch/baseline-<n>.md`, `executor/og-merge-1589.log`.

| Ticket | aiur: t0 to state at 05:45Z | Claude start | First PR | Merged + published | Claude wall time | Notes |
|---|---|---|---|---|---|---|
| og 1520 | 23 h 12 min, 0 agent work | 2026-12-09T05:46Z | pending | pending | pending | baseline file holds the start only |
| og 1521 | 23 h 10 min, 0 agent work | ~05:17Z (investigation) | PR #1589 at 05:43:00Z | pending (og-merge 1589: typecheck 05:44Z, test 05:46Z, build 05:52Z, load 44–66) | **26 min to PR** | root cause found in git by ~05:25Z (747a0f4b spheres, 5edcbe8b versus faces); fix plus protection test, blobs render tests 542/542, tsc green by ~05:40Z |
| og 1567 | 10 h 03 min from filing; 8 h 30 min of agent work; draft PR #1574, not ready | 2026-12-09T05:46:28Z (takes over aiur's draft at 1e46d9dd) | pending | pending | pending | left for Claude: real-game browser test, stills and clip, play check, ready |
| og 1528 | 23 h 11 min, 0 agent work (blocked) | pending (no baseline file yet) | pending | pending | pending | |

## What would have saved the most time

1. **Fix the skills budget (ours, at once).** Raise `preload_max_bytes`, or trim the role-to-skill map so no label set goes over it. Add a check that sizes every label combination in use whenever a skill or the map changes. 1502 and 1504 hit the same failure on 12-06.
2. **aiur: a deterministic preflight failure is not retryable.** Pause on the first failure, add `agent:paused` with the reason on GitHub, raise an operator Command, and show the reason in `agents` and `status`. Ask Everdred (PC) to file it.
3. **Our watch: read needs-attention alerts.** The unstick pass needs a rule for `pause_reason=before_run_failure` that reads the alert text, rather than "no rule matched".
4. **Don't chain proofs behind tickets that haven't started.** 1528 could have run its two-account proof against the current build.
5. **Converge sooner.** Cap capture loops: one capture run per PR round, the PR marked ready, and Kevin's review as the judge. Keep e2e suites in CI rather than as 20-minute local reruns under load. aiur's 8 h takeover threshold is too late for a P1.
