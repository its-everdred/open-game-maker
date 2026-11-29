import json, statistics as st, sys, os
S = '/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/ct/ledger'
d = json.load(open(S + '/ledger.json'))
out = []
P = out.append
def q(v, p):
    v = sorted(v); return v[min(len(v) - 1, int(round(p * (len(v) - 1))))]
def stats(rows, k, filt=None):
    v = [x[k] for x in rows if x.get(k) is not None and (filt is None or filt(x))]
    if not v: return None
    return len(v), st.median(v), q(v, .75), q(v, .9), max(v)
def f1(v): return '' if v is None else f'{v:.1f}'
STAGES = [('h_ask_filed', 'ask → filed (asks with a clock time)'), ('h_filed_todo', 'filed → first todo'), ('h_todo_dispatched', 'todo → dispatched'),
          ('h_dispatched_pr', 'dispatched → first PR'), ('h_pr_ready', 'PR opened → ready'), ('h_ready_cistart', 'ready → CI start'),
          ('h_ready_green', 'ready → green CI'), ('h_green_merged', 'green → merged'), ('h_merged_published', 'merged → published/deployed'),
          ('h_published_verified', 'published → prod-verified (games)'), ('h_merged_card', 'merged → Kevin-visible card'),
          ('h_filed_card', 'filed → Kevin-visible card')]
E2E = [('h_filed_merged', 'filed → merged'), ('h_filed_prod', 'filed → published/deployed'), ('h_dispatched_merged', 'dispatched → merged'), ('h_filed_closed', 'filed → closed')]
asktime = lambda x: len(x['ask']) > 10
PM = ['queued', 'todo', 'in_progress', 'ci_wait', 'human_review', 'rework', 'ci_red', 'error', 'paused', 'retrying', 'blocked', 'no_agent_label']
LH = ['ci_wait', 'human_review', 'rework', 'paused', 'error', 'ci_red', 'in_progress', 'queued_not_todo', 'todo_not_dispatched']

summary = {}
for repo, rows in d.items():
    a = [x for x in rows if x['_agent']]
    s = {'tickets': len(rows), 'agent_activity': len(a), 'filed_in_window': sum(1 for x in rows if x['filed'] >= '2026-11-15'),
         'dispatched': sum(1 for x in rows if x['dispatched']), 'with_pr': sum(1 for x in rows if x['first_pr']),
         'merged': sum(1 for x in rows if x['merged']), 'published': sum(1 for x in rows if x['published']),
         'prod_verified': sum(1 for x in rows if x['prod_verified']), 'carded': sum(1 for x in rows if x['card_visible']),
         'closed': sum(1 for x in rows if x['closed'])}
    s['e2e'] = {k: stats(rows, k) for k, _ in E2E}
    s['e2e_win'] = {k: stats(rows, k, lambda x: x['filed'] >= '2026-11-15') for k, _ in E2E}
    s['redisp_detail'] = [(x['ticket'], x['first_redispatch_after_merge_h'], x['new_pr_after_redispatch'], x['merged_pr_after_redispatch'], x['state']) for x in rows if x['redispatch_after_merge']]
    s['stages'] = {k: stats(rows, k, asktime if k == 'h_ask_filed' else None) for k, _ in STAGES}
    merged = [x for x in rows if x['merged']]
    s['premerge'] = {k: round(sum(x.get('pm_' + k, 0) for x in merged), 1) for k in PM}
    mw = [x for x in merged if x['filed'] >= '2026-11-15']
    s['premerge_win'] = {k: round(sum(x.get('pm_' + k, 0) for x in mw), 1) for k in PM}
    s['label_hours'] = {k: round(sum(x['lh_' + k] for x in rows), 1) for k in LH}
    s['redisp_merge'] = [x['ticket'] for x in rows if x['redispatch_after_merge']]
    s['redisp_close'] = [x['ticket'] for x in rows if x['redispatch_after_close']]
    s['todo_after_merge'] = [x['ticket'] for x in rows if x['todo_or_dispatch_after_merge']]
    s['rework3'] = sorted([(x['rework_rounds'], x['ticket']) for x in rows if x['rework_rounds'] >= 3], reverse=True)
    s['errors'] = sum(x['error_count'] for x in rows); s['err_tickets'] = sum(1 for x in rows if x['error_count'])
    s['dispatch_total'] = sum(x['dispatches'] for x in rows)
    summary[repo] = s

