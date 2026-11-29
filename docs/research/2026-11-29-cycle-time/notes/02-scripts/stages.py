import csv,sys,collections,statistics,json
from datetime import datetime
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
repo,effcsv,prsf,out=sys.argv[1:5]
STAGE={'agent:queued':'1 before dispatch: queued (not released)','agent:parked':'1 before dispatch: parked','agent:todo':'1 before dispatch: todo (ready, not dispatched)',
'agent:in-progress':'2 agent work: in-progress turn','agent:rework':'2 agent work: rework waiting for a turn','agent:retrying':'2 agent work: retry backoff','agent:error':'2 agent work: error',
'agent:human-review':'3 review: human-review','agent:ci-wait':'4 PR->merge: ci-wait','agent:ci-red':'4 PR->merge: ci-red'}
merged={}
for p in json.load(open(prsf)):
  b=p['headRefName']
  if b.startswith('aiur/') and p['mergedAt'] and p['mergedAt']>='2026-11-15':
    try: n=b.split('/')[1]; merged[n]=min(merged.get(n,p['mergedAt']),p['mergedAt'])
    except: pass
per=collections.defaultdict(lambda: collections.Counter())
first=collections.defaultdict(lambda: None)
for r in csv.DictReader(open(effcsv)):
  n=r['ticket']
  if n not in merged: continue
  s,e=T(r['start']),min(T(r['end']),T(merged[n]))
  if e>s:
    per[n][STAGE.get(r['eff_state'],'other '+r['eff_state'])]+=(e-s).total_seconds()/3600
    first[n]=min(first[n] or s,s)
w=csv.writer(open(out,'w')); keys=sorted(set(STAGE.values())); w.writerow(['repo','ticket','first_label','first_merge']+keys+['total_h'])
tot=collections.Counter(); leads=[]
for n,c in per.items():
  w.writerow([repo,n,first[n].isoformat(),merged[n]]+[round(c[k],2) for k in keys]+[round(sum(c.values()),2)])
  tot.update(c); leads.append(sum(c.values()))
T0=sum(tot.values())
print(f'{repo}: {len(per)} tickets whose first aiur PR merged 11-15..11-29 (labels seen from 11-15); lead median {statistics.median(leads):.1f}h, p90 {sorted(leads)[int(.9*len(leads))]:.1f}h; sum {T0:.0f} ticket-h')
for k in keys: print(f'  {k:45s} {tot[k]:7.0f}h  {100*tot[k]/T0:4.0f}%  (median per ticket {statistics.median([c[k] for c in per.values()]):.2f}h)')
