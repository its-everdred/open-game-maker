"""Layout checks catch the failures a creator would hit in play: a stuck run, an unreachable goal, a key behind its lock.

Run: python3 -I skills/gm-level-design/scripts/test_check_layout.py
"""
import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_layout as c

# A small cyclic level: spawn -> hall, which loops through two arcs to the gate; the key lies on the long arc.
GOOD = {
    'spawn': 'camp', 'goal': 'shrine',
    'rooms': [{'id': r} for r in ('camp', 'hall', 'short', 'long', 'cache', 'gate', 'shrine')],
    'connections': [
        {'from': 'camp', 'to': 'hall'},
        {'from': 'hall', 'to': 'short'},
        {'from': 'short', 'to': 'gate'},
        {'from': 'hall', 'to': 'long'},
        {'from': 'long', 'to': 'cache'},
        {'from': 'cache', 'to': 'gate', 'one_way': True},
        {'from': 'gate', 'to': 'shrine', 'lock': 'k'},
    ],
    'keys': [{'id': 'k', 'room': 'cache'}],
    'landmarks': [{'id': 'tower', 'room': 'shrine', 'visible_from': ['camp', 'hall', 'gate']}],
    'beats': [{'room': 'camp', 'intensity': 0}, {'room': 'hall', 'intensity': 2},
              {'room': 'long', 'intensity': 4}, {'room': 'cache', 'intensity': 1},
              {'room': 'gate', 'intensity': 3}, {'room': 'shrine', 'intensity': 5}],
}


class Layout(unittest.TestCase):
    def test_good_level_passes_with_its_loop_and_critical_path(self):
        report = c.check(copy.deepcopy(GOOD))
        self.assertEqual(report['errors'], [])
        self.assertEqual(report['metrics']['loops'], 1)
        self.assertEqual(report['metrics']['critical_path'][0], 'camp')
        self.assertEqual(report['metrics']['critical_path'][-1], 'shrine')
        self.assertIn('cache', report['metrics']['critical_path'])  # the key detour is on the critical path

    def test_key_behind_its_own_lock_fails(self):
        doc = copy.deepcopy(GOOD)
        doc['keys'] = [{'id': 'k', 'room': 'shrine'}]
        errors = c.check(doc)['errors']
        self.assertTrue(any('only reachable through its own lock' in e for e in errors))
        self.assertTrue(any('goal is unreachable' in e for e in errors))

    def test_one_way_drop_past_the_key_is_a_soft_lock(self):
        # A one-way drop from hall straight to gate strands a player who has not fetched the key.
        doc = copy.deepcopy(GOOD)
        doc['connections'] = [e for e in doc['connections'] if e['to'] != 'short' and e['from'] != 'short']
        doc['connections'] = [dict(e, one_way=True) if e['from'] == 'hall' else e for e in doc['connections']]
        doc['connections'].append({'from': 'hall', 'to': 'gate', 'one_way': True})
        doc['rooms'] = [r for r in doc['rooms'] if r['id'] != 'short']
        errors = c.check(doc)['errors']
        self.assertTrue(any(e.startswith('soft-lock') for e in errors), errors)

    def test_tree_without_loop_and_hidden_landmark_warn(self):
        doc = copy.deepcopy(GOOD)
        doc['connections'] = [e for e in doc['connections'] if e['from'] != 'short' and e['to'] != 'short']
        doc['rooms'] = [r for r in doc['rooms'] if r['id'] != 'short']
        doc['landmarks'] = [{'id': 'tower', 'room': 'shrine', 'visible_from': ['gate']}]
        report = c.check(doc)
        self.assertEqual(report['errors'], [])
        joined = ' '.join(report['warnings'])
        self.assertIn('no loop', joined)
        self.assertIn('fewer than two other rooms', joined)
        self.assertIn('visible from spawn', joined)

    def test_relentless_peaks_warn(self):
        doc = copy.deepcopy(GOOD)
        doc['beats'] = [{'room': r['id'], 'intensity': 4} for r in doc['rooms']]
        joined = ' '.join(c.check(doc)['warnings'])
        self.assertIn('three tension peaks', joined)
        self.assertIn('never rests', joined)

    def test_bad_reference_stops_before_search(self):
        doc = copy.deepcopy(GOOD)
        doc['connections'].append({'from': 'hall', 'to': 'nowhere'})
        self.assertEqual(c.check(doc)['errors'], ['connection 7 to "nowhere" is not a room'])


if __name__ == '__main__':
    unittest.main()
