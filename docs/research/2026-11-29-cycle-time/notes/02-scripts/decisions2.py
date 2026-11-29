import json,sys,collections,statistics,csv
from datetime import datetime
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00')) if s else None
def pct(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))] if a else None
inst,repo,out=sys.argv[1],sys.argv[2],sys.argv[3]
base=f'/home/orangekid/.config/aiur/{inst}/'
meta={x['decision_id']:x for x in json.load(open(base+'decisions.json'))['decisions']}
ev=collections.defaultdict(list)
for l in open(base+'decisions.ndjson'):
  d=json.loads(l); ev[d['decision_id']].append(d)
TERM={'decision_mooted','decision_expired','answer_recorded','resolved','decision_resolved','executor_answered'}
w=csv.writer(open(out,'w')); w.writerow(['repo','decision_id','ticket','kind','audience','blocking','end_event','end_cause','requested','ended','hours','question'])
rows=[]
for did,es in ev.items():
  es.sort(key=lambda e:e['occurred_at'])
  req=next((e for e in es if e['event_type']=='requested'),None)
  if not req or req['occurred_at']<'2026-11-15': continue
  m=meta.get(did) or req['data']
  end=next((e for e in es if e['event_type'] in TERM),None)
  cause=''
  if end:
    dd=end.get('data') or {}
    cause=str(dd.get('reason_class') or dd.get('cause') or dd.get('reason') or dd.get('actor') or '')[:60]
  t0=T(req['occurred_at']); t1=T(end['occurred_at']) if end else T('2026-11-29T18:30:00Z')
  h=(t1-t0).total_seconds()/3600
  r=[repo,did,(m.get('ticket') or {}).get('identifier'),m.get('kind'),m.get('audience'),m.get('blocking'),end['event_type'] if end else 'OPEN',cause,t0.isoformat(),t1.isoformat(),round(h,2),(m.get('question') or '')[:160].replace('\n',' ')]
  w.writerow(r); rows.append(r)
print(repo,'decisions requested since 11-15:',len(rows))
for b in (True,False):
  for aud in ('creator','executor',None):
    hs=[r[10] for r in rows if r[5]==b and r[4]==aud]
    if hs: print(f' blocking={b} audience={aud}: n={len(hs)} tot={sum(hs):.1f}h med={statistics.median(hs):.2f}h p90={pct(hs,.9):.1f}h max={max(hs):.1f}h')
c=collections.Counter((r[5],r[6],r[7]) for r in rows)
for k,v in c.most_common(20): print('  ',v,k)
