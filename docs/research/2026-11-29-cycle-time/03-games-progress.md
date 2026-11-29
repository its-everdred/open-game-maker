# Games progress and review loop, 2026-11-15 → 2026-11-29

Scope: the four games in Open-Games (`games/blobs`, `games/dusk-helm`, `games/goblin-cellar`, `games/restorebound`).
Read-only pass on 2026-11-29 ~18:30Z. Hours are wall-clock.

How it was measured:

- **Ask** = the game ticket (`game:<slug>` label) being filed. Kevin's asks reach tickets through the Executor, so filing time is a slightly late stand-in for when he asked.
- **Merge** = the last merged PR that closes or names the ticket. **Prod** = the first good publish of that game after the merge, from the Executor's `og-merge-*` / `og-publish*` logs (log file mtime, so ± a few minutes).
- **Live** = `prod-freshness.py` logic re-run by hand. I did not run the script because its `git fetch` writes `FETCH_HEAD` into `~/games/open-games`. Main's newest commit per game came from the GitHub API instead.
- **Verified working on prod** cannot be measured. The post-deploy play check (`qa-game-play`) logs only failures: 111 failures between 11-23 and 11-29 (blobs 34, dusk-helm 38, goblin-cellar 18, restorebound 18). Most say "bridge error / shell shows Try again", with host load 37–87. No pass count exists, so there is no pass rate.
- Ticket timelines (labels) come from the GitHub timeline API for all 313 game tickets that were filed, closed or open in the window.

## Summary

| Game | Filed in window | Closed | Open now | PRs merged | Median ask → merge | Median ask → prod | Live on prod |
|---|---|---|---|---|---|---|---|
| Blobs VS Blocks | 190 | 163 | 40 | 167 | 4.8 h (p90 38 h) | 5.2 h (p90 38 h) | yes: main 09:22Z, last good publish 18:09Z |
| Dusk Helm | 56 (+44 researched tickets from 11-04) | 57 | 43 | 151 | 46 h (p90 105 h) | 42 h (p90 106 h) | yes: main 07:36Z, last good publish 18:09Z |
| Goblin Cellar | 6 | 3 | 3 | 6 | 20 h | 21 h | yes: main 10:33Z, last good publish 15:58Z |
| RestoreBound | 4 | 2 | 2 | 7 | 15 h (one ask) | 15 h | **no**: 34 failed publishes since 11-28 08:33Z |

Merge → prod is not the bottleneck anywhere. The median is 0.1 h for Blobs and 0.5 h for Dusk Helm, and the worst is about 25 h. Blobs and Dusk Helm are private games: each publish uploads a playable build (play link with `?build=`), and the API logs "automatic release skipped" because only listed games auto-release. 119 further merged PRs were core bumps (`vendor/core`).

## Blobs VS Blocks

