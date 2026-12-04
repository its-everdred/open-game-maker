# Core-ops lane, cycle 22 (2026-12-03 23:52Z – 2026-12-04 ~02:15Z)

## 1. d0960fcf2 swap
- The build finished at 00:39:37Z. The auto-update loop re-exec'd at 01:05:45Z and swapped:
  - core: `restart --keep-agents aborted before stop: handoff preflight failed / running daemon did not answer the handoff query within 10s (control RPC blocked)`. The `restart --no-build` fallback (agents not kept) brought it up at 01:09:52Z on d0960fcf2. There was no handoff, so no phase timing.
  - games: keep-agents handoff OK, restarted 01:15:35Z on d0960fcf2.
- Both answer `status` with `build: d0960fcf2…`. Neither ended STOPPED, so the helper wasn't needed.
- Re-dispatch: core had 4 orphaned claims after the no-build restart (#1334, #1914, #1930, #340). I dropped `agent:in-progress` and ran `--todo` on each; #1930 went back to rework first. At 01:18Z the core was dispatching 3/4 and the games 2/6 (AIMD envelope).
- Caps: the Executor set max-agents 4 on both at 00:01Z (load 127). Games came back at its config cap of 6 after the watchdog and swap restarts, and core was restored to 5 at ~01:20Z (load ~55).

### Phase timing (d0960fcf2, aiur #8436)
- Games: `HANDOFF UBArALpkGYnHURE-k-mwpLqr at=2026-12-04T01:14:51.283995Z adopted=2 fallback=0 gap=271144ms adoption=89101ms cold_poll=pending workers=1389:88963ms,1157:105ms prepare_rpc=22s stop=25s boot=283s`, then `HANDOFF UBArALpkGYnHURE-k-mwpLqr cold_poll_ms=276293` at 01:19:27Z and `system.restart.handoff.slow: Handoff UBArALpkGYnHURE-k-mwpLqr took 271144ms`.
- Games watchdog restart before that (fc6c4b033): `system.restart.handoff.completed: Handoff H-aSb-vLCubV-ZB4ia9s9FSP: 2 adopted, 1 fallback; gap=1053010ms` at 01:07:43Z.
- Core: none (the keep-agents preflight aborted with control RPC blocked; then no-build).

### #8651
- Post-swap logs (core 20261204T010730Z-3018251, games 20261204T011046Z-3056237): `grep 'info: rework CI cancel' | grep -v Parameters` = 0 and 0 at 01:19Z. Rework 1940 and 1450 were sent at 01:21Z.
- No open PR in either repo has a latest `ci` run at its head that was cancelled with no newer run. The one exception is #1841 (run 47000421589, cancelled 2026-12-03T00:23Z), which is 25 h older than the swap. PASS.
- Pre-swap baseline (fc6c4b033): core 5 lines (1931, 1421, 1734, 1334 x2), all `cancelled_runs=[]`; games 0.

## 2. og-dispatch-watchdog change (Executor request, 01:08Z)
- The games daemon went down a third time: the watchdog restarted it with --keep-agents at 00:48:27Z for `STALE FLEET VIEW … snapshot 2m 15s old`. At 01:02:54Z there was no beam, so its fallback ran `restart --no-build`, and the daemon was back at ~01:08Z ("up", HS_ATTENTION).
- New og-dispatch-watchdog.sh (installed 01:08Z after that run exited; `.bak-20261204-c22`; new file, `chmod --reference`, mv):
  - A STALE FLEET VIEW whose snapshot is under 15 min old holds the stall count: it doesn't add a check and doesn't reset the count. The age parser was tested on 29s, 2m 15s, 16m 0s and 1h 3m.
  - The threshold is 8 checks (~16 min, was 3).
  - The restart is straight `restart --no-build` in the ogm-games.slice scope (timeout 600), with no --keep-agents. If no beam answers 6 min later, it runs the same restart once more, then writes HS_ATTENTION.
- `bash -n` passes. host-steps calls the script fresh each loop, so the next loop uses the new file.

## 3. Monday queue
- #1931 / PR #1945: the `[WebServer] ECONNREFUSED 127.0.0.1:8787` lines are harness noise. The vite dev server proxies /api (telemetry) to an API that the browser job never starts, and a green main run (47222542449) has 1,690 of them. The real failure was e2e/app-switch-pause.spec.ts:70 (counter after an evicted reload, a test from #1938 that the PR does not touch). Attempt 2 passed, so it is a flake. Automerge merged it at 23:59:10Z, and the ticket is closed.
- #1944 / PR #1951: merged; ticket closed.
- #1930 / PR #1954: red at 5a13d1080 because of the PR itself: catalog.test.ts:395 expects `private, no-store` on a private collection thumb but gets `private, max-age=31536000, immutable`; loading-cold.spec.ts:14 shows the glass at opacity 1 (both sizes). Reworked at 23:59Z. The worker pushed 3965fb1fa at 01:03Z and CI is running; labels were fixed to ci-wait only.
- #1940 / PR #1957: merged at 01:12Z as "Refs" (timing goal unverified). Reworked so the next turn measures a real publish and either closes or files the next stage.
- #1450: the worker parked it in human-review ("incomplete: held-conversation reservations still have the settlement gap; PR #1958 on aiur/1908 covers filed jobs only"). Reworked to cover that case or name its owner.
- #1914 / PR #1953: draft with a new head be348c7de; workspace fails. The worker is on it (rework).
- #1946 in progress. #1772 todo (`agent:body-fix`).
- Prod: services went live on 4f484ab1a (contains #1945, #1951, #1957) at 01:26:33Z. The web deploy was deferred by the Netlify one-per-hour cap and goes out with cf227d701 on the next loop. At 02:10Z `/assets/<missing>.js` still returns 200 text/html, so #1945's `/assets/* /404` redirect is not live yet. Re-check after the next web deploy: it should be 404. #1944's play-check fix shows at the next post-deploy QA run.

## 4. QA access (g_79a1a0d6)
- g_79a1a0d6 is the QA account's own game "QA Review" (qa-review, private). Its owner is the QA user (family "Weaver QA", member/creator), so this is not the expected private-game-without-invite case.
- At 00:00Z the same storage-state cookie gets 200 from /workers, /previews and /review-rounds?includeGameplay=1 (empty lists), so the 23:19Z 403s were transient, probably the 23:10–23:19Z deploy window. The API log does not record game paths, so this can't be confirmed. No ticket filed.

## 5. API inspector
- 127.0.0.1:9229 was still open at 00:00Z (api pid 2470799). I did not close it in-process: inspector.close() blocks the main thread while a session is attached. It went away at the API restart from the 4f484ab1a deploy (01:26Z): nothing listens on 9229 at 02:10Z.
