# Games-ops lane, cycle 20 (23:20–23:40Z)

## Core bump #1395 publishes: done
- Unit `ogm-og-merge-1395-c19` ended with `exit=0 og-merge 1395`. All five games show `exit=0 og-publish`:
  blobs, dusk-helm, goblin-cellar, house-of-loki and restorebound.
- In the prod DB (read-only), main's `latest_build_id` for every game is a build at 339ee25ab:
  - goblin-cellar build_01M8Z1ZG…
  - house-of-loki build_01M8Z3CD…
  - restorebound build_01M8Z3ME…
  - blobs and dusk-helm as in c19.
- `prod-freshness.py` at 23:35Z shows all five ok, with no P0.

## PR #1396 (og#1393, the bump moves only affected pins): merged
- The worker's side was done. Its handoff left the rest to the Executor, so I marked the PR ready at 23:24Z.
- host-steps batched it at once (`og-merge-batch-20261203T232443Z`). Selection was 0 with no games, and it merged
  23:27Z (main 772d899c8). No publish was needed. og#1393 stays open (the PR only refs it), and its worker was
  re-dispatched at 23:3xZ.
- **Open host-side items (Executor, not a worker ticket; the executor dir is not a repo):**
  - `og-affected-games.ts` still marks every bump as shared because of the root `@ogm/gm-cli` devDependency, the
    lockfile `.` importer and `vendor/core.json`. A partial bump therefore still tests and publishes all five games.
  - The bump PR body needs the moved/kept game list.
  - Judgment needed: the root gm CLI builds every game. Decide whether a CLI-only move may skip the kept games.

## Dispatch (games daemon e110d74831)
- At 23:20Z the fleet showed `AGENTS 1/6 (binding: AIMD envelope, effective cap=1)`. The holding message
  contradicted itself: "CPU pressure 44.59% is in the target band (above 64.0%, below 80.0%)". The PSI sample was
  stale (the same values, sampled 19s and then 106s ago). There had been no dispatch since 23:10Z.
- At 23:26:58Z I ran `retry.sh set max-agents 6`, which sets the same cap. This is the documented reset for a held
  envelope, not a restart. The envelope rose 4 → 6 and dispatch chose #1380, #1328, #1389, #1236 and #1329. At
  23:37Z: AGENTS 6/6, bound by the session cap.
- Between 23:28:59Z and about 23:33Z, status showed "dispatch cycle stalled … at :dispatch_poll", then it cleared.
  This is the same symptom as 22:09Z. I did not restart anything.
- For aiur: the AIMD hold text is contradictory and the PSI sample goes stale after a restart. The envelope sat at
  1 for about 25 min with PSI at 44 % and the target at 80 %.

## Tickets
- og#1236 (Blobs uses the OGM pause): raised priority 2 → 1 so it gets the next slot. It dispatched at 23:35:33Z.
  Its PR #1372 is a draft at 4226493f; the worker continues it.
- og#1275 (House of Loki publish/QA): held with #1270 (`hold:kevin-invite` + `agent:paused`, todo removed).
  - The code is merged (PR #1387) and the build is published.
  - What remains is not worker work: the music source and its rights (family permission covers the game, not its
    music; the worker asked the Executor), and the signed-in QA play check, which needs Kevin's QA invite.
  - The 18:29Z "explicit hold" comment had been posted without the labels.
- og#1358 is blocked by #1275 (now held) and by core #1855, which is `pc:todo` only. The PC daemon is stood down
  (`pc-stand-down`), so #1855 will not run until someone moves it to the NUC or brings up the PC. Executor call.
- ogm-unstick: `unstick.py` already skips `agent:paused`, `agent:parked`, `epic` and `hold:*` (line 211). No fix
  was needed. Its hourly re-todo of #1270 (rule 3, merged PR) ran while #1270 had no pause or hold labels. Nothing
  has run on it since they were added.
- Blobs capture tickets:
  - #1157 queued: core #1565 closed 11-30, and the 12-03 host stills are clean in all modes and sizes.
    `needs-triage` was removed and `game:blobs` added.
  - #1114 not queued: it doesn't reproduce (full 844x390 stills on #1369, #1236 and #1249 heads). I recommend closing it.
  - #1245 not queued: the fixture 404s come from host `shell-local`, which workers can't write. The look target was
    replaced by #1253. Comments on each say why.
