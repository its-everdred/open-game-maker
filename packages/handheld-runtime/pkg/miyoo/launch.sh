#!/bin/sh
# OGM trampoline v1. Self-updates replace the versioned runtime.
APP_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 1
OGM_ROOT=${OGM_ROOT:-/mnt/SDCARD/OGM}
export OGM_ROOT OGM_APP="$APP_DIR"

# HX-25 adds rollback here.
select_runtime() {
    version=$(head -n 1 "$OGM_ROOT/runtime/current") || return 1
    case $version in
        ''|.*|*.|*[!a-zA-Z0-9._+-]*) return 1 ;;
    esac
    [ -f "$OGM_ROOT/runtime/$version/run.sh" ] && printf '%s\n' "$version"
}

while :; do
    version=$(select_runtime) || {
        printf 'OGM: no installed runtime selected\n' >&2
        exit 1
    }
    status=0
    sh "$OGM_ROOT/runtime/$version/run.sh" "$@" || status=$?
    [ "$status" -eq 75 ] || exit "$status"
done
