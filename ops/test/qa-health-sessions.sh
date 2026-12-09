#!/usr/bin/env bash
set -euo pipefail
repo=$(git -C "$(dirname -- "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
source "$repo/ops/test/lib.sh"
scratch=$(mktemp -d)
server=
trap '[[ -z $server ]] || kill "$server" 2>/dev/null || true; rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch/env" "$scratch/data"
node --input-type=module - "$scratch/data/ogm.sqlite3" <<'NODE'
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
db.exec("create table games (id text, slug text, delisted_at text, release_state text); insert into games values ('g1','blobs',null,'released'),('g2','soon',null,'coming_soon'),('g3','held',null,'released')");
db.close();
NODE
node --input-type=module - "$scratch" <<'NODE' &
import { createServer } from 'node:http';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
const root = process.argv[2];
const server = createServer((req, res) => {
  let text = '';
  req.on('data', (chunk) => { text += chunk; });
  req.on('end', () => {
    appendFileSync(`${root}/calls`, `${text}\n`);
    if (existsSync(`${root}/fail-qa`) && JSON.parse(text).role === 'qa') {
      res.writeHead(409);
      res.end('PRIVATE_RESPONSE');
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ cookie: { name: 'session', value: 'PRIVATE_COOKIE' }, expiresAt: '2099-01-01T00:00:00Z' }));
  });
});
server.listen(0, '127.0.0.1', () => writeFileSync(`${root}/port`, String(server.address().port)));
NODE
server=$!
for _ in {1..100}; do [[ -s $scratch/port ]] && break; sleep .1; done
[[ -s $scratch/port ]] || fail 'test server did not start'
printf 'OGM_INTERNAL_TOKEN=PRIVATE_TOKEN\nOGM_API_PORT=%s\nOGM_APP_ORIGIN=https://example.test\nOGM_DATA_DIR=%s\n' "$(cat "$scratch/port")" "$scratch/data" > "$scratch/env/api.env"
printf 'OGM_QA_HEALTH_HOLDS=held\n' > "$scratch/env/qa-hook.env"
OGM_ENV_DIR="$scratch/env" "$repo/ops/bin/ogm-qa-health-sessions" > "$scratch/out"
assert_eq 3 "$(wc -l < "$scratch/calls")" 'one QA, one player and one family session'
assert_grep '"role":"qa"' "$scratch/calls"
assert_grep '"role":"family","gameId":"g1"' "$scratch/calls"
[[ ! -e $scratch/env/qa-health-family-g2.env ]] || fail 'coming-soon game must not get a session'
[[ ! -e $scratch/env/qa-health-family-g3.env ]] || fail 'held game must not get a session'
for file in "$scratch/env/qa-health-owner.env" "$scratch/env/qa-health-player.env" "$scratch/env/qa-health-family-g1.env"; do
  assert_eq 600 "$(stat -c %a "$file")" 'session file mode'
  assert_grep 'OGM_QA_SESSION_COOKIE=PRIVATE_COOKIE' "$file"
done
if grep -q 'PRIVATE_' "$scratch/out"; then fail 'secrets reached stdout'; fi
expires_in() {
  sed -i "s/^OGM_QA_SESSION_EXPIRES=.*/OGM_QA_SESSION_EXPIRES=$(date -u -d "+$1 hours" +%Y-%m-%dT%H:%M:%SZ)/" "$scratch/env/qa-health-$2.env"
}
expires_in 23 player
expires_in 25 owner
rm "$scratch/env/qa-health-family-g1.env"
OGM_ENV_DIR="$scratch/env" "$repo/ops/bin/ogm-qa-health-sessions" --renew > "$scratch/out"
assert_eq 4 "$(wc -l < "$scratch/calls")" 'only the session within a day of expiry is renewed'
assert_grep 'Provisioned player' "$scratch/out"
[[ ! -e $scratch/env/qa-health-family-g1.env ]] || fail 'renewal must not provision a session nobody asked for'
touch "$scratch/fail-qa"
if OGM_ENV_DIR="$scratch/env" "$repo/ops/bin/ogm-qa-health-sessions" > "$scratch/out" 2>&1; then
  fail 'partial provisioning failure must return nonzero'
fi
assert_eq 7 "$(wc -l < "$scratch/calls")" 'continue provisioning other sessions after failure'
assert_grep 'Could not provision qa (HTTP 409)' "$scratch/out"
if grep -q 'PRIVATE_' "$scratch/out"; then fail 'secrets reached failure output'; fi
printf 'qa-health-sessions: ok\n'
