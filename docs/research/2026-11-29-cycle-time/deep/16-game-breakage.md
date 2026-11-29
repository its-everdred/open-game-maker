# 16. Why games break and block bug fixes, 2026-11-15 → 11-29

Read-only pass, 2026-11-29 ~19:00Z. Builds on `02-where-time-goes.md` (cause 10), `notes/02b-host-steps.md` and
`../2026-11-29-ops-root-causes/01-incidents.md` (classes F1, F5, F6). Those count incidents and stage times. This file adds,
per breakage: what introduced it, when it went live, who saw it first, when the fix was live, what it blocked, and which
check would have caught it. All times UTC.

## Method

| Fact | Source |
|---|---|
| Change that introduced a break, and its fix | core git history (`origin/main`), `gh api commits/<sha>/pulls` (5 calls), commit messages |
| When a change or fix went live | `executor/auto-update.log` lines `ogm: services on <sha>`: first sha that contains the commit (`git merge-base --is-ancestor`) |
| When Kevin reported it | his own messages in the Executor session transcript, filtered by keyword (`16-kevin-reports.py`; 86 hits, hand-read) |
| What the post-deploy check said | `~/.local/state/ogm/qa/game-play/*.log` (44 runs, 11-23 → 11-29) and `qa/game-publish/*.play.log` (180 per-publish plays) |
| Publish gaps and failures | `notes/02b-publishes.csv` (API build rows), `notes/02b-publish-exits.csv`, `notes/02b-pr-game-publish.csv` |
| Core pin lag in Open-Games | `notes/02b-core-prs.csv`, column `min_merged_to_games_pin` |
| Narrative and causes | `docs/meta/<day>/<hhmm>.md`, the scratchpad inbox `aiur-replies.md` (HS_ATTENTION lines) |
| What CI and the checks actually run | `.github/workflows/ci.yml`, `services/games-host/playwright.config.ts`, `apps/web/playwright.config.ts`, `ops/bin/ogm-qa-game-play`, `executor/og-local-ci.sh` |

GitHub calls used: about 12. No builds, tests or browsers were run.

## Incident list

"Live" = first `services on` sha holding the change. "Broken h" is player-facing unless marked pipeline.

