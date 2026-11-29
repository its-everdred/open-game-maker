import json, re, os, sqlite3, subprocess, csv, statistics, glob, sys
from datetime import datetime, timezone, timedelta
E = os.path.expanduser('~/.aiur/repo/its-everdred/open-game-maker-2000/executor/')
OUT = sys.argv[1]
W0, W1 = '2026-11-15T00:00:00Z', '2026-11-30T00:00:00Z'
OG = os.path.expanduser('~/games/open-games')
GAMES = ['blobs', 'dusk-helm', 'goblin-cellar', 'restorebound']

def P(s):
    if s is None: return None
    s = s.replace('Z', '+00:00')
    return datetime.fromisoformat(s)
def iso(d): return d.strftime('%Y-%m-%dT%H:%M:%SZ') if d else ''
def mins(a, b): return round((b - a).total_seconds() / 60, 1) if a and b else ''
def mtime(f): return datetime.fromtimestamp(os.stat(f).st_mtime, timezone.utc)

prs = {p['number']: p for p in json.load(open('og-prs.json'))}

# ---------- runs: single og-merge (host-steps) ----------
hs = open(E + 'host-steps.log', errors='replace').read().splitlines()
tsre = re.compile(r'^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ) ')
runs = []  # dict(kind, pr, start, end, end_conf, exit, sha, batch)
for i, l in enumerate(hs):
    m = re.match(r'^(\S+Z) og-merge (\d+)@(\w+)', l)
    if not m: continue
    st = P(m.group(1)); pr = int(m.group(2)); ex = None; nxt = None
    for j in range(i + 1, min(i + 400, len(hs))):
        mm = re.match(rf'^exit=(\d+) host-steps merge {pr}$', hs[j])
        if mm and ex is None: ex = int(mm.group(1))
        t = tsre.match(hs[j])
        if t: nxt = P(t.group(1)); break
    runs.append(dict(kind='og-merge', pr=pr, start=st, end=nxt, end_conf='upper bound (next host-steps line)', exit=ex, sha=m.group(3), batch=''))

# bump og-merge runs started by auto-update
bumps = sorted([p for p in prs.values() if p['headRefName'] == 'executor/core-bump'], key=lambda p: p['createdAt'])
def bump_at(t):
    for p in bumps:
        c = P(p['createdAt']); e = P(p['mergedAt'] or p['closedAt']) if (p['mergedAt'] or p['closedAt']) else None
        if c - timedelta(minutes=2) <= t and (e is None or t <= e + timedelta(minutes=1)): return p['number']
au = open(E + 'auto-update.log', errors='replace').read().splitlines()
for i, l in enumerate(au):
    m = re.match(r'^(\S+Z) open-games: og-merge started for bump PR', l)
    if m:
        t = P(m.group(1)); n = bump_at(t)
        runs.append(dict(kind='bump-og-merge', pr=n, start=t, end=None, end_conf='', exit=None, sha='', batch=''))

# ---------- batches ----------
batches = []
for f in sorted(glob.glob(E + 'og-merge-batch-*.log')):
    bid = re.search(r'batch-(\w+)\.log', f).group(1)
    L = open(f, errors='replace').read().splitlines()
    st = P(re.match(r'^(\S+Z)', L[0]).group(1)) if L and tsre.match(L[0]) else datetime.strptime(bid, '%Y%m%dT%H%M%SZ').replace(tzinfo=timezone.utc)
    end = mtime(f); fin = any(re.match(r'^exit=\d+ og-batch', x) for x in L)
    sets = []; cur = {}
    for x in L:
        m = re.match(r'^(\S+Z) CI set (\d+) \[([\d ]+)\] \(parallel (\d+), load ([\d.]+)', x)
        if m: sets.append(dict(k=m.group(2), start=P(m.group(1)), prs=m.group(3).split(), par=int(m.group(4)), load=float(m.group(5)), rc=None))
        m = re.match(r'^set (\d+) \[([\d ]+)\]: exit (\d+)', x)
        if m:
            for s in sets:
                if s['k'] == m.group(1): s['rc'] = int(m.group(3))
    prx = {int(a): int(b) for a, b in re.findall(r'^#(\d+): exit=(\d+)', '\n'.join(L), re.M)}
    merged = [int(a) for a in re.findall(r'^#(\d+): merged$', '\n'.join(L), re.M)]
    pubs = re.findall(r'^exit=(\d+) og-publish (\S+)', '\n'.join(L), re.M)
    bis = 'bisecting' in '\n'.join(L)
    batches.append(dict(id=bid, start=st, end=end, finished=fin, sets=sets, prx=prx, merged=merged, pubs=pubs, bisect=bis, lines=L))
    for p, x in prx.items():
        ss = [s for s in sets if str(p) in s['prs']]
        runs.append(dict(kind='og-batch', pr=p, start=(ss[0]['start'] if ss else st), end=None, end_conf='', exit=x, sha='', batch=bid))

