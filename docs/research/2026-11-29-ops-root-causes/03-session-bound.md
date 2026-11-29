# 03: Work tied to the Executor's session

Question (Kevin, 2026-11-29): "instead of having checkers, i'd rather it just be separate from claude but capable of running the command in this convo. still worth having a back up to check that it didn't die but shouldn't be tied to your context windows."

Sources read on 2026-11-29 ~06:45Z: the session scratchpad (`/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-…/scratchpad/`), `executor/host-steps.sh`, the `~/.config/systemd/user/ogm-*` units, `~/.local/state/ogm/jobs/`, `.claude/skills/gm/SKILL.md`, `CLAUDE.md`, and the subagent transcripts in `~/.claude/projects/-home-orangekid-games-open-game-maker-2000/40d2abe5-…/subagents/` (token counts below come from them, deduplicated by message id).

## The short version

- Most of the machinery already runs outside Claude: host-steps, auto-update, drive-sync, the health audit and the meta-pass trigger are systemd units. The two Claude lanes mostly wait on those scripts and copy their output around.
- The review relay lane exists for one reason: reading Kevin's picks (`ArtifactData query`) and publishing the page (`Artifact publish`) are Claude tools. Everything else in that lane (`rloop3.sh`, `relay-one.py`, `review-all-build.py`) is already plain code. It runs as a bash loop that has been up for 6 days and 15 hours.
- The host-steps lane exists for one real judgment: looking at stills and writing `judged:<pr>@<sha9>`. Everything else it does is waiting on `aiur-replies.md` every 3 minutes (`hs14-wait.sh`) and filtering out repeated health lines.
- The bigger risk is not tokens. **The whole review relay lives only in a RAM-backed tmpfs scratchpad named after one session id, and none of it is in git**: about 100 KB of code (review-all-build.py has 47 `.bak-s*` copies), Kevin's 491 picks, the relayed and commented ledgers, the Executor-raised cards, and the publish log. Three systemd units write into that same path. A reboot (the host has been up for 30 days), a cleanup, or a new session id loses or orphans all of it.

## 1. Recurring duties and where they run

Token figures cover 2026-11-27 03:15Z to 2026-11-29 06:40Z (51.5 h). "Fresh" means uncached input plus cache writes. Cache reads are billed at about a tenth of that.

| Duty | Runs as | Cadence | Cost |
|---|---|---|---|
| Open-Games merges, batch CI, publishes, host stills, conflict and red-PR reworks, idle-ticket requeue, dispatch watchdog | systemd `ogm-host-steps` (host-steps.sh) | 2-min loop | none |
| aiur/OGM main updates, stack deploys, core bump, service restarts | systemd `ogm-auto-update` | loop | none |
| Drive asset watch | systemd `ogm-drive-sync` | loop | none |
| Health audit (host-pipeline-health.sh) into the inbox | systemd timer `ogm-health-audit` → `jobs/health-to-inbox.sh` | hourly | none |
| Hourly meta pass | systemd timer `ogm-meta-pass` → `jobs/meta-pass-trigger.sh` types `/meta-improve …` into the tmux session | :15 hourly | main-session tokens (the judgment part is wanted) |
| Humble and itch watches | systemd timers | daily / every 3 h | none |
| Relay picks to tickets (precomment, relay-one: comment, rework, decide.sh, label swaps, moots) | `rloop3.sh`, a bash loop started by a lane agent (pid 3604211) | 5 s | none, but it dies with the scratchpad and nothing restarts it |
| Fetch Kevin's picks and status-page answers from the artifact DB | **review relay lane** (Claude subagent, successors s24–s47) | each turn, about 1/min (`w39.sh` waits 100 s) | 24 shifts in 51 h, 2,944 model calls; 6.0 M fresh, 395 M cache read, 1.1 M output. About **235 k fresh + 15.5 M cache read + 44 k output per 2 hours**. Context peaks at 176 k (median), then a successor is spawned. |
| Rebuild the review page (sync-feeds, review-all-build.py, prune-map) | same lane, through `tick38.sh` every 5th wait | about 8 min | included above |
| Publish the page (`Artifact publish`) and record it (`pd.sh`) | same lane | when cards change | included above |
| Read the host-steps inbox (`aiur-replies.md`), judge stills, act on asks | **host-steps lane** (Claude subagent, successors 1–14) | `hs14-wait.sh`, 3-min ticks up to 30 min | 15 shifts, 29.6 h active, 1,370 calls; 5.7 M fresh, 181 M cache read, 0.53 M output. About **385 k fresh + 12 M cache read + 36 k output per 2 hours**. Context peaks at 179 k (median). |
| Daemon wakes and Commands (`executor-wait`, `command-listener.sh`) | main session by hand, plus a background shell (not running now: no `command-listener` process) | on wake | main-session tokens |
| Khala watch | background node process (pid 1928041, 4 h old) | continuous | none, but it dies at compaction |
| Audits: `quick-check.sh`, `stack-health.sh`, `aiur-keep-current.sh`, usage API, open Commands, workpad reads | main session by hand (CLAUDE.md "every audit") | each audit / wake | main-session tokens |
| One-off fixes, P0s, design passes | short-lived Claude subagents | on demand | 49 agents in the window; this is judgment work and is out of scope |

