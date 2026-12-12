#!/usr/bin/env bash
set -euo pipefail
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"
scratch=$(mktemp -d)
server=
trap 'if [[ -n $server ]]; then kill "$server" 2>/dev/null || true; fi; rm -rf -- "$scratch"' EXIT
export OGM_ENV_DIR=$scratch/env OGM_QA_ROOT=$scratch/state OGM_QA_GAME_PLAY=$scratch/play \
  OGM_QA_GAME_REPAIR=$scratch/repair STATE=$scratch SCOPED_CHECK_STATUS=75 OGM_QA_ATTENTION=$scratch/attention
mkdir -p "$OGM_ENV_DIR" "$scratch/db"
cat > "$scratch/mock.cjs" <<'JS'
const http = require('node:http');
const { appendFileSync, existsSync, writeFileSync } = require('node:fs');
const state = process.env.STATE;
const info = (buildId) => ({ gameId: 'g1', slug: 'example', buildId, gitSha: 'a'.repeat(40), designRev: 8 });
let live = { ...info('good'), releaseId: 'r1' };
let candidate = info('broken');
let rejected = [];
const server = http.createServer(async (req, res) => {
  if (req.headers['x-ogm-internal'] !== 'test-operator') { res.writeHead(401).end(); return; }
  const send = (body) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  if (req.url === '/internal/operator/release-checks') {
    send({ enabled: true, artifactReleaseGate: true, candidates: candidate ? [candidate] : [],
      live: [{ ...live, reviewNeedsPlay: existsSync(state + '/review-waiting') }], rejected });
    return;
  }
  if (req.url === '/internal/operator/release-checks/backfill') {
    send({ ready: true, games: [{ ...live, releaseBuildId: live.buildId, status: 'ready' }] });
    return;
  }
  const match = /^\/internal\/operator\/games\/g1\/builds\/(\w+)\/release-check$/.exec(req.url);
  if (!match) { res.writeHead(404).end(); return; }
  const build = match[1];
  let content = '';
  for await (const chunk of req) content += chunk;
  const { result, releaseId, designRev } = JSON.parse(content);
  if (!releaseId && designRev !== 8) { res.writeHead(409).end(); return; }
  appendFileSync(state + '/verdicts', [build, result, releaseId].filter(Boolean).join(' ') + '\n');
  if (result === 'failed') {
    if (build === candidate?.buildId) { rejected = [candidate]; candidate = info('fixed'); }
    if (releaseId === 'r2' && live.releaseId === releaseId) live = { ...info('good'), releaseId: 'r1' };
    send({ publishResult: 'failed', buildId: build });
  } else if (build === candidate?.buildId) {
    live = { ...candidate, releaseId: 'r2' };
    candidate = null;
    send({ publishResult: 'published', buildId: build, releaseId: 'r2' });
  } else { send({ publishResult: 'skipped', buildId: build }); }
});
server.listen(0, '127.0.0.1', () => writeFileSync(state + '/port', String(server.address().port)));
JS
node "$scratch/mock.cjs" &
server=$!
for _ in $(seq 1 100); do [[ -s $scratch/port ]] && break; sleep 0.02; done
printf 'OGM_API_PORT=%s\nOGM_INTERNAL_TOKEN=test-operator\nOGM_GAME_RELEASE_CHECK=true\nOGM_ARTIFACT_RELEASE_GATE=true\nOGM_DATA_DIR=%s\n' \
  "$(cat "$scratch/port")" "$scratch/db" > "$OGM_ENV_DIR/api.env"
cat > "$scratch/play" <<'SH'
#!/usr/bin/env bash
if [[ $* == --game\ example\ --build\ fixed\ --repo\ * ]]; then
  printf '%s\n' "$4" >> "$STATE/review-plays"
  [[ -f $STATE/review-play-available ]] || exit 75
  rm "$STATE/review-waiting"
  exit 0
fi
[[ $* == --release-check\ --game\ example\ --build\ *\ --release-rev\ 8\ --repo\ * ]] || exit 64
printf '%s\n' "$4" >> "$STATE/plays"
if [[ $4 == fixed && ${SCOPED_CHECK_STATUS:-75} == 1 ]]; then exit 75; fi
exit "$SCOPED_CHECK_STATUS"
SH
cat > "$scratch/repair" <<'SH'
#!/usr/bin/env bash
[[ $1 == g1 && $2 == example ]] || exit 64
printf '%s %s\n' "$3" "$4" >> "$STATE/repair-attempts"
[[ -f $STATE/tracker-down ]] && exit 1
printf '%s %s\n' "$3" "$4" >> "$STATE/repair-delivered"
SH
chmod +x "$scratch/play" "$scratch/repair"
check() { node "$repo/ops/bin/ogm-qa-release-check.ts" --repo "$repo" "$@"; }
live() { check --inventory | node -pe 'JSON.parse(require("fs").readFileSync(0)).live[0].buildId'; }

assert_grep '"ready":true' <(check --backfill)
assert_grep '"publishResult":"pending"' <(check --game g1 --build broken)
assert_eq good "$(live)" 'an incomplete candidate keeps the old live build'
[[ ! -e $scratch/verdicts && ! -e $scratch/repair-delivered ]] || fail 'incomplete check wrote a verdict or repair'
touch "$scratch/tracker-down"
rc=0
SCOPED_CHECK_STATUS=1 check --game g1 --build broken || rc=$?
assert_eq 75 "$rc" 'failed repair delivery will be retried'
assert_eq good "$(live)" 'a confirmed broken candidate keeps the old live build'
assert_eq 'broken failed' "$(cat "$scratch/verdicts")" 'broken game produced an exact failure'
[[ ! -e $scratch/repair-delivered ]] || fail 'an unavailable tracker reported success'

