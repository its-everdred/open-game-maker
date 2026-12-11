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
units=(ogm-api ogm-review-watchdog ogm-rooms ogm-games ogm-commit ogm-voice-host ogm-intake ogm-drive-sync ogm-mock-broker ogm-backup.timer ogm-asset-watch.timer ogm-pack-watch.timer ogm-core-bump.timer ogm-qa-new-game.timer ogm-qa-publish-review.timer ogm-qa-game-health.timer ogm-qa-game-health-retry.timer ogm-qa-catalogue-retry.timer ogm-qa-release-health.timer ogm-milestone-unblock.timer ogm-telemetry-listen)

api_sockets=(ogm-api.socket ogm-api-public.socket)

if [[ $mode == stop ]]; then
  for socket in "${api_sockets[@]}"; do
    [[ ! -f $unit_dir/$socket ]] || units=("$socket" "${units[@]}")
  done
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

# The API sockets need its ports, which live in api.env; without them the API binds its ports itself (#2377).
env_port() {
  [[ -f $ogm_config_dir/env/api.env ]] || return 0
  sed -n "s/^$1=[\"']\{0,1\}\([0-9]\{1,5\}\)[\"']\{0,1\}\$/\1/p" "$ogm_config_dir/env/api.env" | tail -n 1
}
api_port=$(env_port OGM_API_PORT)
public_api_port=$(env_port OGM_PUBLIC_API_PORT)
sockets_changed=0

unit_sources=("$repo"/ops/systemd/*)
[[ -e ${unit_sources[0]:-} ]] || {
  printf 'no unit files found under ops/systemd\n' >&2
  exit 1
}

for source in "${unit_sources[@]}"; do
  name=${source##*/}
  if [[ $name == *.socket ]]; then
    [[ -n $api_port && -n $public_api_port ]] || {
      printf 'Skipped %s: set OGM_API_PORT and OGM_PUBLIC_API_PORT in %s and re-run setup\n' "$name" "$ogm_config_dir/env/api.env"
      continue
    }
    units=("$name" "${units[@]}")
  fi
  destination=$unit_dir/$name
  temporary=$(mktemp "$unit_dir/.$name.XXXXXX")
  sed -e "s#@REPO@#$escaped_repo#g" -e "s#@OGM_API_PORT@#$api_port#g" -e "s#@OGM_PUBLIC_API_PORT@#$public_api_port#g" \
    -e "/^\[Service\]\$/a Environment=\"PATH=$escaped_path\"" "$source" > "$temporary"
  chmod 0644 "$temporary"

  if [[ -f $destination ]] && cmp -s "$temporary" "$destination"; then
    rm -f -- "$temporary"
  else
    mv -f -- "$temporary" "$destination"
    printf 'Installed %s\n' "$name"
    [[ $name != *.socket ]] || sockets_changed=1
  fi
done

"$systemctl" --user daemon-reload
# A running API still holds its ports, so a new, changed or inactive (an earlier run failed) socket can only bind once
# the API stops.
if [[ -n $api_port && -n $public_api_port ]]; then
  for socket in "${api_sockets[@]}"; do
    "$systemctl" --user is-active --quiet "$socket" || sockets_changed=1
  done
fi
[[ $sockets_changed -eq 0 ]] || "$systemctl" --user stop ogm-api.service "${api_sockets[@]}"
"$systemctl" --user enable --now "${units[@]}"
"$systemctl" --user list-units 'ogm-*' --no-pager
