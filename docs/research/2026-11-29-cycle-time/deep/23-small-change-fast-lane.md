# 23. Small changes: real traces, the theoretical minimum, and a fast lane

2026-11-29. Read-only study. Builds on [02](../02-where-time-goes.md), [notes/02b-host-steps.md](../notes/02b-host-steps.md), [14 core CI](14-core-ci.md), [15 games CI](15-games-ci.md) and [16 game breakage](16-game-breakage.md); it does not repeat their aggregates. This note follows four small asks Kevin made on 11-28/29 minute by minute, from his words to "live and checked", then builds the shortest path our stack allows and says what must change to reach it.

Question: what is the least time a one-line UI fix, an icon swap or a copy change needs from Kevin's words to live and verified on his phone? Targets: under 30 minutes for a small change, under 2 hours for a normal feature.

## Short version

- **The work is 4–10 minutes. Everything else is waiting or ceremony.** On the goblin-head icon swap (Open-Games #1183) the worker had the fix committed 13.5 minutes after Kevin spoke, and 4 min 45 s of that was the actual change. Two hours later it was still not live.
- **Not one of the four small asks reached "live and verified" in under 2 hours.** Best case was the Coming Soon pill (core #1621): merged at 81 min, then 41 min before anything noticed the merge.
- **The theoretical minimum on today's stack is about 13 minutes for a small game change and about 25 minutes for a small app change** (sum of the measured best times for each step, with no queues). A 30-minute target is reachable for games now, and for the app once core CI is path-filtered.
- **Seven waits explain almost all of the gap**, each measured below: a 6-minute workspace clone on every games ticket; 9–12 minute `gm check` runs that time out; a 17-minute eight-reviewer code review on a 123-line change; the core-bump merge holding the one games merge lock for 92 minutes; a batch that threw away green PRs because a sibling moved; a 30-minute sleep before anything notices a core merge; and review stills committed into the game folder, which made every Goblin Cellar publish fail.
- **Two of the four asks lost more time to the ask than to the pipeline.** "Tap for sound" was built on the wrong screen (93 min). Kevin's HUD note ("delete the numbers") reached the worker, which did nothing, and became a new ticket 46 minutes later.
- **The fix is a class of service, not more speed everywhere:** an expedite lane for small diffs that skips the ceremony, never queues behind bulk work, publishes from the tested commit, and keeps three checks that must never be skipped (the game's own tests and build, the release gate before merge, and a real-path boot check on the published build).

## Method and sources

| What | Source | Confidence |
|---|---|---|
| Kevin's ask time and words | his typed messages in the Executor session transcript (`~/.claude-2/projects/-home-orangekid-games-open-game-maker-2000/40d2abe5-….jsonl`, `timestamp` field) | exact |
| Ticket and PR events | GitHub issue and PR timelines, comments, commits, files (42 `gh api` calls, cached in `~/.cache/ogm-cycle-time/23/`); merged by `23-scripts/tl.py` | exact |
| What the worker did, command by command | Codex rollouts in `~/.aiur/accounts/codex/gamebuilder/sessions/2026/11/29/`, read with `23-scripts/rollout.py` (start time and duration of every tool call) | exact |
| Dispatch, workspace hooks | games daemon log `~/.aiur/logs/20261129T045742Z-2415492/log/aiur.log` (`aiur_perf workspace_hook … elapsed_ms`), core daemon log `…045500Z-2393850` | exact |
| Merge, CI, publish | `executor/host-steps.log`, `og-merge-batch-20261129T184524Z.log`, `og-merge-batch-20261129T185416Z.log`, `og-merge-1181.log`, `og-merge-1186.log`, `og-publish-goblin-cellar-hs19.log`, `auto-update.log`, `~/ogm-stack.deploy.log` | exact for lines with a timestamp |
| Publish times inside the bump run | decoded from the build ids (ULIDs carry their creation time) in `og-merge-1181.log` | exact to the second for build creation |
| Aggregates quoted | 02, 02b, 14, 15 | as stated there |

GitHub calls used by this note: 50. Nothing was built, run or changed. All times are UTC on 2026-11-29 unless a date is given.

## Trace 1. The goblin-head icon (Open-Games #1183, PR #1186): 2 lines of game code

Kevin, 17:36:31: "i don't like the 👺 icon in goblin cellar, replace it with the in game goblin head". The diff that shipped: `index.html` +2 −5, `src/main.ts` +11 −2, `src/scene.ts` +3 −2, one 17-line test, and 8 review PNGs.

| Time | +min | What happened | Kind | Evidence |
|---|---|---|---|---|
| 17:36:31 | 0 | Kevin's message | | transcript |
| 17:36:56 | 0.4 | Ticket filed with file and line (`scene.ts:179`), labels 2 s later, `agent:todo` at 17:37:02 | work | issue timeline |
| 17:37:01 | 0.5 | Daemon poll sees the issue before its label: "dispatch authorization … no agent:* state label; retry on the next poll" | wait | aiur.log line 296993 |
| 17:38:09 | 1.6 | Dispatched on the next 60 s poll | wait 67 s | aiur.log 297530; `.aiur/config` `polling.interval_seconds: 60` |
| 17:38:11 → 17:44:11 | 1.7 → 7.7 | **Workspace `after_create` hook: 359.7 s** (full `git clone` of 4,908 files from GitHub, then `pnpm install`) | **wait 6.0 min** | aiur.log 300381 `elapsed_ms=359681` |
| 17:44:38 | 8.1 | Worker session starts; reads four skill files; work phase starts 17:45:15 | overhead 37 s | rollout |
| 17:45:15 → 17:50:00 | 8.7 → 13.5 | **The change**: crop the existing goblin render, edit three files, add the no-emoji test, build, commit `1215ec97` | **work 4.8 min** | rollout; PR commits |
| 17:50 → 17:54:17 | 13.5 → 17.8 | Clean-clone build and test, PR opened as draft | work 4.3 min | rollout 17:50:15 clone, 17:53:08 install |
| 17:54 → 17:59:20 | 17.8 → 22.8 | One fix (image load), app-shell stills at four sizes, stills committed into `games/goblin-cellar/review/1183/` | work 5 min | commits `b14d2cc7`, `163a2a7c` |
| 17:59 → 18:02:33 | 22.8 → 26 | Finding out how to post a review: `gm review post --help`, `gm live-build --help`, reading `decision-inventory.md`, the contracts source and the aiur event docs, then raising the card by hand | waste 3 min | rollout 17:58:03 → 18:02:33 |
| 18:02:42 → 18:14:28 | 26.2 → 38 | **`gm check` runs 12 minutes and times out**; the worker polls it 30 times, reads the gm CLI source to find out why, and gives up | **waste 11.8 min** | rollout session 8489; workpad "Earlier `gm check` timed out and lacked a look-scope target" |
| 18:15:30 | 39 | Worker stops in human-review with an "outside blocker": the visual gate wants an approved look-scope target that does not exist for this screen | wait | issue timeline; rollout 18:15:25 |
| 18:19:47 | 43.3 | Executor (host-steps) comment: judged ship from the worker's own stills; fix the PR body, mark ready | wait 4.3 min | comment |
| 18:20:44 | 44.2 | **Kevin's verdict on the card: "Looks good"**, plus "remove the hud icons for floor #, goblin count, coins" and a new feature (run scores). Card was raised 18:02:33, so Kevin took at most 18 min | | comment |
| 18:22:04 | 45.6 | PR marked ready | | PR timeline |
| 18:24:30, 18:27:21 | 48, 50.8 | Second round built in 6 min: HUD icons removed, new stills, pushed (`04ebaa74`) | work | commits |
| 18:29:06 | 52.6 | ci-wait. PR is ready at its final head | | timeline |
| 18:27:21 → 18:42:19 | 50.8 → 65.8 | **Waits for the merge lock.** The core-bump merge (PR #1181) holds `.og-merge.lock` from 17:10:29 to 18:42:19 | **wait 15 min** | `auto-update.log` 22046; `og-merge-1181.log` mtime |
| 18:42:19 → 18:45:24 | 65.8 → 68.9 | Lock is free; host-steps is in its 120 s sleep | wait 3 min | `host-steps.sh` line 234; host-steps.log 3775 |
| 18:45:19 | 68.8 | Kevin's second verdict: "Note only. no i meant delete the numbers from the hud entirely. move potions next to hearts same row" | | comment |
| 18:45:26 → 18:45:53 | | Worker takes a 27-second rework turn and changes nothing | waste | timeline: rework → human-review |
| 18:45:24 → 18:54 | 68.9 → 77.5 | **Batch 1** tests PRs #1185, #1186, #1187 together: Blobs and Goblin Cellar, green. #1185 (trace 2) moved its head mid-batch, so the batch refuses it and **throws out #1186 and #1187 too**: "an earlier PR of its tested set did not merge; retries next batch" | **waste 9 min** | `og-merge-batch-20261129T184524Z.log` |
| 18:54:16 → 18:56:02 | 77.7 → 79.5 | Batch 2 (#1186, #1187): Goblin Cellar typecheck, test (2.25 s), build (19 s). **Merged at 18:56:02** | work 1.8 min | `og-merge-batch-20261129T185416Z.log` |
| 18:56 → 18:59 | 79.5 → 82 | **Publish fails**: `auto_publish_failed`. The publish log gives no reason | fail | same log: `exit=1 og-publish goblin-cellar` |
| 18:58:42 | 82.2 | Ticket closed `agent:done`. Kevin's 18:45 note is not done | | timeline |
| 19:14:20 | 97.8 | Second publish attempt fails the same way | fail | `og-publish-goblin-cellar-hs19.log` |
| 19:28:24 | 111.9 | Cause found by the Executor: the release rights gate refuses the 8 review PNGs the worker committed ("asset bytes are not in assets.lock.json"). Fix PR #1191 opened | | PR #1191 body |
| 19:31:42 | 115.2 | Kevin's 18:45 note becomes a new ticket (Open-Games #1192: remove the HUD number chips), 46 min after he wrote it | wait 46 min | issue #1192 |
| 19:39 | 123 | When this note was written: **still not live** | | PR #1191 open |

Where the first 80 minutes (ask → merged) went:

| | minutes | share |
|---|---|---|
| Making the change, both rounds, with builds, tests and stills | ~20 | 25 % |
| Workspace clone | 6.0 | 8 % |
| `gm check` timeout and its aftermath | ~16 (11.8 run + 4.3 waiting for a host judgment) | 20 % |
| Working out how to post a review card | 3 | 4 % |
| Merge lock held by the core bump, plus the loop sleep | 18 | 23 % |
| Batch thrown away because a sibling PR moved | 9 | 11 % |
| Dispatch poll, session start, label churn | ~3 | 4 % |
| Kevin (his verdict arrived while the worker was still stuck, so he added no wait) | 0 | 0 % |

Then ≥ 43 minutes (and counting) of failed publishes after the merge.

## Trace 2. "Tap for sound" (Open-Games #1182, PR #1185): right change, wrong screen

Kevin, 17:15:37: "Add "Tap for sound" pulsing on title screen centered." Filed 25 s later as a **Blobs** title change. He meant the OGM app's title screen.

| Time | +min | What happened | Evidence |
|---|---|---|---|
| 17:15:37 | 0 | Kevin's message | transcript |
| 17:16:02 → 17:16:21 | 0.4 → 0.7 | Filed, labelled, dispatched (19 s: the poll happened to land) | timeline |
| 17:16:21 → 17:22:02 | 0.7 → 6.4 | Workspace `after_create`: **340.7 s** | aiur.log 285408 |
| 17:22:20 → 17:26:07 | 6.7 → 10.5 | **The change**: 3 min 47 s to commit `9a526d1d` (three files) | rollout |
| 17:26:23 → 17:31, 17:40:18 → 17:48 | | `gm look shell` capture of Blobs **times out twice** | rollout; workpad |
| 17:31:00 → 17:40 | | `gm check`: 9 minutes | rollout |
| 17:48:46 | 33.2 | Draft PR opened, 22 min after the commit | PR |
| 17:49:57 | 34.3 | Worker stops: "shell capture timed out twice; host title stills … needed" | rollout 17:49:34 |
| 17:54:11 | 38.6 | Host-steps takes the stills. "rework failed … the reason could not be queued ({:dispatch_failed, :cause_unknown})": the worker never hears | host-steps.log |
| 17:59, 18:03, 18:13 | | Worker woken three times with nothing new, each time ends "host stills have not arrived" | rollout; timeline (3 rework ↔ human-review flips) |
| 18:08:19, 18:16:04 | | Host-steps re-shoots **the same head twice more**; the third delivery lands | host-steps.log |
| 18:17:59 | 62.4 | Executor comment reaches the worker with the stills path | comment |
| 18:22:00 → 18:22:32 | 66.5 | Card raised for Kevin (after 2 min of reading docs on how) | rollout |
| 18:23:17 | 67.7 | PR ready. It then waits on the same bump lock as trace 1 | PR |
| 18:44:18 | 88.7 | **Kevin: "Needs changes. no i said only the OGM title … when asked for clarification i said title only, not game title"** | comment |
| 18:45:42 → 18:46:11 | | Worker converts the PR to draft and pushes a revert **while batch 1 is testing it**, which voids the batch for traces 1 and 3b | PR timeline; batch log "head moved to 282e3a3ef" |
| 18:48:36 | 93 | PR and ticket closed as mis-scoped; core ticket #1626 (OGM app title screen) filed 18:48:54 | comments |

Cost: 93 minutes and one worker for nothing, plus 9 minutes off two other tickets. The code was done at minute 10.5. Kevin first saw a picture at minute 66.5, and needed one look to say it was the wrong screen. **If the first screenshot had gone to him when it existed, the error would have cost about 12 minutes, not 93.**

## Trace 3. The Coming Soon pill (core #1621, PR #1624): 123 lines across web and API

Kevin, 17:35:47: Coming Soon games visible to Players with a pill, Play and Edit greyed out.

| Time | +min | What happened | Evidence |
|---|---|---|---|
| 17:35:47 | 0 | Kevin's message | transcript |
| 17:36:10 → 17:36:57 | 0.4 → 1.2 | Filed, dispatched | timeline |
| 17:37:33 | 1.8 | Worker starts (core workspace hook: 26 s median, n=11) | rollout; core aiur.log |
| 17:37:33 → 17:49 | 1.8 → 13 | Implementation: API, two screens, tests written | rollout patches 17:40 → 17:46 |
| 17:49:26 → 17:57 | 13.6 → 21 | Focused tests: web (needs `build:deps`, 2 min), API | rollout |
| 17:57:10 → 18:14:13 | 21.4 → 38.4 | **Code review with eight reviewer sub-agents in sequence** (correctness, security, testing, standards, API, adversarial, performance, UI race). One real finding (cards must stay selectable), fixed 18:14:09 | rollout `spawn_agent` ×8; 8 extra rollout files |
| 18:15:01 → 18:17 | | Revert proof: the tests re-run against a reverted copy | rollout |
| 18:17:27 → 18:23 | | Whole-package `tsc`, eslint, `vite build`, `tsc -b` (6 min) | rollout |
| 18:23:58 → 18:24:43 | 48.2 → 48.9 | **First push and PR, 47 min in.** CI could not start before this | PR |
| 18:27:02 | 51.3 | Ready | PR |
| 18:24:43 → 18:56:32 | 48.9 → 80.8 | Core CI, then auto-merge. 32 min. During it the worker is woken **four times** (18:34, 18:40, 18:46, 18:53) for a no-op turn that re-reads its skill and sets ci-wait again | PR; timeline; rollout |
| 18:56:32 | 80.8 | **Merged** | PR |
| 18:56:34 | | The stack restarts on the *previous* main (`450c34b9c`), 2 seconds after this merge, then auto-update sleeps 1,800 s | `auto-update.log` 22081; `auto-update.sh` line 119 |
| 19:37:16 | 121.5 | **Auto-update notices the merge, 40.7 min later** | `auto-update.log` 22121 |
| ~19:45 (estimate) | ~130 | Services restart (median 4.3 min from notice, n=53; not yet logged at 19:43) | same log, 11-26 → 11-29 |
| ~19:50 (estimate) | ~134 | Web deploy (the last one was 17:03, so the hourly cap does not bind); the deploy script takes 7.7 min, 5 of them a frame check | `ogm-stack.deploy.log` "done after 464s", "frame-check 300s" |

Ask → merged 81 min. Ask → live about 2 h 15 min (estimate; not yet live when measured). The code and its tests existed at minute 21.

## Trace 4. The Demo pill (core #1528, PR #1609): 25.5 hours

Kevin, 11-28 12:04:46: a Demo flag per game and a Demo pill on tiles.

| Time | What happened | Evidence |
|---|---|---|
| 11-28 12:04:58 → 12:06:28 | Filed in 12 s, dispatched in 90 s | timeline |
| 12:09:59 | **3.5 min into its first turn the worker declares itself blocked** by core #1449 (the shared component library, itself in `agent:error`) | `blocked_by_added` |
| 12:23 → 11-29 08:16 | **19 h 53 min in `agent:todo` behind that blocker.** Nobody decides the blocker. At 13:40 the ticket is even marked `priority:1 launch` | timeline |
| 11-29 08:16:15 | Executor removes the blocker: "not needed for Monday" | comment |
| 08:18 → 08:56:57 | Built in 39 min, PR opened | commits |
| 09:19:29 | Ready | PR |
| 09:19 → 10:42:19 | **Three CI rounds, 83 min**: a migration-test expectation (fix 09:42), then a design-token check (fix 10:05). Each red costs a ~25 min run. Ten wake turns while waiting, eight of them no-ops | commits; timeline |
| 10:42:19 | Merged | PR |
| 11:15 | API restarted on it (33 min) | comment 11:23 |
| 13:31:09 | **Web deployed, 2 h 49 min after merge** | `auto-update.log` 21838 |
| 13:37:23 | Prod check passed (WebKit cards check) | comment |

Ask → verified live: 25 h 33 min. Agent work: about 2.4 h. A self-declared blocker nobody ruled on: 19.9 h. Merge → live: 2.8 h.

## The four side by side

| Stage | goblin head (OG #1183) | Tap for sound (OG #1182) | Coming Soon pill (core #1621) | Demo pill (core #1528) |
|---|---|---|---|---|
| ask → filed | 25 s | 25 s | 23 s | 12 s |
| filed → dispatched | 73 s | 19 s | 47 s | 90 s |
| dispatched → worker running | **6.5 min** | **6.0 min** | 0.6 min | ~0.5 min |
| worker running → change committed | 5.4 min | 3.8 min | ~12 min (uncommitted) | 20 h (19.9 h blocker) |
| committed → Kevin can see it | 12.5 min | **56 min** | no card | no card |
| committed → PR ready at final head | 37 min | 57 min | 30 min | 60 min |
| ready → merged | **29 min** (lock 18, lost batch 9, CI 1.8) | never | 29.5 min (CI) | **83 min** (3 CI rounds) |
| merged → live | **> 43 min, publish failing** | — | ~54 min (41 of it a sleep; estimate) | **169 min** |
| live → verified | not yet | — | not yet | 6 min |
| **ask → live** | **> 2 h 3 min** | wrong screen, 93 min lost | **~2 h 15 min** (estimate) | **25 h 27 min** |
| the change itself | 4.8 min | 3.8 min | ~12 min | ~35 min |

## The theoretical minimum on our stack

Each step at its best measured time, with no queue, no retry and nobody waiting on anybody. "Today" is what the traces show.

### A small change to one game (Goblin Cellar)

| Step | Minimum | Today (trace 1) | Source of the minimum |
|---|---|---|---|
| Ask → ticket with file and line | 0.4 min | 0.4 | measured, all four traces |
| Ticket → dispatched | 0.1 min | 1.2 | event-driven dispatch (the label write is local to the same host) |
| Workspace ready | 0.3 min | 6.0 | core's hook already takes 26 s; a `git worktree` off a local mirror with a hard-linked store should match it (estimate) |
| Worker boot (skills, issue) | 0.6 min | 0.6 | measured |
| The change, built and committed | 4.8 min | 4.8 | measured |
| Game's own typecheck, test, build | 1.6 min | 4.3 | Goblin Cellar median, [15](15-games-ci.md); Blobs is 6.9 |
| Phone stills of the changed screen | 2 min (estimate) | 5 | `gm look shell` when it works |
| Card to Kevin (does not block) | 0 | 3 | one command |
| Merge check on the merged result | 1.8 min | 1.8 (after 27 min of waiting) | batch 2, measured |
| Publish (build, release gate, upload) | ~4 min (estimate) | failed | Goblin Cellar inside the bump run took ≤ 13 min with a failing sibling; 02b: merged → published median 8 min including queueing |
| Real-path boot check on the published build | ~3 min (estimate) | none | published → check done is 6.2 min median today, including the wait to start (02b) |
| **Total** | **≈ 19 min** | > 123 | |

If the merge check and the publish build become one build of the same commit (today the game is built three times, [15](15-games-ci.md)), the floor is about 13–15 minutes.

### A small change to the app (apps/web, with or without API)

| Step | Minimum | Today (trace 3) | Note |
|---|---|---|---|
| Ask → worker running | 1.5 min | 1.8 | already close |
| The change with focused tests | 12–20 min | 20 | |
| Review | 2–3 min, in parallel with CI | 17, before the first push | one pass over the diff, not eight reviewers |
| CI | **5 min** for a web-only diff once path-filtered (estimate); 10–12 min after the sharding in [14](14-core-ci.md); 25–29 min today | 32 | today every PR runs every package |
| Merge → services on the new main | 4.3 min | 45 | build and restart, measured median |
| Web deploy | 2.5 min of upload plus a check | 7.7 min script, after a wait | the 300 s frame check is the long part |
| Real-path check | ~3 min | none for this change | |
| **Total** | **≈ 25–30 min now-possible, ≈ 40 min with today's CI** | ~135 | |

The hourly Netlify cap is Kevin's rule and it stays. It rarely binds: 11 web deploys ran between 11-26 and 11-29, a median 175 min apart, where the cap would allow one an hour. The deploys are late because of the loop around them, not the cap. When two app changes land inside one hour, the second waits up to 60 min; that is the price of the cap, and an expedite change should be the one that takes the hourly slot.

### A normal feature (target: under 2 hours)

| Step | Budget |
|---|---|
| Ask → worker running | 2 min |
| Build with focused tests, first push as soon as they pass | 40 min |
| Review (targeted reviewers by diff content) and CI, **in parallel** | 15 min |
| One CI fix round | 15 min |
| Merge → live (services, web deploy or game publish) | 10 min |
| Real-path check | 5 min |
| Card to Kevin with a play link, non-blocking | 0 |
| **Total** | **~90 min, 30 min of slack** |

Trace 3 is a normal small feature and would have fit: its code and tests existed at minute 21.

## Findings: every wait and waste in the small-change path

Savings are per ticket unless marked. "Layer" is who owns the fix.

| # | Wait or waste | Measured | Root cause | Fix | Layer | Saving |
|---|---|---|---|---|---|---|
| F1 | Games workspace takes 6 min before the worker starts | `after_create` 341 s, 360 s, 353 s on #1182, #1183, #1184; games median 337 s (n=6, 11-29) vs core 26 s (n=11) | The hook runs a full `git clone` from GitHub (4,908 files, many of them review PNGs in history) and a `pnpm install`, every ticket (`open-games/.aiur/hooks`) | `git worktree add` from a local bare mirror that a timer keeps fetched (or `clone --reference --dissociate`), `pnpm install --offline` against the shared store; better, aiur keeps one warm workspace per repo ready at main | Open-Games hook now; aiur for the warm pool | 5.5 min on every new games workspace; on 11-28/29 26 hooks ran 2 min or longer (median 348 s, 151 min in total, assumed to be the games ones) → about 70 min/day of ask-to-start delay |
| F2 | `gm check` runs 9–12 min and times out on a 2-line change | #1183: 18:02:42 → 18:14:28, timed out; #1182: 17:31 → 17:40 | `gm check` runs every gate for the whole game with no time bound and no "only what changed" mode; the look gate needs an approved target per screen, and a new or small screen has none | `gm check --changed` (gates chosen from the diff), a hard 3-min bound per gate with a clear "skipped: no target" result instead of a hang; a missing look target is a note on the card, not a blocker | core (gm CLI) | 10–16 min per small ticket |
| F3 | The worker stops and waits for a host "judgment" or host stills | #1183: 18:15:30 → 18:19:47 (4 min); #1182: 17:49:57 → 18:17:59 (**28 min**, three re-shoots of one head) | The visual gate sends the worker to the host for stills and an Executor look; delivery of the answer failed ("reason could not be queued ({:dispatch_failed, :cause_unknown})", 11 times on 11-29, 14 in the log) | For an expedite change the worker's own stills go straight on Kevin's card and the PR goes ready; no host stills, no `judged:` step. Fix the undelivered rework reason in aiur (a reason that cannot be queued must retry or alert, never drop) | aiur (delivery); executor-host and core (gate) | 4–28 min |
| F4 | `gm look shell` times out on Blobs | #1182: two timeouts, 17:26 → 17:31 and 17:40 → 17:48 | Software-rendered capture of the heavier game under host load (load 43 at 18:46) | Time-bound the capture, retry once at one size (phone portrait) for expedite, report "capture failed" on the card with the build link | core (gm-verify) | ~13 min on Blobs tickets |
| F5 | Kevin sees the first picture 12–56 min after it exists | #1183: commit 17:50, card 18:02:33; #1182: commit 17:26, card 18:22:32, and his answer was "wrong screen" | The card is the last step, after every gate; posting one takes 2–3 min of reading docs each time (both workers read `decision-inventory.md`, CLI help and contracts source) | `gm review post --quick <still>`: one command that posts a draft-preview card the moment the first still exists, before any gate | core (gm CLI, review) | 10–45 min sooner feedback; 80 min in the wrong-screen case |
| F6 | The ask was filed against the wrong screen | #1182: 93 min, one worker, one voided batch | Filing takes 25 s and nothing shows Kevin which screen the ticket targets | The Executor's filing reply shows the target screen's current still ("this one?"), and the ticket carries it. Ambiguous nouns ("title screen") get the still for each candidate | core (skills: gm filing step); executor-host today | 93 min here; frequency unknown (1 of 4 traced) |
| F7 | The core bump holds the only games merge lock for 92 min | PR #1181: 17:10:29 → 18:42:19. Inside it: CI to ~17:32, Blobs publish 17:32 → 18:09 (**37 min**), Dusk Helm 18:09 → 18:29, Goblin Cellar 18:29 → ~18:40, RestoreBound failed. #1187 waited 28 min, #1186 15 min | Publishing runs inside the merge lock, one game after another, and the bump republishes every game ([15](15-games-ci.md) measured this as 56 % of all ready → start waiting) | Publish outside the lock, per game, from the merged sha (core #1597 "publish from a sha" is filed); a waiting worker PR goes ahead of a bump; bumps test and publish only games whose runtime packages changed | executor-host now; core for publish-from-sha | 15–30 min per small games PR; 187 PR-h in the batch era (15) |
| F8 | A green batch is thrown away because one PR in it moved | Batch 184524Z: #1186 and #1187 tested green, refused because #1185's head moved; 9 min lost each | og-batch merges in order and stops at the first PR it cannot merge; the tested set was A+B+C and it will not merge B+C alone | Disjoint-game PRs are independent: when the dropped PR touches no file the others touch, merge the rest (their tested tree differs only in another game's folder). Or test per game, not per batch | executor-host (og-batch.sh) | 9 min here; 38 "retry next batch" entries in the batch era (02b) |
| F9 | A worker edits its PR while the merge is testing it | #1185: draft + revert pushed at 18:45:42 during batch 1 | A rework turn can change a PR that is in the merge queue | A PR in a running batch is frozen: the rework waits, or the batch drops that PR first and continues | aiur (merge-queue hold) or executor-host | with F8 |
| F10 | Merged work cannot publish: review stills in the game folder | #1186 merged 18:56:02; publishes failed 18:5x and 19:14; cause found 19:28 (rights gate: 8 PNGs "not in assets.lock.json") | The ticket said "stills … posted as the review round"; the worker committed them under `games/goblin-cellar/review/`; the merge check runs typecheck, test and build but **not the release gate**; the publish log prints `auto_publish_failed` with no reason | (1) Run the release gate (`gm publish --dry-run` or the gate alone) in the merge check, so nothing merges that cannot publish. (2) `og-publish.sh` prints the gate's refusal code and file. (3) Evidence goes to `assets-local/review/` only: a CI check refuses new files under `games/*/review/**` unless they are in the lock | core (gate as a check, error text); Open-Games (CI rule, prompt) | ≥ 43 min here; RestoreBound had the same class of failure 34 times (02) |
| F11 | Kevin's note on a card is dropped | #1183: note 18:45:19; worker took a 27 s turn and changed nothing; ticket merged and closed 18:58; new ticket #1192 at 19:31:42 | A "Note only" verdict is delivered as a rework reason to a worker whose PR is already ready; nothing decides whether the note is an instruction; the ticket closes on merge | The relay classifies each verdict text (model call: instruction or comment?). An instruction on a ready or merged PR becomes a follow-up ticket at once, expedite if small, linked on the card | core (review relay) | 46 min here |
| F12 | Nothing notices a core merge for up to 30+ min | #1621: merged 18:56:32, noticed 19:37:16 (40.7 min). 11-26 → 11-29: merge → services median 34 min, p90 87 (n=93); merge → web median 166 min (n=39) | `auto-update.sh` is one serial loop: update aiur, update the stack, build the bump, then `sleep 1800` (line 119). Gap between stack updates: median 80 min, p90 167 (n=53) | Trigger on the merge: a GitHub webhook or `gh api` poll of main every 30 s in its own small unit that starts the stack update; split the bump and the web deploy into their own units so one never waits behind another | executor-host now; core `services/` units (core #1592, #1594 are filed) | ~30 min median on every core change; ~2 h on web changes |
| F13 | Eight code reviewers in sequence on a 123-line diff, before the first push | #1621: 17:57:10 → 18:14:13 (17 min), then revert proof and whole-package checks to 18:23; first push at minute 48 | The worker prompt requires the full `ce-code-review` persona set and the revert proof before a PR, whatever the diff size; CI cannot start until the push | Push and open the PR when focused tests pass; review runs while CI runs. Reviewer set chosen by diff: under ~150 lines, one pass; add security or API reviewers only when those paths change | aiur (aiur-agent skill, turn workflow); core (`.aiur/prompt.md`) | 20–25 min per core ticket |
| F14 | Core CI runs everything for any diff | #1621: 32 min PR → merged; #1528: three rounds, 83 min | No path filter on the workspace job; no retries; 13 % flake rate ([14](14-core-ci.md)) | As 14 proposes: affected-package selection, shards, a fast-fail lint and token-check job first (the #1528 token failure took a 25-min run to surface) | core | 15–20 min per run; 50 min on #1528 |
| F15 | A worker's self-declared blocker parks a launch ticket for 20 h | #1528: blocked 11-28 12:09:59, unblocked by hand 11-29 08:16:15; marked `priority:1 launch` at 13:40 while blocked | A worker can add a blocked-by after 3.5 min; nothing asks whether the blocker is real, and the blocker was itself in `agent:error` | Declared blockers need a decision within 15 min: aiur raises it to the Executor with the worker's reason; a blocker in error or parked state is flagged at once; `priority:1` on a blocked ticket alerts | aiur | 19.9 h here; 02 counts 22 declared blockers, none confirmed |
| F16 | No-op wake turns while waiting for CI | #1621: 4 turns; #1528: 8 of 10 turns; each re-reads the skill and sets ci-wait again | The daemon wakes the worker every ~6.5 min during ci-wait | Wake on a CI result only | aiur | no wall time; 12 turns of tokens on two tickets |
| F17 | Dispatch waits for the next poll | #1183: 67 s (first poll saw the issue 4 s before its label) | 60 s polling; label written after issue creation | `--todo` asks the daemon to dispatch now (local RPC); file with the label in one call | aiur | ~1 min |
| F18 | The merge loop sleeps 120 s, and takes stills in the same loop | #1186: lock free 18:42:19, batch 18:45:24 | `host-steps.sh` line 234; stills run serially in the loop | Start the merge runner on the PR-ready event; stills in their own unit | executor-host | 1–3 min; more when stills run |
| F19 | The game is built three times and typechecked twice per run | [15](15-games-ci.md) | Worker clean build, merge check, publish each rebuild | One build per sha, reused by publish | core + executor-host | 2–7 min |

## The ideal path, stage by stage

Budgets are for a small change to one game; the app budgets differ only where shown.

| # | Stage | Budget | What must change | Layer |
|---|---|---|---|---|
| 1 | Kevin's words → ticket with the target screen's still, file and line, `lane:expedite` | 1 min | Filing reply shows the screen (F6); the Executor sets the lane from the ask | core skills; aiur label |
| 2 | Ticket → worker running in a ready workspace | 1 min | Dispatch on the label write (F17); warm or worktree workspace (F1); expedite takes a reserved slot or the next free one ahead of the queue | aiur; Open-Games hook |
| 3 | The change, with the game's own tests and build | 5–8 min | Expedite prompt profile: no plan phase, no overlap review, no decision inventory, focused tests only | aiur prompt profile; core `.aiur/prompt.md` |
| 4 | First still → draft card for Kevin | +1 min, non-blocking | `gm review post --quick` (F5); one phone-portrait still, landscape if the change touches layout | core |
| 5 | PR ready | +1 min | `gm check --changed`, bounded (F2); no host stills or `judged:` step for the lane (F3) | core; executor-host |
| 6 | Merge check on main + this PR alone | 2 min (games); 5–12 min (app) | PR-ready event starts it (F18); expedite PRs are never batched and never wait for a bump or a publish (F7, F8); the release gate runs here (F10); path-filtered core CI (F14) | executor-host; core |
| 7 | Merged → published or deployed, from the tested sha | 4 min (game); 7 min (app) | Publish outside the merge lock from the sha (F7, F19); merge-triggered stack update and deploy (F12); the expedite change takes the hourly Netlify slot | core; executor-host |
| 8 | Real-path check of the live build | 3 min | Core #1619 (WebKit, iPhone profile, owner and Player) runs on every publish and deploy; on fail the previous build stays live and the ticket reopens | core |
| 9 | Card updated: "live", play link, before/after | 0 | Automatic from stage 8 | core |
| | **Total** | **≈ 18–22 min (game), ≈ 25–35 min (app)** | | |

Kevin's verdict is never in the path. The change ships on the worker's own evidence; his "needs changes" opens the next round as a new expedite ticket (F11).

## The expedite lane

A class of service for small changes, built once in aiur so any project gets it.

**Entry.** The Executor (or the in-app chat) labels the ask `lane:expedite` when it is a copy, icon, colour, spacing or single-element change. That is a judgment, so the model makes it. Code then enforces it at PR time:

- the diff stays inside one game folder, or inside `apps/web` source and tests;
- under about 150 changed lines and 10 files, not counting test files;
- no lockfile, `vendor/`, migration, shared package, CI or config change, and no new asset outside the lock.

A PR that breaks a rule is moved to the normal lane automatically with a comment saying which rule. Nothing is lost; it only loses its priority.

**What the lane changes.**

| Step | Normal lane | Expedite lane |
|---|---|---|
| Dispatch | next poll, behind the queue | at once, in a reserved slot (limit: 2 in flight, so the lane cannot starve the rest) |
| Workspace | per-ticket clone | warm workspace |
| Worker prompt | brainstorm → plan → work → review, overlap review, decision inventory, prototype review with 3–6 decisions | one phase: change, focused tests, still, card, ready |
| Code review | persona set before the PR | one self-review pass over the diff, in parallel with the merge check |
| Visual gate | host stills, Executor `judged:` | the worker's own still on the card; Kevin's look after it ships |
| Merge | batch with other PRs | alone, front of the queue, never behind a bump or a publish |
| Publish / deploy | after the batch, inside the lock | from the tested sha, at once; takes the hourly app deploy slot |
| Review card | blocking in practice | draft preview at first still, "live" card after the real-path check |
| Clock | none | each stage has a budget; aiur alerts the Executor when a stage runs 2× over, and a ticket more than 30 min from ask without a live build is listed first in the hourly pass |

**What is never skipped, in any lane.**

1. **The game's own typecheck, tests and build, on main plus the change.** For Goblin Cellar that is under 2 minutes. A small diff is not a safe diff.
2. **The release gate before merge** (rights, secrets, boundary). Trace 1 merged green and could not publish; the gate has to be a merge check, not a surprise afterwards.
3. **A real-path boot check on the published build**: WebKit with the iPhone profile, as owner and as Player, through the real app shell (core #1619). The Chromium check said "ok" ten times in a row on 11-29 while every game showed "Try again" on Kevin's phone ([16](16-game-breakage.md)). No ticket is "live" before this passes, and a failing build never replaces a working one.
4. **A phone-portrait still of the changed screen on Kevin's card.** The look is his call. It does not block the ship, but it must exist.
5. **The scope rules above.** Expedite is for small diffs; the rules are checked by code, every time.
6. **Rollback.** The previous build or deploy stays addressable, and the real-path check failing restores it without a person.

What the lane may skip: overlap review, the plan and brainstorm phases, the persona review set, the revert proof, the decision inventory and the 3–6 decision prototype review, host stills and the Executor's `judged:` look, stills at four sizes, and batching.

## What to build, by layer

**aiur** (any project)
- `lane:expedite` as a class of service: reserved slots with a limit, queue-jump, immediate dispatch on label write, a per-lane prompt profile, diff-size and path rules checked at PR time with automatic demotion, per-stage budgets with alerts.
- Warm workspace pool (one ready checkout per repo at main, refreshed on merge).
- Wake on CI result only; no periodic ci-wait turns (F16).
- A rework reason that cannot be queued retries or alerts; it is never dropped (F3).
- A declared blocker is decided within 15 minutes or raised; a blocker in error state is flagged (F15).
- A PR inside a running merge is frozen against rework pushes (F9).
- Push and open the PR at first green focused tests; reviewer set chosen from the diff (F13).

**core** (any game)
- `gm check --changed` with a time bound per gate and explicit "skipped" results (F2).
- `gm review post --quick <still>`: one command, draft-preview card (F5).
- Release gate as a pre-merge check, and a publish error that names the code and the file (F10).
- Publish from a sha without the shared checkout (core #1597), reusing the tested build (F19).
- Real-path health check on every publish and deploy with keep-previous on failure (core #1619).
- Verdict text classified into instruction or comment; instructions on ready or merged work become follow-up tickets at once (F11).
- Filing step shows the target screen's current still (F6).
- Path-filtered, sharded CI with a fast-fail job ([14](14-core-ci.md)) (F14).
- Stack update, core bump and web deploy as separate merge-triggered units (core #1592, #1594) (F12).

**Open-Games**
- Workspace hook: worktree off a local mirror, offline install (F1). This is a five-line change and saves 5.5 minutes on every ticket today.
- CI rule: no new files under `games/*/review/**` outside the lock; prompt line: evidence goes to `assets-local/review/` (F10).
- Blobs: a `test:fast` (related-tests) script for the expedite check; the full suite (210 files, 5.6 min median) stays for normal PRs.

**executor-host** (until the above lands)
- `og-batch.sh`: when a PR drops out, still merge the PRs whose games it does not touch (F8). Expedite PRs run alone.
- Publishes outside `.og-merge.lock`; a waiting worker PR goes ahead of a bump; bumps skip games whose runtime packages did not change (F7).
- `auto-update.sh`: poll core main every 30–60 s in its own unit, not after a 1,800 s sleep behind the bump (F12).
- `host-steps.sh`: start a merge on PR-ready, not on a 120 s loop that also takes stills (F18).

## Expected effect

| | Today (traces) | After the Open-Games hook, host fixes and gate-in-merge (days) | With the expedite lane (weeks) |
|---|---|---|---|
| Small game change, ask → live and checked | > 2 h | ~45 min (estimate) | 18–22 min (estimate) |
| Small app change, ask → live and checked | 2.25 h to 25 h | ~75 min (estimate) | 25–35 min (estimate) |
| Normal feature | 5 h median filed → merged (02) | ~3 h (estimate) | ~90 min (estimate) |

The first column of fixes is small: F1 (hook), F7 and F8 (host scripts), F10 (gate as a merge check plus the CI rule), F12 (poll main) and F18. Together they remove about 60–90 minutes from each of the traced tickets without any new lane.

## What could not be measured

- **Why `auto_publish_failed` at 18:56 and 19:14**, from logs: the publish log prints no reason and the job ids do not appear in `~/ogm-stack.api.log`. The cause given here (review PNGs refused by the rights gate) is from the Executor's fix PR #1191, not from a log line.
- **Live times for traces 1 and 3.** Neither was live when measured (19:39Z). Trace 3's times after 19:37 are estimates from the loop's medians.
- **How long a publish and a real-path check take with no queue.** Publish steps have no timestamps; the 4 min and 3 min in the minimum tables are estimates bounded by build-id times and 02b's medians.
- **How often an ask is filed against the wrong target.** One of four traced here. Nothing records it.
- **`gm check` and `gm look shell` timeout rates** across all tickets. Two rollouts were read; both timed out. A full count needs every rollout scanned.
- **What `after_create` spends its 6 minutes on** (clone vs install). The hook logs only its total.
- **Whether the persona review catches enough to earn its 17 minutes.** It found one real defect on trace 3. A sample of reviews with and without findings would tell.
- **Kevin's time to answer when a card arrives early.** His verdicts here came 18 and 22 minutes after the cards; 02 has the median at 11 minutes.

## Files

- `23-scripts/tl.py`: merges an issue timeline and its PR timeline into one list.
- `23-scripts/rollout.py`: prints a Codex rollout as a command timeline with durations.
- Cached GitHub JSON: `~/.cache/ogm-cycle-time/23/` (not committed).

## Verification

2026-11-29, about 19:57Z. Adversarial pass by a second researcher, read-only. Every cited log line, script line and ticket was opened. GitHub calls: 3 (the rest from the first researcher's cache in `~/.cache/ogm-cycle-time/23/`). Helper: `~/.cache/ogm-cycle-time/v23.py` (rollout command extractor). Nothing was built or run.

**Result: 5 confirmed, 9 corrected, 1 unverifiable, 0 refuted.** The traces hold almost to the second. What changes is several root causes, three fixes that are already built or half built, and four savings that are too high.

### Verdicts

| # | Finding | Verdict | What changed |
|---|---|---|---|
| 1 | Games workspace takes 6 min | **Corrected** | Times confirmed (aiur.log 285408, 300381, 309138). Re-count for 11-27 → 11-29: 19 games hooks, all over 5 min, median 353 s, 126 min in total (not 26 hooks and 151 min: the "26" mixed in 9 slow core hooks; core is 52 hooks, median 41 s, not 26 s). Cause is sharper than "4,908 files": each clone downloads a **3.14 GiB pack** and checks out 1.8 GB, of which `games/blobs/review` is 619 MB of committed stills and Dusk Helm 729 MB (`du` of workspace 1192; Goblin Cellar itself is 6 MB). The hook already tries `pnpm install --offline` first, so that half of the fix exists. A local mirror removes the download but not the checkout: the worker's own local `--depth 1` clone took 1–3 min (rollout 17:50:15 → 17:53:08). Add a sparse checkout of the ticket's game. Saving 3–5 min, not 5.5 (estimate). |
| 2 | `gm check` runs 9–12 min | **Corrected** | Times confirmed: #1183 (goblin-head icon) 18:02:42 → 18:14:28, 33 polls, exit 1; #1182 (Tap for sound) 17:31:00 → 17:40:14. The root cause is wrong. `gm check` already picks gates from the diff (`check/index.ts` lines 99–111, look step called with `changed: true`, line 331) and the capture already has a bound: `gm look shell --timeout` defaults to **600 s** (`look/shell.ts` line 60). The 10 min is that deadline expiring because the browser capture never finishes. Final output: "shell capture timed out while running the browser" plus "missing design/look-scope.json". A `--changed` flag would not help, since the diff is visual. Fix: find why the capture hangs (lead: the worker's stills succeeded with `GM_VERIFY_SOFTWARE_GL=1`; `gm check` was run without it), cut the default to about 90 s, and check for the missing look scope before starting the browser. |
| 3 | Worker waits for host stills; answer not delivered | **Confirmed** | host-steps.log shows three stills of #1182 at head 9a526d1d (17:54:11, 18:08:19, 18:16:04), the first two followed by "reason could not be queued ({:dispatch_failed, :cause_unknown})". Count is 15 such lines, 12 with `cause_unknown` (not 14 and 11). |
| 4 | Kevin sees the picture 12–56 min late; wrong screen | **Corrected** | Times confirmed. Two root-cause errors. (a) The filing reply did name the screen: the Executor wrote "I filed it for the Blobs title screen only (games ticket 1182)" at 17:16:11 (transcript). Kevin sent his next message 2 s later. So the miss is a guess made without asking, stated in text he did not read; a still may help, but that is not shown. (b) `gm review post` already exists: the worker ran `gm review post --help` at 17:58:03, then hand-built the JSON payload at 18:01:25. The gap is that it needs a hand-written payload, not that the command is missing. |
| 5 | Core bump holds the merge lock 92 min | **Corrected** | Lock span confirmed (17:10:29 → 18:42:19; `og-merge.sh` line 6, `og-batch.sh` line 25). The inside is misread. Build ids are created when a build is registered, after it is built and staged (`services/api/src/builds/publish.ts`, `registerBuild`), so each id marks the **end** of that game's publish. CI ended about 17:20:30 (RestoreBound test at 09:20:09 local in the log), not 17:32. Then Blobs ≈ 12 min (to 17:32:20), **Dusk Helm 37 min** (to 18:09:42), Goblin Cellar 20 min (to 18:29:21), RestoreBound 13 min and failed (18:41:59). Blobs and Dusk Helm ended "automatic release skipped", so about 49 min of the lock produced no release. The "187 PR-hours" is the number note 15's own verification already cut to 43 PR-h for ungated PRs. Caveat on the 15 min wait of PR #1186: the Executor's first `judged:1186@04ebaa74` key (18:30:09) was 8 characters and host-steps matches 9, so part of that wait may be the visual gate; the corrected key's time was not found. Core #1597 (publish from a sha) is filed, not built. |
| 6 | Green batch thrown away | **Corrected** | Logs say what is claimed. The loss is smaller: batch 1's log ends 18:52:23 and the PRs merged at 18:56:02, so the throw-away cost **3.7 min** each. The other 5 min is PR #1186 sharing a batch with a Blobs PR (210 test files) when its own check takes 1.8 min. Also 113 s between batch 1 ending and batch 2 starting is the 120 s loop sleep. |
| 7 | Merged work cannot publish (review stills) | **Corrected** (cause now confirmed from a log) | The note says the reason is in no log. It is: `~/ogm-stack.api.log` has `build_auto_publish_failed` for both job ids (j_37889a8a, j_9c9aac8b) with `code: gate_refused`, `rights`, 8 files under `games/goblin-cellar/review/1183/`. The log must be read with `grep -a`. Core commit 5a1a17061 (11-28) already logs the gate code and file, so that fix is half built; what is missing is `gm publish` and `og-publish.sh` printing it. Still not live at 19:57Z (61 min after merge); fix PR #1191 open 29 min. The "34 RestoreBound" figure: the API log holds 33 failures on 11-29, **19 RestoreBound and 14 Goblin Cellar**, with five different gate reasons (rights tool unavailable, secret, size, denylist, rights). This also yields a number the note could not measure: Goblin Cellar merged 18:56:02, build registered 18:58:54, so an unqueued publish takes **2.9 min**. |
| 8 | Kevin's note dropped, refiled 46 min later | **Confirmed** | Comment 18:45:19, rework 18:45:26 → human-review 18:45:53 (27 s), closed 18:58:42, ticket #1192 (remove HUD number chips) created 19:31:42. Kevin's first verdict asked to "remove the hud icons"; the worker removed icons and kept numbers, so the second round came from an ambiguous first note. |
| 9 | Nothing notices a core merge for 30+ min | **Corrected** | Confirmed: `sleep 1800` at auto-update.sh line 119; merge 18:56:32, noticed 19:37:16; services on the new main at 19:45:20 (48.8 min, now measured). Services median 33.6 min, p90 86.7, n=93 re-derived. The web number is not caused by the loop. Of the 39 web samples, 15 fall in the failed-deploy window (six `web deploy FAILED` lines, 11-28 14:46 → 11-29 00:56) and 11 cross Kevin's quiet hours. The 17 clean ones have a **median of 39 min**. The Demo pill's 169 min is 138 min of quiet hours. Note 20 already says this. Saving on web changes is about 30 min, not 2 h. |
| 10 | Eight reviewers before the first push | **Corrected** | Eight `spawn_agent` calls, one after another, 17:57:10 → 18:06:21; the last finished 18:06:50. So the reviewers took **9.7 min**. The next 7 min (to 18:14:09) was fixing and testing the real defect they found, which is useful work. Pushing at 17:57 would start CI 27 min sooner, but the 18:14 fix would restart it (CI cancels in progress, `ci.yml` line 16). Saving 10–15 min, not 20–25 (estimate). |
| 11 | Core CI runs everything; each red costs a round | **Confirmed** for the two traces | PR #1624 31.8 min, PR #1609 82.8 min. Small corrections: browser and voice jobs are already path-filtered (`ci.yml` lines 42–84); lint is the first step (line 103), so only the token and migration checks, which are tests, fail late. PR #1609 is 8,367 added lines, 8,147 of them one generated migration snapshot. Note 14's aggregates were not re-derived. |
| 12 | Self-declared blocker parked a launch ticket 20 h | **Confirmed** | `aiur_declare_blocker` tool call logged 04:09:51 PST (12:09:51Z); 19 "blocked by open dependency #1449" skips in one later log; removed by hand 08:16:15. The fix is supposed to exist: CLAUDE.md says a declared blocker no longer pauses a ticket and raises a `dependency.declared_blocker` alert. Neither happened: 0 such alerts in the daemon log, and dispatch was declined for 20 h. That is an aiur defect to report, not only a missing feature. |
| 13 | No-op wake turns in ci-wait | **Corrected** | Confirmed and undercounted: core #1621 (Coming Soon pill) had 7 turn starts in 4 clusters (pairs 30 s apart), not 4. The fix is already built: `agent.ci_wait_rewake_minutes` (aiur `config/schema/agent.ex` line 251, default 5). Open-Games set it to 120 on 11-21; the core `.aiur/config` does not set it. One hot-reloaded config line. |
| 14 | Dispatch waits for the 60 s poll | **Confirmed** | aiur.log 296993 (17:37:01, no state label) and 297530 (17:38:09). Labels were written 2 s and 6 s after the issue. |
| 15 | No fast lane | **Unverifiable** (design and estimates) | The inputs hold where checked. The note contradicts itself on the floor: "about 13 minutes" in the short version, 19 in the table. The 0.3 min workspace needs the sparse checkout (see 1). The 2.9 min publish measured above supports the 4 min estimate. "5 h → 90 min" for a normal feature has no measurement behind it. Reserved slots are not built in aiur. |

### Important waits this note missed

1. **Review stills are committed into the games repo, and that causes two of the findings.** 619 MB under `games/blobs/review` and a 3.14 GiB pack make every workspace take 6 minutes; 8 PNGs of the same kind blocked Goblin Cellar's publish. One rule (evidence goes to `assets-local/review`, never the repo) plus a history clean-up fixes both.
2. **The release gate failed after merge 33 times on 11-29 across two games**, 18 of them before 08:40Z with no code logged. Goblin Cellar alone failed 14 times for five different reasons before the stills. Merging work that cannot publish is the normal case, not a one-off.
3. **The fix for a blocked publish queues behind the thing that blocks it.** A second bump merge started at 19:07:12 and took the lock again; fix PR #1191 was still open at 19:57. Each bump also republishes RestoreBound, which is known to fail (about 13 min of lock per bump).
4. **Publishing is about seven times slower inside a bump** (Goblin Cellar 20 min in the bump, 2.9 min alone after the merge). Not explained; note 15 points at the fresh cache directory each publish forces.
5. **Capture without software GL** looks like the common cause of the `gm check` and `gm look shell` timeouts (finding 2); a lead, not proven.
6. **Label thrash and double turns.** #1183 (goblin-head icon) flipped rework ↔ in-progress four times in 3.5 min (18:19:56 → 18:23:30); ci-wait wakes come in pairs.
7. **The Executor's hand-written `judged:` key had the wrong length** (8 characters where the script checks 9) and had to be written twice. A hand step with a silent format.
8. **Core merge → web is dominated by the 10-hour failed-deploy window and the quiet hours**, not the loop (note 20). The loop fix alone will not move that median much.

### Could not check

- When the corrected 9-character `judged:` key for PR #1186 was written, so the split of its 15 min wait between lock and visual gate.
- Why the browser capture hangs; nothing was run.
- Note 14's CI aggregates and the 22 declared blockers of note 02.
- The clone and install split inside the hook; only the total is logged.
