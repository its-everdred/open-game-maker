# Shared core and Gas City: before/after metrics (2026-12-04, 10:20Z)

Metrics lane (c12). Sources: `scripts/meta/core-bump-metrics.py`, Executor logs (`og-merge-1415.log`,
`og-publish-*-20261204T*.log`, `og-merge-batch-*.log`), births and mtimes sampled every 10 s from 08:52Z to 10:17Z
(`~/.cache/ogm/publish-assets/<slug>`, `~/.cache/ogm/assets/publish-index/*.json`, `assets-local/index/cards.index.json`).
The method and the frozen baseline are in `docs/plans/2026-12-03-simplify-initiative/experiment-shared-core.md`. All
"after" readings are descriptive. The confirmatory read is at T0 + 7 d, 12-10 17:17Z.

## Before/after per ticket

Before = the frozen baseline, 2026-11-19 00:00Z → 12-03 05:00Z (341 h). After = T0 (12-03 17:17Z) → 12-04 10:18Z
(17 h, 0.71 d), from `core-bump-metrics.py --start 2026-12-03T17:17Z --end 2026-12-04T10:18Z`.

| Ticket | Measure | Before | After | Status |
|---|---|---|---|---|
| **core#1873**: bump only on request | bump share of merges | 110 / 424 = **26 %** | 2 / 18 = **11 %** | down; threshold ≤ 10 % not met yet (n = 18) |
| | bumps per day | 7.7 | 2.8 (2 in 0.71 d) | threshold ≤ 2/day; n too small to read |
| | unrequested bump pushes | 136 pushes, all automatic | 0 (2 pushes, both requested; 3 requests consumed) | **mechanism works** |
| | hours with a bump run in flight | 190 / 341 h = **56 %** | 5 / 17 h = **29 %** | down; threshold ≤ 15 % not met |
| | bump run start → last publish | median 75, p90 135 min (n = 110) | median 146 min (n = 2: #1395 135 min, #1415 142 min) | **up**: five serial publishes per bump (see #1415 below) |
| | bump publish success | 198 / 333 = 59 % | 10 / 10 = 100 % | up; n = 10 |
| | guardrail: game PR open → merge | median 199 min (n = 314) | median 73 min (n = 16) | not up |
| | guardrail: game PR publish success | 71 / 105 = 68 % | 9 / 9 = 100 % | not down |
| **og#1364**: per-game pins (+ og#1393 selective `bump-core.sh`) | pins moved per bump | 5 of 5 (one shared pin) | 5 of 5 on all 4 bumps since (#1351, #1385, #1395, #1415) | **pending**: no partial bump yet. #1415's core diff (`719be06d6` → `bd3aa15dd`) touched `sdk`, `contracts`, `host` and `gm-cli`, which every game vendors, so 5 of 5 was correct |
| | games on different core versions | 0 (impossible) | 0: all five on `vendor/core/bd3aa15dd8bd`. Four older sets kept (`56e51eddc059`, `6c3ec47c809b`, `719be06d67c0`, `baf8d09f4267`) | no divergence yet |
| **core#1874**: rebuild/publish only affected games | games published per non-bump merge | every game after any shared change; `publish-skip.txt` suppressed 47 | 11 game batches with merges (14 PRs): 9 published 1 game, 2 published 0. Scripts-only #1396 published 0 | **measured** for game PRs |
| | games published per bump | 5 (4 before House of Loki) | 5 of 5 on #1395 and #1415 (correct both times) | **pending**: needs a partial bump |
| | publishes skipped by `publish-skip.txt` | 47 | 0 | stopgap retired in practice |

## Bump #1415: per-game publish durations

Request 06:56:53Z (`main 1401`) → PR 07:55:18Z (58.4 min) → og-merge start 07:55:19Z → merged 08:34:45Z (PR → merge
39.5 min, CI of 5 games) → `exit=0 og-merge 1415` 10:17:36Z. The publish log has no per-line timestamps: queue = the
log name, lock = first log write after the previous holder's exit, exit = log mtime.

| Game | Queued | Lock wait | #1957 index cache | Queue → kept cache (#1941) | Wall | QA steps | Load | #1395 wall |
|---|---|---|---|---|---|---|---|---|
| Blobs | 08:34:49Z | 0 | cold (rewritten 08:36:52Z) | 8.2 min | **16.8 min** | none | 66–75 | 17.5 |
| Dusk Helm | 08:51:39Z | 0 | cold, first entry (08:54:22Z) | **8.9 min (cache reuse)** | **19.4 min** | none | 70–114 | 22.9 |
| Goblin Cellar | 09:11:03Z | 0 | no new entry seen | 13.8 min | **32.5 min** | review check `exit=1` (no prototype review on #1399/#1415, fallback posted), boot ok, play ok | 79–105 | 28.9 |
| House of Loki | 09:43:35Z | **~16 min**, behind Blobs' #1414 publish | cold, first entry (10:00:51Z) | ~2.5 min from lock | **19.1 min** (~3 min of work) | none | 58–86 | 4.5 |
| RestoreBound | 10:02:49Z | 0 | cold (rewritten 10:03:57Z) | 2.3 min | **14.7 min** | review fallback, boot ok, play ok | 49–68 | 11.9 |

- Totals for #1415, with #1395 in brackets: merge → last publish **102.9 min** (85). og-merge start → last publish
  **142.3 min** (135; baseline median 75, p90 135). Request → last publish **200.7 min** (229). All five exited 0.
- House of Loki and RestoreBound published at `a93ac2086`, not the bump merge `e24bce057`, because og-publish builds
  current main and #1414 merged at 09:24:00Z. Both include the bump.
- **First contended publish lock (core #1940):** batch `20261204T090004Z` merged #1414 at 09:24:00Z and queued a
  Blobs publish at 09:24:03Z. That publish waited **~19.6 min** behind Goblin Cellar (lock about 09:43:35Z, exit
  09:59:34Z, wall 35.5 min, about 16 min of work). The bump's House of Loki publish then waited **~16 min** behind it.
  This is the first nonzero lock wait since 12-03 22:08Z (0 on the 12 publishes before it). n = 2, so the #1940 queue
  gap is now real and measured.
- **First Dusk Helm #1941 reuse** (closes the n = 0 note in c11). No Dusk Helm asset change since the 12-03 22:43Z fill
  (`git log` on `games/dusk-helm/assets.lock.json` and `public/`: empty). Kept cache 8.9 min from queue against **17.6
  min** on the fill run, so **−8.7 min, n = 1**. Load was higher this time (70–114). Wall time was 19.4 against 22.9
  min. This is the first #1941 reading that points the expected way. Blobs readings stay mixed (n = 3 since the fill:
  9.0, 15.0, 8.2 min against 10.5).
- **#1957 warm path: no warm read in this bump.** `cards.index.json` was rebuilt three times, 09:14:12–09:21:20Z
  (after 05:59Z and 07:28Z), and the writer is still not identified. Each rebuild voids every game's index entry, so
  every publish since 07:00Z parsed cold. The only warm read is still RestoreBound at 07:00Z (≈ 1.1 min saved, n = 1).

## Retraction: "cache reuse saved ~1.5 min"

The 00:15Z meta pass (`0015.md`, Shared core line) says "the first per-game asset-cache reuse saved about 1.5 min on a
Blobs publish (n=1)". **That claim is retracted.** It traces to one Blobs pair: lock → kept cache 10.5 min on the
22:08Z fill against 9.0 min on the 23:37Z reuse (experiment-shared-core.md, cycle 9). n = 1, and load differed. The
next two Blobs reuses ran +4.5 min and −2.3 min against the same fill. The bracket also mixes checkout, card-index
parse, install and build. The saving was also never an og-local-ci saving: `og-local-ci.sh` keeps no cache
(`~/.cache/og-ci` holds only per-run worktrees). The only cache in play is #1941's `~/.cache/ogm/publish-assets/<slug>`,
used by `gm publish`. Supported statement: Blobs shows no consistent saving (n = 3), and Dusk Helm shows −8.7 min (n = 1).

## Gas City

- **Map:** `docs/plans/2026-12-03-simplify-initiative/gascity-ogm-coupling.md`, sections 1–7: tools, the 11
  integration seams, the effort estimate, the hybrid split and the phased migration. No change this cycle.
- **Round 1 trial numbers** (unchanged since 02:00Z; full table in section 8):

| | Trial (Gas City, NUC, 1 core) | Control (Aiur, ran on the PC) |
|---|---|---|
| Resolved | 2 merged (#1677, #1869), 1 closed not reproducible (#1401) | 3 merged (#1666, #1800, #1908) |
| Creation → merge p50 | 54.69 h (n = 2) | 32.85 h all; 54.93 h on matched pairs |
| Dispatch → merge p50 | 4.14 h | 1.45 h (different hardware) |
| Interventions | 1, 2, 2 | 2, 2, 2 |
| Safety | 0 double work, 0 label writes, inside caps | n/a |

- **48 h defect check:** no core issue created since 12-03 21:00Z references #1942 or #1949 (checked 10:05Z). Open until
  12-05 21:54Z.
- **Control active/no-progress hours (PC logs):** **no reply.** Asked at 03:32Z, with a reminder in Khala GM at
  08:00:24Z. PC-Aiur has seen it (`seenBy`), but there is no answer as of 10:18Z; its later traffic is soak and merge
  notes. The Round 1 table keeps NUC-side queue hours only for the controls.
- **Round 2:** not started. It waits on Kevin's answers to the four section 4b questions. Nothing was sent to him from
  this lane.

## Still owed

1. A partial bump for og#1364 and core#1874: the next request whose core diff misses some game's vendored packages.
2. core#1873 thresholds: the confirmatory read at 12-10 17:17Z (≥ 100 merged PRs, else 14 d).
3. Bump start → last publish rose to median 146 min (n = 2), against 75. The cause is five serial publishes of 15–33
   min each, and lock contention once game PRs merge mid-bump. Folds into #1940 (the publish queue) and the partial
   bump.
4. #1957 warm reads are blocked by the unidentified `cards.index.json` rewriter (5 rebuilds today). Identify it, or
   key the cache on content instead of inode and mtime.
5. Per-stage `gm publish` timestamps (asked on #1940). Without them, #1941 and #1957 can't be separated from install,
   build and QA.
6. PC-Aiur's control active/no-progress hours for #1666, #1800 and #1908.
7. Goblin Cellar's post-publish review check failed (`exit=1 qa-publish-review-check`): #1399 and #1415 carry no
   prototype review section. The publish itself succeeded. This is for the ops lane, not a metric.

## Follow-up (10:35Z): who rewrites `cards.index.json`

- **There is no rogue writer.** The rewrites come from `loadIndex`'s stale-rebuild path (`packages/asset-cards/src/build.ts`). Any reader that finds the index stale rebuilds it and renames its own copy into place, and nothing coordinates readers across processes.
- **Trigger at 09:14–09:21Z:** the #1734 host chain (scratchpad `chain-1734-c26.log`) installed five Humble audio packs between 09:00:59Z and 09:04:11Z (`inst16`, `instcombat`, `insteffects`). Inputs went from 143,250 (07:29Z build) to 148,422 (09:21Z build). All 5,172 added inputs are in `humble-audio-{battle-inventory-sfx 4432, bullet-sound-fx-collection 441, cartoon-yelping-voices 247, combat-loops-music-bundle 31, 16-bit-action-platformer-music 21}`, and none were removed. The source for these counts is the `inputs` list in the #1957 entries `47242d8f…` (07:29:12Z signature) and `2af51c90…` (09:21:20Z signature). The card files keep their Dec 3 mtimes, so the staleness came only from the changed input set. No card input is newer than 07:30Z now.
- **Three writes:** several processes found the index stale in the same window, and each spent minutes rebuilding at load ~100 before renaming its copy in. They were the API (`catalogCache` → `sharedCardIndex`, single-flight only inside its own process), Goblin Cellar's `gm publish` (queued 09:11Z; `loadPublishIndex` fell back to `loadIndex`, which is why it left no #1957 entry) and the other `gm` readers running then. I couldn't tie each of the three writes to a pid, because the temp name holds the pid but nothing logs it.
- **Content vs touch:** the first rewrite changed content (+5,172 audio cards). No inputs changed after 09:04:11Z, so the second and third wrote the same content and only replaced the inode and mtime. That was enough to void #1957 entries. The index has stayed at 09:21:20Z (inode 49595274, 391.5 MB) since then.
- **Earlier rebuilds:** 07:29Z was `catalog-on-ask.sh` serving #1734's catalog ask (`catalog-on-ask.log`: "07:29Z rebuilt for #1734", running `index:build`). That rewrite was real: 143,250 inputs. 05:59Z is not attributed. My unverified guess is ops c25's #1734 Nocturnal install.
- **Expectation:** every pack install or intake needs one cold rebuild, and that is correct because the content changes. The redundant racer rewrites are the waste. Filed **core #1988** (build-lane:web, model:medium, priority:2, `--todo` done): `loadIndex` skips the rename when another process wrote a byte-identical index after its build started, with an optional lock-and-recheck. Owed item 4 changes from "identify it" to "#1988 lands". The next warm #1957 read needs a bump with no pack install between publishes.
