import csv,sys,json,collections,statistics
from datetime import datetime
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
repo,effcsv,prsf=sys.argv[1:4]
prs=collections.defaultdict(list)
for p in json.load(open(prsf)):
  b=p['headRefName']
  if b.startswith('aiur/'):
    try: prs[b.split('/')[1]].append(p)
    except: pass
fin={}
for n,ps in prs.items():
  m=[p['mergedAt'] for p in ps if p['mergedAt']]
  if not m: continue
  lm=max(m)
  if any(p['createdAt']>lm for p in ps): continue   # new PR after last merge -> still active
  fin[n]=T(lm)
agg=collections.defaultdict(float); tk=collections.defaultdict(collections.Counter); turns=collections.Counter()
for r in csv.DictReader(open(effcsv)):
  n=r['ticket']
  if n not in fin: continue
  s,e=max(T(r['start']),fin[n]),T(r['end'])
  if e>s:
    h=(e-s).total_seconds()/3600; agg[r['eff_state']]+=h; tk[r['eff_state']][n]+=h
    if r['eff_state']=='agent:in-progress' and T(r['start'])>fin[n]: turns[n]+=1
print(repo,'tickets with a merged final PR:',len(fin),'| state-hours after the LAST merged PR (no newer PR):',{k.replace('agent:',''):round(v) for k,v in sorted(agg.items(),key=lambda x:-x[1])})
for k in ('agent:human-review','agent:ci-wait','agent:rework','agent:in-progress','agent:queued','agent:todo','agent:paused'):
  if tk[k]: print('  ',k,[(n,round(h)) for n,h in tk[k].most_common(5)])
print('  in-progress turns after last merge:',sum(turns.values()),'on',len(turns),'tickets; top',turns.most_common(6))
