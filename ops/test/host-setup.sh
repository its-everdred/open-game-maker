#!/usr/bin/env bash

set -euo pipefail

test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

home=$scratch/home
config_home=$scratch/config
fake_bin=$scratch/bin
systemctl_log=$scratch/systemctl.log
mkdir -p "$home" "$config_home" "$fake_bin"

cat > "$fake_bin/systemctl" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "$OGM_SYSTEMCTL_LOG"
EOF
cat > "$fake_bin/sudo" <<'EOF'
#!/usr/bin/env bash
exit 99
EOF
chmod +x "$fake_bin/systemctl" "$fake_bin/sudo"

run_setup() {
  HOME=$home \
    XDG_CONFIG_HOME=$config_home \
    OGM_QA_ROOT=$scratch/state \
    OGM_SYSTEMCTL=$fake_bin/systemctl \
    OGM_SYSTEMCTL_LOG=$systemctl_log \
    PATH=$fake_bin:$PATH \
    "$repo/ops/bin/ogm-host-setup.sh"
}

run_setup > "$scratch/first.out"
watch_env=$home/.config/ogm/env/asset-watch.env
[[ -s $watch_env ]] || fail 'asset watcher credential should be created'
assert_eq '600' "$(stat -c '%a' "$watch_env")" 'asset watcher credential is private'
watch_hash=$(sha256sum "$watch_env" | cut -d' ' -f1)

unit_dir=$config_home/systemd/user
[[ -x $repo/ops/bin/ogm-run ]] || fail "ogm-run should be executable"
unit_count=$(find "$unit_dir" -maxdepth 1 -type f | wc -l)
assert_eq "40" "$unit_count" "installer should render all forty unit files"

if grep -R -Fq -- '@REPO@' "$unit_dir"; then
  fail "rendered unit files still contain @REPO@"
fi

for spec in \
  'api:api' \
  'rooms:rooms' \
  'games:games' \
  'commit:ogm-commit' \
  'voice-host:voice-host' \
  'intake:intake' \
  'drive-sync:drive-sync'; do
  unit=${spec%%:*}
  env_name=${spec#*:}
  file=$unit_dir/ogm-$unit.service
  assert_grep 'Type=simple' "$file"
  case $unit in
    api | rooms | games | commit | voice-host) assert_grep 'Slice=ogm-prod.slice' "$file" ;;
    *) assert_grep 'Slice=ogm.slice' "$file" ;;
  esac
  assert_grep "Environment=OGM_REPO=$repo" "$file"
  assert_grep "EnvironmentFile=-%h/.config/ogm/env/$env_name.env" "$file"
  assert_grep "ExecStart=$repo/ops/bin/ogm-run $unit" "$file"
  assert_grep 'Restart=on-failure' "$file"
  assert_grep 'RestartSec=5' "$file"
  assert_grep 'UMask=0077' "$file"
  assert_grep 'NoNewPrivileges=yes' "$file"
  assert_grep 'KillMode=mixed' "$file"
  assert_grep 'TimeoutStopSec=30' "$file"
  assert_grep 'LogRateLimitIntervalSec=30' "$file"
  assert_grep 'LogRateLimitBurst=1000' "$file"
  assert_grep 'WantedBy=default.target' "$file"
done

assert_grep 'ProtectHome=read-only' "$unit_dir/ogm-commit.service"
assert_grep 'ReadWritePaths=-%h/.local/share/ogm' "$unit_dir/ogm-commit.service"

