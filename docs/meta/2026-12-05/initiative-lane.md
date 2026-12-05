# Initiative lane (2026-12-05, 18:42Z to ~05:00Z)

Kevin's binding handoff: `docs/plans/2026-12-03-simplify-initiative/kevin-handoff.md`. This lane measures and unblocks the
simplify initiative (shared core §11, baseline §5, Gas City §12, review section §13); ops lane c34 owns merges and queues.

## 1. Shared core (§11)

| Ticket | State at 18:45Z | Blocked by |
|---|---|---|
| og#1364 per-game core pins | **merged** 12-03 06:38Z (with og#1393, selective `bump-core.sh`, merged 12-04 00:51Z) | nothing |
| core#1873 bump only on request | **live** on the host since 12-03 10:09:15Z (PR #1878). Its done-when (24 h with 0 unrequested bump pushes) is met. Ticket still open: `agent:rework` + `agent:paused` | nothing; it only needs closing (Executor call) |
| core#1874 rebuild/publish only affected games | **live** since 12-03 14:15:54Z (PR #1888); game batches publish only their own game, a scripts-only PR publishes none. Open: `agent:human-review` + `agent:paused` | its last acceptance ("a one-game core pin PR publishes only that game") can't be seen until **og#1459** lands |
| og#1459 each game resolves `gm` from its own set (SC-7) | PR #1460 draft; red at the boot gate 3 times (blobs slow ready under load, restorebound dark title read as blank). Ops c34 filed core#2070 (gate false positives, `pc:todo`) and staged `og-boot-skip.tsv` + og-local-ci/og-batch fixes that install when og-batch 160208Z ends | og-batch 160208Z (running since 16:02Z, set 3 = [1460]); then a rework so the worker marks #1460 ready |

**Measured** with `scripts/meta/core-bump-metrics.py`, the same definitions as the shared-core.md §2 baseline. Every
after-value is descriptive; the confirmatory read stays at **2026-12-10 17:17Z**.

