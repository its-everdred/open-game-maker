"""Render one chunk of a render spec inside Blender (the PC studio side of ``render_spec.py``).

Usage (render_spec.py builds this line; it runs through gpu-run on the PC):

    blender -b <scene.blend> --python-exit-code 1 --python render_spec_blender.py -- <spec.json> <frames_dir> <start> <end>

Sets the spec's camera, resolution, frame range, render engine and samples on the opened scene, picks OptiX (then CUDA)
for Cycles and exits instead of falling back to the CPU, and writes ``<frames_dir>/f_####.png``.
"""

import json
import os
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :]
spec = json.load(open(argv[0]))
frames_dir, start, end = argv[1], int(argv[2]), int(argv[3])
scene = bpy.context.scene

camera_spec = spec["camera"]
data = bpy.data.cameras.new("ogm_render_camera")
if "ortho_scale" in camera_spec:
    data.type = "ORTHO"
    data.ortho_scale = float(camera_spec["ortho_scale"])
else:
    data.lens = float(camera_spec["lens_mm"])
camera = bpy.data.objects.new("ogm_render_camera", data)
scene.collection.objects.link(camera)
camera.location = Vector(camera_spec["position"])
camera.rotation_euler = (Vector(camera_spec["target"]) - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.camera = camera

scene.render.resolution_x, scene.render.resolution_y = spec["resolution"]
scene.render.resolution_percentage = 100
scene.render.fps, scene.render.fps_base = spec["frames"]["fps"], 1
scene.frame_start, scene.frame_end = start, end
render = spec["render"]
scene.render.engine = render["engine"]
if render["engine"] == "CYCLES":
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
        except TypeError:
            continue
        if any(device.type == backend for device in prefs.devices):
            for device in prefs.devices:
                device.use = device.type == backend
            break
    else:
        raise SystemExit("no GPU backend: a studio render never falls back to the CPU")
    scene.cycles.device = "GPU"
    scene.cycles.samples = int(render.get("samples", 64))
    scene.cycles.use_denoising = True
    print("RENDER_BACKEND", prefs.compute_device_type, [d.name for d in prefs.devices if d.use])
elif render["engine"] == "BLENDER_EEVEE_NEXT":
    scene.eevee.taa_render_samples = int(render.get("samples", 64))
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = os.path.join(os.path.abspath(frames_dir), "f_####")
bpy.ops.render.render(animation=True)
