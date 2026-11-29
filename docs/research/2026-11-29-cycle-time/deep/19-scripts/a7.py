import json,os,collections,csv
from datetime import datetime,timezone
C=os.path.expanduser('~/.cache/ogm-cycle-time/19')
D='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time/data'
def T(s): return datetime.fromisoformat(s[:19]).replace(tzinfo=timezone.utc).timestamp() if s else None
def q(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else float('nan')
ev=collections.defaultdict(list)
for l in open(C+'/events.ndjson'):
    r,tk,t,name,txt=json.loads(l)
    if name.startswith('issue.label.added.agent.'): ev[(r,tk)].append((T(t),name.rsplit('.',1)[1]))
merged={}
for repo in ('games','core'):
    for r in csv.DictReader(open(f'{D}/ledger-{repo}.csv')):
        if r['merged']: merged[(repo,int(r['ticket']))]=T(r['merged'])
NOW=T('2026-11-29T19:00:00')
for repo in ('games','core'):
    for per,(a,b) in {'11-15..11-25':(T('2026-11-15T00:00:00'),T('2026-11-26T00:00:00')),'11-26..11-29':(T('2026-11-26T00:00:00'),NOW)}.items():
        res=collections.defaultdict(list); open_=[]
        for k,es in ev.items():
            if k[0]!=repo: continue
            es.sort()
            for i,(t,l) in enumerate(es):
                if l!='human-review' or not(a<=t<b): continue
                if k in merged and t>merged[k]: continue   # pre-merge only
                if i+1<len(es): res[es[i+1][1]].append(es[i+1][0]-t)
                else: open_.append(NOW-t)
        allv=[x for v in res.values() for x in v]
        print(f'== {repo} {per}: pre-merge human-review stays n={len(allv)} med={q(allv,.5)/60:.0f} min p75={q(allv,.75)/60:.0f} p90={q(allv,.9)/60:.0f} total={sum(allv)/3600:.0f} h; still open {len(open_)} ({sum(open_)/3600:.0f} h)')
        for l,v in sorted(res.items(),key=lambda x:-len(x[1])):
            print(f'     -> {l:13s} n={len(v):4d} med={q(v,.5)/60:5.0f} min p90={q(v,.9)/60:6.0f} total={sum(v)/3600:5.0f} h')
