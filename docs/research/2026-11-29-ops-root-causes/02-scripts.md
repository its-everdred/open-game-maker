# Ops root causes 02: the Executor's scripts

Read on 2026-11-29 (~06:40Z) from the code itself: `~/.aiur/repo/its-everdred/open-game-maker-2000/executor/` (called `executor/` below), `~/.config/systemd/user/`, `~/.local/state/ogm/jobs/` and `scripts/meta/`. Read-only: nothing was changed, nothing filed.

## The one root cause under the rest

**`executor/` is not in git.** It is a plain folder. Edits are made with `cp foo.sh foo.sh.bak-<time>`, then an edit or an `mv`. There are **134 `.bak` files (14,653 lines)** next to 41 live scripts: 41 copies of `host-steps.sh`, 22 of `auto-update.sh`, 12 of `play.spec.ts`. No edit gets a diff, a review, a test or a revert. That is why each fix is a one-off patch: the code has no PR flow to pull it toward shared helpers, and nobody can see that the same fix already exists in three other files. Kevin's 11-27 rule ("never making changes out of standard ticket -> branch -> PR merge, upgrade flows") covers aiur and the repos, but not this folder, where most fixes happen.

The folder also mixes code with state. aiur writes its own Executor files here (`*.executor.wakes.ndjson`, claims, watermarks). There are 690 `og-merge-<pr>.log` files, 374 `.og-ci-<pr>.sha` files, 61 aiur build logs and a 2,029-line `host-steps.done`, 447 MB in all.

Size: about 1,700 physical lines of shell and Python (185 KB) plus 455 lines of Playwright specs. Lines are very long: `auto-update.sh` has a 1,749-character line and `host-steps.sh` packs 32 KB into 235 lines, so the line counts below understate the code. Bytes are a fairer measure.

## 1. Inventory

Callers were checked by grepping every script, unit, job, skill, `CLAUDE.md`, `docs/layers.md` and the Open-Games `.aiur/hooks` and `config`, then reading each hit (names in comments do not count). "By hand" means named in `CLAUDE.md`, the `/gm` skill or `layers.md` for the Executor to run.

### Long-running loops

| Script | Lines / KB | What it does | Run by | Changed |
|---|---|---|---|---|
| `host-steps.sh` | 235 / 32.0 | Every 2 min on Open-Games: picks ready PRs for `og-batch.sh`, the visual-stills gate, resumes rework tickets, unsticks `agent:error`, host stills for workpad asks (up to 4 `shell-local/run.sh` runs per ask), nudges idle tickets, triages follow-ups, files Blobs gap audits. Calls `og-cpu-split` and `og-dispatch-watchdog` each loop. | `ogm-host-steps.service` | 11-28 |
| `auto-update.sh` | 121 / 15.9 | Every 30 min: aiur build and swap, stack build and restart of four services, web deploy (hourly cap, quiet hours), Open-Games core-bump PR plus its `og-merge`, mock broker kept alive, /tmp and disk warnings, voice-host ensure. Re-execs when its file changes. | `ogm-auto-update.service` | 11-28 |
| `automerge.sh` | 33 / 3.1 | Every 3 min: merges green, mergeable `aiur/*` PRs on core and Open-Games after a leak-pattern scan; holds visual, `hold-for-look` and `pc:` PRs. | **Nothing durable.** Pid 3157005, started from a tool shell about 34 h ago, not a unit. It dies with the session. `host-pipeline-health.sh` only checks that it is alive. | 11-27 |
| `mock-broker.py` | 250 / 16.8 | Polls every workspace's `.gm-mock/requests/` every 5 s: image mocks (checks reference rights, Codex image route), ElevenLabs voice, `look` checks via headless Claude. | `auto-update.sh` restarts it if `pgrep` finds none. It does not re-exec on edit. | 11-24 |
| `command-listener.sh` | 42 / 3.1 | Wakes the Executor: exits on a new open Command, a newly labelled core human-review, a new `agent:error` or a new line in the reply file. | By hand, re-armed after each wake | 11-25 |

### Merge, CI, publish

