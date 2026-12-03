# Games lane retrospective: Open-Games, 2026-11-03 → 2026-12-03

Lane 3 of the retrospective (see `README.md`). It covers the games repo
([its-everdred/open-games](https://github.com/its-everdred/open-games)), its five games (Blobs VS Blocks, Dusk Helm,
Goblin Cellar, RestoreBound, House of Loki), the merge → publish → post-deploy QA pipeline, game CI, the asset pipeline
as games use it, and the coupling between games and the OGM core. Fleet operations are in `ops.md` and the core code
in `core.md`; where a theme crosses lanes this file gives the games side only.

Links: `OG #n` = `https://github.com/its-everdred/open-games/issues/n` (issues and PRs share numbers there),
`core #n` = `https://github.com/its-everdred/open-game-maker/issues/n`.

## Sources and method

- **Tracker:** every Open-Games issue (525) and PR (833) from `gh issue/pr list --state all`, with labels and comment
  bodies (5,022 comments; 4,993 by the shared agent/Executor identity). Comment counts are capped at 100 per issue by
  the API, so the busiest threads are undercounted. Patterns were found with keyword greps over comment bodies; the
  longest threads (OG #264, #286, #1259) were read in full, the rest by title and matched lines.
- **Pipeline logs** (Executor directory): 859 `og-merge-<pr>.log`, 88 `og-merge-batch-*.log` (the batch merge queue,
  from 2026-11-23), 24 `og-publish-*.log`, `qa-review-hook.log`, `mock-broker.log` (4,710 lines, 2026-11-07 → 12-02),
  and the post-deploy play-check logs (52 runs, `~/.local/state/ogm/qa/game-play/`).
- **Inbox:** the Executor's `aiur-replies.md` (318 `HS_ATTENTION` lines; it is rotated, so it holds about the last 24 h
  only) and the hourly meta logs in `docs/meta/` (508 files) for older incidents.
- **Code:** `origin/main` of Open-Games (4,074 commits, first 2026-11-03), `vendor/core.json`, each game's
  `assets.lock.json`.
- "estimate" marks every number that is not a direct count.

## Scale

| Measure | Value |
|---|---|
| Life of the repo | 30 days (2026-11-03 → 2026-12-03) |
| Issues | 525 (440 closed, 85 open) |
| PRs | 833 (792 merged, 19 closed unmerged, 22 open); open → merge median 1.1 h, p90 17 h, max 347 h |
| Merged PRs by owner | Blobs 373, core bumps 219, Dusk Helm 161, Goblin Cellar 33, RestoreBound 14, House of Loki 7, other 26 |
| Issues per game (closed: median / p90 time to close) | Blobs 376 (6 h / 73 h), Dusk Helm 105 (73 h / 468 h), Goblin Cellar 20 (13 h / 78 h), RestoreBound 7, House of Loki 8 (all open) |
| Game source / tests (TS bytes on main) | Blobs 1.8 MB / 1.3 MB (543 TS files, 225 test files); Dusk Helm 0.8 MB / 0.4 MB (372 / 158); Goblin Cellar 51 KB / 23 KB; RestoreBound 11 KB / 18 KB (wrapper around imported JS) |
| PRs per ticket (agent branches `aiur/<n>`) | 1 PR: 336 tickets; 2: 49; 3: 14; 4–8: 16 |

---

## 1. Look churn: the target moved faster than the build

**Evidence.**
- Blobs had at least five visual directions in 25 days: Meadow Tabletop picked and built (OG #96, #117, 11-07); "get
  the look as close to that screenshot as possible", a forest board with custom liquid goo (11-09, recorded in OG #264);
  look rounds 6 and 7 (OG #285, 71 comments; #310, 50; #327); the Glass Grove UI design (OG #1125, 11-28); then the
  anime-battle direction (OG #1253, 12-01, 50 comments), which superseded the forest goo. 137 issues carry
  `role:visual`.
- One goo ticket was re-scoped four times in 24 hours by fresh creator words: "implement water physics first", then
  "blobs should still look mostly like circles", then "they should be amorphous goo", then "try an existing goo
  library" (OG #264, 100+ comments, cancelled, continued as OG #309, 100+ comments). Its successors were split into
  parallel experiment arms (OG #290–#294, #311); arm B of the goo motion ended in "particle fluid failed" (OG #301,
  closed unmerged), and two arms are still open three weeks later (OG #290, #293).
- The 8-character cast redo (OG #286) ran three ways in a bake-off, with 4 Commands answered by the same standing rule
  in one minute ("remove the Executor and Kevin as bottlenecks"), then "more detail" on review.
- Dusk Helm polish tickets ran for weeks: title and logo options (OG #30, 73 comments, 19 days), character select
  (OG #14, 56 comments, 19 days), forest/graveyard biome (OG #41, 88 comments, 8 PRs, 20 days), lush fields (OG #40,
  6 PRs, 22 days), the HUD (OG #16, 85 comments, still open after 29 days).
- Unrequested look changes: "revert the blob look and faces changed alongside the glow-path update" (OG #678). The
  "doesn't match / looks added" family appears in 22 issues (OG #291 has 14 hits; #286, #384, #836, #1011).

**Cost.** The largest single sink in the lane. Blobs alone: 376 issues and 373 merged PRs for a falling-block puzzler;
roughly half of Blobs' issues are look work (estimate from `role:visual` plus look titles). Every direction change
stranded the previous one's assets, tests and review cards (OG #1208 had to sweep "the old look tickets" into one).

**Root cause.** Direction lived in chat and comments, not in an approved, versioned design artifact that builds were
scored against, so each new remark re-scoped live work.

**Rewrite.** *Keep* the fidelity ladder (mock → prototype → build) and parallel experiment arms with a scored winner.
*Change:* a look is a versioned design record (target image, palette, camera, rubric); a new direction creates a new
version and closes the old arms explicitly; workers may not change look outside the ticket's named elements (a
diff-level guard, not a prompt rule). *Drop* long-lived "round N" tickets: one round, one ticket.

## 2. The review loop: hours of waiting per round

**Evidence.**
- `review-loop-metric.py` samples in `docs/meta`: median 123–226 min from verdict to the next round visible, worst
  581–988 min; "81% of the loop is waiting"; slowest stage the worker turn (S5, median 74–105 min).
- Dusk Helm's decision inventory reached 169 decisions with 95 open (meta log 2026-11-21 13:50); 49 review loops open at once,
  oldest 1,417 min.
- The no-op loop: "PR is merged and the worker's last turn changed nothing, so this ticket moves to human-review"
  appears 160 times in 49 issues (e.g. OG #1259, hourly from 12-02 08:51 to 12:04).
- Rounds without a playable slice: "should have linked a playable prototype so i can review", "can't hear it", "again
  this should have been a prototype" (OG #1259, 12-02); "always include game title in review titles".
- Verdict relay: the words reach the worker as a ticket comment plus `rework`; 70 Dusk Helm and 73 Blobs issues carry
  relayed verdicts; "needs changes" appears in 93 issues.

**Cost.** Every visual feature paid the loop several times (median 2–4 h each). Workers either idled in human-review or
burned turns re-reading a merged ticket.

**Root cause.** Review was bolted on (artifact page → relay agent → GitHub comment → rework label) instead of being a
first-class state with its own media, playable link and wake-up.

**Rewrite.** *Keep* the decision inventory, non-blocking picks with a shipped default, and "Kevin may overturn".
*Change:* a review round is a typed object (game, build id, scenario deep link, media, 3–6 decisions) created by the
publish step itself, delivered in-app, and the answer wakes exactly the owning worker. A ticket whose PR merged and
has no open decision closes; it never loops. *Drop* the relay hop.

## 3. Publish pipeline: one in three game publishes failed

**Evidence.**
- Batch queue (88 batches, 11-23 → 12-03): `og-publish` exit 0 for 72 game publishes, exit 1 for 34 (32%): Blobs
  13/38 failed, Dusk Helm 10/44, Goblin Cellar 4/16, RestoreBound 7/8. Standalone republishes: 15 of 22 finished
  logs failed.
- Top failure signatures (all logs): opaque `auto_publish_failed` from the publish job (45 lines; the cause is not in
  the log); "conflicting rights for blob <sha>" (18; one shared asset with different rights in two games blocked both
  Dusk Helm and others); `private-in-public` for one chiptune track (6); `bwrap: Can't create file … Read-only file
  system` (sandbox profile on a read-only state dir, 3 in a row on 11-28); `ManifestInvalid` (RestoreBound, OG #1294:
  "every publish fails with ManifestInvalid since 11-28", 4 days); `ffmpeg failed` transcoding Goblin Cellar music
  (OG #1259 era); "the game checks changed the source commit or tracked files"; publish-check endpoint timeout.
- RestoreBound: the hourly freshness check reported it P0 with 38, then 47 failed publishes (meta 12-01 20:15,
  12-02 15:15), part of them intentional skips (held for a Christmas release) that the check could not tell apart.
- Freshness incidents before the check existed: Dusk Helm and Blobs sat unpublished for a day while every hourly pass
  logged it (11-21); Dusk Helm's post-deploy play check failed 19 times over 2 days unread (OG #1021).

**Cost.** Batch wall time median 28 min, p90 55 min, max 180 min from batch start to last publish (estimate: log
start → last write). Failed publishes left merged work off prod for hours to days; RestoreBound was not shippable for 4
days. Each failure needed an Executor host step.

**Root cause.** Publish was a host-only shell chain (merge → build in a temp checkout → stage blobs → job API) whose
failures surfaced as one opaque status, with asset rights checked only at the last step.

**Rewrite.** *Keep* per-game publish, unlimited game deploys, the content-addressed blob store and rights gate.
*Change:* publish is one typed job with structured, stored failure reasons (`rights_conflict{blob, games}`,
`manifest_invalid{field}`, `transcode{asset}`); rights and manifest are validated at PR time, not after merge; a
"held" game is a state, not a failure. *Drop* opaque `auto_publish_failed`.

## 4. Merge queue: correct but slow and fragile around pushes

**Evidence.**
- 859 per-PR merge logs: final status 591 merged (exit 0), 17 failed (exit 1/2/4/5); 151 logs have no exit marker
  (killed or superseded runs). Raw exits across retries: 599 ok, 45 exit 2, 16 exit 1, 8 exit 4, 7 exit 5, 2 killed
  (143).
- Top non-zero reasons: "conflicts with an earlier PR of this batch" (22), "conflicts with main" (8), "network failure
  or kill; retrying next batch" (9), "an earlier PR of its tested set did not merge" (6), "Head branch was modified"
  (4; any push during a merge fails it), `reset died of signal`, GraphQL errors and a TLS timeout.
- Batch size median 1 (151 PRs merged through 88 batches): batching rarely amortised CI.
- Before 11-23, every PR ran its own local CI serially (`og-merge.sh`), and hosted Actions were off for good.

**Cost.** Median 1.1 h PR open → merge is fine; the tail (p90 17 h, max 347 h) is merge conflicts and pushes racing
the merge. Each red merge cost a rework turn.

**Root cause.** A single-host bash merge queue on top of GitHub, with no lease on the branch while it was tested.

**Rewrite.** *Keep* the aiur merge-queue pattern (union CI, bisect red batches, merge in order) and per-game CI
selection. *Change:* the queue owns the branch while testing (workers can't push mid-merge); conflicts are detected at
enqueue; logs are structured events with one terminal status per PR. *Drop* per-PR serial local CI.

## 5. Core coupling: 28% of all merged PRs were core bumps

**Evidence.**
- 219 of 792 merged PRs (28%) are `executor/core-bump` ("Bump Game Maker core"): `vendor/core.json` plus 15 packed
  core tarballs (`vendor/core/*.tgz`: sdk, gm-cli, gm-verify, contracts, blob-store, iframe-bridge, packs…) changed on
  every day of the repo's life (up to 23 times a day, 11-08). Bump open → merge median 0.4 h, max 34 h (one sat 19 h,
  11-22).
- Core changes broke games at the bump: Dusk Helm maps had to move to 128×64 cells "so the core bump can land" (OG
  #848); RestoreBound's `touch:self` manifest "blocks core bump for all games" (OG #1279), then `ManifestInvalid`
  on every publish (OG #1294); a Blobs journey test timing out at 60 s under host load "blocks core bumps" (OG #1352,
  #1355). A bump PR that conflicted with main sat 19 h (OG #867).
- Workers on a ticket branch ran an older vendored core than main: 57 issues mention waiting for the core bump or the
  vendored core (132 mentions), e.g. "your copy lacks it until the core bump lands" (OG #286). The fix was a shim that
  points every workspace's `gm` at the host build (11-24), so the CLI and the vendored SDK could differ.
- A shared vendor bump runs every game's typecheck, test and build, so one game's slow or red test holds all games.
- Core research ticket already open: "Games load the OGM core runtime from the host instead of vendoring it" (core
  #1849).

**Cost.** 219 PRs of churn, each a full multi-game CI run (estimate 30–60 min of host CPU each); cross-game blocking
whenever one game lagged a core contract change.

**Root cause.** The game ↔ core contract was "whatever core main is", copied as tarballs, with no versioned interface
and no compatibility window.

**Rewrite.** *Change:* a small, versioned, semver'd game SDK/manifest contract (the bridge messages, manifest schema,
save/controller APIs) with a deprecation window; the host provides the runtime (core #1849), games declare the
contract version they target; tooling (CLI, verify) is a host service, not vendored. *Drop* vendored core tarballs and
daily bump PRs. *Keep* lockfile-style pinning of assets.

## 6. Post-deploy QA: a check that cried wolf

**Evidence.**
- `qa-game-play` runs (52 logs, 11-23 → 12-02): 24 passed, 27 failed (53%); 31 runs needed a second play after the
  first failed. Top signatures: "bridge error; the shell shows Try again; the game never reported load.frame"
  (~20), "exceeded wall-time budget (load factor …)" / "over N s" (~18), `page.goto` timeout, "could not tap Play",
  "the manifest names no tap path" (RestoreBound, Goblin Cellar; fixed by OG #1203), "one key did not change the
  frame".
- `qa-review-hook.log` across all hooks: game-play 31 ok / 26 failed, game-boot 35 / 8, games-cache 20 / 31,
  new-game-e2e 0 / 48, voice-e2e 12 / 23.
- Last 24 h: Goblin Cellar play check failed 3 times with three different causes (blob host 502, scoped build access
  unavailable, a cache asset fetch error), and game-health P0s from 401s and navigation races.
- The opposite failure: Chromium QA passed for days while the games did not boot on iPhone Safari (core #1619); the
  checks then moved to WebKit in a 4 GB scope after one grew to 21 GB.
- Dusk Helm's play check failed 19 times over 2 days unread until OG #1021 ("Play never appears on the title").

**Cost.** Real breakage hid among host-load noise; checks ran at load 60–80 on the same NUC as the fleet and the game
servers; the failures needed hand triage.

**Root cause.** The QA harness shared an overloaded host with the fleet and reported host faults, harness faults and
game faults with the same red.

**Rewrite.** *Keep* scripted real-path checks (owner account, phone viewport, WebKit) and playable scenario deep links.
*Change:* QA runs on isolated capacity with a timeout budget that is not load-dependent; every result is classified
(`game` / `host` / `harness`) and only `game` pages anyone; each game's manifest must declare its play path and ready
signal at registration. *Drop* "playing again" as the retry strategy for flaky infrastructure.

## 7. Game CI: heavy per-file isolation and load-sensitive tests

**Evidence.**
- Blobs' test run spawns 192 isolated vitest workers (~1.2–1.5 s startup each); vitest itself reports it would be
  ~58–68 s faster without per-file isolation (batch logs). Dusk Helm: ~15 s lost the same way; its build takes ~55 s.
- Red sets in merge logs: Blobs typecheck 17, Blobs test 8, Dusk Helm build 14, Dusk Helm typecheck 1, RestoreBound
  build 1.
- Flake: the Blobs "cpu-garbage" journey test timed out at 60 s under host load and blocked core bumps for every game
  (OG #1352); the fix raised it to 240 s (OG #1355, closed) and then sped the journey up (OG #1354).
- Per-game test durations are not logged (vitest's summary is cut from the merge logs), so per-game runtime could not
  be measured directly: a gap in itself.

**Cost.** Tens of seconds to minutes per game per run, multiplied by 219 bump runs; a flaky wall-clock test held the
whole repo.

**Root cause.** Tests assumed a quiet machine and shared a host with up to 12 agents.

**Rewrite.** *Keep* per-game CI selection (a PR runs only its games, shared files run all). *Change:* deterministic,
tick-based simulation tests (no wall-clock timeouts in logic tests); record per-game durations as metrics; run CI on
capacity separate from the fleet.

## 8. Asset pipeline: rights, broker and generated content

**Evidence.**
- Mock broker (`mock-broker.log`, 11-07 → 12-02): 1,014 image mocks ok, 2,532 look checks ok, 373 voice samples ok,
  317 fail, 440 error. Failures: OpenRouter "Payment Required" (62, the pay-as-you-go route ran dry; the fleet then
  moved to the signed-in Codex CLI, 957 of 1,014 generations); daily mock cap (37) and voice cap (19); `claude`
  binary missing or "Text file busy" during a CLI self-update (50); output or reference outside the workspace (39);
  Codex "no-route"/timeout/artifact-missing (37); the reference rule "attach the real pack assets… at least 2 refs"
  (25); one pack refused for lacking `style-reference` rights. Errors: 400+ "No such file" for request files the
  worker deleted before the broker read them (a race).
- Total recorded generation cost $6.82 (the paid route only).
- Rights at publish: "conflicting rights for blob" (18) and `private-in-public` (6) failed publishes (theme 3). Rights
  questions held tickets: OG #1259 (a music pack's rights, `agent:error`, 48 comments); 51 issues discuss rights or
  licences.
- Composition of shipped assets (`assets.lock.json` on main): Blobs 315 assets, 263 under the "made by agent" licence
  ref and 239 flagged AI-generated in metadata; Dusk Helm 392 assets, 318 SmallScaleInt-pack-derived, 360 marked
  private-audience; Goblin Cellar 35 (31 CC0); RestoreBound 9.
- Blob-store friction for workers: 55 issues / 131 mentions of registering assets or missing lock hashes as a host
  step ("your 8 cast models aren't in the shared blob store", OG #286); 23 issues / 56 mentions of EROFS (workers
  could not `pnpm add` or write outside allowed roots).

**Cost.** Generation stalls of hours when a route or cap ran out; publish blocks from rights conflicts found only after
merge; Executor host steps on most asset tickets.

**Root cause.** Rights, provenance and the blob store were enforced in several places (broker, intake, publish) with
the worker sandbox unable to perform the registration it needed.

**Rewrite.** *Keep* content-addressed assets with per-asset rights and AI-generated provenance, the pack-ref rule for
creative mocks, and the clone lane for exact copies. *Change:* one rights engine as a library used at intake, mock,
PR check and publish (same answer everywhere); workers register assets through an API scoped to their game, not a host
step; broker requests are immutable job records, not files in a workspace. *Drop* file-drop request queues.

## 9. External games: wrappers and emulators

**Evidence.**
- RestoreBound is an imported game ([its-everdred/finn](https://github.com/its-everdred/finn)): four classic
  scripts copied with sha256 pins in `source.json` plus one local override, loaded by a Game Maker SDK bridge. Snags:
  the manifest tap path (OG #1203), card art (OG #865), `touch:self` vs the new controller layer (OG #1279),
  `ManifestInvalid` for 4 days (OG #1294), hosted CI lacking the blob root (OG #1323), release boundary refusing
  committed review media (OG #1172), and publish skips counted as failures (theme 3). About 9 of its 16 PRs were
  integration work (boot, CSP-safe page script, controls, release gate, hosted build, scenarios), not gameplay
  (estimate from titles).
- House of Loki (a GBA homebrew run in an emulator): 8 issues filed 12-01 → 12-03, none closed; 3 hit `agent:error`
  and 3 are `hold:blocked-core` (SRAM saves via `save.write/restore`, host controls, an iPhone boot without
  SharedArrayBuffer, OG #1270–#1273). The adapter is being extracted to a packaged GBA shim (core #1855) and the game
  to its own repo (OG #1358); only `games/house-of-loki/display` is on main.

**Cost.** Small games with large integration share; every core contract change (controller layer, manifest schema)
re-broke the wrappers.

**Root cause.** The SDK assumed games built for it; external games needed host features (controls, saves, audio,
isolation headers) that core added piecemeal.

**Rewrite.** *Keep* source pinning by hash and "host owns controls/volume/saves". *Change:* a first-class
"external runtime" adapter type (iframe page, emulator core) with a minimal contract (ready, pause, save blob, input
map) and its own repo per external game from day one. *Drop* copying external sources into the monorepo.

## 10. Holds, parking and work that sat

**Evidence.**
- Dusk Helm: 41 issues carry `hold:after-monday` and 43 `agent:paused` (on hold 11-28 → launch work); median time to
  close 73 h, p90 468 h; 46 of 105 still open.
- Blobs: 16 parked, 15 paused, 9 cancelled; OG #60 ("full QA cycle on the hosted instance") open since 11-05 with
  `hold:parked` and `agent:ci-wait`.
- Label residue: 406 issues still carry `agent:queued`, most of them next to `agent:done`; `agent:body-fix` (PR body
  contract fixes) sits on 215 issues.
- Fleet-level waits seen from the games side: workspaces reset without `node_modules` (OG #264), stale capture-slot
  locks from dead sandboxed workers (OG #264, core #701), `max_agent_duration` pauses nobody resumed (OG #309, #674).

**Cost.** Long-tail tickets with 40–90 comments whose context no fresh worker can absorb; label sets that no longer
describe state.

**Root cause.** State was spread over GitHub labels, comments, workpads and daemon memory, with labels accumulating
rather than being a single state field.

**Rewrite.** *Change:* ticket state is one enum owned by the orchestrator (labels are a projection); a hold has an
owner and an expiry; a ticket past N comments or N rounds is split with a summary. *Keep* `game:<slug>` and `role:*`
routing labels, which worked.

---

## Top 10 by cost (ranked)

| # | Pattern | Why it ranks here |
|---|---|---|
| 1 | Look churn (theme 1) | Roughly half of Blobs' 376 issues; multi-week Dusk Helm polish tickets; stranded arms and assets |
| 2 | Review loop latency and no-op loops (2) | 2–4 h median per round, worst 16 h; 160 no-op human-review bounces |
| 3 | Core coupling via vendored bumps (5) | 219 bump PRs (28% of merges), cross-game blocks (OG #848, #1279, #1294, #1352) |
| 4 | Publish failures (3) | 32% of batch publishes failed; opaque `auto_publish_failed`; RestoreBound off prod 4 days |
| 5 | Flaky post-deploy QA (6) | 53% of play checks failed, mostly host/harness; a real Dusk Helm break unread for 2 days |
| 6 | Asset rights / blob store host steps (8) | Publish blocks after merge; 55 issues waiting on registration |
| 7 | Generation route failures (8) | Paid route ran dry (62), caps, CLI self-update races (50), 400+ request-file races |
| 8 | Merge-queue fragility (4) | Push-during-merge, conflicts in batch, 151 runs without a terminal marker |
| 9 | External-game integration (9) | RestoreBound and House of Loki: mostly integration PRs; 3 of 8 Loki tickets errored |
| 10 | Load-sensitive game CI (7) | 192-worker isolation, wall-clock timeouts holding every game's bump |

## Keep: what worked

- **Per-game layout** (`games/<slug>` with `gm.manifest.json`, `assets.lock.json`, `scenarios/`, `design/`,
  `review/`, credits and licences beside the code): easy for agents to find everything about one game.
- **Content-addressed assets with rights and provenance** in a lock file; AI-generated content marked per asset.
- **Per-game CI selection** and the **batch merge queue** (union CI, bisect, merge in order).
- **Unlimited, per-game publishes** separate from the capped app deploy; an hourly **prod-freshness** check.
- **Scenario deep links** (`?scenario=torch-sound`) so a review opens the exact slice; the creator asked for this on
  every round once it existed.
- **Fidelity ladder** (mock at low effort → prototype → build) and **parallel experiment arms** with self-scoring
  against the concept (OG #264's score sheets moved the goo from shape 8.0 / colour 5.6 to 8.2 / 7.4 in hours).
- **Decision inventory** per game and **non-blocking picks** with a shipped default: the fleet kept moving while
  reviews waited.
- **Pack-first mocks** (at least two pack refs or the logo) and the `style-reference` rights refusal: generated mocks
  stayed in the games' style and inside licence terms.
- **Source pinning by hash** for imported games (RestoreBound's `source.json` with an import test).
- **Real-path QA** on WebKit with an owner account and phone viewports, once it replaced Chromium-only checks.
