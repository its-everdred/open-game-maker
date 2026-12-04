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

## Loop log
- 05:57Z: load 79–82, Zomboid active. Core 4/5 and games 4/6, both awaiting dispatch. Ledger: no STUCK lines. No qa-game-play failures today. og-batch 055244Z merged #1409 and is publishing RestoreBound. Stack is healthy.
