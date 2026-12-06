# Duplicate work and re-asked decisions: research spike (2026-12-06)

Kevin, 2026-12-06 ~18:00Z: "see reviews, i've seen a lot of duplicate cards, not exact same questions but what seems
like agents redoing work we've done. research spike and suggest solutions."

Window: 2026-11-20 to 2026-12-06. Research only: nothing was filed, changed or messaged.

## Summary

Over 16 days Kevin flagged duplicates or redone work **24 times** in his review notes (about 1.5 a day). Another
**9 duplicates** were caught before they reached him (relay `dedup-drop.txt`), and at least **6 duplicate tickets or
PRs** were filed and later closed. Each instance has one of five causes:

| # | Cause | Kevin-flagged | Caught or filed silently |
|---|---|---|---|
| A | **The asker never looked up the answer.** A worker, an Executor proof step or an Executor "overturn" card asks again, using a new decision id or new wording. | 10 | 0 |
| B | **The same round got two or more cards on the review page.** Card sources (worker Command, relay hand card, auto round card, design card, overturn card) don't know about each other. | 7 | 9 |
| C | **Work restarted or drifted from approved work.** A worker ignored an approved sibling, the approved design, a redesign, or work already live. | 8 | 0 |
| D | **Duplicate tickets.** Filed without searching first. | 2 | 6 |
| E | **The ticket lifecycle forced a restart.** aiur re-closed reopened tickets, which pushed the work onto follow-up tickets. | 0 | 2 |

Counts overlap a little: og#1389 is both A and B, and og#17 is both C and D.

**The common root cause:** what Kevin decided lives in at least six places:

- the decision inventory, `docs/<slug>/decisions.json`;
- the `gm decide` ledger, `games/<slug>/design/decisions.json`;
- the screen targets, `review/decisions.json`;
- the rejection ledger, `design/feedback.json`;
- the review-page picks and `review-all-relayed.txt`;
- GitHub comments and Claude chats.

Every guard we have checks for an exact match, such as the same key, the same topic and question text, or the same
card key, and it checks only one of those places. A reworded question, a new decision id, a second card source or a
new ticket gets past all of them.

**The biggest single gap:** core#1311/#1315 built `gm context`, which injects "Build on this approved work" into every
worker's prompt at dispatch. The injection was added only to the game-repo *template* hooks. It never reached the live
Open-Games or core `.aiur/hooks`, and **0 of the ~80 live game workspaces have the injected block**. That injection is
the main fix for cause C, and it has never run in production.

### Top recommendations (ranked by duplicates prevented per effort)

1. **Wire `gm context --inject` into the live `before_run` hooks** (Open-Games and core). Add a check that a dispatched
   workspace has the block. *Layer:* OGM (hooks are OGM-owned project config). *Size:* XS–S. *Covers:* C.
   *Extends:* core#1311/#1315, already built.
2. **One "already decided?" lookup that every ask path must pass.** `gm decide`, `gm decisions raise`,
   `gm review post` and the relay's carding step all call it. It reads every decision store plus the relay's pick
   export, and matches on a required **subject key** (e.g. `goblin-cellar/audio/dungeon-music`), not on wording.
   *Layer:* OGM (gm CLI), and the relay calls it. *Size:* M. *Covers:* A, and the B cases that are re-asks. *Extends:*
   core#2134 item 2 (don't file a new ticket).
