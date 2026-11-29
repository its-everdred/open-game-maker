import csv,json,os,collections,re,bisect
from datetime import datetime,timezone
H=os.path.expanduser('~'); C=H+'/.cache/ogm-cycle-time/19'
D='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time/data'
EX=H+'/.aiur/repo/its-everdred/open-game-maker-2000/executor'
def T(s):
    if not s: return None
    return datetime.fromisoformat(s[:19]).replace(tzinfo=timezone.utc).timestamp()
def q(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else float('nan')
ev=collections.defaultdict(list)
for l in open(C+'/events.ndjson'):
    r,tk,t,name,txt=json.loads(l); ev[(r,tk)].append((T(t),name,txt))
for k in ev: ev[k].sort()
picks=json.load(open(C+'/picks.json')); pk=collections.Counter()
for p in picks:
    if p['ticket']: pk[('games' if p['repo']=='open-games' else 'core',p['ticket'])]+=1
st=collections.defaultdict(list)
for l in open(EX+'/host-steps.log',errors='replace'):
    m=re.match(r'(2026-\S+Z) stills #(\d+) (\S+)',l)
    if m: st[int(m.group(2))].append(T(m.group(1)))
for repo in ('games','core'):
    rows=[r for r in csv.DictReader(open(f'{D}/ledger-{repo}.csv')) if r['merged'] and r['filed']>='2026-11-15' and r['dispatched']]
    print('=====',repo,'tickets filed in window, dispatched and merged:',len(rows))
    def f(r,c):
        try: return float(r[c])
        except: return None
    groups={'fast (filed->merged <= 8 h)':[r for r in rows if (f(r,'h_filed_merged') or 1e9)<=8],'slow (> 8 h)':[r for r in rows if (f(r,'h_filed_merged') or 0)>8]}
    for g,rs in groups.items():
        print('--',g,len(rs))
        for c in ['h_filed_merged','h_filed_todo','h_todo_dispatched','h_dispatched_pr','h_pr_ready','h_ready_green','h_green_merged','h_merged_published','lh_in_progress','lh_human_review','lh_rework','lh_ci_wait','rework_rounds','dispatches','ci_attempts','prs']:
            v=[f(r,c) for r in rs if f(r,c) is not None]
            if v: print(f'   {c:22s} n={len(v):3d} med={q(v,.5):6.2f} p75={q(v,.75):6.2f} p90={q(v,.9):6.2f} mean={sum(v)/len(v):6.2f}')
        # events-based
        hr=[];rw=[];ipn=[];stn=[];kv=[];wait_first=[];active=[];span=[]
        for r in rs:
            k=(repo,int(r['ticket'])); m=T(r['merged']); d=T(r['dispatched'])
            es=[e for e in ev.get(k,[]) if e[0]<=m+60]
            hr.append(sum(1 for e in es if e[1].endswith('agent.human-review')))
            rw.append(sum(1 for e in es if e[1].endswith('agent.rework')))
            ipn.append(sum(1 for e in es if e[1].endswith('agent.in-progress')))
            stn.append(sum(1 for t in st.get(int(r['ticket']),[]) if t<=m) if repo=='games' else 0)
            kv.append(pk[k])
            # active time: sum gaps <5min between consecutive agent actions
            ac=[e[0] for e in es if e[1].startswith('agent.') and e[0]>=d-60]
            a=sum(min(b-a_,300) for a_,b in zip(ac,ac[1:]) if b-a_<300)
            if ac: active.append(a/3600); span.append((m-d)/3600)
        for nm,v in [('human-review entries',hr),('rework labels',rw),('in-progress labels (turns)',ipn),('host stills runs',stn),('Kevin picks on ticket',kv),('agent active h (gaps<5min)',active),('dispatch->merge h',span)]:
            print(f'   {nm:28s} med={q(v,.5):6.2f} p75={q(v,.75):6.2f} p90={q(v,.9):6.2f} mean={sum(v)/max(1,len(v)):6.2f}')
        if active: print(f'   active share of dispatch->merge: median {q([a/s for a,s in zip(active,span) if s>0],.5)*100:.0f}%  sum-based {100*sum(active)/sum(span):.0f}%')
        print('   tickets with >=1 Kevin pick:',sum(1 for x in kv if x),'of',len(rs))
