import csv,json,re,collections
from datetime import datetime
R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
SP='/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/ct'
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
prs=json.load(open(SP+'/og-prs.json'))
import statistics
print('commit nodes per PR max',max(len(p['commits']['nodes']) for p in prs))
byt=collections.Counter()
for p in prs:
    m=re.match(r'aiur/(\d+)',p['headRefName'])
    if m and p.get('mergedAt'): byt[m.group(1)]+=1
A,B=T('2026-11-22T00:00:00Z'),T('2026-11-27T00:00:00Z')
c=collections.Counter()
for r in csv.DictReader(open(R+'/notes/02-eff-states-games.csv')):
    s,e=T(r['start']),T(r['end'])
    if r['eff_state']=='agent:in-progress' and A<=s<B and r['after_pr_merged']=='True': c[r['ticket']]+=(e-s).total_seconds()/3600
print([(k,round(v,1),'mergedPRs=%d'%byt[k]) for k,v in c.most_common(12)])
tl={}
import subprocess
