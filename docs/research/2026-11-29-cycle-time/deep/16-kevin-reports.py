import json,sys,re,glob
pat=re.compile(r"try again|broken|doesn'?t (load|work)|not (loading|working)|can'?t play|could not restore|won'?t load|still (bad|broken|not)|black screen|blank|crash|nothing (loads|works)|mostly broken|actually qa|stuck on|error", re.I)
seen=set()
out=[]
for f in glob.glob('/home/orangekid/.claude*/projects/-home-orangekid-games-open-game-maker-2000/*.jsonl'):
    for line in open(f,errors='ignore'):
        if '"type":"user"' not in line: continue
        try: d=json.loads(line)
        except: continue
        if d.get('type')!='user' or d.get('isSidechain'): continue
        c=d.get('message',{}).get('content')
        if isinstance(c,list):
            c=' '.join(x.get('text','') for x in c if isinstance(x,dict) and x.get('type')=='text')
        if not isinstance(c,str) or not c.strip(): continue
        if c.startswith('<') or 'tool_result' in c[:50] or 'system-reminder' in c[:200] or 'task-notification' in c[:200]: continue
        if len(c)>3000: continue
        ts=d.get('timestamp','')
        if ts<'2026-11-15': continue
        if pat.search(c):
            k=(ts[:16],c[:80])
            if k in seen: continue
            seen.add(k); out.append((ts,c.replace('\n',' ')[:420]))
for ts,c in sorted(out): print(ts[:16],'|',c)
