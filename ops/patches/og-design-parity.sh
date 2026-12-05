#!/usr/bin/env bash
# Design-parity merge gate (core #2064), called by og-local-ci.sh after the build steps.
# Usage: og-design-parity.sh <tree> <base> <pr> [game...]. Exit 1 makes the PR red.
# Kevin 2026-12-05: "make sure these new gates don't slow down or block unrelated tickets, only prototypes that have
# mocks already". A PR whose games record no design source (review/decisions.json `source`) exits 0 before anything
# runs; one that touches no designed screen exits 0 after one `gm design changed`.
set -uo pipefail
W=$1 base=$2 P=$3; shift 3
GM=${OG_DESIGN_GM:-$HOME/ogm-stack/packages/gm-cli/dist/index.js}
OVERRIDES=${OGM_DESIGN_OVERRIDES:-$HOME/.local/state/ogm/review/design-overrides.jsonl}
designed=" "; for g in "$@"; do grep -qs '"source"' "$W/games/$g/review/decisions.json" && designed+="$g "; done
[ "$designed" = " " ] && exit 0
for c in changed parity; do
  [ -f "${GM%/index.js}/commands/design/$c.js" ] || { echo "== design-parity: $GM has no design $c; rebuild the stack"; exit 1; }
done
screens=$(cd "$W" && node "$GM" design changed "$base") || { echo "== design-parity: could not list touched screens"; exit 1; }
# Only Kevin can waive a failure: a "Ship as is" pick on the review page, which the relay records in host state.
override(){ local t
  t=$("${OG_DESIGN_GH:-gh}" pr view "$P" -R its-everdred/open-games --json body -q .body 2>/dev/null | grep -oiE '(close[sd]?|fix(e[sd])?|resolve[sd]?) #[0-9]+' | grep -oE '[0-9]+' | head -1)
  [ -n "$t" ] && [ -f "$OVERRIDES" ] && node -e 'const [f,t]=process.argv.slice(1);process.exit(require("node:fs").readFileSync(f,"utf8").split("\n").some(l=>{try{const o=JSON.parse(l);return o.repo==="open-games"&&o.ticket===Number(t)}catch{return false}})?0:1)' "$OVERRIDES" "$t" && echo "$t"; }
r=0
while read -r g s; do
  [ -n "$s" ] && [[ "$designed" == *" $g "* ]] || continue
  log=/tmp/og-ci-$P-$g-parity-$s.log; echo "== $g design-parity $s"
  (cd "$W/games/$g" && node "$GM" design parity --game "$g" --screen "$s" --dist dist) > "$log" 2>&1 && { tail -3 "$log"; continue; }
  tail -15 "$log"
  if t=$(override); then echo "== $g design-parity $s FAILED; waived by Kevin's ship-as-is pick on open-games#$t"
  else echo "== $g design-parity $s FAILED"; r=1; fi
done <<< "$screens"
exit $r
