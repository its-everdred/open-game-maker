"""Per-ticket cycle-time ledger. Read-only over cached GitHub JSON, local logs, git and the OGM sqlite DB."""
import json, re, os, glob, sqlite3, subprocess, csv, statistics, importlib.util, bisect
from datetime import datetime, timezone

SC = '/tmp/claude-1001/-home-orangekid-games-open-game-maker-2000/40d2abe5-45a7-495a-93b5-3fd7c6705d68/scratchpad'
S = SC + '/ct/ledger'; R = S + '/raw'
HOME = os.path.expanduser('~')
EX = HOME + '/.aiur/repo/its-everdred/open-game-maker-2000/executor'
W = '2026-11-15T00:00:00Z'
NOW = datetime.now(timezone.utc)
REPOS = {'core': ('open-game-maker', HOME + '/games/open-game-maker-2000'), 'games': ('open-games', HOME + '/games/open-games')}

def T(s):
    if not s: return None
    if isinstance(s, datetime): return s
    return datetime.fromisoformat(s.replace('Z', '+00:00'))
def H(a, b):
    return None if a is None or b is None else round((b - a).total_seconds() / 3600, 2)
def iso(t): return t.strftime('%Y-%m-%dT%H:%M:%SZ') if t else ''

spec = importlib.util.spec_from_file_location('rlm', HOME + '/games/open-game-maker-2000/scripts/meta/review-loop-metric.py')
rlm = importlib.util.module_from_spec(spec); spec.loader.exec_module(rlm)

# ---------- git first-parent main order ----------
def fp_index(repo_dir):
    out = subprocess.run(['git', '-C', repo_dir, 'rev-list', '--first-parent', '--reverse', 'origin/main'], capture_output=True, text=True).stdout.split()
    idx = {h: i for i, h in enumerate(out)}
    return out, idx
def resolve(idx_list, short):
    if not short: return None
    for h in idx_list[1]:
        pass
    return None

GIT = {k: fp_index(v[1]) for k, v in REPOS.items()}
def pos(repo, sha):
    lst, idx = GIT[repo]
    if sha in idx: return idx[sha]
    if sha and len(sha) < 40:
        cands = [h for h in lst if h.startswith(sha)]
        if cands: return idx[cands[0]]
    return None

# ---------- core deploys (auto-update.log) ----------
core_deploys = {'services': [], 'web': []}
pat = re.compile(r'^(\S+Z) ogm: (services on|web deployed|deferred web deploy done) ([0-9a-f]{7,40})')
for line in open(EX + '/auto-update.log', errors='replace'):
    m = pat.match(line)
    if m:
        p = pos('core', m.group(3))
        if p is not None:
            core_deploys['services' if m.group(2) == 'services on' else 'web'].append((T(m.group(1)), p))
for k in core_deploys: core_deploys[k].sort()
def first_deploy(kind, mpos, after):
    for t, p in core_deploys[kind]:
        if t >= after and p >= mpos: return t
    return None

# ---------- games builds (ogm sqlite) ----------
db = sqlite3.connect(f'file:{HOME}/.local/share/ogm/data/ogm.sqlite3?mode=ro', uri=True)
slug_of = dict(db.execute('select id, slug from games'))
builds = []
for bid, gid, sha, created, status in db.execute('select id, game_id, git_sha, created_at, status from builds'):
    if status != 'failed': builds.append((T(created), slug_of.get(gid), bid, pos('games', sha), status))
builds.sort(key=lambda x: x[0])
# QA play passes per (slug, build): earliest log mtime that says "<slug> <build>: ok"
qa_ok = {}
for f in glob.glob(HOME + '/.local/state/ogm/qa/game-play/*.log') + glob.glob(HOME + '/.local/state/ogm/qa/game-publish/*.play.log'):
    mt = datetime.fromtimestamp(os.path.getmtime(f), timezone.utc)
    for line in open(f, errors='replace'):
        m = re.match(r'^(\S+) (build_\w+): ok\b', line.strip())
        if m:
            k = (m.group(1), m.group(2))
            if k not in qa_ok or mt < qa_ok[k]: qa_ok[k] = mt
