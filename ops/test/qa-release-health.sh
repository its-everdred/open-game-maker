#!/usr/bin/env bash
set -euo pipefail
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch/env" "$scratch/data" "$scratch/state" "$scratch/checkout"
printf 'OGM_DATA_DIR=%s\n' "$scratch/data" > "$scratch/env/api.env"
printf '2026-05-01T00:00:00.000Z\n' > "$scratch/state/game-health-installed-at"
python3 - "$scratch/data/ogm.sqlite3" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1]); c.execute('create table releases (id text, game_id text, build_id text, published_at text)')
c.execute('create table games (id text, slug text, delisted_at text, release_state text, published_release_id text)')
c.execute('create table game_health_events (id integer primary key, game_id text, created_at text)')
c.execute("insert into games values ('g1','blobs',null,'released','r1')")
c.executemany('insert into releases values (?, ?, ?, ?)', [('r0','g1','historical','2026-01-01T00:00:00.000Z'),('r1','g1','old','2026-06-01T00:00:00.000Z')]); c.commit()
PY
cat > "$scratch/health" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALLS"
exit "${HEALTH_RC:-0}"
SH
chmod +x "$scratch/health"
export OGM_ENV_DIR=$scratch/env OGM_QA_ROOT=$scratch/state OGM_QA_GAME_HEALTH=$scratch/health CALLS=$scratch/calls OGM_QA_ATTENTION=$scratch/attention
"$repo/ops/bin/ogm-qa-release-health" --repo "$scratch/checkout"
assert_grep '--game g1 --build old' "$CALLS"
[[ $(wc -l < "$CALLS") -eq 1 ]] || fail 'historical releases before installation must not alert or run'
python3 - "$scratch/data/ogm.sqlite3" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1]); c.executemany('insert into games values (?, ?, null, ?, ?)', [('q','qa-test','released','rq'),('g2','other','released','r5')])
c.execute("update games set published_release_id='r4' where id='g1'")
c.executemany('insert into releases values (?, ?, ?, ?)', [('rq','q','qa','2026-06-01T00:00:01.000Z'),('r3','g1','superseded','2026-06-01T00:00:02.000Z'),('r4','g1','b1','2026-06-01T00:00:03.000Z'),('r5','g2','b2','2026-06-01T00:00:04.000Z')]); c.commit()
PY
HEALTH_RC=2 "$repo/ops/bin/ogm-qa-release-health" --repo "$scratch/checkout" && fail 'an infrastructure failure must fail the sweep'
assert_eq 4 "$(cat "$scratch/state/game-health-release-cursor")" 'ineligible release is skipped, superseded release alerted, and infrastructure failure leaves the next release pending'
assert_grep 'P0 game health: g1 release 4 was superseded before it could be checked' "$scratch/attention"
: > "$CALLS"
"$repo/ops/bin/ogm-qa-release-health" --repo "$scratch/checkout"
assert_eq 2 "$(wc -l < "$CALLS")" 'all appended publish and rollback rows are checked'
assert_grep '--game g1 --build b1' "$CALLS"
assert_grep '--game g2 --build b2' "$CALLS"
assert_eq 6 "$(cat "$scratch/state/game-health-release-cursor")" 'cursor advances after both checks'
python3 - "$scratch/data/ogm.sqlite3" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1]); c.execute("insert into game_health_events values (1, 'g2', '2026-06-01T00:00:05.000Z')"); c.commit()
PY
HEALTH_RC=2 "$repo/ops/bin/ogm-qa-release-health" --repo "$scratch/checkout" && fail 'an activation infrastructure failure must be retried'
[[ ! -e "$scratch/state/game-health-activation-cursor" ]] || fail 'failed activation must remain pending'
: > "$CALLS"
"$repo/ops/bin/ogm-qa-release-health" --repo "$scratch/checkout"
assert_eq 1 "$(wc -l < "$CALLS")" 'activation runs once after retry'
assert_grep '--game g2' "$CALLS"
assert_eq 1 "$(cat "$scratch/state/game-health-activation-cursor")" 'activation cursor advances after a check'
printf 'qa-release-health: ok\n'
