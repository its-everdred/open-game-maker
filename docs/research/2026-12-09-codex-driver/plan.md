# Codex driver: design and units

2026-12-09. Built from `requirements.md`, `aiur-codex-worker.md`, `workspace.md` and `state-contract.md` in this folder.
The scripts live in the Executor scripts dir, `~/.aiur/repo/its-everdred/open-game-maker-2000/executor/` (written as
`executor/` below). That dir is not a repo we PR, so this plan is the record of what is there.

## Goal
The Executor starts Codex workers on game and core tickets itself and moves them along with small deterministic
scripts while both aiur daemons are paused (R1, R2). Each worker gets what an aiur Codex worker gets: the same
workspace, hooks, skills, pre-prompt, CODEX_HOME and sandbox (R3). Code makes the routine moves, and the Executor
makes only the judgment calls (R4). Each unit is a small CLI with `--dry-run` and plain-file state, so one rebuilt
aiur component can replace it later behind the same contract (R11).

## Shape

```
Executor (judgment: order R5, relevance, rework text, picks, errors)
   │ codex-launch.sh <og|core> <n>            codex-reconcile.sh (each pass)
   ▼                                            │ reads unit/log/labels/PR, makes routine moves
prepare-workspace.sh ─► codex-prompt.py ─► systemd-run (ogm-games.slice) ─► codex-run.sh ─► codex exec --json
   ▲ usage gate: codex-usage.sh                 state: ~/.local/state/ogm/codex-driver/<og|core>-<n>/
existing merge path (unchanged, R9): host-steps/og-batch/og-merge/og-publish (games), ship-on-green (core)
aiur-paused flag: executor/.aiur-paused (decide.sh, og-rework.sh, file-ticket.sh, host-steps.sh skip aiur-main)
```

Tickets keep the `agent:*` labels, the `aiur/<n>` branches and the `## Agent Workpad` comment, because every
existing script joins on them (state-contract.md §1, §3).

## Units

| Unit | CLI | Contract (in → out) | aiur part it stands in for |
|---|---|---|---|
| Workspace | `executor/prepare-workspace.sh [--dry-run] <og\|core> <n>` | Reuses `~/.aiur/w/its-everdred/<repo>/<n>`, or creates it: after_create runs in a stage dir, the result is checked, then promoted, and aiur's skills and git hooks are copied from a sibling. Then a fast-forward-only branch sync, a host `pnpm install` when node_modules is missing, and before_run. Last line `exit=<n> prepare-workspace <kind> <n>`. Codes: 3 ambiguous dir, 4 after_create, 5 tracked changes, 6 diverged, 7 before_run | `Workspace.create_for_issue` + `finish_provisioning` + `before_run` |
| Usage gate | `executor/codex-driver/codex-usage.sh [CODEX_HOME]` | Reads the weekly window from the newest rollout that carries `rate_limits`; exit 1 at or over `CODEX_USAGE_MAX` (98) | aiur usage meter / dispatch floor |
| Prompt | `executor/codex-driver/codex-prompt.py <og\|core> <n> <ws> [--resume --since ISO --note T]` | stdout = prompt, stderr = byte report. Exit 4 when the mapped skills exceed the cap, 5 when a skill is missing | `TurnPrompt` / `PromptBuilder` / skills preload |
| Launcher | `executor/codex-launch.sh [--dry-run] [--resume] [--note T] [--no-prepare] [--force] <og\|core> <n>` | Refuses when running, held or over the usage gate. Prepares, assembles, starts `codex exec` as transient unit `codex-<kind>-<n>-<runid>`, sets `agent:in-progress`, and waits ≤120 s for the thread id. Last line `exit=<n> codex-launch …` | dispatch + `codex app-server` adapter |
| Runner | `executor/codex-driver/codex-run.sh <sd> <runid> <prompt> -- <cmd>` | Feeds the prompt on stdin and writes `run-<id>.jsonl`, `thread`, `pid`, `started_at`, `ended_at`, `exit` and one `runs.tsv` row per run (timing baseline, R8) | agent runner turn loop |
| Reconciler | `executor/codex-reconcile.sh [--dry-run]` | One line per driver-launched ticket: RUNNING, STALE, HELD, DONE, MERGE, WAIT, RED, REWORK, CONTINUE, RESTART or ERROR. Makes only routine moves | orchestrator CI lifecycle + handoff + retries |
| aiur-paused flag | `executor/.aiur-paused` (file) | While it exists, the four scripts skip `aiur-main` and deliver by comment + label. Remove it to hand moves back to aiur | — (the switch for R11) |

