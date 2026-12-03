# Core-ops lane, cycle 21 (2026-12-03 23:10Z–)

## 1. Restart lock
- One lock per instance: `executor/.aiur-restart-<checkout basename>.lock` (`open-games`, `open-game-maker-2000`). Taken by:
  - auto-update `swap_aiur` around each instance's restart (waits up to 15 min, else logs "swap restart skipped");
  - `aiur-ensure-up.sh` (skips with a log line if held; holds the lock through the boot, up to 7 min, after its `--bg` start);
  - `og-dispatch-watchdog.sh` before its `--bg` start and its stall restart (skips if held);
  - `~/.local/bin/ogm-aiur-up.sh` (boot units; skips if held);
  - new `executor/aiur-restart.sh <checkout> <aiur-main args…>` for lanes and hand recoveries. It takes the lock with `flock -o -w 900` and refuses (exit 3) while auto-update has a SAFE build started and not yet swapped (`AIUR_RESTART_FORCE=1` overrides).
- Every daemon launch runs with `9>&-` or `flock -o`, so the beam never inherits the lock fd.
- `aiur-ensure-up.sh` now logs each call and its caller's pid and command line to `executor/aiur-ensure-up.log`.
- Verified: `bash -n` on all five. A lock held by another process makes ensure-up print "skip fake: restart lock held" (logged with its caller). With the lock held, `aiur-restart.sh` blocks. Without it, it passes through to aiur-main. Nothing was restarted.
- Caveat found in testing: a child that *inherits* the holder's fd 9 and reopens it gets the lock (same-process-tree quirk). No caller does that: swap_aiur releases the lock before it calls ensure-up.
- The gm skill has one line on this (daemon notes, before the priority:1 rule).
- Lane-directed addition: `executor/aiur-restart.sh` also refuses during a pending swap. Lanes must restart through it, never with raw `aiur-main restart`.

## 2. d0960fcf2 swap
- The auto-update loop re-exec'd onto the lock version at 23:44:37Z and started the d0960fcf2 build at 23:44:59Z (unit ogm-aiur-build, ~1.5 h). Swap expected ~01:15Z or later.
- #8651 baseline on fc6c4b033: the core log (20261203T223044Z) has 2 real `info: rework CI cancel` lines (issue=1931 and issue=1421, both `cancelled_runs=[]`), and the games logs have 0. Grep with `grep 'info: rework CI cancel' | grep -v Parameters`: Executor hook deliveries that quote this text also match the bare string.
- Same-head cancel already seen: PR #1954 run 47224336793 was cancelled at 23:11:48Z by a newer run (47224962913) at the same head 5a13d1080. That run replaces it, so this is not a stall.
- Games fleet after the 23:03Z restart: dispatching (it chose #1390, #1391, #1734), but AGENTS 1/6 with the AIMD envelope binding. CPU PSI is ~80 % and load 60–80, so the envelope is doing its job (no reset).

## Restart phase timing (fc6c4b033, for aiur #8436)
- Core restart at 22:35Z: `HANDOFF 73pQMCNEmXFZIslIIO-zczq0 at=2026-12-03T22:35:08.511757Z adopted=5 fallback=0 gap=391997ms adoption=100153ms cold_poll=pending workers=1944:98307ms,1940:645ms,1930:471ms,1914:436ms,1450:241ms prepare_rpc=9s stop=124s boot=301s`. Later: `cold_poll_ms=152253` at 22:37:40Z, and `system.restart.handoff.slow ... took 391997ms`.
- Games restart at 22:46Z: `restart --keep-agents aborted before stop: handoff preflight failed / orchestrator is not running`, so no handoff timing. The fallback `restart --no-build` boots then missed the 300 s readiness budget twice (boots at 22:43:53 and 22:49:18Z).
- Games boot at 22:55Z (the surviving starter): `system.restart.handoff.completed: Handoff tV93J_E9ESwfZufmcIFPvIq2: 0 adopted, 3 fallback; gap=2082888ms` at 23:02:12Z, then `cold_poll_ms=151207` at 23:04:43Z.

## 3. Stack 8dc8a4f14 and #1421
- Live: services on 8dc8a4f14 at 23:10:25Z, web deployed at 23:14:27Z. (a2fdb4645 began deploying at 23:45Z.)
- WebKit at 390x844 on prod with the QA storage state: assets-local/review/core/1421/. Settings shows the account card, name, sound sliders, text size S/M/L, the button-handedness switch, the voice toggles (talk live, read replies aloud), Minerals/Gas resource cards and Credits. Resources (/settings/energy) shows the Minerals/Gas rings, the interim new-game and edit limits, per-account rows (claude default 5 %, second 11 %, codex 67 %) and the save/balanced/quality choice. The full-page stills are good. The first viewport stills were blank or "Loading…" (a paint under load), so use the `-full` files. The console showed 403s and access-control errors on game g_79a1a0d6 workers/previews/review-rounds for the QA account.
- API memory: inspector opened with SIGUSR1 (127.0.0.1:9229 only, until the next API restart). heapUsed was 3.36 GB at 15 min and 3.25 GB at 40 min. A sampling heap profile over 25 min puts ~0.6 GB of live allocations in the asset catalog rebuild (asset-cards catalog-uncarded worker, buildCatalogSteps, toCatalogAsset, media refs, path joins) plus 650 MB of `(V8 API)`. No full snapshot: it would freeze prod for minutes at load ~80. Follow-up filed as #1956. The stopgap stays.

## 4. #1734
- Workspace ~/.aiur/w/its-everdred/open-game-maker/1734: 1,766 unstaged tracked deletions (services/api 631, skills/vendor 356, scripts/assets 117, ...). Branch aiur/1734 is clean (1 file vs main), there is no open PR, and its PR #1746 already merged. Not headed into a PR, so no rework. The worker was re-dispatched at 23:19Z, so I messaged it to `git restore .` and stage explicit paths only (request 63).

## 5. Monday queue (23:50Z)
- #1931 (PR #1945): new head ba6a52947. `browser tests (web)` failed again (e2e/app-switch-pause.spec.ts, ECONNREFUSED 127.0.0.1:8787 web server); the run is still finishing. Ticket is ci-wait; the worker gets it as ci-red.
- #1944 (PR #1951, draft, CI green at 3436f0d13): rework, waiting for a slot (core 5/5).
- #1914 (PR #1953, draft, no CI on the draft): rework.
- #1930 (PR #1954, not draft, BLOCKED): its CI rerun at the same head is in progress. Ticket ci-wait.
- #1450 and #1940 in progress. #1772 and #1946 todo (core 5/5).
