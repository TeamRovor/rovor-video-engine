"""Render an editable original product camera move from the fixed public studio recipe.

No user project, asset, path, network, model call, audio or publication.
"""
import math
import runpy
import sys
from pathlib import Path

import bpy

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) not in (1, 2) or (len(args) == 2 and args[1] not in ("product_motion", "product_motion_portrait")):
    raise SystemExit("One fixed directory and optional approved motion profile required")
profile = args[1] if len(args) == 2 else "product_motion"
portrait = profile == "product_motion_portrait"
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
source_dir = out.parent / "rovor-product-motion-source"
frames = out.parent / "rovor-product-motion-frames"
if source_dir.exists() or frames.exists():
    raise SystemExit("Fresh isolated build folders required")
source_dir.mkdir()
frames.mkdir()

# Reuse the exact reviewed stock product stage, including its original
# materials, backdrop, lights and camera. The source still is not delivered
# again. Nothing is loaded from an uploaded file or the private project.
recipe = Path(__file__).with_name("build_rovor_blender_scene.py")
saved_argv = sys.argv[:]
try:
    sys.argv = [str(recipe), "--", str(source_dir), "product_pedestal"]
    runpy.run_path(str(recipe), init_globals={"ROVOR_SKIP_STILL":True}, run_name="__main__")
finally:
    sys.argv = saved_argv

scene = bpy.context.scene
camera = scene.camera
if camera is None or scene.get("public_scene_profile") != "product_pedestal":
    raise RuntimeError("Exact product pedestal scene required")
scene.name = "ROVOR Studio · Product Motion" + (" · Portrait" if portrait else "")
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = 432 if portrait else 480
scene.render.resolution_y = 768 if portrait else 480
scene.render.resolution_percentage = 100
scene.render.fps = 24
scene.frame_start = 1
scene.frame_end = 60
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.film_transparent = False

target = bpy.data.objects.new("Editable focus target", None)
scene.collection.objects.link(target)
target.location = (0, 0, 1.52)
target.empty_display_type = "PLAIN_AXES"
track = camera.constraints.new("TRACK_TO")
track.target = target
track.track_axis = "TRACK_NEGATIVE_Z"
track.up_axis = "UP_Y"

# A controlled arc and gentle push emphasizes the original product rather
# than adding distracting effects. The camera remains directly editable.
radius = 10.28
for frame, angle, height, scale in [(1, 26, 4.85, 5.8), (10, 28, 4.8, 5.72),
                                    (50, 45, 4.5, 5.25), (60, 46, 4.48, 5.25)]:
    rad = math.radians(angle)
    camera.location = (radius * math.sin(rad), -radius * math.cos(rad), height)
    camera.keyframe_insert(data_path="location", frame=frame)
    camera.data.ortho_scale = scale * (16 / 9) * 0.94 if portrait else scale
    camera.data.keyframe_insert(data_path="ortho_scale", frame=frame)
for obj in (camera, camera.data):
    action = obj.animation_data.action if obj.animation_data else None
    if action and hasattr(action, "fcurves"):
        for curve in action.fcurves:
            for key in curve.keyframe_points:
                key.interpolation = "BEZIER"
                key.handle_left_type = "AUTO_CLAMPED"
                key.handle_right_type = "AUTO_CLAMPED"
scene["purpose"] = "Editable original unbranded product showcase. No customer assets or claim."
scene["render_policy"] = "Fixed CPU render; no audio or external publication."
scene["motion_profile"] = "product_camera_arc_portrait_v1" if portrait else "product_camera_arc_v1"
scene.frame_set(1)
scene.render.filepath = "//frames/product_"
bpy.ops.wm.save_as_mainfile(filepath=str(out / "rovor-product-motion.blend"), compress=False)
scene.render.filepath = str(frames / "product_")
bpy.ops.render.render(animation=True)
print("ROVOR_PRODUCT_MOTION_RENDER_COMPLETE")
