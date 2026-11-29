# Ticket drafts: ops root causes

Drafts only. Nothing here has been filed. Evidence references point at this folder: `01` = `01-incidents.md`, `02` = `02-scripts.md`, `03` = `03-session-bound.md`, `04` = `04-external-patterns.md`.

## Conventions for every draft

- **Names used below:**
  - `LIVE` = `~/.aiur/repo/its-everdred/open-game-maker-2000/executor` (the live Executor folder: scripts plus state);
  - `STACK` = `~/ogm-stack` (core main, what runs);
  - `REPO` = the core repo `its-everdred/open-game-maker`, branch `main`.
- **Filing.** File with `executor/file-ticket.sh <repo-dir> "<title>" <body-file> <labels…>`, which also sets `agent:todo`.
  - Tier 1 labels: `priority:1 build-lane:ops`.
  - Tier 2 labels: `priority:3 lane:ops build-lane:ops`.
  - `build-lane:ops` has no skills mapped; add `ops: [gm-verify]` under `agent.skills.by_lane` in the core `.aiur/config` if workers should load one.
- **Who does what.**
  - Workers can't write `LIVE`, `~/.config/systemd/user/`, `~/.local/state/ogm/` or the session scratchpad. They write code, unit files and tests in `REPO` and open a PR.
  - Every draft has an **Executor install step** that runs on the host after the merge. The ticket isn't done until that step and its check have run.
- **Rules for the implementer.**
  - Use `bash -n` and `shellcheck -S error` on every shell file you touch.
  - Never put a `//` comment mid-line in scripted JS edits.
  - Never use `pgrep -f`/`pkill -f`; use `ops/executor/procs.sh` (after T1-1).
  - Write every state file through a temp file and `mv`.
  - No new provider keys, no paid services.
- **Repos:** `its-everdred/open-game-maker` (core, here), `its-everdred/open-games` (games), `aiur-team/aiur` (aiur, filed and built by the PC aiur session; send it over Khala and tmux per the `/gm` skill).

---

# Tier 1 (before Monday 09:00 PT)

## T1-1 Put the Executor scripts in core git, with an install step and a drift check

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** Executor host step (only the Executor can read `LIVE`), done through a normal branch and PR.
- **Depends on:** nothing. Blocks T1-2 to T1-8.

**Observed problem.** `LIVE` is not a git repo (02 "The one root cause").
- Edits are `cp x x.bak-<time>` then `mv`: 134 `.bak` files (14,653 lines) sit next to 41 live scripts, including 41 copies of `host-steps.sh` and 22 of `auto-update.sh`.
- No edit gets a diff, a review or a revert. The publish retry was patched in `og-merge.sh` but not `og-batch.sh`, and the two drifted (02 §2A).
- The health scripts the hourly audit runs (`scripts/meta/host-pipeline-health.sh`, `prod-freshness.py`, `silent-misses.py`) exist only on the `research` branch of this checkout, not on main. Workers can't change them.
- Kevin 11-27: "we should never be making changes out of standard ticket -> branch -> PR merge, upgrade flows".

**Build.**
1. Make the directory `ops/executor/` in REPO and copy in every live script that something calls. The live set is in 02 §1 (every row not marked Dead or Broken), including `shell-local/` (`run.sh`, `clip.sh`, `play.spec.ts`, `clip.spec.ts`), `claude-headless/aiur-claude-stable` and `stable-shim/`. Also copy the four live unit files `ogm-host-steps.service`, `ogm-auto-update.service`, `ogm-health-audit.{timer,service}` and `ogm-meta-pass.{timer,service}` from `~/.config/systemd/user/` into `ops/executor/units/`, and copy `~/.local/state/ogm/jobs/health-to-inbox.sh` and `meta-pass-trigger.sh` into `ops/executor/jobs/`.
2. Copy `scripts/meta/host-pipeline-health.sh`, `prod-freshness.py` and `silent-misses.py` from the `research` branch into `ops/executor/meta/`.
3. Add `ops/executor/MANIFEST`, one line per tracked file in the form `<repo path> <install path>`, for example `ops/executor/host-steps.sh LIVE/host-steps.sh` and `ops/executor/units/ogm-host-steps.service ~/.config/systemd/user/ogm-host-steps.service`.
4. Add `ops/executor/install.sh`. For each MANIFEST line it copies `STACK/<repo path>` to a temp name beside the target and `mv`s it over (never in place: bash reads running scripts as it goes). Then it runs `systemctl --user daemon-reload` and prints `installed <n> changed <m>`.
   - It must not restart anything (the loops re-exec on file change).
   - It refuses to run while `LIVE/.og-merge.lock` is held (`flock -n`), printing `install deferred: merge in flight`.
5. Add `ops/executor/drift.sh`. For each MANIFEST line, it compares `STACK/<repo path>` with the installed file. It prints `EXECUTOR-DRIFT none`, or one `EXECUTOR-DRIFT <install path>` line per difference.
6. Point `ops/executor/jobs/health-to-inbox.sh` at `STACK/ops/executor/meta/host-pipeline-health.sh`, and add a check to that script that runs `drift.sh` and prints its lines.
7. Don't import `.bak*` files or the dead scripts.

**Executor install step.**
1. Merge the PR and wait for auto-update to move STACK to it.
2. Run `bash STACK/ops/executor/install.sh`. The first run should report `changed 0` for scripts, because the imports equal the live files.
3. Move (don't delete: Kevin's no-delete rule) every `LIVE/**/*.bak*` file and the dead scripts listed in 02 §1 to `~/.local/state/ogm/salvage/executor-20261129/`, and give Kevin the list.

**Done when**
- [ ] `git -C STACK ls-files ops/executor | wc -l` ≥ 40, and `ops/executor/MANIFEST` lists each one.
- [ ] `find LIVE -name '*.bak*' | wc -l` prints 0.
- [ ] `bash STACK/ops/executor/drift.sh` prints `EXECUTOR-DRIFT none`.
- [ ] Editing one byte of `LIVE/quick-check.sh` makes the next `drift.sh` print `EXECUTOR-DRIFT …/quick-check.sh`; then restore it.
- [ ] `systemctl --user cat ogm-health-audit.service` runs the job that calls `STACK/ops/executor/meta/host-pipeline-health.sh`.
- [ ] `CLAUDE.md`: the sentence "Every `executor/` script named here lives in that directory …" is rewritten as: code lives in `ops/executor/` on core main and changes by PR; a hot fix edited in `LIVE` gets a back-port PR within the hour.

## T1-2 Move the review relay off the RAM scratchpad and run its loop as a unit

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** Executor host step for the copy and the switch; a worker can do the code part.
- **Depends on:** T1-1.

**Observed problem** (03 §3).
- The whole review relay lives in `/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-…/scratchpad/`. That folder is tmpfs, named after one Claude session id, outside git, and wiped by a reboot (host uptime 30 days).
- It holds about 100 KB of relay code (`review-all-build.py` alone has 47 `.bak-s*` copies), Kevin's 491 picks, the relayed, commented, reworked and closed ledgers, the Executor-raised cards and the publish log.
- If the ledgers are lost, every pick is relayed again: duplicate comments and reworks go to workers.
- `rloop3.sh`, the 5-second relay loop, is a bash process (pid 3604211) started by a lane agent. Nothing restarts it.
- Already done: an hourly snapshot to `~/.local/state/ogm/review-backup`. That is a backup, not the live state.

**Build.**
1. Copy into `ops/executor/review/`: `review-all-build.py`, `relay-one.py`, `precomment.py`, `promote.py`, `pick-new.py`, `rereview.py`, `designwords.py`, `pubinfo.py`, `sync-feeds.py`, `prune-map.py`, `status-answers38.py`, `rloop3.sh`, `tick38.sh` and `pd.sh`, at their current scratchpad versions.
2. Replace every hard-coded scratchpad path in them with `S="${OGM_REVIEW_STATE:-$HOME/.local/state/ogm/review}"` (shell) or `os.environ.get("OGM_REVIEW_STATE", os.path.expanduser("~/.local/state/ogm/review"))` (Python). Afterwards, `grep -rn 'scratchpad\|/tmp/claude' ops/executor/review` must print nothing.
3. Add `ops/executor/units/ogm-review-relay.service`:
   - `ExecStart=%h/.aiur/repo/its-everdred/open-game-maker-2000/executor/review/rloop3.sh`
   - `Restart=always`, `RestartSec=5`
   - `Environment=OGM_REVIEW_STATE=%h/.local/state/ogm/review`
   - Add the unit and all the review files to MANIFEST.
4. Make `rloop3.sh` touch `$S/.heartbeat` once per loop (T1-8 reads it).

**Executor install step.**
1. Stop the relay lane's own loop by pid (`ops/executor/procs.sh '^bash .*rloop3\.sh'`, then `kill <pid>`).
2. `rsync -a` the state files to `~/.local/state/ogm/review/`: `picks-live/`, `review-all-relayed.txt`, `relay-commented.txt`, `relay-reworked.txt`, `relay-closed.txt`, `.klocks/`, `extra-choices.json`, `card-cache.json`, `answered-hash.json`, `.published-media`, `.pub-sigs29.json`, `map.json`, `review-publish-log.txt`, `.last-published-keys`, `open-count.txt`, `.status-answers-seen.json`, `waiting-media.txt` and `phone-pending.txt`.
3. Run `install.sh`, then `systemctl --user enable --now ogm-review-relay`.
4. Brief the relay lane agent that it now reads and writes `~/.local/state/ogm/review/` and must not start `rloop3.sh` itself.
5. Point `ogm-review-snapshot` at the new folder.
6. Check that core's own `ops/systemd/ogm-review-watchdog.service` (the "review reconciler watchdog") isn't a second relay. Read `ops/bin/ogm-run review-watchdog` and record what it does in the ticket.

