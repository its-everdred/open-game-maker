#!/usr/bin/env python3
"""Game-development baseline for the simplify initiative (Kevin's handoff 2026-12-03, section 5).

Three primary measures per repo over a window (default: the 14 days before now):
  1. creation -> final merge (p50/p90/max), for tickets closed in the window with at least one merged PR;
     tickets closed with no merged PR are "abandoned" and counted separately, never inside the percentiles;
  2. hung tickets (a stretch of >= HUNG_H hours with no agent activity and no state change, outside holds);
  3. no-progress time, split into real inactivity, dispatch queue, gate waits and intentional holds.
Every percentile is printed with its n and window (definitions aligned with PC-Aiur 2026-12-03).
Definitions and method: docs/plans/2026-12-03-simplify-initiative/baseline-metrics.md.

Sources: GitHub GraphQL (issue label/close timeline, merged PRs) and the aiur daemons' per-ticket event logs
(~/.config/aiur/<instance>/<repo>/ticket-events/*.events.log, any line = agent or daemon activity).
Read-only. About 40 GraphQL calls plus REST event pages (~20 per repo-day; per-issue reads past the 300-page cap), ~1,000 for 14 days. --cache DIR keeps the GitHub pulls for re-runs.

Usage: baseline-metrics.py [--days 14] [--end 2026-12-03T05:00:00Z] [--cache DIR] [--json OUT]
"""
import argparse, glob, json, os, re, statistics, subprocess, sys
from datetime import datetime, timedelta, timezone

REPOS = {
    # The Gas City trial's activity (factory:gascity tickets) comes from gascity-trial/scripts/export-activity.sh.
    'core': ('its-everdred/open-game-maker', ['~/.config/aiur/e110d74831/open-game-maker/ticket-events',
                                             '~/gascity-trial/ticket-events']),
    'games': ('its-everdred/open-games', ['~/.config/aiur/940a3884be/open-games/ticket-events']),
}
HELD = re.compile(r'^(hold[:-].*|(agent|pc):(paused.*|blocked|parked))$')
# Markers that ride along with a state and are not a state themselves (agent:queued stays on through done).
FLAGS = {'queued', 'body-fix', 'needs-triage', 'rate-limit-fallback'}
WAIT = {'human-review', 'ci-wait', 'merging', 'merge-queued'}
TERMINAL = {'done', 'canceled', 'cancelled'}
STATE = re.compile(r'^(agent|pc):([a-z-]+)$')
BUCKET = timedelta(minutes=5)
ACTIVE_SPAN = timedelta(minutes=10)  # a logged event marks the ticket active for this long
HUNG_H = 4
FACTORY = 'factory:gascity'  # Gas City trial tickets (gascity-ogm-coupling.md section 4a)


def ts(s):
    return datetime.fromisoformat(s.replace('Z', '+00:00'))


def gql(query, **vars):
    args = ['gh', 'api', 'graphql', '-f', f'query={query}']
    for k, v in vars.items():
        if v is not None:
            args += ['-F' if isinstance(v, int) else '-f', f'{k}={v}']
    for attempt in range(3):
        r = subprocess.run(args, capture_output=True, text=True, timeout=180)
        if r.returncode == 0:
            return json.loads(r.stdout)['data']
        print(f'graphql retry {attempt}: {r.stderr.strip()[:200]}', file=sys.stderr)
    raise SystemExit('graphql failed')


ISSUES_Q = '''query($q:String!,$after:String){search(query:$q,type:ISSUE,first:100,after:$after){pageInfo{hasNextPage endCursor}
nodes{...on Issue{number title createdAt closedAt state stateReason labels(first:50){nodes{name}}}}}}'''
PRS_Q = '''query($q:String!,$after:String){search(query:$q,type:ISSUE,first:100,after:$after){pageInfo{hasNextPage endCursor}
nodes{...on PullRequest{number headRefName mergedAt closingIssuesReferences(first:10){nodes{number}}}}}}'''