rm "$scratch/tracker-down"
rc=0
SCOPED_CHECK_STATUS=75 check --sweep || rc=$?
assert_eq 75 "$rc" 'the next candidate can remain pending while the repair is retried'
assert_eq 'broken candidate' "$(cat "$scratch/repair-delivered")" 'the durable failure was delivered'
SCOPED_CHECK_STATUS=0 check --sweep
assert_eq fixed "$(live)" 'a passing candidate moves the live pointer'
check --sweep
assert_eq 'broken candidate' "$(cat "$scratch/repair-delivered")" 'no duplicate ticket write after delivery'

touch "$scratch/review-waiting"
check --sweep
assert_eq fixed "$(cat "$scratch/review-plays")" 'a review held after promotion gets a play'
check --sweep
assert_eq fixed "$(cat "$scratch/review-plays")" 'an inconclusive review play has a cooldown'
touch "$scratch/review-play-available"
touch -d '6 minutes ago' "$OGM_QA_ROOT/release-checks/review-play/g1"
check --sweep
check --sweep
assert_eq $'fixed\nfixed' "$(cat "$scratch/review-plays")" 'the sweep retries until the review has recorded evidence'

python3 - "$scratch/db/ogm.sqlite3" <<'PY'
import sqlite3, sys
db = sqlite3.connect(sys.argv[1])
db.executescript("""
create table games (id text, slug text, delisted_at text, release_state text, published_release_id text);
create table releases (id text, game_id text, build_id text);
create table builds (id text, game_id text);
insert into games values ('g1','example',null,'released','r2');
insert into releases values ('r2','g1','fixed');
insert into builds values ('fixed','g1');
""")
PY
cat > "$scratch/health.cjs" <<'JS'
const { writeFileSync } = require('node:fs');
const arg = (flag) => process.argv[process.argv.indexOf(flag) + 1];
const role = arg('--role');
let failures = [];
if (role !== 'player') failures = ['missing ' + role + ' session'];
else if (arg('--device') === 'iphone') failures = [process.env.HEALTH_FAILURE];
writeFileSync(arg('--out') + '/health-check.json', JSON.stringify({
  gameId: 'g1', buildId: 'fixed', actualRole: role, role, device: arg('--device'),
  observedBuild: process.env.OBSERVED_BUILD || 'fixed', observedBuildMatches: !process.env.OBSERVED_BUILD,
  observedReleaseIds: [process.env.OBSERVED_RELEASE || 'r2'],
  missingBuildFiles: role === 'player' && arg('--device') === 'iphone' && process.env.VERIFIED_MISSING ? ['index.html'] : [],
  buildDocumentLoaded: !process.env.OBSERVED_BUILD && !process.env.VERIFIED_MISSING,
  releaseTransportFailed: process.env.TRANSPORT_FAILED === '1',
  sessionUserHash: 'a'.repeat(64), failures,
}));
process.exitCode = failures.length ? 1 : 0;
JS
# Health writes evidence under the selected checkout. Use a scratch checkout and symlink no production assets.
export OGM_QA_GM="node $scratch/health.cjs"
health() { "$repo/ops/bin/ogm-qa-game-health" --repo "$scratch/checkout" --game g1 --build fixed; }
rc=0
HEALTH_FAILURE='browser page timed out' health > "$scratch/health-log" || rc=$?
assert_eq 2 "$rc" 'browser startup failure is inconclusive'
assert_eq fixed "$(live)" 'browser startup failure keeps the release'
rc=0
HEALTH_FAILURE='bridge error' OBSERVED_BUILD=other health > "$scratch/health-log" || rc=$?
assert_eq 1 "$rc" 'wrong frame evidence still alerts'
assert_eq fixed "$(live)" 'wrong frame evidence cannot roll back a release'
rc=0
HEALTH_FAILURE='bridge error' OBSERVED_RELEASE=r3 health > "$scratch/health-log" || rc=$?
assert_eq 1 "$rc" 'another release of the same build still alerts'
assert_eq fixed "$(live)" 'a different release of the same build cannot roll back this one'
rc=0
HEALTH_FAILURE='bridge error' TRANSPORT_FAILED=1 health > "$scratch/health-log" || rc=$?
assert_eq 1 "$rc" 'the failed route still alerts during an origin outage'
assert_eq fixed "$(live)" 'an origin outage cannot roll back a release'
for failure in 'the shell shows Try again' 'bridge error'; do
  rc=0
  HEALTH_FAILURE="$failure" health > "$scratch/health-log" || rc=$?
  assert_eq 1 "$rc" 'a generic shell error still alerts'
  assert_eq fixed "$(live)" 'a generic shell error without game evidence cannot roll back a release'
done
rc=0
HEALTH_FAILURE='game asset HTTP 404: https://games.example/d/g1/fixed/redacted/main.js' health > "$scratch/health-log" || rc=$?
assert_eq 1 "$rc" 'ambiguous asset response still alerts'
assert_eq fixed "$(live)" 'an ambiguous 404 cannot roll back a release'
rc=0
HEALTH_FAILURE='game asset HTTP 404: https://games.example/d/g1/fixed/redacted/index.html' VERIFIED_MISSING=1 health > "$scratch/health-log" || rc=$?
assert_eq 1 "$rc" 'confirmed regression still reports health failure'
assert_eq good "$(live)" 'confirmed live regression restored the good build'
assert_grep 'fixed failed r2' "$scratch/verdicts"
assert_eq $'broken candidate\nfixed live' "$(cat "$scratch/repair-delivered")" 'one report per confirmed failed build'
echo 'qa-release-check: ok'
