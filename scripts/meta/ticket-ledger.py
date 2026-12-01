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
for repo in REPOS:
    out = subprocess.run(['gh', 'issue', 'list', '-R', repo, '--state', 'open', '--limit', '300', '--search', 'label:agent:queued',
                          '--json', 'number,title,labels,updatedAt'], capture_output=True, text=True, timeout=120)
    if out.returncode:
        print(f'LEDGER-UNREADABLE {repo}: {out.stderr.strip()[:120]}')
        continue
    for it in json.loads(out.stdout or '[]'):
        labels = [l['name'] for l in it['labels']]
        if 'agent:paused' in labels or any(l.startswith(SKIP) for l in labels):
            continue
        states = [l for l in labels if l in LIMITS]
        if not states:
            continue
        age = (now - datetime.fromisoformat(it['updatedAt'].replace('Z', '+00:00'))).total_seconds() / 60
        state = min(states, key=lambda s: LIMITS[s])
        if age >= LIMITS[state]:
            short = 'core' if repo.endswith('open-game-maker') else 'og'
            print(f"STUCK {short}#{it['number']} {state} {int(age)}m idle: {it['title'][:70]}")
sys.exit(0)
