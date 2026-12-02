"""Per-track Pixabay cards (#1828): every song gets its own searchable card, named the way build_audio_cards names it.

Standard library only; the ffmpeg check skips where ffmpeg is missing, the schema check where contracts is unbuilt.
Run: python3 -I scripts/py/audio/test_pixabay_cards.py -v
"""
import json, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pixabay_cards as pc

FACTS = {"duration_s": 132.4, "sample_rate": 44100, "channels": 2, "peak_dbfs": -1.2}
HAS_FFMPEG = bool(shutil.which("ffmpeg") and shutil.which("ffprobe"))
VALIDATOR_BUILT = (pc.REPO / "packages/contracts/dist/bin/validate-cards.js").is_file() and bool(shutil.which("node"))


class PixabayCardTests(unittest.TestCase):
    def setUp(self):
        self.packs = Path(tempfile.mkdtemp())
        root = self.packs / pc.PACK
        ext = root / "2026-11-03" / "extracted"
        for rel in ("zen-meditation-23032217/sergequadrado-weightlessness-213970.mp3",
                    "cosmos-22139477/audiocoffee-cosmic-space-138116.mp3",
                    "cosmos-22139477/already-carded-111111.mp3"):
            (ext / rel).parent.mkdir(parents=True, exist_ok=True)
            (ext / rel).write_bytes(rel.encode())
        (root / "pack.json").write_text(json.dumps({"current": "2026-11-03"}))
        self.collection = f"t1:{pc.PACK}@2026-11-03"
        (root / "collection.card.json").write_text(json.dumps({"id": self.collection}))
        tagged = root / "cards" / "cosmos-22139477" / "already-carded-111111.card.json"
        tagged.parent.mkdir(parents=True)
        tagged.write_text(json.dumps({"id": "x", "status": "tagged", "collection": self.collection,
                                      "source": {"files": [{"path": "cosmos-22139477/already-carded-111111.mp3"}]}}))

    def tearDown(self):
        shutil.rmtree(self.packs, ignore_errors=True)

    def cards(self):
        return {card["title"]: (path, card) for path, card in pc.card_pack(self.packs, measure=lambda f: dict(FACTS), now="2026-12-02T00:00:00+00:00")}

    def test_one_card_per_uncarded_track(self):
        """A tagged card from the CLAP pass is kept; every other song gets its own card."""
        self.assertEqual(sorted(self.cards()), ["Cosmic space", "Weightlessness"])

    def test_card_names_the_song_artist_and_playlist(self):
        path, card = self.cards()["Weightlessness"]
        self.assertEqual(card["id"], f"t1:{pc.PACK}/zen-meditation-23032217/sergequadrado-weightlessness-213970@2026-11-03")
        self.assertEqual(path, self.packs / pc.PACK / "cards/zen-meditation-23032217/sergequadrado-weightlessness-213970.card.json")
        self.assertEqual((card["status"], card["kind"], card["subkind"], card["collection"]), ("measured", "audio", "music/track", self.collection))
        self.assertEqual(card["audio"]["duration_s"], 132.4)
        self.assertEqual(card["audio"]["vendor"], {"composer": "sergequadrado"})
        self.assertEqual(card["describe"]["keywords"], ["weightlessness", "zen", "meditation", "sergequadrado"])
        self.assertEqual(card["audio"]["search_notes"], "zen meditation track · by sergequadrado · 2:12")
        self.assertEqual(card["source"]["files"][0]["path"], "zen-meditation-23032217/sergequadrado-weightlessness-213970.mp3")

    def test_ids_match_the_clap_card_step(self):
        """build_audio_cards.kebab names the same file the same way, so its later pass replaces these cards."""
        self.assertEqual(pc.kebab("Cosmos 22139477/AudioCoffee_cosmic space-1"), "cosmos-22139477/audio-coffee-cosmic-space-1")

    @unittest.skipIf(not VALIDATOR_BUILT, "contracts dist not built")
    def test_cards_pass_the_card_schema(self):
        paths = []
        for path, card in self.cards().values():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(card))
            paths.append(str(path))
        r = subprocess.run(["node", str(pc.VALIDATOR), *paths], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    @unittest.skipIf(not HAS_FFMPEG, "ffmpeg not installed")
    def test_measure_reads_duration_rate_channels_and_peak(self):
        tone = self.packs / "tone.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=2:sample_rate=44100",
                        "-ac", "2", str(tone)], check=True)
        facts = pc.measure(tone)
        self.assertAlmostEqual(facts["duration_s"], 2.0, delta=0.1)
        self.assertEqual((facts["sample_rate"], facts["channels"]), (44100, 2))
        self.assertLess(facts["peak_dbfs"], 0.5)


if __name__ == "__main__":
    unittest.main()