QA_START = min(qa_ok.values()) if qa_ok else None
# in-app review rounds
rounds = {}
for ticket, posted, src in db.execute('select ticket, posted_at, source_tickets from review_rounds'):
    for t in [ticket] + (json.loads(src) if src and src.startswith('[') else []):
        t = str(t)
        if t.isdigit():
            rounds.setdefault(t, []).append(T(posted))

# ---------- artifact review page visibility (reuse review-loop-metric parsing) ----------
by_id, by_ticket = rlm.load_commands()
pubs = []
try: pubs = [(T(t), None) for t in json.load(open(HOME + '/.cache/ogm/review-loop-publishes.json'))['times']]
except Exception: pass
plog = rlm.newest(f'/tmp/claude-*/{rlm.PROJECT}/*/scratchpad/review-publish-log.txt')
logged = rlm.load_publish_log(plog) if plog else []
if logged: pubs = [p for p in pubs if p[0] < logged[0][0]]
pubs = sorted(pubs + logged, key=lambda x: x[0])
def page_visible(repo, n):
    best = None
    for c in by_ticket.get(('core' if repo == 'core' else 'open-games', str(n)), []):
        v = next((x for x, ks in pubs if x >= c['created'] and (ks is None or c['id'] in ks)), None)
        if v and (best is None or v < best): best = v
    return best
def first_cmd(repo, n):
    l = by_ticket.get(('core' if repo == 'core' else 'open-games', str(n)), [])
    return l[0]['created'] if l else None

# ---------- games host CI (host-steps.log starts, og-batch logs) ----------
host_ci = {}  # pr -> [start times]
for line in open(EX + '/host-steps.log', errors='replace'):
    m = re.match(r'^(\S+Z) og-merge (\d+)@', line)
    if m: host_ci.setdefault(int(m.group(2)), []).append(T(m.group(1)))
    m = re.match(r'^(\S+Z) og-batch \S+: \[?([\d ]+)\]?', line)
    if m:
        for n in m.group(2).split(): host_ci.setdefault(int(n), []).append(T(m.group(1)))
for f in glob.glob(EX + '/og-merge-batch-*.log'):
    first = open(f, errors='replace').readline()
    m = re.match(r'^(\S+Z) og-batch \S+: \[([\d ]+)\]', first)
    if m:
        for n in m.group(2).split(): host_ci.setdefault(int(n), []).append(T(m.group(1)))
for v in host_ci.values(): v.sort()
host_ci = {k: sorted(set(v)) for k, v in host_ci.items()}

# ---------- core CI runs ----------
runs = [json.loads(l) for l in open(R + '/runs-core.ndjson')]
runs_by_branch = {}
for r in runs: runs_by_branch.setdefault(r['head_branch'], []).append(r)

STATE_LABELS = {'queued': 'agent:queued', 'todo': 'agent:todo', 'in_progress': 'agent:in-progress', 'ci_wait': 'agent:ci-wait',
                'human_review': 'agent:human-review', 'rework': 'agent:rework', 'ci_red': 'agent:ci-red', 'error': 'agent:error',
                'paused': ('agent:paused', 'agent:parked'), 'retrying': 'agent:retrying', 'blocked': 'agent:blocked'}
ACTIVE = {'agent:todo', 'agent:in-progress', 'agent:ci-wait', 'agent:human-review', 'agent:rework', 'agent:ci-red', 'agent:error',
          'agent:paused', 'agent:parked', 'agent:done', 'agent:retrying', 'agent:blocked', 'agent:cancelled'}

def label_intervals(events, end):
    """Replay label adds/removes; return list of (t0, t1, frozenset(labels))."""
    evs = sorted([e for e in events if e['__typename'] in ('LabeledEvent', 'UnlabeledEvent')], key=lambda e: e['createdAt'])
    cur, last, out = set(), None, []
    for e in evs:
        t = T(e['createdAt'])
        if last is not None and t > last: out.append((last, min(t, end), frozenset(cur)))
        last = t if last is None or t > last else last
        (cur.add if e['__typename'] == 'LabeledEvent' else cur.discard)(e['label']['name'])
    if last is not None and end > last: out.append((last, end, frozenset(cur)))
    return [(a, b, s) for a, b, s in out if b > a]