**Asked:** the forest-goo graphics overhaul and its 18 visual follow-ups (#629–#711, 11-17/18), Both mode with Puyo Puyo Tetris Fusion rules (#744), board size and HUD on tablet (#819, #881), goo motion and backdrop experiments (#290, #293, #311), sound (#366), launch polish for Monday (feature `launch-blobs`, 11-26), and garbage attacks (11-26 voice decisions).
**Shipped:** 167 PRs. 140 tickets reached prod, most of them small fixes within hours: median ask → prod 5.2 h, with a median of 6 rework labels per shipped ticket.
**Open:** 40 tickets, median age 271 h. 20 of them have never been given `agent:todo`.

Longest asks:

| Ask | Ask → merge | Ask → prod | Why it took long |
|---|---|---|---|
| Goo soft-body motion, arm A (#293) | 364 h | 364 h, still open | Experiment arm with 25 reworks and 15 review rounds. Parked twice and errored 6 times. |
| Back/settings buttons are tiny squashed pills (#663) | 266 h | 280 h | Sat untriaged (`needs-triage`) for 220 h until the 11-26 launch triage. Kevin then rejected the game-drawn Back button, which blocked the ticket on a core host Back button (core #1495). |
| Round-start "GO" overflows the board (#711) | 245 h | 259 h | Untriaged for 199 h. After approval: merge conflicts, an orphaned claim, and a new note from Kevin ("hide GO until players can play"). |
| Opponent board floats loose and tiny (#710) | 236 h | 259 h, still open | Same untriaged wait (199 h). Kevin repeated "board and opponent characters still too small" on 11-27. |
| Plaques stretched on tablet (#819) | 204 h | 227 h | 23 reworks and 33 review rounds. Host stills at one head came back with 0 PNGs. 4 orphaned claims and a conflict. Approved 11-26 23:20, merged 39 h later. |
| Sound round (#366) | — | open 381 h | 7 rounds with no ship, then left behind newer priorities. |
| 17 visual follow-ups (#629–#670) | — | open ~290–300 h | Never queued. The 11-26 request audit asked Kevin what to do with them; there is no answer on record. |

## Dusk Helm

**Asked:** a playable game on Kevin's phone (11-24 P0: "Try again" fixes in core), combat and hero animation first (11-22), in-engine pixel gear reviews (#976, #994), the first-half playable town → fields → cave (#22), HD-2D lighting, a Diablo II-style UI (#16), the safe day and dusk journey (#969), map-inspired settings (#1008, #1009), and the VFX bake-off (#1044).
**Shipped:** 151 PRs. 75 tickets reached prod. In-window asks: median ask → prod 42 h (p90 106 h), with a median of 8 reworks per shipped ticket.
**Open:** 43 tickets, median age 245 h. Most are the researched build-order tickets filed 11-04.
The 44 researched tickets were held until 11-19. From the hold lift, the median to merge is 84 h (p90 167 h), with a median of 24 rework labels each.

Longest asks (hours from filing on 11-04; the hold accounts for about 350 h of that):

| Ask | Ask → merge | Ask → prod | Why it took long |
|---|---|---|---|
| Second wilderness stage, forest (#23) | 563 h | 563 h, open | Not started until 11-26. 10 reworks. |
| Merchants within a run (#31) | 540 h | 540 h, open | 36 review rounds and 39 reworks across 4 PRs. |
| First-half playable (#22) | 531 h | 531 h, open | Kevin paused it in the 11-22 reorder. Started 11-24, then 15 review rounds. |
| Victory screen (#27) | 468 h | 468 h | Mocks rejected as "very boring". The camera conflicted (first-person door against an isometric background). 17 no-op turn limits and 10 conflicts. |
| Title and logo (#30) | 466 h | 454 h | 11 Kevin verdicts. Spec gap: "I already sent the image I want for this myself". 19 orphaned claims. |
| Graveyard and undead (#24) | 456 h | 456 h | 44 reworks, 13 agent errors, 17 orphaned claims, 10 conflicts. "Fences aren't connected" (mock → engine fidelity). |
| Item library (#994, filed 11-24) | 111 h | 123 h, open | The worker raised 130 rounds; 115 were mooted before reaching the page. |
| Safe day / dusk journey (#969, filed 11-24) | 113 h | 130 h | 31 reworks and 28 review rounds. 8 merge conflicts. |

## Goblin Cellar

**Asked (11-28/29):** stairs behind a plank door (#1131); the Claude Design UI pass and its build (#1132, #1133); the goblin head icon instead of the emoji (#1183); Kevin's logo for thumbnails and loading screens (#1184); and a run score with coin drops (#1189, filed 18:25Z today).
**Shipped:** #1131, #1132 and #1133 reached prod within 20–22 h of filing (5 reworks each).
**Open:** the three asks from today. Two are in ci-wait with judged PRs (#1186, #1187).
This is the fastest game in the window: small asks, a clear reference (the Claude Design export) and priority 1.

## RestoreBound

**Asked:** card art and logo from its own sprites (#865, 11-21), check/X touch icons (#989), a better 2D art pack (#1011, 11-25), and door-spawn and battle-clarity polish (#1012, 11-25).
**Shipped:** #865 in 15 h (18 reworks) and #989 on 11-24.
**Not live:** every publish since 11-28 08:33Z has failed (34 failures). The API's release gate refuses the build for an **email address in `games/restorebound/public/sprites.js` line 3811 (pii)** and a **rights failure on `assets/restorebound/card.png`**. The fix ticket (#1172) closed at 10:39Z, but the 15:58Z publish still failed the same way. This is P0 under the freshness rule.
**Open:** #1011 and #1012, 114 h old, still `agent:queued` and never given `agent:todo`.

## Where the time goes (all games)

1. **Never dispatched or untriaged.** 106 Blobs tickets were filed with `needs-triage`. The visual follow-ups waited 199–220 h before the 11-26 triage, and 20 Blobs, 4 Dusk Helm and 2 RestoreBound open asks still have no `agent:todo`. Once queued, start is fast (median 0.1 h Blobs, 3 h Dusk Helm).
2. **Review rounds.** Shipped asks carry a median of 6 (Blobs) and 8 (Dusk Helm) rework labels, and the long Dusk Helm tickets carry 30–44. Kevin judges 6–11 rounds per big Dusk Helm ticket.
3. **Fleet churn after approval.** Orphaned claims, merge conflicts, no-op turn limits and agent errors are the dominant reason in the approved → merged gap (#819: 39 h; #24: 17 orphaned claims).
4. **Holds and reprioritisation.** The Dusk Helm hold lasted 11-04 → 11-19, and #22 was paused on 11-22.
5. **Prod.** Merge → publish is fast. RestoreBound's gate failure is the exception.

## Review loop

Source: `scripts/meta/review-loop-metric.py --hours 336 --rows`, run read-only. Pointing `--transcript` at a missing file means its only write (a publish cache) is skipped and the cached publish history is still read. Also used: picks in `~/.local/state/ogm/review/picks-live/picks`, the open-games `decisions.json` and `review-publish-log.txt`.

Volume: **497 picks** by Kevin in the window (281 game, 216 core), and 286 verdicts the metric could place in the loop. The loop closed (a next round became visible) 155 times. 41 change requests have no new round on the page yet.

| Stage | Median | p90 | Worst | Worst example |
|---|---|---|---|---|
| (a) round raised → card visible (S1) | 45 min | 453 min | 6,738 min | Blobs goo arm A (og#293) |
| (b) card visible → Kevin's pick (S2) | 11 min | 79 min | 315 min | Dusk Helm logo (og#836) |
| (c) pick → relayed (S3) | 2 min | 40 min | 355 min | townsfolk (og#17), before the 60 s relay agent of 11-20 |
| (d) relayed → next round visible (S4+S5+S6) | 282 min | 1,487 min | 11,477 min | core sprite rebuild (#1013) |
| … of which delivery to the worker (S4) | 12 min | 270 min | 6,688 min | final boss (og#26) |
| … of which work (S5) | 116 min | 962 min | 11,318 min | |
| … of which page publish (S6) | 7 min | 52 min | 267 min | forests (og#40) |
| Whole loop: verdict → next round visible | 329 min | ~11,350 min | 15,582+ min (open) | inn mock (og#645) |

The target is a median of 15 min or less, with the worst at 30 min or less, so the loop misses it by about 20×. About 65 % of loop time is the worker's own work and 35 % is waiting. For game tickets alone the loop median is 283 min (p90 1,583).

Within the end-to-end ask, the review loop sits between first human-review (median 0.9 h Blobs, 4.3 h Dusk Helm after filing) and merge. Each extra round costs about 5.5 h at the median. That is why a Dusk Helm ticket with 6–11 Kevin verdicts takes 4–5 days from start to merge.

**Rounds with no card.** 181 of the 382 creator-facing game Commands raised in the window never appeared on the review page or in a pick. 177 of them were mooted before a page publish carried them: 115 from the item-library worker (og#994) re-raising in a loop, 8 from Blobs voices (og#465), 8 from the HUD (og#16) and 7 from attack effects (og#889). Separately, the Executor had to bounce rounds that reached Kevin with no media ("your round reached Kevin's review without media" on og#663, #711 and #819). Caveat: page publishes before 11-20 carried no keys, so a few earlier rounds may have been shown without a record.

### Reworks from spec errors

Sample: 24 of the 94 "needs changes / dislike / neither" picks that carry a note (random, seed 7; 11-19 → 11-29). I classified each by hand:

| Class | Count | Share | Examples |
|---|---|---|---|
| Execution defect (asked right, built wrong) | 12 | 50 % | rock shades and missing small rocks (core #1010, 3×); fabric drape and poles (core #1011, 2×); "I don't see any bows"; "play buttons still take me to the starting screen… please actually QA"; "board and opponent characters still too small"; scene doesn't load from its document (og#909) |
| **Spec error** (ticket asked the wrong thing, wrong phase, or lacked his reference or related work) | 7 | **29 %** | "I already sent the image I want for this myself" (title, og#30); "retain the low-res actual asset pixel art" (wizard, og#12); "mocks should match the graphics style and isometric angle" (og#41); "agents don't have the context of related work… in #40 we already produced lush forests" (og#41); "finish mock design before reviewing in engine" (og#831); "too soon for animations, give me a prototype I can control" (og#833); "should have waited behind the pixel sprites… gate animation" (core #1120) |
| Direction or taste change (new information from Kevin) | 5 | 21 % | knights disliked, paladin as an upgrade variant (og#11); "image gen closer, 3D too low poly" (core #1013, #1028); leather-journal UI from rendered skins, not CSS (og#16); fix ground tile repetition next (og#41) |

The spec errors fall into three patterns: the phase was wrong (engine or animation before the mock or sprites were approved), Kevin's own supplied image or a sibling ticket's approved work was not attached, and mock style rules were not in the ticket. Each of these later became a standing rule: fidelity ladder, build on related work (core #1311), creative mocks built from pack assets, and Kevin-supplied images are final. Several samples predate those rules, so the current spec-error share is probably lower than 29 %.
