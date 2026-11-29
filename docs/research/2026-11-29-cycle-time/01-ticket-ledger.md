# Ticket ledger: where cycle time goes (2026-11-15 to 2026-11-29)

Every issue in core (its-everdred/open-game-maker) and games (its-everdred/open-games) created or closed from 2026-11-15T00:00Z to 2026-11-29 ~18:30Z: 463 core, 297 games. Hours throughout. Full per-ticket timestamps: [ledger-core.csv](data/ledger-core.csv), [ledger-games.csv](data/ledger-games.csv); scripts in [data/scripts](data/scripts).

## Headline

| repo | measure | n | median | p75 | p90 | max |
|---|---|---|---|---|---|---|
| core | filed → merged (filed in window) | 287 | 4.6 | 17.4 | 46.8 | 167.9 |
| core | filed → deployed to prod (filed in window) | 287 | 5.9 | 19.7 | 49.2 | 168.5 |
| core | dispatched → merged (filed in window) | 196 | 2.6 | 7.3 | 24.2 | 98.8 |
| games | filed → merged (filed in window) | 183 | 5.0 | 14.9 | 49.1 | 265.8 |
| games | filed → published to prod (filed in window) | 183 | 5.4 | 18.1 | 54.1 | 280.2 |
| games | dispatched → merged (filed in window) | 122 | 3.6 | 7.8 | 27.7 | 203.7 |
| games | published → prod play check passed | 66 | 1.5 | 1.8 | 4.8 | 16.2 |

- The median ticket is quick (about 5 h filed to merged, 6 h to prod). The tail is the problem: p90 is about two days and the slowest tenth of tickets holds most of the hours.
- Up to merge, the typical (median) ticket spends its time in agent work (dispatched → first PR: core 1.1 h, games 0.5 h) and CI (ready → green: about 0.6 h in both). Merge itself is quick on core (green → merged median 0.0 h, p90 1.1 h). On games, the host CI queue adds time (ready → host CI start: median 0.5 h, p90 8 h), and so do draft rounds (PR opened → ready: median 1.2 h, p90 15 h).
- Summed hours before merge, tickets filed in the window only:
  - core: waiting in todo for a slot 31 %, no agent label 21 %, agent working 13 %, parked/paused 11 %, human-review 7 %, rework 7 %.
  - games: no agent label 41 % (Executor-made PRs and tickets labelled late), human-review 14 %, in-progress 10 %, ci-wait 10 %, todo 9 %, queued 7 %, rework 7 %.
- Counting every ticket, including those filed before 15 Nov, deliberate holds dominate: parked is 64 % of core's pre-merge hours, and queued plus todo is 70 % of games' (the Dusk Helm tickets held until 11-19).
- Prod deploy is fast: merged → deployed median 0.8 h on core (the auto-update loop), and merged → published median 0.1 h on games.
- On games, merged → Kevin-visible card has a median of 0.7 h but a p75 of 20 h.

## Method

Sources (all read-only):

- GitHub issues (`issues?state=all&since=`) and GraphQL timelines: label add/remove, close/reopen, and for PRs ready_for_review, convert_to_draft, merged and closingIssuesReferences.
- `gh pr list` with files and merge commit.
- Core `ci` workflow runs (Actions API, one query per day).
- `executor/host-steps.log` and `og-merge-batch-*.log` (games host CI start times).
- `executor/auto-update.log` (core deploys).
- The OGM app database `~/.local/share/ogm/data/ogm.sqlite3`, opened read-only: `builds` for game publishes, `review_rounds` for in-app review cards.
- `~/.local/state/ogm/qa/game-play` and `game-publish/*.play.log` (QA play checks).
- `scripts/meta/review-loop-metric.py`, imported for its Command store and review-page publish-log parsing.

How each timestamp is defined:

| column | definition |
|---|---|
| PR link | closingIssuesReferences, `Closes/Fixes/Resolves #n` in the body, or an `aiur/<n>` branch. A PR with none of these is linked by `Refs #n`. |
| ask | The first "Kevin … 2026-11-dd [hh:mm]" in the issue body. ask → filed is reported only when the body gives a clock time (16 tickets). The CSV holds the date-only ones, measured from midnight. |
| filed | Issue created. |
| todo / dispatched | First `agent:todo` / `agent:in-progress` label add. `dispatches` = count of `agent:in-progress` adds. |
| first PR / ready | Earliest linked PR created. Ready = created non-draft, or its first ready_for_review event. |
| CI | Core: first successful `ci` workflow run on the PR branch (run updated_at). The workflow's success stands in for the `ci / required` job. Games: host CI start = first `og-merge`/`og-batch` start line naming the PR. Green is taken as the GitHub merge time, because og-merge merges as soon as CI is green and its logs carry no end time. So games green → merged is 0 by definition, and ready → green includes the host queue. |
| merged | First linked PR merged. |
| published (games) | First game build in `builds` created at or after the merge, whose commit is at or after the merge commit on main's first-parent line, for a game the PR touched. A change to shared files counts the first build of any game. |
| deployed (core) | First `ogm: services on <sha>` in auto-update.log at or after the merge commit. If the PR touched `apps/web/`, the later of that and `web deployed <sha>`. |
| prod-verified (games) | First QA play log reporting `<slug> <build>: ok` for that build or a later one. The time is the log file's mtime. It counts only publishes after the first QA play log (2026-11-20). |
| card | Earliest of two times. The review page: first publish of the artifact page that carries one of the ticket's creator Commands. In app: first `review_rounds.posted_at` for the ticket. |
| label hours | Label state replayed from the timeline, up to close or now. In the per-label totals, overlapping labels each count. The pre-merge breakdown counts each hour once, under the highest-priority label: error > parked/paused > in-progress > ci-red > rework > human-review > ci-wait > retrying > todo > queued. |
| re-dispatch after merge / close | An `agent:in-progress` add after the first linked PR merged, or after the issue's first close. |

Gaps and caveats:

- `aiur-main history export` gives labels and state but no per-ticket dispatch or turn timestamps. Dispatch and agent time therefore come from label events, which only show when a label was written. Agent time is not the same as compute time.
- Core has no prod-verified timestamp. `qa-review-hook.log` has no timestamps or commit per check line.
- Games CI has no separate green time (see the CI row above). Host CI attempts are counted in the `ci_attempts` column.
- 94 merged core tickets and 73 merged games tickets have no `agent:in-progress` add: the Executor or a person made the PR, or labels were not written. They are missing from the dispatched → merged figures.
- QA play logs are kept only from 2026-11-20. Some failed overall (`exit=1`, often on card images) while the game line said ok. Only the per-game ok line is counted.
- Kevin-visible card covers only tickets that raised a creator Command or an in-app round: 18 core, 123 games. Review-page publish times before 2026-11-21 come from the review-loop-metric transcript cache.
- Titles in the tables are trimmed. Numbers use the label history as written, including holds Kevin asked for, which appear as parked or queued time.

## End to end, all tickets

| repo | measure | n | median | p75 | p90 | max |
|---|---|---|---|---|---|---|
| core | filed → merged | 314 | 5.2 | 27.2 | 105.6 | 453.1 |
| core | filed → merged, filed in window only | 287 | 4.6 | 17.4 | 46.8 | 167.9 |
| core | filed → published/deployed | 314 | 6.5 | 29.8 | 106.5 | 454.8 |
| core | filed → published/deployed, filed in window only | 287 | 5.9 | 19.7 | 49.2 | 168.5 |
| core | dispatched → merged | 220 | 2.5 | 7.2 | 24.2 | 433.3 |
| core | dispatched → merged, filed in window only | 196 | 2.6 | 7.3 | 24.2 | 98.8 |
| core | filed → closed | 339 | 6.9 | 41.1 | 257.9 | 454.9 |
| core | filed → closed, filed in window only | 297 | 5.1 | 21.9 | 49.5 | 228.3 |
| games | filed → merged | 211 | 6.1 | 33.7 | 371.8 | 467.7 |
| games | filed → merged, filed in window only | 183 | 5.0 | 14.9 | 49.1 | 265.8 |
| games | filed → published/deployed | 210 | 6.9 | 33.9 | 379.9 | 467.8 |
| games | filed → published/deployed, filed in window only | 183 | 5.4 | 18.1 | 54.1 | 280.2 |
| games | dispatched → merged | 138 | 4.0 | 9.6 | 49.0 | 372.5 |
| games | dispatched → merged, filed in window only | 122 | 3.6 | 7.8 | 27.7 | 203.7 |
| games | filed → closed | 232 | 7.5 | 50.6 | 309.6 | 540.8 |
| games | filed → closed, filed in window only | 202 | 5.6 | 29.9 | 69.4 | 309.6 |

Where time goes before merge (merged tickets; each hour from filing to merge counted once, under the highest-priority agent label then on: error > paused/parked > in-progress > ci-red > rework > human-review > ci-wait > retrying > todo > queued > blocked > none):

| repo | queued | todo | in_progress | ci_wait | human_review | rework | ci_red | error | paused | retrying | blocked | no_agent_label |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| core total h | 178 (1%) | 1436 (11%) | 679 (5%) | 123 (1%) | 306 (2%) | 296 (2%) | 100 (1%) | 117 (1%) | 8601 (64%) | 31 (0%) | 0 (0%) | 1493 (11%) |
| core filed in window, total h | 126 (3%) | 1388 (31%) | 601 (13%) | 116 (3%) | 304 (7%) | 290 (7%) | 89 (2%) | 91 (2%) | 507 (11%) | 31 (1%) | 0 (0%) | 915 (21%) |
| games total h | 4393 (34%) | 4732 (36%) | 578 (4%) | 492 (4%) | 513 (4%) | 415 (3%) | 2 (0%) | 1 (0%) | 390 (3%) | 0 (0%) | 0 (0%) | 1518 (12%) |
| games filed in window, total h | 244 (7%) | 322 (9%) | 363 (10%) | 354 (10%) | 499 (14%) | 271 (7%) | 2 (0%) | 0 (0%) | 85 (2%) | 0 (0%) | 0 (0%) | 1518 (41%) |

## Headline counts

| repo | tickets | filed in window | any agent activity | dispatched | with PR | merged | published/deployed | prod-verified | Kevin-visible card | closed | dispatches | agent:error adds |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| core | 463 | 421 | 429 | 258 | 327 | 314 | 314 | 0 | 18 | 339 | 970 | 39 |
| games | 297 | 267 | 278 | 172 | 225 | 211 | 210 | 66 | 123 | 232 | 671 | 26 |

## Stages

| stage | repo | n | median | p75 | p90 | max |
|---|---|---|---|---|---|---|
| ask → filed (asks with a clock time) | core | 12 | 0.3 | 1.2 | 1.2 | 3.2 |
| ask → filed (asks with a clock time) | games | 4 | 0.1 | 0.1 | 0.5 | 0.5 |
| filed → first todo | core | 279 | 0.0 | 0.0 | 65.2 | 397.4 |
| filed → first todo | games | 201 | 0.0 | 0.1 | 0.5 | 136.9 |
| todo → dispatched | core | 256 | 0.4 | 2.6 | 17.9 | 69.5 |
| todo → dispatched | games | 172 | 0.1 | 1.0 | 4.1 | 370.2 |
| dispatched → first PR | core | 232 | 1.1 | 2.6 | 10.8 | 431.9 |
| dispatched → first PR | games | 149 | 0.5 | 1.2 | 2.5 | 365.3 |
| PR opened → ready | core | 316 | 0.0 | 0.1 | 0.8 | 49.5 |
| PR opened → ready | games | 218 | 1.2 | 4.2 | 14.9 | 207.8 |
| ready → CI start | core | 49 | 0.0 | 0.0 | 0.1 | 1.5 |
| ready → CI start | games | 212 | 0.5 | 2.5 | 8.0 | 56.1 |
| ready → green CI | core | 286 | 0.6 | 1.3 | 3.0 | 46.5 |
| ready → green CI | games | 211 | 0.6 | 4.4 | 21.2 | 202.8 |
| green → merged | core | 312 | 0.0 | 0.1 | 1.1 | 49.5 |
| green → merged | games | 211 | 0.0 | 0.0 | 0.0 | 0.0 |
| merged → published/deployed | core | 314 | 0.8 | 1.3 | 2.1 | 20.3 |
| merged → published/deployed | games | 210 | 0.1 | 0.4 | 4.4 | 25.0 |
| published → prod-verified (games) | games | 66 | 1.5 | 1.8 | 4.8 | 16.2 |
| merged → Kevin-visible card | core | 2 | 12.9 | 23.7 | 23.7 | 23.7 |
| merged → Kevin-visible card | games | 74 | 0.7 | 19.6 | 48.7 | 63.0 |
| filed → Kevin-visible card | core | 18 | 5.4 | 29.0 | 45.2 | 333.4 |
| filed → Kevin-visible card | games | 123 | 22.2 | 67.3 | 371.0 | 408.2 |

Total hours tickets spent carrying each label (overlapping labels each counted; to close or now):

| repo | ci_wait | human_review | rework | paused | error | ci_red | in_progress | queued_not_todo | todo_not_dispatched |
|---|---|---|---|---|---|---|---|---|---|
| core | 2729 | 1841 | 1789 | 22623 | 914 | 513 | 4395 | 2305 | 3202 |
| games | 3507 | 7024 | 5112 | 3412 | 420 | 307 | 7053 | 8006 | 9206 |

## Loops and rework

