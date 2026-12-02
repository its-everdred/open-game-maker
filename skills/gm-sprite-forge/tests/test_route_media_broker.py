"""The explicit mock-broker route stays image-only and outside automatic selection."""
from __future__ import annotations

import sys
import types
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[2] / "vendor/sprite-forge/generate2dmedia/scripts"
sys.path.insert(0, str(SCRIPT))
try:
    import PIL  # noqa: F401
except ModuleNotFoundError:
    # Route selection does not decode images; the optional runtime dependency is irrelevant here.
    image = types.SimpleNamespace(DecompressionBombError=OSError)
    sys.modules["PIL"] = types.SimpleNamespace(Image=image)
import route_media


class BrokerRouteTests(unittest.TestCase):
    def test_broker_is_explicit_and_image_only(self):
        self.assertEqual(route_media.requested_routes("image", "broker"), ["broker:image"])
        self.assertNotIn("broker:image", route_media.requested_routes("image", "auto"))
        self.assertEqual(route_media.requested_routes("video", "broker"), [])

    def test_native_aspects_include_9_by_19_5(self):
        self.assertEqual(route_media.broker_aspect("900x1950"), "9:19.5")
        wanted = route_media.Wanted(size="900x1950")
        self.assertIsNone(route_media.unsupported_broker("image", route_media.Candidate("broker:image"), wanted))

    def test_unknown_aspects_and_more_than_eight_refs_are_rejected(self):
        candidate = route_media.Candidate("broker:image")
        self.assertIn("native aspects", route_media.unsupported_broker(
            "image", candidate, route_media.Wanted(size="1000x1700")))
        self.assertIn("at most 8", route_media.unsupported_broker(
            "image", candidate, route_media.Wanted(size="1024x1024", references=[None] * 9)))


if __name__ == "__main__":
    unittest.main()