# ---------- publishes from DB ----------
db = sqlite3.connect('file:' + os.path.expanduser('~/.local/share/ogm/data/ogm.sqlite3') + '?mode=ro', uri=True)
builds = {}
for slug, bid, sha, cat, status in db.execute("select g.slug,b.id,b.git_sha,b.created_at,b.status from builds b join games g on g.id=b.game_id where b.created_at>='2026-11-13'"):
    builds.setdefault(slug, []).append(dict(id=bid, sha=sha, t=P(cat), status=status))
for v in builds.values(): v.sort(key=lambda b: b['t'])
anc_cache = {}
def is_anc(a, b):
    k = (a, b)
    if k not in anc_cache:
        r = subprocess.run(['git', '-C', OG, 'merge-base', '--is-ancestor', a, b], capture_output=True)
        anc_cache[k] = {0: True, 1: False}.get(r.returncode, None)
    return anc_cache[k]
def first_build(slug, oid, after):
    for b in builds.get(slug, []):
        if b['t'] < after or b['status'] != 'tested': continue
        a = is_anc(oid, b['sha'])
        if a: return b
        if a is None: return dict(b, unknown=True)
    return None

# QA per build
qa = {}
for f in glob.glob(os.path.expanduser('~/.local/state/ogm/qa/game-publish/build_*.log')):
    bid = os.path.basename(f).split('.')[0]; txt = open(f, errors='replace').read()
    q = qa.setdefault(bid, dict(t=mtime(f), exits={}, own=[], txt=''))
    q['t'] = max(q['t'], mtime(f)); q['txt'] += txt
    for a, b in re.findall(r'^exit=(\d+) (qa-[\w-]+)', txt, re.M): q['exits'][b] = max(q['exits'].get(b, 0), int(a))
    q['own'] += re.findall(r'^(\S+) ' + bid + r': (.*)$', txt, re.M)

def games_of(p):
    fs = [n['path'] for n in p['files']['nodes']]
    g = sorted({m.group(1) for f in fs for m in [re.match(r'games/([^/]+)/', f)] if m and m.group(1) in GAMES})
    shared = any(re.match(r'^(vendor/|packages/|pnpm-lock\.yaml$)', f) for f in fs)
    return (GAMES if shared else g), shared, fs

vis = {}
for l in hs:
    m = re.match(r'^(\S+Z) host-steps: #(\d+) PR #(\d+) ready at (\w+) without stills', l)
    if m: vis.setdefault(int(m.group(3)), []).append(P(m.group(1)))
