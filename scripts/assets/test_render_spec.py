"""Render-spec checks and the commands the Executor runs on the PC studio.

Run: python3 -I scripts/assets/test_render_spec.py -v
"""

from __future__ import annotations

import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import render_spec  # noqa: E402

SPEC = {
    "version": 1,
    "id": "kaykit-dungeon-turntable",
    "pack": "kaykit-dungeon",
    "engine": "blender",
    "scene": "kaykit/dungeon.blend",
    "camera": {"position": [4, -4, 3], "target": [0, 0, 0.8], "lens_mm": 50},
    "resolution": [1920, 1080],
    "frames": {"start": 1, "end": 100, "fps": 30},
    "render": {"engine": "CYCLES", "samples": 128},
    "chunk": 40,
}


def spec(**changes) -> dict:
    out = copy.deepcopy(SPEC)
    out.update(changes)
    return out


class CheckTest(unittest.TestCase):
    def test_a_complete_blender_spec_passes(self) -> None:
        self.assertEqual(render_spec.check(spec()), [])

    def test_paths_must_stay_inside_the_render_root(self) -> None:
        for scene in ("/home/everdred/x.blend", "../secrets.blend", ""):
            self.assertTrue(any("scene must be" in f for f in render_spec.check(spec(scene=scene))), scene)

    def test_a_camera_needs_exactly_one_projection(self) -> None:
        both = spec(camera={"position": [0, 0, 1], "target": [0, 0, 0], "lens_mm": 50, "ortho_scale": 4})
        self.assertTrue(any("exactly one" in f for f in render_spec.check(both)))
        self.assertTrue(any("camera needs position" in f for f in render_spec.check(spec(camera={}))))

    def test_bad_frames_resolution_and_engine_fail(self) -> None:
        failures = render_spec.check(
            spec(frames={"start": 10, "end": 1, "fps": 30}, resolution=[1920.5, 1080], render={"engine": "EEVEE"})
        )
        self.assertEqual(len(failures), 3, failures)

    def test_unity_and_unreal_specs_need_their_entry_points(self) -> None:
        unity = spec(engine="unity", camera=None, render=None)
        self.assertTrue(any("Class.Method" in f for f in render_spec.check(unity)))
        self.assertTrue(any("needs editor" in f for f in render_spec.check(unity)))
        unreal = spec(engine="unreal", editor="ue/Engine/Binaries/Linux/UnrealEditor-Cmd", sequence="/Game/Seq")
        self.assertEqual(render_spec.check(unreal), ["an Unreal spec needs config as a /Game/... asset path"])


class PlanTest(unittest.TestCase):
    def test_blender_frames_are_split_into_chunks(self) -> None:
        self.assertEqual(render_spec.chunks(spec()), [(1, 40), (41, 80), (81, 100)])
        self.assertEqual(render_spec.chunks(spec(engine="unity")), [(1, 100)])

    def test_every_chunk_runs_through_the_gpu_guard(self) -> None:
        steps = render_spec.plan(spec(), "pc")
        jobs = [step for step in steps if "gpu-run" in step[-1]]
        self.assertEqual(len(jobs), 3)
        self.assertIn("blender -b ogm-render/kaykit/dungeon.blend --python-exit-code 1 --python", jobs[0][-1])
        self.assertTrue(jobs[0][-1].endswith("spec.json ogm-render/jobs/kaykit-dungeon-turntable/frames 1 40"))
        job = "pc:ogm-render/jobs/kaykit-dungeon-turntable"
        self.assertEqual(steps[1], ["scp", "-q", "<spec>", f"{job}/spec.json"])
        self.assertEqual(steps[2], ["scp", "-q", str(render_spec.BLENDER_JOB), f"{job}/render_spec_blender.py"])

    def test_scene_paths_are_shell_quoted(self) -> None:
        command = render_spec.job_command(spec(scene="My Pack/scene; rm -rf x.blend"), 1, 1)
        self.assertIn("'ogm-render/My Pack/scene; rm -rf x.blend'", command)


if __name__ == "__main__":
    unittest.main()
