"""
BLACKVAULT — Studio Preview Renderer for Visual QA in Blender 5.3.1
Opens exported .blend source files and renders crisp EEVEE studio shots to scratch dir.
"""

import math
import os
import sys
import bpy
from mathutils import Vector

BLEND_DIR = os.path.join(os.path.dirname(__file__), "source_files")
OUT_DIR = r"C:\Users\hp\.gemini\antigravity\brain\61afddb8-69a8-4783-a296-637c12d90899\scratch\blender_previews"
os.makedirs(OUT_DIR, exist_ok=True)

TARGETS = [
    ("helicopter_h145",   (11.5, 10.5, 6.2), (0, -0.8, 1.8)),
    ("extraction_suv",    (5.2, 5.4, 2.5),   (0, 0.0, 1.0)),
    ("operator_rig",      (2.4, 2.8, 1.35),  (0, 0.0, 0.92)),
    ("elevator_portal",   (4.8, 5.8, 2.8),   (0, 0.1, 1.9)),
    ("data_console",      (2.4, -2.5, 1.75), (0, 0.0, 0.85)),
    ("server_rack",       (3.2, -3.8, 2.0),  (0, 0.0, 1.25)),
    ("coffee_bar",        (-4.8, -4.4, 2.4), (0, 0.0, 1.1)),
    ("lounge_sofa_set",   (3.4, 3.6, 1.65),  (0, 0.3, 0.5)),
    ("campus_tree",       (6.8, 7.2, 3.6),   (0, 0.0, 2.8)),
    ("roof_jali",         (3.1, -3.0, 2.4),  (0, 0.0, 0.0)),
    ("hatch_frame",       (3.8, -3.4, 2.6),  (0, 0.1, 0.25)),
    ("roof_hvac_unit",    (4.2, -3.8, 2.6),  (0, 0.0, 0.85)),
]


def setup_studio(cam_loc, tgt_loc):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 420
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"

    if not scene.world:
        scene.world = bpy.data.worlds.new("StudioWorld")
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.06, 0.075, 0.10, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    # 3-point studio lighting (warm key, cool fill, crisp rim)
    for nm, energy, loc, col, sz in [
        ("Key", 420, (cam_loc[0] + 4, cam_loc[1] + 2, cam_loc[2] + 5), (1.0, 0.94, 0.84), 6.0),
        ("Fill", 180, (-cam_loc[0] - 2, -cam_loc[1] + 2, cam_loc[2] + 2), (0.68, 0.82, 1.0), 8.0),
        ("Rim", 260, (-cam_loc[0] * 0.6, -cam_loc[1] * 1.1, cam_loc[2] + 3), (1.0, 0.86, 0.56), 5.0),
    ]:
        ld = bpy.data.lights.new(nm, "AREA")
        ld.energy = energy * max(1.0, Vector(cam_loc).length * 0.38)
        ld.color = col
        ld.size = sz
        lo = bpy.data.objects.new(nm, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        direction = Vector(tgt_loc) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 42
    co = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(co)
    co.location = cam_loc
    co.rotation_euler = (Vector(tgt_loc) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = co


for name, cam_loc, tgt_loc in TARGETS:
    bp = os.path.join(BLEND_DIR, f"{name}.blend")
    if not os.path.exists(bp):
        print("MISSING:", bp)
        continue
    bpy.ops.wm.open_mainfile(filepath=bp)
    setup_studio(cam_loc, tgt_loc)
    out_p = os.path.join(OUT_DIR, f"{name}.png")
    bpy.context.scene.render.filepath = out_p
    bpy.ops.render.render(write_still=True)
    print(f"[RENDER OK] {out_p}")
