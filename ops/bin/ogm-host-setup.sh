#!/usr/bin/env bash

set -euo pipefail

usage() {
  printf 'usage: ogm-host-setup.sh [--dry-run|--stop]\n' >&2
  exit 64
}

mode=install
if [[ $# -gt 1 ]]; then
  usage
elif [[ $# -eq 1 ]]; then
  case "$1" in
    --dry-run) mode=dry-run ;;
    --stop) mode=stop ;;
    *) usage ;;
  esac
fi

script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$script_dir" rev-parse --show-toplevel)
systemctl=${OGM_SYSTEMCTL:-systemctl}
config_home=${XDG_CONFIG_HOME:-$HOME/.config}
unit_dir=$config_home/systemd/user
ogm_config_dir=$HOME/.config/ogm
units=(ogm-api ogm-review-watchdog ogm-rooms ogm-games ogm-commit ogm-voice-host ogm-intake ogm-drive-sync ogm-mock-broker ogm-backup.timer ogm-asset-watch.timer ogm-core-bump.timer ogm-qa-new-game.timer ogm-qa-publish-review.timer ogm-qa-game-health.timer ogm-qa-game-health-retry.timer ogm-qa-catalogue-retry.timer ogm-qa-release-health.timer ogm-milestone-unblock.timer ogm-telemetry-listen)

if [[ $mode == stop ]]; then
  [[ ! -f $unit_dir/ogm-api.socket ]] || units=(ogm-api.socket "${units[@]}")
  "$systemctl" --user disable --now "${units[@]}"
  exit 0
fi

if [[ $mode == dry-run ]]; then
  printf 'Would create OGM config, data, state, and user-unit directories.\n'
  printf 'Would render OGM user units.\n'
  printf 'Would reload systemd and enable %s.\n' "${units[*]}"
  printf 'ogm-commit reads ~/.config/ogm/env/ogm-commit.env (copy services/commit/ops/ogm-commit.env.example).\n'
  exit 0
fi

# The user manager's PATH has no nvm/mise node, so every rendered service gets this node's directory (#1778).
node=${OGM_NODE:-$(type -P node || true)}
[[ $node == /* && -x $node ]] || {
  printf 'no node found: put node on PATH or set OGM_NODE to its absolute path\n' >&2
  exit 1
}
service_path=${node%/*}:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

install -d -m 0700 "$ogm_config_dir" "$ogm_config_dir/env"
watch_env=$ogm_config_dir/env/asset-watch.env
[[ ! -L $watch_env ]] || { printf 'asset watcher credential must not be a symlink\n' >&2; exit 1; }
if [[ ! -e $watch_env ]]; then
  (umask 077; set -o noclobber; "$node" -e "process.stdout.write('OGM_ASSET_WATCH_TOKEN=' + require('node:crypto').randomBytes(32).toString('base64url') + '\\n')" > "$watch_env") ||
    [[ -s $watch_env ]] || exit 1
fi
[[ -s $watch_env ]] || { printf 'asset watcher credential file is empty\n' >&2; exit 1; }
chmod 0600 "$watch_env"
install -d -m 0700 \
  "$HOME/.local/share/ogm/data" \
  "$HOME/.local/share/ogm/blobs" \
  "$HOME/.local/share/ogm/games" \
  "$HOME/.local/share/ogm/repos" \
  "$HOME/.local/state/ogm"
install -d -m 0755 "$unit_dir"

escaped_repo=${repo//\\/\\\\}
escaped_repo=${escaped_repo//&/\\&}
escaped_repo=${escaped_repo//#/\\#}
# sed `a` text only treats backslashes specially; systemd needs %% for a literal %.
escaped_path=${service_path//%/%%}
escaped_path=${escaped_path//\\/\\\\}

unit_sources=("$repo"/ops/systemd/*)
[[ -e ${unit_sources[0]:-} ]] || {
  printf 'no unit files found under ops/systemd\n' >&2
  exit 1
}

# ogm-api.socket holds the API's ports across restarts (#2377). They come from api.env, read by name only (it holds
# secrets); until both are set the socket is skipped and the API binds its ports itself.
api_port() {
  local value
  value=$(sed -n "s/^$1=//p" "$ogm_config_dir/env/api.env" 2> /dev/null || true)
  value=${value##*$'\n'}
  value=${value//[[:space:]\"\']/}
  [[ $value =~ ^[1-9][0-9]*$ ]] && ((value <= 65535)) && printf '%s' "$value"
}
private_port=$(api_port OGM_API_PORT || true)
public_port=$(api_port OGM_PUBLIC_API_PORT || true)
socket_changed=

for source in "${unit_sources[@]}"; do
  name=${source##*/}
  destination=$unit_dir/$name
  if [[ $name == ogm-api.socket && ( -z $private_port || -z $public_port ) ]]; then
    printf 'Skipped %s: set OGM_API_PORT and OGM_PUBLIC_API_PORT in api.env, then re-run\n' "$name"
    continue
  fi
  temporary=$(mktemp "$unit_dir/.$name.XXXXXX")
  sed -e "s#@REPO@#$escaped_repo#g" -e "s#@OGM_API_PORT@#$private_port#g" -e "s#@OGM_PUBLIC_API_PORT@#$public_port#g" \
    -e "/^\[Service\]\$/a Environment=\"PATH=$escaped_path\"" "$source" > "$temporary"
  chmod 0644 "$temporary"

  if [[ -f $destination ]] && cmp -s "$temporary" "$destination"; then
    rm -f -- "$temporary"
  else
    mv -f -- "$temporary" "$destination"
    printf 'Installed %s\n' "$name"
    [[ $name != ogm-api.socket ]] || socket_changed=1
  fi
done

"$systemctl" --user daemon-reload
if [[ -f $unit_dir/ogm-api.socket ]]; then
  units=(ogm-api.socket "${units[@]}")
  # A running API holds the ports the new socket must bind: stop both once, so `enable --now` starts them together.
  [[ -z $socket_changed ]] || "$systemctl" --user stop ogm-api.socket ogm-api
fi
"$systemctl" --user enable --now "${units[@]}"
"$systemctl" --user list-units 'ogm-*' --no-pager
