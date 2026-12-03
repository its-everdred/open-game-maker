# Core-ops lane, cycle 20 (2026-12-03 21:37–23:10Z)

## 1. API memory after #1948 (stack a3bf841a7)
- Stack deployed a3bf841a7 at 21:50:56Z; API (unit ogm-api-gl17b, pid 2012426) restarted 21:50:02Z; `/healthz` 200.
- RSS (c19/api-rss.log): 0.5 GB at start, 2.9 GB at 6 min, 3.7 GB at 20 min, 4.8 GB at 36 min, then it holds at 4.2–4.9 GB (max 4936 MB) through 78 min.
- Verdict: no steady climb after 35 min, but the plateau is ~1.5 GB above the pre-fix process's 3.0–3.1 GB at the same age, and close to node's default heap limit on this host (4288 MB). **Stopgap kept** (`NODE_OPTIONS=--max-old-space-size=6144` in api.env): removing it risks heap OOM restarts. Follow-up: a heap snapshot at plateau to see what holds ~4 GB.
- Stack is now deploying 8dc8a4f14 (includes #1688 and #1950), which restarts the API again.

## 2. aiur fc6c4b033 swap
- Core e110d74831: restarted on fc6c4b033 at 22:35:53Z; status build fc6c4b033, AGENTS 5/5, supervision 218/218.
- Games 940a3884be: `restart --keep-agents` FAILED (22:46:22Z). The retry's two boots were each SIGTERMed about 5 min into boot (22:48:41, 22:54:03); the daemon was STOPPED from about 22:45 to 23:03Z. Two starters then ran at once: aiur-ensure-up's `AIUR_NODE_GRACE_TICKS=4000 --bg` (scope ogm-aiur-open-games-1796338536, 22:55:36Z) and my GRACE 3000 restart (22:55:44Z). I killed mine by pid; its engine ignored SIGTERM ("finishing the start"), so it got SIGKILL. One beam (2376328) remained; it came up on fc6c4b033 at 23:03Z and polls dispatch, orphaned_claim 0. The agents were not kept (AGENTS 0/6).
- The `--bg` starter's command matches aiur-ensure-up.sh line 12. Its only scripted caller is auto-update swap_aiur, which last logged at 22:46:24Z. Needed: one restart lock shared by auto-update, og-dispatch-watchdog, aiur-ensure-up and manual recoveries.
- executor/.aiur-safe set to d0960fcf2 (PC-Aiur SAFE, adds #8651) at 23:05:42Z; previous value saved as .aiur-safe.bak-c20.

## Fix checks
- PASS #8646 (park clear without capacity): `aiur-main park --clear 1905` at AGENTS 5/5 returned "park clear accepted for #1905; tracker update pending" in 8.5 s; #1905 moved to agent:todo with agent:parked removed.
- PASS (provisional) #8628 (no body-fix label): the 300 most recent issue events hold 5 agent:/pc:body-fix labels from 19:12 to 21:23Z (before the swap) and none after the core swap at 22:35Z (35 min window).
- PENDING #8651: needs the d0960 build and swap; the baseline count of 'rework CI cancel' is 2 in the core daemon's dd8 log and 0 in the games logs.

## 3. Monday queue (23:06Z)
- #1421 settings menus: PR #1688 merged 21:53:57Z (7788f4aa9), deploying in 8dc8a4f14; not on prod yet. Ticket is in human-review.
- #1931 blank app after deploy: PR #1945 run 47178805436 failed (browser tests web); the ticket is ci-red and the worker is on it. The cancelled run 47178221958 was superseded, so it wasn't rerun.
- #1944 resume check: draft PR #1951 went to human-review; reworked to ship the hit-test and reporting fixes as ready, with the WebKit frame stall at load ~80 as a separate ticket.
- #1734 Humble audio intake: had lost every state label. Commented asking for the exact host command (its per-pack import script is missing, and the workspace shows ~1,766 tracked files deleted); agent:todo added and `--todo` queued it.
- #1450, #1930, #1940 in progress; #1914 rework; #1772, #1946 todo (core fleet 5/5).
