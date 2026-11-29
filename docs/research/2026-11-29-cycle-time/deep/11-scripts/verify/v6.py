import re,glob,os,statistics as st,collections
d=collections.defaultdict(list)
for f in glob.glob(os.path.expanduser('~/.aiur/logs/*/log/aiur.log*')):
    try:
        for l in open(f,errors='replace'):
            if 'workspace_hook' in l and 'phase=done' in l:
                m=re.search(r'hook=(\w+).*?elapsed_ms=(\d+)',l); 
                if not m: continue
                repo='games' if ('open-games' in l or 'open_games' in l) else ('?' )
                d[(os.path.basename(os.path.dirname(os.path.dirname(f)))[:0],m.group(1),repo)].append((int(m.group(2))/1000,l[:400]))
    except Exception as e: print(e)
for k,v in d.items():
    x=sorted(a for a,_ in v); print(k,len(x),'median',st.median(x),'p90',x[int(.9*len(x))],'max',x[-1])
k=[k for k in d if k[1]=='after_create']
print(d[k[0]][0][1] if k else '')
