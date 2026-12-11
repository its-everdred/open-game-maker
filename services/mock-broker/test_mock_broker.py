"""Tests the mock broker's rights refusals (core #1599): pack refs need style-reference rights, a pack with no recorded
rights is refused, and an image mock needs 2+ pack/set refs or the game logo. These rules keep paid packs whose licences
ban AI reference use (Leartes/Cosmos, Fab NoAI, Hivemind) out of image generation."""

import json
import os
import shutil
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT = Path(tempfile.mkdtemp(prefix='mock-broker-test-'))
LIB = ROOT / 'assets-local'
WS = ROOT / 'w' / 'owner' / 'repo' / '7'
os.environ.update(
    MOCK_LIBRARY=str(LIB),
    MOCK_WORKSPACES=str(ROOT / 'w' / '*' / '*' / '*'),
    MOCK_EXTRA_WORKSPACES='',
    MOCK_STATE_DIR=str(ROOT / 'state'),
)
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mock_broker as mb  # noqa: E402

PNG = b'\x89PNG\r\n\x1a\n'


def write(p: Path, data) -> Path:
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_bytes(data) if isinstance(data, bytes) else p.write_text(data if isinstance(data, str) else json.dumps(data))
    return p


def pack(slug, card_uses=None, pack_json=None):
    d = LIB / 'packs' / slug
    write(d / 'tiles' / 'a.png', PNG)
    write(d / 'tiles' / 'b.png', PNG)
    if card_uses is not None:
        write(d / 'collection.card.json', {'rights': {'uses': card_uses}})
    if pack_json is not None:
        write(d / 'pack.json', pack_json)


def setUpModule():
    (ROOT / 'state').mkdir(parents=True, exist_ok=True)
    (WS / '.gm-mock' / 'requests').mkdir(parents=True, exist_ok=True)
    (WS / '.gm-mock' / 'done').mkdir(parents=True, exist_ok=True)
    LIB.mkdir(parents=True, exist_ok=True)
    os.symlink(LIB, WS / 'assets-local')  # worker workspaces link the shared library
    pack('ok-card', card_uses=['prototype', 'style-reference'])
    pack('noai-card', card_uses=['prototype', 'ship'])
    # The card wins over pack.json: Kevin's intake decisions live on the card.
    pack('card-overrides', card_uses=['prototype'], pack_json={'usage_rights': {'uses': ['style-reference']}})
    pack('ok-pack-json', pack_json={'current': 'v2', 'versions': {'v2': {'usage_rights': {'uses': ['style-reference']}}}})
    pack('no-rights')
    write(LIB / 'sets' / 'forest' / 'showcase.png', PNG)
    write(LIB / 'review' / 'blobs' / 'blobs-logo.png', PNG)
    write(LIB / 'inspiration' / 'map.png', PNG)
    write(WS / 'notes.txt', 'x')
    # Asset scope (core #2382): one game takes in only the kenney artist's packs.
    pack('kenney-dungeon', card_uses=['style-reference'])
    pack('kenney-town', card_uses=['style-reference'])
    write(LIB / 'catalog.json', {'packs': [
        {'id': 'kenney-dungeon', 'artist': 'kenney', 'styles': ['kenney-lowpoly-3d'], 'subpacks': []},
        {'id': 'kenney-town', 'artist': 'kenney', 'styles': ['kenney-lowpoly-3d'], 'subpacks': []},
        {'id': 'ok-card', 'artist': 'someone', 'styles': [], 'subpacks': []},
        {'id': 'ok-pack-json', 'artist': 'someone', 'styles': [], 'subpacks': []}]})
    write(WS / 'docs' / 'cellar' / 'assets.scope.json', {'version': 1,
          'include': {'artists': ['kenney'], 'styles': [], 'packs': [], 'subpacks': []},
          'exclude': {'artists': [], 'styles': [], 'packs': [], 'subpacks': []}})
    write(WS / 'docs' / 'nomatch' / 'assets.scope.json', {'version': 1,
          'include': {'artists': ['nobody'], 'styles': [], 'packs': [], 'subpacks': []},
          'exclude': {'artists': [], 'styles': [], 'packs': [], 'subpacks': []}})


def tearDownModule():
    shutil.rmtree(ROOT, ignore_errors=True)


def ref(slug, f='a.png'):
    return 'assets-local/packs/%s/tiles/%s' % (slug, f)


class RefRights(unittest.TestCase):
    def test_pack_with_style_reference_on_its_card_is_allowed(self):
        p, err = mb.ref_ok(str(WS), ref('ok-card'))
        self.assertIsNone(err)
        self.assertEqual(p, os.path.realpath(LIB / 'packs/ok-card/tiles/a.png'))

    def test_pack_without_style_reference_is_refused_by_name(self):
        p, err = mb.ref_ok(str(WS), ref('noai-card'))
        self.assertIsNone(p)
        self.assertIn('pack noai-card does not allow AI reference use', err)

    def test_card_rights_override_pack_json(self):
        _, err = mb.ref_ok(str(WS), ref('card-overrides'))
        self.assertIn('pack card-overrides does not allow AI reference use', err)

    def test_pack_json_current_version_rights_apply_without_a_card(self):
        _, err = mb.ref_ok(str(WS), ref('ok-pack-json'))
        self.assertIsNone(err)

    def test_pack_with_no_recorded_rights_is_refused(self):
        p, err = mb.ref_ok(str(WS), ref('no-rights'))
        self.assertIsNone(p)
        self.assertIn('pack no-rights does not allow AI reference use', err)

    def test_private_library_outside_packs_sets_review_is_refused(self):
        _, err = mb.ref_ok(str(WS), 'assets-local/inspiration/map.png')
        self.assertIn('private library', err)

    def test_reference_outside_the_workspace_is_refused(self):
        _, err = mb.ref_ok(str(WS), '../../../../assets-local/packs/ok-card/tiles/a.png/../../../../../../etc/passwd')
        self.assertIsNotNone(err)

    def test_non_image_reference_is_refused(self):
        _, err = mb.ref_ok(str(WS), 'notes.txt')
        self.assertIn('not an image', err)


