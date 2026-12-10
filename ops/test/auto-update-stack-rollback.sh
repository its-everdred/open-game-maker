#!/usr/bin/env bash
# The stack rollback patch for the Executor's auto-update.sh (core #1659): a release whose services fail the
# post-deploy check must not stay live, the previous release must come back, and the bad sha must not be redeployed
# every pass (each try is a full build plus a restart of every service).
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
scratch=$(mktemp -d "${TMPDIR:-/tmp}/auto-update-rollback.XXXXXX")
trap 'rm -rf "$scratch"' EXIT
export E=$scratch/executor STACK=$scratch/stack HOME=$scratch/home LOG=$scratch/log
mkdir -p "$E" "$STACK/ops/bin" "$scratch/bin" "$HOME"
echo "$E/attention.log" > "$E/.attention-file"
printf '#!/bin/bash\nexit 0\n' > "$E/prune-stale-dist.sh"
printf '#!/bin/bash\nexit 0\n' > "$E/qa-hook-once.sh"
printf '#!/bin/bash\nexit 0\n' > "$scratch/bin/pnpm"
# Fake stack check: each run takes the next result from checks (0 green, 1 red).
cat > "$STACK/ops/bin/ogm-stack-check" <<'SCRIPT'
#!/bin/bash
r=$(head -n1 "$CHECKS"); sed -i 1d "$CHECKS"; exit "$r"
SCRIPT
chmod +x "$E/prune-stale-dist.sh" "$E/qa-hook-once.sh" "$scratch/bin/pnpm" "$STACK/ops/bin/ogm-stack-check"
export PATH="$scratch/bin:$PATH" CHECKS=$scratch/checks
# Fixture with the host file's shape at the patched lines: the patch has no context, so the line numbers must match.
{
  echo '#!/usr/bin/env bash'
  echo 'log() { echo "$*" >> "$LOG"; }'
  echo 'restart_services() { echo restart >> "$E/events"; }'
  echo 'git() { echo "git $*" >> "$E/events"; }'
  for ((line = 5; line <= 99; line++)); do echo "# fixture line $line"; done
  echo 'update_ogm(){'
  echo '  local want=$WANT have=$HAVE'
  for ((line = 102; line <= 112; line++)); do echo "# fixture line $line"; done
  echo '  echo build >> "$E/events"'
  for ((line = 114; line <= 116; line++)); do echo "# fixture line $line"; done
  cat <<'LINE'
  "$E/prune-stale-dist.sh" "$STACK" >> "$LOG" 2>&1; restart_services; echo "$want" > "$E/.stack-deployed"; log "ogm: services on ${want:0:9}"; ("$E/qa-hook-once.sh" "$have" "$want" "$(cat "$E/.attention-file" 2>/dev/null || echo "$E/attention.log")" >> "$E/qa-review-hook.log" 2>&1) &   # review API changes ship as service restarts, not web deploys (#880, 2026-11-18)
LINE
  echo '}'
  echo 'update_ogm'
} > "$scratch/auto-update.sh"
patch --batch --fuzz=0 -d "$scratch" -p0 < "$root/ops/patches/ogm-auto-update-stack-rollback.patch" > /dev/null
bash -n "$scratch/auto-update.sh"
export HAVE=old WANT=new
run() { rm -f "$E/events"; bash "$scratch/auto-update.sh"; }

# Green check: the new release is recorded, nothing is rolled back.
echo 0 > "$CHECKS"
run
[[ $(cat "$E/.stack-deployed") == new && ! -e "$E/.stack-bad" ]]
[[ $(grep -c restart "$E/events") == 1 ]]
if grep -q checkout "$E/events"; then exit 1; fi

# Red check: back to the previous sha, services restarted on it, the bad sha remembered, the Executor told.
rm -f "$E/.stack-deployed"; printf '1\n0\n' > "$CHECKS"
run
[[ ! -e "$E/.stack-deployed" && $(cat "$E/.stack-bad") == new ]]
grep -q "git -C $STACK checkout -q --detach old" "$E/events"
[[ $(grep -c restart "$E/events") == 2 ]]
grep -q 'stack: new failed its post-deploy check; services rolled back to old' "$E/attention.log"
if grep -q P0 "$E/attention.log"; then exit 1; fi
[[ ! -s "$CHECKS" ]]

# The next pass on the same main sha does nothing: no build, no restart.
run
[[ ! -e "$E/events" ]]

# A new main sha deploys again.
export WANT=newer; echo 0 > "$CHECKS"
run
[[ $(cat "$E/.stack-deployed") == newer ]]
grep -q build "$E/events"

# A rollback whose own check fails is a P0 line.
export WANT=bad HAVE=newer; printf '1\n1\n' > "$CHECKS"; : > "$E/attention.log"
run || true
grep -q 'stack: P0 bad failed its post-deploy check and the rollback to newer failed too' "$E/attention.log"
echo 'auto-update-stack-rollback: ok'
