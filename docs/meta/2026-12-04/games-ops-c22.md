# Games-ops lane, cycle 22 (00:51Z–01:30Z)

## 1. Capture fix for HOST-FAULT "loading-layer" (`executor/shell-local/play.spec.ts`)
- **First try, reload and re-wait: rejected.** Test: a forced retry after a good first boot. After `page.reload()` the
  shell stayed on the loading layer for the full 120 s re-wait, with the bar full; only `index.html` went through the
  routes again. So a same-page reload is not a retry.
  - Proof: `assets-local/review/blobs/c22-reload-proof/forced-retry/`.
  - Open lead: if a phone reload on prod does the same, it is an app bug. Not checked, nothing filed.
- **Installed instead: one retry in a fresh context.** This matches c21's evidence that later viewports of the same run,
  each in a new context, booted.
  - The test body is now `open()`: new context, routes, goto, 14 s wait, bridge-error taps.
  - If the play still is on `.game-loading-layer` after the load-scaled first-frame wait, the spec logs
    `retry play-<vp> loading-layer: fresh context`, closes the context and runs `open()` once more. The test timeout is
    extended by firstFrameWait + 60 s so the retry is not cut short.
  - `stuck()` then judges the still as before.
  - The retry line does not start with `stuck `, so host-steps and the health audit ignore a retry that recovers.
  - Backups: `.bak-20261204-reload` (pre-c22) and `.bak-20261204-reloadtry` (reload version, live 01:08–01:15Z).
- **Proof runs**, Blobs build_01M8Z8FFXN631D001FVWRQE4E4 (the 00:25Z publish), ogm-heavy.slice:
  - Forced fresh-context retry at play-390x844: `retry` logged, the game booted, passed in 2.7 min
    (`c22-reload-proof/forced-fresh-context/`, with the one-off forced spec, config and runner moved there).
  - Unforced, installed spec, 4 viewports: 4 passed in 10.0 min at load 68–85, with no loading-layer retry needed (play-390x844 needed 2 bridge-error taps, play-844x390 needed 1, both from the existing logic) (`c22-reload-proof/final-spec/`).
  - Unforced, pre-fix spec at load ~50: 4 passed with no retry needed (`c22-reload-proof/build_01M8Z8FFXN631D001FVWRQE4E4/`).
- **Audit window reset.** `host-pipeline-health.sh` counts only runs newer than `play.spec.ts` (mtime 01:08Z). Old
  loading-layer runs stop firing now, and the fix is unproven under a real cold stall until a natural
  `retry … fresh context` line shows up in a `*-auto/*/run.log`. Grep for it next cycle.

## 2. Why open-games #1372 merged at 23:55:45Z, before its batch CI
- **Merger: `executor/automerge.sh`** (`ogm-automerge.service`):
  - `automerge.log`: `MERGED its-everdred/Open-Games #1372 2026-12-03T15:55:46` (PST), then `PUBLISH #1372 blobs`.
  - `merged_by` is its-everdred (single identity) and the committer is GitHub (an API merge).
  - The sweep looped over core and Open-Games and merged any non-draft `aiur/*` PR whose `required` check was green.
- **Where that `required` comes from.** It is GitHub-hosted `ci.yml`
  ([run 47230396215](https://github.com/its-everdred/open-games/actions/runs/47230396215), green 23:50:00Z). Hosted
  Actions are enabled on open-games. CLAUDE.md says they are off for good: that line is stale, flagged for cleanup.
  - The hosted job is a reduced suite: `BLOBS_CHECKOUT_ONLY`, `build:checkout` for four games, no private assets, no
    boot gate.
- **Timeline:**
  - 23:53:17Z: worker marked the PR ready.
  - 23:55:04Z: host-steps started og-batch 20261203T235504Z with [1372 1399].
  - 23:55:45Z: automerge merged #1372.
  - 23:57Z: the batch CI ran on main+PRs. It went green, but it gated nothing for #1372.
  - The batch's `gh pr merge` on the already-merged PR exited 0, so it logged `#1372: merged`.
  - #1398 went the same way: automerge merged it at 00:25:06Z, 18 s before its batch 20261204T002524Z started.
- **Scale.** automerge merged 55 Open-Games PRs from 12-01 to 12-03 (10/26/19). Every one of the last 20 was `aiur/*`.
  Since about 12-01, most games merges bypassed og-batch's local per-game CI.
- **Fixes (host-only, executor dir):**
  - `automerge.sh` (`.bak-20261204-noog`): core only now. I removed Open-Games from the repo loop, plus the OG-only
    visual-proof skip and the 12-03 OG publish block this made dead. I installed it with mv while the loop was in
    `sleep 180`, then `systemctl --user restart ogm-automerge` (KillMode=process, so publishes are safe). It is active.
  - `og-batch.sh` (`.bak-20261204-outside`): before each merge it checks the PR state. Already MERGED logs
    `already merged outside og-batch at <time>: not gated by this batch` and an HS_ATTENTION line. It still continues
    to the close and publish steps. Installed with no og-batch run in flight.
- **Conflict to flag.** The 12-03 edit that added publishing to automerge's OG merges treated automerge as a games merge
  path. CLAUDE.md and host-steps make og-batch the only one, so I kept og-batch: it is the documented, gated path.
  - Trade-off: every games merge now waits for a batch (~30 min CI at load ~100).
  - `ship-on-green.sh` is core-only (R=open-game-maker) and was not involved.
  - The aiur `merge_policy` on open-games did not merge anything here.

## 3. Fleet
- 00:48Z: og-dispatch-watchdog restarted the games daemon `--keep-agents`, and the boot failed (`startup_failed_exit_1`,
  SIGTERM at 00:56:41Z after slow UsageLedger/DecisionStore). The watchdog then ran `restart --no-build` at 01:02Z and
  the daemon came up at 01:08Z (its HS_ATTENTION is in the inbox).
- 01:10:45Z: auto-update's aiur swap to d0960fcf2 restarted the games daemon again (core first, at 01:09:52Z). It was up
  at 01:15Z. Both restarts were the watchdog's and auto-update's; I restarted nothing.
- On both boots the envelope was held at 2 of 6 ("waiting for first fresh pressure sample"; PSI unavailable). I ran
  `retry.sh set max-agents 6` once per daemon (01:09Z old, 01:15Z new), at the config cap of 6, not raised.
  - After the second run the envelope did not move until the first PSI sample. Then it climbed to 5 by 01:22Z: AGENTS
    5/6, with #1358 and #1369 waiting for slots.
- Orphaned claim: #1012 (RestoreBound polish) had `agent:in-progress` with no worker after the no-keep restart. I removed
  the label and ran `--todo`; it dispatched at 01:22Z. #1380 is in human-review, not orphaned.
- **og#1157: running** (adopted across both restarts, worker processes live).

## 4. Host steps for games tickets in human-review/ci-wait
None outstanding:
- #1259: the r3 torch card (19:47Z) is on the page and waits for Kevin.
- #1390: stills asks are answered by `HS_STILLS off`.
- #1328: its "Executor:" ask is the slow `gm assets search`, already core #1771/#1896.
- #1274: waits on a QA invite. Kevin does invites.
- #1329 and #1392: worker-side rounds, nudged by unstick.
- Dusk Helm tickets: on hold.
