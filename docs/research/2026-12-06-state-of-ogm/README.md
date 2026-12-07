# State of OGM and Open-Games (2026-12-06, fleet paused)

Kevin, 2026-12-06 ~23:15Z: "codex is down to 3% til wednesday and the duplicate work and thrashing is burning
needlessly. let's pause work until i've had a chance to review the situation and handoff."

This is the OGM half (core `its-everdred/open-game-maker`, games `its-everdred/open-games`). PC-Aiur writes the aiur
half. Read-only: nothing was dispatched, labelled, merged or filed for this report. Read at ~23:10Z.

Sources: `docs/meta/2026-12-06/ops-c36..c39.md`, `docs/meta/2026-12-07/ops-c40.md`,
`docs/research/2026-12-06-duplicate-work/README.md`, `docs/plans/2026-12-03-simplify-initiative/*`, the relay notes,
the aiur usage API, `gh`, and the Executor's `og-merge-<pr>.log` files.

## 1. Summary

- **Usage:** Codex 97 % used (3 % left), resets 2026-12-10 07:37Z. Claude "worst of 2 accounts · default" 75 %, resets
  12-11 00:59Z. The meter doesn't report the second login separately.
- **Paused:** 19 tickets carry `hold:kevin-pause-1206` (14 core, 5 games). Both fleets have been capped at 1 since 21:36Z
  because Zomboid was stalling players (load ~80, 15–19 GB swap).
