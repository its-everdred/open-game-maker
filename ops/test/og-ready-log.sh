#!/usr/bin/env bash
# core #2076: og-ready-log.sh writes the ready / batch-start log, and core-bump-metrics.py reads it as [B5].
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/og-ready-log.XXXXXX")
trap 'rm -rf "$tmp"' EXIT
export OG_READY_LOG=$tmp/og-ready.log
log() { "$root/ops/patches/og-ready-log.sh" "$@"; }
fail() { echo "og-ready-log: $*" >&2; cat "$OG_READY_LOG" >&2 || true; exit 1; }

log ready 101 0123abc
log ready 101 0123abc
log ready 102 4567def
log ready 1010 0123abc
log batch-start 20261208T103000Z 101 102
log ready 101 89abcde
[ "$(grep -c ' ready 101 0123abc$' "$OG_READY_LOG")" = 1 ] || fail 'repeat ready for the same head was logged twice'
[ "$(grep -c ' ready ' "$OG_READY_LOG")" = 4 ] || fail 'expected four distinct ready lines'
grep -Eq '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}Z batch-start 20261208T103000Z 101 102$' "$OG_READY_LOG" || fail 'batch-start line'
for bad in 'ready 101' 'ready x1 0123abc' 'ready 101 nothex!' 'batch-start id' 'batch-start id 1x' 'bogus'; do
  # shellcheck disable=SC2086
  if log $bad 2>/dev/null; then fail "accepted bad input: $bad"; fi
done
[ "$(wc -l < "$OG_READY_LOG")" = 5 ] || fail 'bad input wrote a line'

python3 "$root/scripts/meta/test_core_bump_metrics.py" -q
