# ops c39 (2026-12-06, 21:00Z to ~23:00Z)

## 21:01Z start
- Loop: ~/.local/state/ogm/scratch/c39-loop.sh (state c39-state/, lane end 23:00Z). Dropped from c38: LOW-LOAD, HEAP2016 and og-merge 1512 triggers. Added: .aiur-safe change, f81758296 staging-build marker, auto-update restart lines, ~/ogm-stack HEAD moves for core#2141/2143/2144, label watch on core#2141/2143/2144 (error/paused/human-review/ci-red/closed, or todo 30+ min).
- og#1410 / PR #1480 @c98ba53ab: batch 20261206T202027Z red on design-parity versus-play and og-batch sent no rework (label stayed human-review). Root cause: the head was red at 20:53Z while the worker had moved on, and og-batch reworks only when it reworks the set, not a PR left red after its last set (seen once; watching). decide.sh 21:05Z with per-part scores (boxes delta 0; SSIM/colour: panel-p1 0.820/7.68, panel-p2 0.866/6.64, next 0.922/7.75, board-p2 0.948/6.71, board-p1 0.987/3.20; limits 0.99/3). 21:07Z correction (coordinator: #1480 blocked on core#2144, Kevin keeps the existing blobs and faces): told the worker not to change blob/face art, fix only non-blob differences or wait.
- og#1389 / PR #1463 @d632e55a5: batch 20261206T205719Z running (alone).
- core#2143 dispatched 21:00Z, core#2144 21:04Z, core#2141 running (adopted at the swap). core#2134 closed: PR #2140 merged 19:50Z. core#1334 closed done: prod check passed 20:07Z on both orientations (build_01M96E1Y9XN59WPWFP7WQ7H28D).
- 21:01Z health lines: 8 HS-UNHANDLED lines were stale (usage-floor idle notices from 12-05/06; games fleet now dispatches on Claude) and og#1471 (closed, PR #1473 merged): appended to hs-handled.txt. P0 game-health HTTP 502 on telemetry at 21:01Z: the API was restarting for the ba62bc3a2 deploy (:4300 back by 21:11Z). DISK-HIGH (86 %) and SSD-UNREADABLE stand (Kevin returning the SSD; no /mnt/data writes).
- 21:09Z aiur staging build f81758296 exit=0. Told PC-Aiur on Khala; no swap until SAFE.
- Disk: / 479 GB free at 21:11Z (5 GB used in the hour).
- 21:18Z ledger: no STUCK lines.
- 21:24Z batch 20261206T205719Z: PR #1463 @d632e55a5 green and merged (parity passed); Blobs published build_01M96MKHQ0XFBA7YDX6MNRDW4T; og#1389 stays open (decide.sh rework) for the Snivel sprite swap after core#2141 reaches Blobs' pin. core#2141 in ci-wait at 21:59Z.
- 22:11Z disk: / 478 GB free (1 GB used in the hour).
- 22:17Z og#1389 human-review (review round posted from the live build; waits for Kevin's verdict and the core#2141 sprite swap).
- 22:16Z core#2141 merged (PR #2145, 127a12874). Loop now watches Blobs' core pin on open-games main for it, then decide.sh og#1389 (Snivel sprite swap).
- 22:40Z ~/ogm-stack on 127a12874 (core#2141); auto-update deploying, Blobs core bump to follow.
- 22:51Z og#1389 back to human-review (label churn only). No core bump PR yet; stack on 127a12874 since 22:48Z.

## Handoff (c39 → next ops lane), ~22:53Z
Loop: ~/.local/state/ogm/scratch/c39-loop.sh (state c39-state/, ends 23:00Z). Copy with its own state dir and a new lane end. It watches: .aiur-safe changes, auto-update restart lines, host-steps re-exec/errors/gate reruns (the `older gate` line is the #1480 rerun signal), ~/ogm-stack moves naming 2141/2143/2144, core#2141/2143/2144 and og#1389/1410 labels, batches carrying #1463/#1480, attention/publish/web-deploy failures, disk hourly, and PIN2141 (Blobs' open-games core pin reaching 127a12874).
Done this lane:
- PR #1463 (og#1389 select screen) @d632e55a5 green and merged 21:24Z; Blobs published build_01M96MKHQ0XFBA7YDX6MNRDW4T; og#1389 posted its review round (human-review).
- PR #1480 @c98ba53ab red on versus-play parity; og-batch had sent no rework. decide.sh with per-part scores, then a correction: keep the existing blobs and faces (Kevin 17:42Z); #1480 waits on core#2144.
- core#2141 merged (PR #2145, 127a12874, 22:16Z); stack on it 22:48Z.
- core#2134 merged earlier (PR #2140, 19:50Z). core#1334 verified on prod 20:07Z in both orientations, closed.
- 8 stale HS-UNHANDLED lines marked handled. The 21:01Z telemetry 502 happened during the ba62bc3a2 API restart.
- aiur f81758296 staging build OK at 21:09Z. Told PC-Aiur, but it was muted ("no human message for 1 hr") and has not replied. .aiur-safe still says b647ed64a; no swap.
- Ledger: no STUCK lines (21:18Z).
Open / next:
1. **core#2141 → og#1389:** when the Blobs core bump (pin with 127a12874) merges on open-games main, send decide.sh og 1389 to swap in the new Snivel sprite. No bump PR existed at 22:53Z.
2. **core#2144** (parity exceptions) is in progress with no PR yet. When it reaches ~/ogm-stack, the gate stamp changes and host-steps should rerun #1480 once (`older gate` line). Confirm that it does. Don't merge #1480 by hand. og#1410 is in agent:rework; its worker was told to wait.
3. **core#2143** (Blobs landscape check) is in progress with no PR yet. The worker found that landscape fails the movement test rather than starving for frames: the board is small at 844x390 and the knight animates. No quiet-host run has been asked for.
4. host-steps queued follow-ups og#1515 and og#1516 (Blobs versus wide-screen glow and panels) at 21:01Z, and both dispatched. They may overlap #1480 or core#2144. Check them against Kevin's exception.
5. Disk: 479 GB free at 21:11Z, 478 GB at 22:11Z (1–5 GB/h), 481 GB at 22:53Z. DISK-HIGH 86 % and SSD-UNREADABLE stand; no deletes.
