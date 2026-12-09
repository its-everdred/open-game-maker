#!/usr/bin/env bash
# Every live aiur before_run hook must refresh the "Build on this approved work" block (core #2224): without the
# `gm context <ticket> --inject .claude/skills` line, workers see only the sentence promising the block, never the
# block, and rebuild approved work (duplicate-work spike, 2026-12-06: 0 of ~80 workspaces had it).
# Prints one HOOK-NO-CONTEXT line per hook file whose before_run lacks the call; silent when all have it.
# Usage: hooks-context-check.sh [hook file...]   (default: the core and Open-Games live hooks on this host)
[ $# -gt 0 ] || set -- "$HOME/games/open-game-maker-2000/.aiur/hooks" "$HOME/games/open-games/.aiur/hooks"
for f in "$@"; do
  if [ ! -f "$f" ]; then echo "HOOK-NO-CONTEXT $f: no hook file"; continue; fi
  awk '/^before_run:/{p=1; next} /^[a-z_]+:/{p=0} p' "$f" | grep -v '^[[:space:]]*#' | grep -qE 'gm context [^#]*--inject \.claude/skills' ||
    echo "HOOK-NO-CONTEXT $f: before_run lacks 'gm context \"\$ticket\" --inject .claude/skills' (core #2224; restore it from the hook's .bak)"
done
exit 0
