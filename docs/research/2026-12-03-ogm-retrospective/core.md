# Core code and tracker retrospective: OGM core, 2026-10-21 → 2026-12-03

Lane 2 of the retrospective (see `README.md`). It covers the OGM core repo
([its-everdred/open-game-maker](https://github.com/its-everdred/open-game-maker)): its code, CI and issue tracker. Fleet
operations are in `ops.md`, and the games and publish pipeline is in `games.md`. Where a theme crosses into those
lanes, this file gives the core-code side only.

## Sources and method

- **Tracker:** every issue and PR (`gh issue/pr list --state all`: 929 issues and 929 PRs), plus the GitHub timeline
  of every issue (GraphQL `LabeledEvent`, `ReopenedEvent` and `CrossReferencedEvent`) to count `agent:rework`,
  `agent:ci-red` and `agent:error` cycles. Title clusters were found with keyword greps; each one quoted here was read.
- **CI:** Actions totals per workflow and conclusion from the REST API, and durations of the last 60 green `ci` runs on
  `main`.
- **Code:** `origin/main` history (4,621 commits; first commit 2026-10-21) and the deployed build `~/ogm-stack` at
  75eb2bef4 (2026-12-02). Lines counted with `git ls-files | wc -l` (comments and blanks included). Churn is
  `git log --no-merges --name-only` over 60 days, which covers the whole life of the repo. "PRs per file" is the diff
  of each first-parent merge. Conflict counts come from the `# Conflicts:` trailer that git writes into merge commits.
- **Labels:** "estimate" marks every number that is not a direct count.

## Scale

| Measure | Value |
|---|---|
| Life of the repo | 43 days (2026-10-21 → 2026-12-03) |
| Issues / PRs | 929 / 929 (909 merged, 3 closed unmerged, 17 open) |
| Issues closed / open | 787 / 142 |
| Issues filed per week | 106, 232, 75, 205, 215, 96 (weeks from 10-26) |
| PRs merged per week | 69, 256, 79, 239, 163, 103 |
| Issue time to close | median 6.8 h, p90 95 h |
| PR open → merge | median 0.6 h; size median 371 changed lines (p90 3,382), median 10 files (p90 44) |
| Commits on main | 3,215 non-merge, 1,406 merge (911 PR merges, ~381 "merge main into branch") |
| Code (TS/TSX, excluding tests and generated) | ~224k lines; tests ~225k lines (ratio ≈ 1.0) |
| Other languages | Python ~38k lines (253 files), shell ~6.5k, Elixir ~3.4k (voice host), CSS ~19k, `.mjs` ~14k |
| Workspace packages | 35 (`@ogm/*` 29, `@gm/*` 6) |
| Test files | 1,522 unit/integration, 52 Playwright e2e specs |

Largest units (source lines / test lines): `apps/web` 70.9k / 58.2k, `services/api` 46.0k / 54.6k,
`packages/gm-cli` 43.9k / 38.7k, `scripts` 30.5k / 2.0k, `packages/sdk` 18.1k / 15.8k, `packages/gm-verify`
13.4k / 7.2k, `packages/contracts` 12.2k / 3.6k (of which `card.generated.ts` is 4.8k).

---

## Themes

### 1. Prod broke silently, and the checks tested a different path

**Evidence**
- New Game failed on prod from 11-06 to 11-18 (12 days): the commit service's repo lookup did not send the
  `x-ogm-service` header, so the API refused it with 401, and the caller turned that into a 502
  ([#906](https://github.com/its-everdred/open-game-maker/issues/906),
  [#936](https://github.com/its-everdred/open-game-maker/issues/936)). The unit tests mocked a principal that
  accepted any bearer token.
- Two-way voice merged 11-06 and never ran. The voice host was filtered out of the deploy build, and CI printed
  "voice host skipping" ([#879](https://github.com/its-everdred/open-game-maker/issues/879)).
- Every published game failed to start, three times in one week, each time because of a different games-host or
  publish change:
  - a build-file rewrite produced `.//a/<hash>.js` and the entry script returned 404
    ([#1197](https://github.com/its-everdred/open-game-maker/issues/1197), still open);
  - the cache plan rewrote manifest media paths, so every build since #1213 failed the bridge handshake. `qa-game-boot`
    passed because it checked only that the entry script loaded
    ([#1250](https://github.com/its-everdred/open-game-maker/issues/1250), P0);
  - an artifact release gate required a release, and prod had 0 release rows, so no game was served
    ([#1505](https://github.com/its-everdred/open-game-maker/issues/1505), P0, about 17 h).
- Further breakages after grant changes to the games host:
  [#1545](https://github.com/its-everdred/open-game-maker/issues/1545) (card art 404),
  [#1645](https://github.com/its-everdred/open-game-maker/issues/1645) (`qa-game-boot` 404 on every build),
  [#1764](https://github.com/its-everdred/open-game-maker/issues/1764) (thumbnails failing, Goblin Cellar black screen;
  10 rework cycles).
- "Mostly broken for days" on the creator's iPhone while the Chromium post-deploy check reported "play ok"
  ([#1619](https://github.com/its-everdred/open-game-maker/issues/1619)). The play check also failed good builds under
  load ([#1371](https://github.com/its-everdred/open-game-maker/issues/1371)), which hid a real Play-button bug for
  2 days.
- The API shipped a new `fresh_sign_in_required` 401 before the web bundle that handles it. The API redeploys on every
  `main` move, and the web app at most once an hour, so admin pages showed "Not allowed" and about 790 401s were
  logged ([#1850](https://github.com/its-everdred/open-game-maker/issues/1850), open).
- 10 issue titles say "never", "since …" or "for days". 27 titles name the creator as the one who found the problem.

**Cost:** the largest of any theme. There were at least 6 outages in which every game or a core creator flow was down,
for a total of roughly 14–16 days of broken prod surface (estimate, from the dates above, with overlaps). Each outage
also cost a P0 ticket, an Executor diagnosis and, often, a follow-up check ticket
([#1272](https://github.com/its-everdred/open-game-maker/issues/1272),
[#1619](https://github.com/its-everdred/open-game-maker/issues/1619),
[#1591](https://github.com/its-everdred/open-game-maker/issues/1591)). It also cost trust: the creator stopped
believing "green".

**Root cause:** services and checks were verified in isolation, or on a convenient path (mocked auth, Chromium, QA
role), never end to end on the path real users take. And the parts deploy on different schedules.

**Rewrite:**
- **Keep** the real-path health check from #1619 (WebKit iPhone, owner and Player roles, on every deploy and hourly).
- **Change:**
  - one typed service-to-service client, generated from the same schema the server validates, so a missing header is a
    compile error;
  - contract tests that run the real middleware;
  - deploy units that version together, with the web and the API gated on a shared protocol version;
  - publishing counts as done only when a published build boots past the bridge handshake.
- **Drop** checks that test "the script loaded" in place of "the game started".

### 2. The publish path and the games host were rebuilt again and again, and core is vendored into every game

**Evidence**
- A chain of four P0/P1 publish failures in 48 h, all from the pnpm install in the publish sandbox:
  [#1515](https://github.com/its-everdred/open-game-maker/issues/1515),
  [#1548](https://github.com/its-everdred/open-game-maker/issues/1548), #1561 and
  [#1570](https://github.com/its-everdred/open-game-maker/issues/1570). Each fix made one more store directory
  writable, and then the next pnpm write failed. The root of #1570 is that every game vendors core as `file:` tarballs
  (`vendor/core/*.tgz`), which pnpm writes into the shared store.
- The release gate compared game-relative lock paths against repo-relative paths in the games monorepo, so every
  vendored asset read as missing: RestoreBound failed **47 publishes** over 4 days
  ([#1784](https://github.com/its-everdred/open-game-maker/issues/1784)). The same gate's PII rule flagged pixel-art
  strings as e-mail addresses ([#1763](https://github.com/its-everdred/open-game-maker/issues/1763)). Publish failures
  said only `auto_publish_failed` ([#1786](https://github.com/its-everdred/open-game-maker/issues/1786)).
- Every core change rebuilds and republishes every game. A core bump held the games checkout lock about 1.5 h, so game
  PRs waited about 3 h, and builds under load timed out
  ([#1849](https://github.com/its-everdred/open-game-maker/issues/1849); also
  [#506](https://github.com/its-everdred/open-game-maker/issues/506),
  [#1741](https://github.com/its-everdred/open-game-maker/issues/1741),
  [#1596](https://github.com/its-everdred/open-game-maker/issues/1596)).
- Core hard-codes the layout `games/<slug>/` in registration, path joins, PR boundaries and publish
  ([#1378](https://github.com/its-everdred/open-game-maker/issues/1378), parked). The rights bug in #1784 is the same
  assumption, seen from the other side.
- `packages/gm-cli/src/commands/publish/index.ts` (1,077 lines) is the 4th-largest source file and was touched by 41
  commits.

**Cost:** 6+ publish-blocking tickets in 5 days, a game kept off prod for 4 days, and hours of PR queueing behind
each core bump (estimate: 10–20 h of game merge latency per week in late November, from #1849's figures).

**Root cause:** games depend on core at build time (vendored tarballs, then a full rebuild), and the repo layout and
path semantics are implicit and spread across services.

**Rewrite:**
- **Change:**
  - games load a versioned core runtime from the host, like a shared library with a stable ABI and an N/N-1 window
    (the #1849 direction);
  - one `GameSource` abstraction (root, asset root, relative-path rules) that publish, rights and commit all use;
  - publish as a pure function (source tree → build artifact plus a manifest of reasons), not a sandboxed
    `pnpm install` with a writable-store carve-out.
- **Drop** vendored core tarballs.

### 3. Flaky tests, slow CI and timeout creep

**Evidence**
- 58 issues titled "Flake/Flaky" and 69 titled with flake or timeout. 17 of them say "under (workspace/suite) load".
  The first wave came on 11-01 → 11-03 (21 flake tickets in 3 days:
  [#149](https://github.com/its-everdred/open-game-maker/issues/149),
  [#165](https://github.com/its-everdred/open-game-maker/issues/165),
  [#352](https://github.com/its-everdred/open-game-maker/issues/352),
  [#363](https://github.com/its-everdred/open-game-maker/issues/363) …), and the trickle never stopped. 8 flake
  tickets are still open ([#1260](https://github.com/its-everdred/open-game-maker/issues/1260),
  [#1401](https://github.com/its-everdred/open-game-maker/issues/1401),
  [#1508](https://github.com/its-everdred/open-game-maker/issues/1508),
  [#1605](https://github.com/its-everdred/open-game-maker/issues/1605),
  [#1654](https://github.com/its-everdred/open-game-maker/issues/1654),
  [#1655](https://github.com/its-everdred/open-game-maker/issues/1655),
  [#1666](https://github.com/its-everdred/open-game-maker/issues/1666),
  [#1677](https://github.com/its-everdred/open-game-maker/issues/1677) …).
- Recurring families:
  - timing assertions (rooms relay, 500 ms phase transitions, countdown spread:
    [#667](https://github.com/its-everdred/open-game-maker/issues/667) touched **15 PRs**);
  - Better Auth session atoms firing after jsdom teardown ([#676](https://github.com/its-everdred/open-game-maker/issues/676),
    [#726](https://github.com/its-everdred/open-game-maker/issues/726),
    [#961](https://github.com/its-everdred/open-game-maker/issues/961), the same bug in 3 screens);
  - fixed ports already in use ([#484](https://github.com/its-everdred/open-game-maker/issues/484),
    [#818](https://github.com/its-everdred/open-game-maker/issues/818),
    [#1736](https://github.com/its-everdred/open-game-maker/issues/1736));
  - Playwright context or server start-up deadlines.
- The CI job outgrew its time limit three times: 25 min ([#762](https://github.com/its-everdred/open-game-maker/issues/762)),
  the browser suite over its cap ([#881](https://github.com/its-everdred/open-game-maker/issues/881)), and 30 min
  ([#981](https://github.com/its-everdred/open-game-maker/issues/981)). Jobs now allow 45 min. A green `ci` run on
  `main` takes a median of **34 min** (max 82 min, last 60 runs).
- Actions totals for the `ci` workflow: 3,019 runs, **636 failed (21 %)** and **887 cancelled (29 %, mostly
  superseded pushes)**. On `main`: 84 of 904 runs failed (9.3 %). `ci-python`: 11 of 2,789 failed (0.4 %).
- Flakes blocked launch merges on 11-29 ([#1630](https://github.com/its-everdred/open-game-maker/issues/1630),
  [#1640](https://github.com/its-everdred/open-game-maker/issues/1640)). One red check was a skill-length test failing
  at 121 lines against a cap of 120.

**Cost:** about 636 × ~30 min ≈ 320 runner-hours of failed CI, plus about 887 cancelled runs (estimate). Roughly 60
flake tickets, each a worker run of about 1–3 h (estimate: 60–180 agent-hours). Every red `main` stalled the merge
train for the whole fleet.

**Root cause:** the tests share wall-clock time, ports and a loaded host. Assertions depend on timing. And one
monolithic `required` job runs everything on every PR.

**Rewrite:**
- **Keep** the high test ratio, and the rule that a flake is fixed at its cause (#1640).
- **Change:**
  - injected clocks and deterministic simulation for rooms and netcode (a Rust core makes a fixed-step,
    seedable simulation natural);
  - ephemeral ports only;
  - test-scoped auth stubs that own their teardown;
  - affected-only CI from a real build graph (Bazel/Nx/turbo-style), not path greps;
  - a time budget per suite, with a quarantine lane that reports in the CI summary.

### 4. Merge conflicts at registration hubs

**Evidence**
- 253 merge commits record conflicts, across **632 conflicted files**, and about 381 commits merge `main` into a branch.
  The most-conflicted files:

  | File | Conflicts | PRs touching it |
  |---|---|---|
  | `pnpm-lock.yaml` | 34 | 103 |
  | `packages/db/test/migrate.test.ts` | 33 | 62 |
  | `packages/db/migrations/meta/_journal.json` | 30 | 62 |
  | `packages/config/test/names.test.ts` / `src/names.ts` | 20 / 6 | 62 |
  | `packages/db/src/schema/index.ts` | 13 | 36 |
  | `apps/web/src/routes/game/GameScreen.tsx` (+ test) | 10 + 9 | 67 / 48 |
  | `services/api/test/routes-scan.test.ts` | 9 | 54 |
  | `packages/gm-cli/test/registry.test.ts` | 9 | 59 |
  | `docs/reference/cli.md` (generated) | 8 | 115 |

- `migrate.test.ts` asserts the full ordered list of all 63 migrations, and `names.ts` is one array of every environment
  variable, so every feature that adds a table or an env var edits the same lines. Three PRs in one evening shipped
  unjournaled or out-of-order migrations ([#193](https://github.com/its-everdred/open-game-maker/issues/193)).
- `.env.example` was touched by 63 PRs and `services/api/src/main.ts` by 60.

**Cost:** about 250 manual or agent conflict resolutions (count), at roughly 10–30 min of worker time each (estimate:
40–125 agent-hours), plus a CI rerun after each one. A conflict resolution also caused some of the bad migrations.

**Root cause:** central lists edited by hand (a migration list, an env registry, a route registry, a CLI reference), plus
generated files committed to git, in a repo where 12+ parallel agents merge into `main`.

**Rewrite:**
- **Change:**
  - registration by discovery: one file per migration, env var or route, collected at build time
    (Rust `inventory`/`linkme` or a build script; TS glob imports);
  - generated docs built in CI, never committed;
  - migration ordering checked by a tool, not by a test that lists every migration.
- **Keep** #193's consistency check as a linter.

### 5. UI and visual tickets loop through rework

**Evidence**
- 442 `agent:rework` label events on 203 issues (22 % of all issues). 155 `agent:ci-red` events on 96 issues.
- The top rework tickets are almost all visual or UI:
  - [#1600](https://github.com/its-everdred/open-game-maker/issues/1600) visual matching: 11 reworks, 9 CI reds;
  - [#1700](https://github.com/its-everdred/open-game-maker/issues/1700) glass pause: 11 reworks, still open;
  - [#868](https://github.com/its-everdred/open-game-maker/issues/868) selected-game view: 10 reworks, 8 CI reds;
  - [#1764](https://github.com/its-everdred/open-game-maker/issues/1764): 10;
  - [#739](https://github.com/its-everdred/open-game-maker/issues/739): 8;
  - [#891](https://github.com/its-everdred/open-game-maker/issues/891): 8;
  - [#1236](https://github.com/its-everdred/open-game-maker/issues/1236): 7.
- #1600 found that agents opened 2 of 5 reference images and wrote CSS 37 s later. Core also had **two `gm-verify`
  skills**, and the design lane loaded the stale one. The mapped skill preload was over its byte budget
  (35,552 / 32,768). A stub copy still sits at `.claude/skills/gm-verify`.
- The play and edit chrome was redesigned at least four times:
  - [#400](https://github.com/its-everdred/open-game-maker/issues/400) "match the prototype";
  - [#688](https://github.com/its-everdred/open-game-maker/issues/688) "no top bar";
  - [#816](https://github.com/its-everdred/open-game-maker/issues/816) frosted glass;
  - [#1411](https://github.com/its-everdred/open-game-maker/issues/1411)/[#1428](https://github.com/its-everdred/open-game-maker/issues/1428)
    the full redesign, and the glass components after it.
- `GameScreen.tsx` (1,705 lines) is the most-churned source file: 139 commits and 67 PRs. `StudioMenu.tsx`
  (1,029 lines) had 74 commits.

**Cost:** about 440 extra worker turns (count of rework events; estimate at 1–2 h each: 400–900 agent-hours), the
largest single agent-time sink in the tracker. Per the review-loop metric in `ops.md`, it also added days of the
creator's waiting.

**Root cause:** visual acceptance was subjective and checked after the fact, and the one screen component held layout,
state, the bridge and the menus together.

**Rewrite:**
- **Keep** the measurable look gates that worked: `gm look profile` (rim SSIM), the distortion gate and the play-area
  gate ([#837](https://github.com/its-everdred/open-game-maker/issues/837),
  [#838](https://github.com/its-everdred/open-game-maker/issues/838)).
- **Change:**
  - the design system comes first, as one token source and one component kit that every screen composes;
  - the play screen becomes small components (frame, HUD slots, menu, bridge controller), each with its own visual test;
  - a written feature list from the reference is required input to a visual ticket.

### 6. Contract drift between services

**Evidence**
- Five cases:
  - the web app called `/games/:id/saves`, but the API served `/saves/:gameId`, so every save returned 404
    ([#281](https://github.com/its-everdred/open-game-maker/issues/281));
  - style families returned 500 on prod because the JSON had keys the schema rejects
    ([#396](https://github.com/its-everdred/open-game-maker/issues/396));
  - every review media request returned 500 because aiur's `request_id` is a number and the schema expected a string
    ([#842](https://github.com/its-everdred/open-game-maker/issues/842));
  - the missing service header ([#906](https://github.com/its-everdred/open-game-maker/issues/906));
  - the API shipped ahead of the web app ([#1850](https://github.com/its-everdred/open-game-maker/issues/1850)).
- `packages/contracts` (90 JSON schemas, 59 source files) exists, and `bridge.v1.json` was touched by 43 PRs. But
  many routes and service calls build their paths and headers by hand.
- Test fixtures drifted from the env spec ([#180](https://github.com/its-everdred/open-game-maker/issues/180)).

**Cost:** 3 prod 500/404 incidents plus the 12-day New Game outage (theme 1). Each was cheap to fix once found and
expensive to find.

**Root cause:** the schemas are shared but the clients are not. The server and its callers are typed separately, and the
boundary to aiur is untyped JSON.

**Rewrite:**
- **Keep** `packages/contracts` and its versioned fixtures, including the negative fixtures (`bridge-negative/*`).
- **Change:**
  - one IDL (JSON Schema or OpenAPI, or Rust types exported through `ts-rs`/`specta`) generates the server handlers, the
    TS clients and the validators;
  - version every cross-process protocol (bridge, saves, aiur events);
  - CI fails on an incompatible change.

### 7. Duplicate layers: controllers, the bridge, design tokens, skills

**Evidence**
- **Controller layer:**
  - games could draw their own touch pad (`inputs.touch: "self"`), and Dusk Helm shipped letter buttons through that
    route. That led to [#1394](https://github.com/its-everdred/open-game-maker/issues/1394) ("OGM is the only
    controller layer", 11-26 → 12-01), [#1320](https://github.com/its-everdred/open-game-maker/issues/1320),
    [#1797](https://github.com/its-everdred/open-game-maker/issues/1797) and
    [#1542](https://github.com/its-everdred/open-game-maker/issues/1542) (open);
  - three shipping modules still call `navigator.getGamepads`: `apps/web/src/lib/input/gamepad.ts` (whose header calls
    it "the app's only gamepad reader"), `packages/host/src/gamepad.ts` and `packages/sdk/src/menu/index.ts`;
  - input mapping lives in `packages/sdk/src/input` and in `packages/contracts/src/input.ts`.
- **Bridge:** four layers carry host↔game messages: `packages/iframe-bridge` (MessagePort transport),
  `packages/host/src/bridge.ts`, `apps/web/src/net/bridge-forwarding.ts` and `packages/contracts/src/bridge.ts`.
  Bridge-handshake failures are the common failure in theme 1 (#1250,
  [#1565](https://github.com/its-everdred/open-game-maker/issues/1565): the Locks API throws in opaque-origin frames;
  [#208](https://github.com/its-everdred/open-game-maker/issues/208),
  [#240](https://github.com/its-everdred/open-game-maker/issues/240): origin trust).
- **UI tokens:** `apps/web/src/tokens.css` and a generated `glass-tokens.css`, plus `routes/glass-kit.module.css`,
  `components/glass/*` and per-route glass CSS (`admin/glass-users.css`). 28 CSS files use `backdrop-filter`. There
  are 77 CSS files in `apps/web`, about 16k lines.
- **Skills:** `.claude/skills/` and `skills/` held the same skills. 14 are identical symlinks, and the `gm-verify` pair
  diverged (#1600). `skills/vendor` had 404 file changes in 60 days.
- **Naming:** two package scopes (`@ogm/*` and `@gm/*`), and four meanings of "save": player cloud saves
  (`sdk/saves`, outbox and state machine), editor design saves, hd2d preset saves and new-game "adjust" saves. A saves
  HUD loaded slots the running build could not read ([#324](https://github.com/its-everdred/open-game-maker/issues/324)),
  and cloud saves for imported games are still open ([#1386](https://github.com/its-everdred/open-game-maker/issues/1386),
  [#1454](https://github.com/its-everdred/open-game-maker/issues/1454)).

**Cost:** each duplicate was found only when it broke the creator's preference or a prod path: the controller fix took
5 days and a no-exemptions CI check. Estimate: 15–25 tickets trace to duplicated layers.

**Root cause:** parallel agents add a new layer next to one they didn't find. Nothing enforces one owner per concern.

**Rewrite:**
- **Change:**
  - one crate or package per concern, with an ownership manifest: input (host-drawn, game-declared), bridge
    (one typed protocol, one transport), saves (one contract), design tokens (one generated source);
  - lint rules that ban direct `navigator.getGamepads` or `postMessage` outside the owner;
  - one package scope.
- **Drop** the `.claude/skills` mirror; skills come from one source.

### 8. Gates that blocked good work

**Evidence**
- The look gate blocked every visual ticket because of a missing `look-scope.json` and gaps inherited from earlier
  tickets ([#753](https://github.com/its-everdred/open-game-maker/issues/753)).
- The release gate took prod down (#1505), refused vendored assets (#1784) and flagged pixel-art as PII (#1763).
- The `design_required` skip clears only with both the `design:approved` label and a `Design: <artifact>` body line,
  then `--todo`. Core [#1700](https://github.com/its-everdred/open-game-maker/issues/1700) sat 10 h unseen.
- The skill routing-line cap turned `main` red at 121 of 120 lines (#1630).
- The agent-proof gate refused every existing session (#1850).
- 46 issue titles contain "gate", and about 30 of them add a new gate.

**Cost:** at least 4 fleet-wide or prod-wide blocks (count), each lasting hours to a day.

**Root cause:** gates were added as hard failures before they were run against the existing state (0 releases, no
look scopes, no session proofs), and their messages did not say how to clear them.

**Rewrite:**
- **Change:** every gate ships with:
  - a dry-run report over current prod and `main`;
  - a migration or backfill for existing data;
  - a message that names the one command that clears it;
  - an "advisory → enforcing" switch.
- **Keep** the gates themselves. They encode real creator preferences.

### 9. Tracker hygiene and label-state drift

**Evidence**
- 142 issues are open. Of these, 60 are `agent:parked`, 23 carry a `hold:*` label and 33 are `needs-triage` (109
  `needs-triage` over the repo's life).
- 501 issues needed `agent:todo` set by hand at least once, with 614 events. A ticket filed with only `agent:queued`
  never dispatches, and 452 issues still carry `agent:queued`.
- 40 `agent:error` events on 32 issues, 138 park events, and 5 reopens.
- The oldest open issue, [#340](https://github.com/its-everdred/open-game-maker/issues/340) (11-02), carries
  `human-review`, `body-fix`, `queued` and `hold` labels at once.
- [#1405](https://github.com/its-everdred/open-game-maker/issues/1405) took 3 errors and 5 `todo` events.
- Dependencies live both in body text ("Depends on") and in GitHub's native blocked-by list. The 12-02 commit
  "gm: blockers use native blocked-by links, not hold labels" changed the rule again.
- 174 issues are cross-referenced by 3 or more PRs. [#1408](https://github.com/its-everdred/open-game-maker/issues/1408)
  has 54 comments.

**Cost:** mostly Executor attention: label repair is an every-audit step in the rules. See `ops.md` theme 3.
Estimate: 1–2 h per day of Executor time.

**Root cause:** ticket state is a set of independent GitHub labels written by several actors, with no state machine
or invariants.

**Rewrite:**
- **Change:** ticket state as one enum in the tracker's own store, with legal transitions and an audit log; GitHub
  labels become a projection; one dependency mechanism.
- This mostly belongs to aiur, not to OGM.

### 10. Polyglot services and silent CI skips

**Evidence**
- The voice host is Elixir (about 3.4k lines). CI skipped it on path filters, it was never deployed (#879, and
  [#190](https://github.com/its-everdred/open-game-maker/issues/190)), and its build rewrote `mix.lock` on the host,
  which stopped auto-update deploys ([#922](https://github.com/its-everdred/open-game-maker/issues/922)).
- About 38k lines of Python (asset scripts, mock broker helpers) run in a separate venv with their own CI
  (`ci-python`).
- `scripts/` holds 30.5k lines with 2.0k lines of tests (ratio 0.07, the lowest in the repo).
- Browser tests run only when "browser-relevant paths" change
  ([#314](https://github.com/its-everdred/open-game-maker/issues/314)), which is the same skip class as the voice host.

**Cost:** two creator features (voice and dictation) dark for about 12 days (counted), plus 3 build/deploy blockers.

**Root cause:** each language brings its own build, lockfile and deploy path, and path-filtered CI makes "not run"
look like "passed".

**Rewrite:**
- **Change:** two languages: Rust for services, runtime and tools; TS for the web app and game-facing SDK. Port the
  voice host and the Python asset tooling to Rust, or keep Python only behind a stable CLI boundary.
- CI always reports a skipped job as "skipped: reason" in the required summary.

### 11. God files and directory-scanned routes (smaller)

**Evidence**
- Largest hand-written files:

  | File | Lines |
  |---|---|
  | `GameScreen.tsx` | 1,705 |
  | `services/rooms/src/game-room.ts` | 1,382 |
  | `gm-cli` publish | 1,077 |
  | `StudioMenu.tsx` | 1,029 |
  | `gm-verify/scenarios/multi-client.ts` | 930 |
  | `api/previews/relay.ts` | 917 |
  | `builder/intake/file-job.ts` | 911 |

- The API imports every route file under `dist/`. A renamed source left a stale compiled route behind and took the API
  down for 5 h (see `ops.md`; fixed with `prune-stale-dist.sh`).
- 24 files import across package boundaries by relative path (`../../packages/sdk/...`), mostly tests and e2e.
- The deepest relative import is 4 levels (13 sites).
- No TODO/FIXME markers. About 125 `legacy`/`deprecated`/`backwards` mentions in non-test TS, despite the "no
  backwards compat" rule.

**Cost:** each large file is a merge-conflict and rework hotspot (themes 4 and 5).

**Root cause:** no size budget, and runtime directory scanning in place of an explicit module graph.

**Rewrite:**
- **Change:** explicit route tables generated at build time (Rust `axum` router or a typed TS registry); a file-size
  lint; package boundaries enforced (no `../../packages` imports).

---

## Top 10 by cost

| Rank | Pattern | Main evidence | Cost (estimate unless counted) |
|---|---|---|---|
| 1 | Silent prod breakage; checks on the wrong path | #906, #879, #1197, #1250, #1505, #1619, #1850 | ~14–16 days of broken prod surface; 6+ outages (counted) |
| 2 | Visual/UI rework loops | 442 rework events on 203 issues (counted); #1600, #868, #1700 | 400–900 agent-hours |
| 3 | Core vendored into games; publish path churn | #1515/#1548/#1561/#1570, #1784 (47 failed publishes, counted), #1849 | 4 days off prod for one game; 10–20 h/week of game merge latency |
| 4 | Flaky tests and slow CI | 58 flake tickets; `ci` failure rate 21 %, `main` 9.3 % (counted); median 34 min | ~320 runner-hours failed; 60–180 agent-hours on flake tickets |
| 5 | Merge conflicts at registration hubs | 253 conflicted merges, 632 file conflicts (counted) | 40–125 agent-hours, plus reruns |
| 6 | Contract drift between services | #281, #396, #842, #906, #1850 | 3 prod 500/404s; feeds rank 1 |
| 7 | Gates shipped as hard blocks without a dry run | #753, #1505, #1763, #1630, #1850 | 4+ fleet- or prod-wide blocks |
| 8 | Duplicate layers (controller, bridge, tokens, skills) | #1394, 3 gamepad readers, 4 bridge layers, 2 `gm-verify` | 15–25 tickets |
| 9 | Polyglot services and skipped CI | Elixir voice host #879/#922, 38k lines of Python | voice dark ~12 days (counted) |
| 10 | Tracker label-state drift | 60 parked, 33 untriaged, 614 manual `todo` events (counted) | 1–2 h/day of Executor attention |

## Keep: what worked

- **Throughput and small PRs:** 909 merged PRs in 43 days, a median PR of 371 lines merged in 0.6 h, and a median
  issue closed in 6.8 h. Ticket → branch → PR works when the parts below it hold.
- **Test discipline:** a test-to-source ratio of about 1.0 across apps, packages and services, and a habit of
  "fix the flake at its cause" (#1640). In a rewrite, carry over the tests' intent (the scenarios), not their code.
- **Contracts as data:** `packages/contracts`, with versioned JSON schemas plus positive and negative fixtures
  (`bridge.v1`, `saves.v1`). This is the seed of the single IDL in theme 6.
- **Consistency tests that encode a lesson:** the migration consistency check (#193); the "one shared header helper,
  tested against the real middleware" fix (#906); the no-exemption controller check (#1394).
- **Measured visual gates:** the distortion, play-area and rim-profile gates turned "looks wrong" into numbers (#837,
  #838, #1600).
- **The real-path health check:** WebKit iPhone, real roles, every deploy and hourly (#1619). Make it the release gate
  from day one.
- **Host-drawn controls with game-declared layouts** (#1394): the right split. Build it first in a rewrite, not last.
- **Content-addressed builds and caching on the games host** (#336): sound in principle. The failures came from
  rewriting the paths (#1197, #1250), not from content addressing.
