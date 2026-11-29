import csv,re,os,statistics as st,collections,json
from datetime import datetime,timezone,timedelta
H=os.path.expanduser('~'); EX=H+'/.aiur/repo/its-everdred/open-game-maker-2000/executor'
R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
def T(s):
    if not s: return None
    return datetime.strptime(re.sub(r'\.\d+','',s.replace('+00:00','Z')),'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
M=lambda a,b:(b-a).total_seconds()/60
W0=T('2026-11-20T00:00:00Z')
eff=collections.defaultdict(list)
for r in csv.DictReader(open(R+'/notes/02-eff-states-games.csv')): eff[r['ticket']].append((T(r['start']),T(r['end']),r['eff_state'],r['after_pr_merged']))
# (a) first todo -> first in-progress
d=collections.defaultdict(list)
for n,E in eff.items():
    E.sort()
    td=next((e for e in E if e[2]=='agent:todo'),None); ip=next((e for e in E if e[2]=='agent:in-progress'),None)
    if td and ip and td[0]>=W0 and ip[0]>=td[0]: d[td[0].strftime('%m-%d')].append(M(td[0],ip[0]))
allv=[]
print('(a) first todo→first turn, games tickets by day of todo')
for k in sorted(d): v=sorted(d[k]); allv+=v; print('  ',k,'n',len(v),'median',round(st.median(v)),'p75',round(v[(3*len(v))//4]),'max',round(v[-1]))
allv.sort(); print('   all n',len(allv),'median',round(st.median(allv)),'p75',round(allv[(3*len(allv))//4]),'p90',round(allv[int(.9*len(allv))]),'sum h',round(sum(allv)/60))
# rework wait episodes (rework → in-progress) in window, before merge
rw=[]
for n,E in eff.items():
    for i,e in enumerate(E):
        if e[2]=='agent:rework' and e[0]>=W0: rw.append(M(e[0],e[1]))
rw.sort(); print('(d) rework-label episodes n',len(rw),'median',round(st.median(rw),1),'p75',round(rw[(3*len(rw))//4]),'p90',round(rw[int(.9*len(rw))]),'sum h',round(sum(rw)/60))
# (c) turns started straight from ci-wait
c=[];c120=[]
for n,E in eff.items():
    for i in range(1,len(E)):
        a,b,k,am=E[i]; pa,pb,pk,pam=E[i-1]
        if k=='agent:in-progress' and pk=='agent:ci-wait' and a>=W0:
            c.append((M(a,b),M(pa,pb),n,a,am))
            if 118<=M(pa,pb)<=123: c120.append((M(a,b),n,a))
print('(c) turns entered from ci-wait: n',len(c),'total h',round(sum(x[0] for x in c)/60,1),'median min',round(st.median([x[0] for x in c]),1),'; after_merge',sum(1 for x in c if x[4]=='True'))
print('    of which exactly ~120 min after ci-wait began: n',len(c120),'total h',round(sum(x[0] for x in c120)/60,1), 'tickets',len(set(x[1] for x in c120)))
gaps=collections.Counter(round(x[1]/10)*10 for x in c); print('    ci-wait length before the turn (10-min buckets):',sorted(gaps.items())[:16])
# (b) merge-queue wait attribution, batch era
stages=[r for r in csv.DictReader(open(R+'/notes/02b-pr-stages.csv')) if r['merge_kind']=='og-batch' and r['branch']!='executor/core-bump']
bat=[(T(r['start']),T(r['end_mtime'])) for r in csv.DictReader(open(R+'/notes/02b-batches.csv'))]
bruns=[r for r in csv.DictReader(open(R+'/notes/02b-og-merge-runs.csv')) if r['kind']=='bump-og-merge']
holds=[]
for i,r in enumerate(bruns):
    s=T(r['start']); pr=r['pr']; nxt=[T(q['start']) for q in bruns[i+1:]]
    end=None
    if pr and os.path.exists(f'{EX}/og-merge-{pr}.log'):
        mt=datetime.fromtimestamp(int(os.path.getmtime(f'{EX}/og-merge-{pr}.log')),timezone.utc)
        if mt>s: end=mt
    if nxt and (end is None or end>nxt[0]): end=nxt[0]
    if end is None: end=s+timedelta(minutes=30)
    if M(s,end)>240: end=s+timedelta(minutes=240)
    holds.append((s,end))
hs=[]
for l in open(EX+'/host-steps.log',errors='replace'):
    m=re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) (.*)',l)
    if m: hs.append((T(m.group(1)),m.group(2)))
stills=[(hs[i][0],hs[i+1][0]) for i in range(len(hs)-1) if hs[i][1].startswith('stills #')]
def cover(a,b,iv): 
    return [(max(a,s),min(b,e)) for s,e in iv if e>a and s<b]
def attribute(a,b):
    res=collections.Counter(); t=a
    while t<b:
        k='4 other (loop sleep, gh calls, gates)'
        if any(s<=t<e for s,e in bat): k='1 another batch running (CI or its publish tail)'
        elif any(s<=t<e for s,e in holds): k='2 core-bump og-merge holds the merge lock'
        elif any(s<=t<e for s,e in stills): k='3 host-steps loop inside a stills capture'
        res[k]+=1; t+=timedelta(minutes=1)
    return res
tot=collections.Counter(); per=[]; vis=0
for r in stages:
    a=T(r['ready']); b=T(r['merge_start'])
    if not a or not b or b<=a or a<T('2026-11-23T00:00:00Z'): continue
    if r['visgate']: vis+=1; continue
    c2=attribute(a,b); tot.update(c2); per.append((M(a,b),c2,r['pr']))
n=len(per); S=sum(tot.values())
print(f'(b) merge-queue wait, batch era, worker PRs without visual gate: n={n} (visgate PRs excluded: {vis}); total {S/60:.0f} h; median {st.median([p[0] for p in per]):.0f} min')
for k,v in sorted(tot.items()): print(f'    {k:55} {v/60:6.1f} h {100*v/S:4.0f} %   median per PR {st.median([p[1].get(k,0) for p in per]):.0f} min')
json.dump({'tot':tot,'n':n},open('wide.json','w'))
