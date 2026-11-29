#!/usr/bin/env python3
"""Print a Codex rollout as a command timeline: start time, duration, command head.
usage: rollout.py <rollout.jsonl> [min_seconds]"""
import json,sys,datetime as dt
f=sys.argv[1]; mn=float(sys.argv[2]) if len(sys.argv)>2 else 0
P=lambda s: dt.datetime.fromisoformat(s.replace('Z','+00:00'))
calls={}; rows=[]; prev=None
for line in open(f):
    try: o=json.loads(line)
    except: continue
    ts=o.get('timestamp'); p=o.get('payload') or {}
    t=p.get('type')
    if o.get('type')=='turn_context' or t in('task_started','user_message'):
        txt=''
        if t=='user_message': txt=' '.join(str(p.get('message',''))[:160].split())
        rows.append((ts,0,'## '+(t or 'turn_context')+' '+txt)) if t else None
    if t in('function_call','custom_tool_call','local_shell_call'):
        a=p.get('arguments') or p.get('input') or ''
        try:
            j=json.loads(a); a=j.get('command') or j.get('cmd') or a
            if isinstance(a,list): a=' '.join(a[-1:])
        except Exception: pass
        calls[p.get('call_id')]=(ts,p.get('name','')+': '+' '.join(str(a).split())[:170])
    if t in('function_call_output','custom_tool_call_output'):
        c=calls.pop(p.get('call_id'),None)
        if c:
            d=(P(ts)-P(c[0])).total_seconds()
            if d>=mn: rows.append((c[0],d,c[1]))
    if t=='agent_message': rows.append((ts,0,'>> '+' '.join(str(p.get('message',''))[:200].split())))
rows.sort()
for ts,d,txt in rows: print(ts[11:19],'%6.0fs'%d,txt)
