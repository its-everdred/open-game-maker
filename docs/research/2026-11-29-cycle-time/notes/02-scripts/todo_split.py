import csv,sys,re,os,glob,collections,statistics
from datetime import datetime,timezone
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
repo,effcsv,cfgdir=sys.argv[1:4]
# cap timeline
caps=[]
for f in sorted(glob.glob(cfgdir+'/.aiur/config.bak-2026*')):
  m=re.search(r'bak-(\d{8}T\d{6}Z)',f)
  v=re.search(r'^\s*max_concurrent_agents:\s*(\d+)',open(f,errors='replace').read(),re.M)
  if m and v: caps.append((datetime.strptime(m.group(1),'%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc),int(v.group(1))))
cur=int(re.search(r'^\s*max_concurrent_agents:\s*(\d+)',open(cfgdir+'/.aiur/config').read(),re.M).group(1))
caps.sort()
def cap_at(t):
  for ts,v in caps:
    if ts>t: return v
  return cur
rows=list(csv.DictReader(open(effcsv)))
pts=[]
for r in rows:
  if r['eff_state'] in ('agent:in-progress','agent:todo'):
    pts.append((T(r['start']),r['eff_state'],1,r['ticket'])); pts.append((T(r['end']),r['eff_state'],-1,r['ticket']))
pts.sort(key=lambda x:(x[0],x[2]))
cnt=collections.Counter(); todo_set=set(); t=None
res=collections.Counter(); per=collections.defaultdict(collections.Counter)
idle_eps=[];cur_ep=None
for tm,st,d,n in pts:
  if t is not None and tm>t:
    dt=(tm-t).total_seconds()/3600; c=cap_at(t)
    full=cnt['agent:in-progress']>=c
    k='todo_at_cap' if full else 'todo_free_slot'
    res[k]+=dt*len(todo_set)
    for x in todo_set: per[k][x]+=dt
    if cnt['agent:in-progress']==0 and todo_set: res['fleet_zero_with_todo']+=dt; cur_ep=cur_ep or t
    elif cur_ep: idle_eps.append(((t-cur_ep).total_seconds()/3600,cur_ep.isoformat()[:16])); cur_ep=None
    res['slot_h_cap']+=dt*c; res['slot_h_used']+=dt*min(cnt['agent:in-progress'],c)
    if todo_set and not full: res['free_slot_h_while_todo']+=dt*(c-cnt['agent:in-progress'])
  if st=='agent:todo':
    if d>0: todo_set.add(n)
    else: todo_set.discard(n)
  cnt[st]+=d; t=tm
print(repo,{k:round(v,1) for k,v in res.items()})
print(' util of configured cap: %.0f%%'%(100*res['slot_h_used']/res['slot_h_cap']))
for k in ('todo_at_cap','todo_free_slot'): print(' ',k,'top',[(n,round(h)) for n,h in per[k].most_common(6)])
idle_eps.sort(reverse=True); print(' zero-in-progress-with-todo episodes',len(idle_eps),'top',[(round(a,1),s) for a,s in idle_eps[:6]])
print(' caps',[(c[0].isoformat()[:16],c[1]) for c in caps if c[0]>datetime(2026,11,14,tzinfo=timezone.utc)],'current',cur)
