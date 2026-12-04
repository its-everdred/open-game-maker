# Ops lane (core + games), cycle 25 (05:41Z–)

Restarted after Kevin's interrupt stopped the c23/c24 lanes. One lane now covers both repos.

## Open items picked up
- **core #1930:** closed, done (pc:done). Nothing owed.
- **core #1940 (publish wall time):** not closed. Its done-when [B2] (a five-pin bump publishes all five in under 90 min) is unmet: the only bump since 12-03 18:00Z took 149 min (start to last publish) and ran before #1957 was live. No bump has run since 01:30Z. Since #1957, standalone publishes take 19 min (Blobs) and 25 min (RestoreBound). Commented the plan on the ticket: rerun `core-bump-metrics.py` after the next bump.
- **core #1955, #1965, #1914:** in progress with live workers. #1914 is rebasing.
- **core #1970 (integer pixel scale):** dispatched 05:50Z. Two `queue add 1970 --queue kevin-order` calls returned "outcome unknown": the core daemon's snapshot projection keeps timing out (STALE FLEET VIEW). Retry next check.
- **og #1404 / #1405 (Kevin's RestoreBound phone findings):** added at the top of the games kevin-order queue (`--at 0`). They are running (#1404) or in rework (#1405).
- **og #1157 (Blobs Back stills):** closed, done (c24 took the stills).
- **core #1734 (Humble audio intake), host steps:**
  - Ran `install-nocturnal-1734.py` in ogm-heavy.slice (`ogm-intake-1734-nocturnal-c25`). I read it first: it uses a no-replace rename and deletes nothing. Exit 0, 42 cards, 986 MB peak. The pack is installed at `assets-local/packs/humble-audio-nocturnal-vibes-…`.
  - The c23 card pass is still running on Battle Inventory.
  - The 16-bit and Combat Loops music DSP runs are chained to start after the card pass, one at a time (scratchpad `chain-1734-dsp.sh`).
  - The catalog rebuild runs through catalog-on-ask once the worker asks.
