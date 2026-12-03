#!/usr/bin/env bash
# Install beside auto-update.sh in the Executor directory.
set -euo pipefail
E=$(cd "$(dirname "$0")" && pwd)
ticket=${1:-}
target=${2:-main}
if [[ "$ticket" != --cancel ]] && [[ $# -lt 1 || $# -gt 2 || ! "$ticket" =~ ^[0-9]+$ || ! "$target" =~ ^(main|[0-9a-fA-F]{40})$ ]] || [[ "$ticket" == --cancel && $# -ne 1 ]]; then
  echo "usage: core-bump-request.sh <ticket-number> [40-character-core-sha] | --cancel" >&2
  exit 2
fi
# Serialize with the bump worker so a replacement cannot be consumed by an older pass.
(
  flock 7
  if [ "$ticket" = --cancel ]; then
    rm -f "$E/.core-bump-request" "$E/.core-bump-active"
    exit 0
  fi
  if [ -e "$E/.core-bump-request" ]; then
    echo "a core bump request is already pending" >&2
    exit 1
  fi
  tmp=$(mktemp "$E/.core-bump-request.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  printf '%s %s %s\n' "$target" "$ticket" "requested by ticket #$ticket at $(date -u +%FT%T.%NZ)" > "$tmp"
  mv -f "$tmp" "$E/.core-bump-request"
) 7>"$E/.og-checkout.lock"
