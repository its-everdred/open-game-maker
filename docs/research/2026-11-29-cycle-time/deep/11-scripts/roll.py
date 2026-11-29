import json,sys,glob,os,re,collections
from datetime import datetime,timezone
def T(s): return datetime.strptime(s[:19],'%Y-%m-%dT%H:%M:%S').replace(tzinfo=timezone.utc)
CATS=[('install',r'pnpm (i|install)\b|npm (ci|install)'),('test',r'\b(vitest|pnpm[^|;&]* test|playwright test|npm test)'),('typecheck',r'typecheck|tsc\b'),('build',r'pnpm[^|;&]* build|vite build|gm build'),
 ('capture/verify',r'gm (verify|check|capture)|capture|screenshot|playwright|chromium|shell-local|ffmpeg'),('sleep/wait',r'\bsleep \d|wait |until |while '),('gh',r'\bgh (pr|issue|api|run)'),('git',r'\bgit '),('gm-other',r'\bgm '),('aiur-tool',r'aiur')]
def cat(cmd):
    for k,p in CATS:
        if re.search(p,cmd): return k
    return 'other-shell'
def claude(f):
    uses={}; rows=[]; ts=[]
    for l in open(f,errors='replace'):
        try: d=json.loads(l)
        except: continue
        t=d.get('timestamp'); 
        if not t or d.get('type') not in('assistant','user'): continue
        t=T(t); ts.append(t)
        c=(d.get('message') or {}).get('content')
        if not isinstance(c,list): continue
        for b in c:
            if b.get('type')=='tool_use': uses[b['id']]=(t,b.get('name'),b.get('input') or {})
            elif b.get('type')=='tool_result' and b.get('tool_use_id') in uses:
                t0,nm,inp=uses.pop(b['tool_use_id']); cmd=inp.get('command') or inp.get('skill') or inp.get('file_path') or ''
                k=cat(cmd) if nm=='Bash' else ('tool:'+str(nm))
                rows.append((t0,(t-t0).total_seconds(),k,str(cmd)[:160]))
    return ts,rows
def codex(f):
    calls={}; rows=[]; ts=[]
    for l in open(f,errors='replace'):
        try: d=json.loads(l)
        except: continue
        t=d.get('timestamp')
        if not t: continue
        t=T(t); ts.append(t); p=d.get('payload') or {}
        if p.get('type') in('function_call','custom_tool_call','local_shell_call'):
            a=p.get('arguments') or p.get('input') or ''
            try: a=json.loads(a) if isinstance(a,str) else a
            except: pass
            cmd=a.get('command') or a.get('cmd') or a if isinstance(a,dict) else a
            if isinstance(cmd,list): cmd=' '.join(map(str,cmd))
            calls[p.get('call_id')]=(t,p.get('name'),str(cmd))
        elif p.get('type') in('function_call_output','custom_tool_call_output') and p.get('call_id') in calls:
            t0,nm,cmd=calls.pop(p['call_id'])
            k=cat(cmd) if nm in('shell','exec_command','local_shell','shell_command','container.exec') else 'tool:'+str(nm)
            rows.append((t0,(t-t0).total_seconds(),k,cmd[:160]))
    return ts,rows
if __name__=='__main__':
    for n in sys.argv[1:]:
        fs=sorted(set(os.path.realpath(p) for p in glob.glob(os.path.expanduser(f'~/.claude/projects/-home-orangekid--aiur-w-its-everdred-open-games-{n}/*.jsonl'))))
        cx=[l.split()[0] for l in open('codex-index.txt') if l.rstrip().endswith(f'open-games/{n}"')]
        for f,fn in [(f,claude) for f in fs]+[(f,codex) for f in cx]:
            ts,rows=fn(f)
            if not ts: continue
            wall=(max(ts)-min(ts)).total_seconds(); tool=sum(r[1] for r in rows)
            by=collections.Counter()
            for r in rows: by[r[2]]+=r[1]
            print(f'#{n} {"claude" if fn is claude else "codex"} {min(ts):%m-%d %H:%M:%S}→{max(ts):%H:%M:%S} wall {wall/60:.1f}m tools {tool/60:.1f}m ({len(rows)} calls) model/other {(wall-tool)/60:.1f}m')
            print('   ',', '.join(f'{k} {v/60:.1f}m' for k,v in by.most_common(9)))
            for r in sorted(rows,key=lambda r:-r[1])[:5]: print(f'      {r[1]/60:5.1f}m {r[0]:%H:%M:%S} [{r[2]}] {r[3][:120]!r}')
