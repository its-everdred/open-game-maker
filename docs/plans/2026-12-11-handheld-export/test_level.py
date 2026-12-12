import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest


HERE = pathlib.Path(__file__).parent


class BuildOrderTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = pathlib.Path(temp.name)
        for name in ("level.py", "build-order.json", "build-order.md", "standard-build-order.json"):
            shutil.copyfile(HERE / name, self.root / name)

    def read_json(self, name):
        return json.loads((self.root / name).read_text())

    def update_ticket(self, filename, ticket_id, **fields):
        pack = self.read_json(filename)
        ticket = next(ticket for ticket in pack["tickets"] if ticket["id"] == ticket_id)
        ticket.update(fields)
        (self.root / filename).write_text(json.dumps(pack))

    def run_level(self):
        return subprocess.run(
            [sys.executable, str(self.root / "level.py")],
            capture_output=True,
            text=True,
            check=False,
        )

    def assert_rejected(self, message):
        outputs = [self.root / name for name in ("build-order.json", "build-order.md")]
        before = [path.read_bytes() for path in outputs]
        result = self.run_level()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(message, result.stderr[:2000])
        self.assertEqual([path.read_bytes() for path in outputs], before)

    def test_valid_plan_regenerates_checked_in_outputs(self):
        result = self.run_level()
        self.assertEqual(result.returncode, 0, result.stderr)
        for name in ("build-order.json", "build-order.md"):
            self.assertEqual((self.root / name).read_bytes(), (HERE / name).read_bytes())

    def test_mvp_cannot_depend_on_later_companion_ticket(self):
        self.update_ticket("build-order.json", "HX-01", gates=["pgs:PGS-07"])
        self.assert_rejected("combined: MVP HX-01 depends on later PGS-07")

    def test_missing_dependency_reports_the_edge(self):
        self.update_ticket("build-order.json", "HX-01", depends_on=["HX-missing"])
        self.assert_rejected("HX-01 -> missing HX-missing")

    def test_cycle_in_combined_graph_reports_the_cycle(self):
        self.update_ticket("standard-build-order.json", "PGS-01", gates=["arch:T1"])
        self.update_ticket("build-order.json", "HX-02", gates=["pgs:PGS-01"])
        self.assert_rejected("combined cycle at ")

    def test_unknown_companion_gate_is_rejected(self):
        self.update_ticket("standard-build-order.json", "PGS-01", gates=["arch:missing"])
        self.assert_rejected("combined: PGS-01 -> unmapped gate arch:missing")

    def test_duplicate_hx_ticket_is_rejected(self):
        self.update_ticket("build-order.json", "HX-01", id="HX-02")
        self.assert_rejected("duplicate HX ticket id")

    def test_hx_capstone_must_exist(self):
        name = "build-order.json"
        pack = self.read_json(name)
        pack["capstones"]["mvp"] = "HX-missing"
        (self.root / name).write_text(json.dumps(pack))
        self.assert_rejected("mvp capstone -> missing HX-missing")

    def test_tied_paths_below_the_capstone_are_reported(self):
        result = self.run_level()
        self.assertEqual(result.returncode, 0, result.stderr)
        combined = self.read_json("build-order.json")["combined"]
        lanes = combined["mvp_tied_lanes"]
        sync_lane = ["HX-01", "HX-23", "HX-27", "HX-29", "HX-11", "HX-13", "HX-40"]
        self.assertIn(["HX-02", *sync_lane], lanes)
        self.assertIn(["PGS-01", *sync_lane], lanes)
        self.assertTrue(all(len(lane) == combined["mvp_critical_path"]["length"] for lane in lanes))


if __name__ == "__main__":
    unittest.main()