ORDER = [('error', ('agent:error',)), ('paused', ('agent:paused', 'agent:parked')), ('in_progress', ('agent:in-progress',)),
         ('ci_red', ('agent:ci-red',)), ('rework', ('agent:rework',)), ('human_review', ('agent:human-review',)),
         ('ci_wait', ('agent:ci-wait',)), ('retrying', ('agent:retrying',)), ('todo', ('agent:todo',)), ('queued', ('agent:queued',)),
         ('blocked', ('agent:blocked',))]
def exclusive_hours(iv, start, cap):
    h = {k: 0.0 for k, _ in ORDER}; h['no_agent_label'] = 0.0
    covered = 0.0
    for a, b, s in iv:
        a = max(a, start); b = min(b, cap)
        if b <= a: continue
        d = (b - a).total_seconds() / 3600; covered += d
        k = next((k for k, labs in ORDER if any(x in s for x in labs)), 'no_agent_label')
        h[k] += d
    first = min((a for a, b, s in iv), default=cap)
    h['no_agent_label'] += max(0.0, (min(max(first, start), cap) - start).total_seconds() / 3600)
    return {k: round(v, 2) for k, v in h.items()}

def state_hours(iv, cap=None):
    h = {k: 0.0 for k in STATE_LABELS}
    h['queued_not_todo'] = 0.0; h['todo_not_dispatched'] = 0.0
    for a, b, s in iv:
        if cap is not None:
            if a >= cap: continue
            b = min(b, cap)
        d = (b - a).total_seconds() / 3600
        for k, lab in STATE_LABELS.items():
            labs = lab if isinstance(lab, tuple) else (lab,)
            if any(x in s for x in labs): h[k] += d
        if 'agent:queued' in s and not (s & ACTIVE): h['queued_not_todo'] += d
        if 'agent:todo' in s and 'agent:in-progress' not in s: h['todo_not_dispatched'] += d
    return {k: round(v, 2) for k, v in h.items()}

LINK_RE = re.compile(r'\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s*#(\d+)', re.I)
REF_RE = re.compile(r'\b(?:refs?|part of|for)\s*:?\s*#(\d+)', re.I)
ASK_RE = re.compile(r'Kevin[^\n\d]{0,20}?(2026-11-\d\d)(?:[ T]~?(\d\d:\d\d)\s*Z?)?')

def pr_ready(pr, ev):
    ev = sorted([e for e in ev if e['__typename'] in ('ReadyForReviewEvent', 'ConvertToDraftEvent')], key=lambda e: e['createdAt'])
    if not ev: return None if pr['isDraft'] else T(pr['createdAt'])
    if ev[0]['__typename'] == 'ConvertToDraftEvent': return T(pr['createdAt'])
    return T(ev[0]['createdAt'])

