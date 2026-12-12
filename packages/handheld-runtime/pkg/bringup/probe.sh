#!/bin/sh
# Collect device-only observations outside the JavaScript filesystem jail.
set -eu
export LC_ALL=C TZ=UTC

card=$(dirname -- "$OGM_ROOT")
sysroot=
if [ "${OGM_BRINGUP_EMULATED:-0}" = 1 ]; then
    sysroot=${OGM_SYSROOT:?fixture sysroot required}
fi
fb="$sysroot/sys/class/graphics/fb0"
cpu="$sysroot/sys/devices/system/cpu/cpu0/cpufreq"
curl="$OGM_RUNTIME/bin/curl"
ca="$OGM_RUNTIME/etc/cacert.pem"
net="$sysroot/sys/class/net"

run_curl() {
    if [ "${OGM_BRINGUP_EMULATED:-0}" = 1 ] && [ -n "${OGM_EXEC_WRAPPER:-}" ]; then
        # Wrapper arguments are separated by spaces as in the Player launcher.
        set -f
        # shellcheck disable=SC2086
        $OGM_EXEC_WRAPPER "$curl" "$@"
    else
        "$curl" "$@"
    fi
}

probe() {
    name=$1
    shift
    printf '### %s\n' "$name"
    "$@" || :
    printf '\n'
}

files() {
    for path do
        printf '%s=' "${path##*/}"
        if [ -r "$path" ]; then
            cat "$path" || :
        else
            printf 'unavailable\n'
        fi
    done
}

kernel() {
    if [ -n "$sysroot" ]; then
        cat "$sysroot/proc/version"
    else
        uname -a
    fi
}

firmware() {
    printf 'name=%s\n' "$OGM_FIRMWARE"
    case $OGM_FIRMWARE in
        spruce) version_file="$card/spruce/spruce" ;;
        onion) version_file="$card/.tmp_update/onionVersion" ;;
        minui) version_file="$card/.system/miyoomini/version.txt" ;;
        *) version_file="$OGM_RUN/fw.txt" ;;
    esac
    if [ -s "$version_file" ]; then
        printf 'version=%s\n' "$(head -n 1 "$version_file")"
    fi
}

firmware_version() {
    if [ -x "$sysroot/etc/fw_printenv" ]; then
        "$sysroot/etc/fw_printenv" miyoo_version
    else
        printf 'fw_printenv unavailable\n'
    fi
}

wifi() {
    if [ -d "$net/wlan0" ]; then
        printf 'wlan0=1\n'
        files "$net/wlan0/operstate"
    else
        printf 'wlan0=0\n'
    fi
    if [ -n "$ip" ]; then
        printf 'ip=%s\n' "$ip"
    fi
    ls "$net"
}

tls_request() {
    host=$1
    status=0
    result=$(run_curl -q -sS --proto '=https' --connect-timeout 4 --max-time 8 \
        --cacert "$ca" --output /dev/null --write-out '%{http_code} %{time_total}' "$2") || status=$?
    printf '%s=%s\n%s_exit=%s\n' "$host" "$result" "$host" "$status"
}

tls() {
    if [ -z "$ip" ]; then
        printf 'skipped: wlan0 has no IPv4 address\n'
        return
    fi
    tls_request github https://github.com/
    if [ -f "$OGM_BRINGUP/config.txt" ]; then
        api=$(sed -n 's/^api=//p' "$OGM_BRINGUP/config.txt" | head -n 1)
        if printf '%s\n' "$api" | grep -Eq '^https://[[:alnum:].-]+(:[0-9]+)?$'; then
            tls_request ogm "$api/healthz"
        else
            printf 'skipped: OGM API origin absent or invalid\n'
        fi
    fi
}

audio() {
    printf 'sink=%s\n' "$OGM_AUDIO"
    if [ -n "${OGM_BRINGUP_PADSP:-}" ]; then
        printf 'padsp=%s\n' "$OGM_BRINGUP_PADSP"
    fi
    ls -l "$sysroot/dev/dsp" || :
    if [ -z "$sysroot" ]; then
        pidof audioserver || :
    fi
}

processes() {
    if [ -z "$sysroot" ]; then
        ps -o pid,vsz,comm
    else
        printf 'emulated\n'
    fi
}

ip=
if [ -z "$sysroot" ] && [ -d "$net/wlan0" ] && command -v ifconfig >/dev/null 2>&1; then
    ip=$(ifconfig wlan0 2>/dev/null |
        sed -n 's/.*inet \(addr:\)\{0,1\}\([0-9.]*\).*/\2/p' | head -n 1)
fi
{
    probe uname kernel
    probe meminfo_idle cat "$sysroot/proc/meminfo"
    probe cpuinfo cat "$sysroot/proc/cpuinfo"
    probe cpufreq files "$cpu/scaling_governor" "$cpu/scaling_cur_freq"
    probe fw firmware_version
    probe firmware firmware
    if [ -f "$card/spruce/spruce" ]; then
        probe spruce cat "$card/spruce/spruce"
    fi
    probe fb files "$fb/mode" "$fb/virtual_size" "$fb/stride" "$fb/bits_per_pixel" "$fb/modes" "$fb/pan"
    probe input cat "$sysroot/proc/bus/input/devices"
    probe df df -k "$card"
    probe date date -u +%Y-%m-%dT%H:%M:%SZ
    probe wifi wifi
    probe curl run_curl --version
    probe tls tls
    probe audio audio
    probe ps processes
} > "$OGM_BRINGUP/sys.txt" 2>&1
