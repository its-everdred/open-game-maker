#!/usr/bin/env python3
"""Merge an issue timeline and its PR timeline into one minute-by-minute list.
usage: tl.py <cache-dir> <repo-short> <issue> <pr>"""
import json,sys
d,s,n,pr=sys.argv[1:5]
ev=[]
def load(f,tag):
    for e in json.load(open(f'{d}/{f}')):
        t=e.get('created_at') or e.get('submitted_at') or (e.get('committer') or {}).get('date')
        k=e.get('event')
        if k in('labeled','unlabeled'): txt=('+' if k=='labeled' else '-')+e['label']['name']
        elif k=='commented': txt='comment('+e['user']['login']+'): '+' '.join(e['body'].split())[:150]
        elif k=='committed': txt='commit '+e['sha'][:8]+' '+e['message'].split('\n')[0][:90]
        elif k=='cross-referenced': txt='xref '+str(e['source']['issue']['number'])+' '+e['source']['issue']['title'][:50]
        elif k=='reviewed': txt='review '+e['state']+' '+' '.join((e.get('body') or '').split())[:120]
        else: txt=k
        if k in('subscribed','mentioned'): continue
        ev.append((t,tag,txt))
load(f'{s}-{n}-tl.json','I')
load(f'{s}-pr{pr}-tl.json','P')
ev.sort(key=lambda x:x[0] or '')
out=[];prev=None
for t,tag,txt in ev:
    # collapse label bursts in the same second
    if out and out[-1][0]==t and out[-1][1]==tag and txt[0] in'+-' and out[-1][2][0] in '+-': out[-1][2]+=' '+txt
    else: out.append([t,tag,txt])
for t,tag,txt in out: print(t,tag,txt)