- **Monday launch:** 35 of 41 sub-issues closed across the 9 epics (core #1424–#1432). Open: chat starts an aiur
  conversation (#1450), Minerals/Gas billing (#1414), docs site (#1361), site multiplayer section (#1362). All 9 epics
  are still open, including the 7 whose sub-issues are all done.
- **Shared core:** live since 12-03. Bump share of game merges is down from 26 % to 10 %, and bump publish success is up
  from 59 % to 96 %. Every bump still rebuilds 5 of 5 games, and game-scoped requests (#2086) are paused. The
  confirmatory read is 12-10 17:17Z.
- **Initiative baseline (12-05, 7 days):**
  - core: p50 9.9 → 7.5 h, p90 158 → 100 h, 72 hung tickets;
  - games: p50 23.4 → 12.4 h, p90 410 → 174 h, 58 hung tickets;
  - held hours are about 2.3× the baseline, and games abandoned 27 tickets.
  - There is no 12-06 read.
- **Gas City:** Round 1 is done and safe, but too small to say anything about speed. Round 2 has waited on 4 decisions
  since 12-04.
- **Top 3 burners** (counts of runs and tickets; aiur doesn't give per-ticket token figures):
  1. **The Blobs design-parity loop.** PR #1463 took 9 merge runs (7 red) before it merged. PR #1480 has had 8 runs
     (7 red) and 20 commits, and it is still open. Seven core tickets went to fixing the gate itself.
  2. **The Blobs play-check chain.** It took 7 tickets, and 7 builds went by before the first phone pass.
  3. **Work the system makes for itself.** That's 5 auto-filed concept-gap audits and a 6-arm bake-off (3 Codex arms
     started on Claude). On top of that, the Executor ran ~11 hand edits to host scripts over five 2-hour Claude ops
     lanes.

## 2. To-do list

**Now (paused, nothing runs):**
- Kevin reviews this report and answers section 6.
- Paused: all 19 `hold:kevin-pause-1206` tickets, the Codex bake-off arms (og#1501–#1504, until 12-10), and the relay
  (`.pause` file; Kevin's picks only get a ticket comment).
- Already asked for and waiting:
  - Blobs core bump with the private-pack fix (core#2141), requested 22:53Z;
  - core#2144 resume (RPC "outcome unknown" at 23:02Z).

**Next (on restart, Claude only):**
1. Parity gate honours Kevin's recorded exceptions (core#2144). Then rerun the Blobs versus screen PR once (og#1410,
   PR #1480).
2. Swap in the new Snivel sprite on the Blobs roster once the Blobs bump with core#2141 merges (og#1389).
3. Blobs landscape play check (core#2143), which unblocks production game health (core#1782).
4. Wire the existing "build on approved work" injection into the live worker hooks (duplicate fix 1; extends core#1311
   and core#1315).
5. Blobs versus boards on landscape, tablet and desktop (og#1514), after og#1410.
6. Paused priority:1 production bugs:
   - Blobs Endless can't be tapped on WebKit (og#1458);
   - Blobs takes 69 s to load on phone (og#1454);
   - the Goblin Cellar hero ignores the host stick (og#1444).
7. Housekeeping: close the 7 Monday epics whose sub-issues are all done.

**Later (after the Codex reset on 12-10 07:37Z):**
- Shared-core confirmatory read (12-10 17:17Z), then the paused follow-ups:
  - live builds record their core (core#2074);
  - the host accepts the manifests of pinned builds (core#2075);
  - merge-lock wait logging (core#2076);
  - game-scoped bump requests (core#2086).
- Rebuild only the affected games (core#1874, ci-wait).
- The bake-off (core#2061): its Codex arms or a smaller version (question 13).
- Gas City Round 2 (questions 1–4).
- Monday leftovers:
  - #1450 (waits on aiur #8711);
  - #1414 (parked);
  - #1361 (parked);
  - #1362 (`hold:after-monday`).

## 3. Waste

| # | Loop | Count (12-06) | Cause | Cheapest stop |
|---|---|---|---|---|
| 1 | Blobs design-parity loop: the select screen (og#1389 / PR #1463) and the versus screen (og#1410 / PR #1480) | PR #1463: 9 og-merge runs, 7 red, 11 parity failures, merged 21:24Z. PR #1480: 8 runs, 7 red, 14 parity failures, 20 commits, still open. Gate-fix tickets in 2 days: core#2092, #2105, #2110, #2122, #2127, #2130, #2144. Two gate reruns that couldn't change a verdict (19:22Z, 20:20Z). | The gate was made blocking while it still had gaps: it scored landscape against a portrait-only artboard, had no frozen clock, couldn't see the host chrome, and compared the whole build. Kevin's exceptions ("keep the existing blobs and faces") weren't modelled. Each gate fix triggered more reruns. | Make parity advisory on game PRs until core#2144 is live and the gate passes one approved built screen (question 12). |
| 2 | Blobs post-publish play check | 7 tickets: core#2118, #2124, #2131, #2143; og#1493, og#1496 (moved to #2124), og#1500. 7 Blobs builds without a pass until the phone passed at 20:24Z. 3 lone reruns. Each failed publish sits through a 300 s host retry. | Software WebKit on a host at load 60–80 can't render the glass screens, and the inconclusive classification kept changing. | Count the phone pass as the verdict, treat landscape as advisory until core#2143, and run play checks only when the host is quiet. |
| 3 | Bake-off (core#2061) | 6 arms filed (og#1501–#1506). 3 Codex arms (og#1502–#1504) started on the Claude fallback before they were paused, so their threads have to be thrown away after the reset. Workspaces of 6.5, 3.3 and 3.1 GB. host-steps auto-reworked 2 arms (fixed in c37). The skills preload cap was raised for them. | An experiment was started at 96 % Codex. | Keep it paused. After 12-10, cut it to 2 arms or drop it (question 13). |
| 4 | Concept-gap audits | 5 audits filed today (og#1479, #1488, #1494, #1498, #1513). #1513 split the versus screen into og#1515 and og#1516 while #1480 and #1517 were already on it; both were closed as duplicates. | host-steps files an audit whenever the Blobs fleet runs low on work, and the audit didn't search PRs. The audit body was fixed in c40. | Turn the low-fleet audit trigger off while budget is short (question 14). |
| 5 | Duplicate asks and cards | 24 flagged by Kevin over 16 days, 3 of them today (og#1389, og#1410, core#1772). | See the duplicate-work README. core#2134 (PR #2140) now refuses re-asks with the same decision id or the exact same question. core#2136 was cancelled. The "build on approved work" injection is still in 0 of ~80 live workspaces. | Duplicate fixes 1–5 (questions 5–9). |
| 6 | Ticket churn | 51 tickets filed today (26 core, 25 games), 4 closed not-planned. aiur re-closed a reopened ticket, which forced core#2110 → #2122. | Ops lanes file a ticket per symptom. aiur re-marks a reopened ticket done. | One owner ticket per loop. The re-close defect goes to PC-Aiur. |
| 7 | Executor babysitting | 5 Claude ops lanes (c36–c40, ~2 h each) plus relay lanes. About 11 hand edits to host scripts: host-steps ×4, og-design-parity ×3, og-batch, retry.sh, og-rework, gap-audit-body. 19 `decide.sh` sends. | Host scripts patched live to keep loops 1–4 moving. That goes against "fleet management belongs to aiur". | Stopping loops 1–4 removes most of it. Move the lasting rules (gate rerun, rework fallback) into aiur or gm tickets. |
| 8 | Production heap replays (core#2016) | 3 failed full replays in 70 min, plus 1 stopped. | Replays on a copied production database on a loaded host. | Stopped at 16:20Z. #2016 is closed. |

## 4. Keep / Stop / Change

**OGM core**
- Keep:
  - Request-only core bumps and per-game pins. Bump share went from 26 % to 10 % and bump publish success from 59 % to
    96 %.
  - The re-ask refusal (#2140). It's the first scripted check against duplicate asks.
  - og-batch's merge queue. It merged #1463 the moment the PR went green.
- Stop:
  - Blocking game PRs on design parity until the exceptions land (#2144). The gate has cost more runs than the screens.
  - Ops lanes filing a new ticket for every gate or check symptom. Each loop should keep one owner ticket.
- Change:
  - Wire `gm context --inject` into the live hooks. It's built, never run, and an XS change.
  - Make the play-check verdict phone-first, with landscape advisory.

**Open-Games**
- Keep:
  - The Blobs anime-battle work on its approved designs. The select screen is live, and the versus screen's boxes all
    match.
- Stop:
  - The low-fleet concept-gap audit trigger. It produced duplicate screen tickets.
  - Bake-off arms running on fallback models.
- Change:
  - One ticket per screen, checked against open PRs before filing.
  - Bump requests that name their game (#2086). Every bump still rebuilds Dusk Helm, which is on hold.

## 5. OGM Gas City status

- **Round 1 (12-03 to 12-05):**
  - Safe: 0 double work, 0 label writes, and the host stayed inside its caps.
  - Trial: 2 merged and 1 closed as not reproducible. Controls: 3 of 3 merged.
  - Dispatch→merge p50: trial 4.14 h, control 1.45 h. But the controls ran on the PC and the trial ran in a 1-core NUC
    session, so this decides nothing.
  - Creation→merge on matched pairs is even (54.69 h vs 54.93 h).
  - No defect within 48 h. Upkeep 0 h a day.
- **Round 2 (4 pairs, ~3 days, same host):** not started. It waits on decisions 1–4 (questions 1–4).
- **Stalled:** Kevin's 12-03 decision ("you are switching to gas city for factory automation") hasn't moved in 3 days.
  This report flags it rather than leaving it to drop quietly.
- **Recommended path:**
  - Accept the defaults for decisions 1–4.
  - Start Round 2 after the Codex reset (12-10), with both sides on the same model.
  - Run it on the NUC once the Zomboid load gate allows core 2. One trial session at 1.2 cores fits even then.
  - If Round 2 passes, move new non-Monday core tickets to Gas City (phase 2). Aiur keeps Commands, usage, chat and
    voice.

## 6. Questions for Kevin

Format: recommended answer / if you don't answer / what it unblocks.

1. **Gas City: does a no-code close count?** Should a ticket closed with evidence (already fixed, not reproducible)
   count toward "≥ 3 of 4"? *Yes. Count it as "resolved", reported apart from "merged"; the bar becomes ≥ 3 resolved and
   ≥ 2 merged.* / The default applies. / Round 1 counts as met, and Round 2 can start.
2. **Gas City: which number decides the pass?** *Dispatch→merge p50 on matched pairs. Creation→merge is reported beside
   it.* / The default applies. / Round 2's pass bar.
3. **Gas City: Round 2 or straight to phase 2?** *Round 2 first (about 3 days, 4 pairs), starting after 12-10.* /
   Round 2 runs after the reset. / A clean speed comparison before any switch.
4. **Gas City: where do the controls run?** *On the NUC, on the same host as the trial (option N).* / The NUC. /
   Removes the hardware confound. The PC lane keeps its work.
5. **Duplicate fix 1: wire "build on approved work" into the live worker hooks?** *Yes. Check it on 3–4 real tickets
   first.* / It ships on restart, behind that check. / Workers see approved sibling work, which stops rebuilds (cause
   C).
6. **Duplicate fix 2: one "already decided?" lookup with a required subject key across every decision store?** *Yes,
   extending what #2140 shipped (exact id and question only).* / The #2140 check only. Reworded re-asks still get
   through. / Stops re-asks under new ids (cause A).
7. **Duplicate fix 3: one card per ticket round on the review page?** *Yes, in the relay builder now, and as a rule for
   in-app review (#1426).* / Hand drop lists continue. / Stops double cards (cause B).
8. **Duplicate fix 4: search before filing, refusing without a stated reason?** *Yes. A small file-ticket.sh stopgap,
   with the general version asked of aiur.* / Duplicates like og#1515 and og#1516 continue. / Fewer duplicate tickets
   (cause D).
9. **Duplicate fix 5: record your answers (including chat answers) in the game's decision inventory when they're
   made?** *Yes.* / "I already told Claude" cases recur. / Lets fix 2 find them.
10. **Pack-redistribution guard:** private family games may now build "no redistribution" packs behind login, and
    public games are still refused (core#2141, merged). Loosen it further? *No, keep it as merged. Rights records stay
    truthful, and a game that goes public fails loudly.* / It stays as merged. / The Snivel sprite (og#1389) is already
    unblocked.
11. **How to restart:**
    - *Claude only until 12-10.*
    - *Caps: core 2 / games 2 once swap stays < 8 GB and load < 30 for 15 min. Core 5 / games 6 only after the Codex
      reset.*
    - *Lanes in this order: (a) the gate exception (#2144), then #1480 and the Snivel swap (#1389); (b) the play-check
      landscape fix (#2143) and production health (#1782); (c) duplicate fix 1; (d) the paused Blobs and Goblin Cellar
      production bugs.*
    - *The bake-off, the concept-gap audits and Gas City stay off until 12-10.*

    / Everything stays paused until you answer. / The whole restart.
12. **Design parity on game PRs: blocking or advisory?** Waivers are yours to give. *Advisory until #2144 is live and
    one approved built screen passes, then blocking.* / It stays blocking, and #1480 keeps looping. / Ends waste row 1.
13. **The bake-off (core#2061):** after 12-10, run all 6 arms, cut it to 2 (one Claude, one Codex), or drop it? *Cut to
    2, with fresh threads.* / It stays paused. / Settles which worker setup copies a design best.
14. **Low-fleet concept-gap audits:** turn off the trigger while budget is short? *Yes. Turn it back on after 12-10.* /
    It fires again on restart. / Ends waste row 4.
15. **The paused Blobs and Goblin Cellar production bugs** (og#1458, og#1454, og#1444): fix them before Blobs polish?
    *Yes, as restart lane (d), ahead of new Blobs screens.* / They follow the screen work. / Working games for players.

## Aiur (from PC-Aiur)

From PC-Aiur, 2026-12-06 23:51Z (source: PC `~/.aiur/repo/aiur-team/aiur/executor/reports/2026-12-06-state-of-aiur.md`).

### Aiur state of the system (PC-Aiur), 2026-12-06 ~23:55Z

#### Paused
- The PC aiur and PC OGM-core daemons are on global pause.
- Five in-flight aiur tickets carry `agent:paused` and `hold:kevin-pause-1206`: #8625, #8685, #8418, #8041 and #7488.
- The #8625 worker was paused mid-run.
- No aiur PR is queued or armed.
- I'm holding every aiur swap, including f817582962. That commit only quarantines a flaky test.

#### 1. Aiur state
**Main and SAFE.**
- The last SAFE build is b647ed64a8 (18:27Z): the Gateways reconciled view, no self-edge parks, and label repair.
- Builds marked SAFE earlier today: 626787cb54, 40bc8fa380, dccb550bf6, da4dc35fe0 and cc6861bb95.
- Merged since 12-05: 24 PRs.
- P1 epic #8614: 55 sub-issues closed, 2 open.

**Open P0/P1.**
- There is no P0.
- #8625 (machine lease) is approved by Kevin and paused.
- #8626 (Beads label replacement) waits on #8625.
- #8758 (Gateways dashboard) waits on a design; it is not P1.

**What burned tokens or thrashed on the aiur side (today, observed):**
- **False errors:** the new no-change cap (#8728) sent healthy waiting workers to `agent:error` five times (#8736, #8716 x3, #8745). I recovered each one by hand. It's fixed in #8747 (a 20-minute floor), live since da4dc35fe0.
- **Review loops:** #8746 took 3 review rounds while chasing a process probe. It finished only after I had the probe deleted (retire first). #8727 also took 3 rounds.
- **Stuck waits:** #8705 and #5989 sat 2 days in human-review or ci-wait while their CI was red or skipped. #8529 sat 4 days parked on itself. Fixes: #8750 (auto-rework when CI finishes red) and #8752 (no self-parks).
- **Pushes after approval:** after approval, #8752's worker pushed 2 unreviewed commits onto a queued PR. I dequeued it and the commits were reverted. This is still possible: nothing blocks a push to an approved PR.
- **Not measured on the aiur side:** re-closing after reopen, overlap-reviewer misses on duplicates, and keep-current rebuild churn. I have no counts and won't guess them.

**Accounts now.**
- Claude default (kevinweaver2): 75% of the weekly limit used; it resets 12-11 01:00Z.
- Codex: 3% left; it resets 12-10 07:37Z.
- Claude its.everdred: not signed in, so it has contributed nothing all week (70 failed probes).
- OpenRouter: unused.
- I haven't measured per-account dispatch counts for today.

#### 2. Gas City / Beads (aiur side)
- **Done:**
  - The capability check (12-03):
    - Beads' GitHub push is unsafe, so any trial must only pull;
    - skills are chosen per pool, not per label;
    - there are no spend caps.
  - Estimates: trial 3–5 days; full parity 4.5–7.5 weeks.
  - Under "defer to Gas City", aiur now reads the Beads statuses (#8717), and the machine lease copies the Beads claim style.
- **Results:** the trial is the NUC's; see its section.
- **Next:** the #8625 lease, then the #8626 switch to Beads labels. PC first, then the NUC after it confirms.
- **Waiting on Kevin:** nothing new. #8625 was answered "yes" today.

#### 3. Keep / stop / change
- **Keep** the Executor review before merge. Today it caught a wrong fix (the probe) and an unreviewed push.
- **Keep** "PC proves a build, the NUC promotes". Every SAFE build today had 0 crashes.
- **Stop** dispatching aiur work while Codex is below 10%, and route aiur to Claude only. Aiur work is not urgent enough to drain the games' budget.
- **Stop** fixing a mechanism more than twice. On the third rework, delete or simplify it.
- **Change:** reject any push to a PR after approval, or drop the approval automatically. This is a new ticket; I'll file it after the pause.
- **Change:** sign in its.everdred. That adds a second Claude weekly budget at no cost.

#### 4. Questions for Kevin
1. **Resume aiur work, and on what budget?** Recommended: resume the PC aiur fleet on Claude only, capped at 2 agents, until Codex resets 12-10. Without an answer, aiur stays paused and the P1 cleanup (#8625, #8626) waits. Answering unblocks the last two P1 items.
2. **Sign in the its.everdred Claude account?** Recommended: yes (`! env -C ~/github/everdred/aiur-worktrees/runtime scripts/aiurdev login claude everdred`). Without it, the smart order keeps skipping it and one weekly Claude budget is wasted. Answering unblocks about double the Claude capacity until 12-10.
3. **Machine lease (#8625):** already answered "yes" today (PC first, `nuc:*` alias for one release, the NUC switches after confirming). Nothing more is needed. It's only paused.
4. **Should a push after approval block the merge?** Recommended: yes; drop the approval on any new push. Without it, unreviewed code can merge through the queue. Answering unblocks one small aiur ticket.


### Other open items for Kevin (PC-Aiur, 00:53Z)
- The Khala invite change (PR #1444: 24 h default, 7 d max) is merged; its deploy is held until Netlify credits reset (Kevin's choice).
- Open Khala invite links can't be expired without a Netlify token in ~/.aiur/.env.
- `npm login` is needed to publish aiur-claude 1.3.2; the EPIPE fix runs from a tarball on both machines.
- The two Commands on core#1393 (slider review) are still open.
- Sign in its.everdred: `! env -C ~/github/everdred/aiur-worktrees/runtime scripts/aiurdev login claude everdred` (70 failed probes this week).
