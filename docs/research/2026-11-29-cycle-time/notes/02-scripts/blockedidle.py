import csv,sys,collections,statistics
from datetime import datetime
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
repo,selfcsv,effcsv=sys.argv[1:4]
eff=collections.defaultdict(list)
for r in csv.DictReader(open(effcsv)): eff[r['ticket']].append(r)
seen=set(); res=[]
for r in csv.DictReader(open(selfcsv)):
  if r['repo']!=repo or r['event'] not in ('agent.blocked','agent.handoff.blocked'): continue
  k=(r['ticket'],r['at'][:16])
  if k in seen: continue
  seen.add(k); t=T(r['at'])
  # time until next in-progress interval starting after t+5min (idle) and state during
  nxt=None; st=collections.Counter()
  for e in sorted(eff[r['ticket']],key=lambda e:e['start']):
    s,en=T(e['start']),T(e['end'])
    if e['eff_state']=='agent:in-progress' and s>t and (s-t).total_seconds()>300: nxt=s; break
    if en>t: st[e['eff_state'].replace('agent:','')]+=(min(en,T('2026-11-29T18:30:00Z'))-max(s,t)).total_seconds()/3600
  lastend=max([T(e['end']) for e in eff[r['ticket']]] or [t])
  idle=max(0,(min(nxt or lastend,lastend)-t).total_seconds()/3600)
  res.append((idle,r['ticket'],r['at'][:16],st.most_common(2),r['text'][:90]))
hs=[a[0] for a in res]
print(repo,'self-reported blocked events (deduped):',len(res),'idle until next turn: total %.0fh median %.1fh p90 %.1fh'%(sum(hs),statistics.median(hs),sorted(hs)[int(.9*len(hs))]))
for x in sorted(res,reverse=True)[:8]: print('  %.1fh #%s %s %s | %s'%x)