def dom(x):
    keys = ['h_filed_todo', 'h_todo_dispatched', 'h_dispatched_pr', 'h_pr_ready', 'h_ready_green', 'h_green_merged', 'h_merged_published']
    v = [(x[k], k) for k in keys if x[k] is not None]
    if not v: return ''
    top = max(v)
    lab = dict(STAGES)[top[1]].split(' (')[0]
    pm = sorted(((x.get('pm_' + k, 0) or 0, k) for k in PM), reverse=True)[0] if x['merged'] else None
    return f"{lab} {top[0]:.0f}h" + (f"; top label state {pm[1]} {pm[0]:.0f}h" if pm and pm[0] else '')

allrows = [x for r in d.values() for x in r]
slow = sorted([x for x in allrows if x['h_filed_merged'] is not None], key=lambda x: -(x['h_filed_prod'] or x['h_filed_merged']))
json.dump({'summary': summary, 'slow': [(x['repo'], x['ticket'], x['title'], x['game'], x['h_filed_merged'], x['h_filed_prod'], dom(x)) for x in slow[:25]]},
          open(S + '/summary.json', 'w'), indent=1, default=str)

# ---------- markdown ----------
rn = {'core': 'core (open-game-maker)', 'games': 'games (open-games)'}
P('# Ticket ledger: where cycle time goes (2026-11-15 to 2026-11-29)\n')
P('Every issue in the two repos that was created or closed from 2026-11-15T00:00Z to 2026-11-29 ~18:30Z. Hours; p75/p90 by nearest rank.\n')
P('## End to end\n')
P('| repo | measure | n | median | p75 | p90 | max |'); P('|---|---|---|---|---|---|---|')
for repo, s in summary.items():
    for k, lab in E2E:
        v = s['e2e'][k]
        if v: P(f'| {repo} | {lab} | {v[0]} | {f1(v[1])} | {f1(v[2])} | {f1(v[3])} | {f1(v[4])} |')
        v = s['e2e_win'][k]
        if v: P(f'| {repo} | {lab}, filed in window only | {v[0]} | {f1(v[1])} | {f1(v[2])} | {f1(v[3])} | {f1(v[4])} |')
P('')
P('Where time goes before merge (merged tickets; each hour from filing to merge counted once, under the highest-priority agent label then on: error > paused/parked > in-progress > ci-red > rework > human-review > ci-wait > retrying > todo > queued > blocked > none):\n')
P('| repo | ' + ' | '.join(PM) + ' |'); P('|---|' + '---|' * len(PM))
for repo, s in summary.items():
    tot = sum(s['premerge'].values()) or 1
    P(f'| {repo} total h | ' + ' | '.join(f"{s['premerge'][k]:.0f} ({100*s['premerge'][k]/tot:.0f}%)" for k in PM) + ' |')
    tw = sum(s['premerge_win'].values()) or 1
    P(f'| {repo} filed in window, total h | ' + ' | '.join(f"{s['premerge_win'][k]:.0f} ({100*s['premerge_win'][k]/tw:.0f}%)" for k in PM) + ' |')
P('')
P('## Headline counts\n')
P('| repo | tickets | filed in window | any agent activity | dispatched | with PR | merged | published/deployed | prod-verified | Kevin-visible card | closed | dispatches | agent:error adds |')
P('|---|' + '---|' * 12)
for repo, s in summary.items():
    P(f"| {repo} | {s['tickets']} | {s['filed_in_window']} | {s['agent_activity']} | {s['dispatched']} | {s['with_pr']} | {s['merged']} | {s['published']} | {s['prod_verified']} | {s['carded']} | {s['closed']} | {s['dispatch_total']} | {s['errors']} |")
P('')
P('## Stages\n')
P('| stage | repo | n | median | p75 | p90 | max |'); P('|---|---|---|---|---|---|---|')
for k, lab in STAGES:
    for repo, s in summary.items():
        v = s['stages'][k]
        if v: P(f'| {lab} | {repo} | {v[0]} | {f1(v[1])} | {f1(v[2])} | {f1(v[3])} | {f1(v[4])} |')
