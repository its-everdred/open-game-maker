# Games-ops lane, cycle 19 (21:37–23:30Z)

## Core bump PR #1395 (core #1938 host pause/resume, all 5 games)
- Run 2 (started 21:18Z) died silently between 21:36 and 21:43Z with no `exit=` marker: it ran as a child of the Executor's
  Claude Bash background job, and that job's tree (og-merge plus its waiter) vanished together. Relaunched 21:44Z as a
  systemd user unit (`ogm-og-merge-1395-c19`, ogm-games.slice), so it no longer depends on any Claude session.
- Run 3: local CI green, merged 22:08:19Z (merge commit 339ee25ab). Publishes at 23:15Z: blobs and dusk-helm `exit=0 og-publish`.
  Prod main `latest_build_id` at 339ee25ab: blobs build_01M8Z06J…, dusk-helm build_01M8Z1GB…, goblin-cellar build_01M8Z1ZG…
  (goblin-cellar's publish is still finishing). house-of-loki and restorebound are still queued in the unit. Each publish
  takes about 20–25 min at load 85.

## Root cause of the 21:09Z exit 143 (run 1)
- At 21:04:01Z the Executor ran `aiur-main restart --no-build` *without* `--keep-agents` on the games daemon (scope
  `ogm-aiur-open-games-exec-1796331842`). Startup attempt 1 failed, and the retry ran at about 21:09:3xZ.
- A stop without keep-agents runs aiur's `reap_workspace_agents` (src/lib/aiur/claude/remote_control.ex, called from
  shutdown.ex). It sends TERM to every process whose cwd is under the workspace root `~/.aiur/w`.
- og-local-ci's worktree was `~/.aiur/w/og-ci-<pr>`, so og-local-ci was TERMed. og-merge survived and logged
  "Terminated" and `exit=143`. Nothing in the journal, no OOM.
- Fix: og-local-ci's worktree moved to `~/.cache/og-ci/og-ci-<pr>` at 21:33Z (backup `.bak-20261203-gl18`). The reason
  is now a comment on that line (new file + mv). og-batch already used `~/.cache/og-ci`. Not deleted: the stale
  worktree `~/.aiur/w/og-ci-1395`.

## Games daemon outage 22:26–23:02Z (caused in part by this lane)
- After the merge, dispatch stalled for 17 min ("dispatch cycle stalled since 22:09:04Z at :dispatch_poll"). The
  watchdog counter stayed at 1 because host-steps loops are long. At 22:26:48Z I ran `restart --keep-agents --no-build`.
- I didn't check that auto-update had an aiur swap pending: the fc6c4b033 build started at 21:33Z.
  - Auto-update's own restart of open-games at 22:35:54Z collided with mine and failed.
  - Its fallback `restart --no-build` (agents not kept) took over.
  - My `timeout 900` cut my restart at 22:41:57Z.
  - The daemon was down from about 22:53Z until a start at 22:55:36Z, and answered at 23:02Z.
- Lesson: before a manual games restart, check auto-update.log for a pending "aiur: build of … started" with no
  "restarted … on" line after it. Otherwise let the watchdog or auto-update do the restart.
- After the outage: AGENTS 1/6, AIMD ramping. #1390 running; #1389 and #1391 retrying (handed-off).

## Tickets
- og#1236: its blockers (core #1700, #1912) are closed. Commented that the bump merged, removed the contradictory
  `agent:human-review`, and it is `agent:todo`. Not yet dispatched at 23:10Z (cap 1 while AIMD ramps).
- PR #1396 (og#1393, the bump moves only affected pins) is still a draft, so host-steps won't batch it yet. Its worker
  was in-progress before the restart; it now has `human-review` + `handed-off`.
- Queued but not running:
  - #1358 is blocked by #1855 and #1275. #1275 is blocked by #1272, whose PR #1289 merged and published at 15:55Z.
    The ticket is still open with no state label. Executor: close #1272 if done, which unblocks the House of Loki publish.
  - #1270 waits on a QA play invite (Kevin sends invites). ogm-unstick re-todos it every hour, and each worker turn
    changes nothing.
  - #1245, #1157 and #1114 (P2 Blobs capture) have had no `agent:todo` since 12-02. I left them as they are.
- No ci-wait PR with a cancelled run. Hosted Actions is off on Open-Games, so every check shows FAILURE.
