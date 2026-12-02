#!/usr/bin/env python3
"""Check a game-owned layout record (design/layouts/<scene>.layout.json) before any art is placed.

Run: python3 -I skills/gm-level-design/scripts/check_layout.py design/layouts/camp.layout.json [--json]

Errors (exit 1): broken references, a required room or the goal unreachable from spawn, a soft-lock (a reachable
state from which the goal can no longer be reached), a key that only lies behind its own lock.
Warnings (exit 0): no loop, too many dead ends, a landmark seen from fewer than two rooms, nothing seen from spawn,
three tension peaks in a row on the critical path, a critical path that never rests. Stdlib only, deterministic.
"""
import argparse
import json
import sys
from collections import deque

PEAK, REST = 4, 1  # beat intensity 0-5: >=4 is a peak, <=1 is a rest


def load(path):
    with open(path, encoding='utf-8') as handle:
        return json.load(handle)


def references(doc):
    errors = []
    rooms = [room['id'] for room in doc.get('rooms', [])]
    ids = set(rooms)
    if len(ids) != len(rooms):
        errors.append('duplicate room ids')
    for end in ('spawn', 'goal'):
        if doc.get(end) not in ids:
            errors.append(f'{end} "{doc.get(end)}" is not a room')
    keys = {key['id']: key['room'] for key in doc.get('keys', [])}
    for key, room in keys.items():
        if room not in ids:
            errors.append(f'key {key} sits in unknown room {room}')
    for i, edge in enumerate(doc.get('connections', [])):
        for end in ('from', 'to'):
            if edge.get(end) not in ids:
                errors.append(f'connection {i} {end} "{edge.get(end)}" is not a room')
        if edge.get('lock') is not None and edge['lock'] not in keys:
            errors.append(f'connection {i} lock "{edge["lock"]}" has no key')
    for mark in doc.get('landmarks', []):
        for room in [mark.get('room'), *mark.get('visible_from', [])]:
            if room not in ids:
                errors.append(f'landmark {mark.get("id")} names unknown room {room}')
    for beat in doc.get('beats', []):
        if beat.get('room') not in ids:
            errors.append(f'beat names unknown room {beat.get("room")}')
    return errors


def moves(doc):
    """Directed moves: (from, to, lock). One-way edges only go from -> to."""
    out = {room['id']: [] for room in doc['rooms']}
    for edge in doc.get('connections', []):
        out[edge['from']].append((edge['to'], edge.get('lock')))
        if not edge.get('one_way', False):
            out[edge['to']].append((edge['from'], edge.get('lock')))
    return out


def explore(doc, blocked_lock=None):
    """Breadth-first search over (room, keys held). Keys are picked up on entering their room."""
    key_in = {}
    for key in doc.get('keys', []):
        key_in.setdefault(key['room'], set()).add(key['id'])
    graph = moves(doc)
    start = (doc['spawn'], frozenset(key_in.get(doc['spawn'], ())))
    seen, parent, queue = {start}, {start: None}, deque([start])
    while queue:
        room, held = queue.popleft()
        for nxt, lock in graph[room]:
            if lock is not None and (lock == blocked_lock or lock not in held):
                continue
            state = (nxt, held | key_in.get(nxt, set()))
            if state not in seen:
                seen.add(state)
                parent[state] = (room, held)
                queue.append(state)
    return seen, parent, graph, key_in


def soft_locks(doc, seen, graph, key_in):
    """States reachable from spawn from which no goal state is reachable (reverse search over the state graph)."""
    edges = {}
    for room, held in seen:
        for nxt, lock in graph[room]:
            if lock is not None and lock not in held:
                continue
            state = (nxt, held | key_in.get(nxt, set()))
            edges.setdefault(state, []).append((room, held))
    good = {state for state in seen if state[0] == doc['goal']}
    queue = deque(good)
    while queue:
        for prev in edges.get(queue.popleft(), []):
            if prev not in good:
                good.add(prev)
                queue.append(prev)
    return sorted({room for room, _ in seen - good})


