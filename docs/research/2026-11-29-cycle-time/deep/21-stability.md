# 21 Stability and capacity: what stopped or slowed the whole fleet, 2026-11-20 → 11-29

Lens: fleet-wide stops and slowdowns (daemons, host, providers, GitHub, lanes, the PC), not single tickets. Builds on [02-where-time-goes.md](../02-where-time-goes.md) causes 11 and 12, [notes/02-log-measurements.md](../notes/02-log-measurements.md) §10–§12 and [ops-root-causes](../../2026-11-29-ops-root-causes/README.md). Read-only; nothing on the host, GitHub or the PC was changed.

Times are UTC. **Measured** = read from a log or kernel counter. **Estimate** = my arithmetic on top. Ticket numbers carry a few words.

## The short version

1. **The NUC is CPU-bound, by configuration.** It is a 6-core / 12-thread 15 W laptop chip (i7-10710U). Over its 30.6 days of uptime the CPU was busy 69 % of the time and some task was waiting for CPU 37.6 % of the time. Load at the start of 65 games CI sets (11-23 → 11-29) had a median of 44, which is 3.7 runnable tasks per thread. Both daemons are set to fill the host until CPU pressure reaches 80 % (`target_cpu_pressure: 80`, aiur's default gate is 20 %). Workers say so themselves: 137 messages on 35 tickets in 48 h blame host load for slow or timed-out tests.
2. **The two orchestrators cost 2 cores on their own.** Core daemon 83 % of a core, games daemon 120 %, averaged over 14.7 h of uptime today, while the games fleet averaged 0.6 active workers. That is 17 % of the host before any agent runs.
3. **The 11-27 → 11-29 restart storm cost 9.3 h of dispatch.** 33 daemon restarts in 48 h (core 18, games 15). Each one stops new dispatch for a median 12 min (core) and 17 min (games): 3.7 h for core, 5.6 h for games. Dispatch availability was 92 % (core) and 87 % (games).
4. **The longest real stop had no alarm.** The games daemon was stopped cleanly at 11-28 10:12Z and nothing restarted it for 141 min; with the failed restart before it, the games fleet ran zero workers from 08:35Z to 12:47Z (4.2 h). `auto-update` and `host-steps` were both running and logging through it.
5. **The alarm that did fire was wrong.** `system.dispatch.cycle_stalled` stayed open 9.0 h on core (11-28 01:03 → 10:03Z) while the daemon dispatched 69 times with 5 workers active. The "20.7 h of core dispatch stalls" in 02 cause 11 is an alert-state number, not a real outage. Real no-dispatch time in the logged window is 3.7 h (core) and 5.6 h (games).
6. **Provider quota was the largest single fleet stop of the ten days**: Codex at 100 % from 11-23 22:00 to 11-25 16:28 (42.5 h), core at zero workers for 20 of those hours, and caps cut by hand removed ~520 slot-h (20 % of the nominal 2,574).
7. **GitHub's API budget is not a constraint now.** 12,371 hold lines in 48 h, but they are 873 pacing holds of about a minute each: 0.8 h in total.
8. **The game-server cap is not applied to the core fleet.** The core daemon and its workers run inside `ogm-auto-update.service` with no CPU quota, no memory limit and CPU weight 100; that cgroup has peaked at 19 GB on a 31 GB host. Only the games fleet is in the capped slice.
9. **Detection depends on a session.** The hourly pass ran in 118 of the 240 hours (49 %). No unit has a systemd watchdog, the daemons are not units at all, and 8,403 + 9,376 Executor wakes sit unacknowledged.

## Method and sources

| What | Source | Covers |
|---|---|---|
| Daemon activity per 5 min (active tickets, dispatches, dispatch-poll lines, watchdog lines, GitHub hold lines) | every `~/.aiur/logs/<run>/log/aiur.log` (38 run dirs, 742 MB), one streaming pass: `~/.cache/ogm-cycle-time/21/scan.py` → `scan.json`, `an.py` | core 11-27 19:25 → 11-29 19:35 (48.2 h); games 11-27 23:50 → 11-29 19:35 (43.8 h). The 11-26 19:02 core run dir cached by 02 is gone from disk. |
| Alert episodes | `notes/02-alert-episodes-{e110d74831,940a3884be}.csv` (02's cache) | 11-26 → 11-29 |
| Daemon run boundaries | `notes/02-daemon-runs.csv` | 11-26 19:02 → 11-29 18:39 |
| Slot use per day | `notes/02-eff-states-*.csv` (label states) against the cap in each `.aiur/config.bak-*` (63 core, 60 games) | 11-20 → 11-29 18:00 (234 h) |
| Host CPU, pressure, memory | `/proc/stat`, `/proc/pressure/*`, cgroup `cpu.stat`/`memory.*`, `ps`, `vmstat` at 19:22–19:50Z on 11-29 | counters since boot (30.6 days) plus one snapshot |
| Load history | `(parallel N, load X)` in 65 `executor/og-merge-batch-*.log` CI-set lines; 45 `load N` lines in `~/.local/state/ogm/qa/game-play/*.log`; 37 readings in `docs/meta/2026-11-2*/` | 11-20 → 11-29, sparse |
| Stack restarts | `executor/auto-update.log` | 11-20 → 11-29 |
| Supervision | `systemctl --user show`, `journalctl --user`, `journalctl -k` (OOM), `executor/og-dispatch-watchdog.log`, `executor/aiur-ensure-up.sh` | now |
| Earlier incidents (11-20 → 11-26) | `ops-root-causes/01-incidents.md` F4, F5, F7, F8, F10 | docs only; no daemon logs survive |

Caveat on the snapshot: when I sampled, 18 read-only research agents were running on the NUC (meta 11-29 19:15Z: "Load 45 with 18 research agents"), and the fleet itself was at core 2/7 and games 1/3. The live load of 49–58 is therefore mostly this audit. The month-long counters and the CI-set load samples are not affected.

## 1. Timeline of fleet-wide stops and slowdowns

| # | When (UTC) | What | Duration | Who was hit | Detected by, after | Recovery |
|---|---|---|---|---|---|---|
| 1 | 11-20 01:05 → 13:55 | Games dispatch stalled 9 times (poll stale 139–660 s, or `status` timing out after 10 s); host load 100–140, swap full | ~13 h degraded; 9 restarts | whole games fleet (cap 10) | `og-dispatch-watchdog.sh` after 3 checks each time (`og-dispatch-watchdog.log`, 19 lines, all on 11-20) | restart `--keep-agents` each time; caps 10/8 → 6/5; aiur fix swapped 13:55Z |
| 2 | 11-21 | Load 80–100; RPCs timed out, relays failed | hours, not bounded in the logs | both fleets | hourly pass (4 passes that day) | caps lowered |
| 3 | 11-22 17:45 → 22:05 | Claude Code's low-memory reaper killed `host-steps` and `auto-update` (then background jobs) | 4.3 h with no merge or deploy (`auto-update.log` is silent 280 min from 17:25) | every games PR and every core deploy | Executor, ~4 h | both became systemd units |
| 4 | 11-22/23 | Two OOMs from aiur analytics reducers (~2.5 GB each) | minutes each | daemons | hourly pass | aiur fix |
| 5 | 11-23 21:10 | Games daemon stall (CaseClauseError), 0 dispatch after restart | ~1 h (docs) | games fleet | Executor | aiur stall fix swap |
| 6 | 11-23 22:00 → 11-25 16:28 | Codex at 100 % of its weekly window, Claude 86–98 % | 42.5 h; core at zero workers 20 h (11-24 4 h, 11-25 16 h in the label data) | 14 core tickets waiting (core #1336–#1355, sprite lineup fixes and siblings); caps 3/3 | 11-21's 97 % was found by an unrelated agent; no alert | waited for the reset |
| 7 | 11-24 16:40 → 11-25 20:40 | Login switch killed agents and shells; the new account could not read Kevin's picks | ~28 h with no relayable picks | every ticket waiting on a verdict | Executor | new review page on the right account |
| 8 | 11-25 04:07 | Two Unreal + two Unity editors and 6 GB of RAM-backed /tmp froze the NUC | 13 min; `zomboid.service` went down with a player on | whole host | Kevin | `ogm-heavy.slice` (12 GB). It worked later the same day: kernel log shows the slice OOM-killing UnrealEditor at 23:12Z and 00:12Z and Blender at 06:00Z, host unharmed |
| 9 | 11-25 17:40 → 18:40 | Both daemons' `status` timed out at load 66–73 | 1 h blind | Executor | Executor | none |
| 10 | 11-26 | GitHub budget broker SQLite corrupt, fleet-wide; games fleet 0/4 for 1.5 h (20:45 → 22:15) on a build-queue default | 1.5 h + broker time (not bounded) | games fleet | Executor | config; aiur bugs filed |
| 11 | 11-26 17:00 → 11-27 04:00, 11-27 04:45 → late | PC offline (hard freeze in Unreal renders, twice) | 11 h + most of a day | trailers, the PC's core tickets, aiur work | Executor, hours | Wake-on-LAN, disk unlock by hand |
| 12 | 11-27 → 11-28 | Load 105 (one worker's software-rendered Chromium), 106, then 110–129 (core workers' Blender) | hours | both fleets, QA checks | hourly pass | CPUQuota on the games slice (800 %) and the core scope (600 %) |
| 13 | 11-27 19:28 → 11-29 04:57 | Restart storm: core 18 restarts, games 15 (aiur swaps to four shas, a crash loop on an undefined function, hand restarts) | no dispatch 3.7 h core, 5.6 h games (§2) | every ticket whose turn ended near a restart; 38 workers did not come back within 90 min (upper bound) | n/a (self-inflicted) | — |
| 14 | 11-28 08:27 → 09:40 | Core daemon up but 0 dispatches for a whole run (run `20261128T082641Z`, 71 min); active workers fell from 7 to 1 | 1.2 h | core fleet | next restart | restart at 09:38 |
| 15 | 11-28 08:35 → 12:47 | Games: a run that never dispatched (08:35 → 09:39), then a clean stop at 10:11:59Z and nothing restarted it; three boots at 12:16, 12:30 and 12:31 died within 80 s | 4.2 h at zero workers; daemon down 141 min | games fleet (2–3 active before) | Executor at ~12:16, **124 min** after the stop | fourth boot at 12:33; first dispatch 12:47 |
| 16 | 11-28 06:00 → 11-29 02:20 | Hourly pass listener died at a compaction | 20 h with no audit (4 passes on 11-28) | everything in rows 13–15, 17 went unreviewed | Kevin ("why is there nothing to review all day?") | systemd timers `ogm-meta-pass`, `ogm-health-audit` |
| 17 | 11-28 17:11 → 11-29 03:02 | Codex usage-floor hold | core 8.9 h, games 7.8 h of alert | none measurable: dispatch ran 9.7/h (core) and 6.2/h (games) through it, on the fallback backend | alert | cleared itself |
| 18 | 11-28 03:34 → 11-29 | Prod served no game / no game could publish | ~27 h | every games PR | Kevin | see [16-game-breakage.md](16-game-breakage.md) and [20-merge-to-live.md](20-merge-to-live.md) |

Rows 1–12 come from the ops-root-causes incident table and the hourly logs; rows 13–17 are measured here.

## 2. Daemon restarts and wedges, measured (11-27 19:25 → 11-29 19:35)

### Restarts

"No dispatch" = last log line of the old run → first `Dispatching issue to agent` of the next run that dispatched.

| | core | games |
|---|---|---|
| Run transitions in the window | 18 | 15 |
| Restarts followed by a dispatch | 13 | 10 |
| No-dispatch time per restart | median 11.8 min, max 74.4 min | median 17.0 min, max 155.9 min |
| Total no-dispatch time | **222 min (3.7 h) = 7.7 %** of 48.2 h | **339 min (5.6 h) = 12.9 %** of 43.8 h |
| Boot → HTTP endpoint ready | 46 s to **1,258 s** (21 min, 11-28 19:57Z); 9 of 16 boots over 4 min | 61 s to 367 s |
| Boots that never became ready | 3 (01:05, 01:10, 14:48 on 11-28) | 3 + 3 unlabelled (12:16, 12:30, 12:31) |
| Workers active in the 15 min before a restart | 131 | 47 |
| … not seen again within 90 min | 19 (15 %) | 19 (40 %) |

- The slow boot at 11-28 19:57Z: `saturation_sentinel armed` at +68 s, then capability providers timing out at ~500 ms every 2–3 s for 20 minutes before the endpoint came up (`20261128T195617Z-4004288/log/aiur.log`). This is the "boot hang" of meta 11-29 02:30 (aiur #8264, #8270).
- "Not seen again within 90 min" is an upper bound for workers lost to a restart; some had simply finished. Examples: games #1052 (combat arena slice), games #22 (Dusk Helm first half) and games #753 (Dusk Helm music) all vanished across the three restarts at 01:13–01:22Z on 11-28; core #1505 (P0: prod serves no game) and core #1528 (demo flag per game) across 12:26–12:39Z; core #1394 (OGM-only controller layer), core #1417 (ticket-chat prod check) and core #1548 (P0: publish fails in the sandbox) at 21:03Z. Two P0 fixes lost their worker to a restart during the outage they were fixing.
- Restart sources on 11-28/29: `auto-update.log` records 8 swap restarts (87a229816 08:34, c625b4379 14:18/14:26, 48bbc69f5 23:09/23:19, 191c6493d 04:57/04:59) and 1 `restart FAILED` (01:12). The other ~25 were by hand or crash recovery (13 orchestrator crashes on one undefined function, 02 §10).

### Wedges

- `aiur_orchestrator_watchdog orchestrator is not answering`: 455 lines on core in 265 five-minute buckets (22.1 h of the 48 h had at least one), 112 lines on games (7.0 h). The call stacks it prints say where the orchestrator was stuck:

  | stuck in | core | games |
  |---|---|---|
  | `json_store.ex` (a GenServer call into a JSON file store) | 47 | 10 |
  | `path_safety.ex` (file stat, `read_info_nif` + dirty finalizer) | 45 | 8 |
  | `config/paths.ex` (GenServer call) | 29 | 9 |
  | `agent_pubsub/fleet_broadcast.ex` | 24 | 1 |
  | `test_ticket_scope.ex` | 14 | — |
  | `accounts.ex` (YAML parse inside the loop) | 12 | — |
  | `decision_store/reads.ex` | 6 | 9 |
  | `jsonl.ex` (JSON decode of a journal) | 12 | — |

  The orchestrator does synchronous file reads, stats and parses inside its own loop. On a host with 70 % CPU pressure and 18 GB in swap, each one can take seconds. This is the same family as the 11-20 stalls ("file_server contention from per-event mkdir_p, directory walks").
- 219 (core) and 161 (games) `Bandit.HTTPError Read timeout` lines: the daemon's own HTTP API timing out on callers.
- **The stall alert is not a stall.** During the two longest `system.dispatch.cycle_stalled` episodes on core the daemon dispatched normally:

  | alert episode | hours | dispatches | mean active workers |
  |---|---|---|---|
  | 11-28 01:03 → 10:03 | 8.9 | 69 (7.7/h) | 5.05 |
  | 11-28 20:21 → 11-29 01:05 | 4.8 | 75 (15.8/h) | 5.33 |

  The alert does not clear across restarts, so it measures "nobody cleared it". The real zero-dispatch periods (rows 14 and 15 above) had no alert that pointed at them.

### Fleet availability

| | core | games |
|---|---|---|
| Window | 48.2 h | 43.8 h |
| Daemon process down (no log lines) | 0.2 h | 2.3 h |
| No new dispatch around restarts (includes the above) | 3.7 h | 5.6 h |
| **Dispatch availability** | **92.3 %** | **87.1 %** |
| Hours with an orchestrator-not-answering line | 22.1 h (46 %) | 7.0 h (16 %) |
| Mean active workers (5-min buckets) | 4.11 (11-28: 5.14; 11-29: 2.33) | 1.72 (11-28: 2.27; 11-29: 0.87) |
| Zero-active time | 5.7 h | 12.6 h (9.9 h of it on 11-29, when Dusk Helm is on hold and the two candidates were declined on dependency / optimistic-ref) |

For 11-20 → 11-26 there are no daemon logs. From the docs: at least 13 h degraded on 11-20, ~1 h on 11-23, 1.5 h on 11-26, plus ≥ 23 release swaps in the two weeks (02 §10), each a restart of both daemons.

## 3. Slot-hours, 11-20 00:00 → 11-29 18:00 (234 h)

In-progress label hours against the configured cap of the moment:

| day | core used / configured | core zero-worker hours | games used / configured |
|---|---|---|---|
| 11-20 | 50 / 135 (37 %) | 1 | 240 / 164 (146 %) |
| 11-21 | 10 / 118 (9 %) | 12 | 153 / 140 (109 %) |
| 11-22 | 45 / 66 (69 %) | 0 | 75 / 77 (97 %) |
| 11-23 | 60 / 70 (85 %) | 0 | 59 / 70 (85 %) |
| 11-24 | 32 / 72 (45 %) | 4 | 90 / 72 (125 %) |
| 11-25 | 12 / 72 (16 %) | 16 | 103 / 72 (143 %) |
| 11-26 | 81 / 90 (90 %) | 0 | 87 / 103 (85 %) |
| 11-27 | 136 / 104 (131 %) | 0 | 61 / 144 (42 %) |
| 11-28 | 128 / 143 (90 %) | 0 | 102 / 144 (70 %) |
| 11-29 | 29 / 90 (33 %) | 2 | 66 / 108 (61 %) |
| total | 584 / 960 (61 %) | 35 of 234 | 1,036 / 1,094 (95 %) |

- **Labels overstate work.** On 11-28 the games labels say 101.5 in-progress hours; the daemon log shows 54.4 ticket-hours with any agent or command line. On 11-29 it is 66 against 17. Roughly half of the games "in progress" time had no live agent (orphaned claims after restarts, 02 cause 8). Values over 100 % in the table are the same effect.
- **Caps cut by hand.** Nominal caps of 5 (core) and 6 (games) give 1,170 + 1,404 = 2,574 slot-h. Configured: 960 + 1,094 = 2,054. **520 slot-h (20 %) were removed by cap edits**, almost all of it the 11-22 → 11-26 Codex bridge (02 §12 counted 217 + 312). The cap files changed 63 and 60 times.
- **Share of slot-hours lost to fleet-wide stops (estimate):**

  | cause | slot-h lost | basis |
  |---|---|---|
  | Provider quota: caps cut to 3/3 and core at zero | ~520 | cap edits above (measured); the core fleet used only 16–45 % of even the cut cap on 11-24/25 |
  | Restart storm 11-27 → 11-29 | ~30–60 | 38 workers not back within 90 min × 0.75–1.5 h each (estimate), plus 9.3 h of no new dispatch |
  | Games daemon stop 11-28 08:35 → 12:47 | ~10–25 | 4.2 h × 2.5 workers active before (low) or × cap 6 (high) |
  | Core no-dispatch run 11-28 08:27 → 09:40 | ~7 | 1.2 h × 6 workers lost |
  | 11-20 stall day | not measurable | no daemon logs; 9 restarts |
  | **Total** | **~570–610 of 2,574 (22–24 %)** | nine-tenths of it quota |

- Read with 02's finding that slots are rarely the constraint: quota and restarts took a fifth of the nominal slots, but ready work filled only 61 % (core) of what was left. The fleet stops cost more in **latency** (tickets waiting 12–156 min for the next dispatch, P0 fixes losing their worker) than in throughput.

## 4. Is the NUC CPU-bound? Yes

**Hardware.** `lscpu`: Intel i7-10710U, 6 cores / 12 threads, 1.1 GHz base, a 15 W laptop part. 31 GB RAM, 31 GB swap.

**Since boot (30.6 days, `/proc/stat`, `/proc/pressure/cpu`):**

| | value |
|---|---|
| CPU busy (user + nice + system + softirq) | 68.9 % of all thread-time, i.e. 8.3 of 12 threads busy on average for a month |
| Idle | 30.6 % |
| CPU pressure "some" (a runnable task waiting) | 993,176 s of 2,643,544 s = **37.6 % of the month** |
| Zomboid's own CPU pressure (its cgroup) | 0.4–0.7 %: the game server is protected, the weights work |
| Memory pressure "some" | 16,299 s (0.6 %): memory is not the bottleneck |

**Load when games CI starts** (65 CI sets, 11-23 → 11-29, from the batch logs):

| | load |
|---|---|
| median | 44 (3.7 × threads) |
| p25 / p75 / p90 / max | 26 / 55 / 70 / 107 |
| share ≥ 24 (2 × threads) | 75 % |
| share ≥ 48 (4 × threads) | 42 % |

Per day median: 11-23 47, 11-24 53, 11-25 62, 11-26 18, 11-27 52, 11-28 38, 11-29 22. QA play checks that logged a load line (mostly failing runs): median 71, max 115. Hourly-log readings: 37 between 11-20 and 11-29, from 15 to 150–260 (11-23 02:40Z).

**Snapshot, 11-29 ~19:30Z:** load 49–58, `vmstat` run queue 31–53 with 0 % idle, CPU pressure 65–77 %, swap 17–18.6 GB used with pages moving both ways.

**Why.** The fleet is told to do this:

- `.aiur/config` lines 108–113 (core) and 115–120 (games): `target_cpu_pressure: 80`, `max_cpu_pressure: 88`, with the comment "PSI target/ceiling instead of the 20% default gate". Each daemon ramps agents until the whole host has tasks waiting 80 % of the time.
- Each daemon does this on its own, on a host that also runs the other daemon, Kevin's aiur-team daemon, the four stack services and their rebuilds (131 stack updates in ten days), games CI and publish builds, the Executor session and its lanes, and the game server.
- `status` shows `LOAD … threshold=120.0 schedulers=12` (`saturation_sentinel armed threshold_per_scheduler=10.0`): the daemon's own saturation alarm is set at load 120.
- `aiur_perf envelope_hold effective=3 static=7` appears 10 times in the current core run: the envelope does cut agents, but only once the host is already at 80 %.

**What it costs.**

- *Same work, 3× the time.* The same four-game CI suite took 9.4 min and 27 min on the same day ([15-games-ci.md](15-games-ci.md)). Stack updates (pull, build, restart; 131 runs): median 7.5 min, p90 23.7 min, max 48.8 min.
- *Workers lose turns to it.* 137 agent messages in 48 h, on 35 tickets, name host load as the reason for a slow or failed step. Examples (all in `~/.aiur/logs/*/log/aiur.log`, list in `~/.cache/ogm-cycle-time/21/loadmsgs.txt`):
  - core #1497 (owners give edit access), 11-29 01:08Z: "The host is under heavy load (load average about 100), so the typecheck is slow."
  - core #1568 (private repo recorded as public), 11-29 01:19Z: "Load average is about 79 on 12 cores, so the timeouts are host contention. Rerunning with a longer test timeout."
  - core #1526 (used-in index), 11-29 02:46Z: "The route-scan test also times out on base with my changes stashed, so it's caused by host load."
  - core #1412 (New Game auto-planner), 11-27 22:14Z: "several tests timed out on the overloaded host … I'll rerun the affected cases with more time."
  - core #1445 (system-test audit), 20 such messages; core #1448 (player-only access), 8.
  - games #817 is a whole ticket named "Blobs tests flake under host load".
- *Local gates.* Workers ran 2,884 typecheck/test/build/e2e commands in the window. Time from each command to that ticket's next log line sums to **38 h over 97 tickets** (median 11 min per ticket, p90 65 min). That is ~14 % of the 269 logged agent-hours. It is a rough proxy (an agent can log a line while a command still runs), so treat it as an estimate.
- *Checks fail for the wrong reason.* 111 QA play-check failures since 11-23 are mostly "bridge error" under load (02 cause 10), and the health file today still shows `HOST-FAULT stuck symptom "bridge-error"` (`~/.local/state/ogm/host-pipeline-health.last`).
- *The orchestrators themselves.* `ps` cumulative CPU: core daemon 12 h 12 min over 14.7 h up (83 % of a core), games daemon 17 h 34 min over 14.7 h (120 %). **2.0 cores, 17 % of the host**, to supervise a mean of 2.3 + 0.9 workers today. CLAUDE.md already notes "the daemon BEAM itself uses ~2 cores, Aiur #7468".
- *Wedges.* The orchestrator's file calls stall under this pressure (§2), which produces the watchdog lines, the RPC timeouts, and the restarts people then do by hand.

**The cap is half-applied.** The game-server rule says the games slice is capped at 10 GB / 800 % and the core daemon's scope at 10 GB / 600 %.

| cgroup | holds | cpu.max | weight | memory.max | memory peak |
|---|---|---|---|---|---|
| `ogm.slice/ogm-games.slice` | games daemon + workers | 800 % | 30 | 10 GB | 18 GB (before the cap) |
| `app.slice/ogm-auto-update.service` | **core daemon + its workers** (78 processes: 3 codex, 9 headless Chrome, esbuild) + stack services | **none** | **100** | **none** | **19 GB** |
| `ogm.slice/ogm-heavy.slice` | renders, intake | none | 20 | 12 GB | 12 GB (hit the cap, by design) |

The core daemon was last started by `auto-update.sh`'s restart, so it inherited that unit's cgroup. `aiur-ensure-up.sh` line 13 does apply the caps, but only on the path where it finds the daemon stopped. The games slice's quota is barely binding (18,415 of 1,629,566 periods throttled, 1.1 %): the load is not coming from the capped side.

## 5. Provider capacity (Codex, Claude)

- 11-23 22:00 → 11-25 16:28: Codex 100 %, Claude 86–98 % (42.5 h). Core at zero workers for 20 h with 14 tickets ready. Three review loops sat ~1,400 min (ops-root-causes F5).
- 11-21: Codex at 97 % of its weekly window went unnoticed until an unrelated agent read it.
- 11-24, 11-26: the Executor's own Claude login at 98 %; the 11-24 login switch cost 28 h of relayable picks (row 7).
- 11-28 17:11 → 11-29 03:02: usage-floor holds (core 9 episodes, games 7). Dispatch continued at 9.7/h and 6.2/h, so the fallback backend carried it: no measurable loss.
- `system.usage_ledger.degraded`: core 14.5 h, games 17.0 h on 11-27/28: the meter that should predict the above was itself degraded for a third of the window.
- Could not read current headroom: `GET /api/v1/usage` needs a token, and I did not read one.

Nothing forecasts the weekly window. The burn rate is known (the meter), the reset time is known, and the fleet size is the only control; today a person edits the cap after the wall is hit.

## 6. GitHub limits and outages

- Budget holds 11-27 → 11-29: 12,371 log lines with `reason: :shared_budget, resource: "core"`, in 873 distinct hold windows of about one minute; merged, **0.8 h** in 48 h. 223 on GraphQL. `status` now: `GITHUB HOLDS core=0/min graphql=0/min`. Not a constraint. It is log noise: 20.2 h of core's 5-minute buckets carry three or more hold lines.
- Earlier, from the docs only: actor budget at its ceiling 11-17 and 11-20, a leaked lease 11-23, the broker's SQLite file corrupt 11-26 (fleet-wide), transient holds eating retries 11-27. `system.github.budget_broker_degraded`: 4 episodes of 2–6 min.
- GitHub outages proper: none found in 11-20 → 11-29 (the Actions queue incident was 11-11). A 504 during a tracker write still releases a claim (CLAUDE.md `claim_released` rule); not counted here.
- `status` prints `GITHUB BUDGET daemon budget is host-local (coordination store unconfigured)`: the two daemons, the Executor scripts and every worker's `gh` share one login's 5,000/h without one ledger.

## 7. Lanes, timers and services

Current supervision (`systemctl --user show`):

| piece | runs as | Restart | watchdog | runtime cap | resource cap |
|---|---|---|---|---|---|
| core daemon (e110d74831) | a child of `ogm-auto-update.service` | none of its own | none | — | none (§4) |
| games daemon (940a3884be) | transient scope `ogm-games-1795928837.scope` | none | none | — | slice caps |
| `ogm-host-steps` | service | always (3 restarts) | `WatchdogUSec=0` | none | none |
| `ogm-auto-update` | service | always | 0 | none | none |
| `ogm-review-relay` | service since 11-28 (failed twice that day, 6 starts) | always | 0 | none | none |
| `ogm-drive-sync` | service | on-failure | 0 | none | none |
| `ogm-meta-pass`, `ogm-health-audit`, `ogm-review-snapshot` | timers | n/a | — | none | health audit sits in `ogm-heavy.slice` |
| mock broker | transient `systemd-run` unit | — | — | — | — |
| `automerge.sh`, `command-listener.sh`, Khala watch, the two Claude lanes | session shells and agents | none | none | — | — |

- **Who restarts a dead daemon?** `aiur-ensure-up.sh`, called from inside `auto-update.sh`'s loop (line 48). It counts "a beam process exists for this checkout" as up (line 8), so a wedged daemon is never restarted, and on 11-28 10:12 → 12:33Z it did not bring the stopped games daemon back while `auto-update.log` shows the loop busy with stack updates and bump merges at 10:39, 10:52, 11:22, 11:57 and 12:06.
- **Who notices a wedged daemon?** `og-dispatch-watchdog.sh`: games only, called from the `host-steps` loop (line 29), which can run for hours behind serial merges. Its log has 19 lines, all from 11-20. Core has no dispatch watchdog.
- **Failed units now:** `ogm-games-1795687111.scope` (an old games daemon scope), two render jobs for core #1282 (`ogm1282-r6-attacks`, `ogm1282-r6-walks`), and 19 Chromium scopes. Nothing reports them.
- **Health probe noise:** `auto-update.log` has 28 "service … DOWN after restart" episodes in ten days (api 25 lines, rooms 12, voice-host 8). Every one was followed by "services on <sha>" within a minute. The probe runs before the service finishes starting, so the one line that once meant a 5-hour API outage now fires on every slow start.
- **Lane deaths** (from ops-root-causes F4, not re-measured): relay agent ended or was killed on 11-20, 11-21, 11-24, 11-26, 11-27 (successor number reached s47); hourly-pass listener died 11-20, 11-21, 11-23 (8 passes missed) and 11-28 (20 h); a user interrupt killed 4 background agents on 11-24.
- **Hourly pass coverage:** pass files per day 11-20 → 11-29: 12, 4, 6, 14, 13, 21, 10, 17, 4, 17 = **118 of 240 hours (49 %)**. Since the timer (11-29 02:20Z) it has fired every hour (`meta-pass-trigger.log`), but it still types into a tmux session that has to be alive and idle.
- **The wake channel is full of noise.** `status`: `WAKES CURSOR 26023 PENDING 8403` (core) and `CURSOR 34027 PENDING 9376` (games). 62 % and 49 % are tracker-error wakes (02 §11). A real "daemon is stuck" wake has no chance of being read there.

## 8. The PC

Reasoned from docs only; I ran nothing there and did not read its logs.

- Hard-froze in Unreal renders twice on 11-26; offline 11-26 17:00 → 11-27 04:00 and most of 11-27; also 11-21 and 11-22. Recovery needs Wake-on-LAN and a disk unlock by hand.
- Its role changed 8 times in nine days (ops-root-causes F10).
- Tickets it owned were stranded when it went away: core #1050 (SDK verify gaps) and core #1110 (review card opens the agent chat), 206 h between them ([12-slow-tail.md](12-slow-tail.md) class B). Core #1361 (docs site) shows `foreign_owner pc:human-review` in `status` right now.
- A game guard kills our work whenever a game runs there. That is right for Kevin's PC, and it means the PC can never be the owner of anything that must finish.

So the PC is good at **stateless, retryable, CPU- or GPU-heavy jobs** and bad at **owning state**.

## 9. What moving work off the NUC buys

No per-job CPU accounting exists, so the shares below are estimates from what the logs do show.

| Move | Evidence it matters | What it buys | Risk |
|---|---|---|---|
| **Games CI and publish builds → hosted runners** (or the PC as a runner) | 65 CI sets started at median load 44; same suite 9.4 vs 27 min; `OG_CI_PARALLEL` drops to 1 above load 60; publish repeats install + build + test | CI at its quiet-host speed (~9 min instead of up to 27) and CI no longer slows every worker. Estimate: 5–15 min per games ticket, and one of the largest bursty loads off the orchestrator's host | Open-Games has hosted Actions off "for good" (CLAUDE.md); I could not find why. If it is cost on a private repo, the PC or a small rented runner does the same job |
| **Workers' heavy local gates → CI** (keep typecheck and the touched package's tests local; browser/e2e only in CI) | 470 browser/e2e + 1,594 test + 338 build commands in 48 h; 38 h of gate time; 137 "host load" messages | Estimate: 5–10 min per ticket, fewer false failures and reruns. Core's hosted CI is free and has no queue ([14-core-ci.md](14-core-ci.md)) | A worker finds a failure one CI round later |
| **Renders, Blender, pack intake → the PC only** | Load 110–129 on 11-28 from core workers' Blender; load 105 from one worker's software-rendered Chromium; three OOM kills in `ogm-heavy.slice` on 11-25 | Removes the worst spikes. The PC has the GPU; the NUC renders in software | The PC freezes and gets used for games: jobs must be leased and retried, never owned there |
| **Lower `target_cpu_pressure` from 80 to ~40, one shared envelope for both daemons** | §4 | Each turn, build and test runs faster; fewer wedges and timeouts. Costs peak concurrency the fleet did not use (core used 61 % of its configured slots) | Lower peak throughput on days when the queue really is deep |
| **Cut the orchestrators' own CPU** | 2.0 cores for ~3 workers | ~1.5 cores back (12 % of the host) and fewer watchdog stalls | aiur work |
| **A second always-on small host for the daemons and stack** (the orchestrators, API, relay), leaving the NUC for workers | The control plane wedges because it shares a saturated CPU with its own workers | Dispatch, status and the app's API stay responsive at any worker load | Cost and one more machine; do the first four rows first |

Order by value per effort: the pressure target and the cgroup fix are config edits; CI off-host is a workflow change; the orchestrator CPU and a second host are projects.

## 10. Proposals

### A. Supervision: every long-lived thing is a unit with a state-age alarm

1. **The two daemons become named systemd user services** (`ogm-aiur-core`, `ogm-aiur-games`) with `Restart=on-failure`, `Slice=ogm-games.slice` or a new `ogm-core.slice`, `MemoryMax`, `CPUQuota`, `CPUWeight` in the unit file, not applied by hand afterwards. An aiur swap becomes `systemctl --user restart`. This also fixes §4's missing cap for good. Layer: executor-host now; aiur should ship the unit (`aiur service install`).
2. **A dispatch-age watchdog outside the daemon**, a 2-minute timer, for both daemons: "seconds since the last `Dispatching issue to agent` while a dispatchable candidate exists" and "seconds since the daemon last answered `status`". Over 10 min: restart once with `--keep-agents`; a second trip within an hour raises RED. This replaces `og-dispatch-watchdog.sh` (games only, inside another loop) and the beam-exists test in `aiur-ensure-up.sh`. It would have cut row 15 from 252 min to ~12 and row 14 from 71 to ~12.
3. **Heartbeats and `WatchdogSec` for every loop**: `host-steps`, `auto-update`, the relay, drive-sync each touch `~/.local/state/ogm/heartbeat/<name>` per loop turn; a 5-minute timer alarms on any heartbeat older than its budget (ops-root-causes Tier 1 item 8; this note supplies the numbers: budget 10 min for host-steps, 20 for auto-update, 2 for the relay). Add `RuntimeMaxSec` to the timers' services so a hung audit cannot block the next.
4. **`automerge.sh`, the mock broker and the command listener as units** (the first is already Tier 1 item 4).
5. **Clear dead scopes and failed transient units** from a timer and count them in the health signal.
6. **Fix the DOWN probe**: wait for the port (up to 60 s) before logging DOWN, so the line means what it meant on 11-09.

### B. Restart discipline

7. **Batch aiur upgrades into windows** (at most two a day, never while a P0 worker is mid-turn), and gate each swap on a canary boot: the new release must reach "endpoint ready" and make one dispatch decision against a scratch instance before either live daemon is touched. 13 crashes on 11-28 came from one undefined function a canary boot would have caught. Layer: aiur (release) + executor-host (window).
8. **Boot time budget**: the daemon logs its boot phases; alarm when boot → ready exceeds 120 s (9 of 16 core boots took over 4 min, one 21 min). Layer: aiur (#8264, #8270 are the open fixes).
9. **Stagger the two daemons** so both are never booting at once (they were restarted 3–10 min apart on every swap).

### C. Alerts that mean what they say

10. **`cycle_stalled` must clear on the next successful dispatch and on restart**, and the alert should carry "seconds since last dispatch". Today it stayed open 9 h through 69 dispatches. Layer: aiur.
11. **Drop or rate-limit `error-observed_tracker_error` wakes** (half of 17,800) and make the wake cursor mandatory, so `PENDING` is a real backlog. Layer: aiur.
12. **Quiet the budget-hold logging** to one line per minute per resource (12,371 lines for 0.8 h of holds). Layer: aiur.

### D. Capacity planning

13. **One host budget, owned in one place.** A small file (`~/.config/ogm/host-budget.env`) states threads and memory per consumer: game server, orchestrators, stack, CI, core workers, games workers, heavy jobs. Slices are generated from it. The two daemons read one shared envelope (aiur: a host-level capacity store, the same gap as the "coordination store unconfigured" GitHub budget). Target: CPU pressure ≤ 40 % at steady state.
14. **Provider forecast.** Every 15 min compute, from the usage meter, "hours until the weekly window is exhausted at the current burn" against "hours until reset". When exhaustion comes first: lower the cap smoothly and move new dispatches to the fallback backend, days ahead, and tell Kevin once with the date. Alarm separately when the meter itself is degraded for over 30 min (it was, for 14.5 and 17 h). Layer: aiur.
15. **Per-job CPU accounting**: run CI, publishes, stack builds and each worker under its own transient scope so `CPUUsageNSec` per job type can be read. Without it the table in §9 stays an estimate.
16. **Record load and pressure every minute** to `~/.local/state/ogm/host-metrics.ndjson` (load, CPU/memory/IO pressure, swap, active workers per daemon). There is no time series today; this audit had to rebuild one from CI log lines.

### E. One health signal

A single file and endpoint, `~/.local/state/ogm/health.json`, rebuilt every minute by a timer that needs no session, with one top-level word and the ages behind it:

| check | GREEN | AMBER | RED |
|---|---|---|---|
| each daemon: age of last dispatch decision while candidates exist | < 5 min | 5–10 | > 10 |
| each daemon: `status` answers | < 10 s | 10–60 s | no answer twice |
| each lane heartbeat (host-steps, auto-update, relay, drive-sync, meta pass) | within budget | 1–2× | > 2× |
| time since last merge with green PRs waiting | < 30 min | 30–60 | > 60 |
| each live game: published sha vs main; last passing play check | same; < 2 h | behind < 1 h | behind > 1 h or check failing twice |
| time since the last review card with rounds waiting | < 1 h | 1–2 h | > 2 h |
| host: CPU pressure 5-min; swap used; `/tmp` free; game server pressure | < 50 %; < 50 %; > 4 GB; < 5 % | < 80 % | above |
| providers: forecast (D14); GitHub remaining | > 24 h headroom | 6–24 h | < 6 h |
| running sha vs main for aiur, stack, core pin | same | behind < 60 min | behind longer |

- The overall word is the worst row. RED for 10 minutes sends one push to Kevin's phone and one line to the Executor inbox; the same incident is not re-sent until it clears.
- A second, smaller timer checks that `health.json` itself is under 3 minutes old (dead-man's switch).
- Every row above is computable today from logs this audit read; none needs a model.
- Layer: core (`ops/`), reading aiur's status JSON. Longer term the daemon rows belong in aiur's own `/health`.

## 11. Findings, with savings

| # | Finding | Measured | Fix | Layer | Saving (estimate) |
|---|---|---|---|---|---|
| 1 | Host kept at 80 % CPU pressure by config | busy 69 %, pressure 37.6 % of 30 days; CI-start load median 44; 137 load-blamed worker messages in 48 h | target 40 %, one shared envelope, heavy gates to CI | executor-host config now; aiur for the shared envelope | 10–25 min per ticket in work + CI; fewer wedges |
| 2 | Core fleet outside the game-server cap | cgroup `ogm-auto-update.service`: no quota, no memory cap, peak 19 GB | daemons as capped units | executor-host | protection, not time: removes a host-freeze risk |
| 3 | Orchestrators burn 2 cores | 83 % + 120 % of a core over 14.7 h | move file IO out of the orchestrator loop; cache status summaries | aiur | ~1.5 cores (12 % of host) |
| 4 | Restart storm | 33 restarts / 48 h; 9.3 h no dispatch; 38 workers dropped (upper bound) | upgrade windows, canary boot, stagger | aiur + executor-host | ~8 h of dispatch per storm; in a normal week ~5 h (12 swaps × 2 daemons × ~15 min → 2 a day) |
| 5 | Daemon stop with no restart | 141 min down, 4.2 h at zero workers | systemd service + dispatch-age watchdog | executor-host, then aiur | ~4 fleet-h per event |
| 6 | Up but not dispatching | core 71 min, games 64 min, no alert | same watchdog | executor-host | ~1 fleet-h per event |
| 7 | False stall alert | 9.0 h open through 69 dispatches | clear on dispatch/restart | aiur | trust in the alert; removes hand restarts made on its word |
| 8 | Slow boots | up to 21 min to ready; 9 of 16 over 4 min | boot budget alarm; aiur #8264/#8270 | aiur | 5–20 min per restart |
| 9 | Provider quota wall | 42.5 h; core zero 20 h; 520 slot-h cut | forecast + early fallback | aiur | ~20 fleet-h per event, about one event per two weeks |
| 10 | No time series, no single signal | hourly pass 49 % coverage; 17,779 unread wakes | host metrics + `health.json` + dead-man | core | detection from hours to ≤ 10 min for rows 14–16 of §1 |
| 11 | DOWN probe cries wolf | 28 episodes, all < 1 min | wait for port | executor-host | noise |
| 12 | PC as ticket owner | 206 h stranded on two tickets; offline 11 h + a day | PC = leased runner for renders/CI only | executor-host + aiur | removes the class |
| 13 | GitHub budget is fine | 0.8 h of holds in 48 h | only quiet the logging | aiur | none; do not spend effort here |

## 12. Gaps

- **No daemon logs before 11-27 19:28Z** on disk (02 had one earlier run dir cached; it has since rotated). Rows 1–12 of the timeline rest on the hourly logs, which exist for only 49 % of the hours.
- **No load or pressure time series.** Load history is 65 CI-set samples, 45 QA lines and 37 notes. I could not correlate one ticket's turn time with load.
- **No per-job CPU accounting.** How much of the host goes to CI, publishes, stack builds, workers' gates and Chromium is not measurable; §9's savings are estimates.
- **"Not back within 90 min" overstates workers killed by restarts**: it includes workers that finished. I did not read each ticket's rollout to split them.
- **Local-gate time (38 h)** uses "next log line for the ticket" as the end of a command; background commands make it too short, interleaved agent text makes it too short as well. Direction is right, size is rough.
- **Core in-progress on 11-29**: labels say 29 h, the log says 46 ticket-hours. The log counts any `(#n)` command line, including non-worker ones, and the label cache ends at 18:00Z. I did not reconcile them.
- **The 12 core zero-worker hours on 11-21** are unexplained here; the PC took core tickets that week, so it may be by design.
- **Provider headroom now**: not read (the usage endpoint needs a token).
- **The PC**: nothing measured; its CPU model, uptime and logs are unknown to this note.
- **Why Open-Games has hosted Actions off**: not found.
- **My own footprint**: the live snapshot was taken with 18 research agents on the host, and my log scan took over 10 minutes at nice 19, which is itself what a CPU-bound host looks like.

## Verification

Adversarial re-check, 2026-11-29 20:00–20:30Z, read-only. Re-derived from `/proc`, cgroup files, `~/.aiur/logs/*/log/{aiur.log,boot.out.log,alerts.ndjson}`, `executor/auto-update.{sh,log}`, the aiur source of the running release (`~/.aiur/ogm-release-src`, sha 191c6493d) and 15 `gh issue view` calls. The host still carried this audit's research agents (load 40–50), so live samples are inflated; month counters and logs are not.

| # | Finding | Verdict | What the raw data says |
|---|---|---|---|
| 1 | Host held at 80 % CPU pressure by config | **corrected** | Counters hold: busy 68.9 %, pressure "some" 37.6 % of 30.6 days; i7-10710U 6c/12t; CI-set load n=66, median 43.8, p75 56, max 106.6, 76 % ≥ 24, 42 % ≥ 48; stack updates n=132, median 7.5, p90 23.7, max 48.8 min; 137 messages on 35 tickets; config lines and quotes exist as cited. Three corrections below. |
| 2 | Core fleet outside the game-server cap | **confirmed** | Core beam 2403189 is in `app.slice/ogm-auto-update.service`: `cpu.max=max`, weight 100, `memory.max=max`, peak now 20.7 GB (56 processes at my sample). Games slice 800 % / 10 GB, 18,460 of 1,643,150 periods throttled (1.1 %). The cap line in `aiur-ensure-up.sh` is line 12, not 13. |
| 3 | Orchestrators burn 2 cores | **confirmed**, cause unverifiable | Core 12 h 31 min CPU over 15.1 h (83 %), games 18 h 04 min over 15.1 h (120 %). Watchdog lines 455 / 112 and stack tallies match `scan.json`. Not profiled. Today's core figure includes hook events from this audit's own agents (the core log carries `ExecutorHookController.create` lines with their tool output; 101 MB of log today). aiur #7468 is a closed ticket about orphan-claim sweeps and RPC timeouts, not a CPU ticket. |
| 4 | Restart storm stopped dispatch 9.3 h | **corrected** | Gaps reproduce exactly (core 13 gaps, 222 min; games 10 gaps, 339 min). But 3.7 h of the 9.3 h is findings 5 and 6 counted again, and the rest is an upper bound. See below. |
| 5 | Games daemon stopped 141 min, nothing restarted it | **corrected** | It was not a clean stop. It was a boot crash loop on a corrupt store. See below. |
| 6 | Up but not dispatching for a whole run | **corrected** | Zero dispatches confirmed (grep count 0 in both runs). Root cause is now established: every authorization decision was `deny`. See below. |
| 7 | Stall alert stays open while dispatching | **corrected** | The two long episodes hold (73 and 75 dispatches inside them). The stated cause is half wrong. See below. |
| 8 | Slow boots | **confirmed**, one citation wrong | 16 core boots reached ready, 46–1,258 s, 9 over 4 min. aiur #8270 is not open: it is a merged PR ("Bound events channel join backlog", merged 11-29 02:01Z) and is in the running release. aiur #8264 (boot hangs when the build-queue server blocks on a GitHub read) is open. Boot → ready is not the dispatch wait: boot → first dispatch was 1.7–19.3 min, median 2.5 min (core), 2.8–24.7, median 4.8 (games). |
| 9 | Provider quota wall | **confirmed** | Core zero in-progress hours from the label cache: 4 on 11-24, 16 on 11-25 (and 11 on 11-21). 20 core tickets sat in todo/rework at 11-25 06:00Z (claimed 14). Config backups now 66 and 65. The 42.5 h and the 520 slot-h rest on docs and cap files I did not re-derive. |
| 10 | No time series, no single health signal | **corrected** | Pass files per day sum to 117 (11-23 has 13). An hourly health audit already exists: `scripts/meta/host-pipeline-health.sh` on `ogm-health-audit.timer` since 11-28. It has no line about a daemon, dispatch age, load or pressure (grep for dispatch/beam/aiur-main/pressure: 0 hits), so the gap is those rows and the one-minute cadence, not the whole signal. Failed units now: 29 Chromium scopes (claimed 19), plus two Unity units the note did not list. |
| 11 | PC strands work | **refuted as stated** | The 206 h on core #1050 (SDK verify gaps) and core #1110 (review card opens agent chat) were not caused by PC freezes. Per `12-slow-tail.md` class B both hit the silent 80-dispatch lifetime latch on 11-20 and 11-21, the PC lane was stood down 11-23, and the PC outages cited are 11-26/27. #1050 was already fixed on main, and #1110 spent 33 h of its time in human review. The fix that removes this wait is "the latch alerts" and "stopping a daemon lists tickets only it can claim". "PC as leased runner only" also reverses Kevin's 11-28 decision that the PC runs core workers; it is his call. Core #1361 (docs site) does show `foreign_owner` now. |
| 12 | GitHub budget is not a constraint | **confirmed**, number approximate | 13,324 "core" and 255 "graphql" hold lines now. Merging each line's own timestamp → `reset_at` over the 4,619 lines I could parse gives 1,812 windows, 1.24 h, median hold 1 s, max 84 s. So "873 holds of a minute, 0.8 h" does not reproduce, but the order of magnitude and the conclusion do. |

### Corrections in detail

**Finding 1 (host pressure).**
- "Held at 80 %" overstates it. The measured month average is 37.6 %. The config permits up to 80 %; the envelope rarely binds: `aiur_perf envelope_hold` appears about 10 times in today's 15 h core run and 3 times in the games run, and `status` shows `AGENTS 1/7 (binding: awaiting dispatch)`. Pressure is demand-driven, and much of the demand is outside the two fleets.
- Coarse per-consumer CPU accounting does exist (the note says none does): cgroup `cpu.stat usage_usec`. Since boot, of 21.6 M CPU-seconds: `app-org.gnome.Terminal.slice` 70.2 % (one terminal scope from 10-29 holds 3,653 CPU-hours, 61 % of everything; it is where the tmux sessions, the Executor and, before the slices existed, the daemons and workers ran, so it cannot be split after the fact), `ogm-games.slice` 16.5 %, `ogm-auto-update.service` 3.9 %, `ogm-heavy.slice` 1.1 %, `system.slice` (game server and system) 3.0 %. A 30 s live sample at 20:20Z: 11.7 of 12 threads busy; the Executor's Claude session scope 4.7 cores (this audit), `ogm-auto-update.service` 3.0, games slice 2.8, desktop Firefox/Chromium 0.7, system 0.2.
- The 27-minute CI sample is the audit's own load. Bump PR #1190's CI ran about 19:15–19:45Z on 11-29 with 18 research agents on the host; bump PR #1179's 9.4 min ran at 13:42Z. It still shows load triples CI time, but not that the fleet did it.
- The fix trades waste for wait. Both daemons gate on the same whole-host PSI `some avg60` (`pressure_admission.ex` lines 9–28; no cgroup quota is visible to either, so both fall back to the host sample). With a target of 40 on a host that averages 37.6 %, the envelope would be at or over target about half the time, and it would shrink the fleet whenever CI, a stack build, an aiur build or an Executor lane is busy. Per-turn speed would rise and dispatch wait would rise with it; the net is not measurable from the data. The config comment carries two standing instructions from Kevin (11-01 "ramp as fast as is safe", 11-26 "maximize agent count"), so this is a decision for him, not a silent config edit. The load gates (`target_load_average 8`, `max 10` per scheduler = load 96 / 120) are only used when PSI is unreadable; no change needed there.
- Saving of 10–25 min per ticket: **unverifiable**. No per-ticket time was correlated with load.

**Finding 4 (restart storm).**
- Core's 222 min includes the 74.4 min bad-release run (finding 6). Games' 339 min includes 155.9 min (finding 5) and 68.5 min (finding 6). Restart-only time is 148 min (core, 12 restarts) + 114 min (games, 8 restarts) = **4.4 h, not 9.3 h**, about 13 min per restart.
- Even that is an upper bound. In normal running, 53 % (core) and 72 % (games) of 5-minute buckets have no dispatch, and a no-dispatch streak is 15–20 min at p75 and 35 min at p90 with no restart at all. A 12–17 min gap after a restart is inside normal spacing. Workers kept with `--keep-agents` go on working through it. The measured cost is boot → first dispatch (median 2.5 min core, 4.8 min games) plus down time, for tickets that needed a dispatch in that window.
- Part of the fix is already built: `auto-update.sh` lines 23–27 (dated 11-29) swap only a build whose sha is in `executor/.aiur-safe` after a soak on the PC, and rebuild at most every 6 h. The storm predates it. What is still missing is a check that the new build makes a real dispatch (an `allow` and a `Dispatching issue` line), not only that it boots: release 87a229816 booted and answered.

**Finding 5 (games daemon down).**
- `20261128T093940Z-1785398/log/boot.out.log` and `aiur.log` lines 8472–8898: the daemon restarted at 10:04:08Z and failed five boots in a row (10:04, 10:06, 10:07, 10:09, 10:10) with `failed to start child: Aiur.ExecutorWakeInbox, :invalid_executor_wake_pending_store`, then gave up at 10:11:59Z. The three boots at 12:16, 12:30 and 12:31 died on the same error. The fourth at 12:33 came up.
- Root cause: a corrupt Executor wake pending store (the same store that holds 9,376 unread wakes) made the daemon unbootable. I found no aiur ticket for this error (one search; not exhaustive).
- `Restart=on-failure` would not have removed this wait: the unit would have crash-looped for the same 141 min. What would: an alarm on "daemon not answering for 5 min" (detection was the whole 124 min), and aiur treating a bad wake store as recoverable (move it aside, boot, alert).
- `aiur-ensure-up.sh` is not called "inside auto-update's loop". Line 48 is inside `swap_aiur()`, so it runs only after an aiur release swap. Between swaps nothing checks that either daemon is up. That makes the gap wider than the note says.
- Dispatch was actually down from 10:04Z, not 10:12Z (about 149 min to the 12:33 boot).

**Finding 6 (zero-dispatch runs).** In core run `20261128T082641Z` all 1,071 `GitHub dispatch authorization decision` lines are `decision=deny`; in games run `20261128T083459Z` all 1,328 are deny; the run before (`…011659Z`) logs `allow`. The swapped-out release is kept on disk as `~/.aiur/ogm-release-87a-authbug`. Root cause: release 87a229816 denied every dispatch. A watchdog that restarts the daemon would have restarted the same bad build; only the rollback at 09:38Z fixed it. The fix is a post-swap check for one real dispatch with automatic rollback to `ogm-release-prev`, and the alarm. These 71 + 64 min are already inside finding 4's total.

**Finding 7 (stall alert).** The alert does clear on the next completed cycle: `dispatch_cycle_liveness.ex` `complete/1` calls `resolve_stall`, and 109 of 116 raises in the 48 h were resolved in the same run. The long "open" episodes are the 7 raises that fell just before a restart: the flag is in memory, the new process never emits the resolve (core run `…011659Z`, 01:17–08:26Z, has no `cycle_stalled` event at all). So the fix is only "resolve open stall alerts at boot". The framing "the alarm is wrong" also hides a real signal: 75 resolved stalls on core and 34 on games, each a dispatch cycle that ran over 120 s, lasting 96 and 40 min past the alert in total (max 4.5 min each). Counting the 2 min before each alert, dispatch cycles spent about 4.1 h (core) and 1.7 h (games) of the 48 h in over-long cycles.

### Waits and waste this lens missed

1. **aiur is compiled from scratch on the NUC.** `executor/aiur-release-build.sh` runs `mix compile --force` and `mix release`; there are 61 build logs, 5 on 11-27 and 7 on 11-28. Six recent builds took 7, 21, 13, 69, 11 and 34 min (log start to file mtime); the script's own comment says a build "loads the host for ~1.5 h". On the CPU-bound host this is a large bursty load during the storm. Build on the PC or take the release artifact from aiur's CI.
2. **Corrupt wake store makes a daemon unbootable** (finding 5): 8 failed boots, 2.5 h, no ticket found.
3. **Real over-long dispatch cycles**: 109 cycles over 120 s in 48 h (above). Every ready ticket waits out that cycle.
4. **A bad release can pass "it boots"** (finding 6): the gate needs one real dispatch.
5. **Nothing checks the daemons between swaps** (finding 5): no periodic liveness path exists at all.
6. **The Executor's own sessions and browsers are uncapped CPU consumers.** The terminal slice has `cpu.max=max`, weight 100, and holds 70 % of the month's CPU. A desktop Firefox with claude.ai artifact tabs, a Chromium, Xvfb and x11vnc sit in it and used 0.7 core in the live sample. Research and lane agents launched from the session compete with workers at equal weight; this audit took 4.7 cores.
7. **Stack rebuilds**: 132 in ten days at median 7.5 min is about 16 h of build load, and each restarts the prod API. The note counts them as a symptom of load, not as a load to batch.

### Could not check

- The 38 h local-gate proxy, the 38 "workers not back in 90 min", the 520 slot-h and the 42.5 h quota window (not re-derived).
- Anything about the PC.
- Whether any hand restart was made because of the stale stall alert.
- Per-ticket minutes saved for any fix here: no ticket's stage times were correlated with load or restarts.
