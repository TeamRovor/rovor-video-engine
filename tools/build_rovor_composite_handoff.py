"""Original ROVOR product-stage assets for a 2D image-sequence handoff.

Uses the existing fixed stock Blender recipe, not user files, media, external
assets, arbitrary model code, or a network. Output is separate from the signed
Blender scene archive. Moho import is not claimed.
"""
import hashlib
import json
import runpy
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if len(args) != 1:
    raise SystemExit("One output directory required")
out = Path(args[0]).resolve()
out.mkdir(parents=True, exist_ok=True)
if any(out.iterdir()):
    raise SystemExit("Output directory must be empty")
source = Path(__file__).resolve().with_name("build_rovor_blender_scene.py")
# Use the exact original product stage, camera, lighting and materials.
with tempfile.TemporaryDirectory(prefix="rovor-stock-stage-", dir=out.parent) as intermediate:
    prior_argv = sys.argv[:]
    try:
        sys.argv = [str(source), "--", intermediate, "product_pedestal"]
        runpy.run_path(str(source), run_name="__main__")
    finally:
        sys.argv = prior_argv
    scene = bpy.context.scene
    assert scene.get("public_scene_profile") == "product_pedestal"
    camera = scene.camera
    assert camera is not None and camera.data.type == "ORTHO"
    products = sorted((o for o in scene.objects if o.name.startswith("Replaceable product ·")), key=lambda o:o.name)
    pedestals = [o for o in scene.objects if o.name.startswith("Pedestal ·")]
    assert len(products) == len(pedestals) == 3
    origin = {o.name:o.location.copy() for o in products}
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.cycles.samples = 24

    def render(name):
        p = out / name
        scene.render.filepath = str(p)
        bpy.ops.render.render(write_still=True)
        if not p.is_file():
            raise RuntimeError("Render did not produce a file")
        return p

    for ob in products:
        ob.hide_render = True
    backdrop = render("pedestal_backdrop.png")

    # The same pedestal geometry becomes a real occluder without painting a
    # backdrop into the alpha pass. Lights, camera and product remain real 3D.
    holdout = bpy.data.materials.new("Compositing · pedestal holdout")
    holdout.use_nodes = True
    nodes = holdout.node_tree.nodes
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    hole = nodes.new("ShaderNodeHoldout")
    holdout.node_tree.links.new(hole.outputs[0], output.inputs["Surface"])
    for ob in scene.objects:
        if ob.type == "MESH" and ob not in products and ob not in pedestals:
            ob.hide_render = True
    for ob in pedestals:
        ob.data.materials.clear()
        ob.data.materials.append(holdout)
    for ob in products:
        ob.hide_render = False
    scene.render.film_transparent = True
    frames = []
    for number, (dx, dz) in enumerate(((-.24, -.90), (0., -.45), (.24, 0.)), 1):
        scene.frame_set(number)
        for ob in products:
            ob.location = origin[ob.name]
            ob.location.x += dx
            ob.location.z += dz
        frames.append(render(f"pedestal_fg_{number:04d}.png"))

    # Load and inspect the decoded PNGs, not merely the configured RGBA mode.
    def pixels(path):
        im = bpy.data.images.load(str(path), check_existing=False)
        try:
            assert tuple(im.size) == (640,640)
            buf = np.empty(640*640*4, dtype=np.float32)
            im.pixels.foreach_get(buf)
            return buf.reshape((640,640,4))
        finally:
            bpy.data.images.remove(im)

    plate = pixels(backdrop)
    assert np.all(plate[:,:,3] > .99), "Static plate must be opaque"
    raws = [pixels(p) for p in frames]
    counts = []
    centroids = []
    for raw in raws:
        alpha = raw[:,:,3]
        mask = alpha > .95
        assert np.count_nonzero(alpha < .01) > 640*640*.6, "Missing transparent background"
        assert np.count_nonzero(mask) > 1200, "No visible opaque foreground"
        assert np.count_nonzero((alpha > .01) & (alpha < .99)) > 20, "No antialiased alpha edges"
        ys,xs = np.nonzero(mask)
        counts.append(int(mask.sum()))
        centroids.append([round(float(xs.mean()),2),round(float(ys.mean()),2)])
    assert counts[0] < counts[1] < counts[2], "Pedestal occlusion must visibly decrease"
    assert centroids[2][1] > centroids[0][1] + 10, "Product must move upward"
    assert all(not np.array_equal(a,b) for a,b in zip(raws,raws[1:])), "Repeated animation frame"

    # Fixed-size visual inspection sheet: three poses, light swatches above,
    # dark below. Blender stores image rows bottom-up.
    tile = 320
    sheet = np.ones((tile*2, tile*3,4),dtype=np.float32)
    for col,raw in enumerate(raws):
        fg = raw[::2,::2,:]
        alpha = np.clip(fg[:,:,3:4],0,1)
        for row,bg in enumerate(((.025,.032,.04),(.82,.84,.87))):
            target = sheet[row*tile:(row+1)*tile,col*tile:(col+1)*tile,:]
            target[:,:,:3] = np.clip(fg[:,:,:3],0,1)*alpha + np.array(bg,dtype=np.float32)*(1-alpha)
    im = bpy.data.images.new("Light and dark foreground contact sheet",width=tile*3,height=tile*2,alpha=False)
    im.pixels.foreach_set(sheet.ravel())
    im.file_format = "PNG"
    im.filepath_raw = str(out/"pedestal_contact_sheet.png")
    im.save()
    bpy.data.images.remove(im)

    # Also make a true stage composite preview (last pose over the static
    # background) to demonstrate the intended framing without a Moho claim.
    fg = raws[-1]
    a = np.clip(fg[:,:,3:4],0,1)
    composite = np.ones_like(plate)
    composite[:,:,:3] = fg[:,:,:3]*a + plate[:,:,:3]*(1-a)
    im = bpy.data.images.new("Product composited over plate",width=640,height=640,alpha=False)
    im.pixels.foreach_set(composite.ravel())
    im.file_format="PNG"
    im.filepath_raw=str(out/"pedestal_composite_preview.png")
    im.save()
    bpy.data.images.remove(im)

(out/"README.txt").write_text(
    "ROVOR DIGITAL | Product pedestal compositing handoff\n\n"
    "Original, unbranded product-stage assets. All images use the same 640 x 640 camera framing.\n"
    "1. Place pedestal_backdrop.png as the static background.\n"
    "2. In Moho, import pedestal_fg_0001.png through pedestal_fg_0003.png as an Image Sequence, above the backdrop.\n"
    "3. Preserve their original size and placement. The product rises into frame; its visible pixels already account for the pedestal occlusion.\n"
    "4. Use the contact sheet to inspect edges against light and dark colors; the composite preview shows the assembled stage.\n"
    "Blender render and decoded alpha verified. Moho import has not been verified.\n"
    "No client media, branding, audio, or external assets.\n",
    encoding="utf-8")
(out/"verification.json").write_text(json.dumps({
    "format":"rovor-product-composite-handoff-v1",
    "frame_count":3,"width":640,"height":640,
    "opaque_foreground_pixels":counts,"foreground_centroids":centroids,
    "source_recipe_sha256":hashlib.sha256(source.read_bytes()).hexdigest(),
    "blender_render_verified":True,"moho_import_verified":False,
},indent=2)+"\n",encoding="utf-8")
print("ROVOR_COMPOSITE_HANDOFF_COMPLETE",counts,centroids)
