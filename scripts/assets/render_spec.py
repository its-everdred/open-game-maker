"""Render specs for the PC studio: a worker stages one, the Executor runs it.

A worker never reaches the PC (gm-3d ``references/host-renders.md``). It writes a spec, checks it here, and attaches it
to the ticket. The Executor runs ``run`` from the NUC: the job goes over SSH through ``gpu-run`` in chunks, the frames
come back to ``assets-local/review/pack-renders/<id>/``, a sequence becomes an H.264 MP4 that passes the phone gates,
and ``card.json`` records the spec and what came back.

Spec (JSON):

    {
      "version": 1,
      "id": "kaykit-dungeon-turntable",          # slug: output folder and job folder
      "pack": "kaykit-dungeon",
      "engine": "blender",                        # blender | unity | unreal
      "scene": "kaykit/dungeon.blend",            # relative to ~/ogm-render on the PC
      "camera": {"position": [4, -4, 3], "target": [0, 0, 0.8], "lens_mm": 50},   # or "ortho_scale": 6
      "resolution": [1920, 1080],
      "frames": {"start": 1, "end": 120, "fps": 30},
      "render": {"engine": "CYCLES", "samples": 128},   # CYCLES or BLENDER_EEVEE_NEXT (blender only)
      "chunk": 40                                  # frames per GPU job, so a PC freeze costs one chunk
    }

Unity specs add ``"method": "Class.Method"``; Unreal specs add ``"sequence"`` and ``"config"`` (Movie Render Queue
asset paths). Both add ``"editor"``, the editor binary relative to ~/ogm-render, and ``scene`` is the project. Their
camera lives in the project, so ``camera`` is optional, and they run as one job. The method or the MRQ config must write
PNG frames named ``f_####.png`` into the folder in ``$OGM_RENDER_OUT``.

Run:

    python3 -I scripts/assets/render_spec.py check spec.json            # workers: exits 1 on a bad spec
    python3 -I scripts/assets/render_spec.py plan spec.json             # print the commands run would execute
    python3 -I scripts/assets/render_spec.py run spec.json [--host user@pc] [--out assets-local/review/pack-renders]

``run`` exits 75 when ``gpu-run`` refuses (low VRAM or a game running): run it again later and finished chunks are
skipped.
"""

from __future__ import annotations

import argparse
import json
import re
import shlex
import subprocess
import sys
from pathlib import Path, PurePosixPath