class KitRule(unittest.TestCase):
    def real(self, *rels):
        return [mb.ref_ok(str(WS), r)[0] for r in rels]

    def test_one_pack_ref_is_refused(self):
        self.assertIn('found 1', mb.kit_refs_missing(self.real(ref('ok-card'))))

    def test_two_pack_or_set_refs_pass(self):
        self.assertIsNone(mb.kit_refs_missing(self.real(ref('ok-card'), 'assets-local/sets/forest/showcase.png')))

    def test_game_logo_alone_passes(self):
        self.assertIsNone(mb.kit_refs_missing(self.real('assets-local/review/blobs/blobs-logo.png')))


class HandleRequest(unittest.TestCase):
    """The full request path: a refused request writes ok:false and never reaches the generator."""

    def setUp(self):
        self.calls = []
        self.orig = mb.generate, mb.bakeoff
        mb.generate = lambda req, refs: (self.calls.append(refs) or (PNG, 0.0, 'test-model', ''))
        mb.bakeoff = lambda *a: None

    def tearDown(self):
        mb.generate, mb.bakeoff = self.orig

    def run_request(self, rid, refs, **extra):
        f = write(WS / '.gm-mock' / 'requests' / (rid + '.json'),
                  {'id': rid, 'prompt': 'a screen', 'out': 'out', 'refs': refs, 'aspect': '9:16', **extra})
        os.rename(f, str(f) + '.taken')
        mb.handle(os.path.realpath(WS), str(f))
        return json.loads((WS / '.gm-mock' / 'done' / (rid + '.json')).read_text())

    def test_refused_pack_never_reaches_generation(self):
        done = self.run_request('noai', [ref('ok-card'), ref('noai-card')])
        self.assertFalse(done['ok'])
        self.assertIn('noai-card', done['error'])
        self.assertEqual(self.calls, [])

    def test_too_few_kit_refs_never_reach_generation(self):
        done = self.run_request('one', [ref('ok-card')])
        self.assertFalse(done['ok'])
        self.assertIn('attach the real pack assets', done['error'])
        self.assertEqual(self.calls, [])

    def test_allowed_request_generates_and_writes_the_image(self):
        done = self.run_request('good', [ref('ok-card'), ref('ok-pack-json', 'b.png')])
        self.assertTrue(done['ok'], done)
        self.assertEqual(len(self.calls), 1)
        self.assertEqual((WS / 'out' / 'good.png').read_bytes(), PNG)


class AssetScope(unittest.TestCase):
    """A game's asset scope is enforced, not a verbal directive (Kevin 2026-12-10, core #2382): a mock for a game
    may only attach packs its docs/<slug>/assets.scope.json takes in, so mocks match what the game can be built from."""

    setUp, tearDown, run_request = HandleRequest.setUp, HandleRequest.tearDown, HandleRequest.run_request

    def test_pack_outside_the_game_scope_never_reaches_generation(self):
        done = self.run_request('out-of-scope', [ref('kenney-dungeon'), ref('ok-card')], game='cellar')
        self.assertFalse(done['ok'])
        self.assertIn('pack ok-card is outside cellar', done['error'])
        self.assertEqual(self.calls, [])

    def test_packs_inside_the_game_scope_generate(self):
        done = self.run_request('in-scope', [ref('kenney-dungeon'), ref('kenney-town')], game='cellar')
        self.assertTrue(done['ok'], done)

    def test_sets_and_review_files_are_not_scoped(self):
        done = self.run_request('set-ref', [ref('kenney-dungeon'), 'assets-local/sets/forest/showcase.png'], game='cellar')
        self.assertTrue(done['ok'], done)

    def test_any_scope_with_a_reason_leaves_the_scope(self):
        done = self.run_request('leave', [ref('kenney-dungeon'), ref('ok-card')], game='cellar', any_scope='palette study')
        self.assertTrue(done['ok'], done)

    def test_no_game_or_no_scope_file_keeps_the_old_rules(self):
        self.assertTrue(self.run_request('no-game', [ref('ok-card'), ref('ok-pack-json')])['ok'])
        self.assertTrue(self.run_request('no-file', [ref('ok-card'), ref('ok-pack-json')], game='blobs')['ok'])

    def test_a_scope_that_takes_in_nothing_does_not_block_every_mock(self):
        # An untagged catalog empties every scope (2026-12-11); the audit alerts, mocks keep working.
        self.assertTrue(self.run_request('empty', [ref('ok-card'), ref('ok-pack-json')], game='nomatch')['ok'])


class RequeueOrphans(unittest.TestCase):
    """A deploy restart stops the broker mid-request: recent unanswered requests go back in the queue."""

    def test_only_recent_unanswered_requests_are_requeued(self):
        req = WS / '.gm-mock' / 'requests'
        orphan = write(req / 'orphan.json.taken', '{}')
        answered = write(req / 'answered.json.taken', '{}')
        write(WS / '.gm-mock' / 'done' / 'answered.json', '{}')
        stale = write(req / 'stale.json.taken', '{}')
        old = time.time() - 7200
        os.utime(stale, (old, old))
        mb.requeue_orphans()
        self.assertTrue((req / 'orphan.json').exists())
        self.assertFalse(orphan.exists())
        self.assertTrue(answered.exists())
        self.assertTrue(stale.exists())


if __name__ == '__main__':
    unittest.main()
