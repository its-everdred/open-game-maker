import json,os,collections,re,bisect,time
from datetime import datetime,timezone
H=os.path.expanduser('~'); C=H+'/.cache/ogm-cycle-time/19'
EX=H+'/.aiur/repo/its-everdred/open-game-maker-2000/executor'
def T(s): return datetime.fromisoformat(s[:19]).replace(tzinfo=timezone.utc).timestamp()
def q(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else float('nan')
def show(name,a):
    a=[x/60 for x in a]
    print(f"{name}: n={len(a)} med={q(a,.5):.0f} p75={q(a,.75):.0f} p90={q(a,.9):.0f} max={max(a) if a else 0:.0f} min; total {sum(a)/60:.0f} h")
ev=collections.defaultdict(list)
for l in open(C+'/events.ndjson'):
    r,tk,t,name,txt=json.loads(l); ev[(r,tk)].append((T(t),name,txt))
for k in ev: ev[k].sort()
act={k:[t for t,n,_ in es if n=='agent.command' or n.startswith('agent.')] for k,es in ev.items()}
lab=lambda k,name:[t for t,n,_ in ev.get(k,[]) if n=='issue.label.added.agent.'+name]
push=lambda k:[t for t,n,_ in ev.get(k,[]) if n=='branch.push']
picks=json.load(open(C+'/picks.json'))
neg=re.compile(r'change|revise|dislike|neither|none|note|unclear',re.I)
print('== Kevin pick -> worker')
for period,(a,b) in {'11-18..11-20 (hand relay)':('2026-11-18','2026-11-20T12'),'11-20..11-26 (60 s relay agent)':('2026-11-20T12','2026-11-26'),'11-26..11-29':('2026-11-26','2026-11-30')}.items():
    d1=[];d2=[];no=0;tot=0
    for p in picks:
        t=p['at']/1000
        if not(T(a+'T00:00:00' if len(a)==10 else a+':00:00')<=t<T(b+'T00:00:00' if len(b)==10 else b+':00:00')): continue
        if not p['ticket']: continue
        ch=p['choice'] if isinstance(p['choice'],str) else 'multi'
        if not ((p.get('note') or '').strip() or neg.search(ch)): continue
        k=('games' if p['repo']=='open-games' else 'core',p['ticket']); tot+=1
        rw=lab(k,'rework'); i=bisect.bisect_left(rw,t-5)
        ac=act.get(k,[]); j=bisect.bisect_left(ac,t)
        if j<len(ac) and ac[j]-t<48*3600: d2.append(ac[j]-t)
        else: no+=1
        if i<len(rw) and rw[i]-t<48*3600: d1.append(rw[i]-t)
    print(period,'verdicts with a note or change:',tot,'| no worker action within 48 h:',no)
    show('   pick -> rework label',d1); show('   pick -> first worker action',d2)
# stills
print('== host stills')
st=[]
for l in open(EX+'/host-steps.log',errors='replace'):
    m=re.match(r'(2026-\S+Z) stills #(\d+) (\S+)',l)
    if m: st.append((int(m.group(2)),m.group(3),T(m.group(1))))
first={}
cnt=collections.Counter()
for n,h,t in st:
    cnt[(n,h)]+=1
    first.setdefault((n,h),t)
print('stills runs',len(st),'distinct (ticket, head)',len(first),'tickets',len({n for n,_ in first}))
rep=[v for v in cnt.values()]
print('runs per head: 1x',sum(1 for v in rep if v==1),'2x',sum(1 for v in rep if v==2),'3+',sum(1 for v in rep if v>=3),'max',max(rep))
lag=[]
for (n,h),t in first.items():
    if t<T('2026-11-15T00:00:00'): continue
    ps=push(('games',n)); i=bisect.bisect_right(ps,t)-1
    if i>=0 and t-ps[i]<24*3600: lag.append(t-ps[i])
show(' last push -> first host stills run for that head',lag)
per=collections.Counter(n for (n,h) in first)
v=sorted(per.values()); print(' heads with stills per ticket: median',q(v,.5),'p90',q(v,.9),'max',v[-1], 'top',per.most_common(8))
by=collections.Counter(time.strftime('%m-%d',time.gmtime(t)) for _,_,t in st); print(sorted(by.items()))
# post-merge nudge -> noop
cm=json.load(open(C+'/exec-classified.json')); allc=json.load(open(C+'/comments.json'))
noop=collections.defaultdict(list)
for c in allc:
    if c['k']=='noop-limit': noop[(c['repo'],c['n'])].append(T(c['at']))
A=[c for c in cm if c['cls'].startswith('A ')]
hit=0;turns=0
for c in A:
    t=T(c['at']); k=(c['repo'],c['n'])
    if any(0<x-t<3*3600 for x in noop[k]): hit+=1
    ac=act.get(k,[]); i=bisect.bisect_left(ac,t)
    if i<len(ac) and ac[i]-t<3600: turns+=1
print('== post-merge "post the review round" nudges',len(A),'| followed by worker activity <1h:',turns,'| followed by a no-op-limit comment <3h:',hit)
B=[c for c in cm if c['cls'].startswith('B ')]
print('no-media bounces',len(B), collections.Counter(c['at'][:10] for c in B))
print('noop-limit comments by repo',collections.Counter(c['repo'] for c in allc if c['k']=='noop-limit'), 'tickets',len(noop))
print(' top',sorted(((len(v),k) for k,v in noop.items()),reverse=True)[:12])
