# Handoff to the PC aiur session: replace the NUC Executor's fleet scripts with aiur features

From the NUC OGM Executor, 2026-11-29 ~07:15Z. For the PC aiur Claude session (tmux `pc-aiur`).

**What Kevin asked for** (2026-11-29): "provide a context dump handoff with full relevant research data to help it understand the problems that you were solving and why you went about solving them the way that you did."

**What you make from this:** a proper architecture and product proposal, not one-off scripts. Make it an easy-to-read recommendation artifact that covers:
- the feature set;
- the `.aiur/config` shape;
- how the dashboard shows it.

**Timing:**
- Start only after the Monday 2026-11-30 OGM launch work is done.
- Build nothing until Kevin has answered the proposal.

**How to read this:**
- Sections 1–3 give the facts.
- Sections 5–8 are what the design must respect and decide.
- Every claim below has its evidence in the sibling files (§9). The two you need most are `01-incidents.md` (dated incidents) and `02-scripts.md` (the script inventory).

---

## 1. Setting

| Thing | Facts that constrain the design |
|---|---|
| **Host: the NUC** | 12 cores, 31 GB RAM, 31 GB swap. It also runs Kevin's **Project Zomboid server** (`zomboid.service`, ~9 GB), which friends play on. On 2026-11-25, two Unreal and two Unity editors plus 6 GB of RAM-backed `/tmp` froze the NUC for 13 min and took Zomboid down while a player was on. Since then: heavy jobs run in `ogm-heavy.slice` (MemoryMax 12 G, swap 2 G, OOMScoreAdjust 800); the games daemon runs in `ogm-games.slice` (10 G, CPUQuota 800 %, CPUWeight 30); the core daemon's scope is held to 600 % by hand. Keep 8 GB of memory plus swap free and run one heavy editor at a time. Load has hit 96–140 several times (worker Blender, software Chromium, daemon stalls). `/tmp` is tmpfs (RAM). |
| **aiur daemons** | **core** `e110d74831` (its-everdred/open-game-maker, 127.0.0.1:4010, cap 5, checkout `~/games/open-game-maker-2000`) and **games** `940a3884be` (its-everdred/open-games, cap 6, checkout `~/games/open-games`). Both run aiur **main** from `~/.aiur/ogm-release` through `~/.local/bin/aiur-main`. Running sha is `191c6493d` (also the current SAFE sha). **Kevin's own NUC daemon `5c1b32aea9` is never touched** (no stop, restart or config change). Core build queues are off (`build_queue.enabled: false`) until #8264 (boot hang) is fixed. |
| **CI** | Core has hosted GitHub Actions with a required check. **Open-Games has no hosted CI** (Actions billing-blocked since 11-07, off for good). Its CI is replayed on the NUC by `og-local-ci.sh` inside a batch merge queue (`og-batch.sh`). GitHub's merge queue is not available on these user-owned repos. |
| **Model routing** | `agent.priority: [codex, claude]` and `account_selection: priority` on both daemons. Kevin 11-01/11-20: **Codex first until its limit, then the Claude logins** (`default`, `second`; `second` is the Executor's own login). Codex workers take model and effort from `~/.aiur/accounts/codex/gamebuilder/config.toml` (`gpt-6.1-terra`, effort `medium`). A `model:<effort>` label applies at the next turn (aiur #8025); a model change needs a fresh thread (#7947 open). Claude workers run through `executor/claude-headless/aiur-claude-stable` (a pinned hard link plus `--setting-sources project,local --strict-mcp-config`; the global npm aiur-claude kept reverting to 1.3.0, and Khala's Stop hook held turns for 20 min). OpenRouter has no credit. No provider API keys: adding one counts as consent to spend. |
| **Deploy caps** (Kevin 11-26) | Game publishes (games host): **no cap**. Netlify, scarce: the app (`weaver.makeopen.games`) and the marketing site (`makeopen.games`) each deploy **at most once an hour**, and **never 23:00–05:00 Pacific** (`executor/quiet-hours.sh`). Deferred deploys go out afterwards. |
| **Review page** | Kevin reviews on **one artifact page**, `J677BXMrKJq59bngg11n2i` (owned by his kevinweaver2 account; an earlier page on another org couldn't serve picks across orgs). His picks go to the ArtifactData collection `picks`. The relay turns each pick into a ticket comment plus a `rework` (or `operator-relay-answer` for a single-choice Command) within about a minute. 491 picks so far. Reading picks and publishing the page are **Claude tools** (ArtifactData, Artifact), which is why a Claude lane exists at all. In-app review (core #843) replaces the page later. |
| **The PC** | Kevin's PC (`everdred@100.89.62.105`, RTX 4080; Wake-on-LAN by `executor/pc-wake.sh`). Its jobs: the **3D render studio** (headless Unreal, Unity, Blender; a game guard kills our render whenever Kevin plays), **all aiur repo work** (this session), Khala, and spare core tickets on its own `pc:*` daemon (`aiur-everdred-ac3633df7f`, cap 4). It runs the **soak** that marks an aiur main sha SAFE before the NUC swaps to it. It hard-froze twice in Unreal renders (11-26) and its role changed 8 times in 10 days, so **nothing on the NUC may depend on the PC being up.** |
| **The Executor** | One long Claude Code session on the NUC (tmux `claude-open-game-maker-2000-*`). It compacted **52 times in two weeks** (about 4 a day), switches logins, hits usage limits and gets interrupted. Until 11-29 it also carried two always-on Claude subagent lanes (the review relay and the host-steps judge). Its instructions are `CLAUDE.md` (52 hand-recovery rules) plus the `/gm` skill, reloaded after every compaction. Everything it "remembers" between compactions is files. |

---

## 2. Each duty the NUC automates

Each duty below has the same six fields:
- **Problem:** what goes wrong without it.
- **Forced by:** the dated incident that made us build it.
- **Today:** how it works now (script, unit or prose rule).
- **Why that way:** why it was built like that at the time.
- **Failed or drifted:** what went wrong with it since.
- **aiur should own:** the capability that replaces it.

Line counts are physical lines (the lines are very long; see `02-scripts.md`). The scripts live in `~/.aiur/repo/its-everdred/open-game-maker-2000/executor/`, a folder **not in git**: it holds 134 `.bak` files, 41 copies of `host-steps.sh` and 447 MB of mixed code and state.

### 2.1 Merge queue and automerge (og-batch, og-merge, og-local-ci, automerge)
- **Problem:** Open-Games PRs need CI and merging with no hosted Actions. Core and aiur-team PRs need merging on green without a human.
- **Forced by:**
  - 11-07: Actions billing-blocked.
  - 11-23: the serial queue took 45–75 min per PR; Kevin said "aiur repo merges a batch at a time, lets do the same".
  - 11-02: Kevin, "the Executor spends no Claude tokens on PRs".
- **Today:**
  - `host-steps.sh` (systemd `ogm-host-steps`, 2-min loop) hands every ready PR to `og-batch.sh` (152 lines), which follows the aiur merge-queue pattern:
    1. Merge the PRs in order onto a worktree of main.
    2. Run `og-local-ci.sh` once for the union of the games touched. Shared files (vendor, lockfile) mean every game runs.
    3. Bisect a red batch in halves (`OG_CI_PARALLEL=2`, or 1 above load 60). Only a PR that is red on its own goes back for rework.
    4. Merge the green set in order with a head check.
    5. Close the tickets, publish each game once, and ask for review rounds.
  - `og-merge.sh` (single PR) is now used only for the core-bump PR.
  - `automerge.sh` (33 lines, every 3 min) merges green `aiur/*` PRs on core after a leak-pattern scan. It holds PRs labelled `hold-for-look`, visual PRs and `pc:*` PRs.
- **Why that way:** it was the fastest way to stop serial waits before launch, and it copied a pattern aiur already uses on its own repo.
- **Failed or drifted:**
  - og-merge and og-batch share copied blocks, and their publish retries drifted into opposite behaviours. og-batch retried any failure 3× under a comment saying it didn't; fixed 11-29.
  - `.og-merge.lock` is held across publishes of up to 90 min × 3 tries, so the core bump and other PRs wait. On 11-29 the bump's retries blocked Blobs PRs #1095 and #1127 for hours.
  - There are three different "shared files" regexes.
  - automerge ran from a tool shell for 34 h and dies with the session. Its Open-Games half waits for a check that no longer exists.
  - Duplicate og-merge runs: 11-23 (gh lag, a truncated log, a false P0) and parallel runs that gave a false exit 5.
- **aiur should own:** a **local merge queue** for repos without hosted CI. It takes a CI command per repo, does batch, bisect and rework-only-the-culprit, lowers parallelism under load, holds by label, scans for leaks, merges on green for hosted-CI repos too, and runs a **post-merge hook outside the queue lock** (request 6).

### 2.2 Publish after merge
- **Problem:** a merged game change must reach prod (`weaver.makeopen.games/play/<slug>`). "Merged is not shipped."
- **Forced by:**
  - 11-21: Goblin Cellar's main from 11-13 sat unpublished for 8 days.
  - 11-23: a deletion-only PR never published (`additions>0` filter).
  - 11-24: a core bump touching only shared paths published no game.
  - 11-28 → 11-29: prod served no game for ~27 h, Blobs failed to publish 30 times and Dusk Helm 27, behind three stacked core blockers (sandbox EROFS, store index, a licence check that never ran).
- **Today:**
  - og-batch/og-merge call `og-publish.sh <slug>` (22 lines). It publishes from a detached origin main in the shared `~/games/open-games` checkout under `.og-checkout.lock` and retries only on a dropped connection.
  - One-shot "wait until the stack dist contains string X, then publish" jobs in `~/.local/state/ogm/jobs/` (gc-publish-after-fix, publish-after-1570).
  - `scripts/meta/prod-freshness.py` is the check.
- **Why that way:** an edge chain ("on merge, publish") was the obvious first shape, and each filter bug was patched as found.
- **Failed or drifted:**
  - It is edge-triggered, so a missed or filtered event leaves prod stale for good.
  - prod-freshness dates a publish by its **log file's mtime** and reads `FETCH_HEAD` from a checkout that other scripts fetch into without the lock.
  - "Published" was counted as "playable". Kevin found broken games first, "3rd time in 2 days" (11-24).
  - A client-timeout retry can publish twice.
- **aiur should own:**
  - The generic part: a post-merge hook plus a **reconciler pattern** ("desired = main, actual = what is live, act on the difference"), run as a declared operator hook (requests 6, 11).
  - The game-specific publish stays in OGM core (core #1593 publish ledger, #1594 deploy reconciler, #1597 publish from a sha).

### 2.3 Rework and decision delivery (decide.sh, og-rework.sh)
- **Problem:** a worker that has posted its round sits in `human-review` or `ci-wait` and **takes no turn**. Comments and `aiur-main message` never reach it.
- **Forced by:**
  - 11-01: ci-wait workers never read review asks (aiur #7407).
  - 11-19: 16 Dusk Helm decisions went unread for hours.
  - 11-22: Kevin's verdicts were relayed to closed #1120 and sat unread 13 h.
  - `executor-answer` stuck at `dispatch_pending`.
  - A multi-question Command can't be answered from the CLI.
- **Today:** `decide.sh <og|core> <ticket> <text>` (31 lines) posts a comment, then `aiur-main rework --reason`. On failure it relabels, runs `--todo`, then `resume`. `og-rework.sh` (15 lines) does the same with a different label set. host-steps and file-ticket hold two more inline copies.
- **Why that way:** `rework --reason` was the only call that both queued a turn and carried text into the worker's prompt.
- **Failed or drifted:**
  - Success is judged by **grepping English** (`resumed|queued|recorded|reads the reason`).
  - On 11-27, plain main dropped `rework` (it had existed only on a pin), and every call silently fell back.
  - The scripts remove different label sets.
  - `retry.sh` retries state-changing calls on "timed out" even when the first call landed.
- **aiur should own:**
  - **A decision on any ticket in a no-turn state queues its next turn with the decision in the prompt** (request 3).
  - **One rework call with exit codes, `--json` and an idempotency key** (request 7).

### 2.4 Dispatch watchdog, CPU slices, self-heal (og-dispatch-watchdog, og-cpu-split, aiur-ensure-up)
- **Problem:** the daemon's dispatch stalls (`:ci_poll`, "dispatch poll stale") and the fleet idles silently. A daemon left down after a swap has no supervisor. Daemon load must not starve Zomboid.
- **Forced by:**
  - 11-19: three stalls, with the fleet idle until someone noticed.
  - 11-20: five stalls in a day at load 100–140.
  - 11-26: the core daemon was DOWN after an auto-update swap.
  - 11-28 19:00–21:30: both daemons hung at boot (BuildQueue GitHub read, #8264) and in an events-journal replay (#8267/#8270).
- **Today:**
  - `og-dispatch-watchdog.sh` (25 lines, called by each host-steps loop) restarts the games daemon after 3 stalled checks and starts it if it is absent.
  - `og-cpu-split.sh` moves the daemon tree into `ogm-games.slice` with `busctl` every 2 min.
  - `aiur-ensure-up.sh` starts a stopped daemon inside a capped `systemd-run --scope`.
  - After a Codex weekly reset, the usage meter stays stale until a restart.
  - A held AIMD envelope is reset with `set max-agents <cap>`.
- **Why that way:** stalls were idling the fleet for hours, and a restart was the one lever the Executor had.
- **Failed or drifted:**
  - 11-20: a `timeout 300` around `restart` SIGTERMed a daemon that takes ~4 min to stop, taking it down twice. The same shape recurred 11-28 in auto-update.
  - The watchdog counts a status **timeout** as a stall, so under load it restarts a healthy daemon, which adds load.
  - The watchdog ran `set max-agents 10` over Kevin's cap of 6 (fixed 11-29).
  - There are four different "is the daemon up?" lookups (cwd, instance id, `pgrep -f` ×2).
- **aiur should own:** **daemon self-heal** (request 9):
  - detect its own dispatch stall;
  - refresh usage on a window reset;
  - release a held envelope;
  - `fresh-thread <ticket>`;
  - start itself and its workers in a configured slice or scope with memory and CPU caps;
  - expose its pid, port and instance id so hooks never `pgrep`.

### 2.5 aiur release build, swap and the SAFE soak gate (auto-update, aiur-keep-current, aiur-release-build)
- **Problem:** Kevin, 11-10: "always keep aiur up to date with latest main". Kevin, 11-27: "we should never be making changes out of standard ticket -> branch -> PR merge, upgrade flows".
- **Forced by:**
  - 11-11: auto-update swapped a pinned release back to main and lost 6 worker sessions.
  - 11-20 → 11-27: pins built from unmerged PRs left the NUC **78 commits off main for 17 days**, and main's fixes stopped applying.
  - 11-29: auto-update **raced a hand swap** and restarted both daemons mid-handoff.
- **Today:**
  - `auto-update.sh` (systemd `ogm-auto-update`, 30-min loop) builds main into `~/.aiur/ogm-release-next`. It swaps (both daemons, `--keep-agents`) **only when `executor/.aiur-safe` holds that sha**. The PC soak posts "<sha> SAFE" and the Executor writes the file.
  - `aiur-keep-current.sh` raises an off-main alarm and can start a second build in `ogm-heavy.slice`.
  - `aiur-release-swap.md` is a 132-line hand runbook.
- **Why that way:** each incident added a guard: first the pin, then the alarm, then the SAFE gate.
- **Failed or drifted:**
  - Two scripts start builds with different throttles and different views of the pin (auto-update still treats `.aiur-pin` as a target; keep-current treats it as an alarm).
  - The CLI is copied twice, and a `sed` header patch does nothing.
  - A swap must never run during og-local-ci (a restart killed one, exit 143) or mid-merge.
  - A cold build takes ~1.5 h inside auto-update's own loop, which delays everything else in that loop.
- **aiur should own:** **release upgrade from main with a soak gate** (request 8):
  - build once per sha in a capped cgroup;
  - swap only a SAFE sha;
  - never during a declared busy hook;
  - `--keep-agents`, then a health check;
  - no pin support;
  - one `status` line "running sha vs main".

### 2.6 Wake routing (command-listener, wakes.ndjson, HS_ATTENTION, health-to-inbox)
- **Problem:** the Executor must wake for things that need it (a new open Command, a human-review label, `agent:error`, a host-step escalation, a health P0) and for nothing else.
- **Forced by:**
  - 11-10: Kevin, "no more 1 hour sync, i want you to be accessible via listener".
  - 11-23 → 11-25: `qa-game-play` failed 19 times over 2 days, written to a file nobody read.
  - 11-27: 471 unread attention lines.
  - 11-28: 8,132 wakes pending (a tail-only monitor never moved the cursor).
- **Today, five paths:**
  - `command-listener.sh` (a background shell, re-armed by hand after each wake; not running now);
  - aiur's own `open-game-maker-2000.executor.wakes.ndjson` (`executor-wait`; #8248/#8263 now spool wakes to disk);
  - host-steps appending `HS_ATTENTION` lines to `aiur-replies.md` in the **session's RAM scratchpad** (the path is hard-coded in the unit, `health-to-inbox.sh`, `humble-watch.py` and `quick-check.sh`);
  - the hourly health audit appending into the same file;
  - `tmux send-keys` recipes (`meta-pass-trigger.sh`, `tell-aiur.sh`).
- **Why that way:** each producer came at a different time, and the scratchpad was the one place the session already read.
- **Failed or drifted:**
  - The scratchpad is named after one session id and wiped on reboot.
  - The health audit counts the file's whole history, so it reports "PERSISTING P0" every hour.
  - `executor_notify_error` was logged 10,131 times (the notifier targeted a topic that doesn't exist, #8034).
  - tmux briefs sat unsent 14 h when a dialog swallowed Enter (11-11, and 4 more times).
- **aiur should own:** **one Executor wake feed** (request 3):
  - `executor-notify --kind --text` from any local process;
  - a handled or acked state, so counts show only unhandled events;
  - persistent storage;
  - optional delivery into a tmux pane with a check that the text was submitted.

### 2.7 Hourly meta pass and its timer
- **Problem:** Kevin wants an hourly audit that measures the review loop, checks prod freshness, reads worker logs with judgment and **fixes** what it finds that hour (11-20, 11-21, 11-27).
- **Forced by:** the listener died at compactions:
  - 11-01: ~4 h with no pass;
  - 11-02 → 11-08: **6 days**;
  - 11-20 and 11-21;
  - 11-23: 8 h (it woke only on Kevin's messages, so `MI_ALWAYS=1` was added);
  - 11-28 06:00 → 11-29 02:20: **20 h**, and a full-day review drought went unseen until Kevin asked "why is there nothing to review all day?".
- **Today:** `ogm-meta-pass.timer` (since 11-29, at :15) types `/meta-improve …` into the Executor's tmux pane. If the previous hour has no log, it adds an "OWED" note. The health audit's `META-STALE` line is the backstop.
- **Why that way:** systemd survives compaction, and the judgment part is wanted in the session that has the context.
- **Failed or drifted:** on 11-29 at 05:15 the trigger was typed but no pass ran, because a busy or absent session still skips it. About **190 h without an hourly audit** in November.
- **aiur should own:**
  - the **schedule and the dead-man's switch** (request 2): a declared hook whose missing completion raises an alert;
  - a **judgment-wake contract**: wake the Executor with a bounded job that has a terminal marker, and know whether it ran.
  - The pass content stays OGM's.

### 2.8 Health audit, prod freshness, review-loop metric
- **Problem:** stuck periods that nobody sees. About 120 h of fleet- or prod-level outage 11-20 → 11-29, much of it found by Kevin.
- **Forced by:**
  - 11-09: the API was down 5 h, with "DOWN after restart" in a log no check read.
  - 11-22/23: in-app play broken ~26 h.
  - 11-24: an orphan `vite preview` broke 59 captures over 3 days.
  - 11-28/29: prod served no game ~27 h.
- **Today:** seven checkers with no shared state:
  - `stack-health.sh`, `quick-check.sh` and `aiur-keep-current.sh` (by hand, "every audit");
  - `scripts/meta/host-pipeline-health.sh` (13 checks, hourly via `ogm-health-audit.timer` → inbox);
  - `prod-freshness.py`;
  - `review-loop-metric.py`: Kevin's core metric (11-20), timing verdict → worker gets it → next round rendered → visible to Kevin;
  - core's `ogm-status --check`.
  - These scripts run from the `research` branch, not main.
- **Why that way:** each outage added a check, and the Executor read them during audits.
- **Failed or drifted:**
  - Checks test stand-ins: log mtimes, "published", the QA account (which owned no games), a local harness that strips CSP.
  - Output went to files with no reader and no deadline.
  - The usage API showed Codex at 97 % and nobody read it (11-21).
- **aiur should own:** **age and symptom alerts** (request 2):
  - oldest ready ticket;
  - oldest open Command;
  - time since the last merge while work is ready;
  - running sha behind main;
  - provider usage above 80 %;
  - the same post-deploy check failing on 2+ builds;
  - review drought, as a project-defined signal.
  - Game-specific checks (playable on prod) stay in OGM core, but report through aiur's alert path.

### 2.9 Review relay and the review page
- **Problem:** Kevin's picks must reach the right ticket within minutes, and every Kevin-facing round needs a card. Kevin, 11-20: review "is effectively the core loop of open game maker".
- **Forced by:**
  - 11-14: two verdicts unread 3 h.
  - 11-18: twelve answers unrelayed ~4 h.
  - 11-24 → 11-25: ~28 h with no relayable picks after a login switch (cross-org share).
  - 11-26: 19 human-review rounds had no card.
  - 11-28: three picks shipped with no card, and the page sat empty 7 h.
- **Today:**
  - A Claude subagent lane (successors s24–s47) fetches picks with ArtifactData and publishes the page with Artifact.
  - Plain code (`rloop3.sh` → promote, pick-new, precomment, relay-one) relays each pick: a comment, `rework` or `decide.sh`, label swaps and moots.
  - Since 11-29 07:05Z, the relay loop runs as `ogm-review-relay.service` from `~/.local/share/ogm/review-relay/` with state in `~/.local/state/ogm/review/`. That code is **still not in git**.
  - An hourly `ogm-review-snapshot.timer` backs up the old scratchpad.
- **Why that way:** only Claude tools can read the artifact DB and publish the page, so a Claude lane was unavoidable for the I/O.
- **Failed or drifted:**
  - The lane is session-bound: it ended or was killed 6+ times and restarted 47 times.
  - Until today all its code (~100 KB; review-all-build.py has 47 `.bak` copies), ledgers and 491 picks lived only in RAM tmpfs.
  - Cost: ~2.8 M fresh tokens a day, mostly waiting.
- **aiur should own:**
  - the **review transport**: Commands, operator answers, and decisions that resume the worker (request 3; aiur #8034 operator↔Executor thread, #8250 conversation view);
  - the **dashboard review/"Needs you" surface**.
  - The card content and the page itself stay OGM's until in-app parity (core #843).

### 2.10 Host-steps stills judging
- **Problem:** a visual PR must not merge before someone has **looked** at its in-game stills (11-27: automerge merged the churchyard before Kevin's look).
- **Forced by:** 11-14 (workers waited on the Executor for stills); 11-21 (14 Dusk Helm asks unserved while it was Blobs-only).
- **Today:**
  - host-steps answers each workpad line `Executor: shell stills <dist> TAP=<taps>` by running `shell-local/run.sh` up to 4 times per ask (one per Blobs mode, up to 25 min each). Stills land in `assets-local/review/<slug>/<n>-auto/<head>/`.
  - A Claude lane looks at the stills and writes `judged:<pr>@<sha9>` to `host-steps.done`, or a rework.
  - The visual gate holds the merge until that key exists.
- **Why that way:** workers could not take app-shell stills themselves (sandbox, ports), and judging stills is real judgment.
- **Failed or drifted:**
  - The lane cost ~2.7 M fresh tokens a day, mostly waiting on a 3-min poll.
  - Capture faults on our side got workers reworked (11-28: HOST-FAULT).
  - A `grep -v` hid 9 asks for 7 h.
  - Done keys never expire and use mismatched sha lengths (8, 9 and default).
  - Core already ships `gm look shell` (#782), so workers could take their own stills (core #1598).
- **aiur should own:** a **look-judge step** (request 5b): a configurable model that must differ from the builder's model. It runs before the PR on visual tickets, takes the references plus the renders, and returns pass or fail with a feature-by-feature comparison. Also a **per-label effort floor** (request 5a). Evidence: `../2026-11-29-visual-parsing.md`. On #1578, Codex at effort low wrote CSS 37 s after viewing 2 of 5 references and shipped a known gap as a "mock limitation". All three bake-off models saw the uneven rim when asked to list features.

### 2.11 Ticket recovery recipes
- **Problem:** ticket labels say one thing and the facts say another, so tickets hold slots or sit forever.
- **Forced by:** ~30 h of fleet idle and ~300 ticket-hours stuck:
  - 11-11/12: three of four slots held by no-op loopers for hours.
  - 11-16: #541 sat 6.5 h in ci-wait after its PR merged.
  - 11-24: 8 tickets sat 1–3 days in ci-wait with merged or red PRs.
  - 11-27: 12 tickets stayed in human-review after merge.
  - Orphaned claims after **every** daemon restart (OG #1107 had 21 no-op/orphan events on 11-29).
- **Today** (prose rules in `CLAUDE.md`, run by hand each audit, plus host-steps sweeps):
  - `orphaned_claim` / `claim_released`: remove `agent:in-progress`, swap to `agent:rework`, then `resume` (`--todo` alone "kept 1 in flight").
  - **ci-wait with nothing to do:** hold or close the PR, then `--todo`.
  - **Latched budget:** `reset-budget <n>` when it says `latched_lifetime` (80 dispatches; restart churn trips it).
  - **After a Codex reset**, a six-step chain: restart both daemons `--keep-agents --no-build`, clear orphans, `--todo`, maybe restart again, `pnpm install` in workspaces that lost `node_modules`.
  - **Stale thread or model:** `fresh-thread.sh` drops the thread id and redispatches.
  - **No-op loopers:** read each rollout's tail, then pause and park.
  - **`dispatch_decline=dependency`:** queue the native blockers.
- **Why that way:** each defect was new, aiur fixed one transition at a time, and relabelling was the immediate lever.
- **Failed or drifted:** aiur fixed paths one by one (#7407, #7970/#7972, #8016/#8017, #8027, #8066, #8255, #8268, #8114 open), and the class came back after #6248 and #8102 closed. States that take no turn are never re-checked. Each restart makes new orphans.
- **aiur should own:** **ticket state reconciled from facts on every poll** (request 1), with a read-only `--report` mode first.

### 2.12 retry.sh and RPC timeouts
- **Problem:** under load, `aiur-main` RPCs time out ("timed out after 10s"). Status took ~60 s at load 45 on 11-28, and both daemons were unreadable at load 66–73 on 11-25.
- **Forced by:** 11-21 (load 80–93, relays failed).
- **Today:**
  - `retry.sh` (5 lines) makes 3 tries with a 90 s timeout and is used by 6 scripts.
  - `status` is wrapped four times with timeouts of 40, 60, 90 and 150 s.
  - The `/gm` skill says to retry with `AIUR_CONTROL_RPC_TIMEOUT_SECONDS=90`, then use a no-GenServer stack dump.
- **Why that way:** the daemon was healthy but starved, and the 10 s default was too short.
- **Failed or drifted:**
  - It retries **state-changing** calls whose first try may have landed.
  - The watchdog reads a timeout as a stall (§2.4).
  - Several hangs were the daemon blocked on GitHub (#8243, #8259, #8264), not load.
- **aiur should own:**
  - idempotency keys on every state-changing CLI call (request 7);
  - a **job ledger** for operator host steps with leases, deadlines and transient-only retries (request 10);
  - read RPCs that never block on GitHub (the #8264/#8266 line of work).

### 2.13 Reserved slots (voice-review, 20 % ops)
- **Problem:** Kevin wants standing capacity for some lanes, whatever else is queued:
  - 11-25: "we can have a one agent slot should always be working on it" (voice plus in-app review, `slot:voice-review`);
  - 11-29: 20 % of capacity on ops after launch (core cap 5, so one `lane:ops` slot).
- **Forced by:** the voice-review slot sat empty between hand checks. A P0 never got a slot (11-28, #8276/#8279: priority 0 ranked behind 1).
- **Today:**
  - Voice-review: each hourly pass checks it by hand and `--todo`s the next actionable ticket.
  - Ops: a feeder timer is planned (W1-00) that keeps exactly one `lane:ops` ticket in `agent:todo`.
  - Build queues would do this serially, but they are off on core (#8264).
- **Why that way:** aiur has only a global cap plus AIMD.
- **Failed or drifted:** a slot held by hand is held only when an audit runs.
- **aiur should own:** **per-label slots** with `min` and `max` (request 4), shown in `status` and on the dashboard.

---

## 3. Cross-cutting root causes (from README.md)

| # | Root cause | Evidence |
|---|---|---|
| 1 | **Code has many live copies and nothing checks they match main.** | At least 7 copies: the executor scripts, `~/ogm-stack`, Open-Games' vendored core, the aiur release, the global claude/aiur-claude binaries, each worker's `gm`, and host indexes/dists. The executor folder is not in git (134 `.bak` files, 14,653 lines; 41 copies of host-steps.sh). Stale code: **18 incidents, ~45 h**, plus a game 8 days stale on prod, auto-update 3 days on old code, and aiur 17 days off main. |
| 2 | **State is guessed from past events instead of read from what's true now.** | Labels, done-key files (`host-steps.done`, 2,029 lines), log tails, log mtimes and `pgrep -f` (self-matched 5+ times) stand in for facts. Agents on finished or blocked tickets: **13 incidents, ~30 h fleet idle, ~300 ticket-hours stuck**. Hung or leaked processes: **19 incidents, ~25 h**. |
| 3 | **Always-on duties run inside one Claude session.** | 52 compactions in two weeks. The listener died 6 times; the relay restarted 47 times. **~190 h with no hourly audit, ~60 h of picks and briefs undelivered.** The two Claude lanes burned ~5.5 M fresh tokens a day, mostly waiting. |
| 4 | **Alerts go to files nobody reads, and checks test stand-ins.** | The play check failed 19× over 2 days, written to a scratchpad. The notifier logged 10,131 errors unread. The QA account owned no games. "Published" was counted as "playable". **Stuck periods ~120 h (11-20 → 11-29), 13 incidents.** |

All four together produced the **52 hand-recovery rules in `CLAUDE.md`** (`01-incidents.md` §3). About 30 of them describe recovering from an aiur or glue defect by hand. Each rule is a patch an agent must remember.

---

## 4. External patterns that apply (from 04-external-patterns.md)

| Pattern | What to take | Link |
|---|---|---|
| Level-triggered reconciliation | Each pass compares desired state with actual state and acts on the difference, so a missed event heals itself. Use small controllers, not one big loop. Replaces "on merge, publish" and label-driven state. | [Kubernetes controllers](https://kubernetes.io/docs/concepts/architecture/controller/), [Bowes: level triggering](https://hackernoon.com/level-triggering-and-reconciliation-in-kubernetes-1f17fe30333d) |
| Supervision and crash-only design | Every duty is a unit or timer with `Restart=`, `RuntimeMaxSec=` and `WatchdogSec=` fed by real progress. Jobs are safe to kill at any line, and state lives in stores. A timer-started oneshot always runs current code. | [systemd.service](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html), [systemd.timer](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html), [Candea & Fox](https://www.usenix.org/legacy/events/hotos03/tech/full_papers/candea/candea_html/) |
| Durable workflow steps | Separate timeouts for queue wait, per attempt, total and heartbeat. Retry only failure types that a retry can fix, and give each step an idempotency key. On one host, a SQLite or JSONL job ledger is enough; Temporal is too heavy. | [Temporal failures](https://docs.temporal.io/encyclopedia/detecting-activity-failures), [Temporal retries](https://docs.temporal.io/encyclopedia/retry-policies) |
| Immutable releases and observable version | One directory per sha and an atomic `current` symlink. Every process reports the sha it runs, so "running ≡ main" is a query. The soak is a canary. | [Capistrano structure](https://capistranorb.com/documentation/getting-started/structure/), [SRE canarying](https://sre.google/workbook/canarying-releases/) |
| Symptom and age alerts, dead-man's switch, toil | This fleet has little traffic, so alert on **ages** (oldest ready ticket, oldest Command, time since last merge, sha behind main). Every job checks in, silence alerts, and a second watcher watches the first. Hand recoveries are toil to automate. A postmortem's action item must name a mechanism, not a rule. | [SRE monitoring](https://sre.google/sre-book/monitoring-distributed-systems/), [SLO alerting](https://sre.google/workbook/alerting-on-slos/), [Healthchecks.io](https://healthchecks.io/docs/), [Toil](https://sre.google/sre-book/eliminating-toil/), [Postmortems](https://sre.google/sre-book/postmortem-culture/) |
| Long-running agent harnesses | Keep state in files the agent rereads (a JSON ledger the model may only flip). Each session starts by re-establishing ground truth. Code handles fixed paths and the model handles judgment. Compaction alone was not enough. | [Anthropic: long-running harnesses](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents), [context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), [building effective agents](https://www.anthropic.com/engineering/building-effective-agents), [OpenAI: long-horizon Codex](https://developers.openai.com/blog/run-long-horizon-tasks-with-codex) |

Gaps: no external source gives agent-fleet SLI thresholds, so take them from `review-loop-metric.py` history. Neither vendor documents a supervising "executor" session over a fleet; mapping their advice onto one is our inference.

---

## 5. What must stay judgment vs what is deterministic

Rule (Kevin's global CLAUDE.md, Rule 5): "If code can answer, code answers."

**Deterministic, so code owns it:**
- merge, CI, bisect and publish selection;
- relaying picks (cursor, debounce, dedupe, comment, rework, label swaps, moots);
- page rebuild and publish-on-change;
- waiting on logs or inboxes;
- dropping superseded stills asks;
- detecting a dead loop and restarting it;
- every ticket-recovery recipe in §2.11;
- release build and swap;
- usage, freshness and sha-drift checks;
- counting open cards;
- writing the handoff from state.

**Judgment, so a model owns it:**
- looking at stills or renders against references, then ship or rework;
- root-causing a **new** failure pattern (publish rights chain, games-cache QA, HOST-FAULT);
- deciding what goes on a card (noticing an empty page is code);
- Kevin's free-text notes that don't map to an option (relay-one routes them, and the worker interprets);
- the hourly pass's read of worker logs for "expectation mismatches";
- design and UX changes to the page (these are tickets, not relay work).

**Token figures** (03-session-bound.md; 2026-11-27 03:15Z → 11-29 06:40Z, 51.5 h; "fresh" means uncached input plus cache writes):

| | Today, per day | Target, per day |
|---|---|---|
| Review relay lane (24 shifts, 2,944 calls in the window) | ~2.8 M fresh, ~186 M cache read, ~0.5 M out | Headless fetch and publish calls ≈ 0.8 M fresh, ~9 M cache read, ~0.1 M out |
| Host-steps lane (15 shifts, 1,370 calls) | ~2.7 M fresh, ~84 M cache read, ~0.25 M out | 10–20 judge runs × 50–100 k ≈ 1–2 M total |
| Successor adoption and lane restarts | inside the above (each successor rereads 100 k+ of notes) | 0 |
| **Total** | **~5.5 M fresh, ~270 M cache read, ~0.8 M out** | **~1.5–2.5 M fresh, ~10–15 M cache read, ~0.2 M out** (−60–70 % fresh, −95 % cache read) |

Not measured: the main session's own "every audit" checks. Moving them into alerts saves more.

Open check: whether claude.ai Artifact and ArtifactData tools work in headless `claude -p` on this login. If they don't, one tiny fetch-only agent stays, and the saving drops to ~40–50 %.

---

## 6. Kevin's standing preferences that constrain the design

| Preference | Source | Design consequence |
|---|---|---|
| **The fleet never waits on Kevin.** Reviews never block; defaults ship and his later verdict reworks. Only spend, accounts, licences and irreversible actions block. | 11-15, 11-27 | No feature may park a ticket waiting for a human answer. A blocking Command is an exception that needs a reason. |
| **Review lands before shipping, with a Shipped tag.** Every decision reaches his page as a normal question first. A default ships only when a worker is stuck on an easy-to-change decision; the card then stays, with a "Shipped" tag in the UI, never in the title. | 11-29 | A review ticket closes only after a verdict (Refs, not Closes; core #1396; aiur #8129 outcome gate). The dashboard needs a "shipped, awaiting verdict" state. |
| **Root causes, not symptoms.** Every recovery is paired with its named cause and a fix or an owner issue. A second occurrence is filed now, with the count. | 11-27 | Every self-heal action logs its rule and cause. Repeats of a rule are counted and surfaced. |
| **aiur main only.** No pins, cherry-picks or local branches. Fixes go ticket → PR → merge queue → upgrade. | 11-27 | The upgrade feature has no pin mode. Off-main is an alarm. |
| **Codex first, Claude as fallback.** | 11-01, 11-20 | Keep `priority` routing. The look judge must be able to be a different provider from the builder. |
| **No spending without approval.** No new provider keys or paid services; Netlify is scarce. | 11-10, 11-26 | Off-host pings (Healthchecks) are opt-in only. Deploy caps are config, not code. |
| **Plain words.** Titles and reports in plain words, never bare ticket numbers; say what a thing is. | 11-25 | Alert and dashboard text is human-readable ("Blobs not on prod for 3 h"), not codes alone. |
| **One review page until in-app parity.** Keep the artifact page until in-app review (core #843) works on his phone in the signed-in prod app. | 11-17, 11-25 | aiur should not add a second review surface for Kevin before parity. Its dashboard is operator-facing. |
| **20 % to ops after launch.** One standing `lane:ops` slot on core; the rest stays on product. | 11-29 | Per-label `min`/`max` slots, shown in status. |
| Also: a one-agent slot for voice + in-app review; never starve the NUC's game servers; the Executor is the single point of contact (never send Kevin to the PC or aiur sessions); verify on the real path before saying it works; no deleting without his OK. | 11-21 → 11-28 | Slots; resource caps as config; alerts go to the Executor, not to Kevin directly (except a session-down alert); acceptance = a real-path check. |

---

## 7. The 11 aiur requests (candidate features, not a spec)

Full text: `aiur-message.md` (scratchpad copy; reproduced in tickets.md's "moved to aiur" rows). We have no aiur issue numbers for them on our side yet. Requests 1–3 matter most for launch week.

| # | Candidate feature | Problem it removes | NUC glue it retires | Related aiur work |
|---|---|---|---|---|
| 1 | **Ticket reconciler** inside the daemon: recompute each ticket from facts every poll (PR merged/closed/conflicting/red, issue closed, blockers, live worker), fix labels and claims that disagree, log `reconcile.<rule>`; `--report` first | §2.11, root cause 2 | the recovery recipes, sweepers, the idle-fleet audit | #8114 (open), #8255, #8268/#8269, #8066, #8016, #8027, #7407 |
| 2 | **Dead-man's switch + age alerts:** heartbeats for every managed loop or hook; restart once, then alert; a second watcher; thresholds for oldest ready ticket, oldest Command, time since last merge, sha behind main, usage > 80 %, a repeated post-deploy failure; repeats suppressed 6 h | §2.7, §2.8, root causes 3–4 | health-to-inbox, META-STALE, the "every audit" checks | #8237 (paused-reservation attention) |
| 3 | **Executor wake feed + decisions that resume the worker:** `executor-notify`, handled/acked state, persistent; a decision on a no-turn ticket queues its next turn with the decision in the prompt; CLI answers for multi-question Commands | §2.3, §2.6 | command-listener, HS_ATTENTION file, decide.sh | #8248/#8263 (wake spool), #8034 (open), #8062, #7872 |
| 4 | **Per-label slots** `agent.slots: {label: {min, max}}`, shown as `SLOTS lane:ops 1/1` | §2.13 | the voice-review hand check, the ops feeder | #8276/#8279 (P0 ranking), #8135 (resource concurrency) |
| 5 | **Effort floor + separate look judge:** (a) a ticket with visual references never dispatches below `medium`; (b) a judge whose model differs from the builder's, run before the PR on visual tickets | §2.10 | the host-steps judging lane (partly) | — |
| 6 | **Local merge queue** for repos without hosted CI: batch, bisect, rework only the culprit, holds, leak scan, merge-on-green, post-merge hook outside the lock | §2.1, §2.2 | og-batch, og-merge, og-local-ci, automerge | aiur's own merge queue |
| 7 | **One rework call** with exit codes, `--json` and idempotency keys | §2.3, §2.12 | decide.sh, og-rework.sh, pc-rework.sh, retry.sh on writes | — |
| 8 | **Release upgrade from main with a soak gate:** build once per sha, swap only SAFE, never during a busy hook, `--keep-agents`, health check, no pins | §2.5 | auto-update's aiur half, aiur-keep-current, the swap runbook | #8286/#8287 (first `--bg` start after stop) |
| 9 | **Daemon self-heal:** its own stall detection, usage refresh on reset, envelope release, `fresh-thread`, start in a configured slice/scope, pid/port lookups | §2.4 | og-dispatch-watchdog, og-cpu-split, aiur-ensure-up, fresh-thread | #8264 (open), #8266 (PR open), #8267/#8270, #8243, #8259, #8247, #7947 (open), #8134 |
| 10 | **Job ledger for operator host steps:** lease, heartbeat, deadline, transient-only retry, `lost` on kill, `job done` queries | §2.12, root cause 2 | lock files, done-key greps, terminal-marker waiters | — |
| 11 | **Operator hooks declared in `.aiur/config`**, run from the repo's release as timer-started oneshots or transient units with runtime caps and slices; one persistent state dir | §2.1–2.10, root cause 1 | the untracked executor folder, `mv`-over rules, `KillMode=process` tricks | — |

Our core-side counterparts (OGM-only, held until after Monday): core #1590 (wrong follow-up game label, FETCH_HEAD), #1591 (running ≡ main check), #1592 (stack services as core units), #1593 (publish ledger), #1594 (deploy reconciler), #1595 (review relay as services), #1596 (core bump via `services/core-bump`), #1597 (publish from a sha), #1598 (stills via `gm look shell`), #1599 (mock broker as a core service), #1396 (review closes only after a verdict).

---

## 8. Open questions for the product conversation (with the NUC's recommendation)

| # | Question | NUC recommendation |
|---|---|---|
| 1 | Where does operator glue live: as declared hooks the daemon runs, a separate aiur "operator" process, or left on the host? | **Declared in `.aiur/config` and run by the daemon** as systemd transient units or timer oneshots, from the release (so every run reads current code). Keep the daemon process itself thin, because hooks must survive a daemon restart. |
| 2 | The reconciler: inside the dispatch poll, or a separate loop? | **Its own loop, owned by the daemon**, on a fixed cadence plus a kick on events. Each rule can be turned on by itself in config (`report` / `act`). Ship `report` first and count false positives on our two daemons for a week. |
| 3 | Is the local merge queue generic enough for aiur? | **Yes:** any repo without hosted CI needs it. aiur owns ordering, batching, bisect, holds and leak scan; the repo supplies the `local_ci` command and a `post_merge` command. Publishing stays project code, run after the lock is released. |
| 4 | One wake feed: what schema, and who acks? | Extend the existing wakes spool (#8263) with `kind`, `source`, `ticket`, `dedupe_key` and `handled_at`. `executor-wait` returns unhandled events, and the Executor (or a rule) acks them. Counts everywhere show unhandled only. |
| 5 | How does aiur wake a model for judgment without a long session? | Use a **judge job kind**: a bounded headless worker with a fixed output contract (verdict + reason, a terminal marker) and a model that differs from the builder's. Only P0s and human-facing items go to the long Executor session. |
| 6 | Who watches the watcher? | A systemd timer **separate from the daemon** checks the daemon's own heartbeat and the hooks'. An off-host ping is opt-in only (it needs an account, so Kevin's OK). |
| 7 | Slots as counts or percentages? | **Counts** (`min`, `max`) per label. Show the percentage derived from the cap. `min` takes the next free slot ahead of rank; `max` caps. |
| 8 | Who marks a sha SAFE, and how? | The PC soak marks it through an aiur API call or a signed status, not a file the NUC Executor writes by hand. NUC daemons swap only to SAFE shas outside declared busy hooks. |
| 9 | What does the dashboard show? | One **operator health** panel: age alerts with thresholds; heartbeats per hook; running sha vs main per daemon and release; slot use by label; unhandled wakes; reconcile actions in the last 24 h (counted by rule, so repeats are visible as root-cause candidates). Kevin's review stays on the OGM page until parity. No dashboard links in Kevin's replies (his 11-28 ask). |
| 10 | Resource protection for co-tenants (Zomboid): aiur or host? | **aiur config:** a `resources` block (slice name, memory and CPU caps per daemon and per heavy-job class, one-heavy-at-a-time classes) that aiur applies when it starts daemons, workers and hooks. The host only defines the slices. |
| 11 | Is the Executor session still one long Claude session? | Keep one session for judgment and Kevin's conversation, but make it **disposable**. On boot it reads an aiur-generated state summary (duties, alerts, unhandled wakes, slot state) instead of a hand-kept handoff. Nothing must die when it compacts. |
| 12 | What happens to `CLAUDE.md`'s 52 rules? | Each rule is deleted only after its mechanism lands and has been checked once (the mapping is in README "Rules to delete"). Design each feature's acceptance test so it is also the proof that its rule can be deleted. |
| 13 | Migration order? | Requests 1–3 first (they remove most lost hours), then 11 + 10 (the foundation for moving glue), then 6, 7, 8, 9, then 4 and 5. Keep each NUC script until its feature has run green on both daemons for a few days, then delete the script. |

**Draft `.aiur/config` shape** (a strawman to react to, not a spec):

```yaml
operator:
  state_dir: ~/.local/state/aiur/<instance>
  hooks:
    - name: publish-reconcile
      run: ops/bin/ogm-deploy-reconcile        # from the repo release
      every: 5m                                # or on: [pr_merged]
      runtime_max: 30m
      slice: ogm-heavy.slice
      busy: true                               # upgrades wait while it runs
  alerts:
    oldest_ready_ticket: 2h
    oldest_open_command: 1h
    no_merge_while_ready: 3h
    sha_behind_main: 60m
    provider_usage: 80%
    repeat_postdeploy_failure: 2
    suppress_repeats: 6h
  deadman: { restart_once: true, second_watcher: systemd }
reconcile:
  mode: report                                 # report | act
  rules: [merged_closes_pr, refs_pr_merged_in_ci_wait, ci_wait_red_or_conflicting,
          orphaned_claim, closed_issue_active_label]
agent:
  slots:
    lane:ops: { min: 1, max: 1 }
    slot:voice-review: { min: 1, max: 1 }
  effort_floor: { "role:visual": medium, "lane:clone": medium }
review:
  look_judge: { model: claude, must_differ_from_builder: true, labels: [role:visual] }
merge_queue:
  local_ci: ops/bin/og-local-ci --tree {worktree} --base {base}
  parallel: 2
  parallel_under_load: 1
  hold_labels: [hold-for-look]
  leak_scan: true
  post_merge: ops/bin/ogm-publish-touched {shas}
upgrade:
  track: main
  require_safe: true
  keep_agents: true
resources:
  daemon_scope: { memory_max: 10G, cpu_quota: 600% }
  heavy_classes: { editor: { max_running: 1 } }
```

---

## 9. Pointers

**Research (this folder, branch `research` of `~/games/open-game-maker-2000`):**
- `README.md`: classes, root causes, Tier 1/2 plan, rules to delete.
- `00-scope.md`: Kevin's Tier 1 / Tier 2 split.
- `01-incidents.md`: every dated incident 11-01 → 11-29 and the 52 rules.
- `02-scripts.md`: the script inventory, overlaps and fragility.
- `03-session-bound.md`: what dies with the session, and the token figures.
- `04-external-patterns.md`: the external patterns with citations.
- `tickets.md`: draft contracts and which were filed in core vs moved to aiur.
- `../2026-11-29-visual-parsing.md` (+ `../2026-11-29-visual-parsing/`, with `rim_profile.py`): the effort-floor and look-judge evidence.

**Rules and maps:**
- `~/games/open-game-maker-2000/CLAUDE.md`: every workaround, with dates.
- `~/games/open-game-maker-2000/.claude/skills/gm/SKILL.md`: the Executor checklist.
- `~/games/open-game-maker-2000/docs/layers.md`: what lives at each layer, with open moves.
- `~/games/open-game-maker-2000/docs/meta/<date>/*.md`: the hourly logs (latest 2026-11-29 0230–0615).
- `docs/meta/2026-11-26-request-audit/report.md`.

**Live host glue (not in git):**
- `~/.aiur/repo/its-everdred/open-game-maker-2000/executor/`, key files:
  - `host-steps.sh`, `auto-update.sh`, `automerge.sh`;
  - `og-batch.sh`, `og-merge.sh`, `og-local-ci.sh`, `og-publish.sh`;
  - `decide.sh`, `og-rework.sh`, `retry.sh`, `fresh-thread.sh`;
  - `og-dispatch-watchdog.sh`, `og-cpu-split.sh`, `aiur-ensure-up.sh`;
  - `aiur-keep-current.sh`, `aiur-release-build.sh`, `aiur-release-swap.md`, `.aiur-safe`;
  - `command-listener.sh`, `mock-broker.py`, `file-ticket.sh`;
  - `host-steps.done`, `handoff.md`.
- Header comments explain each script's intent.

**Units, jobs and state:**
- `~/.config/systemd/user/`:
  - `ogm-host-steps.service`, `ogm-auto-update.service`, `ogm-review-relay.service` (since 11-29 07:05Z);
  - `ogm-review-snapshot.timer`, `ogm-meta-pass.timer`, `ogm-health-audit.timer`;
  - `ogm-drive-sync.service`, `ogm-humble-watch.timer`, `ogm-itch-watch.timer`;
  - `ogm-heavy.slice`, `ogm-games.slice` (drop-ins in `user.control/`);
  - `og-publish-flush.timer` (dead).
- Jobs: `~/.local/state/ogm/jobs/` (`health-to-inbox.sh`, `meta-pass-trigger.sh`, `review-snapshot.sh`, plus finished one-shot publish jobs).
- Review relay code: `~/.local/share/ogm/review-relay/`. Its state: `~/.local/state/ogm/review/`.
- Daemon configs: `~/games/open-game-maker-2000/.aiur/config`, `~/games/open-games/.aiur/config` (65+ `.bak` copies beside the core one: caps edited by hand).
- Scratchpad (RAM; being retired): `/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/`, with `aiur-replies.md` (inbox), `relay-reports.txt` and `ops-tickets/aiur-message.md` (the 11 requests).

**aiur issues and PRs already relevant** (state as of 2026-11-29 ~07:10Z):

| Number | State | What |
|---|---|---|
| #8264 | open | Daemon boot hangs before the web endpoint when BuildQueue.Server init blocks on a GitHub read (why core queues are off) |
| PR #8266 | open | Keep tracker label reads off the daemon boot path |
| #8268 / PR #8269 | closed / merged | Fence-held entries with no live worker take a slot after a restart; release slots for workers lost on restart |
| #8267 / PR #8270 | closed / merged | Events channel join replays the whole journal; bound the join backlog |
| #8276 / PR #8279 | closed / merged | P0 ranked behind P1; rank P0 first and name the machine-grant decline |
| #8255 | closed | Tickets with an already-merged PR loop on "No open PR" |
| #8247, #8259, #8243 | closed | Dashboard "status unknown" under load; cache fetch queues; build queue blocks on GitHub blocker hydration |
| #8248 / #8263 | closed / merged | Wakes dropped on enqueue timeout; spool wakes to disk |
| #8237 | closed | Raise the paused-reservation attention from the daemon |
| #8286 / PR #8287 | closed / merged | First `--bg` start after stop fails; wait for epmd |
| #8273, #8274, #8280 | open | Flaky tests after the wake spool |
| #8114 | open | Ticket stays in ci-wait forever after its Refs PR merges |
| #8034 | open | Operator↔Executor conversation thread (send API, wakes, notifications, embeddable component) |
| #8250 | open | Conversation view by work phase |
| #7947 | open | A model or effort change never reaches a running or resumed Codex thread |
| #8062, #7872, #7407, #8016, #8027, #7970, #8066 | closed | Earlier ticket-state fixes (non-blocking Commands idling the fleet, Command expiry, ci-wait rework, merged-PR no-op loop, ci-failed rework, draft handoff, orphan release) |
| #8129, #8134, #8135, #8136 | closed | Outcome gate, budget-broker self-heal, resource concurrency, overlap reviewer |
| #8177, #8191, #8109, #8059, #7468 | closed | Preflight reason unknown, foreign-prefix done label, lease renewers, conditional reads, orphan sweep under load |
