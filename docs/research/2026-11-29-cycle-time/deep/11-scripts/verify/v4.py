import csv,json,re,collections,statistics as st
from datetime import datetime,timezone,timedelta
R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
SP='/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/ct'
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
prs=json.load(open(SP+'/og-prs.json'))
c=prs[0]['commits']; print(str(c)[:300])
byt=collections.defaultdict(list)
for p in prs:
    m=re.match(r'aiur/(\d+)',p['headRefName'])
    if m: byt[m.group(1)].append(p)
def cdates(p):
    out=[]
    cs=p['commits']; cs=cs.get('nodes',cs) if isinstance(cs,dict) else cs
    for x in cs:
        d=x.get('committedDate') or (x.get('commit') or {}).get('committedDate') or (x.get('commit') or {}).get('authoredDate')
        if d: out.append(T(d))
    return out
A,B=T('2026-11-22T00:00:00Z'),T('2026-11-27T00:00:00Z')
tot=0;dead=0;deadn=0;n=0;multi=collections.Counter();deadT=collections.Counter()
G=timedelta(minutes=10)
for r in csv.DictReader(open(R+'/notes/02-eff-states-games.csv')):
    s,e=T(r['start']),T(r['end'])
    if r['eff_state']!='agent:in-progress' or not(A<=s<B): continue
    h=(e-s).total_seconds()/3600; tot+=h;n+=1
    ps=byt.get(r['ticket'],[])
    merged_before=[p for p in ps if p.get('mergedAt') and T(p['mergedAt'])<=s]
    openat=[p for p in ps if T(p['createdAt'])<=s and not (p.get('mergedAt') and T(p['mergedAt'])<=s) and not (p.get('closedAt') and T(p['closedAt'])<=s)]
    made=any(s-G<=T(p['createdAt'])<=e+G for p in ps) or any(s-G<=d<=e+G for p in ps for d in cdates(p))
    if merged_before and not openat and not made:
        dead+=h;deadn+=1;deadT[r['ticket']]+=h
print(f'in-progress {tot:.0f} h, {n} turns; turns starting with every PR merged and producing no commit/PR: {deadn} turns, {dead:.0f} h = {100*dead/tot:.0f}%')
print([(k,round(v,1)) for k,v in deadT.most_common(15)])
