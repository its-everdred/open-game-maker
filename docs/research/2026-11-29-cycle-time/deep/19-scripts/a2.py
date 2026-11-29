import re,glob,os,json,collections,base64,bisect
from datetime import datetime,timezone
H=os.path.expanduser('~'); C=H+'/.cache/ogm-cycle-time/19'
EX=H+'/.aiur/repo/its-everdred/open-game-maker-2000/executor'
rows=[]
for d in sorted(glob.glob(H+'/.aiur/logs/*/log')):
    names=' '.join(os.listdir(d))
    repo='games' if 'L29wZW4tZ2FtZXM.' in names else ('core' if 'L29wZW4tZ2FtZS1tYWtlcg' in names else '?')
    if repo=='?':
        # sniff aiur.log
        repo='?'
    f=d+'/aiur.log'
    if not os.path.exists(f): continue
    for l in open(f,errors='replace'):
        if 'ticket_transition' not in l or 'to="rework"' not in l: continue
        m=re.match(r'(\S+) \w+: ticket_transition issue_id=(\d+) action=state to="rework" expected=(\S+) writer=(\S+) outcome=(\S+)',l)
        if not m: continue
        t=datetime.fromisoformat(m.group(1)).astimezone(timezone.utc).timestamp()
        rows.append((repo,int(m.group(2)),t,m.group(3),m.group(4),m.group(5)))
print(len(rows), collections.Counter(r[0] for r in rows))
# host-steps
hs=collections.defaultdict(list)
for l in open(EX+'/host-steps.log',errors='replace'):
    m=re.match(r'(2026-\S+Z) (.*)',l)
    if not m: continue
    t=datetime.fromisoformat(m.group(1).replace('Z','+00:00')).timestamp(); txt=m.group(2)
    for n in re.findall(r'#(\d+)',txt)[:1]:
        kind='stills' if txt.startswith('stills') else ('judged' if 'already judged' in txt else ('readynostills' if 'without stills' in txt else ('merged-head-reask' if 're-asked' in txt else ('resumed' if 'resumed parked' in txt else ('requeued' if 'requeued' in txt else 'other')))))
        hs[int(n)].append((t,kind))
picks=json.load(open(C+'/picks.json'))
pk=collections.defaultdict(list)
for p in picks:
    r='games' if p['repo'].startswith('open-games') else 'core'
    tk=p['ticket']
    m=re.match(r'pr-look-(og|core)-(\d+)',p['key'])
    pk[(r,tk)].append(p['at']/1000)
c=collections.Counter(); ex=collections.defaultdict(list)
for repo,tk,t,exp,w,out in rows:
    if not out.startswith(':ok'): c[(repo,'(write failed) '+w)]+=1; continue
    cause=w+' from '+exp
    if w=='executor_rework':
        cause='executor: other (decide.sh / manual / review ask)'
        if any(0<=t-x<=900 for x in pk.get((repo,tk),[])): cause='executor: Kevin verdict relay'
        elif repo=='games':
            near=[k for (x,k) in hs.get(tk,[]) if -30<=t-x<=600]
            if near: cause='executor: host-steps '+near[-1]
    c[(repo,cause)]+=1; ex[(repo,cause)].append(tk)
for repo in ('games','core','?'):
    tot=sum(v for (r,_),v in c.items() if r==repo)
    print('==',repo,tot)
    for (r,k),v in sorted(c.items(),key=lambda x:-x[1]):
        if r==repo: print(f'  {v:4d} {100*v/tot:3.0f}%  {k}   e.g. {sorted(set(ex[(r,k)]))[:8]}')
json.dump(rows,open(C+'/rework-writers.json','w'))
import time
print(time.strftime('%Y-%m-%dT%H:%MZ',time.gmtime(min(r[2] for r in rows))),time.strftime('%Y-%m-%dT%H:%MZ',time.gmtime(max(r[2] for r in rows))))