assert_grep 'CPUWeight=200' "$unit_dir/ogm.slice"
assert_grep "ExecStart=$repo/ops/bin/ogm-retention" "$unit_dir/ogm-retention.service"
# Dry run only until the creator allows deletions (quarantine moves included).
for unit in ogm-retention ogm-retention-low-space; do assert_not_grep "--apply" "$unit_dir/$unit.service"; done
assert_grep 'Slice=ogm-heavy.slice' "$unit_dir/ogm-retention-low-space.service"
# Prod serving must win CPU and IO under fleet load (#1319): inside ogm.slice it outweighs the agents slice and a
# host's game-builder fleet slice (default weight 100).
assert_grep 'CPUWeight=10000' "$unit_dir/ogm-prod.slice"
assert_grep 'IOWeight=1000' "$unit_dir/ogm-prod.slice"
assert_grep 'IOWeight=10' "$unit_dir/ogm-agents.slice"
assert_grep 'CPUWeight=50' "$unit_dir/ogm-agents.slice"
assert_grep 'MemoryMax=16G' "$unit_dir/ogm-agents.slice"
assert_grep 'TasksMax=4096' "$unit_dir/ogm-agents.slice"
assert_grep 'Slice=ogm-agents.slice' "$unit_dir/ogm-aiur@.service"
assert_grep 'WorkingDirectory=%h/.local/share/ogm/daemons/%i' "$unit_dir/ogm-aiur@.service"
assert_grep 'EnvironmentFile=%h/.config/ogm/env/ogm-aiur@%i.env' "$unit_dir/ogm-aiur@.service"
assert_grep 'ExecStart=%h/github/aiur/scripts/aiurdev run --container' "$unit_dir/ogm-aiur@.service"
assert_grep 'StartLimitBurst=3' "$unit_dir/ogm-aiur@.service"
assert_grep 'Restart=on-failure' "$unit_dir/ogm-aiur@.service"
assert_grep 'RestartSec=10' "$unit_dir/ogm-aiur@.service"
assert_grep 'KillMode=mixed' "$unit_dir/ogm-aiur@.service"
assert_grep 'TimeoutStopSec=65' "$unit_dir/ogm-aiur@.service"
assert_grep 'UMask=0077' "$unit_dir/ogm-aiur@.service"
assert_grep 'NoNewPrivileges=yes' "$unit_dir/ogm-aiur@.service"
assert_not_grep 'ProtectHome' "$unit_dir/ogm-aiur@.service"
assert_grep 'Type=oneshot' "$unit_dir/ogm-backup.service"
assert_grep 'Slice=ogm.slice' "$unit_dir/ogm-backup.service"
assert_grep 'EnvironmentFile=-%h/.config/ogm/env/backup.env' "$unit_dir/ogm-backup.service"
assert_grep "ExecStart=$repo/ops/bin/ogm-run backup" "$unit_dir/ogm-backup.service"
assert_grep 'UMask=0077' "$unit_dir/ogm-backup.service"
assert_grep 'NoNewPrivileges=yes' "$unit_dir/ogm-backup.service"
assert_not_grep 'Restart=' "$unit_dir/ogm-backup.service"
assert_grep 'OnCalendar=*-*-* 03:30:00' "$unit_dir/ogm-backup.timer"
assert_grep 'Persistent=true' "$unit_dir/ogm-backup.timer"
assert_grep 'RandomizedDelaySec=300' "$unit_dir/ogm-backup.timer"
assert_grep 'WantedBy=timers.target' "$unit_dir/ogm-backup.timer"

assert_grep 'Type=oneshot' "$unit_dir/ogm-core-bump.service"
assert_grep 'Slice=ogm.slice' "$unit_dir/ogm-core-bump.service"
assert_grep 'EnvironmentFile=-%h/.config/ogm/env/core-bump.env' "$unit_dir/ogm-core-bump.service"
assert_grep "ExecStart=$repo/ops/bin/ogm-run core-bump" "$unit_dir/ogm-core-bump.service"
assert_grep 'NoNewPrivileges=yes' "$unit_dir/ogm-core-bump.service"
assert_not_grep 'Restart=' "$unit_dir/ogm-core-bump.service"
assert_grep 'OnUnitActiveSec=15min' "$unit_dir/ogm-core-bump.timer"
assert_grep 'WantedBy=timers.target' "$unit_dir/ogm-core-bump.timer"
assert_grep 'OnCalendar=daily' "$unit_dir/ogm-qa-new-game.timer"
assert_grep 'Persistent=true' "$unit_dir/ogm-qa-new-game.timer"
assert_grep "ExecStart=$repo/ops/bin/ogm-qa-new-game-daily" "$unit_dir/ogm-qa-new-game.service"
assert_grep 'TimeoutStartSec=infinity' "$unit_dir/ogm-qa-new-game.service"
assert_grep 'OnUnitInactiveSec=10min' "$unit_dir/ogm-qa-publish-review.timer"
assert_grep 'WantedBy=timers.target' "$unit_dir/ogm-qa-publish-review.timer"
assert_grep "ExecStart=$repo/ops/bin/ogm-qa-review-hook --publish-sweep --repo $repo" "$unit_dir/ogm-qa-publish-review.service"
assert_grep 'EnvironmentFile=-%h/.config/ogm/env/qa-hook.env' "$unit_dir/ogm-qa-publish-review.service"
assert_grep 'TimeoutStartSec=5min' "$unit_dir/ogm-qa-publish-review.service"
assert_grep 'OnCalendar=hourly' "$unit_dir/ogm-qa-game-health.timer"
assert_grep 'Persistent=true' "$unit_dir/ogm-qa-game-health.timer"
assert_grep "ExecStart=$repo/ops/bin/ogm-qa-game-health-drain --repo $repo" "$unit_dir/ogm-qa-game-health.service"
assert_grep "ExecStart=$repo/ops/bin/ogm-qa-catalogue-drain --repo $repo" "$unit_dir/ogm-qa-catalogue.service"
assert_grep 'Unit=ogm-qa-game-health-trigger.service' "$unit_dir/ogm-qa-game-health.timer"
assert_grep "ExecStart=$repo/ops/bin/ogm-qa-game-health-queue --repo $repo" "$unit_dir/ogm-qa-game-health-trigger.service"
assert_grep 'OnUnitInactiveSec=1min' "$unit_dir/ogm-qa-release-health.timer"
assert_grep "ExecStart=$repo/ops/bin/ogm-qa-release-health --repo $repo" "$unit_dir/ogm-qa-release-health.service"
assert_grep "ExecStart=$repo/ops/bin/ogm-milestone-unblock" "$unit_dir/ogm-milestone-unblock.service"
assert_grep 'OnUnitInactiveSec=1min' "$unit_dir/ogm-milestone-unblock.timer"

