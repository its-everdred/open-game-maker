# Core-ops lane, cycle 23 (2026-12-04 03:06Z – )

The previous c23 copy died in the ~03:00Z login switch. It had written:
- commit 7defb76b3 (layers: og-dispatch-watchdog on its own 2-min timer);
- `monday-status.py`, `kevin-order.txt` and `blockers.json` in the scratchpad;
- the #1734 host extraction unit `ogm-intake-1734-c23`, which finished at 02:53Z (7.6 GB peak).

## 1. monday-status.md (owed 05:30Z): written 03:40Z, commit 1e1cdca3e
`docs/meta/2026-12-04/monday-status.md`: 45 core rows, of which 26 are closed and fully live, plus 15 games rows.

## 2. Findings and actions
- **#1931 verified on prod:** a missing `/assets/*.js` returns 404.
- **#1944 closed but not done:**
  - The click fix is live, but `gm qa resume-check` fails on the resume itself (phone and tablet: the selected game did not return within 1 s).
  - Owner #1955: un-parked it, priority:1, kevin-order position 11.
  - `qa-game-play` has not run since 12-03 18:10Z because the hook runs it only for game-path changes.
- **#1789 verified with prod stills and closed** (`assets-local/review/app/c23-1789/`).
- **The Monday reworks sat 114 min for two reasons on our side:**
  - The core session cap was 4 for load. Restored to 5 at 03:10Z, and #1914, #1930 and #1734 dispatched within minutes.
  - #1940 was in no build queue. Added to kevin-order at position 10.
  - The queue's "held" state on closed tickets is a projection quirk, not a dispatch block. Posted to PC-Aiur at 03:25Z.
- **Retired `agent:body-fix`** removed from 7 core tickets. It played no part in dispatch (`fleet_capacity`).
- **#1914:** PR #1953 is green but conflicts with main after #1961. The rebase reason went to the running worker.
- **#1450:** no-op turns. The settlement gap is upstream: a released held conversation can be reactivated uncapped. Asked PC-Aiur on Khala at 03:33Z to file and own it. Commented on the ticket and left it in human-review.
- **og#1012:** sat with a build-queue "held" item state while games showed "STALLED >1h with free slots". `queue release 1012` at 03:42Z moved it to "bookkeeping … waiting=active".
- **og-dispatch-watchdog bug (c22's hold never fired):**
  - Cause: the status grep kept only `^AGENTS|timed out|is not running` and took `head -1`, so the `STALE FLEET VIEW … Ns old` line never reached the age parser.
  - Fixed: the grep now keeps that line too and joins up to 3 lines. Done as a new file plus `chmod --reference` plus `mv`, with backup `.bak-20261204-c23`. The parser was tested on 2m 15s (holds), 16m 0s (counts) and a normal line.
- **Caps:** core 5 at 03:10Z, games 6 at 03:19Z. Load was 56–77 then, and Zomboid was active.

## 3. Loop log
- 03:44Z: false wake. The waiter matched 'restart' in the watchdog unit's description; I now filter out the systemd Starting/Finished lines. Watchdog stall count 1, load 69.
- 03:59Z: services and web deployed 92909adf9 (#1963 for #1946). monday-status refreshed: 28/45 core done.
  - #1734, #1940 and #1890 went to human-review, each waiting on an Executor host step.
  - #1734: started the worker's overflow extractor at 04:00Z as unit `ogm-intake-1734-overflow-c23`. I read the script first: it writes only `inbox/humble-game-audio-1734/imports/…`, deletes nothing, needs 200 GB of disk headroom and checks memory. The card script comes after it.
  - #1940: posted the publish wall times after #1957 (Blobs 18.7 min, RestoreBound 25.4 min with QA).
  - #1890: the 2-min prod API CPU profile was NOT run. It needs the inspector opened on the prod API (SIGUSR1), and c22 found that the port stays open until the next restart. That is a coordinator call.