**Done when**
- [ ] `systemctl --user is-active ogm-review-relay` prints `active`.
- [ ] `findmnt -T ~/.local/state/ogm/review -o FSTYPE -n` is not `tmpfs`.
- [ ] After `systemctl --user restart ogm-review-relay`, a test pick on the review page reaches its ticket as one comment within 60 s, and `review-all-relayed.txt` gains exactly one line.
- [ ] Restarting the unit twice does not re-relay any old pick: comment counts on the last 3 relayed tickets are unchanged.
- [ ] `grep -rn '/tmp/claude-1001' STACK/ops/executor/review ~/.config/systemd/user/ogm-review-*` prints nothing.

## T1-3 One alert inbox on disk, with its path set in one env file

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** a worker for the code; the Executor installs it and edits the files outside the repo.
- **Depends on:** T1-1.

**Observed problem** (02 §2G, 03 §3).
- The Executor inbox `aiur-replies.md` (350 KB, 1,639 lines) lives in the session scratchpad.
- Its path is hard-coded in `ogm-host-steps.service` (`HS_ATTENTION=`), `jobs/health-to-inbox.sh`, `~/.local/bin/humble-watch.py` and `quick-check.sh`, while `host-pipeline-health.sh` guesses "the newest scratchpad" with `ls -dt`. After a session change, half the writers write to the old folder and half the readers read the new one.
- The health audit's `HS-ATTENTION 549 host-steps attention lines` counts the inbox's whole history, so it reports "PERSISTING P0" every hour whatever was handled (03 §3; line 32 lacks the handled-ledger filter that line 42 has).
- 471 attention lines went unread on 11-27 (01 F6).

**Build.**
1. Add `ops/executor/executor.env.example` with `OGM_INBOX=$HOME/.local/state/ogm/inbox/attention.log` and `OGM_INBOX_HANDLED=$HOME/.local/state/ogm/inbox/handled.txt`, and add it to MANIFEST as `~/.config/ogm/executor.env` (install it only if missing).
2. In `ops/executor/units/ogm-host-steps.service`, replace `Environment=HS_ATTENTION=…` with `EnvironmentFile=%h/.config/ogm/executor.env` and `Environment=HS_ATTENTION=${OGM_INBOX}`. If systemd can't expand `${OGM_INBOX}` there, make `host-steps.sh` read `HS_ATTENTION="${HS_ATTENTION:-$OGM_INBOX}"` instead.
3. Make `ops/executor/jobs/health-to-inbox.sh`, `ops/executor/quick-check.sh`, `ops/executor/meta/host-pipeline-health.sh` and `scripts/meta/review-loop-metric.py` read `OGM_INBOX` and `OGM_INBOX_HANDLED`, sourcing `~/.config/ogm/executor.env` when they're unset. Delete the `ls -dt` scratchpad guess.
4. In `host-pipeline-health.sh`, make the HS-ATTENTION check count only lines whose text is not in `OGM_INBOX_HANDLED`, the way the check at its line 42 already does.
5. Add `ops/executor/meta/test_inbox_count.sh`: a fixture inbox with 5 lines, 3 of them in the handled file, must report `HS-ATTENTION 2`.

**Executor install step.**
1. `mkdir -p ~/.local/state/ogm/inbox`.
2. Copy the current `aiur-replies.md` to `attention.log` and `hs-handled.txt` to `handled.txt`.
3. Run `install.sh`.
4. Edit `~/.local/bin/humble-watch.py` (not in the repo) to append to `os.environ.get("OGM_INBOX")` with the same default.
5. Update the host-steps lane's wait script to read the new path.
6. Restart `ogm-host-steps` once no `og-merge`/`og-batch` is running.
7. Update the CLAUDE.md sentence "HS_ATTENTION lines land in the scratchpad aiur-replies.md" and the matching line in `.claude/skills/gm/SKILL.md`.

**Done when**
- [ ] `grep -rn '/tmp/claude-1001' ~/.config/systemd/user ~/.local/state/ogm/jobs STACK/ops/executor ~/.local/bin/humble-watch.py` prints nothing.
- [ ] `bash STACK/ops/executor/meta/test_inbox_count.sh` passes.
- [ ] Within 3 min of an attention event, the line appears in `~/.local/state/ogm/inbox/attention.log`.
- [ ] The next hourly health audit's `HS-ATTENTION` number equals `grep -vxFf handled.txt attention.log | wc -l`.

## T1-4 Run automerge.sh as a systemd unit

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** Executor host step (one unit file plus an install).
- **Depends on:** T1-1.

**Observed problem** (02 §1).
- `automerge.sh` merges green `aiur/*` PRs every 3 minutes. It runs as pid 3157005, started from a Claude tool shell about 34 h ago, and is not a unit.
- It dies with the session. Claude Code's low-memory reaper already killed host-steps and auto-update this way, and nothing merged for 4 h (01 F2, 11-22).
- `host-pipeline-health.sh` only checks that it's alive, and prints that line twice.

**Build.**
1. Add `ops/executor/units/ogm-automerge.service`: `ExecStart=/bin/bash %h/.aiur/repo/its-everdred/open-game-maker-2000/executor/automerge.sh`, `Restart=on-failure`, `RestartSec=30`, `EnvironmentFile=%h/.config/ogm/executor.env`, and the same `PATH` line as `ogm-host-steps.service`.
2. Add it to MANIFEST.
3. In `host-pipeline-health.sh`, replace the alive check with `systemctl --user is-active ogm-automerge`, printed once.

**Executor install step.**
1. Run `install.sh`.
2. Kill the tool-shell copy by pid.
3. `systemctl --user enable --now ogm-automerge`.

**Done when**
- [ ] `systemctl --user is-active ogm-automerge` prints `active`.
- [ ] `ops/executor/procs.sh '^/bin/bash .*automerge\.sh'` shows exactly one pid, and `ps -o ppid= <pid>` is the systemd user manager.
- [ ] The next green `aiur/*` core PR merges within 5 min, per `automerge.log`.

## T1-5 Two one-line bugs: wrong game label on follow-ups, and FETCH_HEAD in prod-freshness

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** a worker; the Executor installs.
- **Depends on:** T1-1.

**Observed problem.**
- The host-steps follow-up triage adds `game:blobs` to every worker follow-up, whatever its game (02 §3, `host-steps.sh` line ~202). Dusk Helm follow-ups load Blobs skills and land in the Blobs lane.
- `prod-freshness.py` reads `FETCH_HEAD` in the shared `~/games/open-games` checkout. `og-local-ci.sh` fetches PR heads into that checkout without a lock, so freshness can compare against a PR head (02 §3; CLAUDE.md already forbids `FETCH_HEAD` for this reason).

**Build.**
1. In `ops/executor/host-steps.sh`, find the follow-up `file-ticket.sh` call that passes `game:blobs`. Replace the literal with the source ticket's own `game:*` labels: `gh issue view <src> --json labels -q '.labels[].name|select(startswith("game:"))'`. Pass none if it has none.
2. In `ops/executor/meta/prod-freshness.py`:
   - fetch with `git -C ~/games/open-games fetch origin +main:refs/remotes/prod-freshness/main`;
   - read `refs/remotes/prod-freshness/main`;
   - remove every `FETCH_HEAD` use.

**Done when**
- [ ] `grep -n 'game:blobs' STACK/ops/executor/host-steps.sh` shows no literal in the follow-up path.
- [ ] `grep -n FETCH_HEAD STACK/ops/executor/meta/prod-freshness.py` prints nothing.
- [ ] After install, the next follow-up filed from a `game:dusk-helm` ticket carries `game:dusk-helm` and not `game:blobs`. Paste the issue link in the ticket.
- [ ] `prod-freshness.py` output matches the previous run's games list, with no new false P0.

## T1-6 "Running ≡ main" check for every running copy of code

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** a worker; the Executor installs.
- **Depends on:** T1-1.

