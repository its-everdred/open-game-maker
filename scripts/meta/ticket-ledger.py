#!/usr/bin/env python3
"""Every open agent ticket must be moving. Prints one STUCK line per ticket that is not; silent when all move.

Stopgap: delete this script once aiur ships the ledger (aiur-team/aiur#8394); Kevin 2026-12-01: "the sort of feature that should exist in aiur, not one off".
Kevin 2026-12-01: "how can we ... ensure you dont let any tickets fall through the cracks". Six tickets sat in
agent:error for up to 34 h and four waited in human-review for 5-18 h while every hourly pass read only alerts.
Each STUCK line needs an action in the same pass (resume, rework, merge, hold with a reason); the health audit
repeats it as PERSISTING until it clears.
"""
import json, subprocess, sys
from datetime import datetime, timezone

REPOS = ['its-everdred/open-game-maker', 'its-everdred/open-games']
SKIP = ('hold:',)
# Minutes a ticket may sit in each state without an update before it counts as stuck.
LIMITS = {'agent:error': 20, 'agent:human-review': 45, 'agent:ci-wait': 90, 'agent:ci-red': 30,
          'agent:rework': 60, 'agent:todo': 120, 'agent:in-progress': 180, 'agent:blocked': 24 * 60}
now = datetime.now(timezone.utc)
CHECKOUT = {'its-everdred/open-game-maker': '~/games/open-game-maker-2000', 'its-everdred/open-games': '~/games/open-games'}


def running(repo):
    """Tickets with a live worker are moving even if their label is old (2026-12-01: 6 of 14 STUCK lines were live)."""
    import os
    r = subprocess.run(['aiur-main', 'agents', '--json'], cwd=os.path.expanduser(CHECKOUT[repo]), stdin=subprocess.DEVNULL,
                       capture_output=True, text=True, timeout=120, env={**os.environ, 'AIUR_CONTROL_RPC_TIMEOUT_SECONDS': '90'})
    try:
        return {str(a.get('identifier')) for a in json.loads(r.stdout).get('running', [])}
    except (ValueError, AttributeError):
        return set()


def skips(repo):
    """Why the dispatcher passed over each ticket (2026-12-01: four role:ui asks sat 6 h as design_required while
    passes read them as capacity)."""
    import os, re
    r = subprocess.run(['aiur-main', 'status'], cwd=os.path.expanduser(CHECKOUT[repo]), stdin=subprocess.DEVNULL,
                       capture_output=True, text=True, timeout=120, env={**os.environ, 'AIUR_CONTROL_RPC_TIMEOUT_SECONDS': '90'})
    line = next((l for l in r.stdout.splitlines() if l.startswith('DISPATCH 20')), '')
    return dict(re.findall(r'(\d+) \(([a-z_:]+)\)', line))


for repo in REPOS:
    live = running(repo)
    skip = skips(repo)
    out = subprocess.run(['gh', 'issue', 'list', '-R', repo, '--state', 'open', '--limit', '300', '--search', 'label:agent:queued',
                          '--json', 'number,title,labels,updatedAt'], capture_output=True, text=True, timeout=120)
    if out.returncode:
        print(f'LEDGER-UNREADABLE {repo}: {out.stderr.strip()[:120]}')
        continue
    seen = set()
    for it in json.loads(out.stdout or '[]'):
        if it['number'] in seen:  # gh search pages can repeat an issue
            continue
        seen.add(it['number'])
        labels = [l['name'] for l in it['labels']]
        if str(it['number']) in live or 'agent:paused' in labels or any(l.startswith(SKIP) for l in labels):
            continue
        states = [l for l in labels if l in LIMITS]
        if not states:
            continue
        state = min(states, key=lambda s: LIMITS[s])
        # Idle since the state label was applied, not since the last update: a comment (ours or a sweeper's) moved
        # updatedAt while the ticket stayed put, which hid it from this list (2026-12-01).
        # --paginate: busy tickets have more than 100 events, and the first page held an old label (og#1205 read 514 min, really 20).
        ev = subprocess.run(['gh', 'api', '--paginate', f"repos/{repo}/issues/{it['number']}/events?per_page=100",
                             '-q', f'.[]|select(.event=="labeled" and .label.name=="{state}")|.created_at'],
                            capture_output=True, text=True, timeout=120).stdout.strip().splitlines()
        ev = ev[-1] if ev else ''
        since = ev if ev and ev != 'null' else it['updatedAt']
        age = (now - datetime.fromisoformat(since.replace('Z', '+00:00'))).total_seconds() / 60
        if age >= LIMITS[state] and state in ('agent:todo', 'agent:rework', 'agent:blocked'):
            # Waiting on an open native blocker is accounted for: name it instead of calling it stuck.
            b = subprocess.run(['gh', 'api', f"repos/{repo}/issues/{it['number']}/dependencies/blocked_by",
                                '-q', '[.[]|select(.state=="open")|.number]|map(tostring)|join(",")'],
                               capture_output=True, text=True, timeout=60).stdout.strip()
            if b:
                continue
        if age >= LIMITS[state]:
            short = 'core' if repo.endswith('open-game-maker') else 'og'
            why = f" [dispatch skips: {skip[str(it['number'])]}]" if str(it['number']) in skip else ''
            print(f"STUCK {short}#{it['number']} {state} {int(age)}m idle{why}: {it['title'][:70]}")
sys.exit(0)