def critical_path(doc, seen, parent):
    """Breadth-first parents, so the goal state with the shortest parent chain is the shortest key-respecting route."""
    def chain(state):
        rooms = []
        while state is not None:
            rooms.append(state[0])
            state = parent[state]
        return rooms[::-1]

    paths = [chain(state) for state in seen if state[0] == doc['goal']]
    return min(paths, key=len) if paths else []


def check(doc):
    errors = references(doc)
    report = {'errors': errors, 'warnings': [], 'metrics': {}}
    if errors:
        return report
    seen, parent, graph, key_in = explore(doc)
    reached = {room for room, _ in seen}
    optional = {room['id'] for room in doc['rooms'] if room.get('optional') or room.get('role') == 'secret'}
    for room in doc['rooms']:
        if room['id'] not in reached and room['id'] not in optional:
            errors.append(f'room {room["id"]} is unreachable from spawn')
    if doc['goal'] not in reached:
        errors.append('goal is unreachable from spawn')
    for room in soft_locks(doc, seen, graph, key_in):
        errors.append(f'soft-lock: entering {room} can leave the goal unreachable')
    for key in doc.get('keys', []):
        reachable_without, _, _, _ = explore(doc, blocked_lock=key['id'])
        if key['room'] not in {room for room, _ in reachable_without}:
            errors.append(f'key {key["id"]} is only reachable through its own lock')

    rooms, edges = len(doc['rooms']), len(doc.get('connections', []))
    undirected = {room: set() for room in graph}
    for edge in doc.get('connections', []):
        undirected[edge['from']].add(edge['to'])
        undirected[edge['to']].add(edge['from'])
    components, left = 0, set(undirected)
    while left:
        components += 1
        stack = [left.pop()]
        while stack:
            for nxt in undirected[stack.pop()]:
                if nxt in left:
                    left.remove(nxt)
                    stack.append(nxt)
    loops = edges - rooms + components
    ends = sorted(r for r, n in undirected.items() if len(n) == 1 and r not in (doc['spawn'], doc['goal']))
    path = critical_path(doc, seen, parent)
    report['metrics'] = {
        'rooms': rooms, 'connections': edges, 'loops': loops, 'dead_ends': ends,
        'critical_path': path, 'critical_share': round(len(set(path)) / rooms, 2) if rooms else 0,
    }
    if loops == 0 and rooms >= 5:
        report['warnings'].append('no loop: a tree layout forces backtracking; add a cycle or a shortcut back')
    if rooms >= 5 and len(ends) > rooms // 3:
        report['warnings'].append(f'{len(ends)} dead ends: each should hold a reward, a secret or a view')
    marks = doc.get('landmarks', [])
    if rooms >= 4 and not marks:
        report['warnings'].append('no landmark: name one large, lit, unique feature the player navigates by')
    for mark in marks:
        if len(set(mark.get('visible_from', [])) | {mark['room']}) < 3:
            report['warnings'].append(f'landmark {mark["id"]} is seen from fewer than two other rooms')
    if marks and not any(doc['spawn'] in m.get('visible_from', []) or m['room'] == doc['spawn'] for m in marks):
        report['warnings'].append('no landmark is visible from spawn')
    beats = {beat['room']: beat['intensity'] for beat in doc.get('beats', [])}
    run = [beats[room] for room in path if room in beats]
    if run:
        streak = 0
        for value in run:
            streak = streak + 1 if value >= PEAK else 0
            if streak == 3:
                report['warnings'].append('three tension peaks in a row on the critical path: add a rest beat')
                break
        if len(run) >= 4 and min(run) > REST:
            report['warnings'].append('the critical path never rests (no beat at intensity 1 or below)')
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('layout')
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args(argv)
    report = check(load(args.layout))
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        for line in report['errors']:
            print(f'ERROR {line}')
        for line in report['warnings']:
            print(f'WARN  {line}')
        metrics = report['metrics']
        if metrics:
            print(f'rooms={metrics["rooms"]} loops={metrics["loops"]} dead_ends={len(metrics["dead_ends"])} '
                  f'critical={"->".join(metrics["critical_path"])} share={metrics["critical_share"]}')
    return 1 if report['errors'] else 0


if __name__ == '__main__':
    sys.exit(main())
