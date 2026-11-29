import re,glob,os,statistics as st,collections
d=collections.defaultdict(list)
for run in glob.glob(os.path.expanduser('~/.aiur/logs/*')):
    fs=glob.glob(run+'/log/aiur.log*')
    repo="games" if glob.glob(run+"/log/github-aXRzLWV2ZXJkcmVkL29wZW4tZ2FtZXM.*") else "core";rows=[]
    for f in fs:
        for l in open(f,errors='replace'):
            if 'workspace_hook' in l and 'phase=done' in l and 'hook=after_create' in l:
                m=re.search(r"elapsed_ms=(\d+)",l)
                if m: rows.append(int(m.group(1))/1000)
    d[repo]+=rows
for k,x in d.items():
    x=sorted(x)
    if x: print(k,len(x),'median',st.median(x),'p90',x[int(.9*len(x))],'min',x[0],'max',x[-1])