def search_all(query, q):
    out, after = [], None
    while True:
        d = gql(query, q=q, after=after)['search']
        out += [n for n in d['nodes'] if n]
        if not d['pageInfo']['hasNextPage']:
            return out
        after = d['pageInfo']['endCursor']


def date_slices(start, end, step_days=3):
    """GitHub search caps at 1,000 results, so long ranges are cut into slices."""
    d = start
    while d < end:
        e = min(d + timedelta(days=step_days), end)
        yield d.strftime('%Y-%m-%dT%H:%M:%SZ'), e.strftime('%Y-%m-%dT%H:%M:%SZ')
        d = e


def pull_github(repo, w0, w1):
    issues = {}
    queries = [f'repo:{repo} is:issue is:open']
    queries += [f'repo:{repo} is:issue updated:{a}..{b}' for a, b in date_slices(w0, w1 + timedelta(hours=12))]
    for q in queries:
        for n in search_all(ISSUES_Q, q):
            issues[n['number']] = n
    events, cutoff = issue_events(repo, w0, list(issues.values()))
    prs = []
    for a, b in date_slices(w0 - timedelta(days=30), w1 + timedelta(hours=12), 7):
        prs += search_all(PRS_Q, f'repo:{repo} is:pr is:merged merged:{a}..{b}')
    return {'issues': list(issues.values()), 'prs': prs, 'events': events, 'repo_list_cutoff': cutoff}


def _events_page(path):
    # 3 tries on network errors: one TLS handshake timeout on page 151 of 7 d lost ~900 calls of a run (2026-12-05).
    for attempt in range(3):
        r = subprocess.run(['gh', 'api', path, '-q', '[.[]|{n:(.issue.number//null),t:.created_at,ev:.event,label:(.label.name//null)}]'],
                           capture_output=True, text=True, timeout=120)
        if not r.returncode:
            return json.loads(r.stdout or '[]'), ''
        err = r.stderr.strip()
        if not re.search(r'timeout|connection reset|EOF|50[234]', err, re.I):
            break
        print(f'events retry {attempt + 1}: {err[:200]}', file=sys.stderr)
    return None, err


def issue_events(repo, w0, issues):
    """Label/close events since w0, from the repo-wide REST events list (newest first).
    Not GraphQL timelineItems: on 2026-12-03 it returned 6 of open-games#37's 18 label events (none after 11-19).
    The repo list stops at 300 pages (HTTP 422); issues alive before the oldest event reached are then read one by one."""
    keep = ('labeled', 'unlabeled', 'closed', 'reopened')
    out, page, oldest = [], 1, None
    while True:
        batch, err = _events_page(f'repos/{repo}/issues/events?per_page=100&page={page}')
        if batch is None:
            if 'pagination is limited' not in err:
                raise SystemExit(f'events page {page}: {err[:200]}')
            break
        out += [e for e in batch if e['ev'] in keep]
        if batch:
            oldest = batch[-1]['t']
        if not batch or ts(batch[-1]['t']) < w0:
            return out, None
        page += 1
    cutoff = ts(oldest)
    out = [e for e in out if ts(e['t']) >= cutoff]
    for iss in issues:
        if ts(iss['createdAt']) >= cutoff or (iss.get('closedAt') and ts(iss['closedAt']) < w0):
            continue
        p = 1
        while True:
            batch, err = _events_page(f'repos/{repo}/issues/{iss["number"]}/events?per_page=100&page={p}')
            if batch is None:
                raise SystemExit(f'issue {iss["number"]} events: {err[:200]}')
            out += [dict(e, n=iss['number']) for e in batch if e['ev'] in keep and ts(e['t']) < cutoff]
            if len(batch) < 100:
                break
            p += 1
    return out, cutoff.isoformat()


