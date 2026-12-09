#!/usr/bin/env bash
# ci.yml runs the browser job only when a PR touches a browser path (#2026): a package with its own test:browser
# must be one, or a change to it (gm-verify's capture, the host's audio mirror) merges without its browser suite.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
mapfile -t paths < <(sed -n '/^ *browser_paths=($/,/^ *)$/p' "$root/.github/workflows/ci.yml" | sed '1d;$d;s/^ *//')
[[ ${#paths[@]} -gt 0 ]] || { echo 'browser_paths not found in ci.yml' >&2; exit 1; }
covered() {
  local dir=$1/ path
  for path in "${paths[@]}"; do [[ $dir == "$path"* ]] && return 0; done
  return 1
}
rc=0
while IFS= read -r manifest; do
  dir=${manifest#"$root"/}; dir=${dir%/package.json}
  covered "$dir" || { echo "browser_paths misses $dir/ (it declares test:browser)" >&2; rc=1; }
done < <(grep -ls '"test:browser"' "$root"/{apps,packages,services,skills,templates}/*/package.json 2>/dev/null)
exit $rc