### Workspace
This is workspace.md §4 with two changes:
- `--dry-run` is read-only. It uses `ls-remote` instead of fetch and runs no hooks.
- A check after after_create, added after a real failure on 12-09: `~/games/open-games` had a worktree on
  `aiur/1528`, so the hardlinked clone already had that branch. The hook's `checkout -b` failed silently and left an
  empty index with every file staged as deleted. The script now refuses to promote such a stage (exit 4). The og
  hook should also stop ignoring that failure (open item 3).

### Prompt (aiur-codex-worker.md §2, cold mode)
The prompt is built in this order:
1. **Driver overrides.** These replace the daemon's tools:
   - labels change with `gh issue edit`;
   - `emit_*`/Commands become workpad `Needs Kevin:` / `Executor:` lines;
   - operator messages are issue comments;
   - the worker keeps the workpad comment, pushes `aiur/<n>`, opens the PR with `gh pr create --draft`, runs
     `ce-code-review`, runs `gh pr ready`, then sets `agent:ci-wait`;
   - it never runs `gh pr merge`.
2. The manual-only checks and shared agent instructions. These come from aiur `b647ed64a8`
   `src/prompts/shared-agent-instructions.md` with the publication markers stripped, and the result is the
   same text as the #1501 rollout (checked with diff).
3. The skills block. Mapped skills come from `agent.skills.by_label` (plus `by_lane` through `build-lane:<lane>`), in
   the issue's label order, with the full SKILL.md text, then the other installed skills as a name and description.
   - Each skill resolves from the workspace's `.claude/skills` or `.agents/skills` first.
   - If it isn't there, the host fallbacks are the ones `agent-context.sh` uses, and the report marks each one
     `HOST FALLBACK`. aiur strict mode would pause there.
   - **The size check fails loudly.** When the mapped SKILL.md bytes exceed the repo's `preload_max_bytes` (og
     163840, core 98304), the script prints the per-skill table and exits 4 (`SKILLS_CAP=<bytes>` overrides it).
     This replaces the 23-hour silent pause.
4. aiur's integration branch, local tests and agent review sections, copied from the #1501 rollout. Both repos have
   the same `merge_policy`.
5. `.aiur/prompt.md`, rendered with the six `issue.*` variables. The title and body are wrapped in
   `<external-content>`. Labels are joined with `, ` (aiur joins with nothing).
6. The newest 20 comments (8 KB each), then the newest `Executor…` comment in full. The worker is told it is the rework
   reason when the state is `rework`.

`--resume` sends a continuation instead: the Executor comments since the last start plus `--note`.

Measured on 12-09 (prompt bytes):

| Ticket | Prompt | Mapped skills |
|---|---|---|
| og 1529 | 165,599 B | 96,294 B of 163,840 B |
| og 1528 | 145,864 B | 75,106 B |
| core 2215 | 59,876 B | none mapped |

aiur's own #1501 prompt was 164,620 B.

### Launcher
- **Process.** It runs `codex exec --json -C <ws> -s workspace-write --add-dir <root>… -c approval_policy="never" -c
  sandbox_workspace_write.network_access=true [-c model_reasoning_effort="<e>"] -o last-message.md -` with
  `CODEX_HOME=~/.aiur/accounts/codex/gamebuilder`.
  - The model, effort, features and shell env therefore come from that config.toml, as under aiur.
  - A `model:<effort>` label wins.
- **Writable roots.** The roots come from the repo's `turn_sandbox_policy.writableRoots`, plus the ones aiur adds:
  `<ws>/.git`, `.agents`, `.codex` and the per-repo `.aiur-{hex,mix,npm-cache}`, when they exist.
- **Env.** The worker gets `TMPDIR=<ws>/.aiur-runtime/tmp`, `AIUR_BASE_BRANCH=main`, `AIUR_AGENT_WORKSPACE` and
  `MISE_TRUSTED_CONFIG_PATHS`. Provider keys and `GH_TOKEN`/`GITHUB_TOKEN` are unset, so `gh` and `git` use the
  host's its-everdred login from `hosts.yml` and the gh credential helper.
- **Resume.** `--resume` runs `codex exec resume <thread> … -c sandbox_mode="workspace-write" -c
  sandbox_workspace_write.writable_roots=[…]`. `exec resume` has no `-C`, `-s` or `--add-dir`, and the unit's
  WorkingDirectory is the workspace.