| Measure | Before (11-19 → 12-03 05:00Z, 341 h) | Since T0 (12-03 17:17Z → 12-05 18:44Z, 49 h) | Last 24 h (12-04 18:45Z → 12-05 18:44Z) | Threshold |
|---|---|---|---|---|
| Bump share of merged open-games PRs | 26 % (110/424) | 10 % (5/48) | 5 % (1/21) | ≤ 10 % |
| Bumps merged per day | 7.7 | 2.4 | 1.0 | ≤ 2 |
| Unrequested bump pushes | all 136 | **0** (5 pushes, 6 requests consumed) | 0 | 0 |
| No-op bumps (no vendored change) | 26 of 109 pairs | 0 of 4 | none | 0 |
| Hours with a bump run in flight | 56 % | 22 % (11 / 49 h) | 7 % (2 / 24 h) | ≤ 15 % |
| Bump run start → last publish | median 75, p90 135 min | median 135, p90 149 min (n 5) | 101 min (n 1) | ≤ 94 min: **not met** |
| Games published per bump | every game | 5 of 5 on all 5 bumps | 5 of 5 | < 5 when a bump touches fewer games: **not yet observable** (og#1459) |
| Bump publish success | 59 % (198/333) | 96 % (25/26) | 83 % (5/6; Goblin Cellar 1 fail) | ≥ 59 % |
| Game-PR publish success (guardrail) | 68 % | 94 % (31/33) | 88 % (15/17) | ≥ 60 % |
| Game PR open → merge (guardrail) | median 199 min | median 87 min (n 43), p90 513 | **median 181 min (n 20)**, p90 550 | ≤ 240 min |
| Game PRs with a bump run in flight while open | 270 / 314 | 18 / 43 | 5 / 20 | down |
| Merge-lock wait per game PR | not measurable | not measurable | not measurable | filed core#2076 |
| Publishes skipped by `publish-skip.txt` | 47 | 0 | 0 | retired |

Readings:
- Bump churn is down by about two-thirds and stays down: 1 bump in the last 24 h, none unrequested.
- **Game PR open → merge got slower in the last 24 h (181 vs 87 min since T0), and bumps are not the cause:** only 5 of 20 PRs overlapped a bump run. The game-batch lock was held 15.5 h of the last 24 (20 batches, p90 101 min, max 132 min), and no open-games PR has merged since 12:14Z: og-batch 160208Z has been bisecting since 16:02Z (ops c34 owns it, with the head-move fix staged). The lock is now held by game batches, not bumps.
- Bump start → last publish is still above the baseline because every bump is a shared change through the root `@ogm/gm-cli` pin (shared-core.md §5a). og#1459 is the fix; nothing else is missing for it.

**Filed this cycle (the plan's next steps, all unticketed until now; `--pc`, `initiative:simplify`; PC-Aiur not yet told, see "Coordination"):**
- **core#2074** (SC-4): live builds record their core. Every game's `gm.manifest.json` says `"sdk": "*"`, so every build and release row stores `*`, while the packed `@gm/sdk` already carries its set (`0.0.0-core.ae5d36c8bf50`). The SDK Vite plugin writes that version when the source says `*`.
- **core#2075** (SC-5): host keeps accepting the manifests and bridge of live and pinned builds (contract fixtures from each live build in core CI). The one remaining global-break path; RestoreBound's 4-day `ManifestInvalid` (og#1294) is the case.
- **core#2076** (SC-8): host-steps logs a PR-ready time and a batch start, and `core-bump-metrics.py` reports ready → batch start. Kevin's §11 asks for merge-lock waiting, and today it can only be bounded.

## 2. Baseline refresh (§5)

`scripts/meta/baseline-metrics.py` uses the same definitions as baseline-metrics.md, which are aligned with PC-Aiur
(12-03; no later change found). The windows end **2026-12-05T18:00Z**: 7 days from 11-28T18:00Z and 24 h from
12-04T18:00Z. GitHub was pulled 18:58Z (1 d) and 19:25Z (7 d). The 7-day window overlaps the 12-04 morning read by 6
days, so it shows a trend, not an independent sample.

| | Baseline 11-19 → 12-03 (14 d) | 12-04 read (7 d to 12-04 02Z) | **Now, 7 d** | **Now, 24 h** |
|---|---|---|---|---|
| **Core creation → final merge** n, p50, p90 (h) | 345, 9.9, 158 | 192, 9.6, 119 | **209, 7.5, 100** (max 301) | 20, 2.4, 33 |
| …created in the window / before it: p50 (h) | 7.2 / 246 | 6.1 / 81 | 4.5 (n 160) / 77 (n 49) | 1.9 (n 11) / 13 (n 9) |
| **Games creation → final merge** n, p50, p90 (h) | 147, 23.4, 410 | 87, 16.7, 205 | **89, 12.4, 174** (max 424) | 11, 12.4, 24 |
| …created in the window / before it: p50 (h) | 11.1 / 388 | 8.3 / 116 | 6.4 (n 62) / 49 (n 27) | 5.4 (n 3) / 17 (n 8) |
| **Hung tickets** (≥ 4 h, not held) core / games | 121 / 135 | 106 / 87 | **72 / 58** | 5 / 3 |
| …hung episodes, p50 / p90 length (h) core; games | 15.3 / 57; 8.6 / 48 | 10.4 / 62; 9.8 / 35 | 10.5 / 61 (n 111); 8.2 / 32 (n 75) | 12 / 24 (n 6); 3 eps |
| **No-progress : active** core / games | 4.2 / 4.9 | 4.1 / 4.8 | **3.2 / 2.2** (3,495 : 1,108 h; 1,622 : 741 h) | 0.9 / 0.6 |
| …no-progress split core (idle / queue / gate) | 1,470 / 3,181 / 1,744 | 1,132 / 2,256 / 1,286 | 978 / 1,595 / 922 | 52 / 19 / 57 |
| …no-progress split games (idle / queue / gate) | 2,178 / 1,959 / 5,011 | 732 / 626 / 1,883 | 499 / 428 / 695 | 11 / 27 / 39 |
| Abandoned (closed, no merged PR) core / games | 33 / 27 | 10 / 24 | 10 / **27** | 0 / 4 |
| **Held on purpose, ticket-h per day** core / games | 757 / 593 | not recorded | **1,836 / 1,388** | 2,394 / 1,746 |
| PC lane h (idle+queue+wait, not in totals) core, per day | 121 | 152 | 168 | 177 |
| Open at the end core / games: n, age p50 (h) | 136, 116 / 84, 210 | 135, 128 / 84, 231 | 133, 167 / 82, 274 | same |

**Change since 12-03:**
- **Creation → final merge improved in both repos.** Core p50 9.9 → 7.5 h, p90 158 → 100 h; games p50 23.4 → 12.4 h,
  p90 410 → 174 h. The 24-hour core p50 (2.4 h, n 20) is the fastest read yet. New tickets drive it: core tickets
  created in the window finish at p50 4.5 h, and the backlog tail (created before) at 77 h.
- **Hung tickets fell** (7-day core 106 → 72, games 87 → 58; 24 h 5 and 3). **No-progress : active fell** to 3.2 and
  2.2 over 7 days, and below 1 over the last 24 h, the first reading under 1 in either repo.
- **Caveat 1, deferral (Kevin §5: "distinguish genuine inactivity from intentional deferral"; "relabeling stalled work
  … is not an improvement").** Held ticket-hours per day are 2.4× the baseline in core and 2.3× in games. Most of the
  rise is the triage parking that went live 12-03 (aiur #8619: `needs-triage` + `agent:parked`; 33 of 150 open core
  tickets carry it, and 67 are parked in all), plus the `hold:after-monday` Dusk Helm set. Held time is outside no-progress by definition, so
  part of the no-progress drop is reclassification. Hours moved from no-progress to held cannot be separated
  from real gains with these logs. Before claiming the gain, read the *sum* of no-progress + held per open ticket.
- **Caveat 2, abandoned games tickets:** 27 in 7 days, the same count as the whole 14-day baseline (twice the rate), so
  the games p50 gain is not yet clean (same warning as 12-04).
- **Caveat 3:** PC-lane hours (168/day for core, outside every total) are rising, and their logs aren't on this host.
- **Biggest delays now:** core is still dispatch (45 of 72 hung core tickets had a `todo` (queue) episode: #1532 145 h, #1362 121 h,
  #1519 104 h, all `pc:todo`-class backlog) plus long reworks (#1549 148 h, #1485 127 h). Games: `human-review`/`rework`
  (#1150 56 h rework, #1125 46 h human-review) and dispatch for held-back tickets (#1025 90 h, #1358 63 h, #1236 56 h).
- Abandoned: core #1260, #1401, #1527, #1604, #1636, #1704, #1736, #1741, #1834, #1928; games #827, #1114, #1157, #1159,
  #1163, #1182, #1188, #1223, #1224, #1226, #1228, #1232, #1243, #1252, #1257, #1269, #1284, #1373, #1378, #1380, #1388,
  #1401, #1406, #1448, #1449, #1455, #1461.

Script fixes (uncommitted): REST event pages retry 3 times on network errors, and the `--cache` file name now includes
the window length (it was `<repo>-<end>.json`, so a 7-day run with the same `--end` reused a 1-day pull and silently
returned 1-day numbers; caught here because n matched the 24-hour run exactly).

## 3. Gas City / Beads (§12)

`gascity-ogm-coupling.md` is complete for the spike: the coupling map (§1-2k), the OGM effort estimate (§3), the trial
design (§4, 4a), Round 1 results (§8, trial vs control table) and the Round 2 proposal (§4b). Nothing is missing from the
map. What moved since 12-04 02:00Z: nothing. The lane stopped on 12-04 (the Executor told Kevin so in the 12-05 voice
handoff).

**Round 1 open checks (ours):**
- *48 h defect check* (ends 12-05 21:54Z for #1942; #1949's ended 21:31Z). At 19:05Z: no issue in either repo names
  PR #1942 or #1949; no later commit touches their files (`apps/web/e2e/game-detail-controls.spec.ts`,
  `packages/asset-previews/src/index.ts`, `packages/gm-cli/src/packs/tag.ts`, `scripts/py/tag/tag_sheets.py`); no revert
  on main; the last 30 main CI runs are green (`browser tests (web)` included). Final read after 21:54Z in the log below.
- *Upkeep and host cost:* nobody has touched the city since 12-04 02:35Z (0 h upkeep on days 2-3). The supervisor unit
  `gascity-trial-supervisor` has run since 12-03 15:56Z: 48,684 CPU-s over ~51 h = **0.27 cores average** idle, 612 MB
  memory, inside its 1 core / 2 GB cap. Two open beads are the city's own `Startup health` checks; no session.
  `gc status` times out reading its session snapshot (3 s) under load 60-75, as before.

**Round 2:** Kevin was asked in the 12-05 voice handoff (question two: "go, with these defaults?"; "If you don't
answer, round two starts with the defaults on Sunday"). The defaults there differ from §4b in one point: the window is
**7 days of normal load** (§4b said 3 days). No answer is recorded yet (no pick, no relay line). The Executor starts it
on 12-06 unless he answers.

**Pre-screen for Round 2 (done this cycle, read-only):** the non-Monday core backlog is thin (10 tickets in
`agent:todo`/`pc:todo`, most of them large features), and most flaky-test tickets are already fixed on main, the same
trap as Round 1's void pairs 1-2:

| Ticket | Kind | Still needs code? | Evidence |
|---|---|---|---|
| #1713 admin invite fixture expiry | flaky test | **no** | `2026-12-01T00:00:00` no longer in `apps/web/e2e/admin.spec.ts` |
| #1655 RestoreBound spotlight flake | flaky test | **no** | same test Round 1's trial ticket #1677 fixed (PR #1949) |
| #2027 gm-cli play-area / image-distortion browser launch | gm CLI fix | **probably no** | `browser tests (packages)` green on main 835cb93dd |
| #1895 QA health delayed first frame | flaky test | unclear | test rewritten 12-05 15:23-15:27Z (15390d920, 725968cf3) |
| #1757 Executor thread Ask button | flaky test | unclear | menu checks fixed 12-03 02:56Z (cde29921b), after the failure |
| #1508, #1605, #1654 (one test, `build-chat.spec.ts:470`) | flaky test | unclear; 3 tickets for 1 test | spec changed 12-02/12-03 after all three |
| #2002 audio mirror silent app context | flaky test | **yes** | failed 12-02 22:49Z, after the 12-02 05:22Z port fix |
| #1893 review deck `Like` strict-mode | flaky test | **yes** | `review-deck.spec.ts:321` still uses the exact `Like` name |
| #2070 boot gate dark title / slow ready | gm CLI fix | **yes** | filed 12-05 by ops c34 from og#1459's red runs |
| #2074 SC-4, #2076 SC-8 | small TS / ops-script change | **yes** | filed 12-05 (this lane) |
| #2075 SC-5 | API/contracts test | **yes** | filed 12-05 (this lane) |

Proposed pairs for the Executor at T0 (trial / control): #2002 / #1893 (flaky test), #2070 / #2074 (gm CLI and SDK
build step), #2076 / #2075 (ops log + parser vs contracts test). That is 3 pairs; a 4th needs a fresh filing (an API bug).
#2002 and #1893 are `needs-triage` + `agent:parked`; the other four are `pc:todo`, so the PC fleet may claim them before
Sunday. Holding them for the trial is the Executor's call (move them off `pc:*` now or pick others at T0, per §4b
"Run it").

## 4. Initiative section on the review page (§13)

**The section exists** (builder `review-all-build.py`, "Initiative" heading with "Open Game Maker" and "Aiur"
subsections, fed by `extra-choices.json` entries with `section`; routing by key prefix in `.claude/agents/review-relay.md`:
`ogm-init-*` to the Executor, `aiur-init-*` to PC-Aiur, `shared-init-*` to both). Its ten cards were all from 12-03:
seven answered `Seen`, and the three Gas City questions (machine, identity, parity) answered by Kevin in chat at
~14:15Z and recorded as relayed. Nothing since showed the before/after, so the section had stopped showing progress.

**Added** `ogm-init-progress-1205` ("Simplify initiative: where it stands, Dec 5"; options Noted / Discuss) to
`extra-choices.json` (backup `.bak-init1205`), with an 8-panel before/after chart
(`assets-local/review/pr-looks/initiative-1205/chart.png`: core updates a day, time an update runs, update publish
success, game PR to merge, core and game ticket to merge, waiting : working hours for core and games). The card names
the held-time and abandoned caveats, and says that Gas City Round 2 starts Sunday with the defaults. The Round 2 question itself
is not carded again: it is already question two of the 12-05 voice handoff, and repeating it would add noise.
Asked the relay to rebuild and publish (`CARD initiative:` line in `relay-successor-notes.txt`, 19:46Z).

## 5. New Game art styles → camera images

- `new-game-art-styles` was carded and **answered** (12-03, one pick per style: 3D pixel art 1 Dusk Helm HD-2D river,
  2D pixel art 2 LimeZu, low poly 1 Goblin Cellar torch hall, realistic 2, cartoon 3, sketch 2).
- The camera series started (`new-game-camera-3d-pixel-art`) and Kevin ended it on 12-04 06:47Z: "let's actually delete
  the camera question. style choice asset pack basically makes the decision for you." core#1975 removed the camera
  question (closed 12-04 15:43Z). Memory `new-game-no-camera-question` records it. **Stopped here, nothing filed.**
- Leftover: core#1867 "Serve pack stills on the New Game Camera and World tiles" (`needs-triage`, `agent:parked`) still
  names the Camera tile, which no longer exists. Executor's call whether to narrow it to World or close it.

## Coordination

For the Executor (this lane has no Khala or tmux channel to PC-Aiur):
- **Tell PC-Aiur** that core#2074, #2075 and #2076 are new `pc:todo` initiative tickets (SC-4, SC-5, SC-8 of
  shared-core.md), and whether any are held for Gas City Round 2 (proposed pairs in section 3).
- **core#1873 and #1874 can close** once you agree: both host patches are live and #1873's done-when is met; #1874's
  last acceptance (one-game publish) moves to og#1459. Both sit `agent:paused`, so nothing dispatches meanwhile.
- **core#1867** names the removed Camera tile (section 5).
- **No open-games merge since 12:14Z**: og-batch 160208Z has held the lock since 16:02Z (ops c34). It is the main
  reason the last-24 h game PR open → merge median doubled to 181 min.
- `scripts/meta/baseline-metrics.py` now retries a REST events page 3 times on network errors (a TLS handshake timeout on
  page 151 killed the first 7-day run here and wasted ~900 API calls). Uncommitted, for your next commit.

## Log

- 18:42Z start: read the handoff and plan docs, loaded gm.
- 18:44Z shared-core metrics (since T0, last 24 h). 18:58Z: 24 h baseline. 19:25Z: 7 d baseline (after two failed
  runs: a TLS timeout, then the cache-key bug; both fixed in the script).
- 18:55Z filed core#2074, #2075, #2076 (`--pc`). Updated shared-core.md (§5 ticket column, §5a interim paragraph) and
  baseline-metrics.md ("Evening 2026-12-05" section).
- 19:05Z Gas City: Round 1 defect and upkeep checks, Round 2 pre-screen.
- 19:46Z initiative card added; relay asked to publish.
- Waiter armed (`init-wait.sh`): exits on a bump request or bump push, PR #1460 leaving draft, a pick on the new card, or
  21:55Z (Round 1's 48 h defect check).
