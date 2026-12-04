#!/usr/bin/env bash
set -euo pipefail
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
cat > "$scratch/systemctl" <<'SH'
#!/usr/bin/env bash
exit "${SYSTEMCTL_RC:-0}"
SH
cat > "$scratch/health" <<'SH'
#!/usr/bin/env bash
printf 'run %s\n' "$*" >> "$CALLS"
exit "${HEALTH_RC:-0}"
SH
chmod +x "$scratch/systemctl" "$scratch/health"
export OGM_QA_ROOT=$scratch/state OGM_SYSTEMCTL=$scratch/systemctl OGM_QA_GAME_HEALTH=$scratch/health CALLS=$scratch/calls
"$repo/ops/bin/ogm-qa-game-health-queue" --repo "$repo"
"$repo/ops/bin/ogm-qa-game-health-queue" --repo "$repo"
assert_eq 2 "$(find "$OGM_QA_ROOT/game-health-requests" -type f | wc -l)" 'two ticks are durable even while a worker is active'
set +e
OGM_QA_ATTENTION=$scratch/attention SYSTEMCTL_RC=1 "$repo/ops/bin/ogm-qa-game-health-queue" --repo "$repo"
rc=$?
set -e
assert_eq 1 "$rc" 'a failed worker activation fails the trigger'
assert_grep 'Game health incomplete: worker could not start; request retained' "$scratch/attention"
set +e
HEALTH_RC=2 "$repo/ops/bin/ogm-qa-game-health-drain" --repo "$repo"
rc=$?
set -e
assert_eq 2 "$rc" 'infrastructure failure stops the drain'
assert_eq 3 "$(find "$OGM_QA_ROOT/game-health-requests" -type f | wc -l)" 'failed work remains queued'
HEALTH_RC=3 "$repo/ops/bin/ogm-qa-game-health-drain" --repo "$repo"
assert_eq 0 "$(find "$OGM_QA_ROOT/game-health-requests" -type f | wc -l)" 'no-access work does not pin the queue'
"$repo/ops/bin/ogm-qa-game-health-queue" --repo "$repo"
"$repo/ops/bin/ogm-qa-game-health-queue" --repo "$repo"
"$repo/ops/bin/ogm-qa-game-health-queue" --repo "$repo"
: > "$CALLS"
"$repo/ops/bin/ogm-qa-game-health-drain" --repo "$repo"
assert_eq 3 "$(wc -l < "$CALLS")" 'each retained tick runs a matrix'
assert_eq 0 "$(find "$OGM_QA_ROOT/game-health-requests" -type f | wc -l)" 'completed requests leave the queue'
"$repo/ops/bin/ogm-qa-game-health-queue" --repo "$repo" --game blobs --build build_1
"$repo/ops/bin/ogm-qa-game-health-drain" --repo "$repo"
assert_grep '--game blobs --build build_1' "$CALLS"
printf 'qa-game-health-queue: ok\n'
