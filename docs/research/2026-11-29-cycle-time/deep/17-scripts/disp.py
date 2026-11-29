import re,glob,os,csv,collections,statistics as st
from datetime import datetime
def T(s): return datetime.fromisoformat(s)
def q(v,p): v=sorted(v); return v[min(len(v)-1,int(p*len(v)))]
res=collections.defaultdict(list); wake=collections.defaultdict(list); wk=collections.Counter()
decs=collections.Counter()
for f in sorted(glob.glob('*/log/aiur.log')):
    inst=None; disp={}; lastci={}; runstart={}
    for line in open(f,errors='replace'):
        if inst is None:
            m=re.search(r'aiur-orangekid-([0-9a-f]{10})@',line)
            if m: inst={'e110d74831':'core','940a3884be':'games'}.get(m.group(1),m.group(1))
            continue
        if 'Dispatching issue to agent' in line:
            m=re.search(r'issue_id=(\S+)',line); disp[m.group(1)]=T(line.split()[0])
        elif 'session started for issue_id' in line:
            m=re.search(r'(\w+) session started for issue_id=(\S+)',line); i=m.group(2)
            if i in disp:
                res[(inst,m.group(1))].append(((T(line.split()[0])-disp.pop(i)).total_seconds(),i,line[:16])); runstart[i]=T(line.split()[0])
        elif 'GithubCIPoller classified' in line:
            m=re.search(r'issue=(\S+) pr=(\S+) head=\S+ decision=(\S+)(?: pending_reason=(\S+))?',line)
            if m: lastci[m.group(1)]=(m.group(3),m.group(4)); decs[(inst,m.group(3),m.group(4))]+=1
        elif 'ticket_transition' in line and 'writer=ci_lifecycle' in line and 'outcome=:ok' in line and 'action=state' in line:
            m=re.search(r'issue_id=(\S+) action=state to="([^"]+)" expected="?([^" ]+)',line)
            if m: wk[(inst,m.group(3),m.group(2),lastci.get(m.group(1)))]+=1
for k,v in res.items():
    d=[x[0] for x in v]
    print(k,'n',len(d),'med %.0fs p75 %.0fs p90 %.0fs max %.0fs sum %.1fh'%(st.median(d),q(d,.75),q(d,.9),max(d),sum(d)/3600), sorted(v)[-3:])
for k,v in sorted(wk.items(),key=lambda x:-x[1]): print(v,k)
print(decs.most_common(20))
