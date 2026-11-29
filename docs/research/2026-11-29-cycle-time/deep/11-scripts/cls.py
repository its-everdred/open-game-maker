import json,csv,re,os,glob,sys,pickle,statistics as st,collections
from datetime import datetime,timezone,timedelta
import roll
H=os.path.expanduser('~'); R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
def T(s):
    if not s: return None
    return datetime.strptime(re.sub(r'\.\d+','',s.replace('+00:00','Z')),'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
sel=json.load(open('sel.json')); stages={int(r['pr']):r for r in csv.DictReader(open(R+'/notes/02b-pr-stages.csv'))}
eff=collections.defaultdict(list)
for r in csv.DictReader(open(R+'/notes/02-eff-states-games.csv')): eff[r['ticket']].append((T(r['start']),T(r['end']),r['eff_state']))
ev=pickle.load(open('ev.pkl','rb'))
M=lambda a,b:(b-a).total_seconds()/60 if a and b else None
rows=[]
for x in sel:
    n=x['ticket']; pn=int(x['prs'].split()[0]); s=stages[pn]; E=sorted(eff[n])
    filed=T(x['filed']); todo=next((a for a,b,k in E if k=='agent:todo'),None); disp=next((a for a,b,k in E if k=='agent:in-progress'),None)
    ready=T(s['ready']); bstart=T(s['merge_start']); merged=T(s['merged']); pub=T(s['first_publish_ok']); allpub=T(s['all_published']); qa=T(s['qa_done'])
    r={'ticket':n,'pr':pn,'title':x['title'][:60]}
    r['1 triage (filed→todo)']=M(filed,todo)
    r['2 dispatch wait (todo→first turn)']=M(todo,disp)
    # between disp and ready by state
    acc=collections.Counter()
    for a,b,k in E:
        a2=max(a,disp); b2=min(b,ready)
        if b2>a2: acc[k]+=M(a2,b2)
    r['3 agent turns before ready']=acc.get('agent:in-progress',0)
    r['4 waiting for a rework turn']=acc.get('agent:rework',0)+acc.get('agent:retrying',0)+acc.get('agent:todo',0)
    r['5 human-review idle before ready']=acc.get('agent:human-review',0)
    r['5b ci-wait before final ready (early ready, pulled back)']=acc.get('agent:ci-wait',0)
    other=M(disp,ready)-sum(acc.values()); r['x unlabelled gap']=other
    r['6 merge-queue wait (ready→CI start)']=M(ready,bstart)
    r['7 CI + merge (start→merged)']=M(bstart,merged)
    if not bstart: r['6+7 ready→merged (hand merge)']=M(ready,merged)
    r['8 publish (merged→own game published)']=M(merged,pub)
    r['8b merged→all touched games published']=M(merged,allpub)
    r['9 verify (published→QA hook done)']=M(pub,qa) if qa and pub and qa>=pub else None
    r['qa_state']=s['qa_state']
    # no-op turns while waiting in queue
    noop=0;nn=0
    for a,b,k in E:
        if k=='agent:in-progress' and a>=ready and a<merged: noop+=M(a,min(b,merged)); nn+=1
    r['w turns while PR waited to merge (min)']=noop; r['w turns while PR waited (count)']=nn
    r['total filed→merged']=M(filed,merged); r['total filed→published']=M(filed,pub); r['total filed→verified']=M(filed,qa) if qa else None
    # startup lag: first session ts after disp
    fs=sorted(set(os.path.realpath(p) for p in glob.glob(H+f'/.claude/projects/-home-orangekid--aiur-w-its-everdred-open-games-{n}/*.jsonl')))
    cx=[l.split()[0] for l in open('codex-index.txt') if l.rstrip().endswith(f'open-games/{n}"')]
    sess=[]
    for f in fs:
        ts,rw=roll.claude(f)
        if ts: sess.append((min(ts),max(ts),rw,'claude'))
    for f in cx:
        ts,rw=roll.codex(f)
        if ts: sess.append((min(ts),max(ts),rw,'codex'))
    sess.sort(key=lambda z:z[0])
    first=[z for z in sess if z[0]>=disp-timedelta(minutes=1)]
    r['3a startup (dispatch label→agent first output)']=M(disp,first[0][0]) if first else None
    r['backend']=first[0][3] if first else ''
    # tool time within sessions before ready
    cat=collections.Counter(); tool=0; wall=0
    for a,b,rw,be in sess:
        if a>ready: continue
        wall+=M(a,min(b,ready))
        for t0,d,k,c in rw:
            if t0<ready: cat[k]+=d/60; tool+=d/60
    r['3b session wall before ready']=wall; r['3c tool exec in sessions']=tool; r['cats']=dict(cat)
    rows.append(r)
pickle.dump(rows,open('rows.pkl','wb'))
keys=[k for k in rows[0] if k not in('ticket','pr','title','cats','qa_state','backend')]
print('ticket,'+','.join(k.split(' (')[0] for k in keys))
for r in rows: print(r['ticket']+','+','.join('' if r.get(k) is None else f'{r[k]:.0f}' for k in keys))
print()
for k in keys:
    v=sorted(r[k] for r in rows if r.get(k) is not None)
    if v: print(f'{k:58} n={len(v):2} median {st.median(v):6.0f}  p25 {v[len(v)//4]:5.0f}  p75 {v[(3*len(v))//4]:5.0f}  max {v[-1]:6.0f}  sum {sum(v):6.0f}')
tot=collections.Counter()
for r in rows:
    for k,v in r['cats'].items(): tot[k]+=v
print({k:round(v) for k,v in tot.most_common()})
print(collections.Counter(r['qa_state'] for r in rows), collections.Counter(r['backend'] for r in rows))
