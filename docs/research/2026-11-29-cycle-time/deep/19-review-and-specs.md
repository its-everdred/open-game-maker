# 19 Review, rework and spec quality

Read-only pass, 2026-11-29 ~19:00–19:30Z. Builds on [02-where-time-goes.md](../02-where-time-goes.md) (causes 5 and 13) and [03-games-progress.md](../03-games-progress.md) (review loop table, 24-verdict sample). Nothing here repeats those measurements; it explains what the rounds are made of.

Units: **ticket-h** = hours summed over tickets. Times are UTC. Estimates are marked.

## Short version

1. **A "rework round" is mostly not a send-back.** In the 48 h the daemon logs cover, 52 % of games rework labels and 86 % of core's were the daemon's own bookkeeping, CI failures or wake-ups. The ledger's "median 6 rework labels per shipped Blobs ticket" overstates review rounds by about 2×.
2. **Of Kevin's 163 negative verdicts, about 70 % could have been stopped before they reached him.** 24 % told him nothing about the work (no image, not playable, already approved, duplicate). 30 % were ticket-writing errors (wrong target, wrong phase, his own reference or earlier answer missing, style or design skills not loaded). 15 % were clear asks built wrong with no self-check. Only 28 % were what review is for: taste and look fidelity.
3. **Asks are filed in 25–35 seconds, and that is the problem.** Both of today's spec errors were filed under a minute after Kevin spoke, with the Executor's own reading written into the ticket as if it were his. "Tap for sound" cost 93 minutes to learn it was on the wrong screen; the worker's real work was 8 minutes.
4. **The fast path is one third work.** A fast games ticket (filed → merged ≤ 8 h, 86 tickets) takes a median 2.1 h from dispatch to merge with 0.78 h of agent activity. The rest is the draft PR waiting for host stills and an Executor look (median 0.88 h, mean 1.43 h), then the merge batch.
5. **The Executor, not Kevin, is the reviewer that tickets wait on.** In 3.8 days the Executor wrote 241 review comments on games tickets against Kevin's 56 verdicts. Pre-merge stays in human-review got longer this week: games median 9 → 23 min (p90 134 → 367 min), core 8 → 47 min.
6. **Verdict → worker got slower.** Kevin's pick → first worker action: median 13 min on 11-20..11-25, 62 min on 11-26..11-29.

## Method and sources

| What | Source | Coverage |
|---|---|---|
| Kevin's verdicts | `~/.local/state/ogm/review/picks-live/picks/*.json` (499 picks, 226 with a note) | 11-18 05:24 → 11-29 18:43 |
| Per-ticket second-level timelines | aiur ticket event logs, `~/.config/aiur/{940a3884be/open-games,e110d74831/open-game-maker}/ticket-events/*.events.log`: label changes, pushes, every agent shell command, agent progress lines | games from 11-07, core from 11-02 |
| What wrote each rework label | `ticket_transition … to="rework" … writer=` in `~/.aiur/logs/*/log/aiur.log` | 11-27 19:42 → 11-29 19:13 only (432 transitions) |
| Executor and relay comments | GitHub issue comments since 11-26 for both repos (17 API calls, 1,718 comments), bucketed by opening words | 11-26 → 11-29 |
| Host stills | `executor/host-steps.log` (`stills #N <head>` lines, 637 runs) | 11-14 → 11-29 |
| Review loop stages | `scripts/meta/review-loop-metric.py --hours 336/72 --rows --no-gh`, pointed at a missing transcript so it writes nothing | 14 d and 72 h |
| Stage clocks | `data/ledger-*.csv` from the first audit | 11-15 → 11-29 |
| Kevin's ask times | the Executor session transcript, two asks only | today |

Scripts are in [19-scripts/](19-scripts/) (`parse.py` builds the event cache; `a1`–`a7` are the measurements). The hand classification of all 226 noted verdicts is in `19-scripts/kevin-verdicts-classified.json` (one class per verdict, my judgment).

GitHub API calls used: 22.

## 1. What a "rework" really is

`a2.py`, 11-27 19:42 → 11-29 19:13, successful writes only:

| What wrote the rework label | games (n=229) | core (n=200) | Is it a send-back? |
|---|---|---|---|
| Executor `rework` command, cause not matched to Kevin or stills (decide.sh, look rejections, nudges, conflicts) | 86 (38 %) | 17 (8 %) | mixed, see §2 |
| Executor relaying a Kevin verdict (pick within 15 min before) | 22 (10 %) | 0 matched (core picks carry no ticket number) | yes |
| Executor host-steps: stills delivered or "already judged" | 22 (10 %) | 0 | no: a wake-up |
| `lifecycle_fence` in-progress → rework (turn ended without a handoff) | 33 (14 %) | 86 (43 %) | no |
| `ci_lifecycle` (CI failed while in ci-wait or human-review) | 20 (9 %) | 74 (37 %) | no: CI |
| the worker itself (`agent_tool`) | 13 (6 %) | 1 | no |
| `startup_claim_reconciler` (daemon restart) | 7 (3 %) | 9 (4 %) | no |
| write failed | 21 (9 %) | 9 (4 %) | lost |

- On core, **80 % of rework labels are the daemon's own**: a turn that ended, or red CI. Core has almost no review send-backs; its "rounds" are CI rounds (see the CI notes, 14).
- On games, at most 48 % are someone sending work back.
- The label carries no reason, so nothing can count rounds by cause without this log archaeology. The same label means "Kevin said no", "CI is red", "your screenshots are ready" and "the daemon restarted".

## 2. What the Executor sends workers (11-26 → 11-29)

313 Executor comments in 3.8 days (241 games, 72 core), bucketed by opening words (`19-scripts/executor-comments-classified.json`, one keyword-assigned class per comment; the keyword pass was run inline and is not saved as a script):