| Script | Lines / KB | What it does | Run by | Changed |
|---|---|---|---|---|
| `og-batch.sh` | 152 / 14.5 | Batch merge queue: merges PRs in order on a worktree, runs CI once, bisects a red batch, merges the green sets, closes tickets, publishes each game, asks for review rounds. | `host-steps.sh` | 11-24 |
| `og-merge.sh` | 22 / 4.5 | Single-PR version of the same: CI, merge, close the ticket, publish, ask for a round. | `auto-update.sh` (core bump only); by hand | 11-28 |
| `og-local-ci.sh` | 49 / 5.2 | Replays Open-Games CI for the changed games (plus every game when shared files change), then the boot gate. Has a single-PR mode (fetch, worktree, merge main, `.og-ci-<pr>.sha`) and a tree mode for batches. | `og-batch.sh`, `og-merge.sh` | 11-22 |
| `og-publish.sh` | 22 / 2.2 | Publishes one game from a fresh detached origin main in the shared `~/games/open-games` checkout, under `.og-checkout.lock`; waits for API :4300; retries once on ECONNREFUSED. | `og-batch`, `og-merge`, jobs; by hand | 11-25 |
| `og-publish-flush.sh` | 9 / 0.8 | Publishes games that the hourly publish cap deferred. | `og-publish-flush.timer`, **disabled**. The cap was removed 11-26 and nothing writes `.og-publish.pending`. **Dead.** | 11-25 |
| `local-ci.sh` | 69 / 3.5 | Local replay of core CI for when GitHub Actions is down. | By hand (`CLAUDE.md`) | 11-02 |
| `prune-stale-dist.sh` | 14 / 0.9 | Deletes compiled files under `services/*/dist` whose source is gone. | `auto-update.sh` | 11-09 |
| `qa-hook-once.sh` | 9 / 0.6 | Runs core's `ogm-qa-review-hook` once per deployed sha. | `auto-update.sh` | 11-18 |
| `quiet-hours.sh` | 4 / 0.3 | Exits 0 from 23:00 to 05:00 Pacific. | `auto-update.sh` | 11-25 |

### aiur release and daemons

| Script | Lines / KB | What it does | Run by | Changed |
|---|---|---|---|---|
| `aiur-release-build.sh` | 36 / 2.1 | mise, npm ci, mix deps/compile/release, stages `ogm-release-next` with the CLI and stamp. | `auto-update.sh` (inline) and `aiur-keep-current.sh` (systemd-run) | 11-12 |
| `aiur-keep-current.sh` | 26 / 2.7 | Hourly check: raises the off-main alarm, clears a pin that main now contains, starts a build in `ogm-heavy.slice`. | By hand (`/gm`, `CLAUDE.md` "every audit") | 11-27 |
| `aiur-ensure-up.sh` | 13 / 1.2 | Starts a stopped daemon in a capped scope. | `auto-update.sh` after a swap | 11-27 |
| `aiur-release-swap.md` | 132 lines (doc) | The swap runbook. Its header still describes the 11-02 build. | By hand | 11-27 |
| `og-dispatch-watchdog.sh` | 25 / 2.7 | Restarts the Open-Games daemon after 3 stalled status checks and starts it if absent. | `host-steps.sh` each loop | 11-20 |
| `og-cpu-split.sh` | 17 / 1.3 | Moves the Open-Games daemon tree into `ogm-games.slice` (busctl) and sets the CPU weights. | `host-steps.sh` each loop; the watchdog | 11-19 |
| `fresh-thread.sh` | 39 / 1.7 | Drops a ticket's Codex thread id, redispatches, and prints the new thread's model. | By hand | 11-27 |
| `retry.sh` | 5 / 0.5 | `aiur-main` with 3 tries on "timed out" and a 90 s RPC timeout. | 6 scripts | 11-21 |
| `status.sh` | 12 / 1.6 | `aiur-main status`, load, PRs, build progress. | By hand (layers lists it); `quick-check.sh` replaced it | 11-01 |
| `claude-headless/aiur-claude-stable` + `stable-shim/claude` | 25 | Worker Claude backend: a hard-linked binary, isolation flags, auto-update off. | Both `.aiur/config` | 11-22 |
| `claude-headless/aiur-claude` + `bin/claude` | 10 | The older version of the same. | **Nothing.** The configs point at `-stable`. **Dead.** | 11-21 |

### Rework, decisions, tickets

