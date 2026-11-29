import json,sys,collections,statistics,csv
from datetime import datetime
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00')) if s else None
inst,repo,out=sys.argv[1],sys.argv[2],sys.argv[3]
d=json.load(open(f'/home/orangekid/.config/aiur/{inst}/decisions.json'))['decisions']
lat={}
for l in open(f'/home/orangekid/.config/aiur/{inst}/metrics/decision_latency.ndjson'):
  x=json.loads(l); lat[x['decision_id']]=x  # last wins
x=list(d.values()) if isinstance(d,dict) else d
keys=collections.Counter()
for r in x: keys.update(r.keys())
w=csv.writer(open(out,'w')); w.writerow(['repo','decision_id','ticket','kind','audience','blocking','status','route','created','resolved','hours','question'])
agg=collections.defaultdict(list)
for r in x:
  did=r.get('id') or r.get('decision_id')
  L=lat.get(did,{})
  c=T(r.get('human_visible_at') or (r.get('provenance') or {}).get('captured_at') or L.get('requested_at'))
  res=r.get('resolution') or {}
  rt=T(L.get('resolved_at') or L.get('decided_at') or (res.get('resolved_at') if isinstance(res,dict) else None) or r.get('resolved_at') or r.get('updated_at'))
  if not c or c<T('2026-11-15T00:00:00Z'): continue
  h=(rt-c).total_seconds()/3600 if rt else None
  w.writerow([repo,did,(r.get('ticket') or {}).get('identifier'),r.get('kind'),r.get('audience'),r.get('blocking'),r.get('decision_status'),r.get('route_state'),c.isoformat(),rt.isoformat() if rt else '',round(h,2) if h is not None else '',(r.get('question') or '')[:140]])
  agg[(r.get('blocking'),r.get('kind'),r.get('audience'),r.get('decision_status'))].append(h)
print([k for k in keys])
for k,v in sorted(agg.items(),key=lambda a:-len(a[1])):
  hv=[a for a in v if a is not None]
  print(k,len(v),'with_times',len(hv),'tot_h',round(sum(hv),1),'med_h',round(statistics.median(hv),2) if hv else None)
