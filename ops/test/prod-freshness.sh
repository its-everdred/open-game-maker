#!/usr/bin/env bash
# prod-freshness reads its own main ref, so a PR head fetched into the shared checkout can't fake "main" (#1590).
source "$(dirname "$0")/lib.sh"

script="$(cd "$(dirname "$0")/../executor/meta" && pwd)/prod-freshness.py"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
real_git=$(command -v git)
export HOME="$tmp/home" GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
g() { "$real_git" -c user.name=t -c user.email=t@example.invalid "$@"; }

g init -q -b main "$tmp/origin"
mkdir -p "$tmp/origin/games/a"
echo '{}' >"$tmp/origin/games/a/package.json"
g -C "$tmp/origin" add -A
GIT_COMMITTER_DATE='2020-01-01T00:00:00Z' g -C "$tmp/origin" commit -qm main
echo '{"v":2}' >"$tmp/origin/games/a/package.json"
GIT_COMMITTER_DATE='2030-06-01T00:00:00Z' g -C "$tmp/origin" commit -qam pr
g -C "$tmp/origin" update-ref refs/heads/pr HEAD
g -C "$tmp/origin" update-ref refs/heads/main HEAD~1
g clone -q "$tmp/origin" "$HOME/games/open-games"

# Simulate og-local-ci fetching a PR head into the same checkout right after the script's own fetch.
mkdir -p "$tmp/bin"
cat >"$tmp/bin/git" <<EOF
#!/usr/bin/env bash
"$real_git" "\$@"; rc=\$?
if [[ " \$* " == *" fetch "* ]]; then "$real_git" -C "$HOME/games/open-games" fetch -q origin pr; fi
exit \$rc
EOF
chmod +x "$tmp/bin/git"

out=$(PATH="$tmp/bin:$PATH" python3 "$script" || true)
assert_eq "P0 a: main 01-01 00:00Z, last good publish never, failed since 0" "$out" "freshness must read main, not the PR head"
assert_eq "$(g -C "$tmp/origin" rev-parse main)" "$(g -C "$HOME/games/open-games" rev-parse refs/remotes/prod-freshness/main)" "own main ref"
echo "ok prod-freshness"
