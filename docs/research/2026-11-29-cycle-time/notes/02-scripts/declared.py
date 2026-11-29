import csv,sys,json,collections
from datetime import datetime
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
effcsv,alerts,prsf=sys.argv[1:4]
eff=collections.defaultdict(list)
for r in csv.DictReader(open(effcsv)): eff[r['ticket']].append(r)
merged={}
for p in json.load(open(prsf)):
  b=p['headRefName']
  if b.startswith('aiur/') and p['mergedAt']:
    try: merged.setdefault(b.split('/')[1],p['mergedAt'])
    except: pass
decl={}
for l in open(alerts):
  d=json.loads(l)
  if d['timestamp']<'2026-11-15' or not d['name'].endswith('declared_blocker'): continue
  import re; m=re.match(r'#(\d+) declared #(\d+)',d['message'])
  if m: decl.setdefault((m.group(1),m.group(2)),d['timestamp'])
tot=collections.Counter()
for (n,b),t in sorted(decl.items(),key=lambda x:x[1]):
  end=merged.get(b)
  t0=T(t); t1=T(end) if end and T(end)>t0 else T('2026-11-29T18:30:00Z')
  st=collections.Counter()
  for r in eff[n]:
    s,e=max(T(r['start']),t0),min(T(r['end']),t1)
    if e>s: st[r['eff_state']]+=(e-s).total_seconds()/3600
  tot.update(st)
  print(f'#{n} declared #{b} at {t[:16]}; blocker merged {end[:16] if end else "never/other"}; window {(t1-t0).total_seconds()/3600:.1f}h; states', {k.replace("agent:",""):round(v,1) for k,v in st.most_common()})
print('TOTAL',{k:round(v) for k,v in tot.items()})
