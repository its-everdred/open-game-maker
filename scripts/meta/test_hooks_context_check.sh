#!/usr/bin/env bash
# Tests for hooks-context-check.sh (core #2224). The live hooks are host files outside any repo's main, so this test
# also checks the real ones on this host: it fails the moment a live before_run drops the gm context injection.
set -u
here=$(cd "$(dirname "$0")" && pwd); check="$here/hooks-context-check.sh"; t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
fail=0; expect() { if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "FAIL $1: got [$2] want [$3]"; fail=1; fi; }
line='  timeout 120 node_modules/.bin/gm context "$ticket" --limit 5 --inject .claude/skills >&2 || true'

printf 'after_create: |\n  true\nbefore_run: |\n  true\n%s\nbefore_remove: |\n  true\n' "$line" > "$t/good"
expect "a before_run with the call passes" "$("$check" "$t/good")" ""

printf 'after_create: |\n  true\nbefore_run: |\n  true\nbefore_remove: |\n  true\n' > "$t/dropped"
expect "a before_run without the call is flagged" "$("$check" "$t/dropped" | cut -d' ' -f1)" "HOOK-NO-CONTEXT"

# The call only counts inside before_run: after_create runs once, before later skill copies overwrite gm-core.
printf 'after_create: |\n%s\nbefore_run: |\n  true\n' "$line" > "$t/wrong-key"
expect "the call under after_create does not count" "$("$check" "$t/wrong-key" | cut -d' ' -f1)" "HOOK-NO-CONTEXT"

printf 'before_run: |\n  # %s\n' "$line" > "$t/commented"
expect "a commented-out call does not count" "$("$check" "$t/commented" | cut -d' ' -f1)" "HOOK-NO-CONTEXT"

expect "a missing hook file is flagged" "$("$check" "$t/none" | cut -d' ' -f1)" "HOOK-NO-CONTEXT"

if [ -d "$HOME/games/open-games/.aiur" ] && [ -d "$HOME/games/open-game-maker-2000/.aiur" ]; then
  expect "the live core and Open-Games hooks inject the block" "$("$check")" ""
fi
exit $fail