**Observed problem** (01 F1, 18 incidents, ~45 h).
- Code has at least seven running copies, and nothing compares what runs with main:
  - 11-29: publish fixes merged on core (#1573 at 02:09Z, #1585) while `STACK` sat at ec458738 without them, so publishing stayed blocked;
  - auto-update ran 3-day-old code (11-11 → 11-14);
  - Goblin Cellar's main went unpublished for 8 days;
  - aiur ran 78 off-main commits for 17 days.
- Each was found by a person.

**Build.** Add `ops/executor/meta/sha-drift.sh`, which prints one line per component that is behind: `STALE-CODE <component> behind=<minutes>m running=<sha9> main=<sha9>`, or `STALE-CODE none`. "Behind" minutes = now minus the commit time of the oldest main commit not in the running copy.
1. **stack:**
   - Compare `git -C STACK rev-parse HEAD` with `git -C STACK ls-remote origin refs/heads/main`. Alert above 60 min.
   - Also check that each of the four stack services (ports 4300, 4301, 4302, 10000; owning pid from `ss -ltnp`) started after the time STACK last moved (`git -C STACK reflog -1 --date=unix`). A service started earlier is running old code: alert `STALE-CODE service:<port> started-before-checkout`.
2. **open-games core pin:** read how `auto-update.sh` (`_bump_open_games`) records the vendored core sha in open-games, and compare that sha on open-games main with core main. Alert above 180 min.
3. **aiur release:** compare the stamp `aiur-release-build.sh` writes in `~/.aiur/ogm-release` with `LIVE/.aiur-safe`. Alert when they differ for more than 120 min after `.aiur-safe` changed. Also pass through any `ALARM` line from `aiur-keep-current.sh`.
4. **executor:** include `drift.sh` output from T1-1.
5. **games:** call `prod-freshness.py` and reprint its stale games in the same format (`STALE-CODE game:<slug> …`).
6. **Exemptions:** skip a component while its own job is running (`flock -n` on `LIVE/.og-checkout.lock` for publishes and the bump). Never alert on the Netlify web app (it is capped hourly, with quiet hours).
7. Call `sha-drift.sh` from `host-pipeline-health.sh` so its lines reach the inbox.
8. Add `ops/executor/meta/test_sha_drift.sh`: with two local git repos made in a temp folder, a 2-hour-old unpulled commit must print `STALE-CODE stack behind=120m` (±2), and a pulled one must print `STALE-CODE none`.

**Done when**
- [ ] `bash STACK/ops/executor/meta/test_sha_drift.sh` passes.
- [ ] On the host, `sha-drift.sh` runs in under 60 s and prints either `none` or real lines. The Executor checks each line by hand once and records the result in the ticket.
- [ ] The next hourly audit in the inbox contains the `STALE-CODE` lines.

## T1-7 Ticket-state report: labels that contradict the facts (read-only)

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** a worker; the Executor installs the timer.
- **Depends on:** T1-1, T1-3 (inbox path); T1-2 for the NO-CARD rule (skip that rule if T1-2 hasn't landed).

**Observed problem** (01 F3: ~30 h of fleet idle, ~300 ticket-hours stuck).
- Ticket state is a label set by a past event. Nothing re-checks it against facts.
- Examples:
  - 11-24: 8 tickets sat 1–3 days in ci-wait whose PRs had merged or gone red, so they would never take a turn.
  - 11-27: 12 tickets stayed in human-review after their PRs merged.
  - Orphaned claims appeared after every daemon restart (Open-Games #1107 had 21 no-op or orphan events on 11-29).
- Today the fix is CLAUDE.md "each audit" rules done by hand.

**Build.** Add `ops/executor/ticket-reconcile.py --report`, using `gh` only, plus `aiur-main status` text for claims. It runs for both repos (`its-everdred/open-game-maker`, `its-everdred/open-games`) and checks each open issue labelled `agent:in-progress`, `agent:ci-wait`, `agent:human-review` or `agent:todo`, plus closed issues still carrying those labels. Find each ticket's PRs with `gh pr list --repo <r> --state all --search "<n> in:body" --json number,state,mergeable,body,headRefName,statusCheckRollup`. Rules:

| Rule | Fact | Suggested fix printed |
|---|---|---|
| `MERGED-OPEN` | a PR whose body says `Closes #n` or `Fixes #n` is MERGED, and the issue is open | `gh issue close <n> --repo <r>` |
| `REFS-MERGED` | the issue is in `agent:ci-wait`, its only PR says `Refs #n`, and that PR is MERGED | `aiur-main --todo <n>` (from that repo's checkout) |
| `CIWAIT-RED` | `agent:ci-wait`, and the open PR is `CONFLICTING` or has a failed check | `aiur-main rework <n> --reason "<conflict or failing check name>"` |
| `ORPHAN-CLAIM` | `aiur-main status` shows the ticket `orphaned_claim` or `claim_released`, or it has been `agent:in-progress` for over 20 min with no worker listed | the CLAUDE.md recovery: swap labels to `agent:rework`, then `resume <n>` |
| `CLOSED-LABELLED` | the issue is closed but still has `agent:in-progress` or `agent:todo` | `gh issue edit <n> --remove-label …` |
| `NO-CARD` | `agent:human-review`, and no card key for the ticket exists in `~/.local/state/ogm/review/` | `raise a card for <r>#<n>` |

- Output one line per finding to `OGM_INBOX`, in the form `TICKET-STATE <rule> <repo>#<n> fix: <command>`. Keep a ledger `~/.local/state/ogm/ticket-reconcile/seen.txt` so the same line is not written again within 6 h.
- **It changes nothing:** no `gh issue edit`, no `aiur-main` writes. Grep-check that in review.
- Add `ops/executor/units/ogm-ticket-reconcile.{service,timer}` (`OnCalendar=*:0/15`, `RuntimeMaxSec=600`) and add them to MANIFEST.
- Add `ops/executor/test_ticket_reconcile.py`, with JSON fixtures for each rule (one hit, one non-hit), runnable with `python3 -m pytest`.

**Done when**
- [ ] `python3 -m pytest STACK/ops/executor/test_ticket_reconcile.py` passes, covering each of the 6 rules both ways.
- [ ] `grep -nE "issue (edit|close)|aiur-main (rework|--todo|resume)" ops/executor/ticket-reconcile.py` matches only string literals in printed fixes, never `subprocess` calls.
- [ ] After install, `systemctl --user list-timers ogm-ticket-reconcile.timer` shows it scheduled.
- [ ] The first run's lines include every case the Executor already knows of, and the Executor confirms by hand that at most one line is false. Record the count in the ticket.

## T1-8 Dead-man's switch for the always-on units

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:1 build-lane:ops`. **Owner:** a worker; the Executor installs.
- **Depends on:** T1-1, T1-2 (relay heartbeat), T1-3.

**Observed problem** (01 F4, F5).
- The meta listener died at compaction six times. The worst gap was 20 h on 11-28/29, and a full-day review drought went unseen until Kevin asked "why is there nothing to review all day?".
- On 11-29 05:15 the meta timer typed its trigger into the session, but no pass ran, because the session was busy.
- The hourly health audit already flags META-STALE and REVIEW-DROUGHT, but nothing checks that the audit itself ran. Its output only reaches the session that may be dead.

**Build.**
1. Add `ops/executor/deadman.sh` and `ops/executor/deadman.conf`, one line per check: `<name> <unit-or-> <heartbeat file> <max age minutes>`. Start with:
   - `host-steps ogm-host-steps.service LIVE/host-steps.log 10`
   - `auto-update ogm-auto-update.service LIVE/auto-update.log 45`
   - `review-relay ogm-review-relay.service ~/.local/state/ogm/review/.heartbeat 2`
   - `health-audit - ~/.local/state/ogm/host-pipeline-health.last 70`
   - `automerge ogm-automerge.service LIVE/automerge.log 10`
   - `meta-pass - <newest file under ~/games/open-game-maker-2000/docs/meta/> 90`
   Use the log paths the scripts really write (check each one).
2. On a stale heartbeat or an inactive unit, `deadman.sh` runs `systemctl --user restart <unit>` once and records it in `~/.local/state/ogm/deadman/<name>.restarts`. A second failure within 60 min, or any stale check with no unit, appends `DEADMAN <name> stale=<min>m` to `OGM_INBOX` and sends the same text into the Executor tmux pane, using the `send-keys` recipe in `ops/executor/jobs/meta-pass-trigger.sh`. At most one nudge per check per hour.
3. Meta pass check: `meta-pass-trigger.sh` appends its trigger time to `~/.local/state/ogm/deadman/meta-trigger.log`. If no file under `docs/meta/` changed within 20 min of the last trigger, raise `DEADMAN meta-pass not-run-after-trigger`.
4. Watcher of the watcher: `host-pipeline-health.sh` adds one check that `~/.local/state/ogm/deadman/last-run` is under 15 min old, so each watcher checks the other.
5. Add `ops/executor/units/ogm-deadman.{service,timer}` (`OnCalendar=*:0/5`, `RuntimeMaxSec=120`) and add them to MANIFEST.
6. Out of scope: a push to Kevin's phone, and any outside service (needs Kevin's OK; see W3-05).

**Done when**
- [ ] `systemctl --user stop ogm-review-relay`: within 5 min the unit is active again, and `review-relay.restarts` has one line.
- [ ] Stopping it again within the hour produces exactly one `DEADMAN review-relay` line in the inbox and one tmux nudge.
- [ ] `systemctl --user stop ogm-deadman.timer` for 20 min makes the next health audit print the deadman-stale line. Restart the timer afterwards.
- [ ] A `bash -n` and `shellcheck -S error` pass on `deadman.sh`.

---

# Tier 2 (after launch, `lane:ops`, 20 % of the core fleet)

Waves run in order; inside a wave, items with no dependency between them may run in any order. Only one `lane:ops` ticket runs at a time (W1-00).

## W1-00 Ops lane: one standing slot, at most and at least one ticket

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** nothing. **Removes:** nothing yet. **Retires:** nothing yet (W4-06 retires this feeder).

**Observed problem.**
- Kevin 2026-11-29 wants 20 % of capacity on the refactor after launch. The core fleet cap is 5 (`.aiur/config` `max_concurrent_agents: 5`), so 1 slot is 20 %.
- aiur has no reserved-slot or per-label cap (CLAUDE.md: "aiur has no reserved-slot control yet", asked 2026-11-25).
- Core build queues are disabled (`build_queue.enabled: false`, boot-hang workaround for aiur #8264).
- `priority:3` alone would let product work starve the lane, and nothing would cap it either.

**Build.**
1. Add `ops/executor/ops-lane-feeder.sh`, run every 10 min by `ops/executor/units/ogm-ops-lane.{service,timer}`. It lists open core issues labelled `lane:ops`.
   - If none is `agent:in-progress`, `agent:ci-wait`, `agent:human-review` or `agent:todo`, it takes the lowest-ordered ready one and runs `aiur-main --todo <n>` (with `</dev/null`, from `~/games/open-game-maker-2000`).
   - "Ready" means every issue in its GitHub blocked-by list is closed: `gh api repos/its-everdred/open-game-maker/issues/<n>/dependencies/blocked_by`.
   - Order is the wave number in the title prefix (`[ops W1-01]`), then the issue number.
   - It never touches more than one ticket per run.
2. When `build_queue.enabled` is back on for core, replace the feeder with one aiur queue: `aiur-main queue create ops --start-on pr_merged`, adding items in wave order. The serial `pr_merged` start gives exactly one at a time. Then delete the feeder.
3. Add a line to `host-pipeline-health.sh`: `OPS-LANE idle` when a `lane:ops` ticket is ready and none has run for 2 h.

**Done when**
- [ ] With three ready `lane:ops` tickets, two feeder runs leave exactly one in `agent:todo` or running.
- [ ] Closing that one makes the next run start the next in order.
- [ ] `OPS-LANE idle` appears when the slot sits empty with ready work, and not otherwise.

## W1-01 The Executor runs straight from the main release, with state out of the script folder

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** T1-1.
- **Removes:** `install.sh` copy logic and `drift.sh` (no copy left to drift); the 134 `.bak` files for good once Kevin OKs deleting the salvage folder.
- **Retires:** CLAUDE.md "kill it by pid and relaunch it, or the change never applies"; "Never edit a shell script in place … write a new file and `mv` it over"; "Every `executor/` script named here lives in that directory"; "never file host-script work to workers" (11-27).

**Observed problem.**
- After T1-1, code lives in git, but `LIVE` still mixes copied code with state. aiur writes `*.executor.wakes.ndjson`, claims and watermarks there, alongside 690 `og-merge-<pr>.log` files, 374 `.og-ci-<pr>.sha` files and a 2,029-line `host-steps.done`: 447 MB in all (02 "The one root cause").
- An edit still needs a copy step, and a running bash loop still reads a file that `install.sh` replaced.

**Build.**
1. Move every state file out of `LIVE` into `~/.local/state/ogm/executor/`: logs into `logs/`, plus `host-steps.done`, the `.sha` files, locks and `command-listener.seen`. Leave the files aiur itself writes in `LIVE` until W4-07, and list them in the ticket.
2. Make every script read `OGM_STATE=${OGM_STATE:-$HOME/.local/state/ogm/executor}` (from `executor.env`) for those paths.
3. Change every unit's `ExecStart` to `%h/ogm-stack/ops/executor/<script>`. auto-update moves STACK with `git checkout`, which replaces files; a process keeps the old inode until its unit restarts, which W1-03 makes happen each pass.
4. Replace `LIVE`'s scripts with one symlink per script into `STACK/ops/executor/`, so hand commands in CLAUDE.md keep working.

**Done when**
- [ ] `systemctl --user cat ogm-host-steps ogm-auto-update ogm-automerge ogm-review-relay | grep ExecStart` all point under `~/ogm-stack/ops/executor/`.
- [ ] `find LIVE -maxdepth 1 -type f -name '*.sh' | wc -l` prints 0 (only symlinks and aiur's own files remain).
- [ ] A merged one-line change to `ops/executor/quick-check.sh` is visible in `quick-check.sh` output within one auto-update cycle, with no hand step.

## W1-02 Stack services run as core's own units, not as children of the auto-update loop

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** nothing.
- **Removes:** `restart_services` in `auto-update.sh` (`setsid nohup node …`, ~15 long lines) and the `KillMode=process` workaround.
- **Retires:** CLAUDE.md "the four `auto-update.sh` subshells that parent the stack services (api, commit, games-host, rooms) are never killed"; "KillMode=process so stopping a unit never kills the stack services".

**Observed problem** (02 §2H). Core already ships `ops/bin/ogm-prod-start` and `ops/systemd/ogm-{api,commit,games,rooms}.service` in `ogm-prod.slice`, but on this host the services are started by `auto-update.sh` as children of its loop. That forces `KillMode=process` and the "never kill those subshells" rule. Stale-dist crashes ("DOWN after restart", 5 h on 11-09) and rooms `EADDRINUSE` (11-25) came from this path.

**Build.**
1. Install `ops/systemd/ogm-{api,commit,games,rooms}.service` and `ogm-prod.slice` as user units, with `@REPO@` set to `~/ogm-stack`. Check each unit's `EnvironmentFile` against `~/.config/ogm/env/*.env`.
2. In `auto-update.sh`, replace `restart_services` with `prune-stale-dist.sh && systemctl --user restart ogm-api ogm-commit ogm-games ogm-rooms`, then wait up to 120 s for each port (4300, 4301, 4302, 10000) to answer.
3. Drop `KillMode=process` from `ogm-auto-update.service`.
4. Plan a cut-over window outside quiet hours: stop the old children by pid, then start the units.

**Done when**
- [ ] `systemctl --user is-active ogm-api ogm-commit ogm-games ogm-rooms` all print `active`.
- [ ] `ps -o ppid= $(ss -ltnp 'sport = :4300' | …)` is the systemd user manager, not auto-update.
- [ ] `systemctl --user restart ogm-auto-update` leaves all four ports answering.
- [ ] The post-deploy QA hook passes after the next deploy.

## W1-03 Loops become timers with runtime caps; long work runs as its own unit

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W1-01, W1-02.
- **Removes:** the self re-exec blocks and `while true; sleep` wrappers in `host-steps.sh` and `auto-update.sh` (~20 lines); the "armed restart polling every 2 s" habit.
- **Retires:** CLAUDE.md "it re-execs itself at the loop boundary when its file changes, but one loop can run for hours behind serial merges … after an edit `mv` the copy in and `systemctl --user restart ogm-host-steps` once no `og-merge.sh` is running".

**Observed problem** (01 F1 11-23, 02 §3).
- host-steps re-execs only at its loop boundary, which comes after serial stills (up to 4 × 25 min per ask) and batch merges. Edits made 01:25–03:00Z on 11-23 were not live at 04:45Z.
- auto-update's boundary comes after `sleep 1800`, an inline aiur build (~1.5 h cold) and a web deploy (`timeout 5400`).
- External practice: a timer-started oneshot re-reads its script every run (04 §2).

**Build.**
1. Turn `host-steps.sh` into one pass with no loop. Run it from `ogm-host-steps.service` as `Type=oneshot` with `RuntimeMaxSec=600`, fired by `ogm-host-steps.timer` (`OnUnitInactiveSec=2min`, `Persistent=true`).
2. Every step that can take more than a minute (each `og-batch.sh` run, each `shell-local/run.sh` stills run) starts as its own transient unit: `systemd-run --user --unit=og-batch-<id> --slice=ogm-heavy.slice -p RuntimeMaxSec=<cap> …`, and the pass does not wait for it. Base each cap on measured durations: read the last 20 runs' times from the logs and use 2× the slowest, written in the script with that number in a comment.
3. Guard against a second copy of the same job with the unit name: `systemctl --user is-active og-batch-*` means skip.
4. Do the same for `auto-update.sh` (`OnUnitInactiveSec=30min`). Run the aiur build as a transient unit in `ogm-heavy.slice`.

**Done when**
- [ ] `systemctl --user list-timers` shows `ogm-host-steps.timer` and `ogm-auto-update.timer`, and neither service stays active for more than 10 min (`journalctl --user -u ogm-host-steps` durations).
- [ ] A merged edit to `host-steps.sh` takes effect at the next pass (≤ 2 min after STACK moves), with a batch running at the same time.
- [ ] `grep -n 'exec "\$0"\|while true' STACK/ops/executor/{host-steps,auto-update}.sh` prints nothing.

## W1-04 One lib.sh and one executor.env: daemon lookups, ports, paths; no `pgrep -f`

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W1-01.
- **Removes:** ~30 lines of daemon lookups, four `aiur-main status` wrappers with timeouts of 40, 60, 90 and 150 s, the `og-cpu-split.sh` busctl move (17 lines) and the hard-coded values (02 §2C, §3).
- **Retires:** CLAUDE.md "`pgrep -f` matches the waiting shell's own command line … use `executor/procs.sh`".

**Observed problem.**
- Four different answers to "is the daemon up?" (cwd, instance id in the command line, `pgrep -f`).
- Daemons are started bare and then moved into the slice by busctl every 2 min.
- `pgrep -f` remains in `auto-update.sh` (twice), the watchdog and `aiur-ensure-up`, and the self-match recurred five times (01 F2).
- Hard-coded values:
  - daemon ids `940a3884be` and `e110d74831` in 3 scripts;
  - ports in 4 places;
  - node path `v24.14.0` in 5;
  - the full `PATH`, including `khala/0.4.17`, in 3 unit files.

**Build.**
1. Add `ops/executor/lib.sh`, sourced by every script:
   - `daemon_pid <instance>` finds the beam with `/proc/*/cmdline` matched on the instance id, excluding `$$` and its parents, as `procs.sh` does;
   - `aiur_status <checkout>` runs one call with `AIUR_CONTROL_RPC_TIMEOUT_SECONDS=90`;
   - `ports` reads `OGM_PORTS` from `executor.env`;
   - `node_bin` reads `OGM_NODE` from `executor.env`.
2. Add `OGM_CORE_DAEMON`, `OGM_GAMES_DAEMON`, `OGM_PORTS`, `OGM_NODE` and `OGM_PATH` to `executor.env.example`, and make each unit use `EnvironmentFile=` plus `Environment=PATH=${OGM_PATH}`.
3. Start daemons only through `aiur-ensure-up.sh`, which uses a capped scope. Delete `og-cpu-split.sh` and its calls.
4. The watchdog counts a stall only when status *answers* with zero dispatch for 3 checks, never on a timeout.
5. Add a CI step to core `.github/workflows` that runs `bash -n` and `shellcheck -S error` on `ops/executor/**/*.sh` only when those paths change.

**Done when**
- [ ] `grep -rn 'pgrep -f\|pkill -f' STACK/ops/executor` prints nothing.
- [ ] `grep -rn '940a3884be\|e110d74831\|v24\.14\.0\|4300 4301' STACK/ops/executor --include=*.sh` matches only `executor.env.example`.
- [ ] `og-cpu-split.sh` is gone, and both daemons' `/proc/<pid>/cgroup` still show their capped scope or slice after a watchdog restart.
- [ ] The new CI step fails on a PR that adds a shell syntax error under `ops/executor/`.

## W2-01 One merge path: og-merge folds into og-batch, the core bump joins the batch

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W1-03, W1-04.
- **Removes:** ~90 lines: `og-merge.sh`, the duplicate `cc()` close-check, the duplicate "post the review round" call, `og-local-ci.sh`'s single-PR mode, the dead core-bump branch in `og-batch.sh` (line ~96), and two of the three "shared files" regexes.
- **Retires:** CLAUDE.md "by hand: `executor/og-merge.sh <pr> > og-merge-<pr>.log 2>&1` …" and "auto-update defers the core bump while the bump PR's og-merge is in flight".

**Observed problem** (02 §2A).
- `og-merge.sh` and `og-batch.sh` share hand-copied blocks, and they drifted: the publish retry did opposite things until 11-29.
- `og-merge.sh` now exists only for the core-bump PR, because host-steps skips `executor/core-bump`.
- Three different "shared files" regexes disagree: a root `package.json` change is tested on every game but publishes none.
- `.og-merge.lock` is held across a whole batch, including publishes of up to 90 min × games × 3 tries. The bump waits behind it (01 F2, 11-23, 11-29).

**Build.**
1. Put `close_ticket`, `publish_games`, `ask_round`, `SHARED_RE` (one regex, used for both test and publish selection) and `publish_retry` (retry only on a dropped connection, as now) in `lib.sh`.
2. host-steps stops skipping `executor/core-bump`; the bump PR enters a batch like any PR. auto-update stops starting `og-merge.sh`.
3. Delete `og-merge.sh` and `og-local-ci.sh`'s single-PR mode.
4. Release `.og-merge.lock` after the merges and before the publishes. Publishes run as their own transient units (W1-03).

**Done when**
- [ ] `ls STACK/ops/executor/og-merge.sh` fails.
- [ ] `grep -c 'cc()' STACK/ops/executor/*.sh` totals 1 (in `lib.sh`).
- [ ] The next core-bump PR merges through `og-batch` (its `og-merge-batch-<id>.log` names the bump branch).
- [ ] A PR that changes only the root `package.json` tests and publishes every game.
- [ ] `.og-merge.lock` is free while that batch's publishes run (`flock -n` succeeds).

## W2-02 One rework path that reads success from exit codes, not words

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W1-04.
- **Removes:** ~50 lines: `og-rework.sh`, `pc-rework.sh`, the two inline copies in `host-steps.sh` and `file-ticket.sh`'s `--todo` loop merged into one function.
- **Retires:** CLAUDE.md "Deliver every Executor decision on a pick with `executor/decide.sh` …, never `aiur-main message` alone" (becomes "use `rework.sh`" until W4-07); the `rework` fallback notes from 11-28.

**Observed problem** (02 §2D, §3).
- `decide.sh`, `og-rework.sh` and `pc-rework.sh` each do comment → `rework` → fallback relabel/`--todo`/`resume`, with different label sets.
- Success is decided by grepping English words (`resumed|queued|recorded|reads the reason`). When aiur main dropped `rework` on 11-27, every call silently took the fallback.
- `pc-rework.sh` hard-codes `its-everdred/open-games`, whose PC daemon is retired.

**Build.**
1. Add `ops/executor/rework.sh <core|og> <ticket> <reason> [--decision]`:
   - post the comment;
   - run `aiur-main rework`;
   - decide success by exit status. If the CLI offers `--json`, read its state field; otherwise read the ticket's labels after the call (`agent:rework` or `agent:todo` present = success);
   - only on failure, relabel and `--todo`.
2. Make `decide.sh` a 3-line wrapper calling `rework.sh --decision`, and point every caller at `rework.sh`.
3. Delete `og-rework.sh`, `pc-rework.sh` and the inline copies.
4. Add `ops/executor/test_rework.sh`, using a fake `aiur-main` on `PATH` that exits 0 or 1, to check both branches.

**Done when**
- [ ] `grep -rn 'resumed|queued|recorded' STACK/ops/executor` prints nothing.
- [ ] `ls STACK/ops/executor/{og-rework,pc-rework}.sh` fails.
- [ ] `bash STACK/ops/executor/test_rework.sh` passes.
- [ ] One real Executor decision delivered with `decide.sh` reaches its worker's next turn (the reason appears in the new rollout's first prompt).

## W2-03 One aiur upgrade path, main only, no pins

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W1-03.
- **Removes:** ~60 lines of code (`update_aiur`/`swap_aiur` in auto-update, pin support, the duplicate CLI copy, the no-op `sed` on the `aiur-main` header) and ~100 lines of `aiur-release-swap.md`.
- **Retires:** CLAUDE.md "Every audit: `executor/aiur-keep-current.sh` … then swap per `executor/aiur-release-swap.md`"; `docs/layers.md` "built from the commit in `executor/.aiur-pin`".

**Observed problem** (02 §2B).
- `auto-update.sh` and `aiur-keep-current.sh` both start `aiur-release-build.sh`, with different throttles, slices and `pgrep` patterns, and both write the same log.
- auto-update still treats `.aiur-pin` as the build target, while keep-current treats it as an alarm (Kevin 11-27: main only).
- On 11-29 auto-update raced a hand swap and restarted both daemons mid-handoff (now gated on `.aiur-safe`).

**Build.**
1. Add `ops/executor/aiur-upgrade.sh`, called only by the auto-update pass. It:
   - reads aiur main's sha;
   - if `ogm-release-next` lacks it, starts one build as a transient unit in `ogm-heavy.slice`, at most one at a time (unit name guard);
   - when the build is staged and `.aiur-safe` equals its sha and no `og-batch` unit is active, swaps both daemons with `--keep-agents`, then runs `aiur-ensure-up.sh` for each.
2. Delete pin handling, the second CLI copy and the `sed`.
3. `aiur-keep-current.sh` becomes `aiur-upgrade.sh --status`, a read-only line.
4. Cut `aiur-release-swap.md` to a recovery note of 30 lines or fewer, and fix `docs/layers.md`.

**Done when**
- [ ] `grep -rn 'aiur-pin' STACK/ops/executor docs/layers.md` prints nothing.
- [ ] The next aiur main commit marked SAFE is swapped in by the pass with no hand step, and both daemons answer `status` afterwards.
- [ ] `wc -l STACK/ops/executor/aiur-release-swap.md` ≤ 30.

## W2-04 One health check and a publish ledger

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W1-04, T1-6.
- **Removes:** ~80 lines across `stack-health.sh`, `quick-check.sh`, `status.sh` and the overlap in `host-pipeline-health.sh` and `prod-freshness.py`.
- **Retires:** CLAUDE.md "Every audit: `executor/stack-health.sh` …"; `/gm` step 4 "Run `executor/quick-check.sh`" (becomes `health.sh`).

**Observed problem** (02 §2F, §3).
- Seven checkers with no shared state; the port list is written out four times.
- `prod-freshness.py` dates each publish by its log file's mtime, so any later append moves the date. It finds publishes by grepping `exit=… og-publish` lines.
- A 23 h false P0 came from a truncated log (01 F2, 11-23).

**Build.**
1. Make `og-publish.sh` append one JSON line per attempt to `~/.local/state/ogm/publishes.ndjson`: `{"slug","sha","started","ended","exit","build_id"}`.
2. Add `ops/executor/health.sh`, which runs every check from `stack-health.sh`, `quick-check.sh`, `host-pipeline-health.sh`, `sha-drift.sh` and the freshness logic. Freshness reads `publishes.ndjson`, not logs. Each check prints `OK <name>` or `<NAME> <detail>`.
3. Delete `stack-health.sh`, `status.sh` and `quick-check.sh`, and point `health-to-inbox.sh`, the `/gm` skill and CLAUDE.md at `health.sh`.

**Done when**
- [ ] `ls STACK/ops/executor/{stack-health,quick-check,status}.sh` fails.
- [ ] `health.sh` prints every check the deleted scripts printed (compare against one saved run of each, attached to the PR).
- [ ] Appending a line to an old `og-merge-<pr>.log` doesn't change any freshness result.

## W3-01 Job ledger with leases, deadlines and retry only on transient errors

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W2-01.
- **Removes:** ~120 lines of lock juggling, waiters and blind retries (`retry.sh`, the `cc()` 6×30 s loop, `file-ticket.sh`'s 5× loop, follow-up triage's 3× loop, `host-steps.done` key greps).
- **Retires:** CLAUDE.md "A merge or publish stuck 20+ min: find who holds `executor/.og-checkout.lock` (`ls -l /proc/*/fd`)"; "match a terminal marker the step itself writes … never line adjacency"; "Wrap RPCs that must land in `executor/retry.sh`"; "Nothing may push a PR's branch while its og-merge runs" (becomes a lease check).

**Observed problem** (01 F2, ~25 h; 02 §3).
- Jobs coordinate through log tails, done-key files, lock files and `pgrep`. Nothing owns a job by pid, gives it a deadline, or reaps it.
- A killed og-merge stayed marked done (11-16).
- `retry.sh` retries state-changing commands (`rework`, `--todo`) on "timed out", even when the first try may have landed.
- `host-steps.done` (2,029 lines, 21 key types) is append-only, and its shas come in three lengths.

**Build.**
1. Add `ops/executor/jobs.py`, a SQLite file at `~/.local/state/ogm/jobs.db` with the table `jobs(id, kind, key, step, status, attempt, error_class, owner_pid, started_at, heartbeat_at, deadline_at, result)`. The key is `(kind, repo, pr_or_slug, full_sha)`.
2. Add a CLI, `jobs.py run --kind publish --key <k> --deadline 90m --transient 'ECONNREFUSED|ECONNRESET|504' -- <cmd>`. It:
   - takes a lease (refusing if a live, unexpired lease exists);
   - writes heartbeats every 30 s while the command runs;
   - kills the command at the deadline;
   - classifies failure as `transient` (regex match) or `permanent`;
   - retries only transient failures, up to 3 times with backoff;
   - records the result;
   - exits with the command's code.
3. `jobs.py done <kind> <key>` replaces the `grep -qx` checks on `host-steps.done`. Import the existing keys once, normalising all shas to full length.
4. Wrap og-batch's CI, merge and publish steps, `shell-local/run.sh` and every `aiur-main` write in `jobs.py run`. Delete `retry.sh`.
5. A stale heartbeat (more than 3 × 30 s) frees the lease on the next pass and records `error_class=lost`.
6. Add `ops/executor/test_jobs.py`, covering lease refusal, deadline kill, a transient retry, no retry on a permanent error, and a stale lease freed.

**Done when**
- [ ] `python3 -m pytest STACK/ops/executor/test_jobs.py` passes.
- [ ] `ls STACK/ops/executor/retry.sh` fails, and `grep -rn 'host-steps.done' STACK/ops/executor` matches only the one-time import.
- [ ] Killing a running publish with `kill -9` leaves `jobs.db` showing `lost` within 2 min, and the next pass retries it once.

## W3-02 Deploy reconciler: publish or redeploy whatever main has that prod lacks

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W3-01, W2-04.
- **Removes:** the publish-selection filters in `og-batch.sh` (additions, `games/` paths and shared paths, each patched after an incident), and the one-shot "wait then publish" jobs pattern (`jobs/gc-publish-after-fix*.sh`).
- **Retires:** CLAUDE.md "Merged is not shipped … check its prod path the same day"; "`scripts/meta/prod-freshness.py` (any game whose merged work isn't live … is P0)" as a manual step.

**Observed problem** (01 F1, 04 §1). Promotion is an edge chain: core main → stack → bump PR → og-merge → publish. When one link fails or a filter skips a case, the gap stays:
- deletion-only PR #948 never published;
- bump PR #997 published no game;
- Goblin Cellar sat 8 days unpublished.

**Build.**
1. Add `ops/executor/reconcile-deploys.py`, run by a timer every 10 min. For each game in `open-games/games/*/`:
   - **Desired:** the newest open-games main commit touching `games/<slug>/` or `SHARED_RE`.
   - **Actual:** the last `exit=0` entry in `publishes.ndjson`.
   - If actual is older than desired and no publish job for that slug holds a lease, start `jobs.py run --kind publish …` for the desired sha.
   - Do the same for the stack: when `sha-drift.sh` says behind and the stack update didn't run in the last 45 min, start one stack update.
2. Remove publish selection from `og-batch.sh`; it only merges.
3. Log every action as `RECONCILE <kind> <slug> <from>→<to>`. A component that stays un-converged for 3 passes raises `RECONCILE-STUCK` to the inbox.

**Done when**
- [ ] A deletion-only PR to a game's folder is published within 20 min of merge, with no hand step.
- [ ] A core change to a shared path publishes every game once.
- [ ] `grep -n publish STACK/ops/executor/og-batch.sh` shows no selection logic.

## W3-03 The ticket reconciler acts on the safe rules

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** T1-7, W2-02.
- **Removes:** the host-steps inline requeue and `agent:error` unstick blocks, and the sweeper habit.
- **Retires:** CLAUDE.md "Each audit, recover any `claim_released` …"; "A ticket with an open PR sits in ci-wait and takes no turn: hold or close the PR, then `--todo`"; "Idle fleet (`AGENTS 0/N`) is never 'nothing to do' …" (becomes an alert from W3-05).

**Observed problem.** After T1-7 runs for at least 7 days, its report shows which rules are accurate. The fixes are still done by hand.

**Build.**
1. Add `--apply <rules>` to `ticket-reconcile.py`. Apply only `MERGED-OPEN`, `CLOSED-LABELLED`, `REFS-MERGED` and `ORPHAN-CLAIM`, and only those whose false-positive count in T1-7's 7-day ledger is 0; list the counts in the PR.
2. Each action goes through `jobs.py run --kind ticket-fix --key <repo>#<n>@<rule>`, so it runs at most once per day per ticket and rule.
3. `CIWAIT-RED` uses `rework.sh`. `NO-CARD` stays report-only (raising a card is judgment).

**Done when**
- [ ] The PR lists each applied rule's 7-day false-positive count (all 0).
- [ ] An orphaned claim after a daemon restart is requeued within 15 min with no hand step.
- [ ] No ticket is acted on twice for the same rule in a day (`jobs.db` query attached).

## W3-04 Review relay, page builds and the stills judge as services; retire both Claude lanes

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** T1-2, T1-3, W3-01.
- **Removes:** the review relay lane and the host-steps lane (Claude subagents with 47 and 15 successors), `w39.sh`, `hs*-wait.sh`, `tick38.sh`, the 106 KB `relay-successor-notes.txt`; the `/gm` step 2 line "the review-page relay agent. It must ALWAYS be running".
- **Retires:** CLAUDE.md "Since 2026-11-20 a background relay agent polls the page every 60 s … Keep that agent running (restart it after a compaction or resume)"; "Every audit and every wake: list Kevin's picks …".

**Observed problem** (03 §1–2).
- The two lanes use about 5.5 M fresh and 270 M cache-read tokens a day, mostly waiting.
- Their only steps that need Claude tools are `ArtifactData query` (fetch picks), `Artifact publish` (publish the page) and judging stills.

**Build.**
1. **Verify first, and record the result in the ticket:** does headless `claude -p --setting-sources project --strict-mcp-config --no-session-persistence --allowedTools ArtifactData` on this login expose the claude.ai Artifact tools? Use the mock-broker pattern in `mock-broker.py` `look()`.
2. **If yes:**
   - add `ogm-review-fetch.timer` (every 2 min) running one fixed-prompt call that writes picks after the cursor into `~/.local/state/ogm/review/picks-live/`;
   - add `ogm-review-build.timer` (every 5 min) that runs `review-all-build.py` and publishes through the same headless pattern only when the page signature changes.
3. **If no:** keep one minimal fetch-and-publish agent with no rebuilds and no notes, and say so in the ticket.
4. **Wake path for judgment:**
   - add `ogm-wake.path` on `OGM_INBOX`, plus `ogm-wake.service`, a router that drops deterministic kinds (health repeats, superseded stills asks, already-ticketed QA lines) into `handled.txt`;
   - for a stills ask, start one `claude -p` judge with `gm-verify` and the stills folder, whose only output is `judged:<pr>@<sha>` via `jobs.py done` or a `rework.sh` call;
   - anything else goes to the session by `tmux send-keys`, as the meta pass does.
5. host-steps drops a stills ask itself when a newer head or a `judged:` key supersedes it.

**Done when**
- [ ] No relay or host-steps Claude subagent runs for 24 h (check `~/.claude/projects/.../subagents/`), while picks still reach tickets within 2 min (review-loop metric S1).
- [ ] The token figure for those 24 h is measured the way 03 §1 measured it, and reported in the ticket.
- [ ] The `/gm` skill and CLAUDE.md lines above are removed in the same PR.

## W3-05 Age alerts and a two-level dead-man's switch

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** T1-8, W2-04.
- **Removes:** the "every audit, check X" reads in the hourly pass.
- **Retires:** CLAUDE.md "Every audit: read provider capacity … above 80 %, tell Kevin"; "Every audit: `aiur-main commands --filter open` …"; "The pass also greps the scratchpad `aiur-replies.md` for `qa-game-play failed`"; "An hourly pass with nothing new for Kevin to review … is a miss to investigate" (becomes an alert).

**Observed problem** (01 F5, F6; 04 §5).
- Detection depends on Kevin or the session-bound pass: prod served no game for ~27 h, and play was broken for 26 h.
- The play check failed 19 times over 2 days unread.
- The fleet is low-traffic, so rate alerts are noisy; age alerts fit.

**Build.**
1. Add `health.sh` checks with thresholds kept in `ops/executor/alerts.conf`:
   - oldest `agent:todo` age (> 2 h);
   - oldest open Command age (> 1 h);
   - time since the last merge on each repo's main while tickets are ready (> 3 h);
   - review drought, meaning no new card (> 4 h between 06:00 and 23:00 Pacific);
   - any `STALE-CODE` older than its threshold;
   - provider usage from aiur's `GET /api/v1/usage` above 80 %;
   - the same post-deploy QA check failing on 2+ builds of a game.
2. Give each alert an id and suppress repeats for 6 h. Write it to the inbox and the tmux nudge path from T1-8.
3. **Second level:** propose to Kevin (as a card) a free off-host dead-man's check, for example a hosted Healthchecks ping from `ogm-deadman`, so a dead host or dead user manager still alerts his phone. Build it only after his yes, because it needs an account.

**Done when**
- [ ] Each threshold has a test fixture in `ops/executor/test_alerts.sh` that fires it and one that doesn't.
- [ ] The hourly pass in `.claude/skills/meta-improve` or `/gm` stops running those reads by hand (diff attached).
- [ ] The card for the off-host check is raised (link in the ticket).

## W4-01 Core bump through core's own `services/core-bump`

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W2-01.
- **Removes:** `_bump_open_games` in `auto-update.sh` (23 very long lines, about 5 KB) and the bump's lock dance with the merge queue.
- **Retires:** CLAUDE.md "auto-update defers the core bump while the bump PR's og-merge is in flight and never re-pushes a core it already pins …"; "auto-update leaves that checkout on `executor/core-bump`".

**Observed problem.**
- Core already ships `services/core-bump` (623 lines of TypeScript) and `ops/systemd/ogm-core-bump.timer` (02 §2H), but the host runs a shell copy.
- Bump failures: 11-15 (twice, stuck 2+ h), 11-23 (failed on 5 runs), 11-24 (/tmp full), 11-29 01:22Z (01 F1).

**Build.**
1. Compare the shell `_bump_open_games` with `services/core-bump` step by step, and port any missing behaviour into the service with a test: building on disk, not `/tmp`; rebuilding from current main on conflict; never re-pushing an already-pinned core.
2. Install `ogm-core-bump.{service,timer}` as user units, and delete the shell function.

**Done when**
- [ ] `grep -n _bump_open_games STACK/ops/executor/auto-update.sh` prints nothing.
- [ ] The next core main commit produces a bump PR in open-games from the service within one timer period, and it merges through og-batch.
- [ ] `~/games/open-games` is no longer left on `executor/core-bump` (`git -C ~/games/open-games branch --show-current`).

## W4-02 Publish from a sha, with no shared checkout

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W2-01.
- **Removes:** the checkout-and-lock part of `og-publish.sh` (22 lines become a few), and the `.og-checkout.lock` contention between publishes and the bump.
- **Retires:** CLAUDE.md "never `gm publish` in `~/games/open-games` by hand"; "Scripts that check out main in `~/games/open-games` fetch it into their own ref … never `FETCH_HEAD`".

**Observed problem.**
- `og-publish.sh` checks out a detached main in the shared `~/games/open-games` under `.og-checkout.lock` for the whole publish (up to 90 min), so publishes run one at a time and the bump waits.
- `og-local-ci.sh` and prod-freshness fetch into the same checkout without the lock (02 §3).
- Core's `ops/bin/ogm-publish` / `gm publish --sha` builds at a given sha.

**Build.**
1. Make `og-publish.sh <slug> [sha]` call `ops/bin/ogm-publish` (or `gm publish --sha <sha>`) in a per-run `git worktree` under `~/.cache/ogm/publish/<slug>-<sha9>`, removed afterwards.
2. Keep one publish per slug at a time with a `jobs.py` lease, and allow different slugs to run in parallel (limit 2; 1 when load > 60).

**Done when**
- [ ] Two publishes of different games run at the same time without errors (`publishes.ndjson` shows overlapping times).
- [ ] `grep -n 'og-checkout.lock' STACK/ops/executor/og-publish.sh` prints nothing.

## W4-03 Stills via `gm look shell` run by workers; delete host stills

- **Repo:** its-everdred/open-game-maker (and its-everdred/open-games for the Blobs policy). **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W2-01, W3-04.
- **Removes:** about 525 lines: `shell-local/run.sh`, `clip.sh`, `play.spec.ts`, `clip.spec.ts`, `shell-games.tsv`, `shell-games-refresh.sh`, and the host-steps stills block.
- **Retires:** the CLAUDE.md paragraph on "Executor: shell stills <dist> TAP=<taps>", `shell-games.tsv` and `SHELL_PORT`; "App-shell stills of an unpublished PR build: `DIST=… executor/shell-local/run.sh`".

**Observed problem** (02 §2E).
- Core shipped `gm look shell` (core #782) to retire host stills, yet host-steps still runs `run.sh` up to 4 times per ask, inline, up to 25 min each.
- An orphan `vite preview` broke 59 captures over 3 days (01 F2).
- Host stills block the host-steps pass (W1-03).
- Blobs-only policy sits in generic host-steps code: gap audits, the default TAP, and the blocks/both mode stills.

**Build.**
1. Check that `gm look shell` covers what `play.spec.ts` does (TAP sequences, edit mode `EDIT=1`, per-mode stills). Add any gap to `packages/gm-cli` with tests.
2. Change the worker rule (core `.aiur/prompt.md` and the open-games `.aiur/prompt.md`): workers run `gm look shell` themselves inside `ogm-heavy.slice` limits, and post stills in their round.
3. Move the Blobs modes and TAP into `games/blobs/` config in open-games, or delete them.
4. Delete the host stills path.
5. Watch load: software Chromium in one worker drove load to 105 on 11-27. Cap with the slice's CPUQuota and record the measured peak in the ticket.

**Done when**
- [ ] Three consecutive visual rounds (at least one Blobs, one Dusk Helm) carry worker-made stills, with no host stills run.
- [ ] `ls STACK/ops/executor/shell-local` fails.
- [ ] Load during those rounds stays under the CLAUDE.md saturation line (~80).

## W4-04 Mock broker as a core service

- **Repo:** its-everdred/open-game-maker. **Labels:** `priority:3 lane:ops build-lane:ops`.
- **Depends on:** W1-01.
- **Removes:** `mock-broker.py` (250 lines) from host glue, and auto-update's "restart it if `pgrep` finds none".
- **Retires:** nothing in CLAUDE.md beyond the path; the broker's rights rules stay, now with tests.

**Observed problem.**
- `mock-broker.py` never re-execs on edit, so a stale copy runs until it's killed by hand. It runs as a transient `systemd-run` unit started by auto-update.
- It has no tests for the rights refusals CLAUDE.md depends on: fewer than 2 pack refs, packs without `style-reference`, packs with no recorded rights.
- `docs/layers.md` lists it as an open move to core.

**Build.**
1. Move the broker to `services/mock-broker/` in core, with a unit in `ops/systemd/ogm-mock-broker.service` (`Restart=on-failure`), restarted by auto-update's normal service restart.
2. Add tests for each refusal rule, using fixture packs with `collection.card.json` and `pack.json` rights.

**Done when**
- [ ] `systemctl --user is-active ogm-mock-broker` prints `active`, and the service restarts on deploy (its start time follows STACK's last move).
- [ ] The tests cover all three refusals and the allowed case, and pass in CI.

## W4-05 aiur: ticket state reconciled from facts inside the daemon

- **Repo:** aiur-team/aiur (via the PC aiur session). **Labels:** as the aiur repo uses; tag it `ops-root-causes`.
- **Depends on:** W3-03 (it proves the rules in our glue first).
- **Removes:** `ticket-reconcile.py` (T1-7/W3-03) and the host-steps unstick blocks.
- **Retires:** CLAUDE.md orphaned-claim recovery after restarts; "A ticket with an open PR sits in ci-wait and takes no turn"; "AGENTS n/N counts loopers … park a repeating 'no work remains'"; the Codex-reset six-step chain (in part).

**Observed problem** (01 F3).
- aiur fixed one stuck transition at a time: #7407, #7970/#7972, #8016/#8017, #8027, #8066, #8268, #8114. Its own notes say the behaviour came back after #6248 and #8102 were closed.
- States that take no turn (ci-wait, human-review, paused) are never re-checked.
- Every daemon restart makes new orphaned claims.

**Contract.**
1. On each poll, for each ticket the daemon tracks, recompute the state from facts:
   - is the PR merged, closed, conflicting or red;
   - is the issue closed;
   - are its blockers open;
   - does it have a live worker.
2. Fix any label or claim that disagrees, logging `reconcile.<rule>` events.
3. At minimum cover the six rules in T1-7.
4. A restart must leave no `orphaned_claim` older than one poll.

**Done when**
- [ ] After a daemon restart on the NUC with 3 running workers, `aiur-main status` shows no `orphaned_claim` after 2 polls.
- [ ] A ticket whose `Closes` PR merges while it sits in ci-wait is closed or done within 2 polls.
- [ ] `ticket-reconcile.py --report` finds nothing for 48 h; then delete it in a core PR.

## W4-06 aiur: per-label concurrency caps (reserved slots)

- **Repo:** aiur-team/aiur (via the PC aiur session).
- **Depends on:** nothing.
- **Removes:** `ops-lane-feeder.sh` (W1-00) and the hourly voice-review slot check.
- **Retires:** CLAUDE.md "aiur has no reserved-slot control yet … each hourly pass checks it and `--todo`/`resume`s the next actionable one" (`slot:voice-review`); the `lane:ops` feeder text in this README.

**Observed problem.**
- Kevin wants one standing slot for voice and in-app review (2026-11-25) and 20 % for ops work after launch (2026-11-29).
- Both are held by hand or by a feeder script, because aiur has only a global `max_concurrent_agents` and the AIMD envelope.

**Contract.**
- `agent.slots: { "lane:ops": {min: 1, max: 1}, "slot:voice-review": {min: 1, max: 1} }`.
- `max` caps running tickets with that label.
- `min` reserves capacity: when a ready ticket with the label exists and fewer than `min` run, the next free slot goes to it ahead of any rank or priority.
- Shown in `aiur-main status` as `SLOTS lane:ops 1/1`.

**Done when**
- [ ] With the cap full of product tickets and one ready `lane:ops` ticket, the next freed slot goes to the `lane:ops` ticket.
- [ ] A second `lane:ops` ticket never runs while one does.
- [ ] Both checks hold on the NUC core daemon, shown by `status` output pasted in the issue.

## W4-07 aiur: Executor wake feed, decisions that resume the worker, and daemon self-heal

- **Repo:** aiur-team/aiur (via the PC aiur session). File three issues under one aiur feature: (a) wake feed, (b) decision resumes worker, (c) daemon self-heal.
- **Depends on:** nothing for (a) and (b); (c) after W1-04 (so our glue is reduced to the cases aiur must cover).
- **Removes:**
  - (a) `command-listener.sh` (42 lines) and the HS_ATTENTION/inbox split, once host-steps emits to aiur's feed;
  - (b) `decide.sh` and `rework.sh`'s fallback;
  - (c) `og-dispatch-watchdog.sh` (25), `aiur-ensure-up.sh` (13), `fresh-thread.sh` (39) and the RPC-timeout workarounds.
- **Retires:**
  - (a) the "command-listener … re-armed after each wake" habit;
  - (b) "Deliver every Executor decision … with `executor/decide.sh`"; "An `executor-answer` can sit `dispatch_pending` …"; "A multi-question Command … can't be answered from the CLI";
  - (c) "When `AGENTS` shows `binding: AIMD envelope` … `set max-agents <cap>` resets a held envelope"; "lower `max_concurrent_agents` … then check `status` AGENTS shows the new ceiling"; "After a Codex weekly reset the usage meter stays stale … restart"; "To move a live worker … `executor/fresh-thread.sh`".

**Observed problem.**
- (a) Five wake paths: command-listener, `*.executor.wakes.ndjson`, HS_ATTENTION, health-to-inbox, tmux send-keys (02 §2G). 8,132 wakes were pending on 11-28.
- (b) A worker in human-review or ci-wait takes no turn, so an Executor decision is lost unless it's sent as a rework (16 Dusk Helm decisions unread on 11-19).
- (c) Dispatch stalls were restarted by our watchdog. A 300 s timeout once killed a restarting daemon, twice (11-20). The usage meter goes stale after resets. A model change needs a hand thread drop.

**Contract.**
- (a) Any local process can append an event to the Executor wake feed with `aiur-main executor-notify --kind <k> --text <t>`, and `executor-wait` returns it.
- (b) An Executor answer or decision on a ticket in any no-turn state queues the ticket for its next turn with the decision in its prompt.
- (c) The daemon detects its own dispatch stall and recovers it, refreshes the usage meter on window reset, resets a held AIMD envelope when load is under target, and offers `aiur-main fresh-thread <ticket>`.

**Done when**
- [ ] (a) host-steps' attention lines arrive through `executor-wait`, and `command-listener.sh` is deleted in a core PR.
- [ ] (b) A decision sent to a ci-wait ticket shows up in its next rollout's first prompt, with no rework call.
- [ ] (c) Seven days on the NUC with no watchdog restart and no hand `set max-agents`; `og-dispatch-watchdog.sh` deleted.

## W4-08 aiur: a local merge queue for repos without hosted CI, with merge-on-green

- **Repo:** aiur-team/aiur (via the PC aiur session).
- **Depends on:** W2-01, W3-01 (our consolidated version is the spec).
- **Removes:** `og-batch.sh` (152 lines), `og-local-ci.sh` (49) and `automerge.sh` (33) from host glue, about 14 KB plus 5 KB plus 3 KB.
- **Retires:** CLAUDE.md "Open-Games (hosted Actions off for good): `executor/host-steps.sh` … batches every ready PR …" (most of that paragraph); "merge with `gh pr merge --merge` after a green `ci / required`"; "A PR whose Actions jobs sit `queued` 30+ min … close and reopen".

**Observed problem.**
- Open-Games has no hosted Actions, so our host scripts run a batch merge queue: merge in order, CI once for the union, bisect a red batch, merge the green sets. Any aiur project without Actions needs the same.
- `automerge.sh` is a generic "merge on green with a hold label and a leak scan", and it wasn't even a unit until T1-4.

**Contract.**
- A per-repo `merge_queue.local_ci: <command>` in `.aiur/config` runs CI for a batch in a worktree, bisects on red and merges the green set in order with a head check.
- Holds are honoured by label (`hold-for-look`).
- A leak scan runs before each merge.
- Batch logs are exposed through `aiur-main`.

**Done when**
- [ ] The Open-Games daemon merges a 3-PR batch with one red PR: the red one is reworked and the other two merge.
- [ ] `og-batch.sh`, `og-local-ci.sh` and `automerge.sh` are deleted in a core PR.
- [ ] host-steps keeps only the visual-judgment gate.

---

# Filed (2026-11-28)

Re-scoped before filing (Kevin 2026-11-28: "no writing one off scripts for standard fleet management, that context belongs to aiur"). Only OGM-specific items went to core; generic fleet management went to the PC aiur session as feature requests. Tier 1 tickets are held (`agent:queued`, no `agent:todo`) until T1-1 lands `ops/executor/` on main; Tier 2 tickets carry `hold:after-monday`.

| Draft | Issue | Notes |
|---|---|---|
| T1-1 | none | Executor host step, by hand |
| T1-2 | none | Executor host step, by hand |
| T1-3 | moved to aiur | wake feed / inbox (aiur item 3) |
| T1-4 | none | Executor host step, by hand; generic automerge also in aiur item 6 |
| T1-5 | https://github.com/its-everdred/open-game-maker/issues/1590 | priority:1, held until T1-1 |
| T1-6 | https://github.com/its-everdred/open-game-maker/issues/1591 | priority:1, held until T1-1; scope cut to OGM stack, core pin and games |
| T1-7 | moved to aiur | ticket reconciliation (aiur item 1) |
| T1-8 | moved to aiur | dead-man's switch (aiur item 2) |
| W1-00 | moved to aiur | per-label slots (aiur item 4) |
| W1-01 | moved to aiur | operator hooks from release (aiur item 11) |
| W1-02 | https://github.com/its-everdred/open-game-maker/issues/1592 | |
| W1-03 | moved to aiur | aiur item 11 |
| W1-04 | moved to aiur | aiur items 9, 11 |
| W2-01 | moved to aiur | local merge queue (aiur item 6) |
| W2-02 | moved to aiur | rework exit codes (aiur item 7) |
| W2-03 | moved to aiur | release upgrade (aiur item 8) |
| W2-04 | https://github.com/its-everdred/open-game-maker/issues/1593 | publish ledger only; health merge moved to aiur item 2; blocked by #1591 |
| W3-01 | moved to aiur | job ledger (aiur item 10) |
| W3-02 | https://github.com/its-everdred/open-game-maker/issues/1594 | games only, per-slug flock; blocked by #1593 |
| W3-03 | moved to aiur | aiur item 1 |
| W3-04 | https://github.com/its-everdred/open-game-maker/issues/1595 | wake router moved to aiur item 3 |
| W3-05 | moved to aiur | age alerts (aiur item 2) |
| W4-01 | https://github.com/its-everdred/open-game-maker/issues/1596 | |
| W4-02 | https://github.com/its-everdred/open-game-maker/issues/1597 | |
| W4-03 | https://github.com/its-everdred/open-game-maker/issues/1598 | blocked by #1595 |
| W4-04 | https://github.com/its-everdred/open-game-maker/issues/1599 | |
| W4-05 | moved to aiur | aiur item 1 |
| W4-06 | moved to aiur | aiur item 4 |
| W4-07 | moved to aiur | aiur items 3 (a, b) and 9 (c) |
| W4-08 | moved to aiur | aiur item 6 |
| (new) | moved to aiur | effort floor + separate look judge (aiur item 5; `docs/research/2026-11-29-visual-parsing.md`) |
