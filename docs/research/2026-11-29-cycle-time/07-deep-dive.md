# 07 Deep dive: the full timeline, minute by minute

2026-11-29. Synthesis of the 14 verified lens notes in [deep/](deep/) (10 to 23, plus the rewrite question in 24). It builds on [02](02-where-time-goes.md), which ranked the slow tail. This one answers Kevin's follow-up: "even 5 hours to finish feels slow", so it looks inside the fast median path as well as the tail.

Rules used here:

- Only findings the second-pass verification **confirmed or corrected** are used, with the corrected numbers. Refuted and unverifiable ones are listed in their own section.
- Every saving is an **estimate**. Nothing was built or run.
- "Band" means the tickets nearest the median (merged 3 to 8 h after filing): 22 core tickets ([deep/10](deep/10-median-core.md)) and 20 games tickets ([deep/11](deep/11-median-games.md)). The band over-weights 11-22 to 11-24, when the fleet was capped at 2 to 3 workers, so band waits are higher than a normal day. Where an all-tickets number exists it is shown beside the band number.
- Ticket numbers: "core #n" is its-everdred/open-game-maker, "OG #n" is its-everdred/open-games.

## The answer in one screen

| | today, median | today, worst seen | target (estimate) |
|---|---|---|---|
| Ask to filed | 25 to 35 s (6 asks timed) | filed against the wrong screen: 88 min lost ("Tap for sound", OG #1182) | 1 min, with the target shown back |
| Filed to merged | core 4.6 h, games 5.0 h | p90 47 h and 49 h; slowest real tickets 113 h median | goals, with no measurement behind them: normal feature 90 min to 2 h; small change 15 to 25 min |
| Filed to live | core 5.9 h, games 5.4 h (band: core 5.9 h, games 7.7 h to the play check) | 25 h for a 25-line Demo pill (core #1528); 280 h for the Blobs buttons (OG #663) | normal feature about 2 h (a goal); small game change 18 to 22 min; small app change 25 to 35 min when it needs no web deploy or is checked on a preview copy (decisions 22 and 23 in [06](06-HANDOFF-voice.md)); a web deploy adds 8 to 12 min and waits for the hourly slot |
| Live to verified working | no stage exists; no ticket has a pass record | iPhone "Try again" for the owner, 36 h or more, with the play check green for the last 17 h | 3 to 5 min, real path, recorded per ticket |

In the core band the agent thinks or edits for **34 of 355 minutes** (10 %). That split comes from 22 core tickets, most of them from days when the fleet was capped; stage medians do not add up to the total ([deep/22](deep/22-external-fast-flow.md)), so treat it as a guide. Queues are 50 %, machines 28 %, rework 11 %, people 1 %. On a small change the work is 4 to 10 minutes and none of the four small asks traced on 11-28/29 was live and checked inside 2 hours ([deep/23](deep/23-small-change-fast-lane.md)).

The five biggest levers, in minutes per ticket (all estimates, they overlap, do not add):

1. **Stop wasting worker time.** A worker's turn is ended when a review helper thread goes idle, and its running commands die within a second: 761 kills, 31.5 h in 4.1 days (about 54 h a week), median 7 min and p90 42 min per ticket hit. The trigger could be traced for 274 of the 594 kill moments; 191 of those (70 %, 9.7 of 16.0 h) follow a helper going idle. So the proven share is about 38 h a week, and up to 54 if the untraced moments have the same cause. `pnpm lint` has never passed in a core workspace (0 of 57 runs: 36 killed, 9 died at a check that cannot pass, 2 Prettier, 10 other) and cost 10.5 h; the killed runs are counted in the 761 too. Core re-wakes CI-waiting workers every 5 minutes (41 no-op turns in the band). The win is worker and slot time. It does not shorten the slot wait, the largest band interval (84 to 99 min): that was set by Codex quota and aiur's CPU pressure gate (see §2).
2. **Deploy on merge, not on a loop.** A merged core change waits a median 29 min to be noticed, then 9 min to build. A core fix a game needs takes 109 min to be pinned in the games repo.
3. **Core CI: 29 min for a green run with browser tests (24 is the median run), everything for every PR, no retries in the test config** (aiur already reruns a known flake once). Shards, a fast first job, affected-only selection and retries bring a run to about 10 to 12 min.
4. **The games merge path.** One lock covers test, merge and publish; core bumps (about 9 a day) take it first and republish all four games; visual PRs wait on a look from a Claude session. Median 52 to 78 min from ready to CI start since batching began on 11-23; over the whole window the median is 28 min ([02](02-where-time-goes.md) cause 9; 15.5 for single merges, 78 batched).
5. **No fast lane and no trust in "live".** A two-line fix goes through the same ceremony as a feature, and a red check changes nothing: player-facing breakage added up to about 160 to 190 incident-hours over eight incidents in a 336-hour window (a sum per incident, not clock time).

## The timeline, stage by stage

### Stage medians and worst cases

Minutes unless marked. "All" = every merged ticket in the window from the ledger; "band" = the median-path sample.

| Stage | core median | core worst / p90 | games median | games worst / p90 |
|---|---|---|---|---|
| Ask to filed | 0.4 | wrong target, see above | 0.4 | same |
| Filed to an agent state | 0 | p90 1.9 h; core #566 publish-from-workspace sat 283 h untriaged | 1 | follow-ups parked 33 to 126 min; OG #663 Blobs buttons 218 h |
| Ready to dispatched | all 17; band 99 | p90 19 h; 224 min in band (core #1320 controller icons) | all 4; 11-23 to 11-28 tickets 50; band 84 | p90 2.9 h; 367 min in band |
| Dispatched to worker running | 0.6 to 1.0 | p90 2.5 to 4 min; 11 min | 6 (workspace clone 353 s) | p90 10 |
| Worker running to first PR | 76 (all), 76 to 102 (band) | p90 9.1 h | 33 (all); band agent stage 41 | p90 2.3 h |
| PR opened to ready (games visual gate) | 0 | n/a | 53 on fast tickets; 89 with host stills, 10 without | slow tickets 8.4 h |
| Ready to green CI (core) / ready to CI start (games) | all 34; band 49 to 53 | p90 3.1 h; core #803 pause menu 15 CI attempts in 19 h | 52 ungated; 78 all batched | p90 7.5 h; OG #819 tablet plaques 155 h in ci-wait |
| CI and merge (games) / green to merged (core) | 2 | p90 1.6 h | 15 (5 to 9 on a quiet host) | 30 |
| Merged to on the stack (core) / to published (games) | 40 (29 unnoticed + 9 build) | p90 91; 302 | 8 all; 20 band | p90 2 h; 25 h in the 11-28/29 outage |
| On the stack to web app (web changes) | merged to web 74; 39 on clean days | p90 3.6 h; 20.3 h | n/a | n/a |
| Core merged to pinned in games | 109 since 11-26 (3.0 h over 15 days) | 33.5 h between pin moves (cause not traced; the shared pin is not shown to be it) | n/a | n/a |
| Live to checked | deploy check finishes about 14 min after services (file times only) | New Game check has never run; no per-ticket record | 10 after publish | 36 of 180 play logs red, none acted on |
| Review loop, verdict to next round visible | 283 to 329 | p90 about 25 h | same | OG #31 merchants 36 rounds |

### 1. Ask and filing

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| The ask is filed in seconds with the Executor's reading written in as Kevin's | "Tap for sound": filed 25 s after the ask against the Blobs title; Kevin's verdict 88 min later: "no i said only the OGM title". 9 wrong-target verdicts in 11 days, 3 in the last 4 | Executor transcript 17:15:37 to 17:16:11; pick `dec_2e5509c250a35962` ([deep/19](deep/19-review-and-specs.md)) | Nothing shows Kevin which screen or object the ticket targets; his next message came 2 s after the Executor's restatement | core (filing step), review page |
| The ask clock is not recorded | 6 asks have a time | [deep/19](deep/19-review-and-specs.md), [deep/23](deep/23-small-change-fast-lane.md) | No field or event | aiur, voice/chat layer |
| Skills the label promises are not loaded | 253 of 565 Codex sessions (45 %) had no mapped skill; `impeccable` inlined in 1; the goblin icon ticket (OG #1183) had `role:ui` and an empty list | rollout "Skills for this ticket" sections; games `.aiur/config` had no `role:ui` entry until 11-29 18:47Z | The label-to-skill map has holes; an empty mapped list raises nothing | core/open-games config, aiur |
| Unasked work | 97 follow-up tickets auto-filed from worker suggestions (36 % of games tickets); every one labelled `game:blobs` whatever its game | `host-steps.sh` lines 201 to 211 | A 11-15 policy plus a hard-coded label | host |
| Wrong phase label parks a ticket | Glass buttons (core #1578): `phase:mock model:low`, mock broker refused Kevin's screenshots, 50 min idle until the hourly pass | ticket events 03:27 to 04:17 | A worker's blocked event wakes nobody | aiur, core |

### 2. Triage and the queue

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| Slot wait | band: core 99, games 84; all tickets 17 and 4 | label intervals; [deep/10](deep/10-median-core.md) F1, [deep/11](deep/11-median-games.md) F3 | On 11-22 to 11-25 the cap of 2 to 3 was a Codex-quota decision (config backup comments), plus aiur's CPU pressure gate (89.5 % against 88 % at load 61). Not NUC slots: with the cap at 3, core ran 1 to 2. Freeing slots or raising the cap does nothing while either limit holds; the levers are provider capacity and lower host load | provider capacity, host load |
| Slots held by turns that do nothing | core: 41 CI re-wake turns on 22 tickets, 440 slot-min (18 % of the sample's in-progress time, upper bound). Fleet: 2,540 Codex turns under 2 min did nothing | `agent.ex:239` default 5 min; core config unset; games set 120 | Re-wake timer shorter than CI; a check-in ping starts a turn | aiur, core config |
| Blockers nobody is working on | 49 core tickets waited 2.9 h or more from ready to dispatched (941 of the 1,017 h total); slots were free, and the holds were dependencies and quota ([deep/18](deep/18-build-queue.md) finding 11). Of about 960 dependency-held hours on the 24 tickets held on 11-29, about 795 were behind a blocker in error, in review with no PR, in another repo, or never started. The shared component library (core #1449) sat in `agent:error` 27 h holding 11 tickets | `blockers.py`; alert "1449 (error) holds 11" open 16 h | States with no exit; blockers stopped on Executor-owned inputs; edges added after dispatch and never needed (core #1528 Demo flag 19.9 h, core #1533 Player-only audit 14.8 h) | aiur, Executor |
| Cross-repo and draft blockers | games tickets try to start on a core branch: 1,479 declines on 9 tickets, 93 % with a core blocker. Four core drafts sit green and untouched for 33 to 70 h, each for its own reason: the controller layer (core #1394) and public rooms (core #1406) need a change in Open-Games, and the worker's GitHub guard refuses a cross-repo push; the Unity prefab import (core #1348) needs its export run as a host step (it was killed by the memory cap and by restarts); the per-ticket chats draft (core #1450) does not meet its acceptance list | `optimistic_start.ex:40-52`; PR bodies ([deep/17](deep/17-aiur-lifecycle.md) finding 2) | A ticket that spans both repos has no path; a draft that means "blocked outside the ticket" gets no answer | planning, aiur, Executor |
| A ladder ticket that stays open holds the next rung | the Blobs face-mocks ticket (OG #1134) stayed open through later rungs and held the two build tickets behind it (OG #1135, OG #1136) about 44 h across the two | [deep/18](deep/18-build-queue.md) missed waits | one ticket climbs the mock-to-build ladder (Kevin's 11-16 choice) while other tickets depend on its first rung | planning |
| A declared blocker stops dispatch with no alert | the Demo flag ticket (core #1528) was declined for 20 h after its worker declared a blocker; 0 `dependency.declared_blocker` alerts in the daemon log | [deep/23](deep/23-small-change-fast-lane.md) finding 12 | the alert that should replace the pause never fired: an aiur defect | aiur |
| A silent park | the SDK verify ticket (core #1050): 53 h parked by the 80-dispatch latch, then 83 h queued without a ready mark. The latch event says "no Executor action is needed" | [deep/12](deep/12-slow-tail.md) finding 6 | a park that tells its owner to do nothing | aiur |
| Untriaged and unreleased tickets | 8 of the 25 slowest tickets: 1,166 h. After release the first PR came in 0.2 to 1.2 h | [deep/12](deep/12-slow-tail.md) | aiur already raises `stale_needs_triage` and `invalid_state_labels` (status prints `TRIAGE needs-triage >1h 19`); about 17,000 wakes sit unread. Alerts without an action | aiur (act, do not alert) |
| Restarts drop queued work | a rework dispatched in the same daemon run starts in under a minute; one that straddles a restart waits a median 42 to 360 min. 72 of 225 rework dispatches straddled one and hold up to 81 % of rework dwell (an estimate: some of those tickets were also paused or held, and the cause after boot was not traced) | [deep/17](deep/17-aiur-lifecycle.md) verification | 33 restarts in 48 h; released claims re-queue behind boot | aiur, host |
| The core build queue is off | no list ordering on core since 11-28 21:01Z. The stored queue holds 19 lists and 79 items; three launch lists are empty, four phase lists from 11-05 still hold 40 items, and the versus-puzzle phase list shows 0 of 28 and "stalled" on every read. No measured cost yet: every waiting core ticket is dependency-held, so order is not what holds core today | aiur #8264 open; `.aiur/config:41-42`; `queue.json` ([deep/18](deep/18-build-queue.md) findings 6 and 12). `.claude/skills/gm/SKILL.md:48` still tells the Executor to avoid `priority:0`, which the running build ranks first (finding 14) | queue server blocks boot on a GitHub read; nothing archives a stale list | aiur, core |

### 3. Workspace and the worker's turn

Codex workers spend 20 % of turn time thinking, 69 % waiting on commands, 9 % on tool overhead ([deep/13](deep/13-worker-turns.md), 4,091 turns).

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| Commands killed mid-run | 761 commands, exit 137, 35.9 h of run time; 31.5 h wall in 4.1 days; 121 of 161 tickets hit, median 7 min, p90 42 min, worst 142 (core #1348 Unity prefab import) | commands die 0.05 to 1.3 s after the daemon logs a turn completion; 183 of 186 false completions with a command running killed everything. Daemon logs start 11-27 19:28Z, so the trigger was traced for 274 of the 594 kill moments: 191 (70 %, 9.7 of 16.0 h) follow a helper going idle, 19 the worker's own thread going idle, 22 a real turn end, 42 nothing in the log. Proven share: about 38 h a week of the 54 (by hours the share is 61 %, about 33 h) | aiur treats any thread going idle as the worker's turn ending (`notification_policy.ex:36-38` has no thread-id check), so a code-review helper finishing ends the main turn. Whether aiur or Codex then performs the kill is not settled. Also inflates turn counts (2,130 counted, 1,510 real) | aiur |
| A gate that cannot pass | `pnpm lint`: 0 real passes in 57 runs (36 killed, 9 died at the check that cannot pass, 2 Prettier, 10 other or unknown), 10.5 h; whole-repo gates about 28 h. Both figures overlap the killed commands above | `check-ignore.mjs` runs `git check-ignore assets-local/x`; the hook makes `assets-local` a symlink, git exits 128. AGENTS.md line 8 tells workers to run it | hook and check disagree | core |
| Tests | 124.5 h of 402.6 h; 34 % of runs fail; `@ogm/api` vitest median 118 s, half of it import | rollouts; "Duration 71.02s (import 52%)" | heavy start-up per test file; tests time out under host load | core |
| Cold workspaces | games: clone 353 s median (2.77 GiB pack; 1.39 GB of review stills on main). Core: 77 of 96 tickets ran `pnpm install` themselves after a "prettier not found" | `aiur_perf workspace_hook`; `.aiur/hooks` | review media committed to the game repo; core hook does not install | open-games, core |
| Game builds | 22.8 h; Dusk Helm 224 s median, twice as slow when the card index is read-only (406 vs 193 s) | EROFS on `assets-local/index`; `~/.cache/ogm/assets` not in `writableRoots` | workers cannot write the shared caches | host config |
| Shell start-up | `bash -lc true` 3.2 to 8.5 s at load 60; 50,263 commands in 4.1 days | `~/.bashrc` sources nvm before the interactive guard | login shell loads nvm on every command | host |
| Captures | `gm look shell` failed 190 of 303 runs (11.2 h); `gm check` hits its 600 s capture deadline on a 2-line change | rollouts; `look/shell.ts:60` | software-GL browser on a loaded host; the default deadline is 10 min; lead: `gm check` runs without `GM_VERIFY_SOFTWARE_GL=1` | core |
| Handoff refusals | 399 of 1,564 state calls refused (both repos); 166 for the PR body's "Local tests" format; 178 left unresolved, which starts no-op turns | `local_test_evidence.ex:75` | a strict gate on hand-written text | aiur |
| Review before the first push | eight reviewers in sequence, 9.7 min, on a 123-line change (core #1621 Coming Soon pill); first commit to PR opened is a median 29 min in the core band, with CI not running | rollout 17:57 to 18:06 | the prompt requires the full review set before a PR | core prompt, aiur-agent |
| Interrupted turns | 128 turns over 10 min aborted (120.7 h); 53 had edits and no commit; about a third end within 10 min of a daemon restart | `turn_aborted` records | no checkpoint before an interrupt | aiur |

### 4. PR, CI and the merge path

**Core.**

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| CI run time | green PR run 29.1 min (15.7 two weeks ago); browser job 24 to 28, workspace job 18 to 19 | `--workspace-concurrency=1` added 11-19 (commit 46c1e04c6), the day the median stepped up | two serial test lists, no shards; three jobs each build | core |
| Everything runs for every PR | 67 of 403 merges touched no package and ran the 18-min job; 86 web-only merges waited about 12 min for gm-cli suites; the filter also skips a package's own browser tests on up to 58 merges | `ci.yml` `browser_paths`; two-dot diff | hand-written path list; `gm-verify` builds `apps/web` without declaring it | core |
| First-run reds | 10 of 22 band tickets (33 % over all branches); first red to merge median 86 min | 5 of them cheap checks the worker never ran | no fast pre-push gate; the content checks sit inside 7 to 14 min unit suites | core |
| A red verdict is late | reported when the slowest job ends: median 20.5 min; 24 min of dead wait on the fast web deploy ticket (core #1264) | `required` needs all five jobs | no fail-fast | core, aiur |
| Flakes | 9 to 17 % of full runs; about 24 h a week proven (43 fail-then-green reruns in two weeks), up to 45. This overlaps the CI run time above | no `retries` in the test config; dot reporter. aiur already reruns failed jobs once when every failing test is a known flake or outside the diff (`agent.ci_recovery_enabled`, on by default; [deep/14](deep/14-core-ci.md) finding 4) | timing-sensitive assertions under software GL | core |
| Own pushes cancel own runs | 170 of 847 PR runs cancelled a median 12.3 min in; 37 h in two weeks | cancel-in-progress | fix-up pushes | aiur-agent, core |
| Red main | 22 red episodes, 61 h; 51 % of main runs cancelled. The border blend and font filter PRs (core #1551, #1552) lost 72 and 90 min to a test already failing on main | aiur's main watch is off on the core daemon (`main_watch=off`) | nobody owns a red main | core config |
| Worker `gh` calls held | shared menu ticket (core #1294): PR opened 117 min after the work was done | "governed gh call exceeded 45s" | unproven. One GitHub identity shared by workers, daemons and the Executor is supported, not proven ([deep/10](deep/10-median-core.md) F8), and the API budget is not a constraint now | aiur |

**Games.** Normal game PRs already test only their own game (since 11-20, `og-local-ci.sh` lines 21 to 45).

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| The Executor's look at visual PRs | 33 PRs, 440 PR-h in six days; the largest ready-to-start wait. Portrait-title PR (OG #1039) waited 207 min; that look found a blank phone menu | `host-steps.sh` line 60 waits for a `judged:` key | a judgment step only a live Claude lane can do; that lane died 11-29 14:30Z | host, aiur (look judge) |
| Host stills | 312 captures, median 13.8 min, 93 h; a third fail (216 of 636). Stills reach the worker only through a rework message that failed 15 times ("reason could not be queued") | `host-steps.log` | prompt lines 65 to 66 still say stills are host-only though core #782 closed 11-14 | open-games prompt, aiur |
| One loop does everything | one pass ran 10:01 to 12:54Z on 11-24 with six captures while PRs sat ready; 22.8 PR-h lock-free wait for ungated PRs | `host-steps.sh` lines 73, 94 to 216, 234 | serial loop | host |
| The merge lock | ungated PRs before the outage: median 52 min, 51 % of it under a core bump. Bumps held the lock 44 % of 154 h | `og-merge.sh:6` blocks on the lock, `host-steps.sh:73` only polls it, so a bump always wins | one lock for test, merge and publish | host, aiur merge pipeline |
| Publishing inside the lock | 58 % of batch time is after the last merge (20.5 vs 10.2 min); the post-publish check runs inside `gm publish`, about 25 h of lock since 11-23 | `og-batch.sh:141-146`; `publish/index.ts:996-1005` | publish added as a tail step | host, core |
| Bumps that change nothing | 27 to 31 % of pin moves provably change no runtime package; each tests and republishes four games | `vendor/core.json` hashes; `gm-sdk` changes bytes without source changes | bump keyed on the commit id | core |
| Batches | bisect by PR position; a Blobs type error delayed Dusk Helm PR #960 by 48 min; a green set is dropped when a sibling's head moves | `og-batch.sh:94, 115, 126` | not partitioned by game | host |
| Same-game conflicts | 17 PRs, median 4.8 h later, 127 PR-h in 6 days; `main.ts`, `World.ts`, `game.ts`, `decisions.json`, the 646 KB `assets.lock.json` | merge-commit diffs | features register by editing hub files | open-games, core |
| The release gate is ignored before merge | `ogm/boundary` was red on PR #1186 (Goblin Cellar HUD) before it merged; the publish was then refused for the same 8 files. It is red on 54 of the last 60 merged PRs | `services/commit/src/boundary`; two standing false reds | the merge step never reads GitHub checks | core, host |
| The boot gate never ran | 0 of 725 merge logs | `og-local-ci.sh:47` looks for `gm` in the wrong folder | silent skip | host |

### 5. Review and rework

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| "Rework" is mostly not a send-back | 52 % of games rework labels and 80 to 86 % of core's are bookkeeping, CI or wake-ups | `writer=` in daemon logs | one label for seven causes | aiur |
| Cards that tell Kevin nothing | 39 of 163 negative verdicts (no playable link, duplicates); 18 of the last 36, which is half of his complaints that week, not half of his send-backs: 7 of the 14 duplicate verdicts were approvals with a complaint attached. About 25 wasted looks and 16 real rounds a week | `og-batch.sh:149` asks for a review round after every merge, bug fix or not | no "boots into the scene" check, no dedupe | core, host |
| Ticket-writing errors | 49 of 163 (wrong target or phase, his reference not carried, skills not loaded) | hand classification, one reader | filing in seconds; skill map holes | core, Executor |
| Each avoidable round | about 4.7 h (14-day loop median 283 min) | `review-loop-metric.py` | worker time times rounds | all |
| Verdict to worker | median 62 min on 11-26 to 11-29 (13 before). This is a pre-fix number | Kevin's interrupt stopped the relay agent 11-26 23:20Z | the relay was a Claude background agent. Fixed on the host on 11-29: `ogm-review-relay.service` has run under systemd since 07:05Z. What remains: the stills judge is still a Claude lane, and a verdict is not yet delivered into the worker's thread with a receipt | host (done), aiur (in-app review) |
| Cards for held tickets | four of the six "no worker action" verdicts were Dusk Helm tickets on hold | labels `hold:after-monday` | cards are published for work that cannot move | core |
| Notes dropped | "delete the numbers" on the goblin icon (OG #1183) became a new ticket 46 min later | ticket events | a note on a ready PR has no route | core relay |

### 6. Merge to live

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| Nothing notices a core merge | median 29 min, 242 PR-h in 15 days; 116 of 400 PRs merged while the loop was mid-pass (median 46 min) | `auto-update.sh:117-119` | one serial loop: aiur build (38 to 93 min inline), stack, web deploy with checks, bump, `sleep 1800` | host |
| The stack rebuild | 9 to 10 min; one timed cycle 8.1 min (build 6.1); 35 of 196 updates changed no service and still restarted all four | `~/ogm-stack` build logs | non-incremental steps (web build inside `gm-verify`, starters), all services restarted | host, core |
| Web deploy | script 9 to 12 min (frame check up to 300 s inline); failed 8 times, 6 in a row over 10 h with no alert; three PRs waited 19 to 20 h | `auto-update.log` lines 20994 to 21386 | failure is a log line; the check that reads it runs only in the Executor session, which had no pass for 20 h | host |
| Core to games | merged to pinned 109 min; then about 35 min to a Blobs build | serial loop, four-game CI, lock | bump path | host, core |
| Publish failures | 225 of 633 logged attempts failed (36 %); since 11-28 09:07Z 162 of 189, nearly all from one core change (core #1470); RestoreBound has 60 builds and no release | `publish_checks` table | core has no rehearsal publish; new gates switched on with no dry run over live games | core |
| "Services on" is not proof | logged even when a service is down: api 25, rooms 12, voice-host 8 to 11 | `auto-update.sh:58, 76` | probe waits 20 s | host |
| "Published" is not "live" for private games | Blobs and Dusk Helm publishes end "automatic release skipped"; in one 92-minute bump about 49 minutes of lock produced no release. The step from a tested build to what Kevin opens was not measured | merge logs ([deep/15](deep/15-games-ci.md) missed 6, [deep/23](deep/23-small-change-fast-lane.md) finding 5) | private games have no automatic release; three of four games have no release at all | core |

### 7. Verified working

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| The check tests a path nobody uses | Chromium, QA family account, published route. Kevin: WebKit, owner, draft route. 12 green runs on 11-29 while his phone showed "Try again" | `play-check.ts` lines 180, 238 | stand-in path; WebKit never runs in CI (silent skip) | core (core #1619 filed) |
| A red check changes nothing | 8 hourly runs red for 20 h on 11-28 before the false green; Dusk Helm had 9 failing builds live in a row; failing-live time 24 to 31 h | `ogm-qa-review-hook` line 163 appends an inbox line | no hold, no rollback, no ticket | core, aiur |
| Checks that never ran or never pass | New Game end-to-end: 27 of 29 logs say "missing configuration"; voice 7 of 22 pass | QA hook logs | the hook lacks its config | host |
| Not hourly | the play check runs only after a services deploy: median gap 2.1 h, up to 26 h | `auto-update.sh:76` | no schedule | host |
| No "live" time on any ticket | every number here was rebuilt from five logs | [deep/20](deep/20-merge-to-live.md) | nothing writes deploy facts to the ticket | aiur, core |

Breakage total ([deep/16](deep/16-game-breakage.md)): 12 incidents. Player-facing broken time adds up to about 160 to 190 incident-hours: a sum over eight incidents inside a 336 h window (lower bounds, small overlaps), not clock time. The 190 still counts the Dusk Helm failing-builds incident at its 54 h span; its failing-live time is 24 to 31 h. Pipeline-blocked about 100 h. Kevin found five incidents first (the iPhone "Try again" one twice). Fix lead once the cause is known: merge to services 12 to 206 min (median 39); the 11-29 publish chain needed seven fixes found one at a time on prod, with 4.5 h of the 9.6 h spent waiting for the deploy loop.

### 8. Under everything: the host and the daemons

| Wait or waste | Measured | Evidence | Root cause | Layer |
|---|---|---|---|---|
| CPU-bound host | busy 69 % and a task waiting for CPU 37.6 % of a 30-day month; CI-start load median 44 on 12 threads; 137 worker messages in 48 h blame load | `/proc/pressure/cpu`; config `target_cpu_pressure: 80` | a 15 W laptop chip running two fleets, CI, publishes, stack builds, aiur builds and the Executor's own sessions. The terminal slice holds 70 % of the month's CPU, but it also held the daemons and workers before the capped slices existed, so that share cannot be split. What is measured: the Executor session and desktop browsers are uncapped at weight 100, and in a 30 s sample this audit's own agents used 4.7 of 12 cores ([deep/21](deep/21-stability.md) finding 1) | host |
| The orchestrators | 2.0 cores for about 3 workers (not profiled; today's core figure includes hook events from this audit's own agents); "orchestrator not answering" lines in 22 h of 48 on core; 109 dispatch cycles over 120 s | synchronous file calls in the loop | design | aiur |
| Restarts | 33 in 48 h; restart-only no-dispatch time 4.4 h (an upper bound: a 12 to 17 min gap is inside normal dispatch spacing); a bad release denied every dispatch for 71 and 64 min; a corrupt wake store kept the games daemon unbootable 149 min, detected by a person after 124 | boot logs; `decision=deny` on all 1,071 and 1,328 lines | release gate checks "it boots", not "it dispatches"; nothing checks daemons between swaps | aiur, host |
| aiur compiled on the NUC | 61 builds, 7 to 69 min each, inline in the deploy loop | `aiur-release-build.sh` | no artifact from CI or the PC | aiur, host |
| The core fleet is outside the game-server cap | no CPU quota or memory limit; peak 20.7 GB | cgroup of `ogm-auto-update.service` | the daemon inherits the unit that restarted it | host |
| Provider quota | 42.5 h at the wall; core at zero 20 h; about 520 slot-h cut (the 42.5 and the 520 rest on docs and cap files and were not re-derived). The verified main cause of the largest band interval | hourly logs; `all_limited ["codex","claude"]` in the daemon log | both backends were limited at once. Fallback to the other backend exists and failed; only more capacity or pacing removes this wait ([deep/12](deep/12-slow-tail.md) finding 9) | capacity (Kevin's decision), aiur |
| Detection depends on one session | hourly pass ran in 117 of 240 hours | pass files per day | watchers live in a Claude session | host, aiur |

GitHub's API budget is **not** a constraint now (about 1 h of holds in 48 h).

## The minute budget

All targets are estimates from measured best times ([deep/23](deep/23-small-change-fast-lane.md), [deep/10](deep/10-median-core.md), [deep/14](deep/14-core-ci.md)). "This week" = host, core and Open-Games fixes with no aiur change. "With aiur" = expedite lane, the turn-completion fix, the merge pipeline and Flow.

### A small change

| Stage | game, today (goblin icon, OG #1183) | game target | app, today (Coming Soon pill, core #1621) | app target |
|---|---|---|---|---|
| Ask to ticket, target shown back | 0.4 | 1 | 0.4 | 1 |
| Ticket to worker running | 7.7 (6.0 is the clone) | 1 to 3 | 1.4 | 1 |
| The change, focused tests | 5.4 | 5 to 8 | about 20 | 12 to 20 |
| Self-check and stills | 16 (a 12-min `gm check` time-out) | 2 | review 17 before the first push | 3, beside CI |
| First picture to Kevin | 12.5 after commit | 1, non-blocking | no card | 1, non-blocking |
| Merge check | 29 (lock 18, lost batch 4 to 9, CI 1.8) | 2, alone, release gate included | CI 30 to 32 | 5 to 12 |
| Merged to live | over 43, publish refused | 3 to 4 (2.9 measured unqueued) | about 49 (41 unnoticed) | services: 4 to 10 build. Web app: add the 8 to 12 min deploy script and the hourly slot (74 min median merged to web today, 39 on clean days) |
| Real-path check | none | 3 | none | 3 |
| **Ask to live and checked** | **over 123** | **18 to 22** (this week: about 45) | **about 135** | **25 to 35** (this week: about 75). Holds for a service-only change, or a web change checked on a preview copy with the urgent fix taking the hourly slot (decisions 22 and 23); 43 % of core PRs touch the web app |

### A normal feature

| Stage | core band today | this week | with aiur | games band today | with aiur |
|---|---|---|---|---|---|
| Ready to dispatched | 99 (17 on a normal day) | 60 to 80 (no evidence) | 2 to 15 (no evidence) | 84 (4 to 50 normal) | 2 to 15 (no evidence) |
| Workspace and boot | 3 | 1 | 1 | 6 | 1 to 3 |
| Agent thinking and editing | 34 | 34 | 34 | about 8 of the 41 | same |
| Local builds, tests, captures | 33 | 15 to 20 | 10 to 15 | about 33 of the 41 | 15 to 20 |
| Killed commands, no-op turns, refused handoffs | 7 to 20 | same | 0 to 3 | same | 0 to 3 |
| PR to green (core) / visual gate, merge queue, CI (games) | 49 (2 runs of 28) | 20 to 25 | 12 to 15 | 53 + 70 + 15 | 5 + 10 + 8 |
| Rework after a red run (mean) | 38 | 20 | 10 | conflicts and stills rounds | fewer |
| Green to merged | 2 | 2 | 1 | in the batch | in the lane |
| Merged to live | 61 (42 unnoticed + 19 build) | 10 to 15 | 10 | 20 | 3 to 5 |
| Live to checked | not a stage | 5 | 3 to 5, on the ticket | 10, unread | 3 to 5, acted on |
| **Filed to live** | **355** | **about 150 to 180** | **about 90 to 120** (goal) | **330 merged, 460 checked** | **about 90 to 120** (goal) |

The "ready to dispatched" targets have no evidence: the wait was provider quota and the CPU pressure gate, and the saving from freeing slots was corrected to 0 to 35 min and cannot be checked ([deep/10](deep/10-median-core.md) F1, [deep/11](deep/11-median-games.md) F3). The 90 to 120 minute totals are goals with no measurement behind them ([deep/23](deep/23-small-change-fast-lane.md) finding 15). The games side has no "this week" column because no lens derived one.

The "this week" column for core matches lens 10's own estimate (2 to 2.7 h with the deploy trigger, CI shards, re-wake timer and build cache). None of it is tested; each row should be re-measured over an equal window after its change.

## What the verification refuted

These were proposed by a lens and did not survive the second pass. They are not used above.

- **"`Refs` merges turn into needs-triage"** ([deep/17](deep/17-aiur-lifecycle.md) finding 4). The running build does the opposite: it treats every own-branch merge as closing, because the stored merge record has no PR body. 18 games tickets were closed about 2 minutes after a review round merged; the 5,142 refused `done` writes are hold labels stopping a wrong close. The proposed fix "terminal writes ignore hold labels" would close tickets Kevin has not approved.
- **"Priority does not flow to blockers" as the cause of the three launch waits** ([deep/18](deep/18-build-queue.md) finding 5). The blockers already had top priority or could not run at all. The cause is edges that were not needed and blockers nobody could run.
- **"The PC strands work"** ([deep/21](deep/21-stability.md) finding 11). The 206 h on the SDK verify ticket (core #1050) and the review-card chat ticket (core #1110) came from the silent 80-dispatch latch and a relabel without `--todo`, not PC freezes.
- **"32 % of games slot-hours went to tickets whose last PR had merged"** ([deep/11](deep/11-median-games.md)). The measure meant "after the first merged PR". Turns that started with every PR merged and produced nothing: 3 % (16 h), an upper bound.
- **"The check-in ping kills the commands"** ([deep/13](deep/13-worker-turns.md)). The kill count stands; the trigger is a helper thread going idle. Lengthening the ping interval would not stop it.
- **"A verdict sometimes never reaches the worker" this week** ([deep/19](deep/19-review-and-specs.md)). Those tickets are on Kevin's Dusk Helm hold.
- **"The publish gate first runs after merge" as the cause of the outage** ([deep/20](deep/20-merge-to-live.md) F5). A PR-time gate exists and is ignored; the 129 check failures came from one core change, not from games PRs.
- **"57 % of bumps are no-ops"** ([deep/15](deep/15-games-ci.md)). Three of four games run the vendored `gm` in their build; provably skippable is 27 to 31 %.

Fixes the verification says must **not** ship as first written: merge the four green drafts (none is finished: two need an Open-Games half, one needs a host export, one misses its acceptance list); auto-retry an errored blocker (core #1449 would loop again); ship visual PRs on green after 30 minutes with no blank-frame test; publish a dist that CI built outside the sandbox; select tests by package graph before `gm-verify` declares its build edge on `apps/web`; lower the CPU pressure target silently (it trades waste for wait and carries two standing instructions from Kevin).

## Unverifiable

- Why four batch CI runs were killed by SIGTERM ([deep/15](deep/15-games-ci.md) 13); one matches a daemon restart.
- Where the 15 min of small-PR games CI goes: the log has no per-step times ([deep/11](deep/11-median-games.md)).
- Whether `executor-sweep` lists closed work (not re-run) ([deep/17](deep/17-aiur-lifecycle.md) 9).
- Whether a numbered self-check would catch "clear ask, built wrong" ([deep/19](deep/19-review-and-specs.md) 5).
- The saving from a lower CPU pressure target, from flags, from holdout scenarios, and from a reserved expedite slot (one P0 case, caused by restarts and a ranking bug that is already fixed; nobody traced the 14 h a Dusk Helm P0 fix sat between first PR and merge).
- The saving from freeing slots (corrected to 0 to 35 min per ticket) and from pulling triaged backlog into an empty queue ([deep/18](deep/18-build-queue.md) finding 7).
- The saving from a per-game core pin ([deep/15](deep/15-games-ci.md) finding 4): the 22.7 h stall was the bump re-pushing its own branch, already fixed, and the 33.5 h one was not traced.
- The live saving from publishing outside the merge lock: it moves the wait behind the checkout lock ([deep/11](deep/11-median-games.md) F1).
- "20 fleet-hours per quota event", "about 1.5 cores" from the orchestrators (not profiled), and the cause of held worker `gh` calls.
- The 42.5 h quota window and the 520 slot-hours cut by caps: taken from docs and cap files, not re-derived ([deep/21](deep/21-stability.md) finding 9).
- Every "per ticket" saving: no ticket's stage times were re-measured after a change.

## Could not measure

- Ask to filed beyond six asks; ask time is not recorded.
- Whether any change worked on Kevin's phone; no real-path check ran in the window.
- Claude-backend workers' turn time (sleep loops, skill injection); Codex workers' command time by kind was measured in [deep/13](deep/13-worker-turns.md). PC and OpenRouter workers; anything on the PC.
- Why 69 of 200 merged core tickets waited 5 minutes to 3 hours for a first turn while slots were free ([deep/18](deep/18-build-queue.md)).
- The cost of handing off to review before CI ends: CI turned red a median 21 min later, 43 times on core ([deep/17](deep/17-aiur-lifecycle.md) missed 6).
- What runs in the 2 to 6 minutes of session start that repeats on every round ([deep/17](deep/17-aiur-lifecycle.md) missed 7).
- The six open core tickets in `pc:*` states that no NUC log or sweep covers, and the pack-preprocessing ticket (core #1503) that has no state label at all ([deep/17](deep/17-aiur-lifecycle.md) missed 4 and 5).
- What Kevin opens for a private game after "automatic release skipped".
- Daemon logs before 11-26/27; decline reasons before 11-26; publish attempts before 11-28 09:07Z.
- Per-job CPU; a load time series; the split of the 6-minute games workspace hook.
- Token cost of no-op turns (99 % of their tokens are cached input).
- How many auto-filed follow-ups Kevin wanted; how often an ask is filed against the wrong target.

## How this note was built

The writer read lens notes 15 to 23 and the verification sections of each, and used the verified structured results (findings, verdicts, missed waits) for lenses 10 to 14. Lens 24's answer is carried into [08](08-solutions.md). No GitHub calls, builds or daemon commands were made for this note.