P('')
P('Total hours tickets spent carrying each label (overlapping labels each counted; to close or now):\n')
P('| repo | ' + ' | '.join(LH) + ' |'); P('|---|' + '---|' * len(LH))
for repo, s in summary.items():
    P(f'| {repo} | ' + ' | '.join(f"{s['label_hours'][k]:.0f}" for k in LH) + ' |')
P('')
P('## Loops and rework\n')
for repo, s in summary.items():
    P(f"- {repo}: dispatched again after its PR merged: {len(s['redisp_merge'])} tickets ({', '.join('#'+str(n) for n in s['redisp_merge'][:15])}{' …' if len(s['redisp_merge'])>15 else ''}); "
      f"dispatched after the issue was first closed: {len(s['redisp_close'])} ({', '.join('#'+str(n) for n in s['redisp_close'][:15])}{' …' if len(s['redisp_close'])>15 else ''}).")
    nd = [t for t in s['redisp_detail'] if not t[2]]
    P(f"- {repo}: of those re-dispatched after merge, {len(s['redisp_detail'])-len(nd)} went on to open another PR (a planned next rung or follow-up on the same ticket); {len(nd)} opened none ({', '.join('#'+str(t[0]) for t in nd)}).")
    P(f"- {repo}: 3+ rework rounds: {len(s['rework3'])} tickets ({', '.join(f'#{n} ×{c}' for c, n in s['rework3'][:20])}{' …' if len(s['rework3'])>20 else ''}).")
P('')
P('## 25 slowest tickets (filed → published, else filed → merged)\n')
P('| repo | # | title | game | filed→merged | filed→prod | todo→disp | disp→PR | PR→ready | ready→green | green→merged | merged→prod | rework | dispatches | dominant |')
P('|---|' + '---|' * 14)
for x in slow[:25]:
    P(f"| {x['repo']} | {x['ticket']} | {x['title'][:60].replace('|','/')} | {x['game']} | {f1(x['h_filed_merged'])} | {f1(x['h_filed_prod'])} | {f1(x['h_todo_dispatched'])} | {f1(x['h_dispatched_pr'])} | {f1(x['h_pr_ready'])} | {f1(x['h_ready_green'])} | {f1(x['h_green_merged'])} | {f1(x['h_merged_published'])} | {x['rework_rounds']} | {x['dispatches']} | {dom(x)} |")
P('')
P('## Every ticket with agent activity\n')
P('Columns are hours. `ask` is the date (and time) the body says Kevin asked. Blank = unknown or did not happen. Full timestamps are in the CSVs.\n')
P('| repo | # | title | game | ask | filed→todo | todo→disp | disp→PR | PR→ready | ready→green | green→merged | merged→prod | prod→verified | merged→card | filed→merged | rw | disp | err |')
P('|---|' + '---|' * 17)
for repo, rows in d.items():
    for x in sorted([x for x in rows if x['_agent']], key=lambda x: x['ticket']):
        P(f"| {repo} | {x['ticket']} | {x['title'][:48].replace('|','/')} | {x['game']} | {x['ask'][5:16].replace('T',' ')} | {f1(x['h_filed_todo'])} | {f1(x['h_todo_dispatched'])} | {f1(x['h_dispatched_pr'])} | {f1(x['h_pr_ready'])} | {f1(x['h_ready_green'])} | {f1(x['h_green_merged'])} | {f1(x['h_merged_published'])} | {f1(x['h_published_verified'])} | {f1(x['h_merged_card'])} | {f1(x['h_filed_merged'])} | {x['rework_rounds']} | {x['dispatches']} | {x['error_count']} |")
open(S + '/tables.md', 'w').write('\n'.join(out) + '\n')
print(json.dumps({r: {k: v for k, v in s.items() if k in ('e2e_win','redisp_detail')} for r, s in summary.items()}, default=str)[:6000])
for k, _ in STAGES:
    print(k, {r: s['stages'][k] for r, s in summary.items()})
for x in slow[:15]: print(x['repo'], x['ticket'], x['title'][:50], x['game'], x['h_filed_merged'], x['h_filed_prod'], '|', dom(x))