# ---------- per-PR stages ----------
rows = []
for n, p in sorted(prs.items()):
    if not p['mergedAt'] or not (W0 <= p['mergedAt'] < W1): continue
    merged = P(p['mergedAt']); created = P(p['createdAt'])
    last_commit = P(p['commits']['nodes'][0]['commit']['committedDate']) if p['commits']['nodes'] else None
    ev = p['timelineItems']['nodes']
    readys = [P(e['createdAt']) for e in ev if e['__typename'] == 'ReadyForReviewEvent' and P(e['createdAt']) <= merged]
    fps = [P(e['createdAt']) for e in ev if e['__typename'] == 'HeadRefForcePushedEvent' and P(e['createdAt']) <= merged]
    cands = [created] + readys + fps + ([last_commit] if last_commit and last_commit <= merged else [])
    ready = max(cands)
    myr = sorted([r for r in runs if r['pr'] == n and r['start'] <= merged + timedelta(minutes=1)], key=lambda r: r['start'])
    # merge start: last run that started at/after ready (the one that merged); fallback the last run
    after = [r for r in myr if r['start'] >= ready - timedelta(minutes=2)]
    win = after[-1] if after else (myr[-1] if myr else None)
    first_after = after[0] if after else None
    vg = [t for t in vis.get(n, []) if ready - timedelta(minutes=5) <= t <= (first_after['start'] if first_after else merged)]
    gs, shared, fs = games_of(p)
    oid = p['mergeCommit']['oid'] if p['mergeCommit'] else None
    pub = {}
    gs = [g for g in gs if builds.get(g) and builds[g][0]['t'] < merged]   # only games registered (a build exists) before the merge
    for g in gs:
        b = first_build(g, oid, merged) if oid else None
        pub[g] = b
    okb = [b for b in pub.values() if b]
    firstpub = min((b['t'] for b in okb), default=None)
    lastpub = max((b['t'] for b in okb), default=None) if len(okb) == len(gs) and gs else None
    qv = []
    for g, b in pub.items():
        if b and b['id'] in qa: qv.append((g, qa[b['id']]))
    qa_t = max((q['t'] for g, q in qv), default=None)
    st = [('fail' if any(v for v in q['exits'].values()) else 'pass' if q['exits'] else 'no-check') for g, q in qv]
    qa_ok = 'fail' if 'fail' in st else 'pass' if 'pass' in st else ('no-check' if st else '')
    rows.append(dict(pr=n, title=p['title'][:70], branch=p['headRefName'], games=' '.join(gs), shared=int(shared),
        created=iso(created), ready=iso(ready), ready_src=('ready_event' if readys and ready in readys else 'force_push' if ready in fps else 'last_commit' if ready == last_commit else 'created'),
        runs_before_merge=len(myr), first_start_after_ready=iso(first_after['start']) if first_after else '', merge_start=iso(win['start']) if win else '',
        merge_kind=win['kind'] if win else 'none(hand/gh)', batch=win['batch'] if win else '', merged=iso(merged),
        first_publish_ok=iso(firstpub), all_published=iso(lastpub), games_published=f"{len(okb)}/{len(gs)}",
        qa_done=iso(qa_t), qa_state=qa_ok,
        visgate=iso(vg[0]) if vg else '', min_visgate_to_start=mins(vg[0], first_after['start']) if vg and first_after else '',
        min_created_to_ready=mins(created, ready),
        min_a_ready_to_start=mins(ready, first_after['start']) if first_after else '',
        min_a2_ready_to_winning_start=mins(ready, win['start']) if win and win['start'] >= ready - timedelta(minutes=2) else '',
        min_bc_start_to_merged=mins(win['start'], merged) if win else '',
        min_ready_to_merged=mins(ready, merged),
        min_d_merged_to_first_pub=mins(merged, firstpub), min_d_merged_to_all_pub=mins(merged, lastpub),
        min_e_pub_to_qa=mins(lastpub or firstpub, qa_t)))

def wcsv(name, rs, cols=None):
    if not rs: return
    cols = cols or list(rs[0].keys())
    with open(os.path.join(OUT, name), 'w', newline='') as fh:
        w = csv.DictWriter(fh, cols, extrasaction='ignore'); w.writeheader(); w.writerows(rs)
wcsv('02b-pr-stages.csv', rows)

# runs CSV (single og-merge + bump; batch per PR)
rr = []
for r in sorted(runs, key=lambda r: r['start']):
    if not (W0 <= iso(r['start']) < W1): continue
    p = prs.get(r['pr']) or {}
    mg = P(p['mergedAt']) if p.get('mergedAt') else None
    ci_end = mg if (mg and r['start'] <= mg and r['exit'] in (0, None) and (mg - r['start']) < timedelta(hours=8)) else None
    gs = games_of(p)[0] if p else []
    rr.append(dict(kind=r['kind'], pr=r['pr'], batch=r['batch'], start=iso(r['start']), end=iso(r['end']), end_conf=r['end_conf'],
                   duration_min=mins(r['start'], r['end']), start_to_merged_min=mins(r['start'], ci_end), exit=r['exit'], games=' '.join(gs)))
wcsv('02b-og-merge-runs.csv', rr)