| Script | Lines / KB | What it does | Run by | Changed |
|---|---|---|---|---|
| `decide.sh` | 31 / 3.1 | Posts an Executor pick decision as a comment, then `rework`. Falls back to relabel, `--todo` and `resume`. | `og-batch`, `og-merge`; by hand | 11-28 |
| `og-rework.sh` | 15 / 1.8 | The same delivery for host-steps and og-batch reworks, with a different fallback label set. | `host-steps.sh`, `og-batch.sh` | 11-27 |
| `pc-rework.sh` | 14 / 1.2 | Reworks an Open-Games `pc:*` ticket on the PC daemon. | `decide`, `og-rework`. The PC Open-Games daemon is retired (layers.md, 11-22) and 0 open `pc:` tickets remain. **Dead in practice.** layers.md says it "remains for core `pc:*` tickets", but it hard-codes `its-everdred/open-games`. | 11-21 |
| `file-ticket.sh` | 24 / 2.0 | `gh issue create`, then `--todo` until `agent:todo` sticks; drops `phase:*` when gm-prototype is missing; `--pc`, `--hold`. | `host-steps.sh`; by hand | 11-22 |
| `pick-page.sh` | 42 / 3.1 | Builds an artifact pick page for one Command. | By hand | 11-15 |
| `tell-aiur.sh` | 8 / 0.7 | Types a brief into the `claude-aiur-fixes` tmux session. | By hand | 11-15 |

### Capture, workspace hooks, odds and ends

| Script | Lines / KB | What it does | Run by | Changed |
|---|---|---|---|---|
| `shell-local/run.sh` | 35 / 3.2 | Builds the web app into a per-run dir, claims a port, runs `play.spec.ts` (185 lines) for app-shell stills. | `host-steps.sh`; by hand | 11-27 |
| `shell-local/clip.sh` | 36 / 3.4 | **The same script, line for line**, plus `URL_QUERY`, running `clip.spec.ts` (200 lines; 156 of its unique lines also appear in `play.spec.ts`). | By hand | 11-27 |
| `shell-games-refresh.sh` | 22 / 1.4 | Fills `shell-games.tsv` (slug → game id, title, TAP, port) from the API sqlite. | By hand (`CLAUDE.md`) | 11-21 |
| `materialize-workspace.sh` | 11 / 0.8 | Symlinks `assets-local` into a workspace and copies skills in (for the OpenRouter sandbox). | Open-Games `after_create` hook | 11-09 |
| `gm-latest-shim.sh` | 10 / 0.9 | Points the workspace `gm` at the host build. | Open-Games hooks (twice) | 11-24 |
| `ws-deps-fresh.sh` | 13 / 1.0 | Reinstalls `node_modules` when the lockfile changed. | Open-Games `before_run` | 11-28 |
| `procs.sh` | 8 / 0.7 | Pids that match a regex, minus the caller and its parents. | `host-steps.sh` only (5 other scripts still use `pgrep -f`) | 11-19 |
| `stack-health.sh` | 13 / 1.2 | Four ports, auto-update log, API log error counts. | By hand (`CLAUDE.md` "every audit") | 11-09 |
| `quick-check.sh` | 18 / 1.9 | One status block: load, freshness, units, LOOK asks, QA failures, `agent:error`. | By hand (`/gm`) | 11-26 |
| `pc-wake.sh` | 12 / 0.5 | Wake-on-LAN for the PC. | By hand | 11-27 |
| `watchdog.sh` | 30 / 2.4 | Old hourly fleet watchdog; reads `automerge.log` VISUAL lines. | **Nothing.** host-steps and the health audit replaced it. **Dead.** | 11-03 |
| `v5-watch.sh` | 7 / 0.4 | Waits for v5 showcase region videos. | **Nothing. Dead.** | 11-02 |
| `epic-icons.sh` | 15 / 1.2 | One-off aiur feature icon edits. | **Nothing. Dead (one-off).** | 11-01 |
| `sonniss-fetch.sh`, `sonniss-fetch-retry.sh` | 79 / 6.1 | One-off Sonniss download and import; 95 % identical to each other. | **Nothing. Dead (one-off).** | 11-02 |
| `progress.py` | 41 / 3.0 | V1 build progress PNG. | **Nothing. Dead.** | 11-03 |
| `shell-shots.mjs` | 19 / 1.3 | Early shell screenshot script. | **Nothing. Dead.** | 11-08 |
| `note.sh` | 7 / 0.4 | Adds a dated line to `handoff.md` above a marker. | **Broken.** The marker is gone from `handoff.md` (0 matches), so its assert fails. | 11-01 |

