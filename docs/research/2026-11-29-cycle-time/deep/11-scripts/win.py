import json,csv,re,os,glob,sys,pickle
from datetime import datetime,timezone,timedelta
H=os.path.expanduser('~'); EX=H+'/.aiur/repo/its-everdred/open-game-maker-2000/executor'
R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
def T(s):
    s=re.sub(r'\.\d+','',s.replace('+00:00','Z')); return datetime.strptime(s,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
sel=json.load(open('sel.json')); stages={int(r['pr']):r for r in csv.DictReader(open(R+'/notes/02b-pr-stages.csv'))}
bat=[(T(r['start']),T(r['end_mtime']),r['batch'],r['prs'],r['merged']) for r in csv.DictReader(open(R+'/notes/02b-batches.csv'))]
# also batches after csv was built
au=[]
for l in open(EX+'/auto-update.log',errors='replace'):
    m=re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) (.*)',l)
    if m: au.append((T(m.group(1)),m.group(2).strip()))
# bump holds: start = 'og-merge started for bump PR'; PR = from nearest 'in flight' line after, else csv
bruns=[r for r in csv.DictReader(open(R+'/notes/02b-og-merge-runs.csv')) if r['kind']=='bump-og-merge']
holds=[]
for i,r in enumerate(bruns):
    s=T(r['start']); pr=r['pr']; end=None
    if pr:
        f=f'{EX}/og-merge-{pr}.log'
        if os.path.exists(f):
            mt=datetime.fromtimestamp(os.path.getmtime(f),timezone.utc)
            nxt=[T(q['start']) for q in bruns[i+1:] if q['pr']==pr]
            end=mt if not nxt else None
            if end and end<s: end=None
    holds.append((s,end,pr,r['start_to_merged_min']))
hs=[]
for l in open(EX+'/host-steps.log',errors='replace'):
    m=re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) (.*)',l)
    if m: hs.append((T(m.group(1)),m.group(2)))
f=lambda t:t.strftime('%d %H:%M')
for x in sel:
    n=int(x['ticket']); pn=int(x['prs'].split()[0]); st=stages[pn]
    a=T(st['ready']); b=T(st['merge_start']) if st['merge_start'] else None
    if not b: print(n,'no merge start'); continue
    print(f'\n#{n} PR {pn} ready {f(a)} ({st["ready_src"]}) → winning start {f(b)} = {(b-a).total_seconds()/60:.0f} min; first_start {st["first_start_after_ready"][8:16]} runs_before={st["runs_before_merge"]} visgate={st["visgate"]}')
    for s,e,bid,prs,mg in bat:
        if e>a and s<b: print(f'   batch {bid} {f(s)}–{f(e)} prs={prs} merged={mg} overlap={(min(e,b)-max(s,a)).total_seconds()/60:.0f}m')
    for s,e,pr,stm in holds:
        ee=e or s+timedelta(minutes=float(stm) if stm else 30)
        if ee>a and s<b: print(f'   bump PR {pr} {f(s)}–{f(e) if e else "?(~"+f(ee)+")"} start→merged={stm} overlap={(min(ee,b)-max(s,a)).total_seconds()/60:.0f}m')
    for t,l in hs:
        if a-timedelta(minutes=3)<=t<=b and not l.startswith('og-batch'): print('   hs',f(t),l[:130])
    for t,l in au:
        if a<=t<=b and ('bump' in l or 'DOWN' in l or 'FAILED' in l): print('   au',f(t),l[:110])
