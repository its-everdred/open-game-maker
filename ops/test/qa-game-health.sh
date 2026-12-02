#!/usr/bin/env bash
set -euo pipefail
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch/repo"
python3 - "$scratch/db" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1])
c.execute('create table games (id text, slug text, delisted_at text, release_state text)')
c.execute('create table builds (id text, game_id text, status text, created_at text)')
c.execute('create table branches (game_id text, name text, latest_build_id text)')
c.execute("insert into games values ('g1', 'blobs', null, 'released')")
c.execute("insert into games values ('g2', null, null, 'released')")
c.execute("insert into games values ('g3', 'soon', null, 'coming_soon')")
c.execute("insert into builds values ('b1', 'g1', 'tested', '2026-01-01')")
c.execute("insert into builds values ('b2', 'g2', 'tested', '2026-01-01')")
c.execute("insert into builds values ('draft', 'g1', 'tested', '2026-02-01')")
c.execute("insert into branches values ('g1', 'main', 'b1')")
c.execute("insert into branches values ('g2', 'main', 'b2')")
c.commit()
PY
cat > "$scratch/gm" <<'GM'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALLS"
role=$6 device=$8 out=${10}
if [[ $role == player && $device == android && ${DNS_FAIL:-} == 1 ]]; then
  printf '{"failures":["public games host DNS unavailable"]}\n' > "$out/health-check.json"
  exit 1
fi
if [[ $role == owner && ${MISSING_OWNER:-} == 1 ]]; then
  printf '{"failures":["missing owner session"]}\n' > "$out/health-check.json"
  exit 1
fi
if [[ $role == player && ${TIMEOUT:-} == 1 ]]; then
  if [[ ${FAIL:-} == 1 && $device == iphone ]]; then
    printf '{"failures":["health check exceeded its browser deadline","bridge error"]}\n' > "$out/health-check.json"
  elif [[ ${DEADLINE:-} == 1 ]]; then
    printf '{"failures":["health check exceeded its browser deadline","locator.tap: Target page, context or browser has been closed"]}\n' > "$out/health-check.json"
  else
    printf '{"failures":["no free capture slot after 90000 ms"]}\n' > "$out/health-check.json"
  fi
  exit 1
fi
if [[ $role == player && $device == iphone && ${FAIL:-} == 1 ]]; then
  printf '{"failures":["bridge error"]}\n' > "$out/health-check.json"
  exit 1
fi
actual=$role
[[ $role != owner ]] || actual=qa
case $role in owner) digit=a ;; player) digit=b ;; family) digit=c ;; esac
[[ ${SAME_ACCOUNT:-} != 1 || $role != family ]] || digit=b
printf -v hash '%064d' 0
hash=${hash//0/$digit}
printf '{"failures":[],"actualRole":"%s","sessionUserHash":"%s"}\n' "$actual" "$hash" > "$out/health-check.json"
GM
chmod +x "$scratch/gm"
mkdir -p "$scratch/env"
export OGM_QA_GM=$scratch/gm CALLS=$scratch/calls OGM_ENV_DIR=$scratch/env
"$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --attention "$scratch/attention" > "$scratch/out"
assert_eq 12 "$(wc -l < "$scratch/calls")" 'every role and browser is checked, including games with no slug'
assert_grep 'blobs owner/iphone: ok (session role: qa)' "$scratch/out"
assert_grep 'blobs family/android: ok (session role: family)' "$scratch/out"
assert_grep 'g2 family/android: ok' "$scratch/out"
assert_grep 'qa health-check g1 b1' "$scratch/calls"
MISSING_OWNER=1 "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --attention "$scratch/attention" > "$scratch/out"
assert_grep 'owner/iphone: skipped (owner QA session is not provisioned)' "$scratch/out"
set +e
TIMEOUT=1 "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --attention "$scratch/attention" > "$scratch/out"
rc=$?
set -e
assert_eq 2 "$rc" 'capacity timeout is incomplete, not a broken game'
assert_grep 'player/iphone: check incomplete: no free capture slot' "$scratch/out"
set +e
DNS_FAIL=1 "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --attention "$scratch/attention" > "$scratch/out"
rc=$?
set -e
assert_eq 2 "$rc" 'public DNS failure is incomplete, not a broken game'
assert_grep 'player/android: check incomplete: public games host DNS unavailable' "$scratch/out"
set +e
TIMEOUT=1 DEADLINE=1 "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --attention "$scratch/attention" > "$scratch/out"
rc=$?
set -e
assert_eq 2 "$rc" 'browser deadline and its closure are incomplete, not a broken game'
set +e
TIMEOUT=1 FAIL=1 "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --attention "$scratch/attention" > "$scratch/out"
rc=$?
set -e
assert_eq 1 "$rc" 'game failure remains a P0 alongside a timeout'
assert_grep 'health check exceeded its browser deadline; bridge error' "$scratch/out"
set +e
SAME_ACCOUNT=1 "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --attention "$scratch/attention" > "$scratch/out"
rc=$?
set -e
assert_eq 2 "$rc" 'same account makes the role matrix incomplete'
assert_grep 'two role legs use the same account' "$scratch/out"
: > "$scratch/calls"
OGM_QA_HEALTH_HOLDS=blobs "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --build absent --attention "$scratch/attention" > "$scratch/out"
assert_grep 'blobs: health check skipped (on hold)' "$scratch/out"
[[ ! -s "$scratch/calls" ]] || fail 'held game must not launch a check'
: > "$scratch/calls"
"$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game blobs --build b1 --attention "$scratch/attention" > "$scratch/out"
assert_eq 6 "$(wc -l < "$scratch/calls")" 'a publish checks only the selected game'
assert_eq 2 "$(grep -c -- '--expect-build' "$scratch/calls")" 'both Player devices must open the published build'
: > "$scratch/calls"
"$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --game soon --build b1 --attention "$scratch/attention" > "$scratch/out"
assert_grep 'coming-soon game: health check deferred until activation' "$scratch/out"
[[ ! -s "$scratch/calls" ]] || fail 'coming-soon publish must not launch a player check'
set +e
FAIL=1 "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" --attention "$scratch/attention" > "$scratch/out"
rc=$?
set -e
assert_eq 1 "$rc" 'one broken role and browser fails the run'
assert_grep 'P0 game health failed: blobs player/iphone: bridge error; session role: unknown; evidence' "$scratch/attention"
assert_grep 'exit=1 qa-game-health' "$scratch/out"
set +e
"$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/missing" --attention "$scratch/attention" > "$scratch/out"
rc=$?
set -e
assert_eq 2 "$rc" 'an inaccessible database fails the run'
assert_grep 'Game health check incomplete: Error' "$scratch/attention"
mkdir -p "$scratch/no-config"
set +e
OGM_ENV_DIR="$scratch/no-config" OGM_QA_ROOT="$scratch/no-config" "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/repo" --db "$scratch/db" > "$scratch/out" 2>&1
rc=$?
set -e
assert_eq 2 "$rc" 'missing Executor notification configuration fails closed'
assert_grep 'Executor attention destination is not configured' "$scratch/out"
printf 'qa-game-health: ok\n'