# batches CSV
br = []
for b in batches:
    if not (W0 <= iso(b['start']) < W1): continue
    ms = [P(prs[x]['mergedAt']) for x in b['merged'] if x in prs and prs[x]['mergedAt']]
    ci1 = b['sets'][0]['start'] if b['sets'] else None
    br.append(dict(batch=b['id'], start=iso(b['start']), end_mtime=iso(b['end']), finished=int(b['finished']), duration_min=mins(b['start'], b['end']),
        prs=len(b['prx']), merged=len(b['merged']), exit0=sum(1 for v in b['prx'].values() if v == 0), exit2_retry=sum(1 for v in b['prx'].values() if v == 2),
        exit1_red=sum(1 for v in b['prx'].values() if v == 1), exit5=sum(1 for v in b['prx'].values() if v == 5),
        ci_sets=len(b['sets']), red_sets=sum(1 for s in b['sets'] if s['rc'] not in (0, None)), bisect=int(b['bisect']),
        max_load=max((s['load'] for s in b['sets']), default=''),
        first_ci_start=iso(ci1), first_merge=iso(min(ms)) if ms else '', min_ci0_to_first_merge=mins(ci1, min(ms)) if ms else '',
        last_merge=iso(max(ms)) if ms else '', min_last_merge_to_end=mins(max(ms), b['end']) if ms else '',
        publishes=len(b['pubs']), publish_fail=sum(1 for x, g in b['pubs'] if x != '0'),
        pub_detail=' '.join(f"{g}:{x}" for x, g in b['pubs'])))
wcsv('02b-batches.csv', br)

# publishes CSV: every build in DB + QA, plus failed og-publish exits from logs
pr_ = []
for g, bs in builds.items():
    for b in bs:
        if not (W0 <= iso(b['t']) < W1): continue
        q = qa.get(b['id'])
        pr_.append(dict(source='db_build', game=g, build=b['id'], status=b['status'], sha=b['sha'][:9], created=iso(b['t']),
            qa_done=iso(q['t']) if q else '', min_to_qa=mins(b['t'], q['t']) if q else '',
            qa_state=('fail' if any(q['exits'].values()) else 'pass' if q['exits'] else 'no-check') if q else 'no-log', qa_exits=' '.join(f"{k}={v}" for k, v in sorted(q['exits'].items())) if q else '',
            own_line=('; '.join(x[1][:80] for x in q['own'])) if q else ''))
pr_.sort(key=lambda r: r['created'])
# failed publishes from logs
fails = []
for f in glob.glob(E + 'og-merge-*.log') + glob.glob(E + 'og-publish-*.log'):
    if 'closecheck' in f: continue
    txt = open(f, errors='replace').read()
    for x, g in re.findall(r'^exit=(\d+) og-publish (\S+)', txt, re.M):
        fails.append(dict(file=os.path.basename(f), game=g, exit=int(x), file_mtime=iso(mtime(f))))
wcsv('02b-publishes.csv', pr_)
wcsv('02b-publish-exits.csv', fails)
json.dump(dict(n_runs=len(rr)), open(os.path.join(OUT, '.tmp.json'), 'w'))
print('rows', len(rows), 'runs', len(rr), 'batches', len(br), 'builds', len(pr_), 'pubexits', len(fails))

# per game merged->published for every merged PR touching it
pg = []
for n, p in sorted(prs.items()):
    if not p['mergedAt'] or not (W0 <= p['mergedAt'] < W1) or not p['mergeCommit']: continue
    merged = P(p['mergedAt']); gs, shared, fs = games_of(p)
    for g in gs:
        if not (builds.get(g) and builds[g][0]['t'] < merged): continue
        b = first_build(g, p['mergeCommit']['oid'], merged)
        pg.append(dict(pr=n, bump=int(p['headRefName'] == 'executor/core-bump'), game=g, merged=iso(merged), build=b['id'] if b else '', published=iso(b['t']) if b else '', min_merged_to_pub=mins(merged, b['t']) if b else '', qa_state=(('fail' if any(qa[b['id']]['exits'].values()) else 'pass' if qa[b['id']]['exits'] else 'no-check') if b and b['id'] in qa else 'no-log')))
wcsv('02b-pr-game-publish.csv', pg)
