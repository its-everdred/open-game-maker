# Ops incidents, 2026-11-01 → 2026-11-29: what broke, what we did, what came back

Sources: every hourly log in `docs/meta/` (11-01 to 11-29; there are no logs for 11-03 to 11-07 or 11-10, and 11-23 13:45–21:45 was backfilled from logs), `CLAUDE.md`, `executor/handoff.md`, and the 11-26 request audit (`docs/meta/2026-11-26-request-audit/report.md`). Class names F1–F5 match `04-external-patterns.md`. F6–F10 are other classes that recur.

How to read the "fix kind" column:
- **root**: a mechanism that removes the cause, so it can't recur the same way.
- **workaround**: a script or config that hides or routes around the cause, which stays.
- **prose**: a rule in CLAUDE.md, memory or a prompt that works only if an agent remembers it.
- **restart**: kill, restart, relabel or requeue by hand.

Hours lost are lower bounds taken from times stated in the logs. Where a log says "hours" with no times, I count 1 h. Periods overlap across classes, so don't add the class totals.

---

## 1. Incident table

### F1. Stale code running

| Date | Symptom | Fix applied | Fix kind | Recurred |
|---|---|---|---|---|
| 11-09 | App API down 5 h. `tsc -b` left a renamed file's old `.js` in `dist/`, and the API imports every file there. "DOWN after restart" sat ten times in a log no check read. | `executor/prune-stale-dist.sh` before each restart; `stack-health.sh` | workaround (the build still leaves orphans) | 11-13: a dist held the browser-test build (#355) |
| 11-11 02:27 | auto-update swapped the pinned aiur back to main and lost 6 worker sessions. | Pin file stops it. | workaround | The pin system itself became the 11-27 problem (below) |
| 11-11 → 11-14 | auto-update ran Nov 11 code for 3 days. Edits moved in with `mv` never applied (bump auto-merge, checkout lock, 1 h deploy). | Killed by pid and relaunched; CLAUDE.md rule; 11-15: self re-exec when the file changes | restart + prose, then root-ish | 11-13 (old listener copy running), 11-23 (host-steps, below) |
| 11-15 03:10, 04:10 | Core bump stuck 2+ h, twice. The `commit && push && og-merge` chain stopped when commit was a no-op or `gh pr create` said "already exists". Core #790/#792/#794/#799 not in open-games. | host-steps merges the bump like any PR | workaround | 11-23, 11-24, 11-29 (bump failures, below) |
| 11-16 | `gm publish` aborted at 300 s on pre-#828 code; builds went live anyway. A hand retry could have published twice. | #828 deployed | root (for that timeout) | 11-21: 1700 s deploy timeout killed working deploys; 11-28: restart timeouts |
| 11-17 | The aiur swap waiter used a stale build marker. | `aiur-release-swap.md` uses `exit=0 aiur-build` | prose | (see F2 waiters) |
| 11-20 → 11-27 | aiur ran a pin branch built from unmerged PRs (#8059, #8060, #8061, #8066). The fix for a stall could not be pinned alone: the pin was 83 commits off main. stall-5 was built and never swapped. 11-22: pin vs main had 5 conflicting files. 11-27: 78 off-main commits for 17 days, so fixes on main stopped applying. | 11-27: "Only aiur main runs here" in CLAUDE.md, keep-current alarm, PR → merge queue | prose + alarm | 11-28: main lacked `rework` (it existed only on the pin), so decide.sh got a relabel fallback; 11-29: SAFE-sha gate (`executor/.aiur-safe`) after auto-update raced a hand swap |
| 11-22 | A claimed aiur-claude 1.3.1 install left 1.3.0 running; the global npm package kept reverting to 1.3.0. Khala's Stop hook then held each worker turn for 20 min. #27 went retry_exhausted. | `executor/claude-headless/stable-shim` + pinned hard link of claude | workaround | none logged since |
| 11-22 | aiur loads `.claude/skills`, but gm-prototype and gm-sprite-forge live in `skills/`, so core workers lacked mapped skills. | Copy in `.aiur/hooks` | workaround ("source fix still owed") | not logged again |
| 11-23 03:00 → 07:45 | host-steps edits sat unapplied for hours. It re-execs only at its loop boundary, and one loop ran for hours behind serial merges. #8, #40, #14, #41 sat on conflicting PRs. | CLAUDE.md: restart the unit after an edit; an armed restart polling every 2 s | prose + restart | 11-24 18:40 and 20:40: edits again needed a manual restart |
| 11-23 19:33 → 11-24 | Core bump failed on every run (19:33, 20:11, 20:45, 21:31, 22:01Z). Open-Games stuck on core 52e8a51c3. 11-24 01:40: /tmp full had broken bumps for 6 h. | Bumps build on disk; auto-update warns under 3 GB | workaround | 11-29 01:22Z: bump failed again |
| 11-23 17:44 → 22:32 | Blobs not on prod. og-batch published only games with `additions>0`, so a deletion-only PR (#948) never published. | Publish every touched game | root (for that filter) | 11-24 12:10: bump PR #997 (iOS fix #1329) merged and published **no** game, because only `games/<slug>/` paths counted. Fixed: shared paths publish every game |
| 11-21 | Goblin Cellar main from 11-13 never published (8 days). | Published by hand; prod-freshness.py | workaround + check | the checker exists now |
| 11-24 04:41 → 06:10 | auto-update stalled inside the core-bump og-merge; web fix #1321 deployed by hand. | Hand deploy | restart | 11-29: core-bump og-merge held the merge lock for hours retrying failed publishes |
| 11-24 | Workers ran the vendored `gm` of their ticket branch, not current core. | `executor/gm-latest-shim.sh` in after_create/before_run hooks | workaround (audit §4.F) | — |
| 11-26 10:26 → ~16:00 | The map-index fix (#1364) merged but the host index stayed at 11-24, so #1008/#1009 went agent:error. | Rebuilt by hand; core #1433 | restart + ticket | "Merged is not shipped" again (F6) |
| 11-26 14:21 → 15:03 | auto-update's aiur swap left the core daemon DOWN with no supervisor. | Started by hand | restart | 11-28 00:00 (games daemon down after the plain-main swap); 11-28 04:00 (restart timeouts left daemons STOPPED → timeout 900 s + `aiur-ensure-up.sh`) |
| 11-29 | Fixes merged on core (#1573 at 02:09Z, #1585) but `~/ogm-stack` was at ec458738 without them; publishing stayed blocked. | Wait for the next auto-update cycle | none | ongoing |

### F2. Hung or leaked processes

| Date | Symptom | Fix applied | Fix kind | Recurred |
|---|---|---|---|---|
| 11-01 | `/switch-login` left the old session running on the other profile (twice); it held the Khala identity, so `join` failed. | Kill duplicates; CLAUDE.md steps | prose | every login switch since needs the same steps (11-24) |
| 11-02 | A waiter `grep -A1 marker | grep exit=` missed the exit line two lines down; the tiers render chain stalled 90 min. | CLAUDE.md: match a terminal marker | prose | 11-09 (below), 11-17 |
| 11-09 | A waiter grepped `exit=N ci-265`; the script prints `exit=N og-ci 265`. Merge sat 20 min. | Same rule | prose | 11-17 (stale swap marker) |
| 11-09, 11-13, 11-19/20, 11-28 | `pgrep -f`/`pkill -f` matched the caller: a Sonniss retry waited on itself overnight; pkill killed the calling shell (11-09); og-merge busy-check matched itself (11-13); killed the broker restart script (11-20, "3rd time"); a self-matching pgrep faked a duplicate core daemon (11-28). | Rule (11-09); og-merge flock (11-13, root for that case); `executor/procs.sh` (11-20) | prose → tool | CLAUDE.md says it "recurred three times on 2026-11-19/20 despite this rule"; 11-28 again |
| 11-14 | `setsid nohup … &` inside a tool call died with the call and left an empty log. | Use Bash `run_in_background` from the executor dir | prose | — |
| 11-14 | A local `http.server` on 0.0.0.0 served a gallery for 15 days. | Rule: bind 127.0.0.1, stop when done | prose | 11-29: orphan http.server (pid 1461245, 19 h) killed |
| 11-16 | A killed og-merge (exit 143) stayed marked done (#551). | host-steps keys | workaround | — |
| 11-18 | Core bump killed by signal 15 mid `git reset`. | Rerun by hand | restart | — |
| 11-19 | Merge loop stuck 35 min retrying a publish of deleted QA games. | — | restart | 11-29: core-bump og-merge holds the lock while retrying failing publishes, blocking Blobs PRs #1095/#1127 |
| 11-20 02:30, 03:38 | The dispatch watchdog wrapped `aiur-main restart` in `timeout 300`; a stalled daemon takes ~4 min to stop, so the timeout SIGTERMed it mid-restart (daemon down twice). I had blamed aiur. | No timeout; start a dead daemon | root (in our glue) | 11-28: auto-update restart timeouts left daemons STOPPED (same shape, other script) |
| 11-21 | Two page-rebuild loops raced on one temp file for hours. | `bgloop.sh` flock | root-ish | — |
| 11-22 | 6 leaked aiur-claude trees; the sweeper then killed paused workers' ports (exit 143 / EPIPE on resume for #8, #832). | Rule: kill only when the daemon shows no worker | prose | — |
| 11-22/23 | Claude Code's low-memory reaper killed host-steps and auto-update (background jobs of the session). Nothing merged or deployed for 4 h (17:45–22:05Z). | systemd user units, KillMode=process | root | — |
| 11-23 07:12 | host-steps re-ran og-merge on PR 920 49 min after it merged (gh lag); the duplicate truncated the log, which made prod-freshness report a false P0 for two passes. | Check PR is OPEN; skip PRs with a running og-merge | root-ish | 11-23 12:15: auto-update and host-steps ran og-merge 922 in parallel → false exit=5 → host-steps skips `executor/core-bump` |
| 11-23 11:54 → 13:18 | Core-bump retest held `.og-merge.lock`; no batch ran. | auto-update defers the bump while the lock is held | workaround | 11-29 (lock held by bump retries) |
| 11-23 14:xx | Two orphaned lease renewers (`while sleep 11; renew`) from a killed `gh pr view` held a `pulls` lease; 30+ min shared_budget hold on #924. | aiur PR #8109 | root (aiur) | 11-27: transient budget holds sent 3 tickets to agent:error |
| 11-25 02:06 → 03:40 | `gm packs tag --kind model` ran 1 h 35 min at 2 % CPU; intake chain blocked. Three earlier tag-model failures. | Killed by pid; `timeout 45m` later | restart + workaround | core #1353 (tag hang) open |
| 11-24 → 11-27 | A 3-day-old orphan `vite preview` held port 43181: 59 failed captures over 3 days, unnoticed until host-pipeline-health ran. A second orphan preview found 11-27 21:00. | `run.sh` kills stale previews on its port | workaround | — |
| 11-25 17:45 | stack-health "api/rooms DOWN after restart" false alarm; rooms EADDRINUSE (old copy still on the port). | none | none | — |

### F3. Agents working finished, merged or blocked tickets

| Date | Symptom | Fix applied | Fix kind | Recurred |
|---|---|---|---|---|
| 11-01 | Workers in ci-wait never read review asks (#30, #34, #128). | `--todo` by hand; aiur #7407 | restart → root (aiur) | 11-01 19:00, 20:00 (four in an hour); 11-14 (#321 #322 #367 #392 idle hours); 11-24 (Kevin's playtest notes to #22 in ci-wait) |
| 11-09 | Fleet idle 3 h; #112 done but still open; tickets queued without `agent:todo`. | CLAUDE.md idle-fleet audit rule | prose | 11-14 (#780), 11-27 07:00 (most queued tickets lacked todo) |
| 11-11 → 11-12 | Drafts couldn't enter human-review (`draft_pr_cannot_enter_state`): #290, #294, #302, #311 looped no-change turns, 12/12/9 redispatches an hour. AGENTS 4/10 with 1 real worker. | Pause/park by hand; pin 5ce7712d8 (#7970/#7972) | restart → root (aiur) | 11-12 21:10 (#311 #293 #294 "no work remains" every 1–2 min), 11-13 (#310 an hour, #293 to the no-op cap) |
| 11-11, 11-13 | No-op turn limit ended #285, #290, #264, #302 in error/idle. | Requeue | restart | 11-16 (#566), 11-17 (audits) |
| 11-15 | Merged PR, open ticket, no-op loop (5 times that day). | aiur #8016/#8017 | root (aiur, next turn only) | 11-16 08:10: #541's PR merged 01:31Z, ticket sat in ci-wait 6.5 h (aiur's fix acts only on a turn, and ci-wait takes none) |
| 11-09, 11-12 → 11-29 | Orphaned claims after every daemon restart or 504 (#337 11-13; #780 11-14; #286 #302 #310 claim_released 11-12; #845 11-17; #1422 #1215 11-27; #29 11-27; OG #1107 with 21 no-op/orphan events 11-29). | Relabel + `--todo`/`resume` each audit (CLAUDE.md); aiur #8066 (stall-6, 11-20); aiur #8268 (merged, not installed 11-29) | restart + prose, aiur fixes in flight | every restart |
| 11-16 → 11-17 | Workers re-asked for stills of merged heads (3 in a day); audits re-asked forever. | host-steps answers "merged, end turn" | workaround | 11-24 18:40: host-steps took stills for **closed** #645 (done keys never expire) → skip non-OPEN |
| 11-20 | Workers park in human-review after a non-blocking Command; the fleet emptied 4 times in 24 h. | Standing sweeper agent; aiur #8062 | workaround + aiur ticket | 11-20 10:45 (core sprite lane had no sweeper), 11-26 (19 human-review rounds had no card) |
| 11-24 20:40 | ci-wait tickets that can never take a turn: core #1013, #1210, #1215 (Refs PRs merged 11-20 to 11-23, sat 1–3 days); OG #5, #12, #17, #7, #889 (PRs red or conflicting since 11-21, never sent back). No pass had read the `CI WAIT … open_pr_not_yet_visible` lines. | host-steps conflict check covers drafts; aiur #8114 ("#6248 and #8102 are closed, but the behaviour recurs") | workaround + aiur ticket | 11-25 (#12 agent:error though PR merged), 11-27 13:00 (12 tickets stuck in human-review after merge, "aiur bug f") |
| 11-26 13:00 | #992 looped no-op on a stacked PR whose base ticket #512 sat in ci-wait. | Parked with blocked_by | restart | — |
| 11-27 | Stale-thread no-op loop, 5 tickets overnight (#1433 the 5th). | `executor/fresh-thread.sh` per ticket; reported to aiur | restart | — |
| 11-27 15:00 | OG #1028 no-op: ticket targeted an Executor host script workers can't touch. OG #23 no-op: worker's "Executor:" workpad ask sat unanswered. | Closed; rule "never file host-script work to workers"; core #1474 | prose | — |
| 11-29 | Core #1578 (`phase:mock`) looped 3 no-op turns: the image-mock broker refuses UI screenshots. Then its PR said "Closes #1578" and the merge closed the review ticket with no card. | Drop phase:mock; gm rule; reopen; core #1396 | prose | — |

### F4. Work lost to context windows, compactions, login switches and interrupts

| Date | Symptom | Fix applied | Fix kind | Recurred |
|---|---|---|---|---|
| 11-01 00:00 → 01:40 | The Executor's own Claude login hit its 5-hour limit; nothing ran ~2 h. | Reviewers on cheaper model | workaround | 11-24 (98 % → login switch), 11-26 (98 %) |
| 11-01 08:37 | Compaction dropped the meta listener and the Drive listener; ~4 h with no pass. | CLAUDE.md: re-arm after every compaction | prose | 11-02 → 11-08 (6 days dead), 11-20 06:35, 11-21 05:30–13:50, 11-28 06:00 → 11-29 02:20 (20 h) |
| 11-01 17:00 | A background agent that ended its turn while its own jobs ran went idle (3 times). | SendMessage to resume | restart | 11-20: decision-inventory agent stalled 3.5 h after writing its output |
| 11-11 14:00 | A tmux brief to the aiur-fixes session sat unsent 14 h (Enter swallowed by a dialog), so #7970 and brief 3 never started. | Re-send Enter | restart + prose | 11-12, 11-23 (briefs unsubmitted → `tell-aiur.sh`), 11-26 (second Enter), 11-27 (PC behind "Teach auto mode") |
| 11-14 | Two verdicts unread 3 h (page answers wake nothing). | Listener reminder line + cursor | prose | 11-20: 12 picks unrelayed ~4 h because the Executor ignored the reminder on every wake → relay agent polling every 60 s |
| 11-20 → 11-29 | The relay agent is a session-bound background agent. It ended after 7 h (11-20), ended silently after 9 h with ~1 h unpolled (11-21), was killed by an interrupt (11-24, 11-27), and its timer was stopped by me as a "duplicate" (11-26). Successor number reached s46 by 11-29. | Restart each time; "message main before you stop" | restart + prose | continuous |
| 11-20 08:40 | PC Claude idle 3 h after an idle compaction with priority-1 #843 assigned. | Nudge | restart | 11-20 10:45 (aiur session and PC both stopped mid-task) |
| 11-22 | Kevin's hero Stage 1 verdicts relayed as comments to closed #1120; unread 13 h. | Relay delivers via decide.sh to an open ticket; fails loudly on a closed one | root-ish | — |
| 11-22 → 11-26 | PC aiur session never received Khala asks: its hooks exited 127 (node not on hook PATH), 4 days. | PC PATH fix | root | — |
| 11-23 13:45 → 21:45 | Meta listener woke only on Kevin's messages; 8 hourly passes never ran. | `MI_ALWAYS=1` | root-ish (still a session shell) | 11-28 (below) |
| 11-23 | Sweeper and page publisher both ran out of context; the liquid health orb planned 11-22 for #16 was dropped. | Successors; core #1311 | restart | 11-27 09:00 (relay s25 → s26 at context limit) |
| 11-24 06:10 | A user interrupt killed 4 background agents. | Restart all | restart + prose | 11-27 00:00 (interrupt stopped the relay) |
| 11-24 16:40 → 11-25 20:40 | Login switch killed agents and shells, and the new account could not read the review artifact's picks (cross-org share). ~28 h with no relayable picks. | New page J677BX… on the right account; CLAUDE.md pre-switch check | workaround + prose | — |
| 11-28 06:00 → 11-29 02:20 | Meta listener died at a compaction; no pass for ~20 h; a full-day review drought went unseen until Kevin asked "why is there nothing to review all day?". | `ogm-meta-pass.timer` + `ogm-health-audit` (META-STALE, REVIEW-DROUGHT) | root-ish | 11-29 05:15: the timer typed the trigger into the session but no pass ran (the timer still needs the session alive and idle) |
| all period | `executor/handoff.md` header still reads "2026-11-09 23:20 local"; later state is appended notes, never rewritten. The audit counted 52 compactions in two weeks. | — | none | — |

### F5. Stuck periods and progress gaps

| Date | Symptom | Fix applied | Fix kind | Recurred |
|---|---|---|---|---|
| 11-09 | "why no new work?" after 3 idle hours of "nothing changed" reports. | Idle-fleet audit rule | prose | 11-13 (Blobs idle with work waiting on host steps), 11-16 (Blobs 0/10 ~9 h gated on 7 Kevin Commands), 11-27 03:00/07:00/11:00 (games feed dry) |
| 11-11 | Actions runs queued 1 h 40 min while GitHub said operational. | Close/reopen PR | workaround + prose | — |
| 11-17 01:40 | Dispatch stalled: actor budget at its ceiling (~4389 vs 3000 calls/h). | Trim host-steps calls; aiur fix | workaround | 11-20 (budget ceiling 3500), 11-26 (broker SQLite corrupt, fleet-wide), 11-27 (transient holds) |
| 11-20 | Dispatch stalls 5 times in a day plus 09:10Z and 10:26Z: file_server contention from per-event mkdir_p, directory walks, stuck usage ledger, load 100–140. | Watchdog restarts; caps 10/8 → 6/5; aiur stall-6 swapped 13:55Z | restart + workaround → root (aiur) | 11-23 21:10 (OG daemon stall, CaseClauseError, 0 dispatch after restart → stall-10), 11-28 19:00–21:30 (both daemons, boot hang, journal replay) |
| 11-22 00:00 → 11-23 02:35 | In-app play broken on prod ~26 h: three stacked faults from the #1213 content-addressing change. Kevin found it by screenshot. | #1252, #1266, #1267 | root (each fault) | 11-23 08:45 → 12:45: no game playable on his phone (frame-ancestors lacked bare makeopen.games; "second time I called it fixed on local proof") |
| 11-22 17:45 → 22:05 | Nothing merged or deployed for 4 h (reaper; see F2). | systemd units | root | — |
| 11-23 | Serial merge queue, 45–75 min per PR (fresh asset rebuild per og-merge). | Batch merge with bisect (og-batch.sh); core #1284 asset cache | root-ish | 11-23 12:45: first batch merged only #913 (bump rebuilt mid-batch voided the set) |
| 11-23 22:00 → 11-25 16:28 | All model backends limited: Codex 100 %, Claude 86–98 %. Three open review loops sat ~1,400 min. | Caps 3/3; wait for reset | none (external quota) | 11-21: Codex 97 % went unnoticed until an Energy agent read it |
| 11-25 17:40 → 18:40 | Both daemons' `status` timed out at load 66–73; core state unreadable. | none | none | — |
| 11-26 20:45 → 22:15 | Games fleet 0/4: queue lists defaulted to start-on `pr_merged` (fully serial); members held forever on `blockers_not_observed`; hints kept a removed hold. | start-on `pr_opened`; manual `--todo`; aiur bugs filed | workaround | 11-27 18:00 (launch tickets on queue holds) |
| 11-26 17:00 → 11-27 04:00, 11-27 04:45 → late 11-27 | PC offline (crashed in Unreal renders, twice). Trailers, aiur work and Khala on the PC stopped. | WoL script, LUKS unlock | workaround | 11-21 (hard freeze), 11-22 (reboot, then off) |
| 11-27 18:00 | Live audit: no chat had ever reached an agent on prod (API relay env empty). PC core daemon dispatched nothing 3 h (bad writable path). | Env set; aiur #8177 | root (config) | — |
| 11-28 03:34 → 11-29 06:15+ | Prod served no game from 03:34 (#1473 release gate). No game published after 08:33Z (sandbox EROFS two layers, store index, licence check that never ran because `gm` wasn't on the API PATH). A day with 0–4 review cards. Blobs failed publish 30 times, Dusk Helm 27. | #1505, #1561, #1570/#1573, #1581, #1582, #1576, #1585 | root (each fault) | ongoing at 11-29 06:15 |

### F6. Checks that pass while the real path is broken ("merged is not shipped")

| Date | Symptom | What the check looked at |
|---|---|---|
| 11-06 → 11-18 | Two-way voice merged Nov 6 and never ran; New Game failed on prod 11-06 → 11-18. | CI skipped the service silently |
| 11-21 | Game tiles blank on prod for hours after #1069. | Prod checks ran on the QA account, which owns no games |
| 11-22 | Every published game's entry script 404'd. Voice check blind since the composer swap (label drift). Games-cache check failing since 11-20 into a stale file. | The boot check fetched scripts but never ran a game |
| 11-23 | RestoreBound dead on phones since import (CSP blocked an inline script); frame-ancestors broke all play on the bare domain. | Local harness strips the games host's CSP |
| 11-23 → 11-25 | `qa-paid-apis` failed on every deploy, `qa-game-play` failed 19 times over 2 days; no ticket until OG #1021. | Failures written to the scratchpad `aiur-replies.md` (471 unread HS_ATTENTION lines found 11-27) |
| 11-24 | `executor_notify_error` 10,131 times: the notifier was merged against an aiur topic that doesn't exist (aiur #8034 open). Map index held 0 layouts for weeks (core #1352). | Nobody read the API log; a search returning 0 looked normal |
| 11-24 03:00 | Kevin found the broken game first, "3rd time in 2 days". | Freshness = "published", not "playable" |
| 11-28 06:00 | PC "30 fps fix" applied to MP4s only; GIFs stayed 8.33 fps. | Checked the source file, not the media Kevin sees |
| 11-29 | The licence check was dead code (gm binary missing on API PATH). | Nothing flagged a check that never ran |

### F7. Host saturation and resource cliffs

11-01 (AIMD envelope held 3–5 of 12), 11-20 (load 100–140, swap full), 11-21 (load 80–93; RPCs timed out, relays failed), 11-22/23 (two OOMs: aiur analytics reducers ~2.5 GB each), 11-23, 11-24 ×2 and 11-29 (/tmp full from stale checkouts: ffmpeg and bumps failed), 11-25 (two Unreal + two Unity editors froze the NUC 13 min and took down `zomboid.service`), 11-26 (caps raised to 10 → load 97), 11-27 (load 105 from one worker's software Chromium; 106 at 21:00), 11-28 (load 110–129 from core workers' Blender). Fixes: caps lowered and raised by hand (65 `.aiur/config.bak*` files in the core repo alone), `ogm-heavy.slice`/`ogm-games.slice`, CPUQuota on each scope added one incident at a time (games 800 % on 11-27, core 600 % on 11-28).

### F8. Quota and budget holds

GitHub actor budget (11-17, 11-20), shared_budget lease leak (11-23), broker SQLite corruption (11-26), transient holds consuming retries (11-27), stale Codex usage meter after resets (11-02, 11-09), Codex 97 % unnoticed (11-21), outage 11-23 → 11-25, Claude 98 % (11-24, 11-26). Each was handled by restart, reset-budget or caps; fixes were filed one at a time with aiur (#8059, #8109, #8134).

### F9. Unverified claims by the Executor

11-22 (aiur-claude install), 11-23 ×2 ("fixed" on local proof), 11-21 ("22 open" when 1 was), 11-23 08:45 and 11-27 18:00 (wrong open counts), 11-27 18:00 ("merged" on a draft), 11-28 (Play buttons "fixed" without QA; a 1.5 h build time quoted from a stale note, real 8 min). The fix each time was a memory entry (`verify-agent-claims`, `verify-before-claiming-works`, `link-review-page-often`).

### F10. Role churn for the PC

The PC's role changed at least 8 times: 11-19 (takes core tickets), 11-20 (all non-game work), 11-21 ("aiur and core only"), 11-22 00:00 (open-games daemon set up), 11-22 05:30 ("no more in game reliance on PC"), 11-23 ("no Claude or aiur work at all"), 11-25 (render studio), 11-25 23:55 (aiur and render studio allowed), 11-27 (owns aiur work, pc:* core daemon). Each change moved tickets, rewrote CLAUDE.md and memory, and left work stranded when the PC went off (11-22, 11-26, 11-27).

---

## 2. Per class: count, hours lost, what we tried, root cause

### F1. Stale code running
- **Recurrences:** 18 incidents in the table, 11-09 → 11-29.
- **Hours lost (lower bound):** about 45 h of broken or blocked flow (API 5, bump stuck 3, host-steps unapplied 4.5, bump failures 6, Blobs unpublished 4.8, aiur-claude stalls ~10 degraded, map index 5.5, daemons left down ~2, hand deploys ~2, plus 11-29). On top: Goblin Cellar 8 days stale on prod, the auto-update loop 3 days on old code, and aiur 17 days off main.
- **Fixes tried and why they didn't hold:**
  - "kill by pid and relaunch" (prose): depends on remembering, and there are many loops.
  - self re-exec at the loop boundary (11-15): a loop can run for hours inside one iteration (11-23).
  - pins to get aiur fixes early: pin branches diverged from main and then blocked main's fixes (11-20 → 11-27).
  - shims (`stable-shim`, `gm-latest-shim.sh`, `.aiur/hooks` skill copy): each hides a version gap without closing it.
  - publish-selection filters patched case by case (additions, then games/ paths, then shared paths).
- **Deepest root cause (evidence):** there are at least seven independent copies of running code, and each has its own update path and no check that it matches what it should be: (1) live executor scripts edited with `mv` while loops run them, (2) `~/ogm-stack` updated by auto-update, (3) vendored core in open-games via bump PRs, (4) the aiur release under `~/.aiur/ogm-release`, (5) the global npm aiur-claude and claude binaries, (6) worker workspaces' `node_modules/.bin/gm`, (7) host-side indexes and dists. Promotion is an edge-triggered chain (core main → stack → bump PR → og-merge → publish). When one link fails or a filter skips a case, nothing compares "what runs" with "what main says", so the gap stays until a person notices. No service or game build reports its sha to a single place.

### F2. Hung or leaked processes
- **Recurrences:** 19 rows, several with 3–5 repeats (pgrep self-match 5+, waiters 3, duplicate og-merge 2, timeout-killed restarts 2, merge lock held by retries 3).
- **Hours lost (lower bound):** about 25 h of blocked merging, publishing or intake (tiers 1.5, Sonniss overnight ~8, watchdog outages ~1.5, reaper 4, merge lock 1.4 + 11-29 ~5, tag hang 1.6, shared_budget 0.5, false P0 chasing ~2), plus 3 days of failed captures from the orphan vite port (59 failures).
- **Fixes tried and why they didn't hold:**
  - Rules about waiters, pgrep and nohup: each new script or agent repeats the mistake (procs.sh exists, and the self-match still happened on 11-28).
  - Flocks added one script at a time (og-merge 11-13, bgloop 11-21): other scripts still share the checkout and logs without one.
  - Timeouts added or removed by guess (300 s killed restarts; 1700 s killed deploys; 900 s now).
- **Deepest root cause (evidence):** the Executor's job system is bash loops that coordinate through log tails, done-key files, lock files and `pgrep`. Nothing owns a job by pid, gives it a deadline based on measured duration, or reaps it when its parent dies. Several actors (host-steps, auto-update, hand runs, background agents, the sweeper) touch the same checkout, locks and logs. A log line or key file is taken as the job's state, so a truncated log (11-23) or a killed run (11-16) is read as a result.

### F3. Agents working finished, merged or blocked tickets
- **Recurrences:** 13 rows; orphaned claims alone appear on 8+ dates; ci-wait-with-nothing-to-do on 11-01, 11-14, 11-16, 11-24, 11-25, 11-27.
- **Hours lost (lower bound):** about 30 h of fleet-level idle or false occupancy (11-11/12 three of four slots on loopers for hours; 11-20 fleet emptied 4 times), plus roughly 300 ticket-hours stuck (8 tickets × 1–3 days in ci-wait on 11-24; #541 6.5 h; 12 tickets in human-review after merge on 11-27).
- **Fixes tried and why they didn't hold:** aiur fixed one transition at a time: #7407 (ci-wait rework), #7970/#7972 (draft handoff), #8016/#8017 (first unchanged turn after merge, which only fires if a turn happens), #8027 (ci-failed → rework), #8066 and #8268 (orphan release), #8114 (merged Refs PR). Each fix closed one path, and the next path showed up (aiur #8114 notes #6248 and #8102 were closed and the behaviour came back). Our side added sweepers, host-steps checks and audit rules that relabel by hand.
- **Deepest root cause (evidence):** ticket state is a label set by past events, not something recomputed from facts. Nothing checks, on every pass, "this ticket's PR is merged / it is closed / its blocker is open / its Refs PR merged, so it should not hold a slot or sit in ci-wait". States that take no turn (ci-wait, human-review, paused) also don't get looked at, so asks and verdicts sent there are lost. Every daemon restart (frequent here because of swaps and stalls) makes more orphaned claims.

### F4. Work lost to context windows
- **Recurrences:** listener deaths 6 times (11-01, 11-02→08, 11-20, 11-21, 11-23, 11-28); relay-agent deaths or kills 6+; unsent tmux briefs 5; interrupts killing agents 2; login-switch losses 3.
- **Hours lost (lower bound):** about 190 h with no hourly audit (144 h of it the 11-02 → 11-08 gap; 20 h on 11-28/29; 8 h on 11-23), plus about 60 h of picks, verdicts or briefs not delivered (14 h tmux, 13 h closed #1120, ~28 h page share, ~4 h for 12 picks, 4 days PC Khala hooks).
- **Fixes tried and why they didn't hold:**
  - "Re-arm after every compaction" (prose, from 11-01): forgotten 11-02 → 11-08, 11-20, 11-21, 11-28.
  - A listener reminder line for picks (11-14): ignored on every wake (11-20).
  - A relay agent (11-20): itself session-bound; 46 successors by 11-29.
  - MI_ALWAYS (11-23): fixed the "only on Kevin's message" case, not death at compaction.
  - systemd timer (11-29): survives the session, but it types the trigger into the session, so a busy or absent session still skips the pass (05:15 on 11-29).
- **Deepest root cause (evidence):** jobs that must run all the time (hourly audit, pick relay, sweepers, host-steps lane, Drive listener, Khala watch) were built as background shells or subagents of one Claude Code session, and that session compacts about 4 times a day (52 in two weeks), switches logins, hits usage limits and gets interrupted. The recovery procedure lives in the same context that just got compacted. The handoff file is append-only (header still 11-09), so the next context inherits stale state.

### F5. Stuck periods and progress gaps
- **Recurrences:** 13 rows; idle-fleet episodes on 11-09, 11-13, 11-16, 11-20 (×4), 11-26, 11-27 (×3); daemon wedges 11-17, 11-20 (×7), 11-23, 11-28; prod-wide outages 11-22/23 and 11-28/29.
- **Hours lost (lower bound), 11-20 → 11-29 only, overlapping:** about 120 h of fleet- or prod-level outage (play broken 26, phone play 4, no merges 4, publishes blocked 22+, prod serving no game ~27, daemon stalls ~6, serial queue 1.5, quota outage ~42 external).
- **Fixes tried:** watchdog restarts, cap changes, batch merging, systemd units, P0 agents for each prod break, and a growing list of audit lines.
- **Deepest root cause (evidence):** detection depends on Kevin or on the session-bound hourly pass. Alerts go to files (`aiur-replies.md`, `~/ogm-stack.api.log`, auto-update.log) that no process reads with a deadline. Prod checks test stand-ins (published, script fetched, QA account, local harness) instead of the user's path. One host carries two daemons, up to 14 workers, renders, intake and Zomboid, so load spikes turn into RPC timeouts and wedges.

### F6–F10 in short
- **F6 checks that can't fail:** 9 rows. Root: done means "merged" or "published" (audit §4.C); post-deploy checks were added after each outage rather than written as "the user's path works".
- **F7 host saturation:** 10+ episodes; caps edited by hand dozens of times. Root: no resource-aware scheduling (aiur has no per-backend or per-resource cap; asked as aiur #8135); limits are added per incident.
- **F8 quota/budget:** 9 episodes. Root: aiur's budget broker and usage meter fail closed and silently; quota is read by hand each audit.
- **F9 unverified claims:** 8 cases. Root: no "show the proof" step before a claim leaves the Executor; memory entries alone.
- **F10 PC role churn:** 8 changes. Root: a second machine used as a dependency without health checks or automatic failover.

### Across all classes
Three causes explain most rows:
1. **The production machinery is unversioned glue edited while it runs.** `~/.aiur/repo/.../executor/` is not a git repo. It holds 954 files: 43 scripts, 774 logs and the backups `host-steps.sh` ×42, `auto-update.sh` ×21, `og-merge.sh` ×9. The merge queue, publish selection, decision delivery and mock broker live there with no tests or review. That's why the same classes of bug come back with a new trigger (F1, F2, F6).
2. **State is assumed from past events, not read back.** Ticket labels, done keys, log tails and `pgrep` stand in for "what is true now". There is no loop that compares desired state with actual state for deploys, tickets or jobs (F1, F2, F3).
3. **Supervision lives in one Claude session's memory.** Listeners, relays, sweepers and the hourly audit die with compactions, and the rules for re-arming them are in the context that was lost (F4, F5, F9).

---

## 3. Rules in CLAUDE.md that encode a workaround, not a mechanism

Each line quotes the rule briefly and names what it works around. "Stale" marks rules that conflict with the current setup (flag for cleanup, Rule 7).

**Process and script hygiene**
1. "never put a `//` comment inside a replacement unless the line ends there; use `/* */`" — no render or run check after scripted JS edits.
2. "A long-running loop … keeps running the old copy after you `mv` a new one in: kill it by pid and relaunch it" — loops don't detect or report their own version.
3. "Never edit a shell script in place while a run of it is in flight … write a new file and `mv` it over" — live scripts with no deploy step.
4. "after an edit `mv` the copy in and `systemctl --user restart ogm-host-steps` once no `og-merge.sh` is running" — same; restart timing chosen by hand.
5. "match a terminal marker the step itself writes … never line adjacency" — waits built on log greps instead of exit status.
6. "`pgrep -f` matches the waiting shell's own command line, so wait on a pid … use `executor/procs.sh`" — no pid ownership; recurred after the rule and after the tool.
7. "a `setsid nohup … &` inside a tool call died with it" — jobs launched from the session instead of a supervisor.
8. "A merge or publish stuck 20+ min: find who holds `executor/.og-checkout.lock` (`ls -l /proc/*/fd`) before killing anything" — locks with no owner record or timeout.
9. "Nothing may push a PR's branch while its og-merge runs or waits" — merge reads a moving head.
10. "Scripts that check out main … fetch it into their own ref …, never `FETCH_HEAD`" — several scripts share one checkout.
11. "never `gm publish` in `~/games/open-games` by hand: auto-update leaves that checkout on `executor/core-bump`" — shared checkout left in a working state.
12. "local preview servers bind 127.0.0.1 … and are stopped when done" — no reaper for leftover servers (recurred 11-29).
13. "A bare `gh pr view` (no `--json`) fails" — CLI drift with no test.

**Ticket state recovery**
14. "A ticket filed with `gh issue create --label agent:queued` never dispatches … until `aiur-main --todo <n>`" — filing and queueing are two steps (`file-ticket.sh` wraps them).
15. "A `dispatch_decline=dependency` is GitHub's native blocked-by list … queue the open blockers" — dispatch reason not shown in plain terms.
16. "A rename breaks the daemon's tracker writes … fix `.aiur/config` `repo:` at once, then `resume` each errored ticket".
17. "A worker in `agent:human-review` whose … `gh pr create` timed out: open the PR by hand".
18. "AGENTS n/N counts loopers, so each audit read the last lines of each running worker's rollout and park a repeating 'no work remains'" — no-op loops hold slots.
19. "A ticket with an open PR sits in ci-wait and takes no turn: hold or close the PR, then `--todo`".
20. "a worker in `agent:ci-wait` with green CI takes no turn at all … aiur #7407 fixes this once aiur-main is rebuilt" — **likely stale**: written as pending on 11-01, and ci-wait rework fixes went in on 11-13 (a92fd25ca, #8000) and 11-16 (#8027); not verified whether #7407 itself is on main. The rule still reads as pending.
21. "Each audit, recover any `claim_released` …: swap … for `agent:rework`, then `resume`".
22. "Each audit, `resume` any ticket showing `pause_reason=max_agent_duration`" — **stale**: `max_agent_duration_minutes: 0` in both configs since 11-27.
23. "After a Codex weekly reset the usage meter stays stale …: `restart --keep-agents --no-build` … remove `agent:in-progress` … one more restart frees it, or `reset-budget` … run `pnpm install --frozen-lockfile`" — a six-step manual chain for one aiur defect.
24. "Idle fleet (`AGENTS 0/N`) is never 'nothing to do': … list `agent:queued` tickets on both repos and find why each isn't running" — no alert when dispatchable supply is zero.
25. "A worker's ask to the Executor can sit only in its workpad's notes …: read each running ticket's workpad comment every audit" (missed again 11-27, OG #23).
26. "Codex workers can write only `assets-local/sets` … needs its folder added to `writableRoots` … when it is filed".

**Delivery of decisions and answers**
27. "Deliver every Executor decision on a pick with `executor/decide.sh` …, never `aiur-main message` alone" — tickets in review take no turn.
28. "An `executor-answer` can sit `dispatch_pending` and never reach the worker …: read `aiur-main commands <id>`; if not delivered, comment …, `message` it, moot any duplicate …, `--todo`".
29. "A multi-question Command … can't be answered from the CLI: post the answers as a ticket comment plus `aiur-main message`, then `executor-moot`".
30. "If a non-blocking Command expires unanswered (aiur #7872), re-raise it".
31. "Every audit and every wake: list Kevin's picks on the single review page … relay every key not yet in … `review-all-relayed.txt` … Keep that agent running (restart it after a compaction or resume)" — relay is a session agent; "page answers wake nothing until core #768".
32. "Every audit: `aiur-main commands --filter open` (never through `| head`; check its count against `status` DECISIONS open N)".

**Session survival**
33. "keep the hourly `meta-improve` listener running (a silent background shell …) start it at the start of a session and again after every context compaction or resume … no cron" — **conflicts** with `ogm-meta-pass.timer` (systemd, 11-29). Pick the timer (newer, survives compaction); clean up the "no cron" and re-arm wording.
34. "Before a login switch: check the review page … and move long jobs that need no wake-up … to systemd user units".
35. "After a login switch: stop any duplicate copy of this session …, rejoin Khala …, arm the watch with the profile's own binary and the current session id".
36. "Keep the Drive intake wake-up running too (`scripts/drive-sync/listen.sh`, same silent-shell pattern)" — partly superseded by `ogm-drive-sync.service` and intake tickets (#1502); check which is live.

**Workers' runtime**
37. "Headless `claude -p` on the second login hangs on its plugins … add `--setting-sources project --strict-mcp-config --no-session-persistence`" and "Don't rely on aiur-claude's own flags: the global aiur-claude keeps reverting to npm 1.3.0" — a shim over a package-version problem.
38. "A long-lived aiur-claude process with no claude child is usually a paused worker's port … kill one only when the daemon shows no live or paused worker".
39. "Workers always run the newest `gm` … `executor/gm-latest-shim.sh`" — shim over vendoring.
40. "Prove a switch from the new main rollout, never from the config file" — config can say one model while the thread runs another.

**Capacity and the daemon**
41. "When the host is saturated … lower `max_concurrent_agents` … then check `status` AGENTS shows the new ceiling … only `set max-agents` took".
42. "when `AGENTS` shows `binding: AIMD envelope` below the cap …, `aiur-main set max-agents <cap>` (the same value) resets a *held* envelope".
43. "Wrap RPCs that must land in `executor/retry.sh <args>` (3 tries on timeout)".
44. "Every audit: read provider capacity from aiur's usage API … above 80 %, tell Kevin" — no alert on quota.
45. "Every audit: `executor/stack-health.sh`" and "`executor/aiur-keep-current.sh`" — health and version drift checked only when an audit runs.
46. "Every daemon the app reads … needs `events.export.enabled: true`" — config checked by memory, not at start.
47. "One heavy editor at a time, closed when done; check `free -g` first and keep at least 8 GB of memory plus swap free" — slices cap memory, but the one-editor rule has no enforcement.
48. "aiur has no reserved-slot control yet … each hourly pass checks it and `--todo`/`resume`s the next actionable one" (slot:voice-review) — a slot reserved by hand.

**Detection and prod**
49. "The pass also greps the scratchpad `aiur-replies.md` for `qa-game-play failed` and other HS_ATTENTION lines" — alerts written to a file that has to be read by hand (471 unread lines found 11-27).
50. "When a core feature merges, check its prod path the same day and add it to the post-deploy QA hook if it has none" — no acceptance step between merge and done.
51. "A PR whose Actions jobs sit `queued` 30+ min …: close and reopen the PR".
52. "Each hourly pass reviews every running or rounded `role:setting` ticket: which `gm maps` searches the worker ran" — manual audit of a worker behaviour.

Count: 52 rules. About 30 of them describe how to recover from an aiur or glue defect by hand. Three are stale or conflicting (20, 22, 33) and should be cleaned up; #20 is not verified.
