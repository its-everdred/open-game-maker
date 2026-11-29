import json,sys,collections,statistics,csv
from datetime import datetime,timedelta
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
def pct(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else 0
repo,evf,prf,outdir=sys.argv[1:5]
W0,W1=T(sys.argv[5] if len(sys.argv)>5 else '2026-11-15T00:00:00Z'),T('2026-11-29T18:30:00Z')
ev=[json.loads(l) for l in open(evf)]
ev=[e for e in ev if not e['pr']]
ev.sort(key=lambda e:(e['at'],e['id']))
iss=collections.defaultdict(list)
for e in ev: iss[e['n']].append(e)
prs=json.load(open(prf))
merged={}
for p in prs:
  b=p['headRefName']
  if b.startswith('aiur/') and p['mergedAt']:
    try: n=int(b.split('/')[1])
    except: continue
    merged[n]=min(merged.get(n,p['mergedAt']),p['mergedAt'])
ints=[]  # (n,label,start,end,endreason,next_label)
closed_at={}
for n,es in iss.items():
  openl={}
  for i,e in enumerate(es):
    if e['event']=='closed': closed_at[n]=e['at']
    if e['event']=='reopened': closed_at.pop(n,None)
    lab=e['label']
    if not lab or not lab.startswith('agent:'): continue
    if e['event']=='labeled': openl.setdefault(lab,e['at'])
    elif e['event']=='unlabeled' and lab in openl:
      s=openl.pop(lab)
      # what label was added within 5 min after
      nxt=''
      for f in es[i:i+8]:
        if f['event']=='labeled' and f['label'] and f['label'].startswith('agent:') and abs((T(f['at'])-T(e['at'])).total_seconds())<300 and f['label']!=lab: nxt=f['label'];break
      ints.append([n,lab,s,e['at'],nxt])
  for lab,s in openl.items():
    end=closed_at.get(n) if lab!='agent:done' else None
    ints.append([n,lab,s,end or W1.isoformat().replace('+00:00','Z'),'OPEN' if not end else 'closed'])
def clip(s,e):
  s,e=max(T(s),W0),min(T(e),W1); return max(0,(e-s).total_seconds()/3600)
w=csv.writer(open(f'{outdir}/label-intervals-{repo}.csv','w')); w.writerow(['repo','ticket','label','start','end','hours_in_window','next_label','pr_merged_at'])
for r in ints: w.writerow([repo]+r[:4]+[round(clip(r[2],r[3]),3),r[4],merged.get(r[0],'')])
by=collections.defaultdict(list)
for r in ints:
  h=clip(r[2],r[3])
  if h>0: by[r[1]].append((h,r[0],r[4]))
print(f'### {repo}: hours per agent:* state, clipped to 11-15..11-29T18:30Z (issues only)')
print('| state | intervals | ticket-h | median | p90 | max | top tickets (h) |')
print('|---|---|---|---|---|---|---|')
for lab,v in sorted(by.items(),key=lambda x:-sum(a[0] for a in x[1])):
  if lab=='agent:done': continue
  hs=[a[0] for a in v]
  top=collections.Counter()
  for h,n,_ in v: top[n]+=h
  print(f'| {lab} | {len(v)} | {sum(hs):.0f} | {statistics.median(hs)*60:.0f}m | {pct(hs,.9):.1f}h | {max(hs):.1f}h | '+', '.join(f'#{n} {h:.0f}' for n,h in top.most_common(4))+' |')
# todo -> in-progress
td=[(clip(r[2],r[3]),r[0]) for r in ints if r[1]=='agent:todo' and r[4]=='agent:in-progress']
tdo=[(clip(r[2],r[3]),r[0],r[4]) for r in ints if r[1]=='agent:todo' and r[4]!='agent:in-progress']
print(f'\ntodo->in-progress (dispatch wait): n={len(td)} tot={sum(a for a,_ in td):.0f}h med={statistics.median([a for a,_ in td])*60 if td else 0:.0f}m p90={pct([a for a,_ in td],.9):.1f}h max={max([a for a,_ in td] or [0]):.1f}h top={sorted(td,reverse=True)[:5]}')
print(f'todo ended otherwise: n={len(tdo)} tot={sum(a for a,_,_ in tdo):.0f}h next={collections.Counter(x for _,_,x in tdo).most_common(6)}')
# after-merge time in states
am=collections.defaultdict(float); amt=collections.defaultdict(collections.Counter)
for r in ints:
  m=merged.get(r[0])
  if not m or r[1]=='agent:done': continue
  s=max(T(r[2]),T(m)); e=T(r[3])
  if e>s:
    h=clip(s.isoformat(),r[3]); am[r[1]]+=h; amt[r[1]][r[0]]+=h
print('\nstate-hours AFTER the ticket\'s aiur/<n> PR merged:',{k:round(v) for k,v in am.items()})
for k,v in amt.items(): print('  ',k,v.most_common(5))
# in-progress intervals starting after merge (dispatch on merged)
ip=[r for r in ints if r[1]=='agent:in-progress' and merged.get(r[0]) and T(r[2])>T(merged[r[0]])+timedelta(minutes=5)]
print(f'in-progress turns started >5min after PR merged: n={len(ip)} ticket-h={sum(clip(r[2],r[3]) for r in ip):.1f} tickets={collections.Counter(r[0] for r in ip).most_common(8)}')
# merge->close lag
lag=[]
for n,m in merged.items():
  c=closed_at.get(n)
  if c and T(m)>=W0: lag.append(((T(c)-T(m)).total_seconds()/3600,n))
  elif not c and T(m)>=W0: lag.append(((W1-T(m)).total_seconds()/3600,n))
lag.sort(reverse=True)
print(f'PR merged -> issue closed lag: n={len(lag)} tot={sum(a for a,_ in lag):.0f}h med={statistics.median([a for a,_ in lag])*60:.0f}m >1h={sum(1 for a,_ in lag if a>1)} top={[(round(a,1),n) for a,n in lag[:6]]}')
# fleet timeline: minutes with 0 in-progress but >=1 todo; and 0 in-progress and >=1 queued
pts=[]
for r in ints:
  if r[1] in ('agent:in-progress','agent:todo','agent:queued'):
    pts.append((T(r[2]),r[1],1)); pts.append((T(r[3]),r[1],-1))
pts.sort()
cnt=collections.Counter(); t=W0; idle_todo=0; idle_any=0; eps=[]; cur=None; ipsum=0
for tm,lab,d in pts:
  if tm>t and t>=W0:
    dt=(min(tm,W1)-t).total_seconds()/3600
    if dt>0:
      ipsum+=cnt['agent:in-progress']*dt
      if cnt['agent:in-progress']==0 and cnt['agent:todo']>0:
        idle_todo+=dt; cur=cur or t
      else:
        if cur: eps.append(((t-cur).total_seconds()/3600,cur.isoformat()[:16])); cur=None
  cnt[lab]+=d; t=max(t,tm) if tm>=W0 else W0
eps.sort(reverse=True)
print(f'fleet-h with 0 in-progress while >=1 agent:todo: {idle_todo:.1f}h in {len(eps)} episodes; biggest {[(round(a,1),s) for a,s in eps[:6]]}')
print(f'mean concurrent in-progress (label-based): {ipsum/((W1-W0).total_seconds()/3600):.2f}')
