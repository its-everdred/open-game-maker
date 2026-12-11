#!/usr/bin/env bash
# The weekly pack watch must never fail silently: Codex runs first, Claude takes over when Codex fails or leaves no
# report, and a run with no report from either raises one attention line and fails the unit (core #2384).
set -euo pipefail
test_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$test_dir" rev-parse --show-toplevel)
source "$test_dir/lib.sh"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
day=$(date -u +%F)

# Fake agents: each records its call and does what $<NAME>_DOES says (report = write the dated report, fail, idle).
for name in codex claude; do
  cat > "$scratch/$name" <<SH
#!/usr/bin/env bash
printf '%s %s\n' "$name" "\$*" >> "$scratch/calls"
case \${${name^^}_DOES:-fail} in
  report) printf 'report\nstatus: complete\n' > "\$OGM_PACK_WATCH_DIR/$day.md" ;;
  partial) printf 'report\nstatus: incomplete\n' > "\$OGM_PACK_WATCH_DIR/$day.md" ;;
  # Each pass adds a line but never finishes (progress without end).
  grind) { printf 'progress %s\n' "\$RANDOM"; printf 'status: incomplete\n'; } >> "\$OGM_PACK_WATCH_DIR/$day.md" ;;
  idle) exit 0 ;;
  # Incomplete on the first call, complete on the continuation (which must name the incomplete report).
  resume) if [[ -e "\$OGM_PACK_WATCH_DIR/$day.md" ]] && [[ \$* == *'ends \`status: incomplete\`'* ]]; then
      printf 'report\nstatus: complete\n' > "\$OGM_PACK_WATCH_DIR/$day.md"
    else printf 'report\nstatus: incomplete\n' > "\$OGM_PACK_WATCH_DIR/$day.md"; fi ;;
  *) exit 3 ;;
esac
SH
  chmod +x "$scratch/$name"
done

run() {
  local case_dir=$scratch/$1
  shift
  rm -f "$scratch/calls"
  env OGM_REPO="$repo" OGM_PACK_WATCH_DIR="$case_dir" HS_ATTENTION="$case_dir.attention" \
    OGM_PACK_WATCH_CODEX="$scratch/codex" OGM_PACK_WATCH_CLAUDE="$scratch/claude" "$@" \
    "$repo/ops/bin/ogm-pack-watch" > "$case_dir.out" 2>&1
}

# Codex finishes the run: Claude is never started and nothing is raised.
run ok CODEX_DOES=report || fail 'a run with a report succeeds'
assert_grep "exit=0 pack-watch $day (codex, pass 1)" "$scratch/ok.out"
assert_eq 1 "$(wc -l < "$scratch/calls")" 'Claude is not started after a good Codex run'
assert_grep 'gm-pack-watch/SKILL.md' "$scratch/calls"
[[ ! -e $scratch/ok.attention ]] || fail 'a good run raises no attention'

# Codex exits 0 without a report (a silent no-op): Claude reruns it, isolated from the user's plugins and MCP.
run fallback CODEX_DOES=idle CLAUDE_DOES=report || fail 'Claude finishes the run when Codex leaves no report'
assert_grep "exit=0 pack-watch $day (claude, pass 1)" "$scratch/fallback.out"
assert_grep 'claude -p --setting-sources project --strict-mcp-config --no-session-persistence' "$scratch/calls"

# Neither agent produces a report: the unit fails and the Executor's inbox gets one line naming the log.
if run failed CODEX_DOES=fail CLAUDE_DOES=idle; then fail 'a run without a report must fail'; fi
assert_eq 1 "$(wc -l < "$scratch/failed.attention")" 'one attention line per failed run'
assert_grep "pack-watch $day failed" "$scratch/failed.attention"
assert_grep "$scratch/failed/$day.log" "$scratch/failed.attention"
assert_grep 'exit=3 codex' "$scratch/failed/$day.log"

# Yesterday's or this morning's report is not this run's: a rerun that writes nothing still fails.
mkdir -p "$scratch/stale" && printf 'old\n' > "$scratch/stale/$day.md" && touch -d '1 hour ago' "$scratch/stale/$day.md"
if run stale CODEX_DOES=idle CLAUDE_DOES=idle; then fail 'an old report must not pass a run that wrote nothing'; fi
assert_grep "pack-watch $day failed" "$scratch/stale.attention"

# A hung agent is cut off so the fallback and the attention line still happen inside the unit's time limit.
printf '#!/usr/bin/env bash\nsleep 30\n' > "$scratch/hang" && chmod +x "$scratch/hang"
run hung OGM_PACK_WATCH_TIMEOUT=1 OGM_PACK_WATCH_CODEX="$scratch/hang" CLAUDE_DOES=report || fail 'Claude runs after a hung Codex'
assert_grep 'exit=124 codex' "$scratch/hung/$day.log"
# A report the agent marks incomplete is not a finished run, whatever the agent's exit code (Codex exited 0 on one,
# 2026-12-11): attention names the report and the unit fails, so the next run is not assumed to start from a full sweep.
if run partial CODEX_DOES=partial; then fail 'an incomplete report must fail the run'; fi
assert_grep "$scratch/partial/$day.md" "$scratch/partial.attention"
assert_eq codex "$(cut -d' ' -f1 "$scratch/calls" | sort -u)" 'Claude does not redo the sweep of an agent that wrote a report'
assert_eq 2 "$(wc -l < "$scratch/calls")" 'a pass that leaves the report unchanged ends the run (no progress)'
assert_grep "pack-watch $day incomplete (codex, 2 passes)" "$scratch/partial.attention"

# An agent that keeps making progress gets passes up to OGM_PACK_WATCH_PASSES, then the run fails loud.
if run grind CODEX_DOES=grind OGM_PACK_WATCH_PASSES=4; then fail 'a never-finished sweep must fail'; fi
assert_eq 4 "$(wc -l < "$scratch/calls")" 'passes continue while the report changes, up to the cap'
assert_grep "pack-watch $day incomplete (codex, 4 passes)" "$scratch/grind.attention"

# Codex stops early on a partial sweep (run 1 on the NUC, 2026-12-11): a continuation pass finishes it from the report.
run resumed CODEX_DOES=resume || fail 'a continuation pass that completes the report passes the run'
assert_grep "exit=0 pack-watch $day (codex, pass 2)" "$scratch/resumed.out"
[[ ! -e $scratch/resumed.attention ]] || fail 'a run finished by a continuation raises no attention'
echo 'pack-watch: ok'