def activity(dirs, numbers, w0, w1):
    """Timestamps of every logged event per ticket inside the window (minute resolution is enough)."""
    out = {}
    for d in dirs:
        for f in glob.glob(os.path.join(os.path.expanduser(d), '*.events.log')):
            m = re.search(r'\.(\d+)\.events\.log$', f)
            if not m or int(m.group(1)) not in numbers:
                continue
            seen = out.setdefault(int(m.group(1)), set())
            with open(f, errors='replace') as fh:
                for line in fh:
                    t = line[:16]  # 2026-12-02T15:45
                    if len(t) == 16 and t[4] == '-' and t[10] == 'T':
                        seen.add(t)
    lo, hi = w0.strftime('%Y-%m-%dT%H:%M'), w1.strftime('%Y-%m-%dT%H:%M')
    return {k: sorted(ts(t + ':00Z') for t in v if lo <= t <= hi) for k, v in out.items()}


def pct(xs, p):
    if not xs:
        return None
    xs = sorted(xs)
    k = (len(xs) - 1) * p
    f = int(k)
    return xs[f] + (xs[min(f + 1, len(xs) - 1)] - xs[f]) * (k - f)


def hours(td):
    return td.total_seconds() / 3600


def analyse(data, acts, w0, w1, hung_h=HUNG_H):
    merged_by_ticket = {}
    for pr in data['prs']:
        nums = {c['number'] for c in (pr.get('closingIssuesReferences') or {}).get('nodes', [])}
        m = re.match(r'(?:aiur|gc)/(\d+)(?:-|$)', pr.get('headRefName') or '')
        if m:
            nums.add(int(m.group(1)))
        for n in nums:
            merged_by_ticket.setdefault(n, []).append(ts(pr['mergedAt']))

    by_issue = {}
    for e in data['events']:
        by_issue.setdefault(e['n'], []).append(e)
    res = {'tickets': 0, 'pc_lane': 0, 'created_in_window': 0, 'closed_in_window': 0,
           'completed_with_merge': [], 'abandoned': [], 'open_at_end_ages_h': [],
           'buckets': {'active': 0, 'held': 0, 'wait': 0, 'queue': 0, 'idle': 0, 'backlog': 0},
           'hung_tickets': {}, 'hung_episodes': [], 'per_ticket_idle_h': {}, 'per_ticket_wait_h': {}}
    for iss in data['issues']:
        events = by_issue.get(iss['number'], [])
        names = [e['label'] for e in events if e['label']] + [l['name'] for l in iss['labels']['nodes']]
        if not any(STATE.match(n) or HELD.match(n) or n == FACTORY for n in names):
            continue  # never entered the agent factory (epics, notes, Kevin's own issues)
        created = ts(iss['createdAt'])
        closed = ts(iss['closedAt']) if iss.get('closedAt') else None
        if closed and closed < w0:
            continue
        if created > w1:
            continue
        num = iss['number']
        res['tickets'] += 1
        is_pc = any(n in ('pc:in-progress', 'pc:todo', 'pc:rework') for n in names)
        if is_pc:
            res['pc_lane'] += 1
        if created >= w0:
            res['created_in_window'] += 1
        if closed and w0 <= closed <= w1:
            res['closed_in_window'] += 1
            merges = [m for m in merged_by_ticket.get(num, []) if m <= closed + timedelta(hours=1)]
            if merges:
                res['completed_with_merge'].append({'n': num, 'created': iss['createdAt'],
                                                    'final_merge': max(merges).isoformat(), 'prs': len(merges),
                                                    'h': hours(max(merges) - created), 'title': iss['title'][:80]})
            else:
                res['abandoned'].append({'n': num, 'created': iss['createdAt'], 'closed': iss['closedAt'],
                                         'reason': iss.get('stateReason'), 'title': iss['title'][:80]})
        if not closed or closed > w1:  # open at the window end, whatever its state now
            res['open_at_end_ages_h'].append(hours(w1 - created))

        # Labels at the window start: the current set with every later event undone, newest first.
        labels = {l['name'] for l in iss['labels']['nodes']}
        for e in sorted(events, key=lambda e: e['t'], reverse=True):
            if e['label'] and ts(e['t']) >= w0:
                (labels.discard if e['ev'] == 'labeled' else labels.add)(e['label'])
        timeline = sorted(((ts(e['t']), e) for e in events if ts(e['t']) >= w0), key=lambda x: x[0])
        i = 0
        t = max(created, w0)
        end = min(closed or w1, w1)
        while i < len(timeline) and timeline[i][0] <= t:
            e = timeline[i][1]
            if e['label']:
                (labels.add if e['ev'] == 'labeled' else labels.discard)(e['label'])
            i += 1
        act = acts.get(num, [])
        j = 0
        last_change = t
        stretch, stretch_start = timedelta(0), None
        idle_h = wait_h = 0.0
        while t < end:
            changed = False
            while i < len(timeline) and timeline[i][0] < t + BUCKET:
                e = timeline[i][1]
                if e['label']:
                    name = e['label']
                    (labels.add if e['ev'] == 'labeled' else labels.discard)(name)
                    if STATE.match(name) or HELD.match(name):
                        changed = True
                i += 1
            while j < len(act) and act[j] < t - ACTIVE_SPAN:
                j += 1
            active = j < len(act) and act[j] < t + BUCKET
            states = {STATE.match(l).group(2) for l in labels if STATE.match(l)} - FLAGS - TERMINAL
            if FACTORY in labels and not states:
                states = {'todo'}  # a Gas City ticket has no Aiur state: count it like a released Aiur ticket
            held = any(HELD.match(l) for l in labels)
            if active or changed:
                kind = 'active'
            elif held:
                kind = 'held'
            elif not states:
                kind = 'backlog'
            elif states & WAIT:
                kind = 'wait'
            elif states <= {'todo'}:
                kind = 'queue'  # released, waiting for a dispatch slot
            else:
                kind = 'idle'
            on_pc = any(l.startswith('pc:') and STATE.match(l).group(2) not in FLAGS | TERMINAL
                        for l in labels if STATE.match(l))
            if on_pc and kind in ('idle', 'wait', 'queue'):
                kind = 'pc_' + kind  # the PC daemon's logs are not on this host
            res['buckets'][kind] = res['buckets'].get(kind, 0) + 1
            if kind in ('idle', 'wait', 'queue'):
                if stretch_start is None:
                    stretch_start, stretch_state = t, ','.join(sorted(states))
                stretch += BUCKET
                if kind in ('idle', 'queue'):
                    idle_h += hours(BUCKET)
                else:
                    wait_h += hours(BUCKET)
            if kind not in ('idle', 'wait', 'queue') or t + BUCKET >= end:
                if stretch_start is not None and hours(stretch) >= hung_h:
                    res['hung_episodes'].append({'n': num, 'start': stretch_start.isoformat(), 'h': hours(stretch),
                                                 'state': stretch_state})
                    res['hung_tickets'][num] = max(res['hung_tickets'].get(num, 0), hours(stretch))
                stretch, stretch_start = timedelta(0), None
            t += BUCKET
        if idle_h:
            res['per_ticket_idle_h'][num] = idle_h
        if wait_h:
            res['per_ticket_wait_h'][num] = wait_h
    return res


