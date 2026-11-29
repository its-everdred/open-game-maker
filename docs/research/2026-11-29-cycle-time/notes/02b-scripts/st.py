import csv,sys,statistics as S
def q(v,p):
    v=sorted(v); 
    if not v: return ''
    k=(len(v)-1)*p; f=int(k); c=min(f+1,len(v)-1); return round(v[f]+(v[c]-v[f])*(k-f),1)
def stat(name,v):
    v=[float(x) for x in v if x not in ('',None)]
    v2=[x for x in v if x>=0]
    neg=len(v)-len(v2)
    print(f"{name:42s} n={len(v2):4d} tot_h={sum(v2)/60:7.1f} med={q(v2,.5)} p90={q(v2,.9)} max={max(v2) if v2 else ''} neg={neg}")
rows=list(csv.DictReader(open(sys.argv[1])))
flt=eval(sys.argv[2]) if len(sys.argv)>2 else (lambda r:True)
rows=[r for r in rows if flt(r)]
for c in rows[0]:
    if c.startswith('min_'): stat(c,[r[c] for r in rows])
