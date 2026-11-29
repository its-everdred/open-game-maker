import json,os,collections,re,csv
C=os.path.expanduser('~/.cache/ogm-cycle-time/19')
R='/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad/ct/ledger/raw'
sk=collections.defaultdict(set); first={}
rx=re.compile(r'skills/([\w\-]+)/(?:SKILL\.md|[\w\-/]+\.md)')
for l in open(C+'/events.ndjson'):
    r,tk,t,name,txt=json.loads(l)
    if name!='agent.command': continue
    first.setdefault((r,tk),t)
    for m in rx.findall(txt): sk[(r,tk)].add(m)
print('tickets with commands',len(first))
allsk=collections.Counter(s for v in sk.values() for s in v)
print(allsk.most_common(45))
design={'impeccable','frontend-design','ce-frontend-design','gm-design-loop','claude-design','gm-claude-design','gm-ui','gm-hud','ui-design-system','gm-design','landing-page-design'}
print('design-ish skills seen:',{s:c for s,c in allsk.items() if re.search('design|ui|hud|impecc|front',s)})
uire=re.compile(r'\b(ui|hud|button|menu|screen|title|logo|icon|layout|plaque|panel|card|font|glass|composer|chat|page|modal|sheet|pill|badge|bar)\b',re.I)
for repo,fn in (('games','open-games'),('core','open-game-maker')):
    iss={i['number']:i for i in json.load(open(f'{R}/issues-{fn}.json')) if 'pull_request' not in i}
    tot=0;hit=0;role=0;rolehit=0;ver=0;ex=[]
    for (r,tk),t in first.items():
        if r!=repo or t<'2026-11-22' or tk not in iss: continue
        i=iss[tk]; labs={l['name'] for l in i['labels']}
        if not uire.search(i['title']): continue
        tot+=1; s=sk[(r,tk)]
        d=bool({x for x in s if re.search('design|impecc|front|hud|gm-ui',x)})
        hit+=d; ver+=('gm-verify' in s)
        if 'role:ui' in labs or 'role:visual' in labs or 'build-lane:design' in labs:
            role+=1; rolehit+=d
        elif not d and len(ex)<12: ex.append((tk,i['title'][:50]))
    print(f'== {repo}: UI-looking tickets first worked since 11-22: {tot}; read any design/UI skill: {hit} ({100*hit/max(tot,1):.0f}%); read gm-verify: {ver}; carry role:ui/visual/design label now: {role} (of those read a design skill: {rolehit})')
    print('   examples without:',ex)
for k in [('games',1182),('games',1183),('games',1184),('core',1578),('core',1626),('games',1133)]: print(k,sorted(sk[k]))