Both lanes together use about **5.5 M fresh, 270 M cache read and 0.8 M output tokens a day**, running 24 hours a day, mostly to wait.

## 2. Deterministic or judgment

The rule: "If code can answer, code answers."

**Deterministic, so code should own it.** Most of it already is code that a Claude lane babysits:
- Fetching picks after a cursor (`at > max`), debouncing (`promote.py`), deduplicating (`pick-new.py`), and relaying (comment, rework, `decide.sh`, the phase and model label swap, the hold guard, the `ovr-` keep route, mooting).
- Fetching status-page answers and diffing them (`status-answers38.py`).
- Rebuilding the page (`review-all-build.py`, `prune-map.py`), publishing it when its signature changes, and counting open cards (`pubinfo.py`, `open-count.txt`).
- Waiting for the inbox or a batch log, plus the health filter. The lane drops `HS_ATTENTION health:` and `qa-* failed` lines in a grep, so nothing meaningful happens in between.
- Recording that a stills ask was superseded by a newer head. host-steps knows the head, so it can drop stale asks itself.
- Detecting that a lane or loop died (`RLOOP3 DEAD` in w39.sh).
- Restarting loops after a compaction (step 2 of the gm skill's load checklist).
- Rebuilding the relay successor notes. They are 106 KB of hand-carried state that an agent rereads on every adoption.

**Judgment, so it needs a model:**
- Looking at stills and deciding ship or rework (host-steps line 61: `judged:<pr>@<sha9>`). In the window this was most of the host-steps lane's real work, for example s13's "judged ship … Versus CPU … clear of boards/HUD".
- Root-causing a new failure pattern: the publish rights chain (core #1582), games-cache QA (core #1579), CAPTURE-FAILED / HOST-FAULT.
- Raising a card for a decision a worker is about to ship. The relay reported "page empty ~2.5 h, raise cards"; noticing the empty page is deterministic, but deciding what goes on a card is judgment.
- Kevin's free-text notes that don't map to an option. relay-one already routes them, and the worker interprets them.
- Changing the page builder when Kevin asks for UX changes (s45 shipped-tag rule). This is development work, and it belongs in a ticket, not in a relay lane's context.

## 3. State held only in the scratchpad or in agent context

The scratchpad is `/tmp/claude-1001/…/40d2abe5-…/scratchpad`. It is tmpfs (RAM), 1 GB now, named after this session id, not in git, and lost on reboot. A new session id leaves it behind: `host-pipeline-health.sh` and `review-loop-metric.py` guess "the newest scratchpad" with `ls -dt`, and three units hard-code this one.

| State | Today | Loss means | Should live |
|---|---|---|---|
| Relay code: `review-all-build.py` (83 KB), `relay-one.py`, `precomment.py`, `promote.py`, `pick-new.py`, `rereview.py`, `designwords.py`, `pubinfo.py`, `sync-feeds.py`, `rloop3.sh`, `tick38.sh`, `w39.sh`, `pd.sh` | scratchpad only, versioned as `.bak-sNN` files | the review page and relay are gone | core repo, `executor/review/` (or `scripts/review/`), through a PR |
| Kevin's picks (`picks-live/picks/*.json`, 491 of them) | scratchpad (the page DB is the real source) | the review-loop metric and "check his picks before shipping a recommendation" (gm skill) lose their history | `~/.local/state/ogm/review/picks/` (mirror) |
| Relay ledgers: `review-all-relayed.txt`, `relay-commented.txt`, `relay-reworked.txt`, `relay-closed.txt`, `.klocks/` | scratchpad | every pick is relayed again (duplicate comments and reworks to workers) | `~/.local/state/ogm/review/` |
| Newest-pick cursor | recomputed from picks-live, and also carried in prose in successor notes ("Newest pick at=…") | a refetch from 0; harmless only if the ledgers survive | derived from the mirror; no separate file needed |
| Executor-raised cards (`extra-choices.json`), `card-cache.json`, `answered-hash.json`, `.published-media`, `.pub-sigs29.json`, `map.json` | scratchpad | open cards disappear from the page | `~/.local/state/ogm/review/` (cards are data; `extra-choices.json` could also go into the repo) |
| Page version and publish log (`review-publish-log.txt`, `.last-published-keys`), open count (`open-count.txt`) | scratchpad | the metric can't time stage S2, and the reply rule "review link + open count" has no count | `~/.local/state/ogm/review/` |
| Status-page answers seen (`.status-answers-seen.json`) | scratchpad | answers are reported again | `~/.local/state/ogm/review/` |
| Executor inbox `aiur-replies.md` (350 KB, 1,639 lines). Written by ogm-host-steps (`HS_ATTENTION=` in the unit), health-to-inbox.sh and humble-watch.py; read by quick-check.sh and the health audit. | scratchpad, hard-coded in 3 systemd-side files | escalations from durable services land in a file that can vanish, and a new session never sees them | `~/.local/state/ogm/inbox/attention.log` (append-only, one line per event with an id) |
| Inbox handled ledger `hs-handled.txt` (540 lines) | scratchpad | every ask looks unhandled; the health audit's count goes wrong | the same inbox dir, keyed by event id |
| `waiting-media.txt`, `phone-pending.txt` | scratchpad, read by the health audit | false or missing WAITING-MEDIA alarms | `~/.local/state/ogm/review/` |
| Lane handoffs (`relay-successor-notes.txt`, 106 KB; hs carry-overs in relay-reports.txt) and the loop pids (3604211, `.w39pid`) | scratchpad plus agent context | each successor rereads it all; a pid stops meaning anything after a restart | no notes needed once services own the loops; systemd tracks the processes |
| What each lane "knows" (which asks are superseded, which heads it judged) | agent context; partly in `host-steps.done` (durable, executor dir) | re-asks and repeated work after each successor | `host-steps.done` already holds `judged:` and `esc:`; superseded asks should be dropped by host-steps itself |

Already durable, no change needed: `host-steps.done`, `og-merge-*.log`, `command-listener.seen`, `~/.local/state/ogm/jobs/*`, `publish/`, `qa/`, `docs/meta/`.

One bug this exposes: the health audit's `HS-ATTENTION 549 host-steps attention lines` counts the inbox's whole history, so it reports "PERSISTING P0" every hour whatever has been handled. It needs to count only lines not in the handled ledger (line 42 of host-pipeline-health.sh does this for another check; line 32 doesn't).

## 4. Target design

### Principles
1. A loop is a systemd unit, never a Claude turn and never a background shell that dies at compaction.
2. State lives under `~/.local/state/ogm/` (data) or in the core repo (code), never in a session scratchpad.
3. A model is woken only by an event that needs judgment, and each wake is one short job with a terminal marker.
4. One watchdog, also a systemd timer, checks that the rest are alive.

### Units

| Unit | Replaces | What it does |
|---|---|---|
| `ogm-review-relay.service` (loop, Restart=always) | rloop3.sh + relay lane's relay half | Runs `promote → pick-new → precomment → relay-one` every 5 s from `~/.local/state/ogm/review/`, with code from the repo. Unchanged logic, new home. |
| `ogm-review-fetch.timer` (every 2 min; every 30 s for 15 min after a pick) | the relay lane's `ArtifactData query` turns | Runs one headless call: `claude -p` with only `ArtifactData` allowed and `--setting-sources project --strict-mcp-config --no-session-persistence` (the mock-broker pattern), with a fixed prompt "query picks where at > N, out_dir X; list status answers, out_dir Y". No reasoning, a single tool call. **Verify first** that the claude.ai Artifact tools are present in headless `-p` on this login. If they aren't, keep a single tiny relay agent whose only job is this fetch, with no rebuilds and no notes. |
| `ogm-review-build.timer` (every 5 min) + `ogm-review-publish` (on change) | tick38.sh, pd.sh, the lane's publish turns | Rebuilds the page with review-all-build.py, and publishes through the same headless call (only `Artifact` allowed, `url` + `root`) only when the page signature changes. Writes the version, open count and publish log to state. |
| `ogm-host-steps.service` (exists) | the host-steps lane's waiting | Gets `HS_ATTENTION=~/.local/state/ogm/inbox/attention.log` and writes one event per line (`id kind ticket head path`). It drops an ask itself when a newer head or a `judged:` key supersedes it. |
| `ogm-wake.path` (on `inbox/attention.log` changes) + `ogm-wake.service` | hs14-wait.sh, command-listener.sh's reply-file half, the lane's triage | A small router reads the new events. Deterministic kinds (health repeats, superseded asks, qa lines already ticketed) are ledgered and dropped. A judgment kind starts one short-lived judge: `claude -p` with gm-verify, the stills folder and a fixed output contract (`judged:<pr>@<sha9>` appended to host-steps.done, or `og-rework.sh <n> "<bug>"`). Batch events every 10 min to cut cold starts. Anything needing a person or the Executor's wider context (a new P0, a root-cause) goes into the session with `tmux send-keys`, like ogm-meta-pass. |
| `ogm-meta-pass.timer` (exists) | — | Keep it. It already proved the "type into the session" pattern; it ran at 03:15, 04:15, 05:15 and 06:15Z while the listener-based version had been silent for 20 h. |
| `ogm-watchdog.timer` (every 5 min) | "restart the loops" in the gm skill's on-load list, `RLOOP3 DEAD`, META-STALE checks | Checks each unit is active and its heartbeat file is fresh: relay ledger mtime, last fetch under 5 min, last publish when cards changed, host-steps log under 5 min, meta log under 90 min, the tmux session exists. It restarts a dead unit once; a second failure becomes one inbox line plus a tmux nudge. It is the only checker. |

Removed: the review relay lane, the host-steps lane, `w39.sh`, `hs*-wait.sh`, `tick38.sh`, successor notes, and gm skill step 2's "restart the relay agent". `command-listener.sh` folds into `ogm-wake` (its Commands half can stay as a mode of the router).

### Migration order (fits Tier 1 / Tier 2 in 00-scope.md)
- **Tier 1, before Monday, small and removes a loss risk:** (a) copy the relay code into the core repo and the ledgers into `~/.local/state/ogm/review/`; point `S=` at it; (b) run rloop3 as `ogm-review-relay.service`; (c) move `aiur-replies.md` to `~/.local/state/ogm/inbox/` and update the three writers (host-steps unit, health-to-inbox.sh, humble-watch.py) plus quick-check.sh and host-pipeline-health.sh; (d) add the watchdog timer. This keeps the two lanes for now but makes them stateless.
- **Tier 2, after launch:** headless fetch and publish (once verified), the wake router and judge, retiring both lanes. In-app review (core #843) then removes the artifact fetch entirely, because picks would land in the OGM API.

### Token estimate

| | Today (per day) | Target (per day) |
|---|---|---|
| Review relay | ~2.8 M fresh, ~186 M cache read, ~0.5 M out | fetch: 720 headless calls × ~10–15 k mostly cached prompt ≈ 0.4 M fresh, ~9 M cache read, ~0.1 M out; publishes: ~20 × ~20 k ≈ 0.4 M |
| Host-steps lane | ~2.7 M fresh, ~84 M cache read, ~0.25 M out | ~10–20 judge runs × 50–100 k ≈ 1–2 M total |
| Restarting lanes after compaction, successor adoption | part of the above (each successor rereads 100 k+ of notes) | 0 |
| **Total** | **~5.5 M fresh, ~270 M cache read, ~0.8 M out** | **~1.5–2.5 M fresh, ~10–15 M cache read, ~0.2 M out** |

That is roughly **60–70 % less fresh input, about 95 % fewer cache reads, and about 75 % less output**. Polling stops being a token cost: it becomes a systemd timer. If headless Artifact calls aren't available and one minimal fetch-only agent has to stay, the saving drops to about 40–50 %, because that agent's context stays small and it never rebuilds or writes notes. The main session stops spending its own context restarting loops after each compaction.

Not measured: the main session's own share of the "every audit" checks. Moving `stack-health`, `aiur-keep-current`, usage and open-Command counts into the watchdog would save more, but the transcripts here don't separate that cost.