def build(repo):
    name, _ = REPOS[repo]
    issues = [x for x in json.load(open(f'{R}/issues-{name}.json')) if 'pull_request' not in x and (x['created_at'] >= W or (x.get('closed_at') or '') >= W)]
    itl = json.load(open(f'{R}/tl-issue-{name}.json'))
    prs = json.load(open(f'{R}/prs-{name}.json'))
    ptl = json.load(open(f'{R}/tl-pr-{name}.json'))
    inums = {x['number'] for x in issues}
    links = {}
    for p in prs:
        t = ptl.get(str(p['number']), {})
        nums = set(t.get('closing', [])) | {int(n) for n in LINK_RE.findall(p.get('body') or '')}
        m = re.search(r'(?:^|/)(?:aiur|issue|ticket)[-/](\d+)\b', p['headRefName'])
        if m: nums.add(int(m.group(1)))
        if not nums: nums = {int(n) for n in REF_RE.findall(p.get('body') or '')}
        p['_ev'] = t.get('events', [])
        for n in nums:
            if n in inums: links.setdefault(n, []).append(p)
    rows = []
    for x in issues:
        n = x['number']
        ev = itl.get(str(n), {}).get('events', [])
        filed = T(x['created_at']); closed = T(x.get('closed_at'))
        labels = [l['name'] for l in x['labels']]
        game = next((l.split(':', 1)[1] for l in labels if l.startswith('game:')), '')
        lab_add = lambda name: sorted(T(e['createdAt']) for e in ev if e['__typename'] == 'LabeledEvent' and e['label']['name'] == name)
        todo = lab_add('agent:todo'); inprog = lab_add('agent:in-progress')
        if not ev and not any(l.startswith('agent:') for l in labels) and not links.get(n): pass
        lp = sorted(links.get(n, []), key=lambda p: p['createdAt'])
        first_pr = T(lp[0]['createdAt']) if lp else None
        readys = [r for r in (pr_ready(p, p['_ev']) for p in lp) if r]
        ready = min(readys) if readys else None
        merged_prs = sorted([p for p in lp if p.get('mergedAt')], key=lambda p: p['mergedAt'])
        merged = T(merged_prs[0]['mergedAt']) if merged_prs else None
        last_merged = T(merged_prs[-1]['mergedAt']) if merged_prs else None
        # green CI
        green = ci_start = None; ci_attempts = 0
        if repo == 'core':
            for p in lp:
                rs = [r for r in runs_by_branch.get(p['headRefName'], []) if r['created_at'] >= p['createdAt']]
                ci_attempts += len(rs)
                g = [T(r['updated_at']) for r in rs if r['conclusion'] == 'success']
                if g and (green is None or min(g) < green): green = min(g)
                st = [T(r['created_at']) for r in rs]
                if st and (ci_start is None or min(st) < ci_start): ci_start = min(st)
        else:
            for p in lp:
                st = [t for t in host_ci.get(p['number'], []) if t >= T(p['createdAt'])]
                ci_attempts += len(st)
                if st and (ci_start is None or st[0] < ci_start): ci_start = st[0]
            green = merged if merged and ci_start else (merged if merged else None)  # host CI merges on green
        # publish / deploy
        published = prod_ok = None; publish_kind = ''
        if merged_prs:
            p0 = merged_prs[0]
            mc = (p0.get('mergeCommit') or {}).get('oid')
            mpos = pos(repo, mc)
            files = [f['path'] for f in (p0.get('files') or [])]
            if mpos is not None:
                if repo == 'core':
                    sv = first_deploy('services', mpos, merged)
                    web = any(f.startswith('apps/web/') for f in files)
                    wd = first_deploy('web', mpos, merged) if web else None
                    published = max(sv, wd) if (web and sv and wd) else (wd if web else sv)
                    if web and not wd: published = None
                    publish_kind = 'web+services' if web else 'services'
                else:
                    gs = sorted({f.split('/')[1] for f in files if f.startswith('games/') and f.count('/') >= 2})
                    if not gs and files: gs = None   # shared change: any game publish carries it
                    cand = [b for b in builds if b[0] >= merged and b[3] is not None and b[3] >= mpos and (gs is None or b[1] in gs)]
                    if gs != []:
                        if cand:
                            published = cand[0][0]; publish_kind = cand[0][1]
                            oks = [qa_ok[(b[1], b[2])] for b in cand if (b[1], b[2]) in qa_ok and (gs is None or b[1] in gs)]
                            oks = [t for t in oks if t >= published]
                            prod_ok = min(oks) if oks and published >= QA_START else None
                    else:
                        publish_kind = 'no-game-files'
        # Kevin-visible card
        pv = page_visible(repo, n)
        rv = min(rounds.get(str(n), []), default=None) if repo == 'games' else None
        card = min([t for t in (pv, rv) if t], default=None)
        # ask
        m = ASK_RE.search(x.get('body') or '')
        ask = T(m.group(1) + 'T' + (m.group(2) or '00:00') + ':00Z') if m else None
        ask_has_time = bool(m and m.group(2))
        end = closed or NOW
        iv = label_intervals(ev, NOW)
        sh = state_hours(iv)
        shm = state_hours(iv, cap=merged) if merged else None
        closes = sorted(T(e['createdAt']) for e in ev if e['__typename'] == 'ClosedEvent')
        after_merge = [t for t in inprog + todo if merged and t > merged + __import__('datetime').timedelta(minutes=2)]
        after_close = [t for t in inprog + todo if closes and t > closes[0]]
        redisp_merge = [t for t in inprog if merged and t > merged]
        redisp_close = [t for t in inprog if closes and t > closes[0]]
        row = {
            'repo': repo, 'ticket': n, 'title': x['title'][:90], 'game': game, 'state': x['state'],
            'labels_now': ' '.join(l for l in labels if l.startswith('agent:')),
            'ask': iso(ask) if ask_has_time else (ask.strftime('%Y-%m-%d') if ask else ''),
            'filed': iso(filed), 'first_todo': iso(todo[0] if todo else None), 'dispatched': iso(inprog[0] if inprog else None),
            'first_pr': iso(first_pr), 'pr_ready': iso(ready), 'ci_start': iso(ci_start), 'green_ci': iso(green),
            'merged': iso(merged), 'published': iso(published), 'publish_target': publish_kind, 'prod_verified': iso(prod_ok),
            'first_command': iso(first_cmd(repo, n)), 'card_visible': iso(card), 'closed': iso(closed),
            'prs': ' '.join(str(p['number']) for p in lp), 'prs_merged': len(merged_prs), 'ci_attempts': ci_attempts,
            'dispatches': len(inprog), 'rework_rounds': len(lab_add('agent:rework')), 'error_count': len(lab_add('agent:error')),
            'ci_red_count': len(lab_add('agent:ci-red')),
            'redispatch_after_merge': len(redisp_merge),
            'new_pr_after_redispatch': sum(1 for p in lp if redisp_merge and T(p['createdAt']) > redisp_merge[0]),
            'merged_pr_after_redispatch': sum(1 for p in merged_prs if redisp_merge and T(p['mergedAt']) > redisp_merge[0]),
            'first_redispatch_after_merge_h': H(merged, redisp_merge[0]) if redisp_merge else None, 'redispatch_after_close': len(redisp_close),
            'todo_or_dispatch_after_merge': len(after_merge), 'todo_or_dispatch_after_close': len(after_close),
            # stage hours
            'h_ask_filed': (H(ask, filed) if H(ask, filed) >= 0 else None) if ask_has_time else (round((filed - ask).total_seconds()/3600, 1) if ask and filed >= ask else None),
            'h_filed_todo': H(filed, todo[0] if todo else None),
            'h_todo_dispatched': H(todo[0], inprog[0]) if todo and inprog and inprog[0] >= todo[0] else None,
            'h_dispatched_pr': H(inprog[0] if inprog else None, first_pr) if inprog and first_pr and first_pr >= inprog[0] else None,
            'h_pr_ready': H(first_pr, ready),
            'h_ready_cistart': H(ready, ci_start) if ready and ci_start and ci_start >= ready else None,
            'h_ready_green': H(ready, green) if ready and green and green >= ready else None,
            'h_green_merged': H(green, merged) if green and merged and merged >= green else None,
            'h_merged_published': H(merged, published), 'h_published_verified': H(published, prod_ok),
            'h_merged_card': H(merged, card) if merged and card and card >= merged else None,
            'h_filed_card': H(filed, card),
            'h_filed_merged': H(filed, merged), 'h_filed_prod': H(filed, published), 'h_dispatched_merged': H(inprog[0] if inprog else None, merged) if inprog and merged and merged >= inprog[0] else None,
            'h_filed_closed': H(filed, closed),
        }
        for k, v in sh.items(): row['lh_' + k] = v
        for k, v in (exclusive_hours(iv, filed, merged) if merged else {}).items(): row['pm_' + k] = v
        row['_agent'] = bool(inprog or lp or any(l.startswith('agent:') for l in labels) or todo)
        rows.append(row)
    return rows

if __name__ == '__main__':
    allrows = {r: build(r) for r in REPOS}
    json.dump(allrows, open(S + '/ledger.json', 'w'), indent=1, default=str)
    keys = []
    for rows in allrows.values():
        for r in rows:
            for k in r:
                if k not in keys: keys.append(k)
    for r, rows in allrows.items():
        with open(f'{S}/ledger-{r}.csv', 'w', newline='') as f:
            w = csv.DictWriter(f, fieldnames=[k for k in keys if k != '_agent']); w.writeheader()
            for row in rows: w.writerow({k: ('' if v is None else v) for k, v in row.items() if k != '_agent'})
    print({r: len(v) for r, v in allrows.items()}, 'core deploys', {k: len(v) for k, v in core_deploys.items()}, 'builds', len(builds), 'qa_ok', len(qa_ok), 'pubs', len(pubs))