### systemd user units and jobs

| Unit / job | What it does | State |
|---|---|---|
| `ogm-host-steps.service` | Runs `host-steps.sh`. Hard-codes `HS_ATTENTION` to this Claude session's `/tmp` scratchpad. | active |
| `ogm-auto-update.service` | Runs `auto-update.sh`. `KillMode=process`, because the four stack services are its children. | active |
| `og-publish-flush.timer/.service` | Every 10 min, `og-publish-flush.sh`. | disabled, **dead** |
| `ogm-health-audit.timer` → `jobs/health-to-inbox.sh` | Hourly `host-pipeline-health.sh` into the scratchpad inbox (hard-coded session path). | active |
| `ogm-meta-pass.timer` → `jobs/meta-pass-trigger.sh` | At :15, types `/meta-improve` into the Executor's tmux session. | active |
| `ogm-humble-watch`, `ogm-itch-watch` | Store watchers (`~/.local/bin/humble-watch.py`, 104 lines; itch `check.sh`). `humble-watch.py` also hard-codes the session scratchpad. | active |
| `ogm-drive-sync.service` | Drive watch folder (repo script). | active |
| `ogm-heavy.slice` | Memory cap for heavy jobs. | active |
| `aiur-host-update.timer` | Hourly npm upgrade check for aiur-claude and codex. | active |
| `ogm-humble-watch.timer.bak` | Leftover copy. | stray |
| `jobs/gc-publish-after-fix{,2}.sh`, `jobs/publish-after-1570.sh` | One-shot "wait until the dist contains string X, then publish". All have finished (`.done` files). | **dead** |

### `scripts/meta/` (in git)

| Script | Lines | What it does | Run by | Last commit |
|---|---|---|---|---|
| `review-loop-metric.py` | 424 | Times each review-loop stage from local files. | Hourly pass; `host-pipeline-health` check 13 | 11-21 |
| `silent-misses.py` | 172 | Groups empty results in worker transcripts. | Hourly pass | 11-24 |
| `host-pipeline-health.sh` | 51 | 13 host checks; marks repeats PERSISTING. | `health-to-inbox.sh` | 11-28 |
| `prod-freshness.py` | 50 | Last good publish per game against main. | `quick-check.sh`; hourly pass | 11-20 |
| `skill-usage/*.py` | 133 | One-off skill usage scan (11-08). | By hand, rarely | 11-08 |

## 2. Overlap and duplication

**A. Merge and publish: two copies of one merge queue.**
- `og-merge.sh` and `og-batch.sh` share whole blocks copied by hand: the `cc()` close-check function (byte for byte, including the 6×30 s loop), the "Refs #n keeps the ticket open" rule, close-on-merge, the publish set, and the same 300-character "Post the review round for Kevin…" `decide.sh` call. Any fix to one has to be made twice. The publish retry has already drifted apart: `og-merge.sh` retries only on a dropped connection (its comment explains why: on a client timeout the API still finishes, so a retry publishes a second build), while `og-batch.sh` retries **any** failure 3× after 120 s sleeps, under a comment saying it does the opposite.
- `og-merge.sh` now exists only for the core-bump PR, because host-steps skips `executor/core-bump` ("auto-update owns the core bump"). So `og-batch.sh` keeps a core-bump branch (line 96) that never runs, and `og-local-ci.sh` keeps a single-PR mode (fetch, worktree, merge main, `.og-ci-<pr>.sha`) only for `og-merge.sh`. That mode repeats og-batch's step 1.
- Three different "shared files" regexes: `og-local-ci.sh` and og-batch's `SHARED` (vendor, lockfile, package.json, workspace, tsconfig.base, packages) and the publish rule (vendor, packages, lockfile only). A root `package.json` change is tested on every game but publishes none.
- The web deploy gate (hourly, quiet hours, pending flag) is written twice inside `update_ogm` (lines 67–68 and 79–82).
- The Open-Games half of `automerge.sh` waits for a `required` check that Open-Games no longer gets (local CI replaced it), so it overlaps host-steps on paper and does nothing in practice. Its hard-coded hold list `aiur/(3|4|5|15|22|32)` dates from 11-03.