| # | What broke | Introduced by | Live | First seen by | Detect lag | Fix live | Broken h | What it blocked |
|---|---|---|---|---|---|---|---|---|
| 1 | Game tiles blank on prod (logo and cover URLs dropped) | core PR #1073, content-addressed display images | 11-20 23:33 | Kevin | hours (no time on record) | #1111, 11-21 03:56 | 4.4 | his review of every game card |
| 2 | Every published game's entry script 404s, then in-app play broken three more ways | c85b055b8 path rewrite (in #1073), then its fix #1213 (manifest paths, entry module loaded twice, Blobs shader stall marked fatal) | 11-20 23:33; #1213 11-22 00:15 | Kevin's screenshot (agent report 11-21 23:32); Kevin again 11-22 23:53 and 11-23 02:01 | ≤24 h, then 24 h | #1252 11-22 22:21; #1266/#1267 11-23 02:51 | 27 (lower bound, 11-21 23:32 → 11-23 02:51; up to 51) | all play reviews; every review round that needs a play link |
| 3 | RestoreBound dead on phones: games host CSP blocks its inline script | the game's import (first build 11-21 04:12); local captures strip the host's CSP, so every local proof passed | 11-21 04:12 | an agent probing a phone stall, 11-23 05:18 | 49 h | OG PR #920, 11-23 06:57 | 51 (one game) | RestoreBound reviews |
| 4 | No game playable on bare `makeopen.games`: frame-ancestors listed only `weaver.` | games host env; start unknown | unknown | Kevin, 11-23 07:39 ("still can't play dusk helm … try again") | unknown | host env, 11-23 12:14 | ≥4.6 | Dusk Helm and Blobs play reviews; "second time I called it fixed on local proof" (meta 11-23 08:45) |
| 5 | Dusk Helm "Try again" and crash on iPhone: 10 s ready timeout, cache write failures, stale home-screen bundle | shell timeout too short for a real phone; not one change | — | Kevin, 11-24 02:39, 05:05, 06:35 | the play check had failed since 11-24 00:05 (5 runs in a row) into a file nobody read | #1321 05:49; #1329 09:34; SDK half waited on the core bump, and bump PR #997 merged and published no game | ≥7 | P0 Dusk Helm playable; "3rd time in 2 days" Kevin found it first |
| 6 | Dusk Helm title stuck, Play never appears, then movement dead after character select | Dusk Helm PRs of 11-24 (not pinned to one; 14 merged 11-24 01:52 → 10:29) | 11-24 ~09:48 | the per-publish play check, from the first bad build | 34 h to a ticket (OG #1021 filed 11-25 19:54) | OG PR #1029 11-26 11:43; OG PR #1060 15:07; play check green 15:25 | ~54 (one game; interrupted by green builds) | every Dusk Helm review round for two days |
| 7 | Core bump red for 33 h; Open-Games stuck on an 11-19 core; workers hit EROFS on the card index (vendored index v2, host index v3) | bump script: lockfile without workspace file, missing overrides; plus a core change that needed game PR #850 | 11-19 16:54 | host-steps `core bump PR #787 red` lines, 11 times | — | bump #787 green 11-21 ~02:20 | 33 (pipeline) | OG #15, #26, #29, #836 and "any asset search/build" (inbox line 459); core fixes reached games a median 10.6 h (11-20) and 13.3 h (11-21) after merge, against ~1 h normally |
| 8 | Core bump failed on every run (`/tmp` full) | host: RAM-backed `/tmp` | 11-23 19:33 | hourly pass | ~6 h | bumps build on disk, 11-24 ~01:40 | 6 (pipeline) | every core fix for games, including the iPhone fix of #5 |
| 9 | Prod serves no game: the artifact gate requires a release and no game had one | core PR #1473, protect unpublished game artifacts | 11-28 03:35 | post-deploy play check at 05:14 (all games "bridge error"); nobody acted for ~75 min (meta 11-28 05:00) | ~1.5 h | #1511 (gate behind a flag, default off), 11-28 10:43 | 7.1 | everything; "a clean revert was impossible because later work builds on it" |
| 10 | No game can publish: sandbox EROFS (two layers), pnpm store, missing `gm` on the API PATH, rights check refusing every build, loading art not staged, test loopback, release tag step | core PR #1470, publish games after recorded checks (live 08:46), and the stacked faults behind it | 11-28 08:33 | hourly pass on 11-29 02:20, after Kevin asked "why is there nothing to review all day?" | ~18 h | seven fix PRs, each live 15–85 min after merge: #1561 00:56, #1573 03:35, #1585 06:39, #1589 07:45, #1601 and #1607 08:40, #1608 09:44. First good builds: Goblin Cellar 02:44, Blobs 09:48, Dusk Helm 12:01 | 25–28 (pipeline; build gaps: Blobs 26.6 h, Dusk Helm 28.4 h, Goblin Cellar 26.0 h) | 24 worker PRs waited 343 PR-game-hours to go live; 156 failed publish attempts; bump og-merges held the merge lock 2.4–3.2 h each retrying them (Blobs PRs #1095 and #1127 blocked 1 h 45); a day with 0–4 review cards |
| 11 | Every game shows "Try again" for the owner on iPhone Safari; Blobs "could not restore save, saving is off"; WebGL texture SecurityError | core PR #1475, "Launch protected games in opaque frames" (commit 5828d8d5d): authenticated launches lost `allow-same-origin` (`packages/host/src/frame.ts`) | 11-28 06:30 | Kevin, 11-29 02:24; again 17:16 and 17:23 | 20 h, then a false "fixed" (#1576, 05:06), then 12 h more | #1620 (name the games origin beside `'self'`), 11-29 18:56 | 36.4 (owner on iPhone, all games) | the Monday launch check on his phone; "these have been mostly broken for days" |
| 12 | RestoreBound refused by the release gate: an email address in `public/sprites.js`, rights failure on `card.png` | the new gate rules of #1473/#1510 met existing game content | 11-28 08:33 | prod-freshness | hours | OG PR #1174 10:39 on 11-29, yet the 15:58 publish still failed; a tested build exists at 18:41 | ~34 (one game, pipeline) | RestoreBound fixes OG #1011, #1012 |

Kevin found six of these first (1, 2, 4, 5, 11 twice). Player-facing broken time adds up to about **190 h in a 336 h window**
(incidents 1–6, 9, 11; lower bounds; small overlaps). Pipeline-blocked time (7, 8, 10, 12) is about **100 h**.

### The false green of 11-29, hour by hour

`qa/game-play/*.log`, last line per run, with what Kevin saw:

| Time | Play check | Kevin's iPhone |
|---|---|---|
| 02:24 | — | "goblin cellar just says try again and won't load"; "blobs just says could not restore save" |
| 02:57 → 13:47 | blobs ok, dusk-helm ok, goblin-cellar ok, restorebound ok: **10 runs in a row** | — |
| 05:06 | #1576 live; meta 06:15 says "Goblin Cellar and Blobs load in the real app path" | still broken (cause was #1620's) |
| 15:19, 17:13 | all four "ok" (exit 1 only for card images) | 17:16 "Goblin Cellar never loads and shows Try Again"; 17:23 "blobs and dusk don't launch either" |

The check differs from his path in two ways at once:

- **Role and route.** It signs in as the QA account, a family member, and plays the published `/g/` build. The owner gets the
  draft `/d/` frame (commit daba0f9db: "a /d/ draft frame was refused its own asset manifest and files").
- **Engine.** `gm qa play-check` runs Chromium. Only the frame and cards checks use WebKit (`ops/bin/ogm-qa-game-play` header),
  and they frame `/g/`.

### Checks that exist but do not run

| Check | Why it never fires | Evidence |
|---|---|---|
| WebKit in core CI | CI installs only Chromium. The one WebKit test passes silently when WebKit is missing (`if (!browser) continue;`) | `.github/workflows/ci.yml` lines 139 and 159; `packages/gm-cli/test/qa-frame-check.browser.test.ts` lines 36–52 |
| Games host isolation spec | Desktop Chrome only. #1475 changed this spec and passed | `services/games-host/playwright.config.ts` line 12 |
| Web "phone" project | iPhone 13 viewport with `defaultBrowserType: undefined`, so it runs Chromium | `apps/web/playwright.config.ts` line 45 |
| Blank-build boot gate before a games merge | 0 of 724 `og-merge-*.log` files hold a `== boot` line or its "not vendored yet" skip line. Games merge on typecheck, test and build alone | `executor/og-local-ci.sh` lines 47–48 |
| Publish path in core CI | "Core package publish dry run" covers package release. The `gm publish` test stubs the game boot check (commit fdeaef0f4). Nothing publishes a game through the sandbox | `.github/workflows/ci.yml` line 111 |
| A failed play check | It writes an inbox line. It does not stop the build going live, file a ticket or keep the previous build | `ops/bin/ogm-qa-review-hook` line 163 |

### Failing builds keep going live

Per-publish play results (`qa/game-publish/*.play.log`, 11-23 → 11-27; the hook wrote almost nothing on 11-28/29):

| Game | Plays | Failed | Hours the newest live build was failing | Longest run of failing builds |
|---|---|---|---|---|
| Dusk Helm | 61 | 24 | ~31 | 9 builds in a row, 11-25 18:03 → 11-26 04:57 ("could not tap Play"); 6 in a row 11-26 09:45 → 15:25 |
| Blobs | 42 | 9 | ~39 | 3 builds, 11-23 14:56 → 11-24 14:36 ("bridge error") |
| Goblin Cellar | 42 | 0 | 0 | checked from its first screen only: its manifest names no tap path |
| RestoreBound | 32 | 0 | 0 | same: no tap path |

Some of the failures are the host's (load 56–82 in the log lines), so the hours are an upper bound for real breakage. The check
has no way to say which: there is no pass rate and no retry on a quiet host.

### Fix lead time once a cause is known

For the 16 fix PRs above, merge → live on services took 15–85 min (median about 35). Core CI adds a median 25.7 min (02c).
Web fixes also wait for the hourly Netlify cap and quiet hours. The 11-29 publish chain needed seven fixes found one at a time
on prod, each a full loop of CI, merge, auto-update and a failed publish: 00:10 → 09:23, about 9 h of serial discovery after
the first fix merged.

## Root causes

1. **The checks test a path nobody uses.** Chromium, the QA family account and the published route. Kevin uses WebKit, the
   owner role and the draft route. Five of the twelve incidents (1, 3, 4, 5, 11) passed a check that looked at a stand-in.
2. **Prod is the first place a platform change meets a real game.** Core CI runs no game through the real games host, shell
   and publish sandbox. #1473, #1470 and #1475 merged within four hours of each other on 11-28 and each broke prod differently.
3. **Deploy is all-or-nothing with no way back.** auto-update moves every service to main. There is no canary, no health gate
   and no rollback. "A clean revert was impossible" on 11-28.
4. **A red result changes nothing.** A failing play check does not hold the build, restore the last good one or open a ticket.
   Detection to action took 75 min (incident 9), 34 h (6) and 18 h (10).
5. **Games and core are welded together by the bump.** One bump PR vendors core into all four games, runs all four test suites,
   republishes all four and holds the shared merge lock (103 h in 15 days, 29 %; 02b). One game's failure, or a broken publish
   path, blocks every game's fixes. Game publishes always use the newest core `gm` (`executor/gm-latest-shim.sh`), so a broken
   core publish stops a one-line game fix.
6. **New gates are switched on without a dry run over existing games.** The release gate and the rights check each refused
   content that had been live for days (incidents 9, 10, 12).

## Proposals, ranked by breakage-hours prevented

Hours are from the incident table. "Prevented" assumes the check turns a multi-hour break into one caught before merge or
within ~15 min of deploy. All are estimates.

| Rank | Fix | Layer | Catches | Hours prevented (15 days) |
|---|---|---|---|---|
| 1 | **Real-path smoke: WebKit iPhone profile, as owner and as Player, draft and published routes, each game to first input.** Run after every deploy and publish and every 15 min; a fail is P0 with stills. Already filed as core #1619 (real-path health check); add the draft route, the owner role and a pass record with a time and sha | core (check), executor-host (schedule) | 1, 2, 3, 4, 5, 11 | ~130 player-facing |
| 2 | **Health-gated deploy with automatic rollback.** auto-update keeps the previous release dir; after the switch it runs rank 1's smoke; on red it switches back and alerts. One sha at a time | core (ops units), executor-host | 2, 9, 11 and any future platform break | ~70 (7.1 + 27 + 36.4), each cut to ~10 min |
| 3 | **Promote on green, per game.** A new build becomes the live build only after its play check passes; else the last good build stays and the ticket gets a rework with the stills. Re-run a failed play once on a quiet host before judging | core (API build promotion, publish hook) | 6, and the 15 failing builds that went live in a row | ~54 player-facing (Dusk Helm), up to ~70 with Blobs |
| 4 | **Publish canary before a core change reaches the publisher.** Publish a small fixture game through the real sandbox, store, rights check and release step: in core CI for PRs that touch `gm publish`, the API release code or games host, and again on the host before `~/ogm-stack` switches. Game publishes use the last stack sha that passed (a last-known-good publisher pin) | core (CI, fixture), executor-host (pin) | 10 fully; 9 and 12 in part | ~27 pipeline; 343 PR-game-hours of merged work waiting; 156 failed publishes |
| 5 | **WebKit in CI, and no silent skip.** Install WebKit in the `browser` and `ops` jobs; add a WebKit project to the games host isolation spec and make the web "phone" project real WebKit; the frame-check test fails when WebKit is missing | core | 11 before merge; 3 and 4 class (CSP, frame-ancestors) | ~36 before merge (overlaps rank 1); cost ~1–2 min of CI (estimate) |
| 6 | **Host/game contract tests.** One suite owned by core that every game build and every host change must pass: CSP headers the host really sends (sandboxed and not), frame sandbox flags, bridge hello within the deadline, storage and save restore under the frame's real origin, cross-origin textures, entry module loaded once | core | 2, 3, 11 (all three symptoms), 5 in part | overlaps ranks 1 and 5; the main gain is pre-merge |
| 7 | **Unweld the bump.** (a) Core CI builds and boots each game against the PR's core (per-game canary), so a core change that breaks a game is red on the core PR. (b) The bump is per game: a game that fails keeps its last good core pin and gets a ticket; the others move. (c) A bump never holds the merge lock while it publishes | core (CI), executor-host (bump, lock) | 7, 8; the lock holds | 33 + 6 pipeline; up to 361 PR-hours of lock wait (02b upper bound) |
| 8 | **Gates start in report-only mode.** A new release, rights or privacy gate runs over every current game's live build and prints what it would refuse; it turns on only when that list is empty | core | 9, 12, part of 10 | ~40 (7.1 + 34) |
| 9 | **A red check opens the P0 itself.** The publish hook and hourly check file or reopen one ticket per game per failure signature with stills, and page the Executor; two reds in a row is P0 | core (hook), aiur (alert → ticket) | detection lag on 5, 6, 9, 10 | 34 h + 18 h + 1.25 h of lag |
| 10 | **Turn on the boot gate in games CI.** `og-local-ci.sh` already has it; it has never run. Boot each built game to a non-blank ready frame before merge | executor-host, open-games | blank or dead builds like 6 before merge | part of 6 |

Ranks 1, 2 and 3 together would have cut player-facing broken time from about 190 h to under 10 h (estimate), and Kevin would
not have been first to see any of the twelve.

## How this answers "broken games block bug fixes"

- **A broken core publish blocks a game fix:** yes, measured. 24 worker PRs sat merged and unpublished for 343 PR-game-hours on
  11-28/29. Rank 4's publisher pin removes that: game fixes keep shipping on the last publisher that worked.
- **A broken game blocks other games' fixes:** yes, through the bump (33 h on 11-19 → 11-21) and the shared merge lock. Rank 7.
- **A broken platform blocks all review:** yes; incidents 2, 9 and 11 stopped every play review. Ranks 1 and 2.
- **Fixes are found one at a time on prod:** seven for publishing, three for #1213, two attempts for the iPhone break. Ranks 4
  and 6 move that loop into CI, where one run shows every layer.

## Could not measure

- Start times for incidents 2 and 4, so their hours are lower bounds.
- Whether Blobs "could not restore save" came from the opaque frame (likely: the frame lost `allow-same-origin` in the same
  commit) or from the grant check that #1576 fixed. No commit names it.
- Which Dusk Helm PR caused incident 6.
- How many play-check failures are host load and how many are real. The check keeps no pass record before 11-23 and no
  per-run load-adjusted verdict before 11-27.
- Breakage as players other than Kevin saw it: there is no client crash or "Try again" telemetry in the data I read
  (core #1318 was to add it; not checked whether it is live).
- RestoreBound's state at 18:41Z: the API has a tested build, while 03 reports the 15:58 publish refused. Not reconciled.
- Per-publish play logs are nearly absent for 11-28/29 (2 and 10 files), so the build-failing hours stop at 11-27.
- CI cost of adding WebKit (not run; estimate only).

## Verification

Adversarial pass, 2026-11-29 19:20–19:50Z, read-only. Re-derived from `executor/auto-update.log`, `~/.local/state/ogm/qa/`
(44 hourly play logs, 180 per-publish play logs), `notes/02b-*.csv`, core `origin/main` source and git history, `docs/meta`,
and 4 GitHub calls (core tickets #1619 real-path check, #1629 iPhone incident record, PR #1625 frame allow fix, one search).
No builds, tests or browsers were run. Source line numbers are for `origin/main` (this checkout is on `research`, which has
none of those files).

| # | Finding | Verdict | What the raw data says |
|---|---|---|---|
| 1 | Play check green while Kevin's iPhone shows "Try again" | **corrected** | See below. The break is not fixed at 18:56Z, and for its first ~20 h the check was red, not green. |
| 2 | WebKit never runs before merge | **confirmed** | Code facts all hold. Saving for incidents 3 and 4 does not follow. |
| 3 | Deploy all-or-nothing, no rollback | **corrected** | Times hold; the 70 h saving double counts finding 1 and ignores database migrations. |
| 4 | Broken core publish path blocks every game fix | **corrected** | Blobs 26.6 h and Dusk Helm 28.4 h hold; Goblin Cellar is 18.7 h, not 26.0; zero-publish window is 18.6 h. |
| 5 | Failing builds go live | **corrected** | Counts hold (24 of 61, 9 of 42). "54 h broken" is a span; failing-live time is 24–31 h. Ticket lag is 1.9 h or 34 h depending on reading. |
| 6 | Core bump welds four games together | **confirmed** (small corrections) | Day medians hold. "About 1 h normally" is 0.6–1.9 h on good days; the 15-day median is 3.0 h. |
| 7 | Gates switched on with no dry run | **confirmed** | 7.1 h holds. RestoreBound reconciled: builds exist, the release step still fails at 18:41Z, so 34 h is a lower bound and still open. |
| 8 | Pre-merge boot gate never ran | **confirmed**, cause found | 0 of 725 logs. The gate looks for `gm` in the wrong folder. |
| 9 | Local proofs strip the host's rules | **confirmed** | 50.5 h for RestoreBound; guards #1292 and #1302 are merged and live. |

### 1. iPhone "Try again" (corrected)

Confirmed:
- PR #1475 (opaque frames) is merge 106ad9132, first live in `services on 69d29cccd` 2026-11-28T06:30:00Z (auto-update.log line 20713). Commit 5828d8d5d changes the frame sandbox to `opaque ? 'allow-scripts allow-pointer-lock' : ...` in `packages/host/src/frame.ts`.
- 12 hourly runs from 11-29 02:57Z to 17:13Z show every played game "ok" (the last two exit 1 for card images only).
- `gm qa play-check` launches Chromium and opens `/g/<id>?test=1&build=` (`packages/gm-cli/src/commands/qa/play-check.ts` lines 180 and 238). Kevin's three messages are at 02:24Z, 17:16Z and 17:23Z.

Corrections:
- **The break was not fixed at 18:56Z.** PR #1620 (CSP `'self'`) was the first half. PR #1625 (frame `allow` needs `*` so WebKit lets the sandboxed frame read gamepads; "Dusk Helm's PLAY did nothing and Blobs froze ... after #1620") merged 19:08Z. At 19:44Z the log's last deploy line is still `services on 450c34b9c` (18:56Z) and the last web deploy is 17:03Z, and #1625 changes the app's frame, so it needs a web deploy. 36.4 h is a lower bound; the incident is open, and Kevin has not confirmed any fix on his phone.
- **The start time is inferred.** Nobody opened a game on an iPhone between 11-28 06:30Z and 11-29 02:24Z (Kevin could not log in at 11-28 15:02Z). PR #1625 names a different origin for the opaque document: the games host's CSP sandbox from commit 11f64d89f (PR #1473, protect unpublished artifacts), live 03:35Z. So the start is 03:35Z or 06:30Z; not settled.
- **For the first 20 h the check was red and nobody acted.** Eight hourly runs in a row, 11-28 05:14Z → 11-29 01:33Z, end `exit=1`. Goblin Cellar shows "bridge error; the shell shows Try again" in all eight, on the same build, in Chromium, as the QA account (`game-play/56c7d2cd7c4d.log` … `cb2d4de43ed9.log`). It went green at 02:57Z only because a new build was published at 02:44Z. Kevin's 02:24Z report (Goblin Cellar "try again") was of something the check had been saying for 21 h. The false green covers 02:57Z → now, about 17 h, not 36 h.
- **The check also skipped Blobs and Dusk Helm on 11-28.** The runs at 07:49Z, 09:00Z and 10:48Z played only Goblin Cellar and RestoreBound (the script header: "2026-11-28 the check skipped Blobs and Dusk Helm", private family games).
- **The fix is mostly filed already.** Core #1619 (open, in progress, created 17:23Z) already asks for WebKit with an iPhone profile, owner, Player and family roles, after every deploy and publish, hourly, P0 on fail. New in this finding: the draft `/d/` route by name, 15-minute cadence, a pass record, tap paths for Goblin Cellar and RestoreBound.
- **The 130 h saving is overstated.** Incidents 1–4 (87 h) already got their own guards on 11-23/24: play check (#1272), CSP parity (#1292), frame check on every domain (#1302), cards check (#1312). What the WebKit owner check adds is incident 11 (36 h or more) and perhaps incident 5 (7 h). Realistic new saving: about 40 h per 15 days (estimate), and only if a red result is acted on, which the 20 red hours above show is not the case today.

### 2. WebKit in CI (confirmed)

- `.github/workflows/ci.yml` line 139 (`playwright install --with-deps chromium`, browser job) and line 159 (ops job): exact.
- `packages/gm-cli/test/qa-frame-check.browser.test.ts`: `launchWebkitIfInstalled` returns null on "Executable doesn't exist"; the loop does `if (!browser) continue;`. Exact.
- `services/games-host/playwright.config.ts` line 12 `devices['Desktop Chrome']`; `apps/web/playwright.config.ts` line 45 `{ ...devices['iPhone 13'], defaultBrowserType: undefined }`. Exact.
- Commit 5828d8d5d did change `services/games-host/test/browser/game-isolation.spec.ts` (17 lines).
- Not confirmed: that WebKit in CI catches incidents 3 and 4. Incident 3 was an inline script blocked by CSP (any engine); incident 4 was a prod env value (frame-ancestors missing the bare domain), which no CI run sees. The pre-merge saving is incident 11 only.
- Caveat: Playwright WebKit on Linux is not iOS Safari. It did reproduce both 11-29 causes (PR #1625 body: "in Playwright WebKit (iPhone 15 profile, prod, after #1620)"), so it is a fair stand-in here.

### 3. No rollback (corrected)

- Confirmed: #1473 live 03:35:42Z, #1511 live 10:43:30Z, 7 h 08 min. The three PRs merged 02:42Z, 04:55Z, 06:44Z (4.0 h apart) and went live over 5.2 h. `auto-update.sh` checks out main in place in `~/ogm-stack`, builds and restarts (lines 73–76); it has no previous release dir, no health gate, no rollback. The quotes in `docs/meta/2026-11-28/0500.md` lines 11–13 are exact.
- "Prod served no game for 7.1 h" is not exact: RestoreBound played "ok" at 09:00Z on a build published at 08:09Z, and Goblin Cellar stayed on "Try again" after #1511 until 11-29 02:44Z (about 23 h for that one game).
- Fix lead: the 16 fix PRs took 12–206 min from merge to services (median 39), not 15–85. Web halves took longer: the iPhone timeout fix (#1321) reached the web app 346 min after merge, #1267 195 min, #1329 114 min.
- The 70 h saving double counts: 27 h and 36.4 h are also in finding 1's 130 h. An automatic rollback needs a check that sees the break; for incident 11 that is finding 1's check, and for incident 2 the play check did not exist yet.
- Not mentioned: two database migrations shipped between the 02:19Z and 08:46Z deploys (`20261127152311_coming_soon.sql`, `20261128050146_publish_checks.sql`). Switching back to the previous release needs migrations the old code can run against. The fix is larger than "keep the previous dir".

### 4. Publish outage (corrected)

- Confirmed: #1470 live 08:46:37Z. Fix live times #1561 00:56Z, #1573 03:35Z, #1585 06:39Z, #1589 07:45Z, #1601/#1607 08:40Z, #1608 09:44Z. First fix merged 00:10Z, last 09:23Z. `og-publish.sh` line 16 runs `~/ogm-stack/packages/gm-cli/dist/index.js publish`, the newest core. Commit fdeaef0f4 adds `OGM_QA_GAME_BOOT: 'true'` to the publish test. Meta quotes exact.
- Build gaps from `02b-publishes.csv`: Blobs 26.6 h (07:11Z → 09:48Z), Dusk Helm 28.4 h (07:34Z → 12:01Z), **Goblin Cellar 18.7 h** (08:03Z → 02:44Z; the finding says 26.0), RestoreBound 19.8 h (08:09Z → 03:57Z). No build of any game for 18.6 h (08:09Z → 02:44Z), not 25–28 h.
- Waiting work: 23 non-bump PRs, 342 PR-game-hours (rows with merge → publish over 2 h). Matches "24 PRs, 343 h" within one row.
- Failed publishes: 153 `exit=1` lines in 34 logs since 11-28 08:00Z (finding: 156). 31 of them came after the game already had a new build (Goblin Cellar 14, RestoreBound 17): the build lands and the release step fails (`og-merge-1181.log` line 57: `"reason":"auto_publish_failed"`). They are retries, three per run.
- Goblin Cellar had a good build after the first fix alone, so "seven fixes one at a time" applies to Blobs and Dusk Helm, not to every game.

### 5. Failing builds go live (corrected)

- Confirmed: Dusk Helm 24 of 61 failed, Blobs 9 of 42. Nine failing Dusk Helm builds in a row 11-25 18:03Z → 11-26 03:11Z (green 04:57Z), six more 09:45Z → 14:37Z (green 15:25Z). `ops/bin/ogm-qa-review-hook` only appends an attention line. Games ticket #1021 (Dusk Helm Play never appears) created 11-25 19:54:31Z; PR #1029 merged 11:43Z, PR #1060 15:07Z.
- Small errors: Goblin Cellar has 2 failed plays of 42 and RestoreBound 1 of 32 (the finding says 0 and 0).
- "About 54 h broken" is the span 11-24 09:48Z → 11-26 15:25Z. Inside it the live build was green for 25.5 h (11-24 16:31Z → 11-25 18:03Z) and twice more. Time with a failing newest build: about 24 h in that span, 31 h with the 11-24 00:06Z → 07:00Z run (this file's own table says ~31). Use 24–31 h, not 54.
- "Ticket 34 h after the first red" counts from the 11-24 09:48Z cluster, which went green by itself. From the start of the run that the ticket describes (11-25 18:03Z) the lag is 1.9 h. Whether the two clusters are one bug is not shown.
- Missed inside this incident: the fix PR #1029 was opened 11-25 21:49Z and merged 11-26 11:43Z. 14 h of the outage was a P0 fix waiting between first PR and merge.
- Partly built since 11-28: PR #1470 makes a publish run `gm test` first (a local Chromium boot and input gate, `packages/gm-cli/src/commands/test/index.ts`). That is a pre-publish gate on a stand-in path, not promote-on-green against the prod shell, so the proposal still stands.

### 6. Core bump (confirmed)

- Day medians of core merge → games pin: 11-20 10.6 h, 11-21 13.2 h, worst #978 (touch controls) 33.4 h. Exact.
- Normal days are 0.6–1.9 h; over all 193 PRs the median is **3.0 h**. "About 1 h normally" is the best case.
- Bump PR #787: created 11-19 17:58Z, merged 11-21 04:24Z (34.4 h). Inbox has 9 "core bump PR #787 red" lines (lines 329–451), not 11; line 459 is the EROFS root cause as quoted. `auto-update.log` has 12 "bump script failed" and 11 "lockfile FAILED" (11-19: 7, 11-20: 9, 11-23: 5, 11-29: 1, one on 11-07).
- `og-merge.sh` still holds `.og-merge.lock` through its publishes (flock on line 6, publish loop before the last line), so part (c) of the fix is not built. The 103 h and 361 PR-hours are quoted from 02b and were not re-derived.

### 7. Gates with no dry run (confirmed)

- RestoreBound: every `og-publish restorebound` since 11-28 09Z exits 1 (35 lines), through 18:41Z on 11-29, while the API holds 20 new "tested" builds from 03:57Z on. A tested build is not a release. The refusal is still open, so 34 h is a lower bound. This reconciles the "not reconciled" note above.
- The 40 h saving overlaps finding 3 (the same 7.1 h).

### 8. Boot gate (confirmed, cause found)

- 0 of 725 `og-merge-*.log` and batch logs hold `== boot` or `check boot not vendored`; 289 hold build lines.
- Cause, read from source and not run: `og-local-ci.sh` line 47 tests `games/<game>/node_modules/.bin/gm`. Open-Games declares `@ogm/gm-cli` only in the root `package.json` (line 21); no game's `package.json` names it. pnpm links a bin only into the package that depends on it, so the test is false for every game and the line `continue`s without printing. `gm check boot` has existed in core since 11-13 (commit 9b067914a).
- Fix is one line: use the root `node_modules/.bin/gm` (or the `~/ogm-stack` gm that workers already use) and print when skipped.

### 9. Local proofs (confirmed)

- RestoreBound first build 11-21 04:12:38Z, fixed build 11-23 06:41:22Z: 50.5 h. Meta quotes exact. #1292 live 11-23 13:12Z, #1302 live 17:27Z.

### Savings do not add up

The nine "estSaving" lines sum to about 415 h; this file's own totals are about 190 h player-facing plus 100 h pipeline. Findings 1, 2, 3 and 9 claim the same incidents (2, 3, 4, 11). A fair non-overlapping total for work not yet built is about 40 h (real-path check, incident 11) + 24–31 h (promote on green) + 19–28 h and 342 PR-game-hours (publisher pin and canary) + about 40 h (bump per game) + 34 h or more (report-only gates), all estimates.

### Waits this lens missed

1. **The deploy loop sleeps 30 minutes.** `executor/auto-update.sh` ends each cycle with `sleep 1800`. Over 194 deploys since 11-15, deploy start → `services on` is a median 5.6 min (p90 21.8). Merge → services is a median 40.1 min (p90 90.9, 399 core PRs, `02b-core-prs.csv`). So about 34 of the 40 minutes is waiting for the next poll. Every core PR and every P0 fix pays it: #1625 merged 19:08:42Z and the loop first saw it at 19:37:16Z. A merge-triggered or 1-minute poll removes about half an hour from every core change's path to prod (estimate from the two medians).
2. **Web fixes wait far longer than service fixes.** Merge → web deployed: median 74 min, p90 219 min, max 20 h (172 PRs). P0 phone fixes waited 114–346 min for the web half (#1321, #1329, #1267). The hourly cap and quiet hours apply to P0 fixes too.
3. **A red check is ignored, and part of the red is false.** The check ended `exit=1` in all 9 runs from 11-27 20:24Z to 11-29 01:33Z. The cards check reported six broken covers on 11-28 05:14Z–09:00Z and again on 11-29 15:19Z and 17:13Z; PR #1623 says "covers were never broken" (the check read the wrong list). A check that is red for a day for a wrong reason trains everyone to skip it. Count false reds as well as false greens.
4. **The "hourly" play check is not hourly.** It runs only after a services deploy (`auto-update.sh` line 76). 44 runs in 7 days, median gap 2.1 h, gaps of 26.1 h (11-25 02:31Z), 13.7 h, 11.2 h and 11.0 h. A game that breaks from a publish, an env change or a certificate between deploys is not looked at.
5. **P0 fix PRs wait like any other PR.** Dusk Helm's Play fix: ticket 19:54Z, PR 21:49Z, merged 11:43Z next day (14 h). The publish fixes of 11-29 took 21–114 min from PR to merge, then 12–87 min to live, each.
6. **The second iPhone cause was found only after the first fix shipped.** #1620 then #1625, one prod loop each, the same serial pattern as the seven publish fixes. A WebKit run of the fix branch before merge would have shown both.
7. **Core fix → game pin is a median 3.0 h on all days**, before any bump failure. For a game bug whose fix is in core, that is added after the 40 min deploy.
8. **Verification went dark during the outage.** Per-publish play logs: 2 on 11-28 and 10 on 11-29, because the hook runs only on a successful publish. During the 18–28 h publish gap nothing checked the builds that were live.

### Could not verify

- Whether the iPhone break is fixed for Kevin now (no confirmation from him; #1625 not live at 19:44Z).
- Which of #1473 and #1475 made the game document opaque for the owner; the two fix PRs point at different commits.
- The 103 h lock-hold and 361 PR-hour figures (taken from 02b, not recomputed).
- Start of the frame-ancestors break (incident 4) and of incident 2.
- How many play-check failures are host load (the logs show load 12–97 on failing Dusk Helm plays, with no clear split).
- CI cost of WebKit (not run).
