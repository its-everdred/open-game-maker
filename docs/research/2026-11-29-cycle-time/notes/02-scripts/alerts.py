import json,sys,re,collections,statistics,csv
from datetime import datetime
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
W0,W1=T('2026-11-15T00:00:00Z'),T('2026-11-29T23:59:59Z')
out=sys.argv[2]
rows=[]
for l in open(sys.argv[1]):
  try:d=json.loads(l)
  except: continue
  t=T(d['timestamp'])
  if not (W0<=t<=W1): continue
  rows.append(d)
# pair open/resolved
openx={}; eps=collections.defaultdict(list)
for d in rows:
  n=d['name']; t=T(d['timestamp'])
  if n.endswith('.resolved'):
    b=n[:-9]
    if b in openx:
      eps[re.sub(r'\.\d+(\.|$)',r'.N\1',b)].append((b,openx.pop(b),t))
  else:
    openx.setdefault(n,t)
w=csv.writer(open(out,'w'))
w.writerow(['class','name','start','end','hours'])
def pct(a,p): a=sorted(a); return a[min(len(a)-1,int(p*len(a)))]
for k,v in sorted(eps.items(),key=lambda x:-sum((e[2]-e[1]).total_seconds() for e in x[1])):
  h=[(e[2]-e[1]).total_seconds()/3600 for e in v]
  for e,hh in zip(v,h): w.writerow([k,e[0],e[1].isoformat(),e[2].isoformat(),round(hh,3)])
  print(f'{k:60s} n={len(v):4d} tot={sum(h):7.1f}h med={statistics.median(h)*60:6.1f}m p90={pct(h,.9)*60:7.1f}m max={max(h):5.1f}h')
print('still open at end:',len(openx))
c=collections.Counter(re.sub(r'\.\d+(\.|$)',r'.N\1',n) for n in openx)
print(c.most_common(15))