**B. aiur release: four scripts, one runbook and two inline functions.**
- `auto-update.sh update_aiur` and `aiur-keep-current.sh` both start `aiur-release-build.sh`, with different rules. auto-update builds inline inside its own loop, under `nice`, in its unit's cgroup, at most every 6 h, and still treats `.aiur-pin` as **the build target** (`want=$pin`). keep-current builds via `systemd-run` in `ogm-heavy.slice` with no throttle, and treats the same pin as **an alarm** (Kevin 11-27: main only). Each uses its own `pgrep` pattern to spot a running build, and both write the same log name.
- After the build, `auto-update.sh` copies `aiur-cli` into the staged release (line 34), but `aiur-release-build.sh` already did that (line 140).
- `swap_aiur` patches the `aiur-main` header with `sed "s/(main …)/…"`. The live header has no `(main …)` text, so the edit does nothing.
- `aiur-release-swap.md` (132 lines) restates the same steps by hand and still describes the 11-02 build. `layers.md` still says the release is "built from the commit in `executor/.aiur-pin`".

**C. Is the daemon up? Four answers.**
- `aiur-ensure-up.sh` finds the daemon's beam by its cwd. `og-dispatch-watchdog.sh` and `og-cpu-split.sh` find it by the instance id `940a3884be` in its command line. auto-update uses `pgrep -f`.
- Getting a daemon into a capped slice also has two answers: `aiur-ensure-up` starts it inside a `systemd-run --scope` with memory and CPU caps; the watchdog starts it bare (`aiur-main --bg`) and then `og-cpu-split` moves the running tree with `busctl` (so it does this every 2 min).
- `aiur-main status` is wrapped four times, with timeouts of 40, 60, 90 and 150 s (`aiur-ensure-up`, the watchdog, `retry.sh`, `status.sh`), and `quick-check`, `command-listener` and host-steps call it raw.
- After a restart the watchdog runs `set max-agents 10`. The Open-Games config cap is 6 (Kevin 11-26: "don't hard code"), so every watchdog restart quietly raises the cap past his ceiling.

**D. Rework delivery: one action, three scripts and two inline copies.** `decide.sh`, `og-rework.sh` and `pc-rework.sh` each do comment, `rework --reason`, then on failure comment, relabel, `--todo`, and `resume` if it printed "kept 1 in flight". `decide` and `og-rework` remove different label sets and match different success words (`resumed|queued|recorded|reads the reason|decision=allow` against `max_concurrent_agents_reached|Bare aiur|unknown command`). host-steps has two more inline copies (the exit-137 requeue and the follow-up `--todo` loop), and `file-ticket.sh` has a third `--todo`-until-it-sticks loop. The fallback became the main path on 11-27, when plain aiur main dropped `rework`: every script went through its "Bare aiur" branch.

