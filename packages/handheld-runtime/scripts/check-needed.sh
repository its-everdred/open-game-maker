#!/bin/sh
set -eu

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
    printf 'Usage: %s <armhf-ogmrt> [runtime-lib-dir]\n' "$0" >&2
    exit 2
fi

reader=${READELF:-readelf}
header=$(LC_ALL=C "$reader" -h -- "$1")
fail() {
    printf 'check-needed: %s: %s\n' "$1" "$2" >&2
    exit 1
}
if ! printf '%s\n' "$header" | grep -Eq 'Class: +ELF32' ||
   ! printf '%s\n' "$header" | grep -Eq 'Data: +.*little endian' ||
   ! printf '%s\n' "$header" | grep -Eq 'Machine: +ARM$' ||
   ! printf '%s\n' "$header" | grep -Eq 'Flags: +.*hard-float ABI'; then
    fail "$1" "expected a little-endian ARM hard-float ELF"
fi

if ! printf '%s\n' "$header" | grep -Eq 'Type: +(EXEC|DYN) ' ||
   printf '%s\n' "$header" | grep -Eq 'Entry point address: +0x0$'; then
    fail "$1" "expected an executable ELF"
fi
program_headers=$(LC_ALL=C "$reader" -lW -- "$1")
# Require executable code backed by bytes in the file.
if ! printf '%s\n' "$program_headers" | awk '
    $1 == "LOAD" && index($(NF - 1), "E") && $5 !~ /^0x0+$/ { found = 1 }
    END { exit !found }'; then
    fail "$1" "no executable LOAD segment"
fi
interp=$(printf '%s\n' "$program_headers" |
    sed -n 's/.*\[Requesting program interpreter: \([^]]*\)\].*/\1/p')
dynamic=$(LC_ALL=C "$reader" -d -- "$1")
needed=$(printf '%s\n' "$dynamic" | sed -n 's/.*(NEEDED).*\[\([^]]*\)\].*/\1/p')
case $interp in
    /lib/ld-linux-armhf.so.3) ;;
    '')
        [ -z "$needed" ] || fail "$1" "dynamic executable has no ARM loader"
        if printf '%s\n' "$header" | grep -Eq 'Type: +DYN ' &&
           ! printf '%s\n' "$dynamic" | grep -Eq '\(FLAGS_1\).*PIE'; then
            fail "$1" "expected a static executable or static PIE"
        fi ;;
    *) fail "$1" "unsupported ELF interpreter $interp" ;;
esac

versions=$(LC_ALL=C "$reader" -V -- "$1")
unsupported=$(printf '%s\n' "$versions" | awk '
    /Name: GLIBC_/ {
        for (i = 1; i < NF; i++)
            if ($i == "Name:" && $(i + 1) ~ /^GLIBC_/) {
                name = $(i + 1)
                version = substr(name, 7)
                split(version, parts, ".")
                if (version !~ /^[0-9]+\.[0-9]+(\.[0-9]+)?$/ || parts[1] > 2 ||
                    (parts[1] == 2 && (parts[2] > 28 || (parts[2] == 28 && parts[3]+0 > 0))))
                    print name
            }
    }')
[ -z "$unsupported" ] || fail "$1" "requires unsupported glibc symbol versions: $unsupported"

[ -n "$needed" ] || exit 0
while IFS= read -r lib; do
    case $lib in
        libc.so.6|libm.so.6|libpthread.so.0|libdl.so.2|librt.so.1|ld-linux-armhf.so.3) ;;
        ''|.*|*[!a-zA-Z0-9._+-]*)
            printf 'check-needed: invalid dependency name %s\n' "$lib" >&2
            exit 1 ;;
        *)
            if [ "$#" -ne 2 ] || [ ! -f "$2/$lib" ]; then
                printf 'check-needed: %s is neither in the firmware base set nor bundled\n' "$lib" >&2
                exit 1
            fi ;;
    esac
    printf 'NEEDED %s\n' "$lib"
done <<EOF
$needed
EOF
