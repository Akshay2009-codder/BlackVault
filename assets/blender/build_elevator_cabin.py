"""
BLACKVAULT — Luxury Corporate Elevator Cabin (Blender 5.3.1)
Real architectural walkable interior matching elevator_portal.glb on every floor (G..04 & Rooftop):
  - Width: 3.60m, Depth: 3.30m (local Y: -1.65 back mirror .. +1.65 front door jamb), Height: 3.10m
  - Front faces +Y in Blender ==> +Z in BlackVault (outward into the elevator lobby!)
  - Separate sliding front inner doors: cab_door_l, cab_door_r
  - Real interior ceiling cove light panel (CabCeilingGlow), brushed steel handrails,
    smoked walnut acoustic side panels, dark honed slate floor, smoked bronze back mirror,
    and right-jamb physical floor button panel + LED readout!
"""

import math
import os
import sys
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from bv_pbr import clear_scene, add_box, add_cyl, add_tube, make_pbr_mat, save_and_export

PREVIEW_DIR = r"C:\Users\hp\.gemini\antigravity\brain\61afddb8-69a8-4783-a296-637c12d90899\scratch\aaa_elevator"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def build_elevator_cabin():
    clear_scene()
    m_shell   = make_pbr_mat("CabShell",   (0.09, 0.10, 0.12), 0.42, 0.72, "smooth_metal", size=256, seed=801)
    m_walnut  = make_pbr_mat("CabWalnut",  (0.44, 0.28, 0.16), 0.34, 0.0,  "walnut",       size=256, seed=802)
    m_slate   = make_pbr_mat("CabFloor",   (0.24, 0.25, 0.28), 0.38, 0.06, "concrete",     size=256, seed=803)
    m_steel   = make_pbr_mat("CabSteel",   (0.58, 0.62, 0.68), 0.24, 0.90, "brushed",      size=256, seed=804)
    m_brass   = make_pbr_mat("CabBrass",   (0.84, 0.68, 0.34), 0.22, 0.92, "brushed",      size=256, seed=805)
    m_mirror  = make_pbr_mat("CabMirror",  (0.62, 0.65, 0.70), 0.12, 0.92, "smooth_metal", size=256, seed=806)
    m_ceil_gl = make_pbr_mat("CabCeilLED", (1.0,  0.96, 0.88), 0.16, 0.0,  "emissive",     emit_rgb=(1.0, 0.95, 0.86), emit_str=3.2)
    m_btn_off = make_pbr_mat("CabBtnOff",  (0.22, 0.24, 0.28), 0.26, 0.65, "smooth_metal", size=128, seed=807)
    m_btn_on  = make_pbr_mat("CabBtnOn",   (0.95, 0.80, 0.28), 0.22, 0.20, "emissive",     emit_rgb=(0.98, 0.82, 0.30), emit_str=1.8)

    W, D, H = 3.60, 3.30, 3.10
    hw, hd = W * 0.5, D * 0.5  # 1.80, 1.65

    # Floor slab + front brushed steel sill plate (exact flush top at z = 0.04m)
    add_box("CabFloorSlab", (W + 0.16, D + 0.16, 0.08), (0, 0, 0.0), m_slate, bevel_w=0.008)
    add_box("CabSill", (W - 0.16, 0.18, 0.018), (0, hd - 0.02, 0.042), m_steel, bevel_w=0.003)
    # Recessed brass border trim flush on cabin floor
    for sx in (-1.52, 1.52):
        add_box(f"CabFTrimS_{sx}", (0.04, D - 0.42, 0.008), (sx, -0.05, 0.043), m_brass, bevel_w=0.0)
    add_box("CabFTrimB", (3.08, 0.04, 0.008), (0, -hd + 0.22, 0.043), m_brass, bevel_w=0.0)

    # Exterior protective dark shell casing (top, back, sides)
    add_box("CabRoof", (W + 0.20, D + 0.20, 0.14), (0, 0, H + 0.05), m_shell, bevel_w=0.012)
    add_box("CabBackShell", (W + 0.16, 0.14, H), (0, -hd - 0.04, H * 0.5), m_shell, bevel_w=0.008)
    for sx in (-1, 1):
        add_box(f"CabSideShell_{sx}", (0.14, D + 0.12, H), (sx * (hw + 0.04), 0, H * 0.5), m_shell, bevel_w=0.008)

    # Interior smoked walnut architectural panels + vertical brass inlay channels (sides & back lower)
    for sx in (-1, 1):
        for i in range(4):
            py = -1.20 + i * 0.80
            add_box(f"CabWal_{sx}_{i}", (0.04, 0.75, H - 0.28), (sx * (hw - 0.05), py, H * 0.5), m_walnut, bevel_w=0.006)
            if i < 3:
                add_box(f"CabBDiv_{sx}_{i}", (0.046, 0.025, H - 0.28), (sx * (hw - 0.05), py + 0.40, H * 0.5), m_brass, bevel_w=0.002)
        # Baseboard & crown reveal
        add_box(f"CabBase_{sx}", (0.06, D - 0.10, 0.14), (sx * (hw - 0.06), 0, 0.11), m_steel, bevel_w=0.005)
        add_box(f"CabCrown_{sx}", (0.06, D - 0.10, 0.10), (sx * (hw - 0.06), 0, H - 0.10), m_brass, bevel_w=0.004)

    # Back wall: lower walnut dado + tall framed smoked mirror + warm upper frieze
    add_box("CabBackDado", (W - 0.14, 0.05, 0.92), (0, -hd + 0.06, 0.50), m_walnut, bevel_w=0.006)
    add_box("CabMirrorPanel", (W - 0.48, 0.03, 1.82), (0, -hd + 0.065, 1.88), m_mirror, bevel_w=0.004)
    for sx in (-1.58, 1.58):
        add_box(f"CabMirFrS_{sx}", (0.05, 0.05, 1.88), (sx, -hd + 0.075, 1.88), m_brass, bevel_w=0.004)
    add_box("CabMirFrT", (W - 0.36, 0.05, 0.05), (0, -hd + 0.075, 2.80), m_brass, bevel_w=0.004)
    add_box("CabMirFrB", (W - 0.36, 0.05, 0.05), (0, -hd + 0.075, 0.96), m_brass, bevel_w=0.004)

    # Brushed steel continuous wrap-around handrails (z = 0.92m)
    add_tube("CabRailB", [(-1.58, -hd + 0.18, 0.92), (1.58, -hd + 0.18, 0.92)], 0.026, m_steel, bevel_res=4)
    for sx in (-1, 1):
        add_tube(f"CabRailS_{sx}", [(sx * (hw - 0.18), -1.32, 0.92), (sx * (hw - 0.18), 1.05, 0.92)], 0.026, m_steel, bevel_res=4)
        for py in (-1.0, 0.0, 0.95):
            add_cyl(f"CabRailBrk_{sx}_{py}", 0.016, 0.14, (sx * (hw - 0.11), py, 0.92), m_brass, rot=(0, math.pi / 2, 0), verts=10)
    for px in (-1.2, 0.0, 1.2):
        add_cyl(f"CabRailBrkB_{px}", 0.016, 0.14, (px, -hd + 0.11, 0.92), m_brass, rot=(math.pi / 2, 0, 0), verts=10)

    # Recessed architectural ceiling soffit + luminous warm-white light cove
    add_box("CabCeilFrameF", (W - 0.10, 0.36, 0.12), (0, hd - 0.22, H - 0.08), m_shell, bevel_w=0.006)
    add_box("CabCeilFrameB", (W - 0.10, 0.36, 0.12), (0, -hd + 0.22, H - 0.08), m_shell, bevel_w=0.006)
    for sx in (-1, 1):
        add_box(f"CabCeilFrameS_{sx}", (0.38, D - 0.68, 0.12), (sx * (hw - 0.22), 0, H - 0.08), m_shell, bevel_w=0.006)
    # Center luminous softbox diffuser + brass slat grid
    add_box("CabCeilLED", (2.68, 2.38, 0.05), (0, 0, H - 0.03), m_ceil_gl, bevel_w=0.0)
    for sy in (-0.72, 0.0, 0.72):
        add_box(f"CabCeilBaf_{sy}", (2.72, 0.05, 0.08), (0, sy, H - 0.07), m_brass, bevel_w=0.004)

    # Front structural door return jambs (opening = ±1.28m wide × 2.58m tall)
    for sx in (-1, 1):
        add_box(f"CabFrontJamb_{sx}", (0.52, 0.16, H), (sx * 1.54, hd - 0.04, H * 0.5), m_shell, bevel_w=0.008)
        add_box(f"CabFrontBrass_{sx}", (0.04, 0.18, 2.66), (sx * 1.29, hd - 0.03, 1.35), m_brass, bevel_w=0.003)
    add_box("CabFrontHdr", (2.66, 0.18, 0.56), (0, hd - 0.04, 2.86), m_shell, bevel_w=0.008)
    add_box("CabFrontHdrTrim", (2.64, 0.20, 0.05), (0, hd - 0.03, 2.59), m_brass, bevel_w=0.003)

    # Interior right-side illuminated COP (Car Operating Panel) with physical buttons (G, 01, 02, 03, 04, R, <>, ><, STOP)
    cop_x, cop_y = 1.54, hd - 0.15
    add_box("CabCOPPlate", (0.24, 0.035, 1.12), (cop_x, cop_y, 1.32), m_steel, bevel_w=0.006)
    add_box("CabCOPScr", (0.16, 0.016, 0.18), (cop_x, cop_y - 0.02, 1.72), m_shell, bevel_w=0.002)
    for bi in range(6):
        row = bi // 2
        col = bi % 2
        bx = cop_x + (col - 0.5) * 0.085
        bz = 1.48 - row * 0.105
        bm = m_btn_on if bi == 4 else m_btn_off
        add_cyl(f"CabBtn_{bi}", 0.020, 0.022, (bx, cop_y - 0.022, bz), bm, rot=(math.pi / 2, 0, 0), verts=14)
    # Door open/close & E-stop buttons below
    for col, mat in [(-0.045, m_btn_off), (0.045, m_btn_off)]:
        add_cyl(f"CabDoorBtn_{col}", 0.018, 0.022, (cop_x + col, cop_y - 0.022, 1.06), mat, rot=(math.pi / 2, 0, 0), verts=14)
    m_stop = make_pbr_mat("CabStopRed", (0.72, 0.16, 0.18), 0.30, 0.25, "smooth_metal", size=128, seed=808)
    add_cyl("CabStopBtn", 0.024, 0.026, (cop_x, cop_y - 0.025, 0.92), m_stop, rot=(math.pi / 2, 0, 0), verts=14)

    # Separate sliding inner cabin doors (cab_door_l, cab_door_r) aligned with front opening!
    d_l = add_box("cab_door_l", (1.28, 0.06, 2.52), (-0.64, hd - 0.08, 1.30), m_steel, bevel_w=0.006)
    d_r = add_box("cab_door_r", (1.28, 0.06, 2.52), ( 0.64, hd - 0.08, 1.30), m_steel, bevel_w=0.006)
    # Slight brass leading-edge strip joined into each door so door seam gleams realistically
    for side, door, ox in [(-1, d_l, -0.02), (1, d_r, 0.02)]:
        edge = add_box(f"cab_edge_{side}", (0.028, 0.072, 2.52), (ox, hd - 0.08, 1.30), m_brass, bevel_w=0.002)
        bpy.ops.object.select_all(action="DESELECT")
        door.select_set(True); edge.select_set(True)
        bpy.context.view_layer.objects.active = door
        bpy.ops.object.join()

    # Render EEVEE interior studio preview looking IN through the open front doorway
    dl_home_x = float(d_l.location.x)
    dr_home_x = float(d_r.location.x)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 768
    sc.render.resolution_y = 512
    sc.view_settings.view_transform = "AgX"
    d_l.location.x = dl_home_x - 1.18
    d_r.location.x = dr_home_x + 1.18

    ld = bpy.data.lights.new("CabKey", "AREA")
    ld.energy = 160; ld.size = 2.4; ld.color = (1.0, 0.94, 0.84)
    lo = bpy.data.objects.new("CabKey", ld)
    lo.location = (0, 0.0, 2.86)
    sc.collection.objects.link(lo)

    cd = bpy.data.cameras.new("CabCam")
    cam = bpy.data.objects.new("CabCam", cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.location = (-0.55, 3.85, 1.55)
    cam.rotation_euler = (Vector((0.25, -0.8, 1.40)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cd.lens = 24
    sc.render.filepath = os.path.join(PREVIEW_DIR, "elevator_cabin_preview.png")
    bpy.ops.render.render(write_still=True)

    # Restore EXACT closed rest door positions (never stack both doors at X = 0!)
    d_l.location.x = dl_home_x
    d_r.location.x = dr_home_x
    for o in [o for o in bpy.data.objects if o.type in ("CAMERA", "LIGHT")]:
        bpy.data.objects.remove(o, do_unlink=True)

    save_and_export(
        "elevator_cabin",
        os.path.join("architecture", "elevator_cabin.glb"),
        merge_prefix="Cab",
        keep_names=["cab_door_l", "cab_door_r"],
    )


if __name__ == "__main__":
    build_elevator_cabin()