**E. Stills and capture: three copies plus a core tool.** `shell-local/run.sh` and `clip.sh` differ in 4 lines. `play.spec.ts` and `clip.spec.ts` share most of their setup (156 lines). Core already ships `gm look shell` (`packages/gm-cli/dist/commands/look/shell.js`, core #782), which was meant to retire host stills, yet host-steps still runs `run.sh` up to four times per ask (one per Blobs mode), inline, for up to 25 min each.

**F. Health: seven checkers with no shared state.**
- `stack-health.sh` (ports, auto-update log), `quick-check.sh` (freshness, units, LOOK asks, QA, errors), `host-pipeline-health.sh` (13 checks), `prod-freshness.py`, `status.sh`, the dead `watchdog.sh`, and core's own `ops/bin/ogm-status --check`.
- The port list `4300 4301 10000 4302` is written out in `stack-health.sh`, twice in `auto-update.sh` and once in `og-publish.sh`.
- `host-pipeline-health.sh` checks that `automerge.sh` is alive inside a `for` loop over two log files, so it prints that line twice.

**G. Wake and inbox paths: five.** `command-listener.sh` polls Commands, labels and the reply file. aiur already writes `*.executor.wakes.ndjson` into the same folder (four `tail -F` readers are running). host-steps appends `HS_ATTENTION` lines. `health-to-inbox.sh` appends health lines. `meta-pass-trigger.sh` and `tell-aiur.sh` each type into a tmux pane with their own `send-keys` recipe.
- The inbox path, a `/tmp` scratchpad tied to one Claude session id, is hard-coded in `ogm-host-steps.service`, `quick-check.sh`, `health-to-inbox.sh` and `humble-watch.py`. `host-pipeline-health.sh` picks "the newest scratchpad" instead. After a session change these split: half write to the old inbox and half read the new one. The folder lives in RAM-backed `/tmp`, so a reboot wipes it.

**H. Core already has productised versions of three host jobs.**
- `services/core-bump` (623 lines of TypeScript, with `ops/systemd/ogm-core-bump.timer`) does what `_bump_open_games` does in 23 very long shell lines.
- `ops/bin/ogm-prod-start` and `ops/systemd/ogm-{api,commit,games,rooms}.service` start the services as units in `ogm-prod.slice`; `restart_services` does the same with `setsid nohup node …` children of the auto-update loop. That is the reason for `KillMode=process` and for the "never kill the four auto-update subshells" rule.
- `ops/bin/ogm-publish` wraps `gm publish`, which builds at the repo's remote main (or `--sha`). `og-publish.sh` checks out the shared checkout first.

## 3. Fragility hotspots

**Loops that keep old code in memory.**
- `automerge.sh` and `mock-broker.py` never re-exec. An edit applies only after someone kills them by pid. Neither is a unit: automerge lives in a tool shell, and the broker restarts only when `pgrep` finds none, so a stale copy runs forever.
- `host-steps.sh` and `auto-update.sh` re-exec, but only at the loop boundary. auto-update's boundary comes after `sleep 1800`, an inline aiur build (~1.5 h cold), a web deploy (`timeout 5400`) and an inline `og-merge` start. host-steps' boundary comes after serial stills (up to 4 × 25 min per ticket). `CLAUDE.md` records edits that took hours to go live (01:25–03:00Z edits not live at 04:45Z on 11-23).
- `host-steps.done` holds the real state: 2,029 append-only lines of 21 key types (`merge`, `stills`, `nudge`, `visgate`, `judged`, `esc-idle` and so on), read with `grep -qx` and never pruned. Two flags decide what a PR may do. Keys are keyed on short shas of different lengths: `judged:` uses 9 characters, the stills folder 8, `stills:` the `--short` default.

**Locks held across long work.**
- `.og-merge.lock` is held for a whole `og-batch` run: CI for every set, the bisect rounds, merges, up to 3 min of close-check sleeps per PR, and publishes of up to 90 min × each game × 3 tries. While it is held, the core bump is deferred and the bump's own `og-merge.sh` waits in `flock`.
- `.og-checkout.lock` is held for a whole publish (the `gm publish` build is allowed 90 min). The core bump takes the same lock, and every publish runs one at a time.
- The shared checkout `~/games/open-games` is checked out by publish and bump under that lock, but `og-local-ci.sh` and `prod-freshness.py` fetch into it without the lock. prod-freshness even reads `FETCH_HEAD`, which `CLAUDE.md` forbids for exactly this reason.

**Retries that don't check the cause.**
- og-batch's publish retry, covered in 2A.
- `retry.sh` retries any command on "timed out", including commands that change state (`rework`, `--todo`, `redispatch`), whose first try may have landed.
- `og-dispatch-watchdog.sh` counts "timed out" as a stalled dispatch. Under load, status times out, so the watchdog restarts the daemon (about 4 min), which adds load and resets the cap to 10.
- `file-ticket.sh` (5×), the follow-up triage (3×) and `cc()` (6×30 s on empty output) loop until output looks right.
- Success is judged by grepping command output for English words (`resumed|queued|recorded|reads the reason`), so a CLI wording change silently turns success into the fallback path, as happened on 11-27.

**Hard-coded values.**
- The session scratchpad path, in 4 places (2G).
- Daemon ids `940a3884be` and `e110d74831` in `og-cpu-split`, the watchdog and `fresh-thread`.
- Service ports, in 4 places.
- The node path `v24.14.0`, in 5 places (`aiur-ensure-up`, both claude shims, both `aiur-claude` wrappers).
- The full `PATH` copied into 3 unit files, including a versioned Khala plugin path (`khala/0.4.17`).
- `max-agents 10` in the watchdog.
- The automerge hold list.
- Shell ports `43179+` in `shell-games.tsv` and `run.sh`.
- Blobs policy inside generic host-steps code. The follow-up triage adds **`game:blobs` to every worker follow-up, whatever its game** (line 202). The gap audit files Blobs tickets only, and the default TAP and the blocks/both mode stills are Blobs-only.

**Reading logs and text instead of state.**
- `prod-freshness.py` dates each publish by its **log file's mtime**, so any later append to an `og-merge-<pr>.log` moves the date. It also finds publishes by grepping `exit=… og-publish` lines.
- `stack-health.sh` greps `auto-update.log` for DOWN or FAILED.
- `quick-check.sh` greps the inbox for "waits for your look" and then checks done keys.
- og-batch decides "network failure, not the PR's fault" from a regex over the last 5 log lines.
- host-steps finds stills asks by regex over the newest workpad comment (`Executor: shell stills … TAP=…`), and decides "stuck" by grepping `run.log` across other tickets' folders.
- `command-listener` keeps its own seen file.
- `pgrep -f` is still in `auto-update.sh` (twice), the watchdog and `aiur-ensure-up`, although `procs.sh` exists because of it.

## 4. Proposed target shape

Principle: one owner per job, state in files or APIs rather than in log text, every long job a unit, and everything in git. Layer placement follows `docs/layers.md` ("host glue is temporary by design"). Each stage below can be its own PR.

**Stage 0: put the folder in git (Tier 1, about 1 h, no behaviour change).** Make `executor/` scripts a directory in this repo (for example `ops/executor/`, with `executor/` a symlink or the units pointing there), add `.gitignore` for logs, `.sha`, `.done` and aiur's state files, commit the live versions, and delete the 134 `.bak` files (git history replaces them). From then on every edit is a PR, and `CLAUDE.md`'s `mv`-over rule becomes `git pull` plus a unit restart. This is the change that stops one-off patches; everything after it is cleanup.

**Stage 1: delete what nothing calls (Tier 1, minutes).** Delete `watchdog.sh`, `v5-watch.sh`, `epic-icons.sh`, both `sonniss-*`, `progress.py`, `shell-shots.mjs`, `note.sh` (broken), `og-publish-flush.sh` with its timer and service, `claude-headless/aiur-claude` with `bin/`, `pc-rework.sh` and its branches in `decide`/`og-rework`, the three finished jobs, `ogm-humble-watch.timer.bak`, the dead core-bump branch in `og-batch.sh`, and `status.sh` (quick-check covers it). That is about 330 lines.

**Stage 2: merge the duplicates (Tier 2).**
- **One merge path.** `og-merge.sh <pr>` becomes `og-batch.sh <pr>@<sha>@<branch>`. The bump PR enters the same batch (host-steps stops skipping it; auto-update stops starting merges). Drop `og-local-ci.sh`'s single-PR mode. Put the shared pieces (`close_ticket`, `publish_games`, `ask_round`, one `SHARED` regex, a publish retry that checks the cause) in one `lib.sh` sourced by both. About −90 lines, and the retry bug goes.
- **One rework path.** `rework.sh <og|core> <ticket> <reason> [--decision]` replaces `decide.sh` and `og-rework.sh` and the inline copies in host-steps and file-ticket. Success is read from `--json` exit status or labels, not from words. About −50 lines.
- **One capture script.** `shell-local/run.sh MODE=stills|clip`, with the shared Playwright setup in one helper imported by both specs. About −35 shell lines and about −120 spec lines.
- **One aiur upgrade.** `aiur-upgrade.sh` (check main → build in `ogm-heavy.slice` → wait for SAFE → swap → ensure up), called by auto-update and nothing else. Delete pin support (main only), the duplicate CLI copy and the no-op `sed`, and keep `aiur-keep-current.sh` as a read-only `--status`. Cut `aiur-release-swap.md` to a short recovery note. About −60 lines of code and −100 lines of doc.
- **One daemon helper.** `daemon_pid <instance>` and `aiur_status <dir>` in `lib.sh`, used by the watchdog, `ensure-up` and `cpu-split`. Start daemons only through the capped-scope path, so `og-cpu-split.sh` and its busctl move go. The watchdog stops counting timeouts as stalls and stops setting `max-agents`. About −30 lines.
- **One health check.** `health.sh` folds in `stack-health`, `quick-check`, `prod-freshness` (reading publish results from a `publishes.ndjson` that og-publish writes, not from log mtimes) and `host-pipeline-health`. About −80 lines.
- **One inbox path,** set once in a `~/.config/ogm/executor.env` (on disk, not in `/tmp`), read by every unit and script.

**Stage 3: move pieces to their layer (Tier 2, through tickets).**

| Piece | Goes to | Why it fits |
|---|---|---|
| `bump_open_games` (auto-update) | **core**: `services/core-bump` + `ogm-core-bump.timer`, which already exist | Removes the hardest-to-read 23 lines and the lock dance with og-merge |
| `restart_services` | **core**: `ogm-prod-start` and the `ogm-*.service` units, which already exist | Services stop being children of a shell loop, so `KillMode=process` and the "never kill those subshells" rule go |
| `og-publish.sh` checkout dance | **core**: `ogm-publish` / `gm publish --sha <main>` | No shared-checkout lock for publishes |
| host stills in host-steps, `shell-local/*` | **core**: `gm look shell` (#782, shipped) run by workers | Deletes the largest block of host-steps and about 525 lines of capture code |
| `og-batch` + `og-local-ci` merge queue | **aiur**: a local merge queue for repos without hosted CI (aiur already runs a merge queue on its own repo) | Any aiur project without Actions needs it |
| `automerge.sh` | **aiur**: merge on green, a hold label, a leak scan | Generic; today it is not even a unit |
| `command-listener.sh`, `HS_ATTENTION`, `health-to-inbox` | **aiur**: the Executor wake feed (`*.executor.wakes.ndjson` already exists) | One wake path |
| `og-dispatch-watchdog`, `og-cpu-split`, `aiur-ensure-up`, `retry.sh`'s RPC timeout, `fresh-thread.sh`, the rework fallback, the resume-rework sweep, `file-ticket`'s `--todo` loop, follow-up triage | **aiur** (layers.md already lists most as open moves) | Daemon self-heal, slice placement, sane timeouts, thread reset, a decision that resumes the worker, blocked-by on follow-ups |
| `mock-broker.py` | **core**: a mock service unit, per the layers.md open move | Gets a unit, a restart on deploy and tests |
| Blobs-only policy in host-steps (gap audits, mode stills, `game:blobs` on follow-ups) | **Open-Games** game config, or deleted | Fixes the wrong-game label now |

What stays as host glue afterwards: a thin `host-steps.sh` (the visual-judgment gate until in-app review, about 40 lines), `auto-update.sh` (update the stack, call `aiur-upgrade`, web deploy cap, about 40 lines), `health.sh`, `lib.sh`, the three workspace hooks (merged into one `ws-hook.sh`), `pick-page.sh` until in-app review, `tell-aiur.sh`, `pc-wake.sh`, `procs.sh`, `quiet-hours.sh` and the claude shim.

**Estimate.**

| Stage | Physical lines removed | Bytes removed |
|---|---|---|
| Today | (about 1,700 lines of shell and Python, 185 KB, plus 455 lines of specs) | |
| Stage 0 | 14,653 lines of `.bak` (not counted below) | |
| Stage 1 (dead code) | about 330 (about 20 %) | about 25 KB |
| Stage 2 (merges) | about 450 more (Playwright included) | about 45 KB |
| Stage 3 (moves) | about 700 more | about 85 KB |
| **End state** | about 450 lines of host glue left, **about 75 % less** | about 35–40 KB |

Stage 3 also lets `CLAUDE.md` drop most of its host-script rules (lock holders, `mv`-and-restart, the auto-update subshells, `pgrep -f`, `FETCH_HEAD`, bump deferral), which today exist only to keep these scripts from tripping over each other.

**Tier 1 picks, cheap and safe before Monday:** stage 0 (git), stage 1 (deletes), and four one-line bug fixes found here:
- og-batch's publish retry: retry only on a dropped connection, as og-merge does.
- The watchdog's `max-agents 10`: remove it.
- The follow-up triage's `game:blobs` label: use the ticket's own game label.
- `prod-freshness.py`: fetch into its own ref instead of reading `FETCH_HEAD`.

Also make `automerge.sh` a unit, so it survives the session.
