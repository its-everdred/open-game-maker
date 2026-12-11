#!/usr/bin/env python3
"""Deploy reconciler (core #1594): publish every Open-Games game whose live build is behind main.

Desired state is open-games main; actual state is the game's last exit=0 line in the publish ledger
(publishes.ndjson, written by og-publish.sh, core #1593). A game is behind when the affected-games selector
(the same one og-batch uses: the game's folder, its lockfile importer, or a shared change) picks it between the
published sha and main. One publish per game at a time (og-publish.sh's per-game lock); a game whose publish failed
RECONCILE_MAX_FAILS times at this main is left alone and reported once as RECONCILE-STUCK.

Prints one line per action: `RECONCILE publish <slug> <from>-><to>`, `RECONCILE skip <slug> <why>` or
`RECONCILE-STUCK <slug> ...`. Exit 0 unless the reconciler itself could not read main.

Each pass first runs merge-untested.py (core #2240: flag a main merge with no local-CI pass, MERGE-UNTESTED lines),
whose failure never stops the reconcile.

Env: OGM_OPEN_GAMES (checkout), OGM_PUBLISH_LEDGER, OGM_EXECUTOR (dir with og-publish.sh and its locks),
OGM_AFFECTED_GAMES (selector .ts), OGM_RECONCILE_INBOX (file for RECONCILE-STUCK lines), RECONCILE_GRACE_S
(leave a merge this young to the merge script's own publish; default 600), RECONCILE_MAX_FAILS (default 3).
"""
import fcntl, json, os, re, subprocess, sys, time

HOME = os.path.expanduser('~')
OG = os.environ.get('OGM_OPEN_GAMES') or f'{HOME}/games/open-games'
LEDGER = os.environ.get('OGM_PUBLISH_LEDGER') or f'{HOME}/.local/state/ogm/publishes.ndjson'
EXEC = os.environ.get('OGM_EXECUTOR') or f'{HOME}/.aiur/repo/its-everdred/open-game-maker-2000/executor'
SELECTOR = os.environ.get('OGM_AFFECTED_GAMES') or os.path.join(
    os.path.dirname(os.path.abspath(__file__)), '..', 'patches', 'og-affected-games.ts')
INBOX = os.environ.get('OGM_RECONCILE_INBOX', '')
STATE = os.environ.get('OGM_RECONCILE_STATE') or f'{HOME}/.local/state/ogm/reconcile-stuck.json'
GRACE = int(os.environ.get('RECONCILE_GRACE_S', '600'))
MAX_FAILS = int(os.environ.get('RECONCILE_MAX_FAILS', '3'))
MAIN_REF = 'refs/remotes/reconcile/main'   # own ref: og-local-ci fetches PR heads into this checkout (#1590)


def git(*a):
    return subprocess.run(['git', '-C', OG, *a], capture_output=True, text=True)


def ledger():
    out = []
    try:
        with open(LEDGER, errors='ignore') as f:
            for line in f:
                try:
                    e = json.loads(line)
                    out.append((float(e['ended']), len(out), str(e['slug']), int(e['exit']), e.get('sha') or ''))
                except (ValueError, KeyError, TypeError):
                    continue
    except FileNotFoundError:
        pass
    # Ledger order breaks ties: two publishes can end in the same second.
    return [(t, slug, rc, sha) for t, _, slug, rc, sha in sorted(out)]


def publishing(slug):
    """True while og-publish.sh holds (or waits behind) this game's lock."""
    path = os.path.join(EXEC, f'.og-publish-game-{slug}.lock')
    if not os.path.exists(path):
        return False
    with open(path, 'a') as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            return True
        fcntl.flock(f, fcntl.LOCK_UN)
    return False


_affected = {}


def affected(base, head):
    if base not in _affected:
        env = dict(os.environ)
        env.setdefault('NODE_PATH', f'{HOME}/ogm-stack/packages/gm-cli/node_modules')
        r = subprocess.run(['node', SELECTOR, OG, base, head], capture_output=True, text=True, env=env)
        _affected[base] = set(r.stdout.split()[1:]) if r.returncode == 0 else None
    return _affected[base]


def main():
    dry = '--dry-run' in sys.argv[1:]
    try:
        subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'merge-untested.py'),
                        *(['--dry-run'] if dry else [])], timeout=600)
    except subprocess.TimeoutExpired:
        print('MERGE-UNTESTED-ERROR check timed out', file=sys.stderr)
    fetch = git('-c', 'credential.helper=!gh auth git-credential', 'fetch', '-q', '--no-write-fetch-head',
                'https://github.com/its-everdred/open-games', f'+main:{MAIN_REF}')
    if fetch.returncode:
        sys.exit(f'RECONCILE-ERROR fetch of open-games main failed: {fetch.stderr.strip()}')
    main_sha = git('rev-parse', MAIN_REF).stdout.strip()
    tree = git('ls-tree', '-r', '--name-only', MAIN_REF, '--', 'games').stdout.splitlines()
    games = sorted(p.split('/')[1] for p in tree if re.fullmatch(r'games/[^/]+/package\.json', p))
    if not games:
        sys.exit('RECONCILE-ERROR no games on open-games main')
    main_age = time.time() - int(git('log', '-1', '--format=%ct', MAIN_REF).stdout.strip() or 0)
    entries = ledger()
    try:
        stuck = json.load(open(STATE))
    except (OSError, ValueError):
        stuck = {}
    reported = dict(stuck)
    for g in games:
        mine = [e for e in entries if e[1] == g]
        good = [i for i, e in enumerate(mine) if e[2] == 0 and e[3]]
        have = mine[good[-1]][3] if good else ''
        if have and git('cat-file', '-e', f'{have}^{{commit}}').returncode == 0:
            picked = affected(have, main_sha)
            if picked is None:
                print(f'RECONCILE skip {g} selector failed for {have[:9]}..{main_sha[:9]}')
                continue
            if g not in picked:
                stuck.pop(g, None)
                continue
        # Behind (or never published, or its published sha is unknown here).
        if main_age < GRACE:
            print(f'RECONCILE skip {g} main is {int(main_age)} s old; the merge script publishes it')
            continue
        if publishing(g):
            print(f'RECONCILE skip {g} a publish is running')
            continue
        since = mine[good[-1] + 1:] if good else mine
        fails = sum(1 for e in since if e[2] != 0 and e[3] == main_sha)
        if fails >= MAX_FAILS:
            line = f'RECONCILE-STUCK {g} {fails} failed publishes at main {main_sha[:9]}; last good {have[:9] or "never"}'
            print(line)
            if reported.get(g) != main_sha and INBOX and not dry:
                with open(INBOX, 'a') as f:
                    f.write(f'- {time.strftime("%H:%MZ", time.gmtime())} {line} (executor/og-publish-{g}-*.log)\n')
            stuck[g] = main_sha
            continue
        print(f'RECONCILE publish {g} {have[:9] or "never"}->{main_sha[:9]}')
        if not dry:
            # og-publish.sh publishes origin main (not main_sha) and records its own ledger line.
            with open(os.path.join(EXEC, f'og-publish-{g}-reconcile.log'), 'a') as log:
                subprocess.run([os.path.join(EXEC, 'og-publish.sh'), g], stdout=log, stderr=subprocess.STDOUT)
    if not dry and stuck != reported:
        os.makedirs(os.path.dirname(STATE), exist_ok=True)
        tmp = STATE + ".tmp"
        with open(tmp, 'w') as f:
            json.dump(stuck, f)
        os.replace(tmp, STATE)


if __name__ == '__main__':
    main()