- core: dispatched again after its PR merged: 16 tickets (#1578, #1527, #1497, #1361, #1353, #1338, #1282, #1223, #1202, #1201, #1200, #1194, #1191, #936, #904 …); dispatched after the issue was first closed: 5 (#1578, #1201, #1200, #936, #904).
- core: of those re-dispatched after merge, 14 went on to open another PR (a planned next rung or follow-up on the same ticket); 2 opened none (#1527, #1338).
- core: 3+ rework rounds: 54 tickets (#1449 ×18, #1028 ×16, #930 ×12, #1445 ×10, #1355 ×9, #1036 ×9, #1361 ×7, #1282 ×7, #1236 ×7, #1578 ×6, #1191 ×6, #891 ×6, #602 ×6, #1466 ×5, #1448 ×5, #1422 ×5, #1149 ×5, #936 ×5, #830 ×5, #781 ×5 …).
- games: dispatched again after its PR merged: 17 tickets (#1065, #1063, #1062, #1056, #1039, #1025, #979, #836, #817, #768, #723, #707, #674, #664, #585 …); dispatched after the issue was first closed: 12 (#768, #42, #41, #40, #18, #15, #13, #11, #10, #8, #3, #2).
- games: of those re-dispatched after merge, 7 went on to open another PR (a planned next rung or follow-up on the same ticket); 10 opened none (#1065, #1062, #1056, #1025, #817, #768, #723, #707, #664, #520).
- games: 3+ rework rounds: 67 tickets (#585 ×44, #836 ×31, #1027 ×17, #626 ×14, #622 ×14, #1107 ×11, #1094 ×11, #475 ×11, #340 ×10, #664 ×9, #1039 ×8, #549 ×8, #415 ×8, #707 ×7, #671 ×7, #560 ×7, #407 ×7, #1052 ×6, #688 ×6, #687 ×6 …).

## 25 slowest tickets (filed → published, else filed → merged)

| repo | # | title | game | filed→merged | filed→prod | todo→disp | disp→PR | PR→ready | ready→green | green→merged | merged→prod | rework | dispatches | dominant |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| games | 27 | Victory: teleport to town, accolades, progression and unlock | dusk-helm | 467.7 | 467.8 |  |  | 41.7 | 30.2 | 0.0 | 0.1 | 0 | 0 | PR opened → ready 42h; top label state todo 283h |
| games | 24 | Graveyard landmark and undead enemies | dusk-helm | 455.5 | 455.8 |  |  | 33.2 | 55.9 | 0.0 | 0.3 | 0 | 0 | ready → green CI 56h; top label state todo 270h |
| core | 255 | Web tests time out intermittently under full workspace load |  | 453.1 | 454.8 |  |  | 0.1 | 0.4 | 0.0 | 1.7 | 0 | 0 | merged → published/deployed 2h; top label state paused 409h |
| games | 18 | Quest system, dialogue engine, fog of war and the map unlock | dusk-helm | 454.0 | 454.4 | 364.7 | 2.3 | 3.0 | 83.9 | 0.0 | 0.4 | 6 | 9 | todo → dispatched 365h; top label state queued 185h |
| games | 30 | Title screen and logo options | dusk-helm | 452.6 | 453.5 |  |  | 45.9 | 36.5 | 0.0 | 0.8 | 0 | 0 | PR opened → ready 46h; top label state todo 268h |
| core | 77 | Local taggers: audio, maps and CLIP on contact sheets |  | 446.9 | 447.7 | 0.8 | 426.6 | 0.7 | 1.4 | 0.0 | 0.8 | 1 | 12 | dispatched → first PR 427h; top label state paused 394h |
| games | 8 | Town hub: priest, starting skill points, difficulty choice,  | dusk-helm | 439.7 | 440.1 | 369.9 | 0.3 | 0.0 | 69.4 | 0.0 | 0.4 | 0 | 1 | todo → dispatched 370h; top label state queued 190h |
| core | 144 | Modern Farm pack: cards, licence row, sheets and lineup |  | 436.2 | 436.9 | 2.9 | 431.9 | 0.7 | 0.7 | 0.0 | 0.8 | 5 | 11 | dispatched → first PR 432h; top label state paused 412h |
| games | 3 | Foundation proof: assembled village fragment, correct scale, | dusk-helm | 434.8 | 434.9 | 369.9 | 0.3 | 0.0 | 64.5 | 0.0 | 0.1 | 1 | 1 | todo → dispatched 370h; top label state queued 190h |
| games | 15 | Items and run equipment: run-only gear, finite supplies, thr | dusk-helm | 425.4 | 425.9 | 364.7 | 3.5 | 1.9 | 55.3 | 0.0 | 0.5 | 3 | 8 | todo → dispatched 365h; top label state queued 185h |
| games | 14 | Character select after the title: class and appearance chose | dusk-helm | 422.6 | 422.9 |  |  | 0.0 | 51.9 | 0.0 | 0.3 | 0 | 0 | ready → green CI 52h; top label state todo 232h |
| games | 21 | Music and sound: area themes, combat intensity, SFX sets, co | dusk-helm | 406.0 | 408.8 |  |  | 22.4 | 12.9 | 0.0 | 2.8 | 0 | 0 | PR opened → ready 22h; top label state todo 221h |
| core | 350 | web: room browser test races the 500ms phase transition |  | 407.2 | 408.2 | 0.8 | 0.5 | 0.0 | 8.7 | 0.0 | 1.0 | 1 | 2 | filed → first todo 397h; top label state paused 397h |
| core | 382 | Flaky: apps/web Playwright server misses startup deadline |  | 402.4 | 403.8 | 1.1 | 0.6 | 8.0 |  | 7.5 | 1.4 | 1 | 1 | filed → first todo 393h; top label state paused 393h |
| games | 25 | Crypt: maze-like seeded dungeon with puzzles | dusk-helm | 399.7 | 401.9 |  |  | 0.8 | 3.4 | 0.0 | 2.2 | 0 | 0 | ready → green CI 3h; top label state todo 215h |
| core | 361 | Tests: gm-multiplayer-ready discovers compiled dist tests |  | 398.9 | 400.1 | 1.9 | 0.1 | 0.0 | 0.2 | 0.0 | 1.2 | 0 | 2 | filed → first todo 397h; top label state paused 397h |
| core | 360 | Flake: rooms relay test loses room under workspace load |  | 399.2 | 400.1 | 1.8 | 0.4 | 0.0 | 0.4 | 0.1 | 0.9 | 0 | 2 | filed → first todo 397h; top label state paused 397h |
| core | 363 | Flake: rooms timing tests fail under workspace load |  | 399.8 | 400.1 | 2.0 | 0.6 | 0.0 | 0.7 | 0.0 | 0.2 | 0 | 2 | filed → first todo 397h; top label state paused 396h |
| core | 346 | test: stabilize SDK pathfinding CPU budget |  | 399.3 | 399.9 | 1.1 | 0.3 | 0.1 | 0.4 | 0.1 | 0.5 | 0 | 2 | filed → first todo 397h; top label state paused 397h |
| core | 390 | Flake: style detail viewport check at 844x390 |  | 396.2 | 398.3 | 2.1 | 0.4 | 0.0 | 1.7 | 0.1 | 2.2 | 2 | 4 | filed → first todo 392h; top label state paused 392h |
| core | 375 | gm-cli asset-search test times out under package load |  | 395.9 | 397.0 | 0.8 | 0.7 | 0.0 | 0.8 | 0.0 | 1.1 | 1 | 3 | filed → first todo 393h; top label state paused 393h |
| games | 33 | Loot drops: cascading tier rolls with per-tier chances and l | dusk-helm | 394.8 | 394.9 |  |  | 12.0 | 10.3 | 0.0 | 0.1 | 0 | 0 | PR opened → ready 12h; top label state todo 210h |
| games | 41 | Biome direction: forest and graveyard approach, reusable com | dusk-helm | 388.3 | 389.4 | 356.1 | 2.4 | 25.4 | 4.4 | 0.0 | 1.1 | 0 | 1 | todo → dispatched 356h; top label state queued 185h |
| games | 7 | Foundation proof: area transitions and seeded generation wit | dusk-helm | 388.6 | 388.7 |  |  | 12.8 | 2.6 | 0.0 | 0.1 | 0 | 0 | PR opened → ready 13h; top label state queued 209h |
| games | 13 | Ranger: two builds, bow and crossbow, starting abilities | dusk-helm | 376.2 | 388.5 | 370.2 | 0.1 | 0.0 | 5.7 | 0.0 | 12.3 | 0 | 1 | todo → dispatched 370h; top label state queued 190h |

## Every ticket with agent activity (also in the CSVs)

Columns are hours. `ask` is the date (and time) the body says Kevin asked. Blank = unknown or did not happen. Full timestamps are in the CSVs.

| repo | # | title | game | ask | filed→todo | todo→disp | disp→PR | PR→ready | ready→green | green→merged | merged→prod | prod→verified | merged→card | filed→merged | rw | disp | err |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| core | 77 | Local taggers: audio, maps and CLIP on contact s |  |  | 17.4 | 0.8 | 426.6 | 0.7 | 1.4 | 0.0 | 0.8 |  |  | 446.9 | 1 | 12 | 1 |
| core | 144 | Modern Farm pack: cards, licence row, sheets and |  |  | 0.0 | 2.9 | 431.9 | 0.7 | 0.7 | 0.0 | 0.8 |  |  | 436.2 | 5 | 11 | 1 |
| core | 255 | Web tests time out intermittently under full wor |  |  |  |  |  | 0.1 | 0.4 | 0.0 | 1.7 |  |  | 453.1 | 0 | 0 | 0 |
| core | 346 | test: stabilize SDK pathfinding CPU budget |  |  | 397.4 | 1.1 | 0.3 | 0.1 | 0.4 | 0.1 | 0.5 |  |  | 399.3 | 0 | 2 | 0 |
| core | 350 | web: room browser test races the 500ms phase tra |  |  | 397.1 | 0.8 | 0.5 | 0.0 | 8.7 | 0.0 | 1.0 |  |  | 407.2 | 1 | 2 | 0 |
| core | 352 | Flake: web UI and integration tests fail under w |  |  | 397.0 | 1.3 |  |  |  |  |  |  |  |  | 1 | 2 | 1 |
| core | 360 | Flake: rooms relay test loses room under workspa |  |  | 396.6 | 1.8 | 0.4 | 0.0 | 0.4 | 0.1 | 0.9 |  |  | 399.2 | 0 | 2 | 0 |
| core | 361 | Tests: gm-multiplayer-ready discovers compiled d |  |  | 396.6 | 1.9 | 0.1 | 0.0 | 0.2 | 0.0 | 1.2 |  |  | 398.9 | 0 | 2 | 0 |
| core | 363 | Flake: rooms timing tests fail under workspace l |  |  | 396.5 | 2.0 | 0.6 | 0.0 | 0.7 | 0.0 | 0.2 |  |  | 399.8 | 0 | 2 | 0 |
| core | 373 | SDK grid timing assertion flakes under suite loa |  |  | 393.9 | 2.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 375 | gm-cli asset-search test times out under package |  |  | 393.4 | 0.8 | 0.7 | 0.0 | 0.8 | 0.0 | 1.1 |  |  | 395.9 | 1 | 3 | 0 |
| core | 376 | SDK nav CPU budget fails on current main |  |  | 393.1 | 2.1 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 382 | Flaky: apps/web Playwright server misses startup |  |  | 392.7 | 1.1 | 0.6 | 8.0 |  | 7.5 | 1.4 |  |  | 402.4 | 1 | 1 | 2 |
| core | 390 | Flake: style detail viewport check at 844x390 |  |  | 391.8 | 2.1 | 0.4 | 0.0 | 1.7 | 0.1 | 2.2 |  |  | 396.2 | 2 | 4 | 0 |
| core | 402 | Flaky SignInScreen auth-method click test |  |  | 390.7 | 2.2 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 432 | Flake: style-detail landscape check reads the pr |  |  | 382.4 | 2.2 | 0.2 | 0.3 | 0.1 | 0.0 | 1.6 |  |  | 385.2 | 0 | 1 | 0 |
| core | 454 | Flake: rooms relay test loses room before second |  |  | 369.5 | 2.2 | 0.3 | 0.1 | 0.7 | 1.0 | 0.8 |  |  | 373.8 | 4 | 6 | 0 |
| core | 484 | Flaky: game-2d browser preview port 43174 remain |  |  | 365.3 | 2.3 | 0.4 | 0.1 | 0.3 | 0.0 | 1.3 |  |  | 368.4 | 0 | 2 | 0 |
| core | 486 | Isometric set assembly kit for the fantasy tiles |  |  | 0.1 | 0.0 | 369.5 | 0.0 | 0.5 | 0.1 | 0.9 |  |  | 370.1 | 2 | 4 | 2 |
| core | 510 | Flake: games keyboard Escape leaves spotlight in |  |  | 325.6 | 2.3 | 0.7 | 0.8 | 1.1 | 0.0 | 1.7 |  |  | 330.4 | 2 | 6 | 0 |
| core | 542 | Design-token guard treats comments after a templ |  |  | 322.1 | 2.4 | 0.3 | 0.0 | 0.3 | 0.0 | 1.4 |  |  | 325.1 | 0 | 3 | 0 |
| core | 566 | An agent game workspace cannot drive the build p |  |  |  |  |  | 0.0 | 0.2 | 0.0 | 1.6 |  |  | 289.1 | 0 | 0 | 0 |
| core | 602 | Host touch overlay: buttons without a stick, tra |  |  | 269.8 | 2.4 | 1.5 | 0.6 | 1.1 | 0.0 | 0.9 |  |  | 275.4 | 6 | 10 | 0 |
| core | 624 | gm qa: a journey step that drives a gamepad |  |  |  |  |  | 0.1 | 0.4 | 0.0 | 1.2 |  |  | 267.6 | 0 | 0 | 0 |
| core | 653 | Flake: review deck voice card audio stays paused |  |  | 254.6 | 2.7 | 0.2 | 0.1 | 0.3 | 0.0 | 1.1 |  |  | 257.9 | 0 | 2 | 0 |
| core | 654 | Flake: games grid thumbnail capacity reads 0 und |  |  | 254.6 | 2.7 |  |  |  |  |  |  |  |  | 0 | 1 | 1 |
| core | 667 | Flaky: gm-verify qa room countdown spread over 5 |  |  | 250.4 | 0.0 | 1.5 | 0.2 | 0.2 | 0.0 | 0.6 |  |  | 252.3 | 0 | 1 | 0 |
| core | 678 | Multi-client verify: live seats judged on a froz |  |  | 245.1 | 0.0 | 0.5 | 0.0 | 0.3 | 0.0 | 0.8 |  |  | 245.9 | 0 | 1 | 0 |
| core | 725 | Investigate intermittent gm-input registry typec |  |  | 180.7 | 0.0 | 2.0 | 0.0 | 1.7 | 0.0 | 0.5 |  |  | 184.4 | 0 | 3 | 0 |
| core | 726 | Flake: NewGameScreen Better Auth cleanup after j |  |  | 180.4 | 0.0 | 1.0 | 0.1 | 2.4 | 0.0 | 0.8 |  |  | 184.0 | 3 | 3 | 0 |
| core | 744 | Flaky CopyLink copied-state assertion |  |  | 147.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 1 |
| core | 778 | Flake: concurrent gm-verify builds race on app c |  |  | 127.2 | 0.0 | 0.4 | 0.2 | 0.0 | 0.0 | 1.0 |  |  | 127.9 | 0 | 1 | 0 |
| core | 781 | Admin browser test intermittently leaves confirm |  |  | 125.8 | 0.0 | 1.1 | 0.0 | 2.7 | 0.1 | 0.6 |  |  | 129.6 | 5 | 6 | 0 |
| core | 790 | gm look shell: page.screenshot times out after t |  |  | 0.0 | 0.0 | 0.6 | 0.0 | 0.2 | 0.0 | 0.6 |  |  | 0.8 | 0 | 3 | 0 |
| core | 792 | gm look judge: broker JSON parse error fails the |  |  | 0.0 | 0.0 | 0.2 | 0.0 | 0.2 | 0.0 | 0.2 |  |  | 0.5 | 0 | 2 | 0 |
| core | 793 | Every game gets a thumbnail and a gameplay trail |  | 11-15 | 0.0 | 0.1 | 0.5 | 0.0 | 0.2 | 0.0 | 0.6 |  |  | 0.8 | 0 | 2 | 0 |
| core | 794 | Games list: sort by most recently played |  | 11-15 | 0.0 | 0.1 | 0.5 | 0.0 | 0.6 | 0.0 | 1.7 |  |  | 1.2 | 1 | 5 | 0 |
| core | 796 | Builds panel: real progress and ETAs, Completed  |  | 11-15 | 0.0 | 0.0 | 1.3 | 0.0 | 1.5 | 0.0 | 1.2 |  |  | 2.9 | 2 | 8 | 0 |
| core | 799 | Editor palette: fit tall item thumbnails in land |  |  | 0.0 | 0.0 | 0.3 | 0.1 | 0.2 | 0.0 | 1.6 |  |  | 0.6 | 0 | 2 | 0 |
| core | 800 | Games list: clicking a game expands it in place  |  | 11-15 | 0.0 | 0.0 | 2.5 | 0.0 | 0.2 | 0.0 | 0.4 |  |  | 2.8 | 0 | 3 | 0 |
| core | 803 | Pause menu redesign: far less at once (mockups f |  | 11-15 | 0.0 | 0.0 | 76.0 | 0.9 | 18.4 | 3.5 | 0.8 |  |  | 98.8 | 1 | 2 | 0 |
| core | 804 | Investigate admin delist browser test timeout |  |  |  |  |  | 0.0 | 0.3 | 0.0 | 1.2 |  |  | 104.4 | 0 | 0 | 0 |
| core | 806 | Games list expand: phone expanded card squashes  |  |  | 0.0 | 0.0 | 0.8 | 0.0 | 0.6 | 0.0 | 0.3 |  |  | 1.4 | 1 | 5 | 0 |
| core | 807 | gm trailer: record real gameplay video with the  |  |  | 0.0 | 0.0 | 2.2 | 0.0 | 0.7 | 0.0 | 0.6 |  |  | 3.0 | 1 | 6 | 0 |
| core | 810 | Host haptics bridge: games request vibration str |  | 11-15 | 0.0 | 0.0 | 0.4 | 0.0 | 0.7 | 0.0 | 1.0 |  |  | 1.1 | 2 | 3 | 0 |
| core | 811 | Games list: game logo centred instead of the tex |  | 11-15 | 0.0 | 0.0 | 1.0 | 0.3 | 0.2 | 0.0 | 1.8 |  |  | 1.5 | 0 | 1 | 0 |
| core | 812 | Games list: the prototype's animated colour-blur |  | 11-15 | 0.0 | 0.0 | 1.1 | 0.0 | 0.2 | 0.0 | 0.3 |  |  | 1.4 | 0 | 3 | 0 |
| core | 816 | Play view: frosted-glass pause button |  | 11-15 | 0.0 | 0.0 | 0.6 | 0.0 | 0.6 | 0.0 | 0.9 |  |  | 1.2 | 0 | 5 | 0 |
| core | 818 | Flaky: web prototype reference port 43176 alread |  |  |  |  |  | 0.2 | 0.3 | 0.0 | 1.6 |  |  | 97.4 | 0 | 0 | 0 |
| core | 819 | Builds panel: one expandable Needs review group, |  | 11-16 | 0.0 | 0.0 | 79.3 | 0.0 | 0.9 | 0.0 | 0.5 |  |  | 80.2 | 3 | 3 | 2 |
| core | 820 | Game images: many resolutions with mobile varian |  | 11-16 | 0.0 | 0.0 | 0.7 | 0.0 | 0.2 | 0.0 | 0.4 |  |  | 1.0 | 0 | 2 | 0 |
| core | 821 | Standard loading screen between games, from each |  | 11-16 | 0.0 | 0.0 | 2.3 | 0.0 | 0.6 | 0.0 | 0.5 |  |  | 3.0 | 1 | 6 | 0 |
| core | 822 | Provide review targets for review-stage builds |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 823 | Review in the app: one screen for every creator  |  | 11-16 | 0.0 | 0.0 | 2.7 | 0.0 | 1.3 | 0.0 | 0.5 |  |  | 4.0 | 1 | 10 | 0 |
| core | 827 | Publish takes ~5 min since display images; gm pu |  |  | 0.0 | 0.0 | 0.3 | 0.0 | 0.2 | 0.0 | 0.6 |  |  | 0.6 | 0 | 3 | 0 |
| core | 829 | Measure play-area fill per viewport in gm look/c |  | 11-16 | 0.0 | 0.0 | 1.0 | 0.0 | 0.4 | 0.0 | 0.5 |  |  | 1.5 | 1 | 5 | 0 |
| core | 830 | Prototype ladder: review phases carry an effort; |  | 11-16 | 0.0 | 0.0 | 1.4 | 0.3 | 1.5 | 0.0 | 0.3 |  |  | 3.1 | 5 | 9 | 0 |
| core | 833 | gm look shell: a missing play-area attribute mus |  |  | 0.0 | 0.0 | 0.2 | 0.0 | 0.2 | 0.0 | 0.3 |  |  | 0.5 | 0 | 3 | 0 |
| core | 835 | Thumbnail skill: art only, never the logo; keep  |  | 11-16 | 0.0 | 0.0 | 0.1 | 0.0 | 0.2 | 0.0 | 0.5 |  |  | 0.4 | 3 | 4 | 0 |
| core | 837 | Never stretch images: distortion gate in gm look |  | 11-17 | 0.0 | 0.0 | 5.3 | 0.2 | 46.5 | 0.0 | 0.5 |  |  | 52.1 | 0 | 1 | 0 |
| core | 838 | Play-area gate: fail when any HUD element overla |  | 11-17 | 0.0 | 0.0 | 1.0 | 0.0 | 0.7 | 0.0 | 0.2 |  |  | 1.7 | 1 | 5 | 0 |
| core | 840 | Vendor the impeccable design skill (pbakaus/impe |  | 11-17 | 0.0 | 0.0 | 0.2 | 0.0 | 2.6 | 0.0 | 0.3 |  |  | 2.8 | 0 | 1 | 0 |
| core | 842 | Review screen: every media request 500s (aiur re |  | 11-17 |  |  |  | 0.0 | 0.8 | 0.0 | 0.8 |  |  | 1.1 | 0 | 0 | 0 |
| core | 843 | Review screen: the full artifact review UX in th |  | 11-17 |  |  |  | 0.0 | 2.5 | 0.0 | 0.2 |  |  | 6.3 | 0 | 0 | 0 |
| core | 844 | Game tiles: move NEW/FEATURED badges and the sha |  | 11-17 | 0.0 | 0.0 | 1.5 | 0.0 | 0.3 | 0.1 | 0.9 |  |  | 1.8 | 0 | 2 | 0 |
| core | 845 | Selected game view: trailer on select, landscape |  | 11-17 | 0.0 | 0.1 | 1.9 | 0.0 | 0.2 | 0.0 | 0.3 |  |  | 2.2 | 1 | 4 | 1 |
| core | 846 | Trailer skill: montage of snippets covering ever |  | 11-17 | 0.0 | 0.0 | 0.1 | 0.0 | 0.2 | 0.0 | 0.5 |  |  | 0.4 | 0 | 2 | 0 |
| core | 847 | Multiplayer pause pauses the match for every pla |  | 11-17 | 0.0 | 0.0 | 5.6 | 0.0 | 1.3 | 0.0 | 0.8 |  |  | 6.9 | 4 | 6 | 2 |
| core | 854 | Move all creator↔Executor conversation into the  |  | 11-17 | 0.0 | 0.0 | 1.0 | 0.0 | 0.3 | 0.0 | 0.5 |  |  | 1.3 | 3 | 4 | 2 |
| core | 856 | Flaky: Playwright context creation times out in  |  |  |  |  |  | 0.1 | 3.1 | 0.0 | 0.2 |  |  | 49.0 | 0 | 0 | 0 |
| core | 858 | Flaky admin invite-row browser test |  |  |  |  |  | 0.1 | 0.4 | 0.0 | 1.9 |  |  | 44.9 | 0 | 0 | 0 |
| core | 859 | QA creator account and scripted prod review E2E  |  |  | 0.0 | 0.0 | 1.7 | 0.0 | 1.2 | 0.0 | 0.3 |  |  | 3.0 | 1 | 3 | 0 |
| core | 863 | QA review E2E must fail on broken media, missing |  |  | 0.0 | 0.0 | 1.1 | 0.0 | 0.3 | 0.0 | 0.3 |  |  | 1.4 | 0 | 1 | 0 |
| core | 866 | Playtest gate: every mode played with game-state |  | 11-17 | 0.0 | 0.0 | 2.2 | 0.2 | 6.7 | 0.0 | 0.5 |  |  | 9.1 | 1 | 3 | 0 |
| core | 867 | Trailer standard: one 16:9 landscape trailer, ga |  | 11-17 | 0.0 | 0.0 | 2.6 | 0.0 | 0.9 | 0.0 | 1.4 |  |  | 3.5 | 2 | 3 | 0 |
| core | 868 | Selected-game view: one detail layout for every  |  | 11-17 | 0.0 | 1.6 | 0.6 | 0.0 | 13.7 | 0.0 | 0.6 |  |  | 15.9 | 3 | 6 | 0 |
| core | 869 | Flaky Google sign-in test matches random cookie  |  |  |  |  |  | 0.1 | 3.1 | 0.0 | 0.7 |  |  | 40.0 | 0 | 0 | 0 |
| core | 873 | Hammer panel: tap a ticket for a detailed summar |  | 11-17 | 0.0 | 0.2 | 1.5 | 0.2 | 2.7 | 0.0 | 0.4 |  |  | 4.6 | 2 | 3 | 0 |
| core | 874 | Pause survives switching apps: auto-pause on hid |  | 11-17 | 0.0 | 0.2 | 2.5 | 0.0 | 7.2 | 0.0 | 0.2 |  |  | 10.0 | 3 | 4 | 0 |
| core | 875 | Prod review E2E fails differently on back-to-bac |  |  | 0.0 | 3.7 | 1.1 | 0.0 | 0.6 | 0.0 | 0.6 |  |  | 5.4 | 1 | 2 | 0 |
| core | 878 | No text overlays for updates: badge on the hamme |  | 11-18 | 0.0 | 6.3 | 0.4 | 0.0 | 3.0 | 0.0 | 0.6 |  |  | 9.6 | 4 | 5 | 0 |
| core | 879 | Voice never ran in prod: deploy the voice host,  |  | 11-18 | 0.0 | 6.6 | 0.8 | 1.5 |  | 13.1 | 0.2 |  |  | 20.9 | 1 | 1 | 0 |
| core | 885 | Review options: one pick per screen; phone-safe  |  | 11-18 | 0.0 | 2.3 | 0.3 | 0.0 | 14.7 | 0.0 | 0.9 |  |  | 17.4 | 2 | 5 | 0 |
| core | 887 | Bridge: let a game hide the host Pause control o |  |  | 0.0 | 1.6 | 1.1 | 0.0 | 1.4 | 0.0 | 0.6 |  |  | 4.1 | 1 | 3 | 0 |
| core | 888 | Flaky: Executor thread screenshot times out in b |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 890 | Flake: web browser tests time out in CI |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 2.1 |  |  | 25.8 | 0 | 0 | 0 |
| core | 891 | Review deck no longer opens from the hammer on p |  |  | 0.0 | 0.0 | 0.6 | 0.6 | 3.2 | 0.0 | 0.3 |  |  | 4.5 | 6 | 12 | 0 |
| core | 894 | Review deck still opens only sometimes on prod ( |  |  |  |  |  | 0.0 | 0.6 | 0.0 | 0.1 |  |  | 0.9 | 0 | 0 | 0 |
| core | 896 | CI: ops shell tests time out downloading apt pac |  |  |  |  |  | 0.1 | 0.9 | 0.0 | 0.3 |  |  | 1.1 | 0 | 0 | 0 |
| core | 898 | Browser CI: title fidelity test times out waitin |  |  |  |  |  | 0.0 | 0.4 | 0.1 | 2.1 |  |  | 18.3 | 0 | 0 | 0 |
| core | 899 | Skill library: vendor AnyMachine (agent-built Bl |  | 11-18 |  |  |  | 0.0 | 0.8 | 0.0 | 0.1 |  |  | 1.2 | 0 | 0 | 0 |
| core | 900 | Hammer opens the Builds popover again; 'N need r |  | 11-18 | 0.0 | 0.0 | 1.2 | 0.0 | 0.3 | 0.1 | 0.5 |  |  | 1.6 | 0 | 1 | 0 |
| core | 904 | New Game end to end on prod before Kevin builds  |  | 11-18 | 0.0 | 0.0 | 1.0 | 0.0 | 0.5 | 0.0 | 1.1 |  |  | 1.5 | 3 | 5 | 0 |
| core | 905 | Game detail view: trailer never plays on phone,  |  | 11-18 | 0.0 | 0.0 | 1.5 | 1.1 |  | 1.5 | 0.5 |  |  | 3.4 | 4 | 8 | 0 |
| core | 906 | New Game fails on prod: commit service's repo lo |  |  | 0.0 | 0.0 | 0.2 | 0.0 | 0.4 | 0.0 | 0.4 |  |  | 0.7 | 0 | 2 | 0 |
| core | 907 | Games menu: no music, meaningless badge on sound |  | 11-18 | 0.0 | 0.1 | 0.7 | 0.0 | 1.3 | 0.0 | 1.5 |  |  | 2.2 | 0 | 6 | 0 |
| core | 908 | Title town: townsfolk stand in a straight line,  |  | 11-18 | 0.0 | 0.3 | 4.0 | 0.0 | 0.5 | 0.0 | 0.7 |  |  | 4.8 | 0 | 1 | 0 |
| core | 909 | Investigate recurring commit boundary polling er |  |  |  |  |  | 0.4 | 0.4 | 0.0 | 0.4 |  |  | 16.2 | 0 | 0 | 0 |
| core | 910 | Hammer popover after #900: no close button, and  |  |  | 0.0 | 0.2 | 0.6 | 0.0 | 0.4 | 0.0 | 0.8 |  |  | 1.2 | 0 | 3 | 0 |
| core | 916 | Voice host: build and start fail on a clean host |  |  | 0.0 | 0.0 | 0.5 | 0.0 | 0.4 | 0.0 | 1.1 |  |  | 0.9 | 0 | 4 | 0 |
| core | 917 | Prod voice E2E can't open the build chat after t |  |  | 0.0 | 0.0 | 0.6 | 0.0 | 1.2 | 0.0 | 0.4 |  |  | 1.8 | 2 | 7 | 0 |
| core | 920 | Skills: align gm-new-game-plan, gm-image-mock an |  | 11-16 | 0.0 | 0.0 | 0.2 | 0.1 | 0.3 | 0.0 | 0.2 |  |  | 0.7 | 1 | 3 | 0 |
| core | 922 | Voice host build rewrites mix.lock and blocks au |  |  | 0.0 | 0.0 | 0.1 | 0.0 | 0.2 | 0.0 | 0.2 |  |  | 0.4 | 0 | 2 | 0 |
| core | 924 | Investigate intermittent SDK scenery export fail |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.8 |  |  | 12.8 | 0 | 0 | 0 |
| core | 925 | Prod voice E2E still stops before audio after #9 |  |  | 0.0 | 0.0 | 0.5 | 0.0 | 0.2 | 0.0 | 0.3 |  |  | 0.8 | 0 | 2 | 0 |
| core | 929 | Games menu: crossfade menu music and the selecte |  | 11-19 | 0.0 | 0.0 | 0.4 | 0.3 | 0.6 | 0.0 | 0.9 |  |  | 1.4 | 0 | 4 | 0 |
| core | 930 | Edit page: playable game + prominent chat with o |  | 11-19 | 0.0 | 0.0 | 4.1 | 0.0 | 3.3 | 0.0 | 1.9 |  |  | 7.4 | 12 | 21 | 1 |
| core | 932 | One chat composer everywhere in GM (aiur compone |  | 11-19 | 0.0 | 0.2 |  |  |  |  |  |  |  |  | 1 | 1 | 1 |
| core | 936 | New Game still 502 on prod: commit service's Git |  |  | 0.0 | 0.0 | 0.2 | 0.0 | 0.4 | 0.0 | 0.1 |  |  | 0.7 | 5 | 11 | 0 |
| core | 941 | Flaky gm-verify SIGINT slot-release test exits 1 |  |  | 1.9 | 3.4 | 0.5 | 0.0 | 0.4 | 0.1 | 0.7 |  |  | 6.3 | 0 | 4 | 0 |
| core | 951 | Restore quarantined asset-search error test |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.6 |  |  | 10.2 | 0 | 0 | 0 |
| core | 954 | Restore desktop room phase browser coverage |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 960 | Browser tests time out during page and context s |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 961 | Flake: GameScreen Better Auth cleanup after jsdo |  |  |  |  |  | 0.3 | 0.7 | 0.0 | 2.9 |  |  | 9.2 | 0 | 0 | 0 |
| core | 965 | Flaky PlatformHud manual restore test |  |  |  |  |  | 0.3 | 0.2 | 0.0 | 3.2 |  |  | 8.6 | 0 | 0 | 0 |
| core | 983 | New Game: template copy includes gitignored buil |  |  | 0.0 | 0.0 | 0.5 | 0.0 | 0.2 | 0.0 | 0.8 |  |  | 0.9 | 0 | 1 | 0 |
| core | 986 | New Game builder: preflight refuses the symlinke |  |  | 0.0 | 0.0 | 0.2 | 0.0 | 0.3 | 0.0 | 1.0 |  |  | 0.5 | 0 | 3 | 0 |
| core | 989 | New Game QA commits throwaway games to open-game |  |  | 0.0 | 0.0 | 1.0 | 0.2 | 1.1 | 0.0 | 0.2 |  |  | 2.4 | 0 | 1 | 0 |
| core | 990 | New Game: PII rule flags game-id UUIDs as phone  |  |  |  |  |  | 0.0 | 0.3 | 0.0 | 0.9 |  |  | 0.5 | 0 | 0 | 0 |
| core | 994 | New Game builder: chat job preflights the blobs  |  |  | 0.0 | 0.0 | 0.1 | 0.2 | 0.3 | 0.5 | 1.2 |  |  | 1.1 | 1 | 4 | 0 |
| core | 997 | Index the remaining pixel and audio drops |  |  | 1.2 | 0.1 | 1.1 | 47.2 |  | 46.8 | 0.3 |  |  | 49.5 | 1 | 2 | 0 |
| core | 998 | Flaky active branch cap test ordering |  |  | 0.2 | 0.0 | 0.5 | 0.0 | 0.8 | 0.0 | 0.8 |  |  | 1.5 | 1 | 4 | 0 |
| core | 1006 | gm-sprite-forge: SmallScaleInt style spec and me |  |  | 0.0 | 0.0 | 0.2 | 0.0 | 0.8 | 0.1 | 0.5 |  |  | 1.1 | 1 | 7 | 0 |
| core | 1007 | gm-sprite-forge: rebuild scorer with score gates |  |  | 0.0 | 1.0 | 0.1 | 0.2 | 0.1 | 0.0 | 0.1 |  |  | 1.5 | 0 | 1 | 0 |
| core | 1008 | gm-sprite-forge: side-by-side comparison rendere |  |  | 0.0 | 1.5 | 0.1 | 0.0 | 0.3 | 0.1 | 0.3 |  |  | 1.9 | 0 | 3 | 0 |
| core | 1009 | gm-sprite-forge: calibrated isometric Blender re |  |  | 0.0 | 1.0 | 0.1 | 0.0 | 0.7 | 0.0 | 0.3 |  |  | 1.9 | 1 | 5 | 0 |
| core | 1010 | Rebuild Stone A12 (rock) to the prop score gates |  |  | 0.0 | 1.9 | 6.3 | 0.0 | 2.3 | 0.0 | 0.7 |  |  | 10.6 | 2 | 3 | 0 |
| core | 1011 | Rebuild Misc B17 market stall to the prop score  |  |  | 0.0 | 1.9 | 8.3 | 4.2 |  | 4.0 | 1.1 |  |  | 14.7 | 1 | 2 | 0 |
| core | 1012 | Rebuild Knight Walk (64 px) to the character sco |  |  | 0.0 | 1.9 | 7.4 | 0.0 | 0.3 | 0.0 | 0.9 |  |  | 9.7 | 1 | 2 | 0 |
| core | 1013 | Rebuild Goblin 01 Walk (128 px) and shadow sheet |  |  | 0.0 |  |  | 5.3 |  | 4.4 | 0.7 |  |  | 24.6 | 0 | 0 | 0 |
| core | 1014 | Sprite rebuild review lane: rounds and verdict c |  | 11-19 | 0.0 | 0.0 | 6.7 | 0.0 | 0.5 | 0.0 | 0.7 |  |  | 7.2 | 3 | 6 | 1 |
| core | 1020 | gm assets use: a null license_source in pack.jso |  |  | 0.1 | 0.5 | 0.8 | 0.0 | 0.9 | 0.0 | 0.8 |  |  | 2.3 | 3 | 4 | 0 |
| core | 1021 | SmallScaleInt adapter: project floors at the rea |  |  | 0.0 | 0.3 | 2.0 | 0.0 | 0.4 | 0.1 | 0.9 |  |  | 2.8 | 0 | 2 | 0 |
| core | 1022 | SDK input: bind mouse buttons to actions and kee |  |  | 0.2 | 0.0 | 1.2 | 0.0 | 0.4 | 0.0 | 0.8 |  |  | 2.0 | 0 | 4 | 0 |
| core | 1023 | Game screen: forward ?scenario= from /g/<id> to  |  |  | 0.1 | 0.1 | 0.6 | 0.5 |  | 0.1 | 0.6 |  |  | 1.2 | 0 | 1 | 0 |
| core | 1028 | gm-sprite-forge: style-matched vegetation variat |  | 11-20 | 0.0 | 0.0 | 6.8 | 10.4 |  | 7.8 | 1.0 |  |  | 17.3 | 16 | 11 | 2 |
| core | 1031 | Review queue updates live: new rounds reach Kevi |  |  |  |  |  | 0.0 | 0.5 | 0.1 | 0.7 |  |  | 5.2 | 0 | 0 | 0 |
| core | 1032 | Sprite review lane: one open Command per ticket, |  |  |  |  |  | 0.0 | 1.9 | 0.0 | 0.3 |  |  | 6.6 | 0 | 0 | 0 |
| core | 1033 | gm-sprite-forge: rounds show image-gen and 3D pi |  | 11-20 | 0.0 | 0.2 | 0.3 | 0.0 | 0.2 | 0.0 | 0.8 |  |  | 0.9 | 0 | 2 | 0 |
| core | 1036 | gm-sprite-forge: generated assets get a library  |  | 11-20 | 0.0 | 0.0 | 1.8 | 2.9 |  | 2.9 | 1.3 |  |  | 7.4 | 9 | 10 | 0 |
| core | 1040 | New Game: a failed create leaves a ghost game in |  |  |  |  |  | 0.0 | 5.8 | 0.1 | 1.1 |  |  | 19.4 | 0 | 0 | 0 |
| core | 1043 | Games list: sort by most recently created, with  |  | 11-20 |  |  |  | 0.0 | 5.4 | 0.0 | 2.0 |  |  | 6.2 | 0 | 0 | 0 |
| core | 1044 | Capture and rerun approved historical sprite rig |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1050 | SDK and gm verify gaps blocking Dusk Helm input: |  |  |  |  |  | 0.1 | 1.0 | 0.0 | 0.6 |  |  | 167.9 | 0 | 0 | 0 |
| core | 1051 | gm check: provisional look scope for prototype-r |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.7 |  |  | 2.1 | 0 | 0 | 0 |
| core | 1055 | gm decisions: inventory schema, CLI and gates (p |  | 11-20 |  |  |  | 0.0 | 1.9 | 0.0 | 0.6 |  |  | 3.3 | 0 | 0 | 0 |
| core | 1056 | New Game: generate the decision inventory after  |  | 11-20 |  |  |  | 0.0 | 0.4 | 0.0 | 1.0 |  |  | 6.7 | 0 | 0 | 0 |
| core | 1057 | Publish: every game publish posts or refreshes t |  | 11-20 |  |  |  | 0.0 | 2.9 | 0.0 | 1.5 |  |  | 5.3 | 0 | 0 | 0 |
| core | 1058 | asset-cards: a stale, read-only card index must  |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.7 |  |  | 1.3 | 0 | 0 | 0 |
| core | 1059 | Audio packs: owner-confirmed licence row, no sil |  |  |  |  |  | 0.0 | 0.4 | 0.1 | 1.6 |  |  | 1.4 | 0 | 0 | 0 |
| core | 1066 | gm build assets: tracked per-game lazy budget so |  |  |  |  |  | 0.0 | 0.3 | 0.0 | 1.0 |  |  | 1.2 | 0 | 0 | 0 |
| core | 1069 | Games list: logo and thumbnail reload slowly (no |  | 11-20 |  |  |  | 0.0 | 2.9 | 0.0 | 1.3 |  |  | 3.4 | 0 | 0 | 0 |
| core | 1071 | Aspect sets: every image is made and checked for |  | 11-20 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1074 | Add the image slot table to contracts |  |  |  |  |  | 0.0 | 1.0 | 0.0 | 0.4 |  |  | 3.0 | 0 | 0 | 0 |
| core | 1075 | Add gm check images (aspect-set gate) |  |  |  |  |  | 0.6 | 0.4 | 0.0 | 0.7 |  |  | 4.2 | 0 | 0 | 0 |
| core | 1076 | Compose layered image slots per ratio |  |  |  |  |  | 0.0 | 0.9 | 0.0 | 0.9 |  |  | 10.2 | 0 | 0 | 0 |
| core | 1077 | Build per-ratio review composites in gm review p |  |  |  |  |  | 0.0 | 1.5 | 0.0 | 1.3 |  |  | 4.9 | 0 | 0 | 0 |
| core | 1078 | Serve slot image variants from the games API |  |  |  |  |  | 0.0 | 0.9 | 0.1 | 0.7 |  |  | 4.2 | 0 | 0 | 0 |
| core | 1079 | Show per-ratio slot images in the games list |  |  |  |  |  | 0.0 | 1.0 | 0.0 | 2.0 |  |  | 4.4 | 0 | 0 | 0 |
| core | 1081 | Measure games-list second load with gm qa games- |  |  |  |  |  | 0.0 | 0.3 | 0.0 | 1.0 |  |  | 2.5 | 0 | 0 | 0 |
| core | 1082 | Run the games cache check after deploys and no-o |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 1.4 |  |  | 3.5 | 0 | 0 | 0 |
| core | 1083 | Let AiurComposer take upload and optimistic call |  |  |  |  |  | 0.0 | 1.1 | 0.0 | 3.0 |  |  | 3.5 | 0 | 0 | 0 |
| core | 1084 | Use the aiur composer in the New Game scope chat |  |  |  |  |  | 0.0 | 0.8 | 0.0 | 2.0 |  |  | 4.4 | 0 | 0 | 0 |
| core | 1085 | Use the aiur composer in the Executor thread |  |  |  |  |  | 0.1 | 0.9 | 0.0 | 1.9 |  |  | 4.5 | 0 | 0 | 0 |
| core | 1086 | Use the aiur composer in the build dialog and do |  |  |  |  |  | 0.0 | 1.2 | 0.0 | 1.4 |  |  | 5.1 | 0 | 0 | 0 |
| core | 1087 | Re-pin @aiur/conversation to the aiur#8049 merge |  |  |  |  |  | 0.0 | 0.7 | 0.0 | 0.4 |  |  | 167.7 | 0 | 0 | 0 |
| core | 1089 | In-app review: looping clips and picking several |  | 11-20 |  |  |  | 0.0 | 1.0 | 0.1 | 3.2 |  |  | 3.0 | 0 | 0 | 0 |
| core | 1094 | 3D→2D tool bake-off on the PC GPU: trees, foliag |  | 11-20 |  |  |  | 0.0 | 0.3 | 2.2 | 1.2 |  |  | 2.6 | 0 | 0 | 0 |
| core | 1106 | Enforce creative and clone lanes: lane at filing |  | 11-20 |  |  |  | 0.0 | 9.9 | 0.1 | 1.0 |  |  | 10.6 | 0 | 0 | 0 |
| core | 1110 | Every review card opens its ticket's agent chat: |  | 11-21 |  |  |  | 33.1 |  | 32.6 | 1.3 |  |  | 110.7 | 1 | 0 | 0 |
| core | 1114 | gm publish: Dusk Helm publishes fail ('build wro |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.1 |  |  | 0.9 | 0 | 0 | 0 |
| core | 1118 | #1094 arm E: fal image-to-3D for Goblin 01 and O |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1120 | Re-render #1094 bake-off arms A–D as open review |  |  |  |  |  | 0.0 | 0.5 | 0.1 | 1.4 |  |  | 15.3 | 0 | 0 | 0 |
| core | 1124 | In-app review: reach parity with the review page |  | 11-21 |  |  |  | 0.0 | 0.6 | 0.0 | 0.9 |  |  | 66.8 | 0 | 0 | 0 |
| core | 1126 | Like or dislike every option in the Needs Review |  |  |  |  |  | 0.0 | 14.5 | 0.0 | 0.8 |  |  | 14.7 | 0 | 0 | 0 |
| core | 1127 | Build the matrix review component |  |  |  |  |  | 0.0 | 0.8 | 0.0 | 2.0 |  |  | 1.0 | 0 | 0 | 0 |
| core | 1128 | Carry per-image metadata and review layout on Co |  |  |  |  |  | 0.0 | 0.5 | 0.0 | 2.1 |  |  | 0.9 | 0 | 0 | 0 |
| core | 1129 | Serve PC core daemon Commands to Needs Review |  |  |  |  |  | 0.0 | 1.7 | 0.0 | 0.5 |  |  | 2.1 | 0 | 0 | 0 |
| core | 1130 | Record inventory decision answers from Needs Rev |  |  |  |  |  | 0.0 | 1.4 | 0.4 | 2.4 |  |  | 2.5 | 0 | 0 | 0 |
| core | 1131 | Collapse answered cards in Needs Review |  |  |  |  |  | 0.0 | 1.5 | 0.0 | 2.6 |  |  | 2.5 | 0 | 0 | 0 |
| core | 1132 | Mount matrix, metadata, originals and PC core in |  |  | 32.5 | 0.7 | 0.9 | 0.0 | 1.0 | 0.0 | 4.5 |  |  | 35.1 | 0 | 5 | 0 |
| core | 1133 | Check in-app review parity with the review page  |  |  | 32.4 |  |  | 0.0 | 0.8 | 0.1 | 2.9 |  |  | 36.6 | 0 | 0 | 0 |
| core | 1143 | Browser flake in build-chat pasted attachments o |  |  |  |  |  | 0.0 | 2.1 | 0.0 | 0.8 |  |  | 13.3 | 0 | 0 | 0 |
| core | 1146 | Research spike: HD-2D lighting engine (god rays, |  | 11-21 |  |  |  | 0.0 | 0.3 | 0.0 | 1.4 |  |  | 1.3 | 0 | 0 | 0 |
| core | 1147 | Research spike: HD-2D focus engine (depth of fie |  | 11-21 |  |  |  | 0.0 | 0.3 | 0.0 | 1.0 |  |  | 0.6 | 0 | 0 | 0 |
| core | 1148 | Research spike: HD-2D particle engine (wind, fal |  | 11-21 |  |  |  | 0.0 | 0.3 | 0.0 | 1.1 |  |  | 0.5 | 0 | 0 | 0 |
| core | 1149 | Prototype: HD-2D engine capabilities in core, sh |  | 11-21 |  |  | 1.4 | 0.8 | 0.9 | 0.1 | 0.5 |  |  | 13.6 | 5 | 3 | 0 |
| core | 1152 | gm assets use: lock writer sorts with localeComp |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 1.6 |  |  | 0.7 | 0 | 0 | 0 |
| core | 1153 | Image-slot check rejects non-square logos the sh |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 1.6 |  |  | 0.8 | 0 | 0 | 0 |
| core | 1154 | Clone a mock image into a real in-engine scene ( |  | 11-21 | 0.0 | 0.0 | 18.9 | 0.0 | 0.9 | 0.0 | 0.7 |  |  | 19.8 | 4 | 5 | 0 |
| core | 1161 | Review: keep ops/engineering Commands off the cr |  |  |  |  |  | 0.0 | 0.4 | 0.1 | 0.7 |  |  | 0.6 | 0 | 0 | 0 |
| core | 1163 | Wait on the media copy instead of a 30 ms sleep  |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.6 |  |  | 0.5 | 0 | 0 | 0 |
| core | 1164 | Run Prettier on staged files before commit so CI |  |  |  |  |  | 0.0 | 0.3 | 0.0 | 0.6 |  |  | 0.4 | 0 | 0 | 0 |
| core | 1165 | Derive the gm command registry test list from th |  |  |  |  |  | 0.0 | 0.3 | 0.0 | 0.6 |  |  | 0.4 | 0 | 0 | 0 |
| core | 1169 | gm-prototype: phase:prototype rounds deliver 3 i |  | 11-21 10:49 |  |  |  | 0.0 | 0.2 | 0.0 | 0.8 |  |  | 0.5 | 0 | 0 | 0 |
| core | 1171 | HD-2D engine modules: lighting, focus and partic |  | 11-21 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1172 | Add the HD-2D lighting core (preset schema, flic |  |  |  |  |  | 0.0 | 0.9 | 0.0 | 0.4 |  |  | 1.1 | 0 | 0 | 0 |
| core | 1173 | Add the HD-2D focus core (focus/atmosphere schem |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.6 |  |  | 0.7 | 0 | 0 | 0 |
| core | 1174 | Add the HD-2D particle core (effect schema, wind |  |  |  |  |  | 0.0 | 1.7 | 0.0 | 0.5 |  |  | 6.1 | 0 | 0 | 0 |
| core | 1175 | Add the HD-2D visual test harness with procedura |  |  |  |  |  | 0.0 | 0.4 | 0.1 | 0.4 |  |  | 0.9 | 0 | 0 | 0 |
| core | 1176 | Build the HD-2D lighting backends for Phaser and |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.7 |  |  | 2.2 | 0 | 0 | 0 |
| core | 1177 | Build the HD-2D focus backends for Phaser and th |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 0.1 |  |  | 2.0 | 0 | 0 | 0 |
| core | 1178 | Build the HD-2D particle backends for Phaser and |  |  | 12.3 | 4.2 | 0.6 | 0.0 | 0.4 | 0.0 | 0.8 |  |  | 17.4 | 0 | 2 | 0 |
| core | 1179 | Add the createHd2d facade, quality policy and @g |  | 11-22 | 22.6 | 0.0 | 1.8 | 0.0 | 0.9 | 0.0 | 3.9 |  |  | 25.3 | 2 | 3 | 0 |
| core | 1180 | Write the gm-hd2d skill, record engine clips, ha |  |  | 22.6 | 2.8 | 2.0 | 0.0 | 1.2 | 0.1 | 0.6 |  |  | 28.7 | 0 | 3 | 0 |
| core | 1191 | Map maker: reusable core editor, Dusk Helm prove |  | 11-22 | 0.0 | 0.0 | 1.9 | 5.6 |  | 5.5 | 0.6 |  |  | 7.9 | 6 | 10 | 0 |
| core | 1192 | hd2d fixture: three clearing determinism spec fa |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1194 | Fix the HD-2D harness browser spec failing in CI |  |  | 19.1 | 1.0 |  | 0.0 | 0.4 | 0.0 | 0.9 |  |  | 1.0 | 0 | 3 | 0 |
| core | 1195 | Static TRELLIS sprites: finish pass with fewer c |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1197 | Published games never start: the build file rewr |  | 11-21 22:20 |  |  |  | 0.0 | 0.4 | 0.0 | 0.3 |  |  | 0.5 | 0 | 0 | 0 |
| core | 1198 | Edit page: composer buttons are white on white ( |  | 11-21 22:20 | 5.9 | 5.3 | 0.7 | 0.0 | 0.4 | 0.0 | 1.5 |  |  | 12.3 | 1 | 2 | 0 |
| core | 1199 | Edit page on a phone: controls overlap the game  |  | 11-21 22:20 | 5.9 | 5.3 | 0.9 | 0.0 | 0.5 | 0.0 | 1.3 |  |  | 12.6 | 1 | 2 | 0 |
| core | 1200 | Research spike: isometric terrain transitions (1 |  | 11-22 | 0.0 | 0.1 | 0.7 | 0.0 | 0.4 | 0.0 | 0.8 |  |  | 1.3 | 1 | 3 | 0 |
| core | 1201 | Environmental variety: inventory SmallScaleInt s |  | 11-22 | 0.0 | 0.4 | 3.5 | 0.0 | 0.4 | 0.1 | 0.2 |  |  | 4.4 | 2 | 2 | 0 |
| core | 1202 | Hero rig and motion spike: fitted rig and real m |  | 11-22 | 0.0 | 0.9 | 4.0 | 0.0 | 0.4 | 0.1 | 0.2 |  | 23.7 | 5.3 | 3 | 6 | 0 |
| core | 1203 | Hero animation batch: Warrior's first new moves  |  | 11-22 13:10 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1204 | Terrain transitions: production sheets, autotile |  | 11-22 | 1.7 | 3.0 | 1.4 | 0.1 | 0.4 | 0.0 | 1.0 |  |  | 6.6 | 0 | 1 | 0 |
| core | 1205 | gm-sdk: pixel-art 3D character overlay for Phase |  | 11-22 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1207 | Map maker foundation: scene document, revisions, |  | 11-22 | 5.9 | 2.4 | 5.5 | 2.2 |  | 1.8 | 0.2 |  |  | 16.0 | 0 | 1 | 0 |
| core | 1208 | Map maker: SmallScaleInt iso pack adapter and Du |  | 11-22 | 0.1 | 15.9 | 1.3 | 0.0 | 0.4 | 0.0 | 5.0 |  |  | 17.8 | 0 | 2 | 0 |
| core | 1209 | Map maker: editor in Kevin's picked direction (p |  |  | 13.3 | 29.8 | 2.0 | 0.0 | 0.5 | 0.0 | 0.2 |  |  | 45.7 | 0 | 2 | 0 |
| core | 1210 | Map maker: asset browser for a huge library (thu |  |  | 13.3 | 29.8 | 2.3 | 0.0 | 1.7 | 0.0 | 2.6 |  |  | 47.1 | 3 | 5 | 0 |
| core | 1211 | Map maker: HD-2D lighting, blur and particle con |  |  | 13.3 | 29.8 | 1.4 | 0.0 | 1.3 | 2.2 | 1.7 |  |  | 48.1 | 1 | 4 | 0 |
| core | 1212 | Map maker: scene list with agent scenes, openabl |  |  | 13.3 | 31.2 | 0.9 | 0.8 | 0.6 | 0.0 | 0.5 |  |  | 46.8 | 1 | 5 | 0 |
| core | 1215 | Connected structures: measured SmallScaleInt joi |  | 11-22 | 0.0 | 1.3 | 3.4 | 0.0 | 0.4 | 0.0 | 1.3 |  |  | 5.2 | 0 | 2 | 0 |
| core | 1216 | gm verify scene: structural acceptance checks (c |  | 11-22 | 0.0 | 4.1 | 1.9 | 0.1 | 0.9 | 0.0 | 0.6 |  |  | 6.9 | 1 | 2 | 0 |
| core | 1217 | Energy meter: show real provider readings (aiur  |  | 11-22 | 17.2 | 0.3 | 6.6 | 0.0 | 2.0 | 0.0 | 3.6 |  |  | 26.1 | 2 | 4 | 0 |
| core | 1218 | Research spike: Energy, development spend across |  | 11-22 | 17.2 | 1.1 | 0.2 | 0.0 | 0.3 | 0.0 | 3.8 |  |  | 18.8 | 0 | 2 | 0 |
| core | 1219 | Energy admin dashboard: per-provider caps, reset |  | 11-22 | 24.4 | 1.8 | 1.3 | 0.0 | 0.8 | 0.0 | 1.4 |  |  | 28.4 | 0 | 3 | 0 |
| core | 1220 | Energy: read aiur.capacity (GET /api/v1/capacity |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1221 | Prove 'Allow paid APIs during gameplay' on prod  |  |  | 24.4 | 0.9 | 0.9 | 0.0 | 0.4 | 0.1 | 0.4 |  |  | 26.7 | 0 | 3 | 0 |
| core | 1223 | Voice and send failures show one generic sentenc |  | 11-21 | 45.2 | 0.0 |  | 0.0 | 0.4 | 0.0 | 1.5 |  |  | 0.6 | 2 | 5 | 0 |
| core | 1225 | Make the HD-2D lighting and focus backends smoot |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1236 | HD-2D forest sampler: draw particles and apply K |  |  | 0.0 | 4.1 | 0.1 | 7.2 |  | 7.2 | 0.4 |  |  | 11.8 | 7 | 9 | 0 |
| core | 1250 | P0: every game published since #1213 fails the b |  |  | 0.2 | 0.1 | 0.7 | 0.0 | 0.4 | 0.5 | 3.4 |  |  | 1.9 | 0 | 3 | 0 |
| core | 1260 | Flaky host browser test: cache shares blobs acro |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1261 | Games list: larger logo, never-disabled Play/Edi |  | 11-22 23:10 | 0.0 | 0.8 | 2.6 | 0.0 | 0.5 | 0.0 | 2.5 |  |  | 4.0 | 0 | 3 | 0 |
| core | 1264 | Make the web deploy fast: build only what change |  | 11-22 | 0.0 | 2.6 | 1.1 | 0.0 | 1.5 | 0.0 | 1.0 |  |  | 5.2 | 2 | 4 | 0 |
| core | 1269 | Edit page: remove the portrait/landscape toggle, |  | 11-23 02:05 | 0.0 | 1.4 | 1.2 | 0.0 | 0.4 | 0.0 | 1.1 |  |  | 3.1 | 0 | 3 | 0 |
| core | 1270 | Edit page chat: messages never appear; wire it t |  | 11-23 02:10 | 0.0 | 1.7 | 0.5 | 0.0 | 1.8 | 0.0 | 1.1 |  |  | 4.0 | 2 | 5 | 0 |
| core | 1272 | Post-deploy check plays each game to a first fra |  |  | 0.0 | 2.0 | 2.3 | 0.2 | 0.4 | 0.1 | 0.2 |  |  | 5.0 | 0 | 3 | 0 |
| core | 1278 | Build links open in the game's editor page, neve |  | 11-23 05:00 | 0.0 | 0.3 | 1.4 | 0.0 | 0.6 | 0.0 | 0.8 |  |  | 2.4 | 0 | 2 | 0 |
| core | 1280 | SDK: in-game menus work with the on-screen contr |  | 11-23 04:56 | 0.0 | 1.6 | 0.9 | 0.1 | 1.2 | 0.0 | 0.3 |  |  | 3.9 | 0 | 3 | 0 |
| core | 1281 | Playable slices: any game starts at any moment,  |  | 11-23 05:10 | 0.0 | 2.1 | 2.2 | 0.0 | 0.5 | 0.0 | 1.4 |  |  | 4.8 | 0 | 2 | 0 |
| core | 1282 | Hero animation bake-off: 4 arms on Warrior male  |  |  | 0.1 | 0.4 | 3.9 | 0.0 | 0.8 | 0.1 | 0.8 |  |  | 5.2 | 7 | 9 | 0 |
| core | 1283 | Local captures use the games host's CSP; publish |  |  | 0.0 | 2.4 | 1.8 | 0.0 | 1.9 | 0.0 | 1.8 |  |  | 6.1 | 3 | 5 | 0 |
| core | 1284 | Shared asset build cache: og-merge and publish s |  |  | 0.0 | 2.1 | 1.7 | 0.0 | 0.5 | 0.0 | 1.2 |  |  | 4.3 | 1 | 4 | 0 |
| core | 1287 | Game detail: one row of unique tag icons, room f |  | 11-23 07:20 | 0.0 | 2.3 | 2.6 | 0.0 | 2.6 | 0.0 | 0.8 |  |  | 7.6 | 1 | 3 | 0 |
| core | 1294 | One shared top-right menu for every game (Blobs  |  | 11-23 12:15 | 0.0 | 0.0 | 3.3 | 0.0 | 0.6 | 0.0 | 1.4 |  |  | 4.0 | 0 | 2 | 0 |
| core | 1295 | Editor: game preview fills the available space a |  | 11-23 12:25 | 0.0 | 0.1 | 3.0 | 0.0 | 2.1 | 0.0 | 0.9 |  |  | 5.2 | 2 | 3 | 0 |
| core | 1296 | Editor Builds panel shows only the edited game's |  | 11-23 12:35 | 0.0 | 0.1 | 1.5 | 0.0 | 0.5 | 0.0 | 0.2 |  |  | 2.1 | 0 | 2 | 0 |
| core | 1297 | App domains and the games host's frame-ancestors |  |  | 0.0 | 3.1 | 1.0 | 0.0 | 0.4 | 0.0 | 0.8 |  |  | 4.5 | 0 | 1 | 0 |
| core | 1298 | SDK: games choose when the touch controls show ( |  | 11-23 12:10 | 0.0 | 3.3 | 1.3 | 0.0 | 0.5 | 0.0 | 1.2 |  |  | 5.2 | 0 | 5 | 0 |
| core | 1309 | qa-paid-apis fails on every deploy: no daemon ho |  | 11-08 | 0.0 | 0.1 | 0.3 | 0.0 | 0.5 | 0.0 | 1.3 |  |  | 1.0 | 0 | 3 | 0 |
| core | 1311 | Workers start with related approved work: gm con |  | 11-23 23:02 | 0.0 | 0.0 | 2.1 | 0.0 | 0.5 | 0.0 | 0.8 |  |  | 2.7 | 0 | 3 | 0 |
| core | 1312 | Games list: logos vanish after load, thumbnails  |  | 11-23 23:55 | 0.0 | 0.1 | 1.6 | 0.1 | 0.8 | 0.0 | 1.3 |  |  | 2.7 | 0 | 1 | 0 |
| core | 1318 | Game crash telemetry: client errors to the API,  |  | 11-24 02:35 |  |  |  | 0.7 | 3.8 | 0.0 | 1.2 |  |  | 6.1 | 0 | 0 | 0 |
| core | 1319 | Prod stays fast under fleet load: priority slice |  |  |  |  |  | 0.0 | 0.4 | 0.0 | 1.1 |  |  | 2.8 | 0 | 0 | 0 |
| core | 1320 | On-screen controller buttons always show icons,  |  | 11-24 03:40 | 0.0 | 3.7 | 1.0 | 0.0 | 1.0 | 0.0 | 2.5 |  |  | 5.8 | 0 | 3 | 0 |
| core | 1325 | Two-way voice works on Kevin's iPhone home-scree |  | 11-24 05:20 | 0.0 | 2.9 | 1.7 | 0.0 | 0.6 | 0.0 | 1.7 |  |  | 5.2 | 0 | 3 | 0 |
| core | 1326 | New play and editor menus (from the Claude Desig |  | 11-24 | 0.0 | 3.2 | 2.2 | 3.0 |  | 1.1 | 0.5 |  |  | 9.0 | 0 | 2 | 0 |
| core | 1333 | Web bug reports fail validation: no buildHash on |  |  | 65.2 |  |  | 0.0 | 0.5 | 0.0 | 0.6 |  |  | 81.2 | 0 | 0 | 0 |
| core | 1334 | Bug-report capture: game/build, errors, logs and |  |  | 65.2 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1335 | Adopt Effekseer as the SDK effects system (fire, |  | 11-24 10:12 | 0.0 | 0.1 | 2.3 | 0.0 | 35.0 | 8.8 | 0.5 |  |  | 46.2 | 4 | 6 | 0 |
| core | 1336 | gm-sprite-forge: land pixel lineup readability f |  |  | 0.0 | 47.9 | 24.7 | 0.4 | 0.2 | 0.0 | 0.6 |  |  | 73.3 | 0 | 4 | 0 |
| core | 1338 | Pixel finish C: crisp edges, hard shade bands, m |  | 11-24 11:35 | 0.0 | 2.1 | 0.8 | 0.0 | 36.6 | 0.0 | 0.3 |  |  | 39.4 | 2 | 5 | 0 |
| core | 1339 | gm sprite from-model: one command from a 3D mode |  | 11-24 | 37.4 | 33.8 | 33.4 | 0.0 | 1.6 | 0.0 | 0.8 |  |  | 106.2 | 0 | 1 | 0 |
| core | 1340 | Asset-pack diorama trailer for the Hivemind and  |  | 11-24 12:40 | 37.4 | 0.3 |  |  |  |  |  |  |  |  | 1 | 1 | 1 |
| core | 1343 | preprocess_3d: FBX conversion fails on host (Ble |  |  | 0.0 | 69.5 | 33.7 | 0.2 | 2.2 | 0.0 | 0.9 |  |  | 105.6 | 0 | 1 | 0 |
| core | 1344 | gm packs import: write requires/vendor/source in |  |  | 0.0 | 32.9 | 0.8 | 0.0 | 0.3 | 0.1 | 0.9 |  |  | 34.1 | 0 | 2 | 0 |
| core | 1345 | gm packs import: unwrap nested .unitypackage (Le |  |  | 0.0 | 36.1 | 0.4 | 0.1 | 0.3 | 0.0 | 0.4 |  |  | 36.9 | 0 | 2 | 0 |
| core | 1346 | gm packs import: zips over 2 GiB crash (adm-zip  |  |  | 0.0 | 36.0 | 0.8 | 1.1 |  | 0.7 | 0.3 |  |  | 37.9 | 0 | 1 | 0 |
| core | 1347 | asset-cards index:build refuses to write: 29 inv |  |  | 0.0 | 34.6 | 1.2 | 0.1 | 2.1 | 0.1 | 0.5 |  |  | 38.0 | 1 | 4 | 0 |
| core | 1348 | gm packs import: keep Unity prefabs and demo sce |  |  | 0.0 | 36.1 | 52.5 |  |  |  |  |  |  |  | 1 | 3 | 0 |
| core | 1349 | Executor notify never delivers: core feed lacks  |  |  | 0.0 | 43.6 | 0.6 | 0.2 | 25.4 | 0.0 | 0.3 |  |  | 69.8 | 0 | 3 | 0 |
| core | 1350 | Pack cards: style family, cameras, settings and  |  | 11-24 | 0.0 | 24.2 | 4.6 | 0.0 | 0.5 | 0.0 | 0.8 |  |  | 29.4 | 0 | 3 | 0 |
| core | 1351 | New Game form: separate look, camera and setting |  | 11-24 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1352 | Map inspiration is unsearchable: index has 0 map |  | 11-24 | 0.0 | 18.1 | 5.7 | 11.8 |  | 11.6 | 0.6 |  |  | 35.9 | 1 | 2 | 0 |
| core | 1353 | gm packs tag hangs forever when a model exceeds  |  |  | 0.0 | 19.0 |  | 0.0 | 0.3 | 0.1 | 0.6 |  |  | 5.7 | 1 | 2 | 0 |
| core | 1354 | gm: a bare command group (gm look, gm decisions) |  |  | 0.0 | 22.5 | 0.7 | 0.0 | 0.3 | 0.0 | 0.3 |  |  | 23.5 | 0 | 2 | 0 |
| core | 1355 | Marketing site for Open Game Maker: 3 mocks, the |  | 11-25 | 0.0 | 19.6 | 24.1 | 18.1 |  | 17.7 | 0.3 |  |  | 61.8 | 9 | 7 | 1 |
| core | 1361 | Docs at makeopen.games/docs: Human and Agent mod |  | 11-25 | 0.0 | 0.1 | 15.9 | 0.0 | 3.0 | 0.0 | 0.6 |  | 2.1 | 19.1 | 7 | 10 | 0 |
| core | 1362 | Site: two-phone Blobs multiplayer section with t |  | 11-25 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1363 | Support mobile asset drag into the game editor |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1371 | Post-deploy play check fails good builds under l |  |  | 0.0 | 0.1 | 0.6 | 0.0 | 0.3 | 0.0 | 0.2 |  |  | 1.1 | 0 | 2 | 0 |
| core | 1372 | Spike: does a Neo Tokyo scene run on mobile in O |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1374 | Review page: make build + relay deterministic so |  | 11-26 | 0.0 | 3.4 | 10.8 | 0.0 | 0.7 | 0.0 | 0.4 |  |  | 14.9 | 1 | 4 | 0 |
| core | 1375 | Research: WoW-style fantasy armor tiers for Dusk |  | 11-26 | 0.1 | 3.2 | 1.0 | 0.0 | 0.3 | 0.0 | 0.7 |  |  | 4.7 | 0 | 2 | 0 |
| core | 1376 | External games: play-the-originals research card |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1377 | External games: compare integration families (li |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1378 | External games IMP-01: standalone source-root su |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1379 | External games IMP-02: fork + import recipe (ups |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1380 | External games IMP-03: reusable adapter scaffold |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1381 | External games IMP-04: fork-specific agent/build |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1382 | External games IMP-05: install/update/rollback p |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1383 | External games IMP-06: first game integrations ( |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1384 | External games IMP-07: supported-game catalog +  |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1385 | External games IMP-08: browser/WASM runtime fami |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1386 | External games IMP-09: standardized imported-gam |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1387 | External games IMP-10: Civilization viability (U |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1388 | External games IMP-11: Luanti family (Mineclonia |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1389 | External games IMP-12: private commercial-data l |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1390 | External games IMP-13: second-host catalog insta |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1391 | External games IMP-14: server-exception research |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1392 | Armor libraries: licence/fit check of Kevin's li |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1393 | Creator setting: 5-step review-intensity slider  |  | 11-26 | 0.0 |  |  | 0.0 | 0.6 | 40.2 | 0.1 |  |  | 75.7 | 0 | 0 | 0 |
| core | 1394 | OGM is the only controller layer: games declare  |  | 11-26 | 0.0 | 0.3 | 11.2 |  |  |  |  |  |  |  | 4 | 6 | 0 |
| core | 1395 | Preferences registry: one file per Kevin prefere |  | 11-26 | 0.0 | 0.2 | 10.3 | 49.5 |  | 49.5 | 0.8 |  |  | 60.9 | 3 | 5 | 0 |
| core | 1396 | Outcome gate: every human-review ticket has a Ke |  | 11-26 | 0.0 | 0.1 |  |  |  |  |  |  |  |  | 3 | 4 | 1 |
| core | 1397 | Short game links: makeopen.games/duskhelm (and e |  | 11-26 | 0.0 | 10.1 | 0.4 | 0.3 | 0.9 | 0.0 | 0.3 |  |  | 11.6 | 0 | 4 | 0 |
| core | 1399 | Plan games as systems: GitHub epic + aiur featur |  | 11-26 | 0.0 | 14.2 | 2.2 | 44.2 |  | 42.4 | 1.7 |  |  | 61.4 | 1 | 2 | 0 |
| core | 1401 | API publish display variants test timed out in C |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1402 | New Game headless system test: create, plan and  |  |  | 0.0 | 7.5 | 12.1 | 34.8 |  | 33.7 | 6.2 |  |  | 54.4 | 4 | 4 | 3 |
| core | 1403 | Dictation on prod: fix the truncated transcript  |  | 11-26 | 0.0 |  |  | 0.1 | 2.1 | 0.0 | 0.8 |  |  | 32.5 | 0 | 0 | 0 |
| core | 1404 | Per-user Minerals/Gas limits: admin sets them, c |  | 11-26 | 0.0 | 7.8 | 2.3 | 0.1 | 11.1 | 0.0 | 1.6 |  |  | 21.4 | 1 | 5 | 0 |
| core | 1405 | Game release state `coming_soon`: badge, owner/a |  | 11-26 | 0.0 | 7.2 | 18.5 | 0.0 | 12.8 | 0.0 | 2.0 |  |  | 38.7 | 0 | 4 | 3 |
| core | 1406 | Public rooms for the app shell: rooms and games  |  | 11-26 | 0.0 | 8.6 | 2.6 |  |  |  |  |  |  |  | 1 | 2 | 0 |
| core | 1407 | Tester invite and first run: email invite, sign- |  | 11-26 | 0.0 | 11.4 | 0.9 | 0.0 | 7.0 | 0.1 | 3.5 |  |  | 19.4 | 1 | 6 | 0 |
| core | 1408 | Tester bug triage: sent reports become needs-tri |  | 11-26 | 0.0 | 29.4 |  |  |  |  |  |  |  |  | 3 | 4 | 1 |
| core | 1409 | Phone performance gate: load and frame time for  |  |  | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1410 | Site copy and motion to Kevin's 11-26 words |  | 11-26 | 0.0 | 33.5 | 1.1 | 0.0 | 0.3 | 0.0 | 1.0 |  |  | 35.0 | 1 | 2 | 0 |
| core | 1411 | Claude Design: full OGM redesign from the existi |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1412 | New Game auto-planner: a filed new-game request  |  | 11-26 | 0.0 | 25.9 | 12.5 | 1.4 | 1.8 | 0.1 | 18.8 |  |  | 41.7 | 4 | 9 | 0 |
| core | 1413 | Voice on every surface for every eligible user:  |  | 11-26 | 0.0 |  |  | 1.6 | 0.5 | 0.0 | 0.4 |  |  | 44.7 | 0 | 0 | 0 |
| core | 1414 | Minerals/Gas actual usage: charge each user from |  | 11-26 | 0.0 | 21.3 |  |  |  |  |  |  |  |  | 1 | 1 | 1 |
| core | 1415 | Retire the review page: an app-only review day o |  | 11-26 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1416 | Review cards and Commands reach each game's own  |  | 11-26 | 0.0 | 41.6 | 3.2 | 0.2 | 3.2 | 0.0 | 12.1 |  |  | 48.3 | 1 | 4 | 0 |
| core | 1417 | `qa-ticket-chat` prod check: text and image to a |  | 11-26 | 0.0 |  |  | 2.4 |  | 0.1 | 5.8 |  |  | 54.5 | 0 | 0 | 0 |
| core | 1418 | First playable status: the starter build is play |  | 11-26 | 0.0 | 41.6 | 17.3 | 0.3 | 0.9 | 0.0 | 2.8 |  |  | 60.1 | 0 | 1 | 0 |
| core | 1419 | Build the approved menus: home and game list, pl |  | 11-26 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1420 | Build the approved menus: play and edit menu rev |  | 11-26 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1421 | Build the approved menus: settings, Minerals/Gas |  | 11-26 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1422 | Creator lane: tester jobs on reserved worker slo |  | 11-26 | 0.0 | 12.4 | 17.5 | 36.8 |  | 23.5 | 4.3 |  |  | 66.7 | 5 | 5 | 0 |
| core | 1423 | `ogm-qa launch`: one go/no-go command running ev |  | 11-26 | 0.0 | 54.5 | 1.6 | 0.0 | 0.3 | 0.0 | 0.7 |  |  | 56.5 | 1 | 3 | 0 |
| core | 1428 | Epic: Full Claude Design redesign |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 3 | 2 | 1 |
| core | 1433 | Rebuild host indexes (maps, catalog) automatical |  |  | 0.0 | 17.9 |  |  |  |  |  |  |  |  | 2 | 2 | 2 |
| core | 1435 | gm maps search hangs from Open-Games worker work |  |  | 0.0 | 16.4 | 0.5 | 0.0 | 0.4 | 0.0 | 0.3 |  |  | 17.3 | 0 | 3 | 0 |
| core | 1445 | System-test audit: headless E2E for every launch |  | 11-26 | 0.0 | 1.0 | 23.7 | 16.4 |  | 9.2 | 6.1 |  |  | 41.1 | 10 | 9 | 1 |
| core | 1446 | Agents open, play and inspect a build in a real  |  | 11-26 | 0.0 | 1.5 | 0.8 | 0.3 | 0.5 | 0.0 | 0.7 |  |  | 3.2 | 2 | 4 | 0 |
| core | 1447 | Auto-publish after reliable checks: record what  |  | 11-26 | 0.0 | 3.0 | 4.9 | 0.2 | 3.1 | 16.0 | 20.0 |  |  | 27.2 | 3 | 12 | 0 |
| core | 1448 | Player-only access, promotion to game maker and  |  | 11-26 | 0.0 | 0.5 | 44.7 | 0.1 | 5.2 | 0.0 | 0.7 |  |  | 50.5 | 5 | 15 | 1 |
| core | 1449 | Shared component library and tokens from the Cla |  | 11-26 | 0.0 | 2.6 | 24.5 |  |  |  |  |  |  |  | 18 | 14 | 1 |
| core | 1450 | Editor and bug-report chats start an individual  |  | 11-26 | 0.0 | 15.4 | 0.8 |  |  |  |  |  |  |  | 2 | 2 | 0 |
| core | 1451 | Activity page: tickets and statuses, each openin |  | 11-26 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1452 | Embed aiur's build-order view in OGM, restyled,  |  | 11-26 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1453 | Keep the last 1-2 game versions playable with th |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1454 | Research: platform cloud saves (cross-device syn |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1455 | Forks and contributions: variants grouped under  |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1456 | Creators publish and unpublish their games |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1457 | Intake placement: recommend a priority slot for  |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1458 | Agent chat: model and effort info and settings b |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1459 | Map builder: browse by type, tags, search and as |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1460 | Research: one consistent pixel treatment for 3D  |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1461 | Numbered collection review format: one image per |  | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1464 | Extract validated layouts for camp, cave, and du |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1466 | Secure published game artifacts and preserve imp |  |  | 0.0 | 0.6 | 4.0 | 3.2 | 8.9 | 0.1 | 1.3 |  |  | 16.9 | 5 | 14 | 0 |
| core | 1472 | Editor dev panel: action buttons (spawn/clear/re |  | 11-27 | 0.0 | 2.7 |  |  |  |  |  |  |  |  | 2 | 1 | 0 |
| core | 1474 | gm decisions render rejects legacy decision inve |  |  | 0.0 | 0.7 | 3.0 | 11.7 |  | 11.2 | 2.2 |  |  | 15.4 | 2 | 2 | 0 |
| core | 1476 | UI component libraries: OGM's own kit, a UI pick |  | 11-27 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1477 | New Game draft chat queues on the wrong aiur dae |  |  | 0.0 | 0.4 | 1.0 | 0.0 | 0.5 | 0.1 | 0.8 |  |  | 2.0 | 0 | 4 | 0 |
| core | 1482 | Research: game export — download a game as a loc |  | 11-27 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1485 | Fidelity ladder: when an approved design exists, |  | 11-27 | 0.0 | 0.8 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 1493 | Live prototypes: every ticket's workspace build  |  | 11-27 | 0.0 | 0.5 | 3.1 | 0.3 | 3.1 | 0.0 | 20.3 |  |  | 7.0 | 4 | 10 | 0 |
| core | 1495 | Standard OGM Back button: host-drawn top-left, i |  | 11-28 | 0.0 | 0.2 | 0.8 | 0.3 | 2.0 | 0.1 | 1.3 |  |  | 3.4 | 2 | 6 | 0 |
| core | 1497 | Owners give other players edit access to their g |  | 11-28 | 0.0 | 2.6 |  | 0.0 | 0.3 | 1.6 | 0.9 |  |  | 2.5 | 0 | 1 | 0 |
| core | 1502 | Intake Kevin's new animation packs from Drive (F |  | 11-28 | 0.0 | 0.3 | 0.5 |  |  |  |  |  |  |  | 3 | 4 | 0 |
| core | 1503 | Preprocess the 19 Black Friday free packs (cards |  | 11-28 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1504 | Asset catalogue: browse everything we have (spri |  | 11-28 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1505 | P0: prod serves no game since the artifact relea |  |  | 0.0 | 0.1 | 2.2 | 1.2 |  | 2.2 | 0.3 |  |  | 5.1 | 0 | 1 | 0 |
| core | 1508 | Investigate composer screenshot timeout in brows |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1515 | P0: game publish fails in the pnpm-install sandb |  |  | 0.0 | 0.0 | 0.3 | 0.0 | 0.5 | 0.0 | 0.2 |  |  | 0.8 | 0 | 5 | 0 |
| core | 1519 | Rendered 3D packs: all 18 into the asset list an |  | 11-28 | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 1520 | Asset catalogue: data model, search index and AP |  |  | 0.0 | 0.0 | 11.9 | 0.0 | 1.6 | 0.0 | 1.0 |  |  | 13.6 | 3 | 4 | 0 |
| core | 1521 | Asset catalogue: browse screen (search, kind tab |  | 11-28 | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 1 | 1 | 0 |
| core | 1522 | Asset catalogue: preview players per kind (rigge |  | 11-28 | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 1523 | Asset catalogue: per-game allowlist with + add a |  | 11-28 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1524 | Asset catalogue: flag an asset as useful for a g |  | 11-28 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1525 | Asset catalogue: editor picker to swap an animat |  | 11-28 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1526 | Asset catalogue: used-in index built from game s |  |  | 0.0 | 13.6 | 1.5 | 0.0 | 8.4 | 0.0 | 0.6 |  |  | 23.5 | 0 | 5 | 0 |
| core | 1527 | Claude Design: New Game form built on the asset  |  | 11-28 | 0.0 | 2.5 |  | 0.0 | 0.3 | 0.0 | 1.1 |  |  | 1.7 | 1 | 2 | 0 |
| core | 1528 | Demo flag per game: editor-settings toggle, Demo |  | 11-28 | 0.0 | 0.0 | 20.8 | 0.4 | 1.3 | 0.0 | 2.8 |  |  | 22.6 | 0 | 4 | 0 |
| core | 1530 | Bug reports by permission: Players file input-on |  | 11-28 | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 1 | 2 | 0 |
| core | 1531 | Review: Re-review checkbox on Needs changes; unc |  | 11-28 | 0.1 | 1.6 | 9.1 | 0.0 | 2.6 | 9.8 | 0.7 |  |  | 23.3 | 1 | 2 | 0 |
| core | 1532 | Gas shows percentages in OGM, per-API breakdown; |  | 11-28 | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 1533 | Player-only launch audit: a real Player account  |  |  | 0.0 | 0.0 | 4.7 | 18.2 | 1.7 | 0.0 | 0.7 |  |  | 24.8 | 2 | 2 | 0 |
| core | 1534 | Claude Design workflow skill: design, export the |  | 11-28 | 0.0 | 0.1 | 0.5 |  |  |  |  |  |  |  | 3 | 3 | 0 |
| core | 1537 | New 'Drawn' visual style: Tiny Swords + Warfare  |  | 11-28 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1538 | Intake Quaternius Fantasy Props MegaKit (free ti |  | 11-28 | 0.1 | 0.0 | 4.3 | 0.2 | 0.1 | 0.0 | 1.1 |  |  | 4.8 | 2 | 3 | 0 |
| core | 1539 | Intake Kevin's Drive drops: font pack (UI) and S |  | 11-28 | 0.0 | 0.2 | 2.0 | 2.1 |  | 1.6 | 0.4 |  |  | 4.3 | 2 | 3 | 0 |
| core | 1540 | New Game: 'Tabletop' genre that pre-filters to t |  | 11-28 | 0.0 | 2.6 | 5.4 | 0.0 | 1.1 | 12.9 | 0.3 |  |  | 22.0 | 3 | 4 | 0 |
| core | 1542 | Floating touch stick: re-centres under the thumb |  | 11-28 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1544 | New Game: catalogue Adjust flow, used-in pills a |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1548 | P0: gm publish fails: sandboxed pnpm install can |  |  | 0.0 | 1.4 | 3.0 | 0.0 | 0.7 | 0.0 | 0.8 |  |  | 5.0 | 0 | 1 | 0 |
| core | 1549 | Catalogue and Adjust: 'Tabletop assets' filter o |  | 11-28 | 0.0 | 4.7 | 0.7 |  |  |  |  |  |  |  | 1 | 1 | 0 |
| core | 1551 | UI library: smooth the light/dark border blend o |  |  | 0.3 | 0.6 | 1.2 | 0.0 | 1.5 | 0.0 | 2.9 |  |  | 3.7 | 2 | 4 | 0 |
| core | 1552 | New Game fonts: descriptive style filters from p |  |  | 0.1 | 0.8 | 1.3 | 0.0 | 2.6 | 0.1 | 1.4 |  |  | 4.8 | 2 | 7 | 0 |
| core | 1554 | OGM API's aiur event reads make the games daemon |  |  | 0.0 | 1.1 | 1.5 | 0.0 | 0.5 | 0.0 | 0.4 |  |  | 3.1 | 2 | 4 | 0 |
| core | 1565 | SDK cache boot crashes in opaque-origin game fra |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1568 | Game registration records a private repository a |  |  | 0.0 | 0.0 | 1.1 | 0.0 | 0.5 | 0.1 | 1.2 |  |  | 1.7 | 0 | 3 | 0 |
| core | 1569 | App web deploy fails source integrity on the hos |  |  | 0.0 | 0.0 | 0.5 | 0.0 | 0.6 | 0.0 | 3.2 |  |  | 1.1 | 0 | 3 | 0 |
| core | 1570 | gm publish: sandboxed install cannot add the ven |  |  | 0.0 | 0.3 | 0.3 | 0.0 | 0.5 | 0.0 | 1.4 |  |  | 1.2 | 1 | 2 | 0 |
| core | 1575 | Games fail in the private-build frame: per-file  |  |  |  |  |  | 0.0 |  |  | 0.3 |  |  | 1.9 | 0 | 0 | 0 |
| core | 1578 | Glass buttons: match Kevin's iOS Liquid Glass re |  | 11-29 | 0.0 | 0.0 | 1.4 | 0.2 | 0.9 | 0.0 | 0.8 |  |  | 2.6 | 6 | 14 | 1 |
| core | 1579 | Post-deploy games-cache check fails on every dep |  |  | 0.0 | 0.0 | 0.6 | 0.0 | 0.6 | 0.0 | 0.1 |  |  | 1.2 | 2 | 4 | 0 |
| core | 1580 | Setting skills: natural environments by default  |  | 11-29 | 0.0 | 0.0 | 1.5 |  |  |  |  |  |  |  | 4 | 5 | 0 |
| core | 1581 | Publish rights check runs bare gm from PATH; eve |  |  | 0.0 | 0.0 | 0.7 | 0.0 | 0.5 | 0.1 | 0.8 |  |  | 1.3 | 1 | 1 | 0 |
| core | 1582 | Release rights check refuses every build: artifa |  |  | 0.0 |  |  | 0.0 | 0.5 | 0.8 | 0.6 |  |  | 2.1 | 0 | 0 | 0 |
| core | 1587 | Investigate scenery inspector blocking Rocks on  |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1590 | Two one-line bugs: wrong game label on follow-up |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1591 | Running ≡ main check for OGM stack services, the |  | 11-28 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1592 | [ops W1-02] Stack services run as core's own uni |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1593 | [ops W2-04] Publish ledger: one line per game pu |  | 11-28 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1594 | [ops W3-02] Deploy reconciler: publish or redepl |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1595 | [ops W3-04] Review relay, page builds and the st |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1596 | [ops W4-01] Core bump through core's own `servic |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1597 | [ops W4-02] Publish from a sha, with no shared c |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1598 | [ops W4-03] Stills via `gm look shell` run by wo |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1599 | [ops W4-04] Mock broker as a core service |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1600 | Visual matching: one gm-verify skill, mandatory  |  | 11-29 | 0.0 | 0.0 | 2.2 |  |  |  |  |  |  |  | 2 | 3 | 0 |
| core | 1602 | Publish fold duplicates design globals into desi |  |  | 0.0 | 0.0 | 0.6 | 0.0 | 1.0 | 0.0 | 0.6 |  |  | 1.6 | 1 | 9 | 0 |
| core | 1604 | title |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1605 | Flaky muted waveform assertion in build composer |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1611 | Release boundary reads pixel-art '@' rows as ema |  |  | 0.0 | 0.0 | 0.1 | 0.0 | 0.3 | 0.0 | 0.1 |  |  | 0.5 | 0 | 4 | 0 |
| core | 1613 | Publish sandbox does not stage Dusk Helm's host  |  |  | 0.0 | 0.0 | 0.2 | 0.1 | 0.3 | 0.1 | 0.6 |  |  | 0.6 | 0 | 3 | 0 |
| core | 1615 | Invited Players see an empty library: default ga |  |  | 0.0 | 0.0 | 0.2 | 0.9 |  |  | 0.5 |  |  | 1.2 | 2 | 2 | 0 |
| core | 1617 | Tools catalogue: make the interesting-repos watc |  | 11-29 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| core | 1618 | Play view regression: remove the top nav section |  | 11-29 | 0.0 | 0.0 | 0.8 | 0.0 |  |  |  |  |  |  | 3 | 3 | 0 |
| core | 1619 | Real-path game health check: WebKit iPhone, owne |  | 11-29 | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| core | 1621 | Coming Soon games: visible to Players with a Com |  | 11-29 | 0.0 | 0.0 | 0.8 | 0.0 |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 2 | Skeleton: games/dusk-helm with input, actor, phy | dusk-helm |  | 0.1 | 0.0 | 365.3 | 4.7 | 2.5 | 0.0 | 15.9 |  |  | 372.6 | 4 | 4 | 1 |
| games | 3 | Foundation proof: assembled village fragment, co | dusk-helm | 11-19 | 0.1 | 369.9 | 0.3 | 0.0 | 64.5 | 0.0 | 0.1 |  |  | 434.8 | 1 | 1 | 0 |
| games | 6 | Run lifecycle and saves: class profile vs active | dusk-helm |  | 0.1 |  |  | 7.4 | 5.0 | 0.0 | 3.0 |  |  | 385.5 | 0 | 0 | 0 |
| games | 7 | Foundation proof: area transitions and seeded ge | dusk-helm |  | 0.1 |  |  | 12.8 | 2.6 | 0.0 | 0.1 |  | 19.6 | 388.6 | 0 | 0 | 0 |
| games | 8 | Town hub: priest, starting skill points, difficu | dusk-helm |  | 0.1 | 369.9 | 0.3 | 0.0 | 69.4 | 0.0 | 0.4 |  |  | 439.7 | 0 | 1 | 0 |
| games | 10 | Mini-dungeon (goblin cave) with the mini-boss ch | dusk-helm |  | 0.1 | 369.9 | 0.3 | 0.1 | 1.4 | 0.0 | 16.8 |  |  | 371.8 | 1 | 2 | 0 |
| games | 11 | Warrior: two builds, sword-and-shield and two-ha | dusk-helm |  | 0.1 | 370.1 | 0.1 | 0.0 | 6.1 | 0.0 |  |  |  | 376.4 | 1 | 1 | 0 |
| games | 13 | Ranger: two builds, bow and crossbow, starting a | dusk-helm |  | 0.1 | 370.2 | 0.1 | 0.0 | 5.7 | 0.0 | 12.3 |  |  | 376.2 | 0 | 1 | 0 |
| games | 14 | Character select after the title: class and appe | dusk-helm |  | 0.1 |  |  | 0.0 | 51.9 | 0.0 | 0.3 |  |  | 422.6 | 0 | 0 | 0 |
| games | 15 | Items and run equipment: run-only gear, finite s | dusk-helm |  | 0.1 | 364.7 | 3.5 | 1.9 | 55.3 | 0.0 | 0.5 |  |  | 425.4 | 3 | 8 | 1 |
| games | 18 | Quest system, dialogue engine, fog of war and th | dusk-helm |  | 0.1 | 364.7 | 2.3 | 3.0 | 83.9 | 0.0 | 0.4 |  |  | 454.0 | 6 | 9 | 0 |
| games | 19 | Class progression: per-class difficulty unlocks, | dusk-helm |  | 0.1 |  |  | 5.2 | 1.3 | 0.0 | 9.2 |  |  | 379.3 | 0 | 0 | 0 |
| games | 20 | Death: one recoverable death per run | dusk-helm |  | 0.1 |  |  | 0.6 | 0.5 | 0.0 | 1.1 |  |  | 387.4 | 0 | 0 | 0 |
| games | 21 | Music and sound: area themes, combat intensity,  | dusk-helm |  | 0.1 |  |  | 22.4 | 12.9 | 0.0 | 2.8 |  |  | 406.0 | 0 | 0 | 0 |
| games | 24 | Graveyard landmark and undead enemies | dusk-helm |  | 0.1 |  |  | 33.2 | 55.9 | 0.0 | 0.3 |  |  | 455.5 | 0 | 0 | 0 |
| games | 25 | Crypt: maze-like seeded dungeon with puzzles | dusk-helm |  | 0.1 |  |  | 0.8 | 3.4 | 0.0 | 2.2 |  |  | 399.7 | 0 | 0 | 0 |
| games | 27 | Victory: teleport to town, accolades, progressio | dusk-helm |  | 0.1 |  |  | 41.7 | 30.2 | 0.0 | 0.1 | 0.1 |  | 467.7 | 0 | 0 | 0 |
| games | 30 | Title screen and logo options | dusk-helm |  | 0.1 |  |  | 45.9 | 36.5 | 0.0 | 0.8 |  |  | 452.6 | 0 | 0 | 0 |
| games | 33 | Loot drops: cascading tier rolls with per-tier c | dusk-helm |  | 0.0 |  |  | 12.0 | 10.3 | 0.0 | 0.1 |  | 1.8 | 394.8 | 0 | 0 | 0 |
| games | 39 | Shared effects and abilities: status effects, at | dusk-helm | 11-22 | 0.0 |  |  | 4.9 | 0.4 | 0.0 | 10.3 |  |  | 369.6 | 0 | 0 | 0 |
| games | 40 | Biome direction: lush fields (first wilderness), | dusk-helm |  | 0.0 | 356.1 | 23.6 | 2.8 | 0.4 | 0.0 | 0.3 |  |  | 382.9 | 0 | 1 | 0 |
| games | 41 | Biome direction: forest and graveyard approach,  | dusk-helm |  | 0.0 | 356.1 | 2.4 | 25.4 | 4.4 | 0.0 | 1.1 |  |  | 388.3 | 0 | 1 | 0 |
| games | 42 | Mini-boss (test arena first), then the mini-dung | dusk-helm |  | 0.0 | 356.0 | 5.7 | 16.3 | 0.3 | 0.0 | 1.6 |  |  | 378.3 | 1 | 1 | 0 |
| games | 238 | Blobs: four-seat verify sometimes takes over 500 | blobs |  | 136.9 | 0.0 | 0.3 |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 283 | Blobs: layout-sweep 1-seat views draw no namepla | blobs |  | 119.1 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 340 | Blobs: implement the shared native editor contra | blobs |  | 34.8 | 0.0 | 0.3 | 2.9 | 0.3 | 0.0 | 0.0 |  |  | 38.3 | 10 | 10 | 0 |
| games | 407 | Follow up Blobs startup and visual gaps | blobs |  | 8.0 | 0.0 | 0.4 | 1.8 | 1.2 | 0.0 | 0.1 |  |  | 11.3 | 7 | 7 | 0 |
| games | 415 | Finish Blobs cast silhouettes and grounded poses | blobs |  | 5.2 | 0.0 | 0.5 | 1.8 | 0.3 | 0.0 | 0.5 |  |  | 7.8 | 8 | 8 | 0 |
| games | 419 | Blobs: refine wide menu artwork and host overlay | blobs |  | 3.8 | 0.0 | 0.4 | 1.7 | 0.2 | 0.0 | 0.1 |  |  | 6.1 | 5 | 6 | 0 |
| games | 421 | Verify Blobs line-clear sparkle and splash | blobs |  | 2.7 | 0.0 | 0.4 | 1.3 | 0.4 | 0.0 | 0.0 |  |  | 4.8 | 5 | 6 | 0 |
| games | 431 | Blobs line clear: star sparkles and fluid gold s | blobs |  | 0.0 | 0.0 | 0.3 | 3.1 | 0.2 | 0.0 | 0.1 |  |  | 3.7 | 4 | 6 | 0 |
| games | 432 | Finish Blobs cast refinements | blobs |  |  |  |  | 11.2 | 0.6 | 0.0 | 0.1 |  |  | 18.0 | 0 | 0 | 0 |
| games | 433 | Compare Blobs merge in the app shell |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 435 | Fit tall editor thumbnails in landscape cards |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 436 | Blobs cast: give Grub a relaxed idle pose instea | blobs |  | 0.0 | 0.0 | 0.2 | 0.8 | 0.5 | 0.0 | 0.1 |  |  | 1.6 | 1 | 6 | 0 |
| games | 437 | Blobs: finish wide title seam and shell clearanc | blobs |  | 0.1 | 0.0 | 0.3 | 1.0 | 0.4 | 0.0 | 0.0 |  |  | 1.8 | 2 | 3 | 0 |
| games | 439 | Blobs thumbnail: card art from the approved logo | blobs | 11-15 | 0.0 |  |  | 1.8 | 0.1 | 0.0 | 0.0 |  |  | 3.7 | 0 | 0 | 0 |
| games | 440 | Blobs gameplay trailer: 15–30 s cut of real play | blobs | 11-15 | 0.0 |  |  | 0.5 | 0.1 | 0.0 | 0.0 |  |  | 3.8 | 0 | 0 | 0 |
| games | 443 | Blobs play: remove the mushrooms from the board  | blobs | 11-15 | 0.0 | 0.0 | 0.2 | 1.2 | 0.2 | 0.0 | 0.0 |  |  | 1.6 | 1 | 2 | 0 |
| games | 444 | Blobs mode select: the Choose artwork fills the  | blobs | 11-15 | 0.0 | 0.0 | 0.4 | 0.9 | 0.1 | 0.0 | 0.0 |  |  | 1.4 | 0 | 1 | 0 |
| games | 447 | Blobs mode select: bring back the Blobs / Blocks | blobs | 11-15 |  |  |  | 0.8 | 0.3 | 0.0 | 0.0 |  |  | 2.3 | 0 | 0 | 0 |
| games | 449 | Polish the gold line-clear splash |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 450 | Refresh the Blobs arena thumbnail | blobs |  | 0.1 | 0.1 | 0.4 | 0.4 | 0.2 | 0.0 | 0.1 |  |  | 1.1 | 2 | 3 | 0 |
| games | 458 | Blobs: Swinging Pants music on title, mode and c | blobs | 11-15 | 0.0 | 0.0 | 0.1 | 0.1 | 0.2 | 0.0 | 0.1 |  |  | 0.4 | 0 | 2 | 0 |
| games | 459 | Blobs solo: no trash early, telegraphed drops af | blobs | 11-15 | 0.0 | 0.0 | 1.2 | 3.7 | 0.5 | 0.0 | 0.1 |  |  | 5.5 | 2 | 3 | 0 |
| games | 461 | Blobs: clears pop and splash with a visible beat | blobs | 11-15 | 0.0 | 0.0 | 1.1 | 5.8 | 1.2 | 0.0 | 0.1 |  |  | 8.1 | 2 | 3 | 0 |
| games | 462 | Blobs: haptics scaled by combo and chain | blobs | 11-15 |  |  |  | 0.1 | 0.1 | 0.0 | 0.1 |  |  | 16.9 | 0 | 0 | 0 |
| games | 463 | Blobs: tapping the board's centre rotates the pi | blobs | 11-15 | 0.0 | 0.0 | 0.7 | 1.8 | 0.1 | 0.0 | 0.1 |  |  | 2.7 | 2 | 4 | 0 |
| games | 464 | Blobs: falling blobs fuse only after they land | blobs | 11-15 | 0.0 | 0.0 | 1.0 | 5.6 | 0.1 | 0.0 | 0.0 |  |  | 6.7 | 4 | 5 | 0 |
| games | 465 | Blobs: each character speaks with its own voice | blobs | 11-15 | 0.0 | 0.0 | 1.4 | 5.6 | 0.6 | 0.0 | 0.1 |  | 59.8 | 7.6 | 2 | 3 | 0 |
| games | 466 | Blobs: five nuisance (trash) looks for Kevin to  | blobs | 11-15 | 0.0 | 0.0 | 0.7 | 8.4 | 0.9 | 0.0 | 0.1 |  | 57.3 | 10.0 | 2 | 3 | 0 |
| games | 467 | Blobs: wood grain under the grid makes the board | blobs | 11-15 | 0.0 | 0.0 | 0.8 | 2.3 | 0.2 | 0.0 | 0.1 |  |  | 3.4 | 6 | 7 | 0 |
| games | 468 | Blobs: sound on level-up and at run end | blobs | 11-15 | 0.0 | 0.0 | 0.8 | 3.3 | 0.5 | 0.0 | 0.1 |  |  | 4.6 | 4 | 4 | 0 |
| games | 469 | Blobs title: one cohesive forest render, bigger  | blobs | 11-15 | 0.0 | 0.0 | 1.0 | 3.1 | 0.1 | 0.0 | 0.2 |  | 63.0 | 4.2 | 1 | 1 | 0 |
| games | 470 | Blobs menus: real 3D buttons that squish on pres | blobs | 11-15 | 0.0 | 0.0 | 5.3 | 1.7 | 0.1 | 0.0 | 0.0 |  |  | 7.1 | 0 | 1 | 0 |
| games | 471 | Blobs: play view stays blurred after switching a | blobs | 11-15 | 0.0 | 0.1 | 0.7 | 4.1 | 0.9 | 0.0 | 0.1 |  |  | 5.8 | 2 | 2 | 0 |
| games | 472 | Blobs: round ghost blobs, and a drop guide that  | blobs | 11-15 | 0.0 | 0.1 | 0.8 | 6.0 | 0.9 | 0.0 | 0.1 |  |  | 7.8 | 3 | 3 | 0 |
| games | 473 | Blobs: five face sets for Kevin, and a random fa | blobs | 11-15 | 0.0 | 0.1 | 1.7 | 4.9 | 0.5 | 0.0 | 0.0 |  |  | 7.1 | 4 | 6 | 0 |
| games | 474 | Blobs versus: character bottom right on the grou | blobs | 11-15 | 0.0 | 0.1 | 1.2 | 7.7 | 0.7 | 0.0 | 0.1 |  |  | 9.6 | 6 | 7 | 0 |
| games | 475 | Blobs style: remove hold | blobs | 11-15 | 0.0 | 0.1 | 1.0 | 2.9 | 0.9 | 0.0 | 0.2 |  |  | 4.9 | 11 | 11 | 0 |
| games | 476 | Blobs: thumbnail without the baked logo, plus th | blobs | 11-15 | 0.0 | 0.3 | 0.7 | 1.5 | 0.1 | 0.0 | 0.1 |  |  | 2.6 | 2 | 3 | 0 |
| games | 477 | Blobs: frosted-glass (blurred) control buttons | blobs | 11-15 | 0.0 | 0.2 | 0.6 | 5.7 | 0.9 | 0.0 | 0.1 |  |  | 7.4 | 3 | 4 | 0 |
| games | 478 | Blobs: loading bar shows real progress instead o | blobs | 11-15 | 0.0 | 0.1 | 1.2 | 2.6 | 0.6 | 0.0 | 0.1 |  |  | 4.6 | 1 | 2 | 0 |
| games | 479 | Blobs: delete the score-attack mode | blobs | 11-15 | 0.0 | 0.2 | 1.2 | 5.3 | 0.3 | 0.0 | 0.1 |  |  | 7.0 | 5 | 6 | 0 |
| games | 480 | Blobs: Blobs/Blocks/Both screen first; five char | blobs | 11-15 | 0.0 | 0.1 | 8.3 | 1.3 | 0.3 | 0.0 | 0.0 |  | 56.9 | 10.0 | 0 | 1 | 0 |
| games | 492 | Blocks: rotating an L turned it into a T | blobs | 11-15 | 0.0 | 0.0 | 0.3 | 4.5 | 0.2 | 0.0 | 0.1 |  |  | 5.0 | 2 | 3 | 0 |
| games | 504 | Verify populated boards on touch screens | blobs |  | 0.1 | 1.8 | 0.3 | 0.1 | 0.3 | 0.0 | 0.1 |  |  | 2.6 | 0 | 2 | 0 |
| games | 508 | Improve the readability of the goo pop | blobs |  |  |  |  | 2.6 | 0.6 | 0.0 | 0.1 |  |  | 4.0 | 0 | 0 | 0 |
| games | 511 | Ground versus characters on scenery | blobs |  |  |  |  | 1.0 | 0.2 | 0.0 | 0.2 |  |  | 2.6 | 0 | 0 | 0 |
| games | 512 | Review the five blob face families | blobs |  |  |  |  | 1.2 | 0.2 | 0.0 | 0.2 |  | 58.6 | 1.9 | 0 | 0 | 0 |
| games | 514 | Ground portrait versus characters | blobs |  |  |  |  | 2.4 | 0.2 | 0.0 | 0.1 |  |  | 3.1 | 0 | 0 | 0 |
| games | 518 | Connect goo splash and extend its arcs | blobs |  |  |  |  | 1.1 | 0.2 | 0.0 | 0.1 |  |  | 1.8 | 0 | 0 | 0 |
| games | 520 | Finish Blobs cast pose and prop refinements | blobs |  | 0.5 | 0.0 | 0.6 | 2.6 | 0.1 | 0.0 | 0.1 |  |  | 3.9 | 3 | 3 | 1 |
| games | 521 | Verify Blobs versus shell capture after menu cha | blobs |  | 0.4 | 0.0 | 0.2 |  |  |  |  |  |  |  | 4 | 5 | 0 |
| games | 522 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 3 | 3 | 2 |
| games | 525 | Verify and refine goo clear motion | blobs |  | 0.5 | 0.0 | 0.4 | 1.0 | 0.1 | 0.0 | 0.1 |  |  | 2.0 | 1 | 2 | 0 |
| games | 528 | Continue Blobs cast pose and expression refineme | blobs |  | 0.0 | 0.0 | 0.8 | 1.5 | 0.2 | 0.0 | 0.1 |  |  | 2.6 | 2 | 4 | 0 |
| games | 529 | Blobs: Make the landscape board easier to read | blobs |  | 0.2 | 0.0 | 0.4 | 1.5 | 0.1 | 0.0 | 0.1 |  |  | 2.2 | 4 | 3 | 0 |
| games | 530 | Blobs: Give the play board frame more depth | blobs |  | 0.2 | 0.0 | 0.4 | 9.9 | 0.4 | 0.0 | 0.2 |  |  | 10.9 | 3 | 4 | 0 |
| games | 531 | Blobs: Give the board cells more definition | blobs |  | 0.2 | 0.0 | 0.3 | 2.5 | 0.1 | 0.0 | 0.1 |  |  | 3.1 | 4 | 4 | 0 |
| games | 532 | Blobs: Make the board lantern glow | blobs |  | 0.2 | 0.0 | 0.5 | 12.5 | 0.1 | 0.0 | 0.0 |  |  | 13.3 | 3 | 4 | 0 |
| games | 533 | Blobs: Improve the score and level signs | blobs |  | 0.2 | 0.0 | 0.5 | 0.6 | 0.2 | 0.0 | 0.1 |  |  | 1.5 | 3 | 4 | 0 |
| games | 540 | Blobs: Improve grid and portrait character visib | blobs |  |  |  |  | 0.2 | 0.1 | 0.0 | 0.1 |  |  | 0.6 | 0 | 0 | 0 |
| games | 541 | Continue Blobs cast expression and pose refineme | blobs |  |  |  |  | 0.1 | 0.4 | 0.0 | 0.1 |  | 50.3 | 1.2 | 0 | 0 | 0 |
| games | 544 | Blobs: soften board guide lines | blobs |  |  |  |  | 0.3 | 0.9 | 0.0 | 0.1 |  |  | 1.5 | 0 | 0 | 0 |
| games | 547 | Blobs: board takes the most room at every screen | blobs | 11-16 |  |  |  | 1.9 | 0.1 | 0.0 | 0.1 |  |  | 2.5 | 0 | 0 | 0 |
| games | 548 | Blobs: thumbnail as a key-art scene, not a gamep | blobs | 11-16 |  |  |  | 0.3 | 0.2 | 0.0 | 0.2 |  | 49.5 | 0.7 | 0 | 0 | 0 |
| games | 549 | Blobs: loading images to the standard spec (port | blobs | 11-16 | 0.0 | 0.0 | 0.4 | 0.9 | 0.1 | 0.0 | 0.2 |  | 48.7 | 1.5 | 8 | 8 | 0 |
| games | 557 | Blobs: keep landscape character clear of control | blobs |  | 0.0 | 0.0 | 0.2 | 0.2 | 0.1 | 0.0 | 0.1 |  |  | 0.6 | 1 | 2 | 0 |
| games | 559 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 3 | 2 | 2 |
| games | 560 | Blobs: make gameplay signs easier to read | blobs |  | 0.0 | 0.0 | 0.3 | 4.6 | 0.1 | 0.0 | 0.1 |  |  | 5.0 | 7 | 7 | 0 |
| games | 561 | Blobs: soften the playfield grid | blobs |  | 0.0 | 0.0 | 0.3 | 0.8 | 0.1 | 0.0 | 0.2 |  |  | 1.2 | 3 | 4 | 0 |
| games | 565 | Refine forest playfield tile detail | blobs |  | 0.3 | 0.0 | 0.2 | 0.9 | 0.3 | 0.0 | 0.1 |  |  | 1.6 | 3 | 6 | 0 |
| games | 566 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 5 | 3 | 3 |
| games | 568 | Blobs: soften the falling piece guide | blobs |  | 0.0 | 0.0 | 0.3 | 0.5 | 0.1 | 0.0 | 0.1 |  |  | 0.9 | 2 | 3 | 0 |
| games | 570 | Blobs: repair the clipped title play button | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 573 | Blobs: refine play frame wood and corners | blobs |  |  |  |  | 0.9 | 0.6 | 0.0 | 0.1 |  |  | 1.9 | 0 | 0 | 0 |
| games | 575 | Blobs: finish 3D menu controls and title verific |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 577 | Blobs: preserve lantern frame in glow | blobs |  |  |  |  | 0.0 | 0.1 | 0.0 | 0.0 |  |  | 0.5 | 0 | 0 | 0 |
| games | 582 | Blobs: concept-gap audit of the live build; file | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 583 | Blobs: declare data-gm-play-area on the board (g | blobs |  |  |  |  | 0.7 | 0.2 | 0.0 | 0.0 |  |  | 1.1 | 0 | 0 | 0 |
| games | 584 | Blobs: refine the play board timber frame | blobs |  |  |  |  | 1.1 | 0.1 | 0.0 | 0.1 |  |  | 1.5 | 0 | 0 | 0 |
| games | 585 | Blobs: refine the score and level signs | blobs |  | 0.0 | 0.0 | 0.3 | 0.1 | 0.1 | 0.0 | 0.0 |  | 32.3 | 0.4 | 44 | 35 | 0 |
| games | 591 | Verify Blobs play-area fill gate |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 592 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 4 | 3 | 2 |
| games | 593 | Blobs: enrich play frame timber detail | blobs |  | 0.1 | 0.0 | 0.2 | 0.9 | 0.3 | 0.0 | 0.0 |  |  | 1.5 | 6 | 4 | 0 |
| games | 594 | Blobs: add depth to the board cells | blobs |  | 0.2 |  |  | 3.1 | 0.3 | 0.0 | 0.1 |  |  | 6.2 | 0 | 0 | 0 |
| games | 595 | Blobs: make the next piece preview readable | blobs |  | 0.2 | 0.0 | 0.3 | 1.1 | 0.1 | 0.0 | 0.1 |  |  | 1.7 | 1 | 2 | 0 |
| games | 596 | Blobs: refine the board lantern | blobs |  | 0.2 |  |  | 3.9 | 1.7 | 0.0 | 0.1 |  |  | 8.5 | 0 | 0 | 0 |
| games | 598 | Blobs: refine carved sign finish | blobs |  | 0.0 | 0.0 | 0.2 | 0.6 | 0.1 | 0.0 | 0.0 |  |  | 0.9 | 2 | 2 | 0 |
| games | 603 | Blobs: give the mode screen a heading and charac | blobs |  |  |  |  | 1.2 | 0.1 | 0.0 | 0.1 |  | 28.9 | 1.6 | 0 | 0 | 0 |
| games | 606 | Blobs: concept-gap audit of the live build; file | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 610 | Blobs: measure and tune mobile antialiasing cost | blobs |  |  |  |  | 0.2 | 0.3 | 0.0 | 0.1 |  |  | 0.8 | 0 | 0 | 0 |
| games | 611 | Blobs: fill usable height with the play board | blobs |  |  |  |  | 3.9 | 0.1 | 0.0 | 0.1 |  |  | 4.5 | 0 | 0 | 0 |
| games | 612 | Blobs: keep the play character visible | blobs |  |  |  |  | 4.2 | 0.6 | 0.0 | 0.1 |  |  | 5.4 | 0 | 0 | 0 |
| games | 613 | Blobs: make the next-piece preview more readable | blobs |  |  |  |  | 1.8 | 0.2 | 0.0 | 0.1 |  |  | 2.5 | 0 | 0 | 0 |
| games | 614 | Blobs: clarify the landing indicator | blobs |  |  |  |  | 2.3 | 0.1 | 0.0 | 0.1 |  |  | 2.7 | 0 | 0 | 0 |
| games | 622 | Blobs: smooth mobile character silhouettes | blobs |  | 0.4 | 0.0 | 0.2 | 1.9 | 0.1 | 0.0 | 0.1 |  | 24.4 | 2.5 | 14 | 11 | 0 |
| games | 625 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.1 |  |  |  |  |  |  |  |  | 2 | 2 | 1 |
| games | 626 | Blobs: refine lantern bracket and glow | blobs |  | 0.0 | 0.0 | 0.2 | 3.8 | 0.4 | 0.0 | 0.1 |  |  | 4.5 | 14 | 10 | 0 |
| games | 627 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 2 | 3 | 1 |
| games | 632 | Improve solo character readability and grounding | blobs |  |  |  |  | 1.6 | 0.2 | 0.0 | 0.1 |  |  | 2.2 | 0 | 0 | 0 |
| games | 634 | Blobs: piece-choice cards stretch the pill-butto | blobs | 11-17 |  |  |  | 1.4 | 0.8 | 0.0 | 0.1 |  | 19.7 | 2.5 | 0 | 0 | 0 |
| games | 635 | Blobs: never cover the board; portrait HUD in a  | blobs | 11-17 |  |  |  | 2.9 | 0.2 | 0.0 | 0.1 |  | 18.8 | 3.4 | 0 | 0 | 0 |
| games | 638 | Mark Blobs rendering layers as allowed board ove | blobs |  |  |  |  | 0.1 | 0.4 | 0.0 | 0.1 |  |  | 0.7 | 0 | 0 | 0 |
| games | 642 | Keep the board lantern visible on narrow portrai | blobs |  |  |  |  | 4.2 | 27.4 | 0.0 | 0.1 |  |  | 31.9 | 0 | 0 | 0 |
| games | 644 | Blobs trailer: snippets of every variety (Blobs, | blobs | 11-17 |  |  |  | 4.5 | 0.1 | 0.0 | 0.1 |  | 12.8 | 5.6 | 0 | 0 | 0 |
| games | 645 | Blobs: character quotes (select, combo/tetris, V | blobs | 11-17 |  |  |  | 0.6 | 0.2 | 0.0 | 0.1 |  | 35.2 | 1.1 | 0 | 0 | 0 |
| games | 652 | Blobs: concept-gap audit of the live build; file | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 654 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 1.1 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 661 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 1.3 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 663 | Blobs: back and settings buttons are tiny squash | blobs |  |  |  |  | 1.1 | 43.6 | 0.0 | 14.4 | 1.5 | 11.4 | 265.8 | 0 | 0 | 0 |
| games | 664 | Blobs: Both mode draws the Blocks board twice on | blobs |  | 0.0 | 3.4 | 2.3 | 2.8 | 2.0 | 0.0 | 0.1 |  |  | 10.4 | 9 | 8 | 0 |
| games | 665 | Keep the solo character clear of the board frame | blobs |  | 0.0 | 0.0 | 1.7 | 1.0 | 0.1 | 0.0 | 0.1 |  |  | 2.9 | 1 | 2 | 0 |
| games | 667 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 2.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 671 | Blobs tablet portrait: 9-slice HUD plaques (no s | blobs | 11-17 | 0.0 | 0.0 | 0.2 | 2.4 | 6.6 | 0.0 | 0.1 |  |  | 9.3 | 7 | 9 | 0 |
| games | 674 | Blobs Both mode: Fusion rules (blocks sink throu | blobs | 11-17 | 0.0 | 18.2 | 2.8 | 0.0 | 0.4 | 0.0 | 0.1 |  |  | 21.5 | 4 | 6 | 0 |
| games | 676 | Blobs: add description and tags to the manifest  | blobs | 11-17 | 0.2 | 0.1 | 0.7 | 0.0 | 0.1 | 0.0 | 0.1 |  |  | 1.2 | 0 | 2 | 0 |
| games | 678 | Blobs: revert the blob look and faces changed al | blobs | 11-17 | 0.0 | 0.1 | 1.6 | 0.0 | 2.0 | 0.0 | 0.1 |  | 0.2 | 3.8 | 4 | 7 | 0 |
| games | 683 | Blobs: a restored save returns to the title inst | blobs | 11-17 | 0.2 | 0.0 | 0.4 | 0.0 | 0.1 | 0.0 | 0.1 |  |  | 0.7 | 0 | 1 | 0 |
| games | 684 | Blobs: background-return spec stays on the title | blobs |  | 0.2 | 0.0 | 0.4 | 0.0 | 0.3 | 0.0 | 0.1 |  |  | 0.9 | 0 | 2 | 0 |
| games | 687 | Blobs versus landscape: bigger P2-4 boards, oppo | blobs | 11-18 | 0.0 | 0.0 | 1.4 | 2.1 | 1.2 | 0.0 | 0.1 |  |  | 4.7 | 6 | 5 | 1 |
| games | 688 | Blobs menus: character select frame/overflow/but | blobs | 11-18 | 0.0 | 0.0 | 2.9 | 4.2 | 2.5 | 0.0 | 0.1 |  |  | 9.7 | 6 | 6 | 0 |
| games | 693 | Blobs versus: keep boards visible under the roun | blobs |  | 0.0 | 0.0 | 0.7 | 3.1 | 1.5 | 0.0 | 0.1 |  | 8.5 | 5.3 | 3 | 5 | 0 |
| games | 697 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 698 | Hide host Pause on Blobs menu screens | blobs |  | 0.0 | 0.1 | 0.6 | 207.8 |  |  |  |  |  |  | 1 | 2 | 0 |
| games | 705 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 707 | Blobs menus: mode pick, phone-landscape board si | blobs |  | 0.0 | 0.0 | 1.9 | 1.3 | 1.3 | 0.0 | 0.1 |  | 4.2 | 4.7 | 7 | 13 | 0 |
| games | 709 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 710 | Blobs versus: opponent board floats loose and ti | blobs |  |  |  |  | 2.6 | 33.7 | 0.0 | 22.8 | 1.5 | 19.8 | 236.4 | 0 | 0 | 0 |
| games | 711 | Blobs: round-start GO overflows the board | blobs |  |  |  |  | 13.5 | 30.6 | 0.0 | 14.4 | 1.5 | 11.4 | 244.8 | 0 | 0 | 0 |
| games | 713 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 716 | Blobs: address portrait board clearance and shel | blobs |  | 0.2 | 0.0 | 0.3 | 1.0 | 0.1 | 0.0 | 0.1 |  |  | 1.6 | 2 | 4 | 0 |
| games | 720 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 723 | Blobs VS Blocks: rename the game and pick a new  | blobs | 11-18 | 0.0 | 0.0 | 0.3 | 0.3 | 0.3 | 0.0 | 0.2 |  | 0.2 | 0.9 | 4 | 4 | 0 |
| games | 739 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 3 | 3 | 1 |
| games | 740 | Blobs: position NEXT label inside its plaque | blobs |  | 0.5 | 0.0 | 0.3 | 2.7 | 1.3 | 0.0 | 0.2 |  |  | 4.8 | 2 | 4 | 0 |
| games | 744 | Complete Both mode Fusion parity | blobs |  | 1.6 |  |  | 12.5 | 0.3 | 0.0 | 0.2 |  | 16.9 | 23.2 | 0 | 0 | 0 |
| games | 746 | Blobs: verify selected face expressions in the h |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 752 | Dusk Helm loading screen: mocks with the logo, t | dusk-helm | 11-19 | 0.0 | 0.4 | 0.4 | 0.0 | 0.4 | 0.0 | 2.1 |  | 0.7 | 1.1 | 0 | 2 | 0 |
| games | 753 | Dusk Helm music: Kevin assigns tracks per screen | dusk-helm | 11-19 | 0.0 | 0.3 | 0.3 | 26.2 | 15.0 | 0.0 | 0.4 |  |  | 41.7 | 0 | 1 | 0 |
| games | 754 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.7 |  |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 765 | Blobs: declare inputs.touch self before the host | blobs |  | 0.0 | 0.0 | 0.1 | 0.5 | 0.1 | 0.0 | 0.1 |  |  | 0.7 | 1 | 2 | 0 |
| games | 768 | Vendor the SmallScaleInt adapter for instance ga | blobs |  | 0.1 | 0.4 | 0.3 | 0.2 | 1.1 | 0.0 | 3.3 |  |  | 2.0 | 2 | 5 | 0 |
| games | 784 | Blobs fusion test times out under local CI load | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 803 | Investigate Blobs test timeouts in local CI | blobs |  | 0.0 | 0.1 | 0.1 | 0.1 | 1.3 | 0.0 | 0.3 |  |  | 1.6 | 1 | 5 | 0 |
| games | 814 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 1 | 3 | 0 |
| games | 817 | Blobs tests flake under host load (invariants I2 | blobs |  | 0.0 | 0.0 | 0.2 | 0.1 | 0.4 | 0.0 | 0.1 |  |  | 0.8 | 1 | 12 | 0 |
| games | 819 | Blobs: stop stretching the top plaques on tablet | blobs |  | 0.2 | 0.0 | 0.3 | 0.6 | 202.8 | 0.0 | 22.8 | 1.5 | 19.8 | 203.8 | 3 | 8 | 0 |
| games | 820 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 1 | 2 | 0 |
| games | 824 | Dusk Helm: make the skeleton pass gm check (Menu | dusk-helm |  | 0.1 | 0.6 | 0.2 | 10.9 | 2.2 | 0.0 | 0.1 |  |  | 14.0 | 3 | 4 | 0 |
| games | 827 | Blobs: concept-gap audit of the live build; file | blobs |  | 0.0 | 0.0 |  |  |  |  |  |  |  |  | 0 | 1 | 2 |
| games | 828 | Give the Ranger crossbow build a crossbow appear | dusk-helm |  |  |  |  | 2.0 | 37.5 | 0.0 | 0.5 |  |  | 51.6 | 0 | 0 | 0 |
| games | 830 | Integrate playable death recovery | dusk-helm |  |  |  |  | 1.0 | 18.5 | 0.0 | 0.5 |  |  | 30.9 | 0 | 0 | 0 |
| games | 831 | Give the Warrior two-handed equipment a distinct | dusk-helm |  |  |  |  | 1.1 | 22.1 | 0.0 | 0.2 |  |  | 34.5 | 0 | 0 | 0 |
| games | 832 | Add the HD Paladin Warrior upgrade appearance | dusk-helm |  |  |  |  | 28.8 | 4.0 | 0.0 | 0.5 |  |  | 48.7 | 0 | 0 | 0 |
| games | 833 | Integrate Warrior combat into the Dusk Helm game | dusk-helm |  |  |  |  | 10.9 | 5.2 | 0.0 | 0.2 |  |  | 33.7 | 0 | 0 | 0 |
| games | 834 | Investigate Blobs test timeouts in local CI | blobs |  | 0.1 | 5.7 | 0.2 | 0.2 | 1.9 | 0.0 | 0.3 |  |  | 8.1 | 1 | 5 | 0 |
| games | 836 | Dusk Helm: transparent logo and a games-list thu | dusk-helm |  | 0.0 | 1.8 | 0.5 | 6.3 | 4.6 | 0.0 | 0.2 |  |  | 13.2 | 31 | 30 | 1 |
| games | 841 | Preserve Both-mode attack components through rou | blobs |  | 5.1 | 6.7 | 0.2 | 0.3 | 10.3 | 0.0 | 0.1 |  | 0.2 | 22.5 | 0 | 1 | 0 |
| games | 848 | Dusk Helm: move maps to 128x64 cells so the core | dusk-helm |  | 0.0 | 0.1 | 0.4 | 1.0 | 5.2 | 0.0 | 1.7 |  | 1.7 | 6.7 | 1 | 16 | 0 |
| games | 865 | RestoreBound: card art and logo from the game's  | restorebound |  |  |  |  | 4.1 | 8.1 | 0.0 | 0.0 |  |  | 14.9 | 0 | 0 | 0 |
| games | 878 | Mock: Dusk Helm forest clearing with HD-2D light | dusk-helm | 11-21 |  |  |  | 0.2 | 4.4 | 0.0 | 0.2 |  |  | 6.2 | 0 | 0 | 0 |
| games | 881 | Blobs: enlarge plaque values and match target si | blobs |  |  |  |  | 1.7 | 56.2 | 0.0 | 2.2 | 1.5 | 0.4 | 181.9 | 0 | 0 | 0 |
| games | 885 | Prototype: Dusk Helm town scene with HD-2D light | dusk-helm | 11-21 |  |  |  | 0.0 | 21.2 | 0.0 | 0.1 | 0.1 |  | 42.3 | 0 | 0 | 0 |
| games | 886 | Prototype: Dusk Helm field scene with HD-2D ligh | dusk-helm | 11-21 |  |  |  | 0.0 | 20.2 | 0.0 | 0.6 | 0.1 |  | 40.6 | 0 | 0 | 0 |
| games | 887 | Prototype: Dusk Helm dungeon scene with HD-2D li | dusk-helm | 11-21 |  |  |  | 4.0 | 10.2 | 0.0 | 0.7 | 0.1 |  | 35.6 | 0 | 0 | 0 |
| games | 889 | Mock: Dusk Helm attack effects for the three her | dusk-helm | 11-22 |  |  |  | 0.0 | 5.3 | 0.0 | 0.2 |  |  | 8.7 | 0 | 0 | 0 |
| games | 890 | Dusk Helm: hero sprite sets and animation state  | dusk-helm | 11-22 13:10 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 891 | Dusk Helm: real-time 3D heroes with a pixel pass | dusk-helm | 11-22 13:10 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 892 | Map maker proof: mock → agent scene → HD-2D → Ke | dusk-helm | 11-22 |  |  |  | 0.2 | 0.2 | 0.0 | 0.2 | 0.8 | 0.6 | 127.9 | 0 | 0 | 0 |
| games | 897 | Dusk Helm: draw scene ground with the adapter's  | dusk-helm | 11-22 |  |  |  | 0.1 | 29.0 | 0.0 | 0.6 | 0.1 |  | 34.4 | 0 | 0 | 0 |
| games | 909 | Dusk Helm: load the goblin cave from its scene d | dusk-helm |  | 89.2 | 0.1 | 1.2 | 0.4 | 3.3 | 0.0 | 0.1 | 0.2 | 0.2 | 94.2 | 1 | 2 | 0 |
| games | 917 | Dusk Helm: add the games-list description and re | dusk-helm | 11-22 | 7.1 | 0.0 | 0.8 | 0.0 | 3.3 | 0.0 | 0.3 | 0.1 | 0.2 | 11.2 | 0 | 2 | 0 |
| games | 924 | Dusk Helm: menus work with the on-screen control | dusk-helm | 11-23 | 2.1 | 0.1 | 1.4 | 0.9 | 2.6 | 0.0 | 0.5 | 0.1 |  | 7.1 | 4 | 4 | 0 |
| games | 926 | Goblin Cellar: move the inline cache-worker scri | blobs |  | 1.3 | 0.3 | 0.5 | 0.0 | 3.4 | 0.0 | 0.4 | 0.0 | 0.2 | 5.4 | 0 | 2 | 0 |
| games | 927 | Dusk Helm: declare playable-slice scenarios | blobs |  | 0.9 | 1.0 | 1.3 | 0.1 | 1.7 | 0.0 | 0.3 | 0.1 | 0.2 | 5.0 | 0 | 1 | 0 |
| games | 928 | Blobs: declare playable-slice scenarios | blobs |  | 0.9 | 1.0 | 0.7 | 0.7 | 1.8 | 0.0 | 0.1 | 0.1 | 0.2 | 5.0 | 0 | 1 | 0 |
| games | 929 | Goblin Cellar: declare playable-slice scenarios | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 930 | RestoreBound: declare playable-slice scenarios | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 932 | Dusk Helm: shorten first load in the app shell | dusk-helm |  | 0.0 | 2.5 | 1.4 | 0.0 | 0.9 | 0.0 | 0.5 | 0.1 | 0.2 | 4.8 | 1 | 1 | 0 |
| games | 938 | Blobs sandbox.spec: tap-to-rotate check fails on | blobs |  | 0.1 | 0.7 | 1.1 | 0.0 | 0.9 | 0.0 | 0.1 | 3.1 | 0.2 | 2.7 | 0 | 1 | 0 |
| games | 940 | Blobs: drop its own menu button look (playMenuBu | blobs |  | 0.1 | 2.5 | 0.7 | 0.0 | 1.1 | 0.0 | 4.7 | 16.2 | 0.1 | 4.4 | 2 | 2 | 0 |
| games | 945 | Dusk Helm: hide touch controls on title and load | dusk-helm |  | 0.1 | 0.5 | 3.2 | 97.3 | 14.7 | 0.0 | 25.0 | 1.8 | 19.8 | 115.8 | 2 | 3 | 0 |
| games | 949 | Dusk Helm: keep townsfolk out of the touch-butto | dusk-helm |  | 0.5 | 5.7 | 1.1 | 49.5 | 8.5 | 0.0 | 0.5 | 4.8 | 0.2 | 65.3 | 3 | 5 | 0 |
| games | 950 | Blobs: I8 determinism and cast-clearance tests t | blobs |  | 0.0 | 5.1 | 0.5 | 0.0 | 2.8 | 0.0 | 0.2 | 12.5 | 0.3 | 8.3 | 0 | 2 | 0 |
| games | 952 | Dusk Helm select: class label touches the appear | dusk-helm |  | 0.0 | 6.1 | 0.3 | 0.0 | 0.6 | 0.0 | 0.6 | 4.5 | 0.3 | 7.0 | 0 | 1 | 0 |
| games | 954 | Dusk Helm select: horse cut off at the top on ta | dusk-helm |  | 1.1 |  |  | 1.3 | 8.3 | 0.0 | 0.3 | 5.8 | 0.1 | 62.0 | 0 | 0 | 0 |
| games | 955 | Forest HD-2D document for the lighting panel | dusk-helm | 11-22 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 956 | Blobs: enlarge the NEXT plaque preview blobs | blobs |  | 0.0 | 4.1 | 2.5 | 1.9 | 52.3 | 0.0 | 0.1 | 0.3 |  | 60.8 | 3 | 5 | 0 |
| games | 962 | Dusk Helm: mana orb, potion pour and ghost band  | dusk-helm |  | 0.2 | 0.7 | 0.9 | 40.0 | 15.0 | 0.0 | 0.3 | 5.8 |  | 56.9 | 5 | 4 | 1 |
| games | 969 | Dusk Helm: safe day, darkening dusk journey to t | dusk-helm | 11-24 02:00 | 0.0 | 2.7 | 35.8 | 58.5 | 16.2 | 0.0 | 16.7 | 1.8 |  | 113.2 | 1 | 1 | 0 |
| games | 972 | Dusk Helm: orbs-above-controls follow-ups (contr | dusk-helm |  | 0.2 | 2.9 | 90.2 |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 976 | Dusk Helm: in-engine asset gallery scenario (pix | dusk-helm | 11-24 04:15 | 0.0 | 1.5 | 0.8 | 0.0 | 2.6 | 0.0 | 0.3 | 5.9 | 0.4 | 4.9 | 1 | 2 | 0 |
| games | 979 | Dusk Helm: river and water banks with dirt, sand | dusk-helm | 11-24 06:30 | 0.0 | 0.2 | 0.2 | 0.1 | 2.3 | 0.0 | 0.3 | 5.9 |  | 2.9 | 3 | 4 | 0 |
| games | 980 | Dusk Helm: rocky terrain with small cliffs and l | dusk-helm | 11-24 06:40 | 0.0 | 0.9 | 0.2 | 0.0 | 1.7 | 0.0 | 0.3 | 5.9 |  | 2.8 | 2 | 2 | 0 |
| games | 983 | Dusk Helm: lit dark scenes (goblin cave, lantern | dusk-helm |  | 0.0 | 1.0 | 2.8 | 0.1 | 2.9 | 0.0 | 0.2 | 1.9 | 0.2 | 6.8 | 0 | 2 | 0 |
| games | 985 | Dusk Helm: retry the campsite scene import when  | dusk-helm |  | 0.1 | 1.3 | 0.3 | 0.0 | 1.6 | 0.0 | 0.4 | 4.4 | 1.6 | 3.3 | 0 | 1 | 0 |
| games | 988 | Dusk Helm: declare an icon for each touch button | dusk-helm | 11-24 | 0.6 | 2.9 | 0.3 | 0.0 | 1.8 | 0.0 | 0.1 | 1.9 | 0.2 | 5.5 | 0 | 1 | 0 |
| games | 989 | RestoreBound: check and X icons on the touch but | blobs | 11-24 | 0.5 | 3.2 | 0.5 | 0.0 | 1.3 | 0.0 | 0.3 | 0.1 | 0.2 | 5.5 | 0 | 1 | 0 |
| games | 992 | Blobs: check delighted and scared faces and face | blobs |  | 0.3 | 3.4 | 46.9 |  |  |  |  |  |  |  | 0 | 1 | 0 |
| games | 994 | Dusk Helm: item library from Kevin's approved Ka | dusk-helm |  | 0.0 | 1.0 | 2.5 | 0.0 | 3.9 | 0.0 | 0.1 | 0.1 |  | 7.5 | 0 | 1 | 0 |
| games | 996 | Blobs: try jiggle physics on the goo blobs (squa | blobs | 11-24 10:12 | 0.0 | 0.4 | 47.8 | 0.8 | 47.4 | 0.0 | 22.8 | 1.5 | 19.8 | 96.3 | 0 | 1 | 0 |
| games | 1000 | Dusk Helm: Effekseer fire, cast spark and legend | dusk-helm |  | 0.5 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1001 | Dusk Helm: new Hivemind/Leartes assets in engine | dusk-helm | 11-24 12:40 | 37.4 | 0.3 | 2.3 | 32.0 | 2.2 | 0.0 | 0.4 | 0.1 | 0.5 | 74.2 | 1 | 2 | 0 |
| games | 1006 | Dusk Helm: fields fight follow-ups (co-op seats, | dusk-helm |  | 0.2 | 28.1 | 1.7 | 75.9 | 6.7 | 0.0 | 4.4 | 1.8 | 0.4 | 112.7 | 3 | 4 | 0 |
| games | 1008 | Dusk Helm: proposed encampment redesign from map | dusk-helm | 11-24 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1009 | Dusk Helm: first cave dungeon layout from map in | dusk-helm | 11-24 | 0.0 |  |  | 0.0 | 0.4 | 0.0 | 0.1 | 0.2 |  | 43.7 | 0 | 0 | 0 |
| games | 1010 | Dusk Helm: populate the first cave with enemies  | dusk-helm | 11-25 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1011 | RestoreBound: replace the hand-drawn art with a  | restorebound | 11-25 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1012 | RestoreBound: gameplay polish — exits spawn you  | restorebound | 11-25 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1018 | Blobs: separate HOLD preview from its label | blobs |  | 0.1 | 2.7 | 0.4 | 23.2 | 3.5 | 0.0 | 0.1 | 0.2 | 0.2 | 29.9 | 0 | 1 | 0 |
| games | 1021 | Dusk Helm: Play never appears on the title (bar  | dusk-helm |  | 0.0 | 1.1 | 0.8 | 1.3 | 12.6 | 0.0 | 0.1 | 3.6 | 0.2 | 15.8 | 2 | 3 | 0 |
| games | 1025 | Blobs online versus: verify a real two-phone mat | blobs | 11-25 | 0.0 | 1.9 | 0.3 | 0.2 | 0.5 | 0.0 | 0.1 | 0.2 | 0.3 | 2.9 | 2 | 2 | 0 |
| games | 1027 | Dusk Helm: marketing hero loop — warrior in the  | dusk-helm | 11-25 | 0.0 | 0.7 | 0.6 | 22.2 | 4.4 | 0.0 | 0.3 | 0.1 | 0.2 | 27.9 | 17 | 14 | 0 |
| games | 1028 | Fail shell capture when the game stays on loadin | blobs |  | 0.1 | 1.0 |  |  |  |  |  |  |  |  | 1 | 2 | 2 |
| games | 1036 | Verify Dusk Helm camp movement, fire and audio |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1039 | Dusk Helm: verify settled portrait title and cap | dusk-helm |  | 0.1 | 0.1 | 0.9 | 0.8 | 5.7 | 0.0 | 0.1 | 4.2 | 0.1 | 7.5 | 8 | 11 | 0 |
| games | 1044 | Dusk Helm VFX bake-off: Effekseer vs code-drawn  | dusk-helm | 11-26 | 0.0 | 3.1 | 1.1 | 61.7 | 6.4 | 0.0 | 4.4 | 1.8 |  | 72.4 | 2 | 3 | 0 |
| games | 1050 | Epic: Dusk Helm combat system | dusk-helm | 11-26 | 0.0 |  |  | 0.0 | 0.4 | 0.0 | 0.1 | 0.9 | 0.2 | 0.5 | 0 | 0 | 0 |
| games | 1052 | Combat system prototype: playable arena slice | dusk-helm | 11-26 | 0.0 | 0.8 | 2.1 | 22.8 |  |  |  |  |  |  | 6 | 6 | 0 |
| games | 1056 | Dusk Helm P0: hero ignores input after entering  | dusk-helm |  | 0.0 | 0.8 | 0.5 | 0.9 | 0.7 | 0.0 | 0.1 | 0.2 | 0.2 | 2.9 | 3 | 3 | 0 |
| games | 1062 | Blobs Endless journey on prod, in `qa-game-play` | blobs |  | 0.0 | 0.0 | 0.5 | 1.1 | 0.1 | 0.0 | 0.1 | 0.2 | 0.2 | 1.8 | 3 | 3 | 0 |
| games | 1063 | Blobs versus CPU journey on prod, in `qa-game-pl | blobs |  | 0.0 | 0.0 | 0.8 | 0.6 | 0.3 | 0.0 | 0.1 | 0.2 | 0.2 | 1.8 | 5 | 4 | 0 |
| games | 1065 | Dusk Helm screenshot timeout and settled capture | blobs |  | 0.1 | 0.4 | 0.3 | 1.0 | 0.2 | 0.0 | 0.2 | 0.2 | 0.3 | 2.0 | 4 | 4 | 0 |
| games | 1069 | Investigate slow merchant startup in landscape | blobs |  | 0.0 | 0.2 | 1.3 | 0.2 | 0.6 | 0.0 | 0.1 | 0.2 | 0.1 | 2.3 | 0 | 1 | 0 |
| games | 1076 | Finish Dusk Helm field review media |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1085 | Resume review scenarios from isolated cloud save | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1087 | Blobs garbage: research chain scaling, fix the C | blobs | 11-26 |  |  |  | 23.9 | 6.6 | 0.0 | 22.8 | 1.5 | 19.8 | 31.4 | 0 | 0 | 0 |
| games | 1088 | Dusk Helm: pixel-art UI variants (Start, loading | dusk-helm | 11-26 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1090 | Improve CPU opponent character scale and groundi | blobs |  |  |  |  | 0.9 | 37.9 | 0.0 | 14.4 | 1.5 | 11.4 | 39.6 | 0 | 0 | 0 |
| games | 1094 | Improve CPU opponent readability on portrait pho | blobs |  | 0.1 | 0.0 | 0.3 | 14.9 | 33.7 | 0.0 | 2.2 | 1.5 |  | 49.1 | 11 | 9 | 0 |
| games | 1102 | Dusk Helm: combat arena in the editor (spawn/cle | dusk-helm | 11-27 | 0.0 |  |  |  |  |  |  |  |  |  | 1 | 0 | 0 |
| games | 1107 | Complete arena combat effects and equipment pres | blobs |  | 0.2 | 0.0 | 2.5 |  |  |  |  |  |  |  | 11 | 10 | 4 |
| games | 1117 | Blobs: use the standard host Back button | blobs |  | 0.5 | 0.7 | 0.3 | 9.7 | 17.8 | 0.0 | 2.2 | 1.5 | 0.4 | 28.9 | 1 | 2 | 0 |
| games | 1118 | Dusk Helm: use the standard host Back button | blobs |  | 0.5 | 1.4 | 0.7 | 8.2 | 6.0 | 0.0 | 16.7 | 1.8 | 11.4 | 16.7 | 1 | 2 | 0 |
| games | 1125 | Blobs VS Blocks: rebuild the UI to the approved  | blobs |  | 0.0 | 0.0 | 2.5 | 18.0 | 6.0 | 0.0 | 1.7 | 1.5 |  | 26.6 | 1 | 2 | 0 |
| games | 1131 | Goblin Cellar: stairs down behind a plank door t | goblin-cellar | 11-28 | 0.4 | 0.8 | 2.2 | 16.8 | 0.1 | 0.0 | 0.0 | 0.3 | 1.4 | 20.4 | 0 | 1 | 0 |
| games | 1132 | Goblin Cellar: Claude Design pass for the new UI | goblin-cellar | 11-28 |  |  |  | 0.0 | 0.1 | 0.0 | 0.1 | 0.2 | 1.3 | 19.1 | 0 | 0 | 0 |
| games | 1133 | Goblin Cellar: build the new UI from the Claude  | goblin-cellar |  | 0.0 |  |  | 1.5 | 0.3 | 0.0 | 0.1 | 0.4 | 0.1 | 21.1 | 0 | 0 | 0 |
| games | 1134 | Blobs faces: four complete cuter face families a | blobs | 11-28 | 0.0 |  |  | 0.2 | 4.7 | 0.0 | 14.4 | 1.5 |  | 5.8 | 0 | 0 | 0 |
| games | 1135 | Blobs faces: build Kevin's picked face family fa | blobs |  |  |  |  | 0.4 |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1136 | Blobs faces: reactive animation (look up and win | blobs | 11-28 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1137 | Blobs garbage: reproduce Kevin's CPU combo case, | blobs |  | 0.0 | 0.1 | 2.2 | 5.0 | 0.5 | 0.0 | 12.4 | 1.5 | 9.4 | 7.9 | 0 | 1 | 0 |
| games | 1138 | Blobs online: prove a full 3-player match in thr | blobs |  | 0.0 |  |  | 0.1 | 4.4 | 0.0 | 14.4 | 1.5 | 11.4 | 5.8 | 0 | 0 | 0 |
| games | 1147 | Dusk Helm: goblin cave and physics cards use und | dusk-helm |  | 0.5 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1148 | Dusk Helm publish: 8 lock entries give one sprit | dusk-helm |  | 0.0 | 3.5 | 0.7 | 0.0 | 0.5 | 0.0 | 11.8 | 1.8 | 6.5 | 4.8 | 1 | 2 | 0 |
| games | 1150 | Blobs: controller-only menus (down = B with back | blobs | 11-28 | 0.0 | 3.6 | 0.7 | 1.0 |  |  |  |  |  |  | 2 | 2 | 0 |
| games | 1152 | Blobs garbage: published-app proof and unsourced | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1156 | Dusk Helm item library: only low-poly items that | dusk-helm | 11-29 | 0.0 |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1159 | Blobs CPU opponent size on portrait phones | blobs |  | 0.5 | 0.0 |  |  |  |  |  |  |  |  | 2 | 3 | 0 |
| games | 1163 | Blobs: finish Glass Grove fonts and portrait HOL |  |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1172 | restorebound: release boundary refuses committed | restorebound |  | 0.0 | 0.0 | 0.2 | 0.1 | 0.5 | 0.0 | 0.1 | 0.6 | 0.5 | 0.7 | 1 | 1 | 0 |
| games | 1182 | Blobs title: centred pulsing "Tap for sound" | blobs | 11-29 | 0.0 | 0.0 | 0.5 | 0.6 |  |  |  |  |  |  | 5 | 4 | 0 |
| games | 1183 | Goblin Cellar: replace the 👺 emoji with the in-g | goblin-cellar | 11-29 | 0.0 | 0.0 | 0.3 | 0.5 |  |  |  |  |  |  | 4 | 4 | 0 |
| games | 1184 | Goblin Cellar: use Kevin's logo; thumbnails and  | goblin-cellar | 11-29 | 0.0 | 0.1 | 0.2 | 0.2 |  |  |  |  |  |  | 2 | 2 | 0 |
| games | 1188 | Goblin Cellar: add run scores and scoreboard | blobs |  |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
| games | 1189 | Goblin Cellar: run score (fastest wins), coin dr | goblin-cellar | 11-29 |  |  |  |  |  |  |  |  |  |  | 0 | 0 | 0 |