node_dir=$(dirname -- "$(type -P node)")
for file in "$unit_dir"/*.service; do
  assert_grep "Environment=\"PATH=$node_dir:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\"" "$file"
done

# A host whose PATH has no node (#1778): only the tools the installer needs, never node.
bare_bin=$scratch/bare-bin
mkdir -p "$bare_bin"
for tool in bash git dirname install chmod mktemp sed cmp mv rm; do
  ln -s "$(type -P "$tool")" "$bare_bin/$tool"
done
nvm_bin=$scratch/nvm/bin
mkdir -p "$nvm_bin"
ln -s "$(node -p process.execPath)" "$nvm_bin/node"
bare_setup() {
  OGM_NODE=${1:-} \
    HOME=$scratch/bare-home \
    XDG_CONFIG_HOME=$scratch/bare-config \
    OGM_SYSTEMCTL=$fake_bin/systemctl \
    OGM_SYSTEMCTL_LOG=$scratch/bare-systemctl.log \
    PATH=$fake_bin:$bare_bin \
    "$repo/ops/bin/ogm-host-setup.sh"
}

if bare_setup > "$scratch/bare.out" 2> "$scratch/bare.err"; then
  fail 'setup without node should fail'
fi
assert_grep 'no node found' "$scratch/bare.err"
[[ ! -e $scratch/bare-config/systemd/user ]] || fail 'setup without node should render no units'

bare_setup "$nvm_bin/node" > "$scratch/bare.out"
health=$scratch/bare-config/systemd/user/ogm-qa-game-health.service
assert_grep "Environment=\"PATH=$nvm_bin:" "$health"
rendered_path=$(sed -n 's/^Environment="PATH=\(.*\)"$/\1/p' "$health")
[[ $(env -i PATH="$rendered_path" bash -c 'type -P node') == "$nvm_bin/node" ]] ||
  fail 'the rendered unit PATH should resolve node'

env_mode=$(stat -c '%a' "$home/.config/ogm/env")
assert_eq "700" "$env_mode" "environment directory should be private"

expected_log=$'--user daemon-reload\n--user enable --now ogm-api ogm-review-watchdog ogm-rooms ogm-games ogm-commit ogm-voice-host ogm-intake ogm-drive-sync ogm-mock-broker ogm-backup.timer ogm-asset-watch.timer ogm-core-bump.timer ogm-qa-new-game.timer ogm-qa-publish-review.timer ogm-qa-game-health.timer ogm-qa-game-health-retry.timer ogm-qa-catalogue-retry.timer ogm-qa-release-health.timer ogm-milestone-unblock.timer ogm-telemetry-listen\n--user list-units ogm-* --no-pager'
actual_log=$(cat "$systemctl_log")
assert_eq "$expected_log" "$actual_log" "systemctl calls should follow the required order"

find "$unit_dir" -maxdepth 1 -type f -printf '%P %i %s %T@\n' | sort > "$scratch/tree-before"
run_setup > "$scratch/second.out"
assert_eq "$watch_hash" "$(sha256sum "$watch_env" | cut -d' ' -f1)" 'a second setup preserves the watcher credential'
find "$unit_dir" -maxdepth 1 -type f -printf '%P %i %s %T@\n' | sort > "$scratch/tree-after"
diff -u "$scratch/tree-before" "$scratch/tree-after"

expected_twice=$expected_log$'\n'$expected_log
actual_twice=$(cat "$systemctl_log")
assert_eq "$expected_twice" "$actual_twice" "a second run should make the same systemctl calls"

dry_home=$scratch/dry-home
dry_config=$scratch/dry-config
dry_log=$scratch/dry-systemctl.log
mkdir -p "$dry_home" "$dry_config"
HOME=$dry_home \
  XDG_CONFIG_HOME=$dry_config \
  OGM_SYSTEMCTL=$fake_bin/systemctl \
  OGM_SYSTEMCTL_LOG=$dry_log \
  PATH=$fake_bin:$PATH \
  "$repo/ops/bin/ogm-host-setup.sh" --dry-run > "$scratch/dry.out"

[[ ! -e "$dry_config/systemd/user" ]] || fail "dry run should not create the unit directory"
[[ ! -s "$dry_log" ]] || fail "dry run should not call systemctl"
assert_grep 'enable ogm-api ogm-review-watchdog ogm-rooms ogm-games ogm-commit ' "$scratch/dry.out"

stop_log=$scratch/stop-systemctl.log
HOME=$home \
  XDG_CONFIG_HOME=$config_home \
  OGM_SYSTEMCTL=$fake_bin/systemctl \
  OGM_SYSTEMCTL_LOG=$stop_log \
  PATH=$fake_bin:$PATH \
  "$repo/ops/bin/ogm-host-setup.sh" --stop
expected_stop='--user disable --now ogm-api ogm-review-watchdog ogm-rooms ogm-games ogm-commit ogm-voice-host ogm-intake ogm-drive-sync ogm-mock-broker ogm-backup.timer ogm-asset-watch.timer ogm-core-bump.timer ogm-qa-new-game.timer ogm-qa-publish-review.timer ogm-qa-game-health.timer ogm-qa-game-health-retry.timer ogm-qa-catalogue-retry.timer ogm-qa-release-health.timer ogm-milestone-unblock.timer ogm-telemetry-listen'
actual_stop=$(cat "$stop_log")
assert_eq "$expected_stop" "$actual_stop" "stop mode should disable every enabled unit"

# Zero-gap restarts (#2377): once api.env names both ports, ogm-api.socket holds them while ogm-api restarts.
assert_grep 'Skipped ogm-api.socket: set OGM_API_PORT and OGM_PUBLIC_API_PORT in api.env' "$scratch/first.out"
[[ ! -e $unit_dir/ogm-api.socket ]] || fail 'the API socket needs both ports'
assert_grep 'Wants=network-online.target ogm-api.socket' "$unit_dir/ogm-api.service"
assert_grep 'After=network-online.target ogm-api.socket' "$unit_dir/ogm-api.service"
printf 'OGM_SESSION_SECRET=do-not-print\nOGM_API_PORT=3101\nOGM_PUBLIC_API_PORT="3100"\n' > "$home/.config/ogm/env/api.env"
: > "$systemctl_log"
run_setup > "$scratch/socket.out"
assert_not_grep 'do-not-print' "$scratch/socket.out"
socket=$unit_dir/ogm-api.socket
# Order matters: the API takes the first descriptor as the private port and checks both ports.
assert_eq $'ListenStream=127.0.0.1:3101\nListenStream=127.0.0.1:3100' "$(grep '^ListenStream=' "$socket")" \
  'the socket should listen on the private port, then the public one'
assert_not_grep '@' "$socket"
assert_not_grep 'do-not-print' "$socket"
units_with_socket='ogm-api.socket ogm-api ogm-review-watchdog ogm-rooms'
expected_socket_log=$'--user daemon-reload\n--user stop ogm-api.socket ogm-api\n--user enable --now '"$units_with_socket"
[[ $(head -n 3 "$systemctl_log") == "$expected_socket_log"* ]] ||
  fail "a new socket should stop the API that holds its ports, then start both: $(cat "$systemctl_log")"
: > "$systemctl_log"
run_setup > /dev/null
assert_not_grep 'stop ogm-api' "$systemctl_log"
assert_grep "enable --now $units_with_socket" "$systemctl_log"
sed -i 's/^OGM_PUBLIC_API_PORT=.*/OGM_PUBLIC_API_PORT=3102/' "$home/.config/ogm/env/api.env"
: > "$systemctl_log"
run_setup > /dev/null
assert_grep 'ListenStream=127.0.0.1:3102' "$socket"
assert_grep 'stop ogm-api.socket ogm-api' "$systemctl_log"
: > "$stop_log"
HOME=$home XDG_CONFIG_HOME=$config_home OGM_SYSTEMCTL=$fake_bin/systemctl OGM_SYSTEMCTL_LOG=$stop_log PATH=$fake_bin:$PATH \
  "$repo/ops/bin/ogm-host-setup.sh" --stop
assert_grep "disable --now $units_with_socket" "$stop_log"

printf 'host setup tests passed\n'
