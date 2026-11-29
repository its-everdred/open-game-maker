import roll,glob,os,re,collections,json,sys
from datetime import datetime,timezone
cut=datetime(2026,11,20,tzinfo=timezone.utc)
tot=collections.Counter(); n=0; wall=0; clone=[];bump=[];pub=[];sleepw=0; per=[]
for f in glob.glob(os.path.expanduser('~/.claude/projects/-home-orangekid--aiur-w-its-everdred-open-games-*/*.jsonl')):
    if os.path.getmtime(f)<cut.timestamp(): continue
    try: ts,rows=roll.claude(f)
    except Exception as e: continue
    if not ts or min(ts)<cut: continue
    n+=1; w=(max(ts)-min(ts)).total_seconds()/60; wall+=w; tl=0
    for t0,d,k,c in rows:
        tot[k]+=d/60; tl+=d/60
        if re.search(r'git clone',c): clone.append(d/60)
        if re.search(r'bump-core',c): bump.append(d/60)
        if re.search(r'--mode published|gm publish|gm build',c): pub.append(d/60)
    per.append((w,tl))
json.dump({'n':n,'wall':wall,'tot':tot,'clone':clone,'bump':bump,'pub':pub,'per':per},open('allroll.json','w'))
print('sessions',n,'wall h',round(wall/60),'tool h',round(sum(tot.values())/60))
for k,v in tot.most_common(14): print(f'  {k:40} {v/60:6.1f} h {100*v/wall:4.1f}% of session wall')
import statistics as st
for nm,v in(('git clone calls',clone),('bump-core calls',bump),('published build/gm build calls',pub)):
    if v: print(nm,'n',len(v),'median min',round(st.median(v),1),'total h',round(sum(v)/60,1))
