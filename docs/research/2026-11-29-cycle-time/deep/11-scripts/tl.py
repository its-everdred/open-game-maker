import json,csv,re,os,glob,sys,collections
from datetime import datetime,timezone
H=os.path.expanduser('~')
S='/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/ct'
R='/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time'
EX=H+'/.aiur/repo/its-everdred/open-game-maker-2000/executor'
def T(s):
    if not s: return None
    s=s.replace('+00:00','Z')
    s=re.sub(r'\.\d+','',s)
    return datetime.strptime(s,'%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc)
sel=json.load(open(H+'/.cache/ogm-cycle-time/mg/sel.json'))
prs={p['number']:p for p in json.load(open(S+'/og-prs.json'))}
stages={int(r['pr']):r for r in csv.DictReader(open(R+'/notes/02b-pr-stages.csv'))}
pubs=collections.defaultdict(list)
for r in csv.DictReader(open(R+'/notes/02b-pr-game-publish.csv')): pubs[int(r['pr'])].append(r)
decs=collections.defaultdict(list)
for r in csv.DictReader(open(R+'/notes/02-decisions-games.csv')): decs[int(r['ticket'])].append(r)
hs=open(EX+'/host-steps.log',errors='replace').read().splitlines()
# host-steps: attach timestamp to exit lines (previous timestamped line)
hsev=[]; last=None
for l in hs:
    m=re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) (.*)',l)
    if m: last=T(m.group(1)); hsev.append((last,m.group(2),True))
    else: hsev.append((last,l,False))
batches={}
for f in glob.glob(EX+'/og-merge-batch-*.log'):
    bid=re.search(r'batch-(.*)\.log',f).group(1)
    batches[bid]=open(f,errors='replace').read().splitlines()
out={}
for x in sel:
    n=int(x['ticket']); ev=[]
    tl=json.load(open(f'{S}/games/tl/tl-{n}.json'))
    for e in tl:
        t=T(e.get('created_at') or e.get('submitted_at')); k=e.get('event')
        if k in('labeled','unlabeled'):
            nm=e['label']['name']
            if nm.startswith('agent:') or nm.startswith('model:') or nm.startswith('phase:'): ev.append((t,'label','+'+nm if k=='labeled' else '-'+nm))
        elif k=='commented':
            b=(e.get('body') or ''); ev.append((t,'comment',b[:140].replace('\n',' | ')+f' [{len(b)}c]'))
        elif k in('closed','reopened'): ev.append((t,k,''))
        elif k=='cross-referenced':
            ev.append((t,'xref','#'+str((e.get('source') or {}).get('issue',{}).get('number'))))
    for pn in [int(p) for p in x['prs'].split()]:
        p=prs.get(pn)
        if not p: ev.append((None,'pr-missing',str(pn))); continue
        ev.append((T(p['createdAt']),'pr-open',f'PR {pn} draft_now={p["isDraft"]} files={len(p["files"]["nodes"])}'))
        for c in p['commits']['nodes']: ev.append((T(c['commit']['committedDate']),'commit',f'PR {pn} {c["commit"]["oid"][:9]}'))
        for e in p['timelineItems']['nodes']: ev.append((T(e['createdAt']),'pr-'+e['__typename'],f'PR {pn}'))
        st=stages.get(pn)
        if st:
            for k in('first_publish_ok','all_published','qa_done'):
                if st[k]: ev.append((T(st[k]),k,f'PR {pn} {st.get("qa_state","") if k=="qa_done" else st["games_published"]}'))
        for t,l,ts in hsev:
            if t and (re.search(rf'(#|merge |stills ){pn}\b',l) or re.search(rf'og-batch \S+:.*\b{pn}\b',l)): ev.append((t,'hs' if ts else 'hs~',l[:160]))
        for bid,L in batches.items():
            if not re.search(rf'\[.*\b{pn}\b.*\]',L[0]): continue
            for l in L:
                m=re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) (.*)',l)
                if m: ev.append((T(m.group(1)),'batch',m.group(2)[:150]))
            ev.append((datetime.fromtimestamp(os.path.getmtime(f'{EX}/og-merge-batch-{bid}.log'),timezone.utc),'batch-end',bid+' '+' / '.join(l for l in L if re.match(r'(#%d|exit=\d og-publish|publish |not published)'%pn,l))[:300]))
    for t,l,ts in hsev:
        if t and re.search(rf'(#|stills |for ){n}\b',l): ev.append((t,'hs' if ts else 'hs~',l[:160]))
    for d in decs.get(n,[]):
        ev.append((T(d['requested']),'command',f'{d["decision_id"]} {d["kind"]} blocking={d["blocking"]} {d["question"][:80]}'))
        if d['ended']: ev.append((T(d['ended']),'command-end',f'{d["decision_id"]} {d["end_event"]} {d["end_cause"]}'))
    ev=[e for e in ev if e[0]]; ev=sorted(set(ev))
    out[n]=ev
import pickle; pickle.dump(out,open(H+'/.cache/ogm-cycle-time/mg/ev.pkl','wb'))
for n in ([int(a) for a in sys.argv[1:]] or out):
    x=[s for s in sel if int(s['ticket'])==n][0]
    print(f'\n===== #{n} {x["title"]} | filed→merged {x["h_filed_merged"]}h prs={x["prs"]}')
    prev=None
    for t,k,d in out[n]:
        gap='' if prev is None else f'+{(t-prev).total_seconds()/60:6.1f}'
        print(t.strftime('%m-%d %H:%M:%S'),f'{gap:>8}',f'{k:12}',d); prev=t