| Purpose | n | games / core | Example |
|---|---|---|---|
| "PR merged and published. Post the review round for Kevin now" | 50 | 50 / 0 | OG #1025 merchant netcode 11-26 00:12; OG #1183 goblin head 11-29 18:59 |
| Kevin verdict or direction relayed by hand | 46 | 35 / 11 | OG #994 item library 11-27 16:40 |
| Host stills delivered: "open each PNG yourself and compare" | 43 | 43 / 0 | OG #1052 combat arena 11-26 15:35 |
| "Your round reached Kevin's review without media" | 24 | 18 / 6 | 22 of them in one sweep, 11-26 18:16–23:21 |
| Executor look: objective defect, or the stills don't show the feature | 20 | 16 / 4 | OG #31 merchants: "stills show the title and Pause menu, not the merchant"; OG #1027 hero in field: "stills only show the loading screen"; OG #4 and OG #1005 Footsoldier fight: "class-select camp, not the fight" |
| Close | 15 | 12 / 3 | |
| Merge conflict or red CI | 8 | 7 / 1 | |
| Executor correcting its own earlier instruction or ticket | 7 | 4 / 3 | core #1402 "PR #1465 was NOT merged… my earlier comment was wrong"; core #1578 glass rim; OG #1182 "mis-scoped (my error)" |
| "Already judged / already merged" no-op wake | 5 | 5 / 0 | |
| Worker stopped in review with a draft and no ask | 5 | 5 / 0 | OG #1062, #1063 |
| Other (new scope, unblock notes, answers, host faults) | 90 | 46 / 44 | |

What this shows:

