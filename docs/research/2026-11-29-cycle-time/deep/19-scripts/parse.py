import re,glob,os,json,base64,sys
H=os.path.expanduser('~')
src={'games':H+'/.config/aiur/940a3884be/open-games/ticket-events','core':H+'/.config/aiur/e110d74831/open-game-maker/ticket-events'}
rx=re.compile(r'(\S+) \[event:(\w+)\] id=\d+ (?:src=(\S+) )?(?:pct=\d+ )?(?:cmd=\S+ )?ticket\.(\d+)\.([\w\.\-]+)(?:: (.*))?')
out=open(H+'/.cache/ogm-cycle-time/19/events.ndjson','w')
n=0
for repo,d in src.items():
    for f in glob.glob(d+'/*.events.log'):
        for l in open(f,errors='replace'):
            if 'usage.changed' in l: continue
            if l < '2026-11-14': continue
            m=rx.match(l)
            if not m: continue
            t,kind,s,tk,name,txt=m.groups()
            if kind=='consumed': continue
            out.write(json.dumps([repo,int(tk),t[:19],name,(txt or '')[:300]])+'\n'); n+=1
print(n)