- **core PR #1968 (single-text-field preference):** it was red for two reasons.
  - Its body had no `Refs`/`Closes` line and no Related work section.
  - The entry sat only in the CLI's packaged snapshot (`bundled preferences are stale`).
  - Fix: moved the entry to `preferences/` and ran `gm prefs sync` (the stack's built CLI, linked into the worktree only for that run). That regenerated the gm-core section, the prompt template and the fixture. Pushed. The body now has `Refs #1395` and a Related work section; edited through the REST API, because `gh pr edit` fails on the classic-Projects deprecation.

## Incident (mine, fixed in a minute)
- A chained `cd <worktree>; git merge origin/main` ran in the core checkout after `git worktree add` failed (the branch was already checked out in `~/.cache/ogm-pref-wt`). That started a conflicting merge of main into `research`.
- `git merge --abort` restored it at once. The local modifications (.aiur/config, prompt, hooks, docs) are the same as before.
- Rule for me: use `git -C <abs path>` and `set -e`, never `cd X; git …` with `;`.
- **The abort did not undo everything (found 06:55Z, when the web deploy failed).**
  - Six paths are directories on `research` and symlinks on main: `scripts/audio`, `scripts/drive-sync`, `scripts/maps`, and `.claude/skills/gm-{asset-variants,assets,design-loop}`. The merge replaced them, and that deleted their *ignored* contents. The abort restored only the tracked files.
  - Lost: `scripts/audio/.venv`. Effect: the 06:54Z web deploy failed with `required host-local directory is missing: …/scripts/audio/.venv` (the stack's `scripts/py/audio/.venv` links to it).
  - Lost: `scripts/drive-sync/.venv`. Effect: ogm-drive-sync crashed on a missing CA bundle.
  - Config and keys live in `~/.config/ogm` and were not touched.
  - Fixed: rebuilt drive-sync's venv from its pinned requirements and restarted the service; it is watching again at 06:56Z. Rebuilding the audio venv from `requirements.txt` (CPU torch index) in ogm-heavy.slice as `ogm-audio-venv-c25`.
  - No web deploy can go out 07:00–13:00Z (quiet hours), so the deploy loses no time if the venv is back by 13:00Z.

## Loop log
- 05:57Z: load 79–82, Zomboid active. Core 4/5 and games 4/6, both awaiting dispatch. Ledger: no STUCK lines. No qa-game-play failures today. og-batch 055244Z merged #1409 and is publishing RestoreBound. Stack is healthy.
- 06:11Z: load 68–77. Core 5/5, games 4/6. The ledger shows three KEVIN-WAIT lines, all already carded (relay c14 05:47Z), and one STUCK line, og#1259.
  - **og#1259 closed:** all six PRs are merged, and Kevin's 05:00Z note says the torches work on prod (his "remove" was about the stale card).
  - **#1782:** blocker #1890 closed (#1969 merged 05:46Z), but the game-health matrix is still red: 30 P0 lines from 05:00 to 06:15Z, Blobs and Goblin Cellar, both roles. I grouped them on the ticket and moved it human-review → todo, then `--todo`.
  - The first `queue add 1970` had in fact landed: it is at kevin-order position 13.
  - monday-status refreshed at 06:22Z: 29/47 core live. Commit be81b0463.
- 06:35Z, the coordinator's ERROR-PILE asks:
  - **#1955 (WebKit resume starvation, Monday) was in error at the no-op limit.**
    - Cause: the worker was waiting for a "normally loaded host", which the NUC won't be before Monday.
    - Its own isolation data points at the games section: alone it gave 13 frames in 3 s, against 59–166 for each other section.
    - Requeued (error → todo, `--todo`) with three exact asks: bisect the games section and fix it if it is app-side; add a blank-page rAF control to `gm qa resume-check` so host starvation reports `inconclusive` (never a pass, never a product failure), keeping the 1-s threshold; and, if still needed, a self-contained probe under `assets-local/research/1955/` that the Executor runs on the PC.
  - **#1636 (iPhone game sound) closed as done.**
    - Kevin picked Works on his iPhone at 12-03 14:23Z, and the worker confirmed the fixes are on main.
    - The ticket stayed open in `agent:error` (with a retired `priority:0`) for 16 h after its verified no-change "done" turn.
    - Root cause: aiur did not close or relabel a ticket whose done turn made no change. Owner: PC-Aiur (report via the coordinator).
- 06:30–06:40Z: load 65–68. PR #1968 is merged (ship-on-green).
  - Core is at 5/5. #1450 shows STUCK in todo for 140 min (`optimistic_ref_unavailable`), but it is only waiting for a slot: kevin-order position 4, behind five running workers.
  - The games dispatch cycle has been stalled since 06:28Z (poll stale), with the fleet at 1–2/6. **No restart:** nothing dispatchable is waiting. og#1401 is blocked by core #1964, og#1358 by a dependency, and og#36 is parked. Every other games ticket is in human-review on a Kevin card, or running (#1404, #1406). A keep-agents restart (15–20 min) would cost more than this stall.
- 06:51Z: load 69–80. Core 5/5 and games 5/6. The games stall cleared by itself (no restart). aiur build bf97e74b7 has been pending a SAFE swap since 05:49Z, so no daemon restarts.
  - **og#1401 (STUCK in todo for 213 min):** its blocker, core #1964, closed when PR #1972 merged at 06:49Z. Requested a core bump (`core-bump-request.sh 1401`, target main) and commented. The bump also gives #1940 its [B2] measurement.
  - **#1734:** the card pass finished at 06:45Z (success). The 16-bit DSP is running, and Combat Loops follows it.
  - **Web deploy failed at 06:54Z:** the audio venv is missing (see Incident). Services are on 22cd80bf2.
- 07:07Z: `scripts/audio/.venv` rebuilt (`ogm-audio-venv-c25`, exit 0, 10 min, 1.6 GB peak). torch 2.14.1+cpu, essentia, librosa, pymusiclooper, transformers and PIL all import, and the stack's link resolves again. The deferred web deploy should go out after quiet hours (13:00Z); check its log then.
- 07:10Z: #1734's host steps are all done. 16-bit DSP: 20/20, 0 errors (06:58Z). Combat Loops DSP: 30/30, 0 errors (07:08Z). Told the worker the next steps (validate, stage installs, catalog-rebuild line) and moved it human-review → todo, then `--todo`.
- 07:15Z: load 58–67. Core 5/5, games 3/6.
  - **#1940** was requeued by unstick rule 3 at 06:59Z ("post your review round") and took a core slot. #1450, at Monday position 4, sat 181 min waiting for a slot meanwhile.
  - Cause: unstick skips only tickets with a relay-card comment, and this ticket owes no round; only the Executor's [B2] measurement is left.
  - Action: `pause 1940` (the RPC timed out) plus the labels `agent:paused` and `hold:executor-measure` (new label; I lift it after measuring). Commented.
  - Owner for the rule gap: unstick should also skip a ticket whose newest Executor comment says it waits on an Executor host step. Not fixed this cycle; noted for the coordinator.
- 07:29Z: load 59–65. Core 5/5 and games 3/6.
  - #1940's slot went to the new #1974 (Play gate on WebKit at iPhone size, priority 1), not to #1450. Both are priority 1, and #1450 has had no-op turns before (its settlement gap is an aiur fence). It stays STUCK at 200 min, waiting for a slot: the cap stays at 5 by instruction, and load is fine.
  - Games is publishing Blobs after batch 070250Z. RestoreBound has published three times this cycle, all exit 0.
  - The core bump request is pending. auto-update reaches `bump_open_games` after the current services update (bd3aa15dd).
- 07:46Z: load 66. Core 5/5 and games 3/6.
  - The core bump to bd3aa15dd (requested for og#1401) is building: `bump-core.sh` started at ~07:33Z.
  - Services are on bd3aa15dd. Web is deferred (quiet hours).
  - Blobs published (exit 0).
  - #1450 is still waiting for a slot (216 min).
