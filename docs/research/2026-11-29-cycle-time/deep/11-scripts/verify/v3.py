import csv,json,re,collections,statistics as st
from datetime import datetime,timezone,timedelta
R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
SP='/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/ct'
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
prs=json.load(open(SP+'/og-prs.json'))
print('prs',len(prs),list(prs[0].keys()))
byt=collections.defaultdict(list)
for p in prs:
    m=re.match(r'aiur/(\d+)',p['headRefName'])
    if m: byt[m.group(1)].append(p)
A,B=T('2026-11-22T00:00:00Z'),T('2026-11-27T00:00:00Z')
tot=0;n=0;afirst=0;alast_noopen=0;fromci=0;short=0
perT=collections.Counter()
rows=[r for r in csv.DictReader(open(R+'/notes/02-eff-states-games.csv'))]
rows.sort(key=lambda r:(r['ticket'],r['start']))
prev=None
for r in rows:
    s,e=T(r['start']),T(r['end'])
    if r['eff_state']=='agent:in-progress' and A<=s<B:
        h=(e-s).total_seconds()/3600; tot+=h;n+=1
        if h*60<8: short+=1
        if r['after_pr_merged']=='True': afirst+=h
        ps=byt.get(r['ticket'],[])
        # no open/unmerged PR work pending: every PR of the ticket created before s is merged or closed before s, and at least one merged; and no PR created after s
        merged_before=[p for p in ps if p.get('mergedAt') and T(p['mergedAt'])<=s]
        later=[p for p in ps if T(p['createdAt'])>s]
        openat=[p for p in ps if T(p['createdAt'])<=s and not (p.get('mergedAt') and T(p['mergedAt'])<=s) and not (p.get('closedAt') and T(p['closedAt'])<=s)]
        if merged_before and not later and not openat:
            alast_noopen+=h; perT[r['ticket']]+=h
        if prev and prev['ticket']==r['ticket'] and prev['eff_state']=='agent:ci-wait' and prev['end']==r['start']: fromci+=h
    prev=r
print(f'11-22..11-26 in-progress: {tot:.0f} slot-h over {n} turns; under 8 min: {100*short/n:.0f}%')
print(f' after FIRST merged PR (csv flag): {afirst:.0f} h {100*afirst/tot:.0f}%')
print(f' after a merge, no PR open, and no later PR ever (true dead turns, upper bound): {alast_noopen:.0f} h {100*alast_noopen/tot:.0f}%')
print(f' entered from ci-wait: {fromci:.0f} h {100*fromci/tot:.0f}%')
print(perT.most_common(12))