- **50 post-merge nudges** (13 a day) each start a worker turn on merged work, only to make a card. 27 of them were followed by worker activity within an hour. The card for Kevin therefore arrives one worker turn after publish, instead of with it.
- **At least 9 of the 20 look rejections were about the evidence, not the code**: host stills captured the title, loading or class-select screen because nothing booted the scenario. The host gained `SCENARIO=` only on 11-27 21:13 (Executor comments on OG #4, #1027, #980, #969).
- **Host capture faults were sent to workers as rework** and later retracted: OG #979 and OG #830 "ignore the host-steps rework about bridge-error stills… that was a host capture fault" (11-28 14:49–14:51).
- **The no-op limit fired 186 times** in 3.8 days (123 games, 63 core) on 68 tickets: OG #26 final boss ×38, OG #657 solo character ×19, OG #1107 arena effects ×18, core #1408 ×13, core #1340 ×12.

## 3. Kevin's verdicts: why each send-back happened

All 226 noted picks read and classified by hand (`a5.py`). 163 ask for something; 63 are approvals or picks with a small add-on.

| Class | n | share | Where it should have been caught | Examples (ticket, Kevin's words) |
|---|---|---|---|---|
| MEDIA: round not reviewable (no image, not playable, wrong format, unclear what to judge) | 25 | 15 % | card gate | OG #14 "no image attached"; OG #833 "i don't understand what i'm looking at"; OG #1052 "it doesn't let me start from this moment"; PR-look OG #1005 "should be a play link not github", then "play buttons still take me to the starting screen… please actually QA" |
| TASTE: new direction from Kevin | 25 | 15 % | nowhere: this is review | OG #11 paladin as an upgrade variant; core #1202 "shirtless male instead" |
| EXEC: clear ask, built wrong, not self-checked | 24 | 15 % | worker self-check | core #1578 glass buttons "solid single border with no light gradients"; OG #1044 "none of these have the person making an attack animation"; OG #25 "player doesn't touch box"; OG #24 "fences aren't connected" |
| LOOK: not matching the reference yet | 22 | 13 % | partly a measured gate | core #1010 rocks (4 rounds), core #1011 market stall (7 send-backs), core #1282 hero swing |
| SKILL: style rules, pack assets or design skills not loaded | 14 | 9 % | intake / routing | OG #8 "the agent did not upload any pack assets… this should be enforced by process"; OG #16 "UI is too plain, use web design skills"; OG #41 "mocks should match the graphics style and isometric angle" |
| CONTEXT: his own reference, earlier answer, or approved sibling work not carried | 14 | 9 % | intake | OG #30 "i already sent the image i want"; OG #31 "we created a UI skin, but agents don't know to use it"; OG #16 "we already landed on liquid spheres"; OG #1027 "stop using these low poly sprites" |
| DUP: review not needed or repeated | 14 | 9 % | card gate | OG #980 "i already approved these twice"; core #1282 "approved this several times"; OG #1056 "this didn't require review"; OG #657 "if this was a bug fix it didn't need my review"; OG #1008 "duplicate… it changed my choice and shipped" |
| SPEC: wrong phase or order | 12 | 7 % | intake | OG #831 "finish mock design before reviewing in engine"; core #1120 "should have waited behind the pixel art sprites" |
| SPEC: wrong target, wrong deliverable, or never asked | 9 | 6 % | intake | OG #1182 "i said only the OGM title"; OG #1183 "no i meant delete the numbers from the hud entirely"; OG #698 (PR-look 704) "i never asked for this change so find the root reason this was filed"; core #1028 "i asked for 3D → 2D render pipeline" |
| STOP | 4 | 2 % | | |

Grouped by where the fix lives:

| Group | n | share of 163 |
|---|---|---|
| Card told Kevin nothing about the work (MEDIA + DUP) | 39 | 24 % |
| Ticket-writing errors (both SPEC classes + CONTEXT + SKILL) | 49 | 30 % |
| Worker did not check its own output (EXEC) | 24 | 15 % |
| Real review (TASTE + LOOK + STOP) | 51 | 31 % |

By period:

| Period | negative verdicts | biggest classes |
|---|---|---|
| 11-18 → 11-22 | 105 | TASTE 20, LOOK 17, SPEC 16, EXEC 16, SKILL 14 |
| 11-23 → 11-25 | 22 | MEDIA 8, LOOK 5, CONTEXT 4 |
| 11-26 → 11-29 | 36 | **DUP 9, MEDIA 9**, EXEC 6, CONTEXT 4, SPEC 4, TASTE 4 |

The mix has shifted. The spec-phase and style-rule errors of the first week fell after the standing rules (03 predicted this). This week **half of Kevin's negative verdicts (18 of 36) were about cards that should not have reached him as they were**: duplicates and unreviewable rounds.

First-pass yield: 124 tickets carry Kevin picks (377 picks). His first verdict was approving on 78 (63 %). Send-backs per ticket: none on 53, one on 37, two or three on 23, four or more on 11 (OG #16 HUD 8, core #1011 market stall 7, OG #40 forests 6, OG #8 camp 5, OG #836 logo 5, OG #30 title 5, core #1202 hero bodies 5).

Cost per send-back: the loop median is 283 min over 14 days (`rlm-336`: 288 verdicts, 155 closed loops; S5 work 158 min, the rest waiting). So each avoidable send-back costs about 4.7 h of elapsed ticket time (estimate; the distribution is very wide, p90 ≈ 25 h in 03).

## 4. The loop stages now

`review-loop-metric.py`, read-only:

| Stage | 14 d median | 72 h median | 72 h worst |
|---|---|---|---|
| S1 round raised → card on the page | 45 min | 18 min | 186 min |
| S2 card → Kevin's pick | 11 min | 77 min | 82 min |
| S3 pick → relayed | 6 min | 2 min | 155 min |
| S5 worker's work | 158 min | 6 min (n=3) | 1,992 min |
| S6 new round → page | 7 min | 14 min | 18 min |
| Loop | 283 min | 85 min (only 3 closed) | 2,006 min |

In the last 72 h, 38 verdicts closed only 3 loops; 7 change requests have no new round yet (OG #1134 blob faces 1,543 min, OG #1044 VFX bake-off 1,039 min "worker hasn't got it", OG #1094 CPU opponent 963 min, OG #1125 963 min, OG #1008 camp 959 min "worker hasn't got it").

My own measure of verdict → worker (`a3.py`: pick time → next agent action in the ticket's event log, verdicts with a note or a change):

| Period | verdicts | pick → rework label, median / p90 | pick → first worker action, median / p90 | no worker action in 48 h |
|---|---|---|---|---|
| 11-18 → 11-20 (hand relay) | 25 | 25 / 365 min | 5 / 244 min | 0 |
| 11-20 → 11-26 (60 s relay agent) | 132 | 10 / 554 min | 13 / 169 min | 11 |
| 11-26 → 11-29 | 34 | 31 / 312 min | **62 / 307 min** | 6 |

Rework label → next worker action, all causes, 11-15 → 11-29 (`a1.py`):

| Repo | n | median | p75 | p90 | over 30 min | total |
|---|---|---|---|---|---|---|
| games | 1,221 | 0.8 min | 8.1 min | 63.8 min | 15 % | 789 ticket-h |
| core | 326 | 0.4 min | 2.3 min | 15.7 min | 7 % | 122 ticket-h |

The median wake is under a minute, so delivery works when the worker's session is alive. The tail is the cost: one rework in seven on games waits over half an hour.

Rework delivery also fails outright. `host-steps.log` records 28 "rework failed… the reason could not be queued" (`dispatch_failed` 11, `max_concurrent_agents_reached` 10, `unavailable` 7) and about 80 "no worker turn started" (`no_running_agent` 23, `timeout` 16, stale tracker state 24, all providers limited 9). OG #1182 "Tap for sound" hit it twice in a row (17:54 and 18:08, delivered 18:16).

Pre-merge stays in human-review (`a7.py`, label → next label, before the ticket's first merge):

| Repo, period | stays | median | p90 | total |
|---|---|---|---|---|
| games 11-15 → 11-25 | 1,089 | 9 min | 134 min | 1,613 ticket-h |
| games 11-26 → 11-29 | 301 | 23 min | 367 min | 684 ticket-h |
| core 11-15 → 11-25 | 40 | 8 min | 685 min | 148 ticket-h |
| core 11-26 → 11-29 | 63 | 47 min | 1,119 min | 358 ticket-h |

Most stays end with the worker being re-dispatched (games 179 of 301, median 59 min), which is the Executor or host-steps answering. Kevin is not in that path for 86 % of fast tickets (72 of 86 fast games tickets have no Kevin pick at all).

## 5. Inside the fast path

Tickets filed in the window, dispatched and merged (`a4.py`):

| | games fast (≤ 8 h, n=86) | games slow (n=36) | core fast (n=126) | core slow (n=75) |
|---|---|---|---|---|
| dispatch → merge, median | 2.13 h | 14.8 h | 1.72 h | 11.5 h |
| agent active time, median (gaps under 5 min between actions) | 0.78 h | 1.73 h | 0.84 h | 2.04 h |
| active share of dispatch → merge | 33 % | 9 % | 51 % | 30 % |
| dispatched → PR opened | 0.45 h | 0.92 h | 1.02 h | 2.31 h |
| PR opened → marked ready | **0.88 h** (mean 1.43, p90 4.5) | 8.4 h | 0.01 h | 0.04 h |
| ready → green | 0.44 h | 4.6 h | 0.47 h | 1.34 h |
| human-review entries | 2 (p90 7) | 6 (p90 18) | 0 | 0 |
| turns (in-progress labels) | 2 (mean 3.3) | 6 | 2 | 3 |
| host stills runs | 1 (p90 3) | 1 (p90 9) | – | – |
| tickets with any Kevin pick | 14 of 86 | 17 of 36 | 9 of 126 | 11 of 75 |

- On games, the gap between "PR opened" and "ready" is the visual gate: the worker asks for host stills, waits, looks, and the Executor judges. It is the largest single stage of the fast path and has nothing to do with Kevin. 86 fast tickets × mean 1.43 h = 123 ticket-h in two weeks.
- Host stills (`a3.py`): 637 runs on 482 heads of 154 tickets. Last push → first stills run: median 17 min, p75 44, p90 111, total 331 ticket-h. 98 heads were captured two or more times (max 6). OG #1027 hero in the field needed stills on 22 heads, OG #16 HUD 20, OG #4 16.
- Games first dispatch → first command: median 3.5 min before 11-26, 6.5 min since (p90 25 min); core 0.8–0.9 min. Games workspaces take minutes to become usable. (Measured here only because it shows in every timeline below; cause not traced.)

## 6. Three timelines from today

### "Tap for sound" (OG #1182, then core #1626): wrong screen, 93 minutes to find out

| Time | Event | Source |
|---|---|---|
| 17:15:37 | Kevin: `Add "Tap for sound" pulsing on title screen centered.` | Executor transcript |
| 17:16:02 | Ticket filed, 25 s later: "Blobs title: centred pulsing 'Tap for sound'… Blobs title screen only." Labels: `game:blobs`, `priority:1`. No `role:ui`. | issue body |
| 17:16:11 | Executor tells Kevin "I filed it for the Blobs title screen only". Kevin's next message (17:16:13) is about another bug; the reading is never confirmed. | transcript |
| 17:16:30 | in-progress label | ticket events |
| 17:22:24 | first worker command (5.9 min after the label) | ticket events |
| 17:27:49 | branch pushed (5 min of work); suite and build done 17:30:32 | ticket events |
| 17:30 → 18:16 | "Waiting for host shell evidence". The host-steps lane had been dead since 14:30 (meta log 1815). Stills ran 17:54 and 18:08 but the rework "could not be queued"; delivered 18:16. | ticket events, host-steps.log 3764–3772 |
| 18:17:59 | Executor judges "ship" from the stills | comment |
| 18:27 | card on Kevin's page | review-publish-log |
| 18:43:22 | Kevin: "no i said only the OGM title… it's clear the 'always use Claude design + UI design skills for UI/UX request' didn't work, this looks bad, hard to read and extremely plain" | pick `dec_2e5509c250a35962` |
| 18:48:38 | closed as mis-scoped; refiled as core #1626 with `role:ui`; its worker starts 18:51 | comment, ticket events |

Ask → "wrong" verdict: 88 min. Worker's useful work: about 8 min. Waiting for stills and an Executor look: 48 min. Two defects in one ticket: the target screen was the Executor's guess, and the worker read `gm-ui-hud`, `gm-prototype`, `gm-verify` but no design skill.

### Glass buttons (core #1578): 6 hours for "a surprisingly simple task"

| Time | Event |
|---|---|
| 03:20:48 | Kevin sends five reference screenshots: "replicate these as closely as possible. use new iOS official glass style guides" |
| 03:21:22 | Filed 34 s later with `phase:mock model:low`. The body's "What the references show" section is the Executor's reading of the images, including "a darker inner edge at the bottom", which was wrong. |
| 03:27:45 | Worker blocked: the image-mock broker refuses Kevin's screenshots (not pack refs). Three no-op turn limits (03:33, 03:38, 03:43). |
| 04:17:43 | Executor: build it in code instead. **50 min idle.** |
| 04:59 | PR #1586 ready. CI fails once on `workspace`, reruns; green 05:55 (56 min). |
| 05:55:19 | PR merges with "Closes #1578": the ticket closes with no card. Reopened 06:17. |
| 06:44 | Kevin: Needs changes. "solid single border with no light gradients… fix the buttons and the root cause… our agents aren't capable of visual parsing" |
| 06:50 | Executor: "the first round ran on Codex at low effort because I filed it with model:low. That was my mistake." |
| 07:02 | Executor correction: "my ticket text and my 06:50 instructions were wrong about the rim… The image always wins over ticket text." |
| 07:44 | Rework handed off (57 min of work). CI red at 08:13; two fixes; green 09:17. PR #1603 merged 09:20, ticket closed 09:20:56. |

Ask → first card: 3 h 23 min, of which about 20 min was building. No pick for a second round is on record after 09:20, although Kevin ticked Re-review (not verified whether a card went up under another key).

### Goblin head icon (OG #1183): the same day's good case

Ask 17:36:31 → filed 17:36:56 (with the exact file and line, `scene.ts:179`, and `role:ui`) → first command 17:44:56 → work done and pushed 17:52:45 (8 min) → review handoff 18:17:59 → Kevin "Looks good" 18:20 → merged and published by 18:59. Ask → live: about 83 min, with 8 min of building. Even here Kevin's approval note carried a second ask ("remove the hud icons for floor #, goblin count, coins"), the worker changed the HUD, and his next verdict was "no i meant delete the numbers from the hud entirely": one more round from restating his words wrongly.

## 7. Unasked work

`host-steps.log` shows **97 follow-up tickets auto-filed** from worker suggestions in the window ("queued follow-up #N (…); close it if unwanted"), 38 % of the 256 games tickets filed. 80 merged, 13 are open; together they carry 212 rework labels. 18 ever had a Kevin pick. One of them, OG #698 "Hide host Pause on Blobs menu screens" (filed by host-steps 11-18 11:20), is the change Kevin rejected on 11-28 with "i never asked for this change so find the root reason this was filed". I can't tell from the logs how many of the other 96 he wanted.

## 8. Skills on UI tickets

`a6.py` lists which `skills/<name>/*.md` files each worker opened with a shell command.

- Across 599 tickets with commands: `gm-verify` 219, `gm-ui-hud` 71, `gm-design-loop` 46, `impeccable` 7, `ce-frontend-design` 2.
- UI-looking tickets (title mentions UI, HUD, button, menu, screen, title, logo, icon…) first worked since 11-22: games 21, of which 7 opened any design or UI skill; core 39, of which 7.
- Caveat: aiur can inline mapped skills in the first prompt, which this method does not see. Treat it as a floor. The direction matches Kevin's verdicts on OG #16, OG #15, OG #31 and OG #1182.

The fix made today (commit `9cf0da4d0`, "UI/UX tickets carry role:ui") still depends on the filer adding a label. OG #1182 was filed without it 90 minutes before that commit, and OG #1183, which has it, opened no design skill either.

## 9. Proposals, with estimated savings

Savings are estimates from the counts above at 4.7 h per avoided round (14-day loop median). They overlap; don't add them.

| # | Fix | Layer | What it removes | Estimated saving |
|---|---|---|---|---|
| 1 | **Ask intake: restate before dispatch.** Every creator ask gets a three-line restatement (target screen or object, what changes, what "done" looks like) with Kevin's words quoted verbatim and kept apart from the Executor's reading. File at once, but as `agent:queued`; dispatch when Kevin confirms or after a short timer if the target is unambiguous (one screen matches). When more than one target matches ("title screen": OGM app, Blobs, Dusk Helm, Goblin Cellar), ask one tap-choice question first. | core (gm intake command + ticket template), aiur (hold-until-confirmed state) | SPEC wrong target and wrong deliverable (9 verdicts), part of CONTEXT (14) | About 23 send-backs in 11 days ≈ 15 a week ≈ 70 ticket-h a week; per affected ticket one round, 4.7 h. Today: 88 min on "Tap for sound", one HUD round on the goblin icon. |
| 2 | **Acceptance checks in the ticket, checked by the worker against Kevin's words.** The "Done" list becomes numbered checks the worker must answer one by one in the handoff, each with the still or play link that proves it. For reference-matching work the reference image outranks ticket text, and the worker writes its own feature list from the image (the core #1578 lesson). | core (ticket template, `gm-verify` step, handoff gate) | EXEC (24) and part of LOOK (22) | About 12–15 send-backs in 11 days ≈ 8–10 a week ≈ 40–45 ticket-h a week (estimate: half of EXEC plus a few LOOK). |
| 3 | **Automatic skill routing at filing.** aiur classifies the ticket text when it is created (UI, visual, setting, audio) and sets the role labels and mapped skills itself; a UI ticket with no design skill mapped does not dispatch. Record the skills actually injected in the ticket's event log so it can be audited. | aiur (classifier + dispatch gate), core (label → skill map) | SKILL (14) and the UI half of CONTEXT ("we created a UI skin, but agents don't know to use it") | About 18 send-backs in 11 days ≈ 11 a week ≈ 50 ticket-h a week. |
| 4 | **Card gate: no card reaches Kevin unless it is reviewable and new.** Before a card is published: it has media or a play link that boots into the scene (checked by fetching it), animations loop, it differs from the last round he judged (image hash or head), the question was not already answered (same Command or decision key), and the ticket is marked creator-facing (bug fixes and engineering work never card). | core (review publish step, `gm check`), aiur (Command dedupe) | MEDIA (25) + DUP (14) = 39 verdicts; 18 of the last 36 | About 25–30 wasted looks a week by Kevin, and the loops behind them (≈ 115–140 ticket-h a week at 4.7 h). Also the 24 "reached Kevin without media" bounces. |
| 5 | **Small-change fast lane for games.** For a change under a size limit with green game tests and a passing `gm verify` on the worker's own scenario capture: mark ready, merge and publish without host stills or an Executor look, and card the play link at publish. Kevin's verdict reworks it afterwards (his 11-27 rule: reviews never block). | open-games (CI rules), executor-host (host-steps), aiur (lane label) | the 0.88 h median (1.43 h mean) draft wait on fast games tickets, and the host-steps single point of failure (3.75 h dead today) | About 1 h per small games ticket; 86 fast tickets in two weeks ≈ 40–60 ticket-h a week. Takes the fast path from ≈ 2.1 h to ≈ 1.1 h dispatch → merge. |
| 6 | **Preview links instead of host stills.** Each pushed head gets a private preview build with a scenario link (`?build=…&scenario=…`). The worker captures its own stills from that link, the Executor and Kevin open the same link. Host stills remain only as a fallback. | core (preview builds, scenario links), open-games (each game declares scenarios) | push → stills wait (median 17 min, p90 111 min, 331 ticket-h), the 98 repeat captures, the look rejections where stills showed the wrong screen (≥ 9 of 20), "should be a play link not github" | About 17 min median and one worker turn per round; ≈ 160 ticket-h a week at the two-week rate (estimate, upper bound: some waits overlap other causes). |
| 7 | **Cards come from the publish, not from a worker turn.** When a creator-facing PR publishes, the pipeline builds the card from the PR's evidence block (what changed, play link, limitations, decisions) and posts it. Drop the "Post the review round for Kevin now" nudge. | core (publish hook), executor-host (og-publish) | 50 nudges in 3.8 days (13 a day), each a worker turn on merged work; card delay of one turn after publish | About 90 worker turns a week; the card arrives at publish instead of minutes to hours later. |
| 8 | **Verdicts go straight into the worker's thread.** A pick is delivered as a message to the ticket's live or resumed session by aiur itself (the in-app review path), with a receipt; the rework label is set by the same act. Retry until the receipt exists; alert at 5 min. | aiur (Command answer → thread delivery + receipt) | pick → worker action median 62 min this week (13 min last week); 28 "reason could not be queued", ~80 "no worker turn started"; 6 of 34 verdicts with no worker action in 48 h | About 50 min per verdict at the median; ≈ 60 verdicts a week ≈ 50 ticket-h a week, more in the tail. |
| 9 | **Give the rework label a reason.** aiur records a cause on every transition to rework (creator verdict, Executor review, CI red, conflict, evidence ready, turn ended, restart) and exposes rounds by cause per ticket. "Evidence ready" and "turn ended" stop using the rework state. | aiur | the 2× overcount of rounds; no way to see first-pass yield | No hours directly. It makes fixes 1–4 measurable every hour instead of by log archaeology. |
| 10 | **Follow-ups need an owner's yes.** Worker-suggested follow-ups are filed as `agent:queued` with a one-line card for Kevin (or batched into a daily list), not dispatched automatically. | executor-host (host-steps), core (decision inventory) | unasked changes such as OG #698; some share of 97 auto-filed tickets | Unknown: the logs don't say how many were wanted. At least one full ticket plus Kevin's rejection round. |

## 10. What I could not measure

- **Kevin's ask time.** Only the two asks I looked up in the transcript have one. Ask → filed was 25 s and 34 s there; the other tickets are unmeasured.
- **Whether the worker looked at its own stills.** Image views are not shell commands, so the event logs don't show them. The EXEC class is my reading of Kevin's notes, not a measured skip.
- **Skills injected in the prompt.** Only skills opened by a shell command are visible (§8 caveat).
- **Rework cause before 11-27 19:42.** Daemon logs with the `writer=` field survive for 48 h only. The split in §1 may not hold for the earlier weeks.
- **Executor comments before 11-26.** I fetched comments from 11-26 on to stay inside the API budget.
- **Core Kevin picks by ticket.** 122 of 499 picks carry ticket 0 (`pr-look-*`, `pack-*` keys), so core's verdict → worker times are thin, and the PR-look cards of 11-27/28 are missing from the per-ticket counts.
- **Whether core #1578 got its second review.** No pick is on record after the rework merged.
- **Which auto-filed follow-ups Kevin wanted.**
- **The 4.7 h per round** is a median over a very skewed distribution; totals built on it are rough.
- The verdict classes are one reader's judgment. A second reader would move some items between EXEC, LOOK and SKILL; the MEDIA and DUP classes are the least ambiguous.

## Verification

Adversarial read-only check, 2026-11-29 ~20:00Z, by a second reader. I re-ran `a1`–`a4` and `a7` from the cache (all reproduce; counts drift up by 1–6 because the logs grew) and checked the cited log lines, ticket events, transcript times, host scripts and worker prompts. My scripts are in `~/.cache/ogm-cycle-time/v19/` (`fast.py`, `a2v.py`). GitHub API calls used: 4.

Verdicts: **confirmed** 4, **corrected** 7, **unverifiable** 1, **refuted** 0 (one sub-claim refuted, in finding 8).

| # | Finding | Verdict | What changes |
|---|---|---|---|
| 1 | Asks filed in seconds with the Executor's guess | corrected | Timeline is right. The saving is about a third of the claim. |
| 2 | A quarter of negative verdicts are cards that told him nothing | corrected | Counts reproduce. Half of the "duplicate" verdicts were approvals, so no loop was lost; the "has media" half of the gate already exists. |
| 3 | Fast games tickets wait two thirds of the time | corrected | About half, not two thirds. The gate covers only render/UI PRs. Saving about 30 ticket-h a week. |
| 4 | Host stills show the wrong screen | corrected | 5 comments on 4 heads, all before the 11-27 21:13 host fix; none since. The live problem is failed captures. |
| 5 | Clear asks built wrong | unverifiable | Quotes exist; the class and the "would a self-check catch it" claim are judgment. |
| 6 | UI tickets run without design skills | corrected | Stronger than claimed, and the cause is the skill map, not only the filer. |
| 7 | Cards made by a worker turn after publish | confirmed | The nudge is unconditional, which also feeds finding 2. |
| 8 | Verdict takes an hour to reach a worker, sometimes never | corrected | "Never" is refuted for this week: those tickets are on Kevin's hold. |
| 9 | Rework label means six things | confirmed | |
| 10 | Longer waits for the Executor's judgment | corrected | Numbers reproduce. host-steps is already a systemd service; what died was the Claude lane that judges. |
| 11 | Wrong lane or phase label parks a ticket | confirmed | |
| 12 | 38 % of games tickets are auto-filed follow-ups | confirmed | 36 % (97 of 267). Plus a labelling bug. |

### 1. Ask intake: corrected

- Confirmed from the Executor transcript (`~/.claude/projects/-home-orangekid-games-open-game-maker-2000/40d2abe5-….jsonl`): ask 17:15:37, Executor reply 17:16:11, Kevin's next message 17:16:13 on another bug; glass buttons ask 03:20:48, reply 03:22:19; goblin icon ask 17:36:31, reply 17:37:08. Ask → verdict on "Tap for sound" is 87.75 min (the report says both 88 and 93).
- "About 8 min of real work" is wrong. The ticket's command log shows the worker busy from 17:22 to 17:49: 5 min of code, then the full Blobs suite (209 files, 1,767 tests), a production build, and `gm look shell` three times (17:26, 17:29 and 17:40; the first two left no files, the third ran with software GL). That is 27 min of worker time, 18 of it verification for a one-line title change.
- The saving counts all 14 CONTEXT verdicts as intake errors. Reading them (`picks-classified.json`), most are mid-ticket misses ("no more small characters", "we already landed on liquid spheres"), which a restatement at ask time would not catch. Only the 9 wrong-target verdicts belong here, 3 of them in the last 4 days. **Corrected saving: about 6 send-backs a week, at most ~27 ticket-h a week** (estimate).
- The fix is not built. One caution: Kevin's next message came 2 s after the Executor's restatement and ignored it, so a confirm step needs the tap-choice form on his review page, not a chat line.

### 2. Card gate: corrected

- Counts reproduce: MEDIA 25, DUP 14; 9 + 9 = 18 of 36 since 11-26.
- 7 of the 14 DUP verdicts carry an approving label ("Looks good", "Approve → Build", a chosen option) with a complaint attached (games 980, core 1282, games 1056, games 657, core 1361, games 1008, games 753). They cost Kevin a look, not a 4.7 h round. Two MEDIA items are form limits, not cards (games 33 "i should be able to pick multiple", games 994 "give a reject option"). **Corrected saving: 25 wasted looks a week stands; the ticket-hours are about 16 real rounds a week ≈ 75 ticket-h, not 115–140** (estimate).
- The "has media" check already exists: the page build holds rounds without media in `~/.local/state/ogm/review/waiting-media.txt` (updated 19:43Z today; read by `scripts/meta/host-pipeline-health.sh:31`), and `answered-hash.json` sits beside it. Since 11-26 the MEDIA complaints are not missing images: 6 of 9 are "can't play from here" (games 909, 1052, 1006, and the three `pr-look-og-1005` rounds). What is missing is the play-link-boots-the-scene check and the dedupe.
- A source of the unneeded cards the report did not connect: `og-batch.sh:149` and `og-merge.sh:21` tell the worker to "Post the review round for Kevin now" after **every** merged PR whose ticket is not paused, bug fix or not. That is where "if this was a bug fix it didn't need my review" (games 657) comes from.

### 3. Fast lane: corrected

- Reproduced: 86 fast tickets, dispatch → merge 2.13 h, PR opened → ready 0.88 h median, 1.43 h mean.
- "Active 33 %" depends on counting any gap over 5 min as idle. Suites and builds run longer than that. With a 15-min gap the active share is 48 %; by the in-progress label it is 50 % (`fast.py`). State shares of dispatch → merge: in-progress 50 %, human-review 38 %, rework 7 %, ci-wait 3 %. **So about half is waiting, not two thirds.**
- "Every games PR, however small, goes through the visual gate" is wrong. `host-steps.sh` gates only PRs that touch `games/*/src/(render|ui)/`; other ready PRs go straight to the batch. Of 77 fast tickets with a draft window, 42 had host stills in it (median 1.48 h, mean 2.13 h) and 35 did not (median 0.17 h). Inside the draft window the worker is in progress 41 % of the time and in human-review 50 %.
- **Corrected saving:** the removable part is the human-review and rework share of the draft window, about 72 ticket-h in two weeks, so **about 35 ticket-h a week**, and about 1.3 h on a render/UI ticket rather than 1 h on every ticket (estimate).
- The Executor look is real and required: `host-steps.sh` writes `judgeask` and waits for a `judged:<pr>@<sha>` line before it will batch a visual PR.

### 4. Stills on the wrong screen: corrected

- The "20 look rejections" class holds 2 duplicate posts (games 16 and games 1039, 08:57/08:58 on 11-26) and 4 approvals or "verified, merged" notes (games 909, 1039, 31, core 1527). Real rejections: about 13.
- Wrong-screen comments: games 31 (11-26 16:10), games 1027 (11-27 05:13), games 1005 and games 4 on the same PR (11-27 16:58, 17:51), games 4 again at 21:13. That is **5 comments on 4 heads, not "at least 9"**, and all are before the host gained `SCENARIO=` at 11-27 21:13 (`host-steps.sh` lines 99, 124, 156). None since. This cause is already fixed on the host.
- What is still broken, and bigger: **216 of 636 host stills runs exit non-zero (34 %); on 11-26 → 11-28 it is 94 of 186 (51 %)** (`exit=N host-steps stills` lines in `host-steps.log`). A failed run is retried and re-sent, which is where the 98 repeat captures come from.
- "Push → first stills, median 17 min" reproduces (17 / 113 min, 420 heads) but is not host wait. It includes the worker's own work after the push. On games 1182 the push was 17:27:49, the worker's ask went up about 17:49, and the stills ran 17:54:11: 5 min of host wait inside a 26-min gap. The 160 ticket-h a week is therefore well above the true figure; I could not measure ask → stills in general (workpad edit times are not in the event log).

### 5. Clear asks built wrong: unverifiable

- The quotes exist in the picks and core 1578's timeline matches the ticket events. Of the 24, several read as look or taste (games 830, 752, 14, 16), and only 6 fall in the last 4 days.
- Whether a numbered-check handoff would have caught them cannot be checked from logs. Treat the 40–45 ticket-h as a guess.

### 6. Design skills: corrected (stronger, and a different cause)

- aiur does inline mapped skills in the first prompt, and the prompt is on disk in the Codex rollout, so "nothing records which skills a worker was given" is wrong and the shell-command method was not needed. Reading the "Skills for this ticket" section of every Codex worker session from 11-25 to 11-29 (565 sessions): **`impeccable` was inlined in 1, `gm-design-source` in 1, `gm-ui-hud` in 17, and 253 sessions (45 %) had no mapped skill at all.** (Codex sessions only; Claude-backend workers not read.)
- The goblin icon ticket (games 1183) had `role:ui` and got an empty mapped list (rollout `2026-11-29T09-44-32-01a22868…`). The cause is the map, not the label: until 18:47Z today the games `.aiur/config` had **no `role:ui` entry**, and `role:visual` mapped no design skill (`config.bak-20261129T184728Z` against `config`). `game:goblin-cellar` and `game:dusk-helm` still map nothing; only `game:blobs` does.
- The fix as written (classify the text) is not built. It needs a first step the report does not name: every label that can be set must map to something, and a prompt with an empty mapped list should alert.

### 7. Cards after publish: confirmed

- The nudge is automatic and unconditional (`og-merge.sh:21`, `og-batch.sh:149`, delivered by `decide.sh` as a comment plus a rework). 50 comments and 27 followed by worker activity reproduce. Core 1578's close-without-card matches the events (CI passed 05:55:08, Executor reopened 06:17:25).
- A publish-hook card must not copy the "every merge" rule, or it keeps carding bug fixes (see 2).

### 8. Verdict → worker: corrected; "sometimes never" refuted for this week

- Numbers reproduce (62 min median, 6 of 34 with no worker action).
- The 6: games 753 music, games 1044 VFX bake-off (two picks) and games 1008 camp are Dusk Helm tickets carrying `hold:after-monday` and `agent:paused` (checked on GitHub). They are **held on Kevin's order, not undelivered**; the rework label was written within 6 min each time. Core 1361 is "duplicate question" and needs no action. All five were under 18 h old when measured, so "within 48 h" was not yet testable. One real case remains (core 1340, 11-26).
- The same goes for the review-loop metric's "worker hasn't got it" on games 1044 and games 1008.
- The 62-min median is 28 samples with repeats (games 994 three times, core 1428 twice) and one known cause: **Kevin's interrupt stopped the relay agent at ~23:20Z on 11-26** (`docs/meta/2026-11-27/0000.md`), which explains the 112, 122 and 397 min cases that night.
- Counts in `host-steps.log`: "reason could not be queued" is 32 lines (not 28); "no worker turn started" is **115** (not about 80).
- The real defect behind this finding: cards for held tickets still go to Kevin, so he spends verdicts on work that cannot move.

### 9. Rework label: confirmed

- 438 transitions now (games 230, core 205, 3 unassigned); shares match within a point. aiur does log a coarse cause (`writer=`, `src/lib/aiur/orchestrator/ticket_transition.ex:212`), but only in the daemon log, which survives about 48 h, and it is not on the ticket.

### 10. Human-review stays: corrected

- All eight numbers reproduce.
- The fix "run host-steps as the systemd service it is meant to be" is already done: `ogm-host-steps` is active since 11-28 14:31Z and ran stills at 17:54 and 18:08 during the "dead" window. What stopped at 14:30Z was the Executor's **Claude background lane** that answers `judgeask` (`docs/meta/2026-11-29/1815.md`: "I missed the successor"). The wait is on a judgment step that only a live Claude session can do.
- "The Executor wrote 241 comments" includes at least 98 written by scripts (43 stills deliveries, 50 post-merge nudges, 5 no-op wakes).
- Not checked: whether Dusk Helm holds and the 11-27 design-parity gate on core explain part of the longer stays this week.

### 11. Wrong lane or phase: confirmed

- Core 1578 events match: broker block 03:27:45, `agent.mock.ui-broker-blocked` 03:29:16, no-op limits 03:33, 03:38, 03:43, Executor answer 04:17:43. The answer came at the 04:15 hourly pass; the worker's blocked event woke nobody in between. 186 no-op comments on 68 tickets reproduce; as the report says, most belong to finished tickets kept active (cause 1 in 02).

### 12. Auto-filed follow-ups: confirmed

- 97 lines in `host-steps.log`; `host-steps.sh:201–211` relabels each worker follow-up and runs `--todo`, so they do dispatch. The ledger has 267 games tickets filed since 11-15, so the share is 36 %. The code comment records this as Kevin's 11-15 choice ("Kevin's review closes any he doesn't want"), so it is a policy to revisit, not a bug.
- Bug found while checking: line 202 adds `game:blobs` to **every** follow-up. Games 1188 "Goblin Cellar: add run scores and scoreboard" is labelled `game:blobs` (checked on GitHub), so its worker gets Blobs skills and Blobs stills defaults.

### Waits this lens missed

1. **Games workspace setup: about 6 min on every new games ticket.** The `after_create` hook does a full `git clone` plus `pnpm install` per ticket. `aiur_perf workspace_hook phase=done hook=after_create` in the daemon logs, 11-28 → 11-29: games n=19, median 353 s, p90 598 s, minimum 321 s. On games 1182 it was 340.7 s of the 5.9 min before the first command. A local mirror or worktree would remove most of it.
2. **Stills reach the worker only through a rework message, and that message fails.** On games 1182 the stills were on disk at about 17:55, but the rework "could not be queued" at 17:54 and 18:08 (`dispatch_failed, cause_unknown`) and landed at 18:16. Meanwhile the worker polled `assets-local/review/blobs/1182` nine times; the files were in `1182-auto/9a526d1d/`. 22 min lost with the evidence already there.
3. **Half of host captures fail** (34 % over two weeks, 51 % on 11-26 → 11-28); see 4.
4. **Workers verify far beyond the change.** Full game suite, production build and three look attempts for a title label (games 1182): 18 min, and two of three `gm look shell` runs produced nothing until software GL was forced.
5. **Skill map gaps**: 45 % of Codex sessions got no mapped skill; two of three games have no `game:` mapping; see 6.
6. **Cards for held tickets** reach Kevin and his verdicts sit; see 8.
7. **The review relay and the stills judge are Claude background agents.** One was stopped by Kevin's own interrupt (11-26 23:20Z), the other was lost at a handoff (11-29 14:30Z). Each stop is hours of loop time, and nothing outside the session restarts them.
8. **Post-merge nudge on every merge** creates review rounds nobody needs; see 2 and 7.

### What I could not check

- Finding 5's cause and all savings built on 4.7 h per round.
- Ask → stills delay across tickets (only games 1182 traced).
- Whether the longer human-review stays this week are partly holds.
- Claude-backend worker prompts for skill injection.
- The repo split of `after_create` timings is by log folder; the games figure (n=19) is small.