HOST = "everdred@100.89.62.105"
REMOTE_ROOT = "ogm-render"  # under the PC user's home
ENGINES = {"blender", "unity", "unreal"}
BLENDER_RENDERERS = {"CYCLES", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"}
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
RETRY_LATER = 75
BLENDER_JOB = Path(__file__).with_name("render_spec_blender.py")


def _vector(value: object, size: int) -> bool:
    return isinstance(value, list) and len(value) == size and all(isinstance(v, (int, float)) for v in value)


def _relative(value: object) -> bool:
    if not isinstance(value, str) or not value:
        return False
    path = PurePosixPath(value)
    return not path.is_absolute() and ".." not in path.parts


def check(spec: dict) -> list[str]:
    """Every problem with a spec; an empty list means the Executor can run it."""
    failures = []
    if spec.get("version") != 1:
        failures.append("version must be 1")
    if not isinstance(spec.get("id"), str) or not SLUG.match(spec["id"]):
        failures.append("id must be a lowercase slug (a-z, 0-9, -)")
    if not isinstance(spec.get("pack"), str) or not spec["pack"]:
        failures.append("pack must name the pack id")
    engine = spec.get("engine")
    if engine not in ENGINES:
        failures.append(f"engine must be one of {', '.join(sorted(ENGINES))}")
    if not _relative(spec.get("scene")):
        failures.append("scene must be a path relative to ~/ogm-render, with no '..'")
    resolution = spec.get("resolution")
    if not (_vector(resolution, 2) and all(isinstance(v, int) and 16 <= v <= 8192 for v in resolution)):
        failures.append("resolution must be [width, height] in whole pixels, 16-8192")
    frames = spec.get("frames")
    if not isinstance(frames, dict) or not all(isinstance(frames.get(k), int) for k in ("start", "end", "fps")):
        failures.append("frames needs whole-number start, end and fps")
    elif frames["end"] < frames["start"] or frames["fps"] <= 0:
        failures.append("frames end must not come before start, and fps must be positive")
    chunk = spec.get("chunk", 40)
    if not isinstance(chunk, int) or chunk < 1:
        failures.append("chunk must be a positive whole number of frames")
    if engine == "blender":
        camera = spec.get("camera")
        if not isinstance(camera, dict) or not (_vector(camera.get("position"), 3) and _vector(camera.get("target"), 3)):
            failures.append("camera needs position and target as [x, y, z] (Blender metres, Z up)")
        elif ("lens_mm" in camera) == ("ortho_scale" in camera):
            failures.append("camera needs exactly one of lens_mm (perspective) or ortho_scale (orthographic)")
        render = spec.get("render") or {}
        if render.get("engine") not in BLENDER_RENDERERS:
            failures.append(f"render.engine must be one of {', '.join(sorted(BLENDER_RENDERERS))}")
        if not isinstance(render.get("samples", 64), int) or render.get("samples", 64) < 1:
            failures.append("render.samples must be a positive whole number")
    if engine in ("unity", "unreal") and not _relative(spec.get("editor")):
        failures.append("a Unity or Unreal spec needs editor: the editor binary relative to ~/ogm-render")
    if engine == "unity" and not (isinstance(spec.get("method"), str) and "." in spec["method"]):
        failures.append("a Unity spec needs method as Class.Method")
    if engine == "unreal":
        for key in ("sequence", "config"):
            if not isinstance(spec.get(key), str) or not spec[key].startswith("/"):
                failures.append(f"an Unreal spec needs {key} as a /Game/... asset path")
    return failures


def chunks(spec: dict) -> list[tuple[int, int]]:
    """Inclusive frame ranges, one GPU job each. Unity and Unreal render in one job."""
    start, end = spec["frames"]["start"], spec["frames"]["end"]
    if spec["engine"] != "blender":
        return [(start, end)]
    size = spec.get("chunk", 40)
    return [(first, min(first + size - 1, end)) for first in range(start, end + 1, size)]


def remote_paths(spec: dict) -> dict:
    job = f"{REMOTE_ROOT}/jobs/{spec['id']}"
    return {"job": job, "spec": f"{job}/spec.json", "script": f"{job}/{BLENDER_JOB.name}", "frames": f"{job}/frames"}


def job_command(spec: dict, start: int, end: int) -> str:
    """The shell command the PC runs for one chunk, through the gpu-run guard. Paths are relative to the PC home."""
    paths = remote_paths(spec)
    scene = shlex.quote(f"{REMOTE_ROOT}/{spec['scene']}")
    if spec["engine"] == "blender":
        args = ["blender", "-b", scene, "--python-exit-code", "1", "--python", paths["script"]]
        args += ["--", paths["spec"], paths["frames"], str(start), str(end)]
    else:
        editor = shlex.quote(f"{REMOTE_ROOT}/{spec['editor']}")
        if spec["engine"] == "unity":
            args = [editor, "-batchmode", "-quit", "-projectPath", scene, "-executeMethod", shlex.quote(spec["method"])]
            args += ["-logFile", "-"]
        else:
            args = [editor, scene, "-game", f"-LevelSequence={shlex.quote(spec['sequence'])}"]
            args += [f"-MoviePipelineConfig={shlex.quote(spec['config'])}", "-RenderOffscreen", "-Unattended", "-log"]
    return f"mkdir -p {paths['frames']} && OGM_RENDER_OUT=\"$HOME/{paths['frames']}\" ~/.local/bin/gpu-run " + " ".join(args)


def plan(spec: dict, host: str = HOST) -> list[list[str]]:
    """Every command ``run`` executes, in order (before the copy back and encode)."""
    paths = remote_paths(spec)
    steps = [["ssh", host, f"mkdir -p {paths['frames']}"]]
    steps.append(["scp", "-q", "<spec>", f"{host}:{paths['spec']}"])
    if spec["engine"] == "blender":
        steps.append(["scp", "-q", str(BLENDER_JOB), f"{host}:{paths['script']}"])
    steps += [["ssh", host, job_command(spec, start, end)] for start, end in chunks(spec)]
    return steps


def _frames_present(host: str, spec: dict) -> set[int]:
    listing = subprocess.run(
        ["ssh", host, f"ls {remote_paths(spec)['frames']} 2>/dev/null || true"], capture_output=True, text=True
    )
    return {int(m.group(1)) for m in re.finditer(r"f_(\d+)\.png", listing.stdout)}


def probe(mp4: Path) -> dict:
    """The phone gates for a sequence: H.264, yuv420p, and moov before mdat."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
         "stream=codec_name,pix_fmt,width,height:format=duration", "-of", "json", str(mp4)],
        capture_output=True, text=True, check=True,
    )
    facts = json.loads(out.stdout)
    stream = facts["streams"][0]
    head = mp4.read_bytes()[:1 << 20]
    moov, mdat = head.find(b"moov"), head.find(b"mdat")
    failures = []
    if stream.get("codec_name") != "h264":
        failures.append(f"codec {stream.get('codec_name')}, expected h264")
    if stream.get("pix_fmt") != "yuv420p":
        failures.append(f"pixel format {stream.get('pix_fmt')}, expected yuv420p")
    if moov < 0 or (0 <= mdat < moov):
        failures.append("moov does not come before mdat (encode with -movflags +faststart)")
    return {**stream, "duration": float(facts["format"]["duration"]), "failures": failures}


def run(spec_path: Path, spec: dict, host: str, out_root: Path) -> int:
    paths = remote_paths(spec)
    for step in [step for step in plan(spec, host) if "gpu-run" not in step[-1]]:
        subprocess.run([str(spec_path) if part == "<spec>" else part for part in step], check=True)
    done = _frames_present(host, spec)
    for start, end in chunks(spec):
        if spec["engine"] == "blender" and all(frame in done for frame in range(start, end + 1)):
            print(f"chunk {start}-{end}: already rendered")
            continue
        print(f"chunk {start}-{end}: rendering")
        code = subprocess.run(["ssh", host, job_command(spec, start, end)]).returncode
        if code == RETRY_LATER:
            print("gpu-run refused (low VRAM or a game is running): run again later", file=sys.stderr)
            return RETRY_LATER
        if code:
            print(f"chunk {start}-{end} failed with exit {code}", file=sys.stderr)
            return code
    out = out_root / spec["id"]
    (out / "frames").mkdir(parents=True, exist_ok=True)
    subprocess.run(["scp", "-q", "-r", f"{host}:{paths['frames']}/.", str(out / "frames")], check=True)
    frames = sorted((out / "frames").glob("f_*.png"))
    card = {"spec": spec, "host": host, "frames": len(frames)}
    if len(frames) > 1:
        mp4 = out / f"{spec['id']}.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(spec["frames"]["fps"]), "-pattern_type", "glob",
             "-i", str(out / "frames" / "f_*.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags",
             "+faststart", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", str(mp4)],
            check=True,
        )
        card["video"] = {"file": mp4.name, **probe(mp4)}
    (out / "card.json").write_text(json.dumps(card, indent=1) + "\n")
    print(json.dumps(card, indent=1))
    return 1 if card.get("video", {}).get("failures") or not frames else 0


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Check, plan or run a PC studio render spec.")
    parser.add_argument("action", choices=("check", "plan", "run"))
    parser.add_argument("spec", type=Path)
    parser.add_argument("--host", default=HOST)
    parser.add_argument("--out", type=Path, default=Path("assets-local/review/pack-renders"))
    args = parser.parse_args(argv)
    try:
        spec = json.loads(args.spec.read_text())
    except (OSError, json.JSONDecodeError) as error:
        print(f"FAIL {args.spec}: {error}", file=sys.stderr)
        return 1
    failures = check(spec) if isinstance(spec, dict) else ["the spec must be a JSON object"]
    for failure in failures:
        print(f"FAIL {args.spec}: {failure}", file=sys.stderr)
    if failures:
        return 1
    if args.action == "check":
        print(f"ok: {len(chunks(spec))} job(s), frames {spec['frames']['start']}-{spec['frames']['end']}")
        return 0
    if args.action == "plan":
        for step in plan(spec, args.host):
            print(shlex.join(step))
        return 0
    return run(args.spec, spec, args.host, args.out)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