def win(a, b):
    return f'{a:%Y-%m-%dT%H:%MZ} -> {b:%Y-%m-%dT%H:%MZ}'


def dist(xs, window):
    """A distribution is never printed without its n and window (PC-Aiur alignment, 2026-12-03)."""
    return {'n': len(xs), 'window': window, 'p50': pct(xs, .5), 'p90': pct(xs, .9), 'max': max(xs, default=None)}


def summary(name, r, w0, w1):
    W = win(w0, w1)
    done = r['completed_with_merge']
    cyc = [c['h'] for c in done]
    mid = w0 + (w1 - w0) / 2
    b = {k: round(v * hours(BUCKET)) for k, v in r['buckets'].items()}
    hung_any = len(r['hung_tickets'])
    return {
        'repo': name, 'window': W, 'tickets': r['tickets'], 'pc_lane_tickets': r['pc_lane'],
        'created_in_window': r['created_in_window'], 'closed_in_window': r['closed_in_window'],
        'completed_with_merge': len(cyc),
        'abandoned': len(r['abandoned']),  # closed with no merged PR; never inside cycle_h
        'abandoned_by_reason': _count(a['reason'] or '-' for a in r['abandoned']),
        'abandoned_tickets': sorted(a['n'] for a in r['abandoned']),
        'multi_pr_tickets': sum(1 for c in done if c['prs'] > 1),
        'cycle_h': dict(dist(cyc, W), mean=statistics.mean(cyc) if cyc else None),
        'cycle_h_cohorts': {
            'created_in_window': dist([c['h'] for c in done if ts(c['created']) >= w0], W),
            'created_before_window': dist([c['h'] for c in done if ts(c['created']) < w0], W),
            'final_merge_first_half': dist([c['h'] for c in done if ts(c['final_merge']) < mid], win(w0, mid)),
            'final_merge_second_half': dist([c['h'] for c in done if ts(c['final_merge']) >= mid], win(mid, w1)),
        },
        'open_at_end': len(r['open_at_end_ages_h']),
        'open_age_h': dist(r['open_at_end_ages_h'], f'ages at {w1:%Y-%m-%dT%H:%MZ}'),
        'ticket_hours': b,
        'per_ticket_idle_queue_h': dist(list(r['per_ticket_idle_h'].values()), W),
        'per_ticket_wait_h': dist(list(r['per_ticket_wait_h'].values()), W),
        'hung_tickets': hung_any, 'hung_episodes': len(r['hung_episodes']),
        'hung_episode_h': dist([e['h'] for e in r['hung_episodes']], W),
        'hung_by_state': _count(e['state'] or '-' for e in r['hung_episodes']),
        'hung_tickets_by_kind': {k: len({e['n'] for e in r['hung_episodes'] if _kind(e['state']) == k})
                                 for k in ('idle', 'queue', 'wait')},
        'worst_cycle': sorted(r['completed_with_merge'], key=lambda c: -c['h'])[:5],
        'worst_hung': sorted(r['hung_episodes'], key=lambda e: -e['h'])[:5],
    }