3. **One card per ticket round on the review page.** The builder groups every card source by ticket and shows only
   the newest unanswered round. It hides a card when the ticket's latest verdict is an approval and the media didn't
   change, and when the ticket is closed or its work is already live. *Layer:* Executor relay now; the in-app review
   (core#1426 epic) must inherit the rule. *Size:* S. *Covers:* B. *Generalises:* today's `SUPERSEDED-DESIGN` and
   `dedup-drop.txt` stop-gaps.
4. **Search before filing.** `executor/file-ticket.sh` runs `gm work search` plus an open and recent-closed issue
   search, and refuses to file without `--new-because "<reason>"`. A ticket body that asks to "re-run round X" must
   cite the answered decision. *Layer:* aiur in the end (filing-time overlap review); file-ticket.sh only as a stopgap.
   *Size:* S. *Covers:* D, and A cases like core#1772.
5. **Write decisions where they are made.** `executor/decide.sh` and the relay also record Kevin's answer in the
   game's decision inventory, including answers he gave in a Claude chat. Then lookup (2) finds them. *Layer:* OGM.
   *Size:* S. *Covers:* the A cases where Kevin says "I already told Claude".

## Evidence catalogue

Sources:

- Kevin's pick notes: 660 picks in `~/.local/state/ogm/scratch/picks-live/picks/`, searched for
  already/again/duplicate/same/approved.
- The relay log `relay-successor-notes.txt`, plus `dedup-drop.txt` and `dropped-cards.json`.
- The decision inventories in `open-games/docs/*/decisions.json` (origin/main).
- GitHub issues on both repos, created from 11-20 (549 core, 235 Open-Games).
- `docs/meta/` hourly logs.

"Ticket" means the ticket the card or work belongs to.

| Date (UTC) | Ticket | What repeated | Kevin's words (verbatim) | Cause |
|---|---|---|---|---|
| 11-21 10:46 | og#17 (vs og#16) | Two tickets building the same Dusk Helm UI | "16 is already working on this, we don't need both." | C, D |
| 11-21 21:08 | og#30 | Title-screen options after Kevin had supplied his own image | "i already sent the image i want for this myself" | A |
| 11-22 10:14 | og#30 | Same again, vertical layout | "vertical should be the vertical image i already gave claude" | A |
| 11-21 21:23 | core#1120 | Re-rendered 3D bake-off arms (#1094) asked again | "i a already reviewed this. no more" | A |
| 11-21 21:14 | og#16 | UI rebuilt from scratch per ticket | "let's consolidate all the UI work into one ticket … then tickets like this will get the background, font, border, buttons for free" | C |
| 11-23 23:02 | og#41 (vs og#40) | Forest road rebuilt forests and dirt/grass maps that #40 had approved | "a lot of agents don't have the context of all the other related work we've done" | C |
| 11-24 01:42 | gear layers (no ticket) | Motion options already settled in chat | "close, already discussed free motion options with claude" | A (chat) |
| 11-24 02:09 | og#16 HUD layout | HUD layout options after the liquid-spheres decision | "none we already landed on liquid spheres. another case of agents not having existing work context" | A, C |
| 11-25 23:03 | marketing-site mocks r1 | Options already given to Claude directly | "i already gave direct feedback to claude, B" | A (chat) |
| 11-26 18:43 | og#980 cliffs | Auto round card (`rd-`) beside an answered round card (`pack-rounds-`) | "i already approved these twice" | B |
| 11-26 18:43 | core#1282 warrior attacks | `rd-` card after `pack-rounds-` and Command approvals | "i already approved this several times" | B |
| 11-26 23:30 | core#1355 | `rd-` card and Command card showing the same media | "these are exactly the same" | B |
| 11-27 19:53 | core#1483 | Review-intensity mocks ignored the approved Claude Design glass redesign | "now that we have a new UI claude design already … upload existing designs so mocks actually match" | C (core#1485 open) |
| 11-29 01:06 | core#1361 docs | Same question raised again | "duplicate question" | A |
| 11-29 01:56 | og#1008 camp | Kevin picked Roadside camp on 11-26. The Executor review lane shipped a different pick, then an overturn card re-asked, then the worker raised a new A/B/C | "this is duplicate i already chose this roadside camp before and it changed my choice and shipped" | A |
| 11-29 01:59 | og#753 music | Overturn card re-asked a music pick Kevin made on 11-20 | "i already chose title before so don't ask again" | A |
| 11-29 23:14 | og#1184 | Round on issues already raised with Claude | "is this old? i already told claude issues about this" | A (chat) |
| 11-29 23:30 | og#1195 | Blobs UI not built from the game's design or UI library | "this is the 10th time a UI change didnt go through it. ive asked before for an agent to design a UI library once for a game and then use it moving forward, did that ever ship?" | C |
| 12-04 05:00 | og#1259 r3 | Card for a ticket whose torches were already working on prod | "how did this card happen? the prod build has working torches but this ticket still exists and worse, the torches are broken in it" | C |
| 12-04 06:35 | og#1390/#1391 | Workers kept working on the old Blobs look after the redesign | "i keep telling agents to stop working on the old design since we redesigned it and it keeps working on it" | C |
| 12-05 02:42 / 14:53 | og#1410 versus | Built screen drifted from the approved mock and prototype | "the mock and prototypes had well designed colored borders" / "why does this look so different than the mockups?" | C |
| 12-06 17:42 | og#1389 select | Design card (12-05 18:02Z) stayed open after the built round was carded and approved (12-06 02:30Z) | "i've already approved this and called out snivel as being the wrong sprite, use new., find reason for duplicate" | B, A |
| 12-06 17:43 | og#1410/#1451 versus | Design card beside round 3 of the same screen; #1451 already closed | "already approved (except use existing blobs and faces" | B |
| 12-06 17:49 | core#1772 (og#1205) | Executor-filed "proof: re-run the dungeon-music round", though `audio-darker-dungeon-review` was answered 12-02 (Cluster B / Silencia) | "again i already [chose] our goblin cellar songs … we have a big duplicate work problem" | A |

Caught before Kevin saw them, or filed and closed:

| Date | Ticket | What | Cause |
|---|---|---|---|
| 11-29 | og#1044 | Overturn card `ovr-og-1044-vfx` dropped as a duplicate of the worker's own Commands | B |
| 12-02 | og#1249 | Re-ask of "does versus garbage play right?", a question Kevin had refused 2 h earlier (dedup-drop) | A/B |
| 12-03 | core#1781 | Worker Command duplicated the relay hand card (dedup-drop) | B |
| 12-03 | core#1928 + PR #1933 | Duplicated core#1926 (boundary false positive). The filer's search missed it. | D |
| 12-03 | og#1376 | Duplicate of core#1926 | D |
| 12-03 | #1360, #1361 | Duplicates of merged #1359 (an agent lane) | D |
| 12-04 | og#1259 | Worker Command dec_48a9 asked the same question as card og-1259-r3 (dedup-drop) | B |
| 12-04 | og#1012 | Worker Command dec_2555 asked the same question as card og-1012-r2 (merged by hand) | B |
| 12-04/05 | og#1404, og#1416 | Commands hidden as duplicates of hand cards or of Kevin-supplied final art (dedup-drop) | B |
| 12-05 | og#1188 | Duplicate of og#1189, which was already live | D |
| 12-01 | og#1235 | aiur re-closed the reopened ticket because its PR had merged, so the work moved to follow-up og#1244 | E |
| 12-06 | core#2110 | Re-closed by aiur 3 min after a reopen, so the work moved to follow-up core#2122 | E |

Structural signal from the picks (code, not judgment): 46 of the 199 tickets Kevin picked on got cards from two or
more card sources. 17 tickets got two or more approvals. Some are real rounds, but the ones above are the confirmed
duplicates.

## Causes in detail

### A. Asking without looking up the answer (10 flagged)

The asker had the answer somewhere and didn't read it:

- a worker that raises a new id;
- an Executor ticket that writes "re-run the round as proof" (core#1772);
- an Executor overturn card (og#753, og#1008, 11-29);
- an answer Kevin gave in a Claude chat that never reached any store (gear layers, site mocks, og#1184).

What exists, and why it missed:

- `gm decide` refuses a repeat only when the **topic and question text are identical**, and only within
  `design/decisions.json` (`alreadyAsked` in `packages/gm-cli/src/ledger/decisions.ts`). "Which dungeon music do you
  like?" and "Which darker dungeon tracks do you like?" are different strings.
- `gm decisions raise` refuses an id that isn't `open`, but nothing stops a new id for the same subject. The
  goblin-cellar inventory has five music-review ids for one slot (`audio-music-review` … `audio-darker-dungeon-review`).
- `gm review post` has no answered-decision check at all.
- `gm-design-review` says "git grep the game's decisions … never ask the same question twice". That's a prompt rule
  with no check behind it, and the Executor's own filing and overturn paths don't follow it.
- The relay's `answered-hash.json` hides a card only by its **card key**. The DUPLICATE-ASK gate (12-06) is a hand
  rule for the relay agent.
- core#2134 (open, filed today) is the ticket for this class.

### B. One round, several cards (7 flagged, 9 caught)

The review page draws cards from up to eight sources per ticket:

- worker Commands (`dec_`);
- relay hand cards (`pr-look-`);
- auto round cards (`rd-`, `gen-rounds.py`);
- pack round cards (`pack-rounds-`);
- inventory cards (`inv-`);
- design cards (`pr-look-…-design-`);
- overturn cards (`ovr-`);
- one-off cards (`ogm-`, `proto-`).

Each source dedups against itself only. On 11-26, `gen-rounds.py` added an `rd-` card for every human-review ticket
with media, including tickets Kevin had already approved through another source (core#1282, og#980, core#1355). On
12-05/06 a design card stayed up beside the built round of the same screen (og#1389, og#1410).

Stop-gaps today:

- `dedup-drop.txt` (9 keys, by hand);
- `dropped-cards.json` (7 keys, by hand);
- `SUPERSEDED-DESIGN` (12-06; only design cards, only the same ticket).

### C. Restarting instead of extending (8 flagged)

A worker builds the thing again, or builds next to approved work instead of from it:

- forests (og#41 vs og#40);
- UI kits (og#16/#17, og#1195);
- the approved glass design (core#1483);
- the redesigned Blobs look (og#1390/#1391, og#1410);
- prod torches (og#1259).

What exists:

- `gm context` (core#1315, merged 11-24) ranks approved sibling work and can inject it into `gm-core/SKILL.md`.
  **That injection is in `packages/game-repo-template/templates/hooks.sh` only.** Neither
  `open-games/.aiur/hooks` nor this repo's `.aiur/hooks` calls it, and no live workspace has the block.
  - `grep -l '^## Build on this approved work'` over `~/.aiur/w/its-everdred/{open-games,open-game-maker}/*/.claude/skills/gm-core/SKILL.md` returns 0.
  - The skill text tells workers the block "is inlined below when it found any", so its absence reads as "nothing to
    reuse".
- `gm work search` plus the PR `## Related work` check (`gm work pr-check`, core#1399/#1664) runs in **core CI only**.
  Open-Games CI and og-local-ci don't run it, and it fires at PR time, after the round has been built and shown.
- aiur's overlap reviewer comments "Before dispatch: Build | Fold into #n" (136 games tickets, 270 core). It matches
  title words and file paths. It doesn't know about decisions or approved media, and it's advisory ("Continue the
  ticket if the target covers different work").
  - On games tickets it returned **Build 217 times, Fold into 12, Extend existing 4**. None of today's flagged cases
    was caught at dispatch.
- Mock to prototype to build parity: `gm design gate` and `gm design parity` (core#2064/#2073, 12-05). They're now in
  og-local-ci (`executor/og-design-parity.sh`). Too new to measure; they cover og#1410-type drift at merge.
- core#1485 (skip the mock, or attach the approved design) is still open, in rework.
- Redesign holds (`hold:blobs-redesign`) were applied by hand after Kevin complained.

### D. Duplicate tickets (2 flagged, 6 found)

`executor/file-ticket.sh` doesn't search before filing. Lanes search by hand when they remember to (the c82 rule: "try
2-3 phrasings"), and core#1928 shows a search that missed. aiur's overlap review runs at dispatch, after the ticket
exists.

### E. Lifecycle churn (2)

aiur re-marks a reopened ticket done when its PR has merged (og#1235 on 12-01, core#2110 on 12-06). The workaround is a
follow-up ticket, and a follow-up that doesn't carry its parent's context restarts the work. That's cause C again. Card
retirement also ignores ticket state: og#1451 was closed while its design card was still open.

## Ranked solutions

Ranked by duplicates prevented per unit of effort. Each one prefers a scripted check over a prompt rule.

### 1. Turn on the related-work injection that already exists (XS–S, OGM)

- **Change:** add the template's line to the live `before_run` in `open-games/.aiur/hooks` and this repo's
  `.aiur/hooks`:
  `gm context "$ticket" --limit 5 --inject .claude/skills`, with a timeout, failing open.
- **Make it loud:**
  - the hook writes `.gm/context/related.missing` when `gm context` fails;
  - `host-pipeline-health.sh` (or `gm check`) reports a running game workspace that has neither the block nor the
    marker.
- **Fix the skill wording** so "no block" never reads as "nothing to reuse".
- **Layer:** OGM. Hooks are project config. aiur only runs them.
- **Verify:** the next dispatched Open-Games workspace has `## Build on this approved work`. Replay `gm context 41`
  and `gm context 1410`, and check that #40's forest and the approved versus mock rank in the top 5.
- **Extends:** core#1311/#1315 (closed). Use a follow-up that names them, not a new design.
- **Before turning it on:** check how good the results are on 3 or 4 real tickets. The block has never been read by a
  live worker.

### 2. One "already decided?" lookup for every ask path (M, OGM gm CLI and the relay)

- **Change:** a `gm decisions lookup --game <slug> --subject <key> [--ticket n] [--media …]` library and CLI. It
  reads:
  - `docs/<slug>/decisions.json` (answered and defaulted);
  - `design/decisions.json`;
  - `review/decisions.json`;
  - `design/feedback.json`;
  - a pick export that the relay writes into the repo or the API.

  It returns Kevin's answer, the date and the quote.
- **Require a `subject` key** on every inventory decision and every `gm decide`, for example
  `goblin-cellar/audio/music/dungeon` or `blobs/ui/select`. Rewording then can't escape the check. A new id under an
  answered subject is refused unless it passes `--revisit "<Kevin's reopen quote>"` or `--keeps "<his kept picks>"`.
  With `--keeps`, the round shows his picks as fixed and asks only about new options.
- **Call sites:**
  - `gm decide`, `gm ask`, `gm decisions raise` and `gm review post` refuse;
  - the relay builder runs the lookup before carding any Command or hand card, which turns today's hand DUPLICATE-ASK
    rule into code;
  - the Executor's overturn and review lane calls it before deciding a pick itself (og#1008, og#753).
- **Layer:** OGM, because the decision stores are OGM's. aiur Commands could carry the subject as metadata later.
- **Verify:** fixture tests using the goblin-cellar inventory (core#1772), og#753 music and og#1008 camp. Each must be
  refused, and a `--keeps` round must pass.
- **Extends:** core#2134 items 1–2. Fold this design into it rather than filing a new ticket.

### 3. One card per ticket round (S, relay now; in-app review later)

- **Change:** in `review-all-build.py`, before rendering, group every card by `(repo, ticket)` across all key
  prefixes. Keep the newest unanswered card and fold the older cards' media into it. Hide a card when:
  - the ticket's latest relayed verdict is an approval and the card's media hash isn't newer than that verdict;
  - the ticket is closed, or its PR has merged and been published, unless the card is an explicit prod check;
  - another card on the page covers the same ticket (this generalises `SUPERSEDED-DESIGN` beyond design cards and
    beyond `tickets: [..]`).
- **Also:** retire `gen-rounds.py`'s `rd-` cards for any ticket that already has a Command card.
- **Layer:** an Executor stopgap now. The rule belongs in the app's review list (core#1426 epic, in-app review), so
  record it there.
- **Verify:** replay the builder over the 11-20 to 12-06 pick history. It must have suppressed the 7 flagged B cases
  (core#1282, og#980, core#1355, og#1389, og#1410, core#1700, core#1789) and not hidden any real later round, such as
  og#1253's r1 to r3 or og#1205's darker round.

### 4. Search before filing, at filing time (S stopgap, M at aiur)

- **Change:** `executor/file-ticket.sh` runs `gm work search "<title>"`, plus
  `gh search issues --state open` and the last 14 days of closed issues on both repos, plus the decision lookup (2).
  It prints the matches and refuses to file without `--new-because "<one line>"`. The reason goes into the body's
  `## Related work`.
- **Lint:** refuse a body with "re-run … round" or "proof: … round" unless it names the answered decision and says
  the kept picks stay.
- **Layer:** the general half (warn about similar open or recent tickets at creation) is **aiur**: run the overlap
  reviewer at filing, not only at dispatch. The decision half is OGM. file-ticket.sh is only the stopgap.
  - Memory says fleet management belongs to aiur, and one-off executor scripts are discouraged. So file the aiur half
    with the aiur session, and keep the script change small.
- **Verify:** filing core#1928's title while core#1926 is open must be refused. Filing core#1772's body must be
  refused until it cites `audio-darker-dungeon-review`.

### 5. Record decisions where they are made (S, OGM)

- **Change:** `executor/decide.sh` and the relay's `relay-one.py` also write Kevin's answer into the game's inventory,
  through a pending-answers file that the next worker PR merges, or through the API once that exists. This includes:
  - Executor picks, marked `answered_by: executor` so an overturn is visible;
  - answers he gave in a Claude chat, marked `source: chat`.
- **Layer:** OGM.
- **Verify:** after a relayed pick, `gm decisions lookup` finds it before any worker PR lands.
- **Why it matters:** it makes the "I already told Claude" cases findable (gear layers, site mocks, og#1184).

### 6. Hold superseded work automatically (S, OGM, with aiur for the re-close)

- When Kevin approves a redesign or a new direction for a screen or system, put a hold on every open ticket with the
  same `game:` and `role:` that targets the old look. Today that's done by hand with `hold:blobs-redesign`. `gm
  context` can list the candidates.
- aiur re-closing reopened tickets: report it to the aiur session as a defect with og#1235 and core#2110. It may
  already be known. The follow-up ticket must carry the parent's context, which (1) covers once the injection is on.

### 7. Finish the design-fidelity work already filed (no new tickets)

- core#1485 (skip the mock, or attach the approved design) is open and in rework. Finish it.
- core#2071 (aiur `design_required` calls `gm design gate`) is open.
- The merge-time parity gate (core#2064/#2073) is installed in og-local-ci. Measure it on og#1410's next rounds before
  adding anything.

## What not to do

- Don't add more prompt rules for A or C. Both already have one ("never ask the same question twice", "reuse or
  extend it, never rebuild it"), and both were broken this week. What's missing is a check that runs and an injection
  that fires.
- Don't file new tickets for (1), (2) or (7). Their homes exist: core#1311/#1315 (a follow-up), core#2134, core#1485,
  core#2071, core#2064.

## Method notes and limits

- Counts come from Kevin's notes (keyword search, then read one by one), the relay log and GitHub. Rounds Kevin
  answered without comment may hide more duplicates. The 46 multi-source tickets are an upper bound, not a count.
- Today's 12-06 picks (17:42Z to 17:49Z) are not yet in `picks-live/picks`. They come from the relay log (lines
  1077–1082).
- GitHub's "duplicate" keyword search matched many PRs and unrelated text. Only tickets confirmed in the meta or
  relay logs are counted under D.
- The overlap-reviewer counts (136 and 270) are issues with an "Overlap review" comment since 11-26. The verdict
  breakdown (233 verdicts) covers games tickets only.
