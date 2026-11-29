import csv,os,re,json
from datetime import datetime,timezone,timedelta
E=os.path.expanduser('~/.aiur/repo/its-everdred/open-game-maker-2000/executor/')
P=lambda s: datetime.fromisoformat(s.replace('Z','+00:00')) if s else None
def q(v,p):
  v=sorted(v); k=(len(v)-1)*p; f=int(k); c=min(f+1,len(v)-1); return round(v[f]+(v[c]-v[f])*(k-f),1)
runs=list(csv.DictReader(open('out/02b-og-merge-runs.csv')))
prs={p['number']:p for p in json.load(open('og-prs.json'))}
# bump holds: start -> og-merge-<pr>.log mtime, for the last bump run of each PR (log is truncated by each run)
last={}
for r in runs:
  if r['kind']=='bump-og-merge' and r['pr']: last[r['pr']]=r
holds=[]
for pr,r in last.items():
  f=E+f'og-merge-{pr}.log'
  if not os.path.exists(f): continue
  mt=datetime.fromtimestamp(os.stat(f).st_mtime,timezone.utc); st=P(r['start'])
  txt=open(f,errors='replace').read()
  if 'og-batch' in txt or mt<st or mt-st>timedelta(hours=12): continue
  pubs=re.findall(r'^exit=(\d+) og-publish (\S+)',txt,re.M)
  holds.append((st,mt,int(pr),pubs,re.findall(r'^exit=(\d+) og-merge',txt,re.M)))
d=[(b-a).total_seconds()/60 for a,b,*_ in holds]
print('bump holds (last run per bump PR, start->log mtime):',len(d),'tot_h',round(sum(d)/60,1),'med',q(d,.5),'p90',q(d,.9),'max',round(max(d),1))
pf=sum(1 for h in holds for x,g in h[3] if x!='0'); pt=sum(len(h[3]) for h in holds)
print('publishes in those bump runs',pt,'failed',pf)
for h in sorted(holds,key=lambda h:h[0]-h[1])[:5]: print(' worst',h[2],h[0].isoformat(),round((h[1]-h[0]).total_seconds()/60),h[3],h[4])
# overlap with worker PRs waiting in stage a
rows=list(csv.DictReader(open('out/02b-pr-stages.csv')))
ov=0;hit=set()
for r in rows:
  if r['branch']=='executor/core-bump' or not r['first_start_after_ready']: continue
  a,b=P(r['ready']),P(r['first_start_after_ready'])
  for s,e,*_ in holds:
    o=(min(b,e)-max(a,s)).total_seconds()
    if o>0: ov+=o; hit.add(r['pr'])
print('worker-PR wait hours overlapping a bump hold',round(ov/3600,1),'PRs',len(hit))