def _kind(state):
    st = set(filter(None, state.split(',')))
    return 'wait' if st & WAIT else 'queue' if st <= {'todo'} else 'idle'


def _count(it):
    out = {}
    for x in it:
        out[x] = out.get(x, 0) + 1
    return dict(sorted(out.items(), key=lambda kv: -kv[1]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--days', type=int, default=14)
    ap.add_argument('--end')
    ap.add_argument('--cache')
    ap.add_argument('--json')
    ap.add_argument('--hung-hours', type=float, default=HUNG_H)
    a = ap.parse_args()
    w1 = ts(a.end) if a.end else datetime.now(timezone.utc).replace(second=0, microsecond=0)
    w0 = w1 - timedelta(days=a.days)
    out = {'window': [w0.isoformat(), w1.isoformat()], 'hung_hours': a.hung_hours, 'repos': {}}
    for key, (repo, dirs) in REPOS.items():
        # The key carries the window length: a 1-day pull reused for --days 7 with the same --end gave 1-day numbers (2026-12-05).
        cache = a.cache and os.path.join(a.cache, f'{key}-{w1:%Y%m%dT%H%M}' + (f'-{a.days:g}d' if a.days != 14 else '') + '.json')
        if cache and os.path.exists(cache):
            data = json.load(open(cache))
        else:
            data = pull_github(repo, w0, w1)
            if cache:
                os.makedirs(a.cache, exist_ok=True)
                json.dump(data, open(cache, 'w'))
        acts = activity(dirs, {i['number'] for i in data['issues']}, w0, w1)
        out['repos'][key] = summary(key, analyse(data, acts, w0, w1, a.hung_hours), w0, w1)
    text = json.dumps(out, indent=1, default=str)
    if a.json:
        open(a.json, 'w').write(text)
    print(text)


if __name__ == '__main__':
    main()
