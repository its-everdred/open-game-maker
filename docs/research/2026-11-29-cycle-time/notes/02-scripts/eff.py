import csv,sys,collections,statistics
from datetime import datetime,timedelta
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
def pct(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else 0
repo,f,out=sys.argv[1],sys.argv[2],sys.argv[3]
W0,W1=T(sys.argv[4] if len(sys.argv)>4 else '2026-11-15T00:00:00Z'),T('2026-11-29T18:30:00Z')
PREC=['agent:in-progress','agent:retrying','agent:rework','agent:ci-red','agent:ci-wait','agent:human-review','agent:error','agent:paused','agent:paused-agent','agent:paused-usage-limit','agent:rate-limit-fallback','agent:todo','agent:parked','agent:blocked','agent:queued']
rows=list(csv.DictReader(open(f)))
per=collections.defaultdict(list); merged={}
for r in rows:
  per[r['ticket']].append(r)
  if r['pr_merged_at']: merged[r['ticket']]=T(r['pr_merged_at'])
eff=[]  # ticket,state,start,end,after_merge
for n,rs in per.items():
  bps=set()
  for r in rs:
    if r['label'] in PREC: bps.add(max(T(r['start']),W0)); bps.add(min(T(r['end']),W1))
  if n in merged and W0<merged[n]<W1: bps.add(merged[n])
  bps=sorted(b for b in bps if W0<=b<=W1)
  for a,b in zip(bps,bps[1:]):
    act=[r['label'] for r in rs if r['label'] in PREC and T(r['start'])<=a and T(r['end'])>=b]
    if not act: continue
    st=min(act,key=PREC.index)
    eff.append((n,st,a,b,bool(n in merged and a>=merged[n])))
# merge consecutive same-state
m=[]
for e in sorted(eff,key=lambda x:(x[0],x[2])):
  if m and m[-1][0]==e[0] and m[-1][1]==e[1] and m[-1][3]==e[2] and m[-1][4]==e[4]: m[-1]=(e[0],e[1],m[-1][2],e[3],e[4])
  else: m.append(e)
w=csv.writer(open(out,'w')); w.writerow(['repo','ticket','eff_state','start','end','hours','after_pr_merged'])
agg=collections.defaultdict(list)
for e in m:
  h=(e[3]-e[2]).total_seconds()/3600
  w.writerow([repo,e[0],e[1],e[2].isoformat(),e[3].isoformat(),round(h,3),e[4]]); agg[(e[1],e[4])].append((h,e[0]))
print(f'### {repo}: effective state (highest-precedence agent:* label), ticket-hours 11-15..11-29T18:30Z')
print('| state | after PR merged? | episodes | ticket-h | median | p90 | max | top tickets (h) |'); print('|---|---|---|---|---|---|---|---|')
for k,v in sorted(agg.items(),key=lambda x:-sum(a for a,_ in x[1])):
  hs=[a for a,_ in v]; top=collections.Counter()
  for h,n in v: top[n]+=h
  print(f'| {k[0]} | {"yes" if k[1] else "no"} | {len(v)} | {sum(hs):.0f} | {statistics.median(hs)*60:.0f}m | {pct(hs,.9):.1f}h | {max(hs):.1f}h | '+', '.join(f'#{n} {h:.0f}' for n,h in top.most_common(4))+' |')
