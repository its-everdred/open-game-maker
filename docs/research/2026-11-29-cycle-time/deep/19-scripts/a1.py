import json,os,collections,statistics as st,bisect
from datetime import datetime,timezone
H=os.path.expanduser('~'); C=H+'/.cache/ogm-cycle-time/19'
def T(s): return datetime.fromisoformat(s[:19]).replace(tzinfo=timezone.utc).timestamp()
ev=collections.defaultdict(list)
for l in open(C+'/events.ndjson'):
    r,tk,t,name,txt=json.loads(l); ev[(r,tk)].append((T(t),name,txt))
for k in ev: ev[k].sort()
def q(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else float('nan')
def show(name,a,unit=60):
    a=[x/unit for x in a]
    print(f"{name}: n={len(a)} med={q(a,.5):.1f} p75={q(a,.75):.1f} p90={q(a,.9):.1f} max={max(a) if a else 0:.0f} sum_h={sum(a)*unit/3600:.0f}")
W0=T('2026-11-15T00:00:00')
for repo in ('games','core'):
    start=[];rw=[];rw2=[]
    for (r,tk),es in ev.items():
        if r!=repo: continue
        cmd=[t for t,n,_ in es if n=='agent.command' or n.startswith('agent.progress') or n.startswith('agent.phase')]
        for t,n,_ in es:
            if t<W0: continue
            if n=='issue.label.added.agent.in-progress':
                i=bisect.bisect_right(cmd,t)
                if i<len(cmd) and cmd[i]-t<3600: start.append(cmd[i]-t)
            if n=='issue.label.added.agent.rework':
                i=bisect.bisect_right(cmd,t)
                if i<len(cmd): rw.append(cmd[i]-t)
                else: rw2.append(t)
    print('==',repo)
    show(' in-progress label -> first agent action (min)',start)
    show(' rework label -> next agent action (min)',rw)
    print('  rework labels never followed by any agent action:',len(rw2))
    for lim in (2,10,30,60,240):
        print(f'   rework->action > {lim} min: {sum(1 for x in rw if x>lim*60)} ({100*sum(1 for x in rw if x>lim*60)/len(rw):.0f}%)')
