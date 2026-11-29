import csv,re,os,statistics as st,collections
from datetime import datetime,timezone,timedelta
H=os.path.expanduser('~'); EX=H+'/.aiur/repo/its-everdred/open-game-maker-2000/executor'
R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
def T(s):
    if not s: return None
    return datetime.strptime(re.sub(r'\.\d+','',s.replace('+00:00','Z')),'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
M=lambda a,b:(b-a).total_seconds()/60
stages={r['pr']:r for r in csv.DictReader(open(R+'/notes/02b-pr-stages.csv'))}
bruns=[r for r in csv.DictReader(open(R+'/notes/02b-og-merge-runs.csv')) if r['kind']=='bump-og-merge' and r['start']>='2026-11-23']
print('bump runs',len(bruns),'distinct PRs',len(set(r['pr'] for r in bruns)),'no pr',sum(1 for r in bruns if not r['pr']))
bat=[(T(r['start']),T(r['end_mtime']),T(r['last_merge'])) for r in csv.DictReader(open(R+'/notes/02b-batches.csv'))]
rows=[];merged=0
for i,r in enumerate(bruns):
    s=T(r['start']);pr=r['pr'];sg=stages.get(pr)
    mg=T(sg['merged']) if sg and sg['merged'] else None
    f=f'{EX}/og-merge-{pr}.log'; end=None; ex=None
    last = not any(q['pr']==pr for q in bruns[i+1:])
    if pr and os.path.exists(f) and last:
        end=datetime.fromtimestamp(int(os.path.getmtime(f)),timezone.utc)
        t=open(f,errors='replace').read().strip().splitlines()
        ex=t[-1] if t else ''
    if mg and last: merged+=1
    rows.append((s,mg if last else None,end,pr,ex))
print('merged (last run of PR, merged on GH):',merged)
import collections
print(collections.Counter((r[4] or 'none').split(' og-merge')[0] for r in rows))
sm=[M(r[0],r[1]) for r in rows if r[1] and r[1]>r[0]]
me=[M(r[1],r[2]) for r in rows if r[1] and r[2] and r[2]>r[1]]
print('start->merged n',len(sm),'median',st.median(sm),'p90',sorted(sm)[int(.9*len(sm))])
print('merged->end n',len(me),'median',st.median(me),'max',max(me),'sum h',sum(me)/60, 'over 200:',sum(1 for x in me if x>200))
# actual lock acquire: start, or end of batch/prev bump holding at start
# pure CI time for bump: merged - max(start, end of any batch covering start, end of prev bump)
ci=[]
for i,(s,mg,end,pr,ex) in enumerate(rows):
    if not mg: continue
    acq=s
    for a,b,_ in bat:
        if a<=s<b: acq=max(acq,b)
    for s2,mg2,e2,pr2,_ in rows[:i]:
        if e2 and s2<=s<e2: acq=max(acq,e2)
    if acq<mg: ci.append(M(acq,mg))
print('bump CI after lock (est) n',len(ci),'median',st.median(ci),'p90',sorted(ci)[int(.9*len(ci))])
# attribution per minute with split
W=[]
for r in csv.DictReader(open(R+'/notes/02b-pr-stages.csv')):
    if r['merge_kind']!='og-batch' or r['branch']=='executor/core-bump' or r['visgate']: continue
    a=T(r['ready']);b=T(r['merge_start'])
    if not a or not b or b<=a or a<T('2026-11-23T00:00:00Z'): continue
    W.append((a,b,r['pr']))
tot=collections.Counter()
for a,b,pr in W:
    t=a
    while t<b:
        k='other'
        hit=[x for x in bat if x[0]<=t<x[1]]
        if hit: k='batch publish tail' if hit[0][2] and t>=hit[0][2] else 'batch CI'
        else:
            hb=[x for x in rows if x[2] and x[0]<=t<min(x[2],x[0]+timedelta(minutes=240))]
            if hb: k='bump publish' if hb[0][1] and t>=hb[0][1] else 'bump wait+CI'
        tot[k]+=1;t+=timedelta(minutes=1)
S=sum(tot.values());print('n',len(W),'total h',S/60,'median',st.median([M(a,b) for a,b,_ in W]))
for k,v in tot.most_common(): print(f'  {k:22}{v/60:7.1f} h {100*v/S:5.1f}%')
# excluding 11-28/29
