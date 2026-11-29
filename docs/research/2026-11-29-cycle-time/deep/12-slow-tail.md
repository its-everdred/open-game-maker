# 12 Slow-tail forensics: the 25 slowest real tickets, 2026-11-15 → 11-29

Builds on [02-where-time-goes.md](../02-where-time-goes.md) and the ledger in `../data/`. 02 gave totals per state. This note takes the 25 slowest tickets one at a time and names the single longest wait, what it waited on, when someone noticed, and what would have caught it in 30 minutes.

Read-only. 25 GitHub REST calls (issue comments for the 25 tickets); everything else from the cached data.

## Short version

- The 25 slowest real tickets took **3,281 h** in total from clock start to merge (median 113 h). Their single longest waits add up to **1,990 h**.
- **None of the longest waits was an agent working.** 20 of 25 were a ticket sitting in a state nobody was watching; the other 5 (the Dusk Helm set) had no long wait at all and lost their time to churn.
- **8 of the 25 were never released to an agent** (no agent label, or `agent:queued` without `agent:todo`): 1,165 h, 59 % of the longest-wait hours. Once a worker started, the first PR came 0.2–1.2 h later. Two (core #566, core #624) merged 18 and 33 minutes after dispatch, having waited 283 h and 262 h.
- **3 of the 25 ended as documentation-only PRs** after 113–168 h (core #1050, core #566, games #892): the work had already been done elsewhere or could not be done by an agent.
- Nobody caught any of the 20 long waits within a day. The fastest catch was 23 h (core #803). Eight were caught only by Kevin's own request audit on 11-26.
- 7 of the 25 then waited another 14–25 h between merge and a published build (the 11-28/29 publish outage).

## Method

- Population: tickets in `data/ledger-core.csv` and `data/ledger-games.csv` whose first linked PR merged on or after 2026-11-15 (525 tickets).
- Clock start = the later of: filed, 2026-11-15T00:00Z, and the lift of a deliberate hold. For the researched Dusk Helm set (games #2–#44, held until Kevin's "start now" on 11-19) the clock starts at 11-19T11:00Z. Hours with `agent:parked` or a `hold:*` label are subtracted. This removes the core flake tickets parked 11-02 → 11-19 and the Dusk Helm hold.
- Ranked by adjusted hours to first merge (`12-scripts/rank.py`). Top 26 taken; one removed as held on purpose: core #1393 (review-intensity slider, 76 h), whose PR #1483 carried `hold-for-look` from 11-27T20:16Z to its merge.
- Per ticket: state segments from `notes/02-eff-states-*.csv` (issue events, fuller than the GraphQL timeline, which truncates busy tickets), PR events from the cached PR timelines, host merge runs from `notes/02b-og-merge-runs.csv` and `executor/host-steps.log`, and the ticket's comments (`gh api repos/.../issues/<n>/comments`, cached in `~/.cache/ogm-cycle-time/w12/gh/`).
- "Longest wait" = the longest single stretch in one waiting state before merge. Where the events show a clearer cause boundary than the label (a failed stills run, an upstream PR merging), the stretch is cut there and the source is named.

## The 25, slowest first

Hours are clock start → first merge. "Agent" = dispatch → first PR.

| # | ticket | what it is | total h | longest single wait | waited on | noticed | group |
|---|---|---|---|---|---|---|---|
| 1 | games #663 | Blobs back/settings buttons squashed | 266 | **218 h** no agent label, 11-17 17:34 → 11-26 19:11 | nobody: filed with only `needs-triage` | 11-26, Kevin's request audit (9 days) | A |
| 2 | games #711 | Blobs "GO" overflows the board | 245 | **197 h** no agent label, 11-18 14:35 → 11-26 19:11 | same | same | A |
| 3 | games #710 | Blobs versus opponent board floats | 236 | **197 h** no agent label, 11-18 14:35 → 11-26 19:11 | same | same | A |
| 4 | games #819 | Blobs tablet plaques stretched | 204 | **77 h** between a failed host stills run (11-20 15:10, 0 PNGs) and the next (11-23 20:10); 155 h in ci-wait in all | host stills + the Executor's look (visual gate) | 11-23 20:28 (3 days); again 11-26 21:57 | D |
| 5 | games #881 | Blobs plaque values too small | 182 | **124 h** no agent label, 11-21 17:40 → 11-26 21:16 | nobody | 11-26 request audit | A |
| 6 | core #1050 | SDK/verify gaps blocking Dusk Helm input | 168 | **136 h** parked by the 80-dispatch lifetime latch on the PC lane, 11-20 19:27 → 11-26 11:29 | nobody: latch parks silently; PC lane stood down 11-23 | 11-26 11:29 | B |
| 7 | core #1087 | Re-pin the aiur conversation package | 168 | **125 h** waiting for aiur PR #8049 to merge, 11-20 20:05 → 11-26 01:30; then 36.5 h in todo | another repo's PR; then dispatch | 11-26 01:51 (Executor "unblocked") | C |
| 8 | games #892 | Map maker round-trip proof | 128 | **127 h** `agent:queued`, never `agent:todo`, 11-21 23:34 → 11-27 06:47 | nobody released it | 11-27 ~06:47 | A |
| 9 | games #945 | Hide touch controls on title/loading | 116 | **64 h** in human-review with a draft PR and no media, 11-23 19:03 → 11-26 11:13 (then 24 h more) | nothing: Kevin's page showed "waiting for media" | 11-27 20:15 (Executor: "for a day") | E |
| 10 | core #566 | Agent workspace can't drive publish | 113 (283 real) | **107 h** in window, no agent label, 11-07 15:56 → 11-19 11:14 | nobody | 11-19 mass unpark | A |
| 11 | core #624 | gm qa gamepad journey step | 113 (262 real) | **107 h** in window, `needs-triage` only, 11-08 13:44 → 11-19 11:14 | nobody | 11-19 mass unpark | A |
| 12 | games #1006 | Dusk Helm fields-fight follow-ups | 113 | **28 h** todo, 11-24 15:06 → 11-25 19:12; then 60 h human-review on a draft PR that conflicted with main 9 times | Codex weekly quota (back 11-25 16:28Z); then main moving under a draft | 11-27 12:39 | F |
| 13 | core #1110 | Review card opens the agent chat | 111 | **70 h**, 11-21 05:19 → 11-24 05:29: PC worker's work never pushed ("lost"), latched at 80 dispatches 11-21 14:38, PC lane off 11-23; then 33 h human-review with a green PR | nobody | 11-24 05:29 | B |
| 14 | games #969 | Dusk journey to the cave (playable slice) | 113 | **31 h** rework waiting for a turn after Kevin's approval, 11-24 09:17 → 11-25 16:29 | Codex weekly quota | not noticed; cleared by the reset | F |
| 15 | core #1339 | gm sprite from-model command | 106 | **37 h** queued, waiting for the intake script chain to release it, 11-24 12:45 → 11-26 02:08; then 34 h todo; then 29 h human-review with no PR | a shell chain (`humble-finalize3` waiting on `exit=0 run-all`) | 11-28 19:38 for the no-PR review | G |
| 16 | core #1343 | FBX conversion fails (Blender numpy) | 106 | **70 h** todo, 11-24 14:30 → 11-27 11:59; then 31 h human-review with no PR | Codex quota to 11-25 16:28Z, then queue behind priority work (core 5/5) | 11-28 19:38 | F |
| 17 | games #27 | Dusk Helm victory flow | 103 | none over 6 h | churn: 10 conflicts, 8 lost workers, 17 no-op caps, 5 verdict rounds | — | J |
| 18 | core #803 | Pause menu redesign | 99 | **72 h** blocking question not on the page Kevin uses, 11-15 03:21 → 11-18 03:48 | Kevin, who could not see it | 11-16 02:19 (23 h): "Kevin never saw these mockups" | H |
| 19 | games #909 | Dusk Helm cave from its scene document | 94 | **89 h** `needs-triage` only, 11-22 16:52 → 11-26 10:06 | nobody; its epic (core #1191) had closed | 11-26 request audit | A |
| 20 | games #24 | Dusk Helm graveyard | 91 | none over 8 h | churn: 10 conflicts, 17 lost workers, 8 verdict rounds | — | J |
| 21 | games #18 | Dusk Helm quests, fog of war, map | 89 | none over 5 h | churn: 5 conflicts, 20 lost workers, 12 verdict rounds | — | J |
| 22 | games #30 | Dusk Helm title screen | 88 | none over 7 h | churn: 3 conflicts, 19 lost workers, 8 verdict rounds | — | J |
| 23 | core #819 | Builds panel "Needs review" group | 80 | **76.5 h** in `agent:error`, 11-16 03:45 → 11-19 08:17 | its blocker (core #823), which merged 11-16 05:01, 1.3 h in | 11-19 08:17 | I |
| 24 | games #8 | Dusk Helm town hub | 75 | none over 4 h | churn: 8 conflicts, 13 lost workers, 7 verdict rounds | — | J |
| 25 | games #1001 | Hivemind/Leartes assets beside SSI scenes | 74 | **37 h** queued behind the intake chain, 11-24 12:45 → 11-26 02:09; then 28 h human-review on a draft | same shell chain as #15 | — | G |

Runners-up (not in the 25): core #1336 sprite lineup fixes (73 h: 48 h todo, 21.6 h `agent:retrying`), games #1044 VFX bake-off (72 h: 48 h human-review), games #3 village foundation proof (70 h, churn), core #1349 Executor notify (70 h: 44 h todo, 22 h human-review).

## Root causes, with counts and hours

"Longest-wait h" sums the single longest wait of each ticket in the group. "Ticket h" is their whole clock.

| group | root cause | tickets | longest-wait h | ticket h |
|---|---|---|---|---|
| A | Never released to an agent (no label, `needs-triage` only, or queued without todo) | 8 | 1,165 | 1,377 |
| J | Churn with no long wait: merge conflicts on shared files, lost workers, review rounds on a changing spec | 5 | — | 446 |
| B | Stranded on a lane that stopped (PC) behind a silent dispatch latch | 2 | 206 | 279 |
| F | Provider quota outage, then queue | 3 | 129 | 332 |
| C | Waiting on a PR in another repo, then not resumed | 1 | 125 | 168 |
| D | Visual gate: host stills failed and were not retried | 1 | 77 | 204 |
| I | Left in `agent:error` after its blocker cleared | 1 | 76.5 | 80 |
| G | Released by a shell chain instead of a dependency | 2 | 75 | 180 |
| H | Blocking question that never reached Kevin's page | 1 | 72 | 99 |
| E | Human-review with nothing to review | 1 | 64 | 116 |
| | **total** | **25** | **1,990** | **3,281** |

### A. Never released to an agent: 8 tickets, 1,165 h

- games #663, #711, #710, #881 are four of the 18 Blobs visual follow-ups (games #629–#711) filed 11-17 → 11-21 from Kevin's screenshots. Each got `needs-triage` and nothing else.
- `executor/host-steps.sh` line 194 auto-queues follow-ups, but only those carrying **both** `needs-triage` and `agent:parked`. A ticket with `needs-triage` alone matches nothing. The rule was written for worker-filed follow-ups (docs/meta/2026-11-14/2310.md) and these were filed another way.
- games #909 (cave from its scene document) sat `needs-triage` for 89 h while its epic, core #1191, closed as done. games #892 (map maker proof) had `agent:queued` for 127 h and never `agent:todo`; CLAUDE.md already warns that a queued ticket never dispatches without `--todo`.
- core #566 and #624 were filed 11-07/08 and first labelled 11-19 11:14.
- Caught by: Kevin's request audit of 11-26 (`docs/meta/2026-11-26-request-audit/report.md` lines 141, 197, 321–324, 396), which proposed `scripts/meta/triage-age.py`. That script does not exist today (`ls scripts/meta/`), and `host-pipeline-health.sh` has no triage check.
- What they cost once released, dispatch → first PR: games #663 0.9 h, #881 0.4 h, #909 1.2 h, #892 0.3 h, core #566 0.25 h, core #624 0.45 h. For games #711 and #710 the dispatch label is missing from the events; workpad created → first PR was 0.2 h for each.
- 30-minute catch: any open ticket in a watched repo with no dispatchable or decided state for 30 min raises one alert naming it; `needs-triage` alone and `queued` without `todo` both count.

### J. Churn with no long wait: 5 Dusk Helm tickets, 446 h

games #27, #24, #18, #30, #8. No stretch over 8 h, yet 75–103 h each after the hold lifted. Before merge their comments record:

| ticket | "conflicts with main" notices | lost-worker releases | no-op caps | Kevin verdicts |
|---|---|---|---|---|
| #27 victory | 10 | 8 | 17 | 5 |
| #24 graveyard | 10 | 17 | 0 | 8 |
| #18 quests/map | 5 | 20 | 2 | 12 |
| #30 title | 3 | 19 | 6 | 8 |
| #8 town hub | 8 | 13 | 0 | 7 |
| total | 36 | 77 | 25 | 40 |

- **Conflicts.** Every Dusk Helm PR edits the same files. Of 138 Dusk Helm worker PRs merged in the window, at least 67 touch `games/dusk-helm/src/main.ts`, 53 `assets.lock.json`, 46 `src/game.ts`, 37 `src/scenes/World.ts` (cached PR file lists hold only the first 20 files, so these are lower bounds). games #27's worker lists exactly those four as its conflict (comment 11-22 11:19). Each sibling merge made the others conflict; each conflict needed a worker turn ("no free agent slot for 30", host-steps.log line 2033), then a new merge attempt. Host log: 42 single merges ended `exit=4` (conflict) and 24 batch entries ended "conflicts with an earlier PR of this batch".
- **Lost workers.** 77 "Released orphaned in-progress claim: no live worker or workspace lease owned this ticket" notices on five tickets in four days. On games #27 on 11-20, three in a row: in progress 09:37 → released 10:40 → next turn 12:00 → released 12:28 → next 15:29. That is roughly 1–1.5 h lost per release (estimate from this one sequence), so 77 releases is on the order of 80–115 h. Cause not traced: daemon logs before 11-26 are gone.
- **Red merges that were not the PR's fault.** 11-19: every Dusk Helm PR failed `ogm/boundary` because the commit service did not know the game (Executor comment on games #24, 11-19 20:58). 11-20: frozen install failed because branches still carried a game main had removed (games #24, 11-20 02:21). 11-21 07:16: the merge of PR #751 failed on a GitHub actor-budget hold (host-steps.log line 1920). 11-23 01:02: PR #846 "aiur is not running" (line 2138). 11-23 08:55: the 12-PR batch that merged 1.
- **Serial merges.** 11-22/23: og-merge runs of 107, 123, 55 and 84 min each (PRs #772, #773, #757, #751), one at a time, each publishing before the next started.
- **Spec changes mid-flight.** 11-19 21:12: "stop; regenerate every mock against the real kit", voiding every round so far. 11-20 19:52 on #27: "render as a mock first". 02 already counts this (cause 13).
- games #27: Kevin's last approval 11-22 12:52 → merged 11-23 18:07, 29 h of merge path alone.
- 30-minute catch: no stage alarm fires here, because no stage is long. What catches it is a count: more than 2 conflict notices or 2 lost-worker releases on one ticket in a day.

### B. Stranded on the PC lane behind a silent latch: 2 tickets, 206 h

- core #1050 was filed 11-20 12:08 to the PC daemon (`pc:todo`). At 19:27 it was "Automatically parked as `needs-triage` after 80/80 lifetime dispatches. No open pull requests were found." 80 dispatches in 7.3 h with no in-progress label and no PR. It then sat until 11-26 11:29. The PC lane was stood down on 11-23.
- When core #1050 finally ran (11-27 10:48), the worker's plan was "Trace the three reported gaps to merged main commits and existing tests": the fixes (d4b6f210, e960503f, ba94…) were already on main. PR #1468 is documentation. 168 h for a ticket that was already done.
- core #1110: PC worker's first attempt "was never pushed and is lost" (workpad 11-24 07:38); latched at 80 dispatches 11-21 14:38; rebuilt on the NUC 11-24 07:13 in 28 min, CI green 08:12, then 33 h in human-review before merge.
- 30-minute catch: the latch raises an alert (it only comments today); a ticket whose lane's daemon is stopped shows as "no daemon claims this label".

### F. Provider quota: 3 tickets, 129 h

- Codex was over its weekly window until 11-25 16:28Z (docs/meta/2026-11-24/2340.md line 21). games #969 had Kevin's approval at 11-24 09:16 and took its next turn at 11-25 16:29. games #819's rework sat the same 27 h (host-steps.log line 2573: `all_limited ["codex","claude"]`).
- core #1343: 26 h of its 70 h todo fall in the outage; the other 43.5 h (to 11-27 11:59) were behind other core work with the fleet at 5/5 (docs/meta/2026-11-27/0800.md). Decline reasons are not recorded before 11-26 19:00Z, so the split is an estimate.

### C. Waiting on another repo: core #1087, 125 h + 36.5 h

- The ticket was "re-pin to the aiur #8049 merge", filed 11-20 before that PR merged. It merged 11-26 ~01:30; the Executor wrote "unblocked" at 01:51. The ticket then sat in todo until 11-27 17:21 although it held the dedicated voice slot. It also still carried `pc:todo` from the stopped PC lane (request audit line 269).
- First PR 1.6 h after dispatch. PR #1480 was then merged by an auto-merge sweep before Kevin's review, and four changes he asked for were redone in PR #1492.

### D. Visual gate: games #819, 77 h (155 h in ci-wait)

- PR #821 was ready 11-20 00:11. The host merge ran 11-20 12:27 and failed. The gate then needed host stills of the exact head and the Executor's `judged:` key.
- Stills runs for this ticket: 11-20 13:40 exit 1, 15:10 exit 1 (0 PNGs), **next 11-23 20:10**; then 11-26 10:29, 10:49, 11:02 exit 1, **next 11-27 23:37** (no images), success 11-28 01:17 (host-steps.log lines 1822–1839, 2392, 2848–2870, 3322–3370). A failed capture is not retried on a timer.
- 11-24 12:09 the worker reported the stills matched the target. Nothing merged it; the next batch that took it was 11-26 08:59 (45 h), where it had gone red.
- games #710, #711, #881, #663 and #969 lost a further 5–23 h each to the same gate after their triage (see their ci-wait stretches); games #881's stills failed three times because its branch vendored an older core whose SDK could not boot in the app frame (Executor comment 11-28 14:52).

### I, H, G, E: one or two tickets each

- **I, core #819 (76.5 h).** Paused 11-16 02:51 "until #823 (its native blocker) closes". Core #823 merged 11-16 05:01. The ticket hit the no-op cap, went to `agent:error` at 03:45 and stayed there until 11-19 08:17. Then 0.6 h of work and a PR.
- **H, core #803 (72 h).** The mock question was raised 11-15 03:21. On 11-16 02:19 the Executor wrote "Kevin never saw these mockups (the Command was never surfaced)" and made a one-off pick page. The card reached the review page he uses at 11-18 03:48 and he picked "C" about 1.5 h later. The PR then sat 14.6 h in ci-wait with no green run (first green 11-19 02:30; cause not traced).
- **G, core #1339 and games #1001 (37 h each).** Both were to be released by a host shell chain after pack intake (`humble-finalize3` waiting on `exit=0 run-all`; docs/meta/2026-11-24/1840.md line 19, 2026-11-25/0640.md line 16). Both labels flipped at 11-26 02:08–02:09.
- **E, games #945 (64 h + 24 h).** The worker opened a draft PR 3.2 h after dispatch and went to human-review with no media. Kevin's page showed "waiting for media". The Executor's note of 11-27 20:15 names it. Merged 11-28 10:59; published 11-29 12:01.
- The same "review with nothing to review" pattern is the second-longest wait on four more of the 25: core #1339 (29 h, no PR at all until the Executor said "commit, push and open the PR"), core #1343 (31 h, same), core #1110 (33 h, green PR), games #1006 (60 h, draft PR in conflict). With #945 that is **241 h on 5 tickets**.

## After the merge

Seven of the 25 merged on 11-28 and then waited for a published build: games #945 25.0 h, #819 22.8 h, #710 22.8 h, #969 16.7 h, #711 14.5 h, #663 14.4 h (and games #996, a runner-up, 22.8 h). This is the 11-28/29 publish outage already measured in `notes/02b-host-steps.md`. For Kevin, games #663 was 280 h from filing to a build he could open, of which 218 h was the triage gap and 14 h the outage.

## Who noticed, and how late

| caught by | tickets | delay |
|---|---|---|
| Kevin's own request audit, 11-26 | games #663, #711, #710, #881, #909 (+ core #1087's stale label) | 4–9 days |
| A mass relabel (11-19 unpark; 11-26/27 queue sweeps) | core #566, #624, #1050, games #892, core #1110 | 3–12 days |
| The Executor reading the ticket | games #945 (4 days), games #819 (3 days), core #803 (23 h), core #1339/#1343 (29–31 h in review) | 1–4 days |
| An outside event (quota reset, upstream merge, script finishing) | games #969, #1006, core #1343, core #1087, core #1339, games #1001, core #819 | 1–5 days |
| An alert | none | — |

No ticket in the 25 was caught by an automatic check. 02 found the alerts that do exist (`merged_pr_reconciliation_failed`, `noop_turns_bounded`, `human_review_without_pr`) go unanswered; for these tickets most of the waits had no alert at all.

## Proposals

Ordered by hours in this sample. "Saving" is against these 25 tickets over two weeks unless marked per week; all savings are estimates.

1. **Stage-age alarm in aiur.** Every ticket has an effective state and a time limit for it: no agent label 30 min; queued without todo 30 min; todo with free capacity and no open blocker 30 min; human-review with no ready PR or no media 30 min; `agent:error` 30 min; ci-wait with no run in flight 60 min. Over the limit raises one alert naming the ticket, the state and its age, and repeats daily. This one check would have fired within 30 min on 20 of the 25 (all but group J). Layer: aiur. Saving: up to 1,990 h here; if each alert is handled in an hour, about 1,000 ticket-h a week at this fortnight's rate.
2. **Close the triage hole today.** Change `host-steps.sh` line 194 to match `needs-triage` with or without `agent:parked`, on both repos, and to `--todo` in the same step; add the missing `scripts/meta/triage-age.py` to the hourly pass. Layer: executor-host now, aiur (item 1) to replace it. Saving: 1,165 h here.
3. **"Still needed?" before dispatch of an old ticket.** A ticket older than 48 h gets a 5-minute check against main before a full turn: is the gap already fixed, is the linked epic closed. Core #1050, core #566 and games #892 ended as documentation PRs. Layer: aiur (it already posts an "Overlap review" at dispatch). Saving: 3 tickets, 409 h of calendar time, a few agent hours.
4. **Dusk Helm hot files.** Split what every PR edits: scenes and scenarios register themselves from their own files instead of `src/main.ts` and `src/game.ts`; `assets.lock.json` becomes one entry per file or gets a union merge driver in `gm`. Then have the host merge main into a conflicting PR branch itself when the merge is clean after a lock-file regeneration, with no worker turn. Layer: open-games (the game's layout) and core (gm lock-file tooling, host merge). Saving: 36 conflict notices on five tickets; at a worker turn plus a merge attempt each (~2 h, estimate), about 70 h here and the same order every week Dusk Helm is active.
5. **Lost workers.** 91 lost-worker releases on these 25 tickets (77 on the Dusk Helm five). Count them per day per daemon, alert at 3 in an hour, and resume the same thread instead of dropping to todo. Layer: aiur. Saving: about 1–1.5 h per release (estimate from one traced sequence), 90–135 h here.
6. **Review only when there is something to review.** A ticket may enter human-review only with a ready PR (or pushed branch) and media; otherwise it goes straight back with the reason, and the worker opens the PR first. After a green PR and a recorded approval, merge. Layer: aiur (state rule) and core (the media check). Saving: 241 h on 5 of the 25.
7. **Stills that cannot stall a PR.** Retry a failed stills capture with backoff (3 tries in the first hour), and give the visual gate a 2 h limit after which the PR merges if its checks are green and the worker's own look passed. Better: workers take their own stills (`gm look shell`), so no host step is in the path. Layer: executor-host now; core for worker stills. Saving: 155 h on games #819, plus 5–23 h on five more.
8. **Blocker cleared → resume.** When a native blocker closes, or a named PR in another repo merges, the waiting ticket returns to todo at once, even from `agent:error` or a pause. Cross-repo blockers need a field (`blocked_by: aiur-team/aiur#8049`). Layer: aiur. Saving: core #819 75 h, core #1087 36.5 h.
9. **No silent latch, no orphan lanes.** The lifetime-dispatch latch must alert and say why it dispatched 80 times with no work. Stopping a daemon must list the tickets only it can claim. Layer: aiur. Saving: 206 h on 2 tickets.
10. **Release by dependency, not by shell chain.** A ticket that waits for a host job is `blocked_by` a ticket for that job. Layer: core/executor-host. Saving: 75 h on 2 tickets.
11. **Quota fallback.** When one provider is limited, rework and todo turns move to the other backend automatically; alert at 80 % of the window with the reset time. Layer: aiur. Saving: 85 h here (games #969, #1006, 26 h of core #1343).
12. **Blocking questions.** A blocking Command with no card on Kevin's page after 30 min alerts; the worker ships its recommendation meanwhile (already the rule since 11-15). Layer: core (review page/in-app review) and aiur. Saving: 72 h on core #803.

## What I could not measure

- Why dispatch of core todo tickets waited between 11-25 16:28Z and 11-27 12:00Z: decline reasons exist only from 11-26 19:00Z, and I did not read the daemon logs for those hours.
- The cause of the 77 lost-worker releases on the Dusk Helm set (daemon logs before 11-26 are gone) and the true cost per release (one sequence traced).
- Why the PC daemon dispatched core #1050 and #1110 80 times each; the PC's logs were not read.
- Time from Kevin's ask to filing for these tickets: only games #969 and #1001 carry a clock time (7 and 5 min).
- Whether Kevin would have wanted the four Blobs visual tickets run earlier: his 11-24 order put Blobs last. They are counted as dropped, as his own audit classed them, not as held.
- Conflict counts by file are lower bounds (cached PR file lists stop at 20 files).
- Comments were read to the first 100 per ticket; none of the 25 had more.
- core #803's 14.6 h in ci-wait with no green run, and core #1336's 21.6 h in `agent:retrying`, were not traced.

## Verification

Adversarial check of the 13 findings, 2026-11-29 ~19:40Z. Read-only; 0 GitHub API calls (cached comments in `~/.cache/ogm-cycle-time/w12/gh/`, the ledger CSVs, `notes/02-eff-states-*.csv`, `executor/host-steps.log`, `executor/host-steps.sh`, the executor wake logs, aiur source at `origin/main` in `~/github/aiur`, one `aiur-main status`). `data/` has no README; the CSV headers were read instead.

**The main correction.** The report says nothing watches these states and proposes a new aiur stage-age alarm. Most of that alarm already exists in aiur and was running for the whole window. It did not shorten any of these waits. The gap is that the findings only wake the Executor and nothing acts on them.

- `src/lib/aiur/executor_sweep/triage_backlog.ex` (added 2026-10-17, aiur #4788) prints `TRIAGE needs-triage >1h N (oldest #id age)` in `aiur status` and raises a `stale_needs_triage` Executor wake. Today the games daemon prints `TRIAGE needs-triage >1h 19 (oldest #629 302h)`; the core wake log says "19 open ticket(s) have needed triage for over an hour (oldest #861, 279h)" (2026-11-29T08:57Z).
- The same sweep (`executor_sweep_checks.ex`, since 2026-10-16) already raises: `invalid_state_labels` (a ticket with 0 agent labels; 292 wakes on games since 11-26), `unanswered_blocking_decision` (fires at 18 min), `conflicting_waiting_pr`, `unreviewed_pr`, `error_ticket_open_pr`, `parked_ticket_closed_blocker`, a stale ci-wait finding (CI decided, over 2 h), and the `human_review_without_pr` alert (`ci_lifecycle/pr_less_review.ex`, since 10-23).
- The wake logs hold 9,643 (games) and 8,459 (core) wakes since 11-26/27; the cursor has acknowledged none past id 34027. No hourly log in `docs/meta/` from 11-10 to 11-29 quotes the TRIAGE line (grep).
- So for findings 1, 2, 5, 10 and 12 the durable fix is an automatic action per finding (queue, return to the worker, resume), or a far smaller set of wakes, not one more alert. Wakes from before 11-26 are rotated away, so whether each one fired for each ticket at the time is unverifiable; the code was in every build of the window.

| # | finding | verdict | correction |
|---|---|---|---|
| 1 | Never released to an agent | corrected | Hours hold (1,166 h re-derived). An aiur check existed and was ignored; after release the four Blobs tickets still took 40–58 h to merge, not "under 2 h". |
| 2 | No stage-age alarm | corrected | Alarms exist for most of the listed states; "caught by an alert: none" is true, "no alert exists" is not. |
| 3 | Dusk Helm conflicts | corrected | 28 automatic conflict notices on 27 heads for the five tickets, not 36 (the 36 includes worker and workpad mentions). Other counts hold. |
| 4 | Lost workers | corrected | 89 on the 25 (91 includes core #1393, which the report excluded). 66 of the 77 fall on 11-20/21 and match a recorded aiur defect fixed 11-20/22. |
| 5 | Human-review with nothing to review | corrected | 153 h on 3 tickets fits the cause; core #1110 (33 h) and games #1006 (60 h) are other causes. |
| 6 | Latch and stopped PC lane | corrected | Core #1050's 136 h is 53 h latched + 83 h `agent:queued` without todo. The latch does emit an event, marked "no Executor action is needed". |
| 7 | Old tickets end as documentation | corrected | Three docs-only PRs confirmed. The 409 h are the same hours as findings 1 and 6; the check itself saves about 1 agent-hour. |
| 8 | Visual gate | corrected | 155 h in ci-wait confirmed. The 77 h is the gap between captures, not one idle stretch (longest single ci-wait 41.8 h). A failed capture is already retried once. |
| 9 | Provider quota | corrected | Waits confirmed. The proposed fallback already exists and failed: both backends were limited. |
| 10 | Blocker cleared, not resumed | corrected | Core #823 merged 11-16T06:21Z, not 05:01Z: 73.9 h idle after the blocker cleared. Core #1087's wait was mostly a `pc:todo` label on the stopped lane, not the aiur PR. |
| 11 | Released by a shell chain | confirmed | 37.4 h each, both citations say what is claimed. |
| 12 | Blocking question never reached Kevin's page | corrected | 23 h unseen, then 49.5 h with a one-off pick page he did not use. The "untraced" ci-wait was 15 CI attempts. |
| 13 | Merged work waited for a publish | confirmed | Six values re-derived from the ledger, 116.2 h. Report text says "seven"; six are in the 25. |

### 1. Never released to an agent: corrected

- Re-derived: games #663 back/settings buttons 217.6 h (11-17T17:34 → 11-26T19:11), #711 GO overflow 196.6 h, #710 versus board 196.6 h, #892 map maker proof 127.2 h queued, #909 cave from scene document 89.2 h; core #566 publish from workspace and #624 gamepad journey step 107.2 h each in window. With games #881 plaque values (124 h, label events missing from the cached timeline, not re-derived) the sum is 1,166 h. Dispatch → first PR values match the ledger.
- `host-steps.sh` line 194 is as quoted. The same block hardcodes `--add-label game:blobs` (line 202) and runs for the games repo only, so the "now" fix as written would label Dusk Helm tickets as Blobs and would not touch core #566/#624.
- Root cause is not "nothing watches": aiur's TRIAGE line and wake were live (above). The wait is an ignored finding plus an undecided question. Kevin's 11-26 audit asked him "queue them, one ticket, or close?" and noted Blobs sits under "everything else" in his 11-24 order (`report.md`, question 2). 19 `needs-triage` tickets are still open on games now, oldest games #629 at 302 h.
- "Each ticket drops to under 2 h" is wrong for the Blobs four. Released 11-26T19:11Z, they merged 11-28T11:00Z → 11-29T07:36Z: 40–58 h more, with 27.6–33.3 h each in ci-wait (visual gate and the 11-28 batch trouble). Fixing triage alone leaves them at about two days.
- Smaller: core #566 and #624 merged 31 and 53 min after dispatch (17 and 27 min after their PR opened), not 18 and 33. Both then sat 5.2 h in `agent:queued` before `agent:todo` on 11-19, and games #663/#710/#711 sat 2.1 h the same way on 11-26: the queued-without-todo gap repeated inside the fix.

### 2. No stage-age alarm: corrected

- Sum of the 20 longest waits re-derived: 1,989.5 h. Fastest catch 23.0 h (core #803 pause menu, 11-15T03:21 → 11-16T02:19). Both hold.
- Several of the "single waits" are spans across more than one state or cause: games #819 tablet plaques (77 h, see 8), core #1050 SDK verify gaps (136 h, see 6), core #1110 review card chat (70 h), core #1087 re-pin (125 h, see 10), core #803 (72 h, see 12).
- The fix as written is largely built. Missing limits: `agent:queued` without `agent:todo` (an OGM label aiur does not know), `agent:error` with no open PR, todo with free capacity. Saving of "about 1,000 ticket-h a week" depends on action, and the record of 17,000 unacknowledged wakes says alerts alone give close to zero.

### 3. Dusk Helm conflicts: corrected

- Automatic notices ("GitHub reports PR … `mergeable: CONFLICTING`", written by aiur, which also moves the ticket to rework): games #27 victory 8, #24 graveyard 7, #8 town hub 7, #18 quests 4, #30 title 2 = 28 on 27 distinct heads. Games #1006 fields fight: 9, confirmed.
- `host-steps.log`: 42 `exit=4` merges, 24 "conflicts with an earlier PR of this batch" across 11 batch logs, lines 2032–2048 as described: all confirmed. The 42 include non-Dusk-Helm PRs (#428, #787, #792).
- File counts re-derived from the cached PR lists (135 worker PRs by my filter): `main.ts` 66, `assets.lock.json` 53, `game.ts` 45, `World.ts` 37. Missed hot files: `docs/dusk-helm/decisions.json` 37 and `decisions.md` 25 (the decision inventory every worker must update), `CREDITS.md` 23. The fix should cover these too.
- `assets.lock.json` on main is one 646 KB, 21,324-line file and the games repo has no `.gitattributes`, so no merge driver exists: the fix is not built.
- Saving at the report's 2 h per conflict is about 56 h, not 70. The 2 h figure was not measured.

### 4. Lost workers: corrected

- Counts re-derived from the cached comments: 20 + 19 + 17 + 13 + 8 = 77 on the five Dusk Helm tickets; 89 on the 25.
- By day for the five: 11-19 8, 11-20 49, 11-21 18, 11-22 2, none after. The report says the cause was not traced. `docs/meta/2026-11-20/1250.md` line 13 records it: the games daemon "sat pinned" at aiur's own `actor_budget` (3,000 calls/h), "which also blocked orphan-claim release"; the stall-5 and stall-6 builds were swapped in that day (same file lines 24, 28; `2000.md` line 7), and aiur #8066 "Defer orphan releases whose label check is budget-held" merged 11-22.
- So most of this is one two-day aiur incident that is already fixed, not a steady weekly cost. The proposed counter is still useful; the 90–135 h saving should not be projected forward. Hours per release remain an estimate from one sequence.

### 5. Human-review with nothing to review: corrected

- Fits the cause: games #945 hide touch controls, 64.2 h + 4.5 h + 23.9 h in human-review on a draft with no media (93.9 h in all); core #1339 sprite from-model 10.7 h + 18.3 h and core #1343 FBX conversion 31.2 h with no PR. About 153 h on three tickets.
- Does not fit: core #1110 review card chat had a green, ready PR for 33.1 h. That is "review not done", and aiur's `unreviewed_pr` finding covers it. Games #1006 fields fight spent 59.8 h in human-review across more than five segments, cut by 9 conflict reworks and a Kevin verdict (11-27T03:28Z, "doesn't let me play from here"): a review loop on a conflicting draft, not an empty review.
- "Nothing sends it back" is partly out of date. A rule already returned games #945 on 11-26T18:28Z ("your round reached Kevin's review without media"); the worker went back to human-review at 20:20Z, still without media, and sat 23.9 h more. `host-pipeline-health.sh` line 31 has a WAITING-MEDIA check. The fix has to refuse the hand-off each time, not send one note.

### 6. Latch and stopped PC lane: corrected

- Latch comments on core #1050 SDK verify gaps (11-20T19:27Z) and core #1110 (11-21T14:38Z) are exact.
- Core #1050's 136.0 h splits: 52.7 h latched as `needs-triage` (to 11-23T00:11Z), then 83.3 h in `agent:queued` without `agent:todo` after a relabel (`notes/02-eff-states-core.csv`). The second part belongs to finding 1. Core #1110: 33.5 h latched, then 29.3 h queued without todo.
- "Parks with only a comment" is not exact: `dispatcher/budget_trip.ex` lines 204–216 emit `…attention.error-lifetime_latch` with `needs_attention: false`, severity info, "no Executor action is needed". The fix is to flip that event to needs-attention.
- Why the PC daemon dispatched 80 times without a claim: unverifiable here (PC logs).

### 7. Old tickets end as documentation: corrected

- Confirmed from the cached PR file lists: core PR #1468 touches a README and a skill file, core PR #982 `docs/ops/runbook.md` only, games PR #1096 one proof document.
- The 409 h is the wait from findings 1 and 6, counted again. A "still needed?" check removes one worker turn per ticket (0.25–0.45 h here) and false open work; it does not shorten the calendar. aiur's dispatch-time overlap review does not compare against merged work, so the check is not built.

### 8. Visual gate: corrected

- `host-steps.log` lines 1822–1839, 2392, 2848–2870, 3322–3370 and 3402 exist and read as claimed. Games #819 tablet plaques: 154.9 h in ci-wait before merge.
- The 77 h (11-20T15:10 → 11-23T20:10) is the gap between two captures. In it the ticket changed state several times; the longest single ci-wait is 41.8 h (11-22T02:34 → 11-23T20:24), and 27.0 h of its rework wait is the quota outage (finding 9).
- "Failed stills are not retried" is half right. `host-steps.sh` (the `fail:$k` branch above line 193) retries once and marks the key done on the second failure: 11-20 13:40 and 15:10, 11-26 10:49 and 11:02. A newer "(no images; retry)" path appears at line 3323. Three tries in an hour would likely fail the same way; the causes found were deterministic (an orphan preview holding the port for three days, a branch vendoring an older core). The 2 h gate limit is the part that removes the wait.
- The other tickets are understated: ci-wait before merge was games #710 33.3 h, #663 31.4 h, #881 29.0 h, #711 27.6 h, #969 15.4 h (136 h, against "about 60 h"). How much of that is the gate and how much the 11-28 batch trouble was not split.

### 9. Provider quota: corrected

- `docs/meta/2026-11-24/2340.md` line 21 and `host-steps.log` line 2573 say what is claimed; the three waits match the state files (games #969 dusk journey 31.2 h rework, games #1006 28.1 h todo, core #1343 69.5 h todo).
- The fix "move turns to the other backend" is already how aiur behaves and is why the log reads `all_limited ["codex","claude"]` (9 such lines) and `all_backends_usage_limited` (line 2571). Both providers were exhausted. The 80 % warning is already an audit rule in CLAUDE.md. What would remove this wait is more capacity or pacing (a third login, a weekly budget per lane), which the finding does not propose.

### 10. Blocker cleared, not resumed: corrected

- Core #819 Builds panel: `agent:error` 11-16T03:45 → 11-19T08:17, 76.5 h, confirmed. Its blocker core #823 (review in the app) merged 2026-11-16T06:21:32Z in `data/ledger-core.csv`; the 05:01:48Z in the finding is not in the ledger. Idle after the blocker cleared: 73.9 h. The ticket was never paused: the "paused until #823" note at 02:51Z was a comment, the worker took four more no-op turns and the no-op cap put it in error. aiur's `parked_ticket_closed_blocker` finding covers parked tickets only.
- Core #1087 re-pin conversation package: its only label in the cached timeline from filing is `pc:todo`, on the lane stopped 11-23. On 11-24T23:23Z the Executor wrote "don't wait on [aiur #8049]", so at least the last 26 h before that PR merged were not a dependency wait. The 36.5 h in todo is confirmed, cause not measured. A cross-repo blocker field would not have dispatched a ticket no daemon could claim.

### 11. Released by a shell chain: confirmed

Both tickets `agent:queued` 11-24T12:45 → 11-26T02:08/02:09 (37.4 h); `docs/meta/2026-11-24/1840.md` line 19 and `2026-11-25/0640.md` line 16 read as claimed. Part of the 37 h is real intake time, as the finding says.

### 12. Blocking question never reached Kevin's page: corrected

- Decision `dec_57238ffbc8c7c848` on core #803 pause menu: 74.74 h, blocking, confirmed; card on the review page 11-18T03:48Z.
- The 72 h has two parts. 23.0 h nobody saw the Command. At 11-16T02:19Z the Executor published a one-off pick page; Kevin did not pick for another 49.5 h, until the card was on the page he uses. An alert at 30 min would have cut only the first part (aiur's `unanswered_blocking_decision` already fires at 18 min). The second part is "more than one place to answer".
- The ticket also sat in `agent:todo` the whole time after an orphan release at 03:24Z: the worker shipped nothing meanwhile.
- The 14.6 h in ci-wait the report could not trace: the ledger shows `ci_attempts` 15 between PR open (11-18T07:14Z) and first green (11-19T02:30Z), with a `browser tests` failure comment at 11-19T05:16Z. That is the core CI flake, about 19 h on this ticket.

### 13. Merged work waited for a publish: confirmed

Re-derived from `data/ledger-games.csv`: 25.0, 22.8, 22.8, 16.7, 14.5, 14.4 h = 116.2 h; `notes/02b-host-steps.md` line 94 describes the outage. Nothing new beyond the first audit.

### Waits this lens missed

1. **The Blobs four after release.** 40–58 h from release to merge, 121 h of ci-wait on four small visual fixes (see 1 and 8). The triage gap hid a second slow stage behind it.
2. **Churn tickets: ci-wait is as big as conflicts.** For the five Dusk Helm tickets the state files give 129 h waiting for or in rework, 115 h agent work, 108 h ci-wait, 54 h human-review. The report costs conflicts (about 56 h) and lost workers but not the 108 h of ci-wait in many short pieces (serial merges, stills gate), nor the 40 verdict rounds.
3. **No-op turn caps.** 25 on the five Dusk Helm tickets (17 on games #27 victory), four in 20 minutes on games #1006 fields fight (11-25T19:29–19:49Z), four on core #819 before it went to error. Counted in a table, never costed or given a fix.
4. **Queued → todo delay inside a release.** 5.2 h on core #566/#624 (11-19) and 2.1 h on games #663/#710/#711 (11-26): the mass relabels added `agent:queued` first and `--todo` hours later.
5. **Core CI retries.** Core #803 needed 15 CI attempts over 19 h; core #1339 sprite from-model failed `browser tests` on its first run (11-28T21:40Z). Not in any of the 13 findings.
6. **Tickets that never merged are outside the sample.** The ranking takes only tickets with a merged PR. Open tickets such as games #31 merchants (36 rounds, 540 h) and the 19 + 19 `needs-triage` tickets open today are slower than most of the 25.
7. **Two places to answer.** One-off pick pages beside the review page cost core #803 49.5 h after the question was "surfaced".
8. **More shared files.** `decisions.json`, `decisions.md` and `CREDITS.md` are touched by 23–37 Dusk Helm PRs each and are not in the conflict fix.

### Not checked

- Games #881's label history (missing from the cached timeline) and its 124 h.
- Findings on games #909, #892 beyond their state segments; the `pc:todo` lane dates on the PC.
- Hours per conflict and per lost worker (both still estimates).
- Whether the aiur sweep wakes fired for each ticket before 11-26 (wake logs rotated).
