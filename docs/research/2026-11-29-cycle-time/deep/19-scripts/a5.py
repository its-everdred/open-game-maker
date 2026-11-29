import json,os,collections,re
from datetime import datetime,timezone
C=os.path.expanduser('~/.cache/ogm-cycle-time/19')
rows=json.load(open(C+'/picks.json'))
noted=[d for d in rows if (d.get('note') or '').strip() or d.get('notes')]
assert len(noted)==226
codes={}
def S(cls,*lines):
    for l in lines: codes[l]=cls
# line numbers refer to the dump (first noted pick = 74)
S('SPEC wrong target / wrong deliverable / unasked (ticket text)',75,93,98,138,152,169,269,298,299)
S('SPEC wrong phase or order (engine/animation before mock or prerequisites)',100,103,113,115,117,130,142,154,163,183,204,264)
S('CONTEXT Kevin\'s own reference, earlier answer or sibling approved work not carried',79,128,133,166,186,201,206,209,210,218,247,263,283,294)
S('SKILL style rules / pack assets / design skills not loaded',77,81,82,106,118,123,124,126,129,135,137,153,160,161)
S('MEDIA round not reviewable (no image, not playable, wrong format, unclear what to judge)',96,99,114,120,127,139,168,188,207,213,216,223,227,230,231,236,242,243,245,246,252,259,267,271,275)
S('DUP review not needed or repeated (already approved, duplicate card, no visible change, bug fix)',92,104,162,176,211,240,241,244,248,249,289,290,291,292)
S('EXEC built wrong vs a clear ask (no self-check)',76,94,101,105,112,125,134,136,151,164,167,170,173,177,184,199,228,237,261,265,266,272,293,295)
S('LOOK not matching reference yet (iteration on fidelity)',84,86,87,88,89,91,95,102,111,119,141,147,155,156,171,174,175,202,205,208,220,232)
S('TASTE new direction or preference from Kevin',74,78,80,83,85,90,116,121,122,131,132,143,146,157,158,172,185,195,196,197,219,250,270,274,282)
S('STOP hold or stop work',180,192,193,198)
out=[]
for i,d in enumerate(noted):
    ln=74+i; cls=codes.get(ln,'OK approve / pick with a small add-on')
    out.append(dict(line=ln,at=d['at'],repo=d['repo'],ticket=d['ticket'],key=d['key'],cls=cls,note=(d.get('note') or '')[:200],label=d['label']))
json.dump(out,open(C+'/picks-classified.json','w'),indent=0)
c=collections.Counter(o['cls'] for o in out)
neg=sum(v for k,v in c.items() if not k.startswith('OK'))
print('noted picks',len(out),'negative/needs-work',neg)
for k,v in c.most_common(): print(f'{v:4d} {100*v/neg if not k.startswith("OK") else 0:4.0f}%  {k}')
# by period
def day(o): return datetime.fromtimestamp(o['at']/1000,timezone.utc).strftime('%m-%d')
per=collections.defaultdict(collections.Counter)
for o in out:
    if o['cls'].startswith('OK'): continue
    p='11-18..11-22' if day(o)<='11-22' else ('11-23..11-25' if day(o)<='11-25' else '11-26..11-29')
    per[p][o['cls'].split()[0]]+=1
for p in sorted(per): print(p,sum(per[p].values()),dict(per[p].most_common()))
# all picks: per-ticket verdict counts and first-pass
negre=re.compile(r'change|revise|dislike|neither|none|unclear|needs',re.I)
cl={o['key']:o['cls'] for o in out}
byt=collections.defaultdict(list)
for d in rows:
    if not d['ticket']: continue
    ch=d['choice'] if isinstance(d['choice'],str) else ' '.join(map(str,d['choice'].values()))
    if d['key'] in cl: bad=not cl[d['key']].startswith('OK')
    else: bad=bool(negre.search(ch)) and 'like' not in ch.replace('dislike','')
    byt[(d['repo'],d['ticket'])].append((d['at'],bad))
n=len(byt); v=sorted(len(x) for x in byt.values())
first_ok=sum(1 for x in byt.values() if not sorted(x)[0][1])
print('tickets with Kevin picks',n,'picks',sum(v),'median per ticket',v[n//2],'p90',v[int(.9*n)],'max',v[-1])
print('first Kevin verdict on a ticket was approving:',first_ok,f'({100*first_ok/n:.0f}%)')
negs=sorted(sum(1 for _,b in x if b) for x in byt.values())
print('send-backs per ticket: 0:',sum(1 for x in negs if x==0),'1:',sum(1 for x in negs if x==1),'2-3:',sum(1 for x in negs if 2<=x<=3),'4+:',sum(1 for x in negs if x>=4),'total',sum(negs))
top=sorted(((sum(1 for _,b in x if b),len(x),k) for k,x in byt.items()),reverse=True)[:15]; print(top)
tot=len(rows); print('all picks',tot,'ticket 0 picks',sum(1 for d in rows if not d['ticket']))
