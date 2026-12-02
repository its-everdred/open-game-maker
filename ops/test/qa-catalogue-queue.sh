#!/usr/bin/env bash
set -euo pipefail
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
cat > "$scratch/systemctl" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALLS.systemctl"
exit "${SYSTEMCTL_RC:-0}"
SH
cat > "$scratch/gm" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALLS.gm"
printf 'audit output\n'
[[ -z ${CATALOGUE_HANG:-} ]] || sleep 30
exit "${CATALOGUE_RC:-0}"
SH
chmod +x "$scratch/systemctl" "$scratch/gm"
export OGM_QA_ROOT=$scratch/state OGM_SYSTEMCTL=$scratch/systemctl OGM_QA_GM=$scratch/gm OGM_QA_SESSION_CMD=/bin/true CALLS=$scratch/calls
"$repo/ops/bin/ogm-qa-catalogue-queue" --repo "$repo" --sha abcdef123456
"$repo/ops/bin/ogm-qa-catalogue-queue" --repo "$repo" --sha abcdef123457
assert_eq 2 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'requests remain durable while the worker runs'
assert_grep '--user start --no-block ogm-qa-catalogue.service' "$CALLS.systemctl"
set +e
OGM_QA_ATTENTION=$scratch/attention SYSTEMCTL_RC=1 "$repo/ops/bin/ogm-qa-catalogue-queue" --repo "$repo" --sha abcdef123458
rc=$?
set -e
assert_eq 1 "$rc" 'failed activation is reported'
assert_grep 'worker could not start; request retained' "$scratch/attention"
set +e
OGM_QA_ATTENTION=$scratch/attention CATALOGUE_RC=2 "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
rc=$?
set -e
assert_eq 2 "$rc" 'an infrastructure error retains the request'
assert_eq 3 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'failed work stays queued'
: > "$CALLS.gm"
"$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
assert_eq 3 "$(wc -l < "$CALLS.gm")" 'each request receives an audit'
assert_eq 0 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'completed requests leave the queue'
"$repo/ops/bin/ogm-qa-catalogue-queue" --repo "$repo" --sha abcdef123459
set +e
CATALOGUE_RC=1 "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
rc=$?
set -e
assert_eq 70 "$rc" 'a failure without an attention destination is retained'
assert_eq 1 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'an unreported failure stays queued'
OGM_QA_ATTENTION=$scratch/attention CATALOGUE_RC=1 "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
assert_eq 2 "$(grep -c 'audit output' "$OGM_QA_ROOT/catalogue/abcdef123459.log")" 'retry preserves the earlier attempt log'
assert_grep 'qa-catalogue-check triggered by abcdef123459 failed or needs retry' "$scratch/attention"
assert_eq 0 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'a reported catalogue failure is not retried forever'
"$repo/ops/bin/ogm-qa-catalogue-queue" --repo "$repo" --sha abcdef123460
set +e
OGM_QA_ATTENTION=$scratch/attention OGM_QA_CATALOGUE_IDLE_SEC=1 CATALOGUE_HANG=1 "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
rc=$?
set -e
assert_eq 124 "$rc" 'a wedged audit is stopped by the inactivity watchdog'
assert_eq 1 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'the timed-out audit stays queued'
"$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
assert_eq 0 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'a later activation can retry and finish'
"$repo/ops/bin/ogm-qa-catalogue-queue" --repo "$repo" --sha abcdef123461
set +e
OGM_QA_ATTENTION=$scratch/attention CATALOGUE_RC=3 "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
rc=$?
set -e
assert_eq 3 "$rc" 'an audit interrupted by a changed deployment is incomplete'
assert_eq 1 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'the changed-deployment audit remains queued'
set +e
OGM_QA_ATTENTION=$scratch/attention OGM_QA_SESSION_CMD=/bin/false "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
rc=$?
set -e
assert_eq 70 "$rc" 'a failed session refresh is retried'
assert_eq 1 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'session failure retains the request'
set +e
OGM_QA_ATTENTION=$scratch/attention OGM_QA_GM=$scratch/missing "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
rc=$?
set -e
assert_eq 70 "$rc" 'a missing audit executable is retried'
assert_eq 1 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'spawn failure retains the request'
rm -f "$OGM_QA_ROOT/catalogue/abcdef123461.log"
mkdir "$OGM_QA_ROOT/catalogue/abcdef123461.log"
set +e
OGM_QA_ATTENTION=$scratch/attention "$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
rc=$?
set -e
assert_eq 70 "$rc" 'a log that cannot be opened is retried'
assert_eq 1 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'log failure retains the request'
rmdir "$OGM_QA_ROOT/catalogue/abcdef123461.log"
"$repo/ops/bin/ogm-qa-catalogue-drain" --repo "$repo"
assert_eq 0 "$(find "$OGM_QA_ROOT/catalogue-requests" -type f | wc -l)" 'the current deployment is checked on retry'
printf 'qa-catalogue-queue: ok\n'
