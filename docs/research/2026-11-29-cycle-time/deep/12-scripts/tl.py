import json,sys,csv
S='/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/ct'
RN={'core':'open-game-maker','games':'open-games'}
_c={}
def load(repo):
    if repo in _c: return _c[repo]
    n=RN[repo]
    itl=json.load(open(f'{S}/ledger/raw/tl-issue-{n}.json'))
    ptl=json.load(open(f'{S}/ledger/raw/tl-pr-{n}.json'))
    prs=json.load(open(f'{S}/ledger/raw/prs-{n}.json'))
    led={x['ticket']:x for x in csv.DictReader(open(f'/home/orangekid/games/open-game-maker-2000/docs/research/2026-11-29-cycle-time/data/ledger-{repo}.csv'))}
    _c[repo]=(itl,ptl,prs,led); return _c[repo]
def events(repo,t):
    itl,ptl,prs,led=load(repo)
    ev=[]
    for e in itl.get(str(t),{}).get('events',[]):
        ty=e['__typename']
        if ty in('LabeledEvent','UnlabeledEvent'):
            ev.append((e['createdAt'],('+' if ty[0]=='L' else '-')+e['label']['name']))
        else: ev.append((e['createdAt'],ty))
    x=led.get(str(t))
    if x:
        ev.append((x['filed'],'FILED'))
        for p in (x['prs'] or '').replace(';',' ').replace('|',' ').split():
            p=p.strip('#')
            for e in ptl.get(p,{}).get('events',[]):
                ev.append((e['createdAt'],f"PR{p}:{e['__typename']}"))
    ev.sort()
    return ev
if __name__=='__main__':
    repo=sys.argv[1]
    for t in sys.argv[2:]:
        _,_,_,led=load(repo); x=led[t]
        print('=====',repo,t,x['title'],'| prs',x['prs'],'| merged',x['merged'])
        last=None
        for ts,e in events(repo,t):
            if any(s in e for s in ('priority','game:','role:','lane','phase','model:','build-lane','body-fix','system:','type:')) and not e.startswith('PR'): continue
            print(' ',ts[5:16],e)
