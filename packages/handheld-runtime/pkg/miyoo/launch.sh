#!/bin/sh
# The trampoline lives outside the versioned runtime it starts.
umask 077
APP_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd) || exit 1
OGM_ROOT=${OGM_ROOT:-/mnt/SDCARD/OGM}
export OGM_ROOT OGM_APP="$APP_DIR"
runtime="$OGM_ROOT/runtime"

read_pointer() {
    value=$(head -n 1 "$1" 2>/dev/null) || return 1
    case $value in
        ''|.*|*.|*[!a-zA-Z0-9._+-]*) return 1 ;;
    esac
    printf '%s\n' "$value"
}

write_pointer() {
    printf '%s\n' "$2" > "$runtime/$1.tmp" &&
        mv -f "$runtime/$1.tmp" "$runtime/$1"
}

record_bad() {
    {
        printf '%s\n' "$1"
        if [ -f "$runtime/bad" ]; then
            awk -v failed="$1" 'NF && $0 != failed' "$runtime/bad"
        fi
    } > "$runtime/bad.tmp" && mv -f "$runtime/bad.tmp" "$runtime/bad"
}

pending_for() {
    [ -n "$1" ] && [ -f "$runtime/pending" ] || return 1
    pending_version=$(sed -n '2p' "$runtime/pending")
    # One-line counters from older downloads apply to the selected runtime.
    [ -z "$pending_version" ] || [ "$pending_version" = "$1" ]
}

rollback() {
    [ -n "$previous" ] && [ "$previous" != "$current" ] &&
        [ -f "$runtime/$previous/run.sh" ] || return 1
    record_bad "$current" && write_pointer current "$previous" || return 1
    # Keep the rollback pointer durable before clearing the trial marker.
    sync || return 1
    rm -f "$runtime/pending" || return 1
    printf '%s rolled back %s -> %s\n' "$(date +%s)" "$current" "$previous" >> "$runtime/rollback.log"
    version=$previous
}

select_runtime() {
    current=$(read_pointer "$runtime/current") || current=
    previous=$(read_pointer "$runtime/previous") || previous=
    version=$current
    if [ -n "$current" ] && grep -Fxq -e "$current" "$runtime/bad" 2>/dev/null; then
        rollback || return 1
    elif pending_for "$current"; then
        attempts=$(head -n 1 "$runtime/pending")
        case $attempts in
            2)
                rollback || return 1
                ;;
            *)
                next=1
                [ "$attempts" != 1 ] || next=2
                # A crash or power loss in the trial must still spend this attempt.
                write_pointer pending "$(printf '%s\n%s' "$next" "$current")" && sync || return 1
                # A missing run.sh is also a failed start.
                return 0
                ;;
        esac
    fi
    if [ -z "$version" ] || [ ! -f "$runtime/$version/run.sh" ]; then
        version=$previous
    fi
    [ -n "$version" ] && [ -f "$runtime/$version/run.sh" ]
}

while :; do
    select_runtime || {
        printf 'OGM: no installed runtime selected\n' >&2
        exit 1
    }
    status=0
    sh "$runtime/$version/run.sh" "$@" || status=$?
    if [ "$status" -eq 75 ] ||
        { [ "$status" -ne 0 ] && [ "$version" = "$current" ] && pending_for "$version"; }; then
        continue
    fi
    exit "$status"
done
