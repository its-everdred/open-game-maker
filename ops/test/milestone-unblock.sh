#!/usr/bin/env bash
# A held ticket starts only when the game's owner (Kevin) records the milestone himself on a build that has the fixes.
# QA or agent wins, wins on older builds and wins before the fixes closed must leave the hold in place (core #2225).
set -euo pipefail
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch/env" "$scratch/data"
printf 'OGM_DATA_DIR=%s\nOGM_QA_EMAILS=agent@example.test\n' "$scratch/data" > "$scratch/env/api.env"
db=$scratch/data/ogm.sqlite3
python3 - "$db" <<'PY'
import sqlite3, sys
c = sqlite3.connect(sys.argv[1])
c.executescript('''
create table games (id text, slug text, owner_id text);
create table user (id text, email text);
create table qa_users (email text);
create table releases (id text, game_id text, seq integer, version text, build_id text, published_at text);
create table save_revisions (user_id text, game_id text, slot_id text, revision integer, build_id text, payload blob, created_at text);
insert into games values ('g1', 'goblin-cellar', 'u_owner'), ('g2', 'qa-owned', 'u_qa');
insert into user values ('u_owner', 'owner@example.test'), ('u_qa', 'QA@example.test'), ('u_agent', 'agent@example.test');
insert into qa_users values ('qa@example.test');
insert into releases values
  ('rel_old', 'g1', 1, '1.0.0', 'build_old', '2026-12-01T00:00:00.000Z'),
  ('rel_new', 'g1', 2, '2.0.0', 'build_new', '2026-12-05T00:00:00.000Z'),
  ('rel_qa', 'g2', 1, '1.0.0', 'build_qa', '2026-12-05T00:00:00.000Z');
''')
PY
# save <user> <game> <build> <result> <time> [plain]: one cloud save revision, gzip like the app sends unless "plain".
save() {
  python3 - "$db" "$@" <<'PY'
import gzip, json, sqlite3, sys
db, user, game, build, result, at = sys.argv[1:7]
payload = json.dumps({'saveSchemaVersion': 1, 'data': {'floor': 2, 'play': {'result': None if result == 'none' else result}}}).encode()
if len(sys.argv) < 8: payload = gzip.compress(payload)
c = sqlite3.connect(db)
rev = c.execute('select count(*) + 1 from save_revisions where user_id = ? and game_id = ?', (user, game)).fetchone()[0]
c.execute('insert into save_revisions values (?, ?, ?, ?, ?, ?, ?)', (user, game, 'auto', rev, build, payload, at)); c.commit()
PY
}
cat > "$scratch/gh" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALLS"
case "$1 $2" in
  'search issues') cat "$SEARCH" ;;
  'issue view') cat "$VIEW" ;;
  'issue edit'|'issue comment') : ;;
  *) exit 9 ;;
esac
SH
chmod +x "$scratch/gh"
export OGM_ENV_DIR=$scratch/env OGM_GH=$scratch/gh CALLS=$scratch/calls SEARCH=$scratch/search VIEW=$scratch/view
marker='<!-- ogm-unblock-on: game=goblin-cellar save=play.result:won account=owner label=hold:kevin-review after=og#1525 -->'
held='[{"name":"hold:kevin-review"}]'
ticket() { # ticket <body marker> [labels json]
  python3 - "$1" "${2:-$held}" > "$SEARCH" <<'PY'
import json, sys
print(json.dumps([{'repository': {'nameWithOwner': 'its-everdred/open-games'}, 'number': 1532,
  'body': 'Trailer.\n' + sys.argv[1] + '\n', 'labels': json.loads(sys.argv[2])}]))
PY
}
closed() { printf '{"state":"CLOSED","closedAt":"%s"}\n' "$1" > "$VIEW"; }
run() { : > "$CALLS"; "$repo/ops/bin/ogm-milestone-unblock" "$@" > "$scratch/out"; }

ticket "$marker"
closed '2026-12-04T00:00:00Z'

save u_agent g1 build_new won 2026-12-06T00:00:00.000Z
save u_owner g1 build_new none 2026-12-06T00:01:00.000Z
run
assert_grep 'not yet (no owner save' "$scratch/out"
assert_not_grep 'issue edit' "$CALLS"

save u_owner g1 build_old won 2026-12-06T00:02:00.000Z
run
assert_grep 'not yet (owner milestone only on releases published before the fixes closed)' "$scratch/out"
assert_not_grep 'issue edit' "$CALLS"

save u_owner g1 build_draft won 2026-12-06T00:03:00.000Z
run
assert_grep 'not yet (owner milestone only on releases published before' "$scratch/out"

printf '{"state":"OPEN","closedAt":null}\n' > "$VIEW"
save u_owner g1 build_new won 2026-12-06T00:04:00.000Z plain
run
assert_grep 'not yet (its-everdred/open-games#1525 is still open)' "$scratch/out"
assert_not_grep 'issue edit' "$CALLS"

closed '2026-12-04T00:00:00Z'
run --dry-run
assert_grep 'would unblock' "$scratch/out"
assert_not_grep 'issue edit' "$CALLS"

run
assert_grep 'unblocked: Milestone recorded' "$scratch/out"
assert_grep 'release 2.0.0 (rel_new, build build_new' "$scratch/out"
assert_grep 'issue edit 1532 -R its-everdred/open-games --remove-label hold:kevin-review' "$CALLS"
assert_grep 'issue comment 1532 -R its-everdred/open-games --body Milestone recorded' "$CALLS"

ticket "$marker" '[]'
run
assert_grep 'done (hold:kevin-review already off)' "$scratch/out"
assert_eq 1 "$(wc -l < "$CALLS")" 'a lifted hold makes no further GitHub calls'

ticket "${marker/after=og#1525/min_release=3.0.0}"
run
assert_grep 'not yet (release 3.0.0 not published yet)' "$scratch/out"
ticket "${marker/after=og#1525/min_release=2.0.0}"
run --dry-run
assert_grep 'would unblock' "$scratch/out"

ticket "${marker/goblin-cellar/qa-owned}"
save u_qa g2 build_qa won 2026-12-06T00:05:00.000Z
run
assert_grep 'not yet (game owner is a QA account)' "$scratch/out"
assert_not_grep 'issue edit' "$CALLS"

ticket "${marker/account=owner/account=u_agent}"
run
assert_grep 'skipped (marker account must be owner)' "$scratch/out"

printf 'PASS milestone-unblock\n'
