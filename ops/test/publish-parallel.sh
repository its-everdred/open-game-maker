#!/usr/bin/env bash
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
patch_dir=${OG_PUBLISH_PATCH_DIR:-"$root/ops/patches"}
tmp=$(mktemp -d "${TMPDIR:-/tmp}/publish-slots.XXXXXX")
pids=()
cleanup() { for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || :; done; rm -rf "$tmp"; }
trap cleanup EXIT
wait_file() { for _ in {1..400}; do [[ -e $1 ]] && return 0; sleep .05; done; echo "timed out waiting for $1" >&2; return 1; }
start() {
  local id=$1 game=$2
  mkfifo "$tmp/release-$id"
  bash -c 'D=$1 S=$2; . "$3"; touch "$D/started-$4"; read -r _ < "$D/release-$4"' _ "$tmp" "$game" "$patch_dir/og-publish-slots.sh" "$id" &
  pids+=("$!")
}
start a alpha
start b beta
wait_file "$tmp/started-a"
wait_file "$tmp/started-b"
start c gamma
start d alpha
sleep 1.2
[[ ! -e $tmp/started-c && ! -e $tmp/started-d ]]
printf 'go\n' > "$tmp/release-b"
wait_file "$tmp/started-c"
[[ ! -e $tmp/started-d ]]
printf 'go\n' > "$tmp/release-a"
wait_file "$tmp/started-d"
printf 'go\n' > "$tmp/release-c"
printf 'go\n' > "$tmp/release-d"
wait
pids=()
# A short second worker finishing before a long first worker must free the next slot.
. "$patch_dir/og-publish-parallel.sh"
mkfifo "$tmp/release-slow" "$tmp/release-fast"
og_publish_one() { touch "$tmp/started-$1"; case $1 in slow|fast) read -r _ < "$tmp/release-$1";; esac; touch "$tmp/done-$1"; }
og_publish_parallel slow fast next &
pids+=("$!")
wait_file "$tmp/started-slow"
wait_file "$tmp/started-fast"
printf 'go\n' > "$tmp/release-fast"
wait_file "$tmp/started-next"
[[ ! -e $tmp/done-slow ]]
printf 'go\n' > "$tmp/release-slow"
wait "${pids[0]}"
pids=()
[[ -e $tmp/done-next ]]
# wait -n can unset the completion variable when no child is waitable.
(
  og_publish_one() { :; }
  wait() {
    if [[ ${1:-} == -n ]]; then unset -v "$3"; return 127; fi
    builtin wait "$@"
  }
  og_publish_parallel one two three
)
echo 'parallel publish tests passed'
