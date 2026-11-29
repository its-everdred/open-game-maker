import json,re,os,subprocess,csv
from datetime import datetime,timedelta
P=lambda s: datetime.fromisoformat(s.replace('Z','+00:00')) if s else None
def q(v,p):
  v=sorted(v)
  if not v: return ''
  k=(len(v)-1)*p; f=int(k); c=min(f+1,len(v)-1); return round(v[f]+(v[c]-v[f])*(k-f),1)
def st(n,v): print(f'{n}: n={len(v)} tot_h={sum(v)/60:.1f} med={q(v,.5)} p90={q(v,.9)} max={round(max(v),1) if v else ""}')
E=os.path.expanduser('~/.aiur/repo/its-everdred/open-game-maker-2000/executor/')
G=os.path.expanduser('~/ogm-stack')
prs=json.load(open('core-prs.json'))
ev=[]
for l in open(E+'auto-update.log',errors='replace'):
  m=re.match(r'^(\S+Z) ogm: (services on|web deployed|deferred web deploy done) (\w+)',l)
  if m: ev.append((P(m.group(1)),m.group(2),m.group(3)))
defer=[l for l in open(E+'auto-update.log',errors='replace') if 'deploy deferred' in l and l>='2026-11-15']
fails=[l for l in open(E+'auto-update.log',errors='replace') if 'web deploy FAILED' in l and l>='2026-11-15']
cache={}
def anc(a,b):
  if (a,b) not in cache:
    r=subprocess.run(['git','-C',G,'merge-base','--is-ancestor',a,b],capture_output=True); cache[(a,b)]=r.returncode
  return cache[(a,b)]
out=[]
for p in prs:
  if not p['mergedAt'] or not ('2026-11-15'<=p['mergedAt']<'2026-11-30'): continue
  m=P(p['mergedAt']); oid=p['mergeCommit']['oid']
  fs=[n['path'] for n in p['files']['nodes']]
  web=any(f.startswith(('apps/web/','prototypes/')) for f in fs)
  svc=next((t for t,k,h in ev if k=='services on' and t>=m and anc(oid,h)==0),None)
  wd=next((t for t,k,h in ev if k!='services on' and t>=m and anc(oid,h)==0),None) if web else None
  ready=max([P(p['createdAt'])]+[P(e['createdAt']) for e in p['timelineItems']['nodes'] if e['__typename']=='ReadyForReviewEvent' and P(e['createdAt'])<=m])
  mn=lambda a,b: round((b-a).total_seconds()/60,1) if a and b else ''
  out.append(dict(pr=p['number'],title=p['title'][:70],created=p['createdAt'],ready=ready.isoformat(),merged=p['mergedAt'],web=int(web),services_on=svc.isoformat() if svc else '',web_deployed=wd.isoformat() if wd else '',
    min_created_to_merged=mn(P(p['createdAt']),m),min_ready_to_merged=mn(ready,m),min_merged_to_services=mn(m,svc),min_merged_to_web=mn(m,wd)))
with open('out/02b-core-prs.csv','w',newline='') as f:
  w=csv.DictWriter(f,list(out[0])); w.writeheader(); w.writerows(out)
for c in ['min_created_to_merged','min_ready_to_merged','min_merged_to_services','min_merged_to_web']:
  st(c,[float(r[c]) for r in out if r[c]!=''])
print('merged',len(out),'web PRs',sum(r['web'] for r in out),'web PRs never deployed by auto-update log',sum(1 for r in out if r['web'] and not r['web_deployed']),'no services_on',sum(1 for r in out if not r['services_on']))
print('deploy deferred lines',len(defer),'web deploy FAILED lines',len(fails),'web deployed events',sum(1 for t,k,h in ev if k!='services on' and t>=P('2026-11-15T00:00:00Z')))
for r in sorted([r for r in out if r['min_merged_to_web']!=''],key=lambda r:-r['min_merged_to_web'])[:5]: print(' worst web',r['pr'],r['merged'],r['web_deployed'],r['min_merged_to_web'],r['title'][:50])
