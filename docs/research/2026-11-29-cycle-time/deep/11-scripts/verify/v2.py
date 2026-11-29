import re,os,statistics as st,collections
from datetime import datetime,timezone
EX=os.path.expanduser('~/.aiur/repo/its-everdred/open-game-maker-2000/executor')
T=lambda s:datetime.strptime(s,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
L=open(EX+'/host-steps.log',errors='replace').read().splitlines()
hs=[];ex=collections.Counter()
for i,l in enumerate(L):
    m=re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) (.*)',l)
    if m: hs.append((T(m.group(1)),m.group(2),i))
    m=re.match(r'exit=(\d+) host-steps stills',l)
    if m: ex[m.group(1)]+=1
print('first',hs[0][0],'last',hs[-1][0])
g=[((hs[i+1][0]-hs[i][0]).total_seconds()/60,hs[i][0],hs[i][1]) for i in range(len(hs)-1) if hs[i][1].startswith('stills #') and hs[i][0]>=T('2026-11-20T00:00:00Z')]
v=sorted(x[0] for x in g)
print('n',len(v),'median',st.median(v),'p90',v[int(.9*len(v))],'sum h',sum(v)/60)
print('stills exit codes (whole log):',ex)
by=collections.Counter()
for d,t,l in g: by[t.strftime('%m-%d')]+=d
print({k:round(x/60,1) for k,x in sorted(by.items())})
print(sorted(g)[-5:])
tk=collections.Counter(re.match(r'stills #(\d+)',l).group(1) for d,t,l in g); print('tickets',len(tk),'median caps',st.median(tk.values()),tk.most_common(4))
# is there a timeout in run.sh?
