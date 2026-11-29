import json,csv,sys
from datetime import datetime,timezone
from tl import *
def T(s): return datetime.fromisoformat(s.replace('Z','+00:00'))
PRI=['agent:error','agent:parked','agent:paused','agent:paused-agent','agent:paused-usage-limit','agent:blocked','agent:in-progress','agent:ci-red','agent:rework','agent:human-review','agent:ci-wait','agent:retrying','agent:todo','agent:queued']
W=T('2026-11-15T00:00:00Z')
out=[]
for repo in ['core','games']:
    itl,ptl,prs,led=load(repo)
    prd={str(p['number']):p for p in prs}
    for t,x in led.items():
        if not x['merged'] or x['merged']<'2026-11-15': continue
        m=T(x['merged']); filed=T(x['filed'])
        evs=events(repo,t)
        # pc:* treated as agent:*
        labs=set(); segs=[]; cur=None; curt=filed; hold=False
        def prim():
            L={l.replace('pc:','agent:') for l in labs}
            for p in PRI:
                if p in L: return p
            return 'none'
        marks=[]
        for ts,e in evs:
            tt=T(ts)
            if tt>m: break
            if e[0] in '+-' and (e[1:].startswith(('agent:','pc:','hold:','needs-triage'))):
                st=prim()+('+hold' if any(l.startswith('hold:') for l in labs) else '')+('+triage' if 'needs-triage' in labs else '')
                if tt>curt: segs.append((curt,tt,st))
                curt=tt
                if e[0]=='+': labs.add(e[1:])
                else: labs.discard(e[1:])
            elif e.startswith('PR') or e in('ClosedEvent','ReopenedEvent'):
                marks.append((tt,e))
        st=prim()
        if m>curt: segs.append((curt,m,st))
        # merge adjacent same
        ms=[]
        for s in segs:
            if ms and ms[-1][2]==s[2] and ms[-1][1]==s[0]: ms[-1]=(ms[-1][0],s[1],s[2])
            else: ms.append(s)
        # PR creation
        pcs=[]
        for p in (x['prs'] or '').replace(';',' ').replace('|',' ').split():
            pp=prd.get(p.strip('#'))
            if pp: pcs.append((pp['createdAt'],p,pp['mergedAt'],pp['headRefName']))
        start=max(filed,W)
        if repo=='games' and int(t)<=44:
            # hold lift = last +agent:todo before first in-progress/PR after 11-18
            start=max(start,T('2026-11-19T11:00:00Z'))
        tot=(m-start).total_seconds()/3600
        parked=sum((min(b,m)-max(a,start)).total_seconds()/3600 for a,b,s in ms if ('parked' in s or 'hold' in s) and min(b,m)>max(a,start))
        adj=tot-parked
        clip=[(max(a,start),b,s) for a,b,s in ms if b>start]
        clip.sort(key=lambda s:-(s[1]-s[0]).total_seconds())
        out.append(dict(repo=repo,t=t,title=x['title'],game=x['game'],filed=x['filed'],merged=x['merged'],tot=tot,parked=parked,adj=adj,top=clip[:4],prs=pcs,x=x,segs=ms,marks=marks))
out.sort(key=lambda r:-r['adj'])
json.dump([{k:(v if k not in('top','segs','marks') else [(a.isoformat(),(b.isoformat() if hasattr(b,'isoformat') else b),*c) for a,b,*c in v]) for k,v in r.items() if k!='x'} for r in out],open('rank.json','w'))
for r in out[:int(sys.argv[1])]:
    print(f"{r['repo']} #{r['t']} {r['title'][:60]} [{r['game']}] filed {r['filed'][5:16]} merged {r['merged'][5:16]} tot {r['tot']:.0f} parked {r['parked']:.0f} ADJ {r['adj']:.0f} disp {r['x']['dispatches']} rw {r['x']['rework_rounds']}")
    print('    top:',' | '.join(f"{s} {(b-a).total_seconds()/3600:.0f}h {a.strftime('%d %H:%M')}→{b.strftime('%d %H:%M')}" for a,b,s in r['top']))
    print('    prs:',' '.join(f"#{p} c{c[5:16]} m{(mm or '-')[5:16]} {h}" for c,p,mm,h in r['prs']))
