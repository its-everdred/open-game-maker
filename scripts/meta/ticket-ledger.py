#!/usr/bin/env python3
"""Every open agent ticket must be moving. Prints one STUCK line per ticket that is not; silent when all move.

Stopgap: delete this script once aiur ships the ledger (aiur-team/aiur#8394); Kevin 2026-12-01: "the sort of feature that should exist in aiur, not one off".
Kevin 2026-12-01: "how can we ... ensure you dont let any tickets fall through the cracks". Six tickets sat in
agent:error for up to 34 h and four waited in human-review for 5-18 h while every hourly pass read only alerts.
Each STUCK line needs an action in the same pass (resume, rework, merge, hold with a reason); the health audit
repeats it as PERSISTING until it clears.
"""
import json, os, re, subprocess, sys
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


def pr_activity(repo):
    """Newest PR update (push, open, merge) per ticket, from aiur/<n> and aiur/<n>-<slug> branches: a worker that commits and opens
    PRs without changing its state label is moving (og#1205 read 217-282 min idle in human-review while it opened #1322 and #1333, 2026-12-02)."""
    import re
    r = subprocess.run(['gh', 'pr', 'list', '-R', repo, '--state', 'all', '--limit', '300', '--search', 'sort:updated-desc',
                        '--json', 'headRefName,updatedAt'], capture_output=True, text=True, timeout=120)
    act = {}
    for pr in json.loads(r.stdout or '[]') if not r.returncode else []:
        m = re.match(r'aiur/(\d+)(?:-|$)', pr['headRefName'])
        if m and pr['updatedAt'] > act.get(m.group(1), ''):
            act[m.group(1)] = pr['updatedAt']
    return act


def workpad_updated(repo, number):
    """When the worker last edited its Agent Workpad comment (edited in place, so updated_at, not created_at)."""
    r = subprocess.run(['gh', 'api', '--paginate', f'repos/{repo}/issues/{number}/comments?per_page=100',
                        '-q', '.[]|select(.body|startswith("## Agent Workpad"))|.updated_at'], capture_output=True, text=True, timeout=120)
    return max(r.stdout.split(), default='')


CHECKOUT = {'its-everdred/open-game-maker': os.path.expanduser('~/games/open-game-maker-2000'),
            'its-everdred/open-games': os.path.expanduser('~/games/open-games')}


def kevin_waits(repo):
    """Tickets with an open 'Needs you' Command: they wait on Kevin's review card, not on us. They print as KEVIN-WAIT, not
    STUCK, so the audit stops escalating them every hour (core#1789 and og#1253 read PERSISTING STUCK for 6 h on 2026-12-03)."""
    env = dict(os.environ, AIUR_CONTROL_RPC_TIMEOUT_SECONDS='90')
    try:
        r = subprocess.run(['aiur-main', 'commands', '--filter', 'open'], cwd=CHECKOUT[repo], env=env, stdin=subprocess.DEVNULL,
                           capture_output=True, text=True, timeout=150)
    except Exception:
        return {}
    waits = {}
    for line in r.stdout.splitlines():
        f = re.split(r'\s{2,}', line.strip())
        if f[0].startswith('dec_') and len(f) > 5 and f[1] == 'Needs you':
            t = f[5].split()[0]
            if t.isdigit():
                waits[t] = f[0]
    return waits


def carded():
    """Command ids already carded on Kevin's review page: a carded wait needs nothing from us, so it isn't printed
    (core#2008 read PERSISTING KEVIN-WAIT for 3 h on 2026-12-04 while its card sat on the page)."""
    try:
        return open(os.path.expanduser('~/.local/state/ogm/scratch/review-all/manifest.json')).read()
    except OSError:
        return ''


CARDED = carded()
for repo in REPOS:
    live = running(repo)
    kevin = kevin_waits(repo)
    skip = skips(repo)
    prs = pr_activity(repo)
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
        age = lambda t: (now - datetime.fromisoformat(t.replace('Z', '+00:00'))).total_seconds() / 60
        # Work counts as movement too: the newest PR push/open/merge on the ticket's branches, then (only for tickets still
        # over the limit, to save API calls) the newest workpad edit. Labels alone flagged a committing worker (og#1205).
        since = max(since, prs.get(str(it['number']), ''))
        if age(since) >= LIMITS[state]:
            since = max(since, workpad_updated(repo, it['number']))
        age = age(since)
        if age >= LIMITS[state] and state in ('agent:todo', 'agent:rework', 'agent:blocked'):
            # Waiting on an open native blocker is accounted for: name it instead of calling it stuck.
            b = subprocess.run(['gh', 'api', f"repos/{repo}/issues/{it['number']}/dependencies/blocked_by",
                                '-q', '[.[]|select(.state=="open")|.number]|map(tostring)|join(",")'],
                               capture_output=True, text=True, timeout=60).stdout.strip()
            if b:
                continue
        if age >= LIMITS[state] and state == 'agent:human-review' and str(it['number']) in kevin:
            if kevin[str(it['number'])] in CARDED:
                continue
            short = 'core' if repo.endswith('open-game-maker') else 'og'
            print(f"KEVIN-WAIT {short}#{it['number']} {int(age)}m (open Command; must be a card on his review page): {it['title'][:60]}")
            continue
        if age >= LIMITS[state]:
            short = 'core' if repo.endswith('open-game-maker') else 'og'
            why = f" [dispatch skips: {skip[str(it['number'])]}]" if str(it['number']) in skip else ''
            print(f"STUCK {short}#{it['number']} {state} {int(age)}m idle{why}: {it['title'][:70]}")
sys.exit(0)