- **Transient service, not a scope** (a change from the brief). The launcher starts the worker with `systemd-run
  --user --collect --unit=… --slice=ogm-games.slice` as a transient *service*, which keeps the slice's 10 GB/800 %
  caps (R7).
  - A `--scope` stays tied to the calling shell, and CLAUDE.md records detached children of tool shells dying with
    them.
  - A service survives the caller and a login switch.
  - Liveness is `systemctl --user is-active <unit>`, and stop is `systemctl --user stop <unit>`.
- **Usage gate.** The launcher refuses at ≥98 % of the weekly window unless `CODEX_ALLOW_OVER=1`, which logs `OVER
  LIMIT` to stdout and `<sd>/over-limit.log`. Only Kevin's own word sets it: prepaid credits.
- **Holds.** It refuses `agent:paused`, `hold:*`, `pc:*` and closed issues without `--force`.

### Reconciler
It acts on driver-launched tickets only: those with a state dir and a `unit` file.

| Verdict | Condition | Move |
|---|---|---|
| RUNNING / STALE | unit active; STALE = log idle ≥90 min (`CODEX_IDLE_MIN`) | none. STALE is reported for the Executor to judge |
| HELD / DONE | `agent:paused`/`hold:*`/`pc:*`, or closed | none |
| WAIT | og-merge in flight on the PR (`procs.sh`); core `required` pending; `agent:human-review` | none |
| MERGE | ready PR. Games: host-steps batches it, with the og-merge command printed for by-hand use. Core: `required` green, so ship-on-green merges it | `+agent:ci-wait −in-progress −human-review` |
| RED | core ready PR, `required` failed | resume with the failing check names and URLs |
| REWORK | `agent:rework` (og-rework/og-batch/decide.sh put the reason in a comment) | resume, or a cold start with no thread |
| CONTINUE / RESTART | worker exited with a draft PR / no PR, not in human-review | one resume per PR head (or per no-PR state) with a "finish and hand off" note |
| ERROR | the same head after one retry | `+agent:error −in-progress`, plus an `HS_ATTENTION` line. The Executor reads the log |

All resumes go through `codex-launch.sh`, so the usage gate and hold checks apply. Games red on og-batch reach the
reconciler as `agent:rework` through og-rework. Core has no rework writer, so the reconciler reads `required` itself.

### aiur-paused flag (state-contract.md §2, items 1–3)
While `executor/.aiur-paused` exists:
- `decide.sh` posts the comment, then relabels: `agent:todo` when no PR is open, else `agent:rework`. It makes no
  `message`, `rework`, `--todo` or `resume` call.
- `og-rework.sh` posts the comment and sets `agent:rework`. It makes no `rework`, `--todo` or `resume` call.
- `file-ticket.sh` adds `agent:todo` with gh and exits 0. Before this change it exited 3.
- `host-steps.sh` skips the rework `resume` loop, `commands --filter open` and `status`, and the 137 requeue
  `--todo`. The follow-up queue adds `agent:todo` with gh.

The edited copies were moved in with `chmod --reference` + `mv`, and backups are `*.bak-20261209-aiurpaused`.
host-steps re-execs itself at its loop boundary, so no restart was needed.

## Left to the Executor (judgment)
- Which ticket starts next: Kevin's queue order (R5), a relevance re-check, `priority:*`, and holds. There is no
  automatic pickup of new `agent:todo` tickets yet.
- STALE and ERROR tickets.
- The rework and decision text.
- Cards for Kevin: hand-driven workers raise no Commands, so `review-all-build.py`'s `uncarded_reviews()` surfaces
  their rounds.

## Open items, in order
1. **First real run** after the Codex reset (2026-12-10T07:37Z): one ticket, end to end. Confirm the following
   (all untested):
   - the thread id is captured;
   - `gh`/`git push` work inside the sandbox with the host login;
   - `--add-dir <ws>/.git` makes commits possible;
   - `exec resume` accepts the `-c` sandbox keys.
   Then widen to 2–3 workers (R10).
2. **Pool cap and pickup:** a `codex-pick.sh` that starts the next `agent:todo` ticket in queue order when fewer than
   N units are active, `free -g` ≥ 8 GB and load is below the cap (R7). Not built.
3. **og after_create hook:** add `set -e` around clone and checkout, or `git checkout -B`, so the failure above cannot
   recur under aiur either.
4. **Daemon un-pause risk** (state-contract.md §2.6): `og-dispatch-watchdog` and auto-update's release swap can
   restart a paused daemon. Hold them, or confirm that the global pause survives a restart.
5. **`ticket-ledger.py`:** read liveness from `<sd>/unit` instead of `aiur-main agents` (state-contract.md §3,
   item 4).
6. **Timing baseline (R8):** `runs.tsv` per ticket has start, end, exit and thread. Fold it into `baseline-*.md`.
