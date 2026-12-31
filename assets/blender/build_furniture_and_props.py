"""
BLACKVAULT — Blender 5.3 Furniture, Lab Props & Hero Centerpiece Asset Suite
Exports editable .blend files + Y-up .glb assets:
  - furniture/server_rack.glb
  - furniture/data_console.glb
  - furniture/boardroom_table.glb
  - furniture/ergonomic_chair.glb
  - furniture/lounge_sofa_set.glb
  - furniture/drafting_table.glb
  - furniture/bookshelf.glb
  - furniture/coffee_bar.glb
  - furniture/focus_pod.glb
  - furniture/whiteboard_stand.glb
  - furniture/prototype_cart.glb
  - furniture/security_camera.glb
  - furniture/arc_floor_lamp.glb
  - furniture/hero_globe.glb
  - furniture/hero_quantum.glb
  - furniture/hero_helix.glb
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

sys.path.insert(0, os.path.dirname(__file__))
from bv_pbr import (
    clear_scene, make_pbr_mat, add_box, add_cyl, add_cone, add_torus,
    add_sphere, add_tube, add_loft, add_rivet_ring, finish_obj, save_and_export,
)


def build_server_rack():
    """Enterprise 42U dual-bay server cabinet (front faces -Y in Blender -> -Z in BlackVault)."""
    clear_scene()
    obsidian = make_pbr_mat("RackObsidian", (0.06, 0.068, 0.082), 0.34, 0.72, "brushed", seed=31)
    mesh_m = make_pbr_mat("RackMesh", (0.14, 0.16, 0.20), 0.38, 0.84, "mesh", size=256, seed=32)
    louver = make_pbr_mat("RackLouver", (0.10, 0.115, 0.14), 0.42, 0.78, "louver", seed=38)
    brass = make_pbr_mat("RackBrass", (0.86, 0.67, 0.26), 0.20, 0.94, "brushed", seed=33)
    steel = make_pbr_mat("RackSteel", (0.34, 0.38, 0.44), 0.28, 0.88, "brushed", seed=37)
    led_red = make_pbr_mat("RackLedRed", (0.96, 0.24, 0.36), 0.16, 0.0, "emissive", emit_rgb=(0.96, 0.24, 0.36), emit_str=2.6)
    led_yel = make_pbr_mat("RackLedYel", (1.0, 0.83, 0.0), 0.16, 0.0, "emissive", emit_rgb=(1.0, 0.83, 0.0), emit_str=2.4)
    led_grn = make_pbr_mat("RackLedGrn", (0.14, 0.80, 0.40), 0.16, 0.0, "emissive", emit_rgb=(0.14, 0.80, 0.40), emit_str=2.4)

    # Leveling feet + chamfered brass plinth + structural chassis + crown
    for fx in (-0.98, 0.98):
        for fy in (-0.42, 0.42):
            add_cyl("RackFoot", 0.045, 0.04, (fx, fy, 0.02), steel, verts=12)
    add_box("RackPlinth", (2.24, 1.04, 0.09), (0, 0, 0.075), brass, bevel_w=0.012)
    add_box("RackBody", (2.16, 0.94, 2.30), (0, 0, 1.27), obsidian, bevel_w=0.022)
    add_box("RackCrown", (2.24, 1.04, 0.09), (0, 0, 2.46), brass, bevel_w=0.012)
    # Side cooling louver panels
    for sx in (-1.09, 1.09):
        add_box("RackSideL", (0.03, 0.78, 1.98), (sx, 0, 1.27), louver, bevel_w=0.005)
    # Corner frame verticals
    for fx in (-1.07, 1.07):
        add_box("RackPost", (0.07, 0.07, 2.30), (fx, -0.47, 1.27), steel, bevel_w=0.008)

    # Dual perforated doors + handles + internal 2U blade servers + status LEDs
    for bx in (-0.52, 0.52):
        add_box(f"RackDoorF_{bx}", (0.97, 0.04, 2.18), (bx, -0.49, 1.27), mesh_m, bevel_w=0.010)
        add_box(f"RackDFrameT_{bx}", (0.99, 0.05, 0.06), (bx, -0.49, 2.34), obsidian, bevel_w=0.006)
        add_box(f"RackDFrameB_{bx}", (0.99, 0.05, 0.06), (bx, -0.49, 0.20), obsidian, bevel_w=0.006)
        hx = bx + (0.37 if bx < 0 else -0.37)
        add_tube(f"RackHandle_{bx}", [(hx, -0.50, 1.08), (hx, -0.56, 1.08), (hx, -0.56, 1.44), (hx, -0.50, 1.44)], 0.014, brass, bevel_res=3)
        for r in range(9):
            bz = 0.34 + r * 0.23
            add_box(f"Blade_{bx}_{r}", (0.86, 0.03, 0.16), (bx, -0.465, bz), obsidian, bevel_w=0.004)
            add_box(f"BladeTrim_{bx}_{r}", (0.14, 0.02, 0.12), (bx + 0.32, -0.475, bz), steel, bevel_w=0.002)
            lmat = led_yel if (r % 3 == 0) else led_grn if (r % 3 == 1) else led_red
            add_box(f"Led_{bx}_{r}", (0.10, 0.02, 0.022), (bx - 0.26, -0.515, bz), lmat, bevel_w=0.0)

    # Overhead exhaust cooling ducts with riveted brass flange rings
    for dx in (-0.64, 0.64):
        add_cyl(f"RackDuct_{dx}", 0.082, 0.44, (dx, 0.24, 2.71), obsidian, verts=16)
        add_cyl(f"RackDuctCap_{dx}", 0.105, 0.04, (dx, 0.24, 2.52), brass, verts=16)
        add_rivet_ring(f"RackRiv_{dx}", (dx, 0.24, 2.545), 0.09, 6, 0.010, steel)

    # Keep Led_red material name intact for F3 cyan re-tint!
    save_and_export("server_rack", os.path.join("furniture", "server_rack.glb"), merge_prefix="Rack")


def build_data_console():
    """Ergonomic dual-screen corporate extraction kiosk (front faces -Y in Blender -> -Z in BlackVault)."""
    clear_scene()
    obsidian = make_pbr_mat("ConObsidian", (0.065, 0.072, 0.088), 0.30, 0.72, "brushed", seed=41)
    brass = make_pbr_mat("ConBrass", (0.87, 0.68, 0.26), 0.20, 0.94, "brushed", seed=42)
    steel = make_pbr_mat("ConSteel", (0.34, 0.38, 0.45), 0.26, 0.88, "brushed", seed=46)
    louver = make_pbr_mat("ConLouver", (0.12, 0.13, 0.16), 0.44, 0.72, "louver", seed=47)
    screen = make_pbr_mat("ConScreen", (0.04, 0.07, 0.11), 0.08, 0.06, "screen", size=512, emit_rgb=(1.0, 0.85, 0.18), emit_str=0.95, seed=43)
    keys = make_pbr_mat("ConKeys", (0.15, 0.16, 0.19), 0.48, 0.32, "mesh", seed=44)

    # Heavy weighted plinth + chamfered pedestal + front cooling vent
    add_box("ConBase", (1.20, 0.82, 0.08), (0, 0, 0.04), brass, bevel_w=0.014)
    add_box("ConBase2", (1.10, 0.72, 0.05), (0, 0, 0.105), obsidian, bevel_w=0.01)
    add_box("ConPed", (1.02, 0.62, 0.88), (0, 0.02, 0.57), obsidian, bevel_w=0.024)
    add_box("ConVent", (0.72, 0.04, 0.44), (0, -0.295, 0.52), louver, bevel_w=0.005)
    for sx in (-0.49, 0.49):
        add_box("ConSideStrip", (0.04, 0.50, 0.80), (sx, 0.02, 0.57), brass, bevel_w=0.005)
    add_box("ConWaist", (1.10, 0.70, 0.055), (0, 0.02, 1.03), brass, bevel_w=0.009)

    # Sloped ergonomic deck + wrist rest + sculpted keycap rows + trackpad
    add_box("ConDeck", (1.06, 0.48, 0.06), (0, -0.19, 1.09), obsidian, rot=(0.24, 0, 0), bevel_w=0.012)
    add_box("ConKbFrame", (0.76, 0.25, 0.022), (0, -0.17, 1.125), steel, rot=(0.24, 0, 0), bevel_w=0.004)
    add_box("ConKeyboard", (0.72, 0.21, 0.018), (0, -0.17, 1.132), keys, rot=(0.24, 0, 0), bevel_w=0.003)
    add_box("ConTrackpad", (0.16, 0.10, 0.012), (0, -0.34, 1.088), steel, rot=(0.24, 0, 0), bevel_w=0.003)

    # Dual articulated monitor arms + curved angled ultra-crisp displays
    add_cyl("ConStem", 0.042, 0.36, (0, 0.18, 1.23), steel, verts=14)
    for side in (-1, 1):
        add_box(f"ConArm_{side}", (0.30, 0.045, 0.045), (side * 0.16, 0.18, 1.38), brass, rot=(0, 0, side * -0.18), bevel_w=0.006)
        add_box(f"ConMonBack_{side}", (0.64, 0.042, 0.40), (side * 0.31, 0.14, 1.48), obsidian, rot=(0.12, 0, side * -0.20), bevel_w=0.011)
        add_box(f"ConMonRim_{side}", (0.65, 0.012, 0.41), (side * 0.31, 0.122, 1.48), brass, rot=(0.12, 0, side * -0.20), bevel_w=0.003)
        scr = add_box(f"ConMonScr_{side}", (0.58, 0.018, 0.34), (side * 0.31, 0.118, 1.48), screen, rot=(0.12, 0, side * -0.20), bevel_w=0.0, auto_uv=False)
        # Clean planar UV spanning full front screen face
        mesh = scr.data
        if not mesh.uv_layers:
            mesh.uv_layers.new(name="UVMap")
        uvl = mesh.uv_layers.active.data
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                v = mesh.vertices[mesh.loops[li].vertex_index].co
                # map local X [-0.29..0.29] -> U [0..1], local Z [-0.17..0.17] -> V [0..1]
                uvl[li].uv = (max(0, min(1, v.x / 0.58 + 0.5)), max(0, min(1, v.z / 0.34 + 0.5)))

    save_and_export("data_console", os.path.join("furniture", "data_console.glb"), merge_prefix="Con")


def build_boardroom_table():
    clear_scene()
    walnut = make_pbr_mat("BtWalnut", (0.31, 0.18, 0.105), 0.24, 0.0, "walnut", size=512, seed=201, coat=0.45, coat_rough=0.14)
    obsidian = make_pbr_mat("BtObs", (0.065, 0.072, 0.088), 0.32, 0.72, "brushed", seed=202)
    brass = make_pbr_mat("BtBrass", (0.86, 0.68, 0.26), 0.20, 0.94, "brushed", seed=203)

    # Stadium/racetrack beveled tabletop (1.85m x 3.85m, top y=0.80m)
    add_box("BtTopMain", (1.82, 3.05, 0.08), (0, 0, 0.76), walnut, bevel_w=0.022, segments=3)
    for ey in (-1.52, 1.52):
        add_cyl("BtTopEnd", 0.91, 0.08, (0, ey, 0.76), walnut, verts=28, bevel_w=0.020)
    # Recessed brass cable spine & twin power grommets
    add_box("BtSpine", (0.26, 2.20, 0.018), (0, 0, 0.798), obsidian, bevel_w=0.004)
    add_box("BtSpineTrim", (0.29, 2.24, 0.010), (0, 0, 0.796), brass, bevel_w=0.003)
    for gy in (-0.75, 0.75):
        add_box("BtGrommet", (0.18, 0.30, 0.012), (0, gy, 0.804), brass, bevel_w=0.003)
    # Sculpted T-base pedestals + brass floor glides + lower stretcher rail
    for ly in (-1.22, 1.22):
        add_box("BtFoot", (1.28, 0.22, 0.05), (0, ly, 0.025), obsidian, bevel_w=0.010)
        add_box("BtLeg", (0.78, 0.16, 0.68), (0, ly, 0.39), obsidian, bevel_w=0.018)
        add_box("BtLegTrim", (0.82, 0.04, 0.64), (0, ly + (0.09 if ly > 0 else -0.09), 0.39), brass, bevel_w=0.006)
    add_box("BtRail", (0.14, 2.40, 0.07), (0, 0, 0.20), brass, bevel_w=0.008)

    save_and_export("boardroom_table", os.path.join("furniture", "boardroom_table.glb"), merge_prefix="Bt")


def build_ergonomic_chair():
    """Executive contoured task chair (front faces +Y in Blender -> +Z in BlackVault)."""
    clear_scene()
    leather = make_pbr_mat("ChLeather", (0.36, 0.20, 0.12), 0.36, 0.0, "leather", seed=211)
    chrome = make_pbr_mat("ChChrome", (0.80, 0.83, 0.87), 0.12, 0.96, "brushed", seed=212)
    obsidian = make_pbr_mat("ChObs", (0.07, 0.08, 0.095), 0.42, 0.45, "smooth_metal", seed=213)
    rubber = make_pbr_mat("ChWheel", (0.08, 0.085, 0.095), 0.86, 0.0, "solid")

    # 5-star curved caster base
    add_cyl("ChHub", 0.065, 0.08, (0, 0, 0.09), obsidian, verts=16)
    for i in range(5):
        a = (i / 5.0) * math.pi * 2.0
        add_box("ChLeg", (0.046, 0.33, 0.036), (math.sin(a) * 0.165, math.cos(a) * 0.165, 0.075), chrome, rot=(0.08, 0, -a), bevel_w=0.008)
        wx, wy = math.sin(a) * 0.315, math.cos(a) * 0.315
        add_cyl("ChCasterStem", 0.016, 0.05, (wx, wy, 0.055), chrome, verts=8)
        add_cyl("ChWheel", 0.030, 0.046, (wx, wy, 0.030), rubber, rot=(0, math.pi / 2, -a), verts=12)
    # Pneumatic column + tilt mechanism
    add_cyl("ChGas", 0.028, 0.33, (0, 0, 0.255), obsidian, verts=14)
    add_box("ChTilt", (0.24, 0.26, 0.07), (0, -0.02, 0.42), obsidian, bevel_w=0.010)
    # Contoured cushioned seat pan
    add_box("ChSeat", (0.54, 0.52, 0.085), (0, 0.02, 0.48), leather, bevel_w=0.030, segments=3)
    # Spine + contoured ribbed backrest + lumbar bar + headrest
    add_tube("ChSpine", [(0, -0.04, 0.42), (0, -0.26, 0.44), (0, -0.28, 0.68), (0, -0.32, 1.06)], 0.024, chrome, bevel_res=4)
    add_box("ChBack", (0.50, 0.075, 0.58), (0, -0.25, 0.80), leather, rot=(-0.12, 0, 0), bevel_w=0.026, segments=3)
    add_box("ChLumbar", (0.44, 0.035, 0.12), (0, -0.295, 0.64), obsidian, rot=(-0.12, 0, 0), bevel_w=0.008)
    add_box("ChHead", (0.30, 0.068, 0.14), (0, -0.295, 1.15), leather, rot=(-0.06, 0, 0), bevel_w=0.022, segments=3)
    # T-armrests
    for sx in (-0.29, 0.29):
        add_box("ChArmP", (0.035, 0.055, 0.22), (sx, -0.02, 0.54), chrome, bevel_w=0.006)
        add_box("ChArmPad", (0.078, 0.28, 0.036), (sx, 0.04, 0.66), obsidian, bevel_w=0.012)

    save_and_export("ergonomic_chair", os.path.join("furniture", "ergonomic_chair.glb"), merge_prefix="Ch")


def build_lounge_sofa_set():
    """Executive cognac-leather modular sofa + travertine coffee table (front faces +Y -> +Z)."""
    clear_scene()
    walnut = make_pbr_mat("LsWalnut", (0.32, 0.19, 0.11), 0.28, 0.0, "walnut", seed=221)
    leather = make_pbr_mat("LsLeather", (0.42, 0.23, 0.125), 0.36, 0.0, "leather", seed=222)
    fabric = make_pbr_mat("LsPillow", (0.16, 0.20, 0.25), 0.78, 0.0, "fabric", seed=223)
    marble = make_pbr_mat("LsMarble", (0.86, 0.84, 0.80), 0.14, 0.0, "marble", seed=224, coat=0.35)
    brass = make_pbr_mat("LsBrass", (0.86, 0.68, 0.26), 0.20, 0.94, "brushed", seed=225)
    ceramic = make_pbr_mat("LsCeramic", (0.90, 0.88, 0.84), 0.10, 0.0, "solid")

    # Walnut plinth + tapered brass feet
    for fx in (-1.04, 1.04):
        for fy in (-0.34, 0.34):
            add_cone("LsFoot", 0.022, 0.032, 0.12, (fx, fy, 0.06), brass, verts=12)
    add_box("LsFrame", (2.34, 0.88, 0.12), (0, 0, 0.16), walnut, bevel_w=0.014)
    # 3 distinct plush tufted seat cushions & backrest cushions
    for cx in (-0.70, 0.0, 0.70):
        add_box(f"LsSeat_{cx}", (0.68, 0.74, 0.20), (cx, 0.04, 0.31), leather, bevel_w=0.042, segments=3)
        add_box(f"LsBack_{cx}", (0.68, 0.19, 0.46), (cx, -0.32, 0.62), leather, rot=(-0.14, 0, 0), bevel_w=0.042, segments=3)
    # Sculpted walnut & padded armrests
    for sx in (-1.10, 1.10):
        add_box("LsArm", (0.14, 0.86, 0.44), (sx, 0, 0.44), walnut, bevel_w=0.018)
        add_box("LsArmPad", (0.15, 0.74, 0.055), (sx, 0.02, 0.67), leather, bevel_w=0.018)
    # Angled accent throw pillows
    for sx in (-0.84, 0.84):
        add_box("LsPillow", (0.36, 0.12, 0.34), (sx, -0.14, 0.56), fabric, rot=(-0.34, sx * 0.22, sx * -0.25), bevel_w=0.035, segments=3)

    # Matching veined travertine coffee table in front (y=+1.02)
    add_box("LsTblBase", (0.86, 0.40, 0.34), (0, 1.02, 0.17), brass, bevel_w=0.014)
    add_box("LsTblTop", (1.32, 0.68, 0.055), (0, 1.02, 0.368), marble, bevel_w=0.012)
    # Table book & minimalist ceramic bowl
    add_box("LsBook", (0.28, 0.22, 0.032), (-0.28, 1.02, 0.412), fabric, rot=(0, 0, 0.18), bevel_w=0.004)
    add_cone("LsBowl", 0.06, 0.12, 0.075, (0.28, 1.04, 0.432), ceramic, verts=18, bevel_w=0.008)

    save_and_export("lounge_sofa_set", os.path.join("furniture", "lounge_sofa_set.glb"), merge_prefix="Ls")


def build_drafting_table():
    clear_scene()
    walnut = make_pbr_mat("DtWalnut", (0.34, 0.20, 0.12), 0.30, 0.0, "walnut", seed=231)
    obsidian = make_pbr_mat("DtObs", (0.075, 0.082, 0.095), 0.34, 0.78, "brushed", seed=232)
    chrome = make_pbr_mat("DtChrome", (0.78, 0.82, 0.86), 0.14, 0.96, "brushed", seed=233)
    paper = make_pbr_mat("DtPaper", (0.92, 0.90, 0.86), 0.72, 0.0, "solid")
    led = make_pbr_mat("DtLed", (0.22, 0.74, 0.97), 0.16, 0.0, "emissive", emit_rgb=(0.95, 0.76, 0.22), emit_str=2.2)

    for lx in (-0.82, 0.82):
        add_box("DtFoot", (0.08, 0.74, 0.05), (lx, 0, 0.025), obsidian, bevel_w=0.008)
        add_box("DtLegF", (0.055, 0.065, 0.88), (lx, -0.22, 0.46), obsidian, rot=(0.14, 0, 0), bevel_w=0.006)
        add_box("DtLegB", (0.055, 0.065, 0.96), (lx,  0.22, 0.50), obsidian, rot=(-0.14, 0, 0), bevel_w=0.006)
    add_box("DtCross", (1.62, 0.06, 0.06), (0, 0, 0.32), chrome, bevel_w=0.006)
    add_box("DtTray", (1.62, 0.16, 0.04), (0, -0.34, 0.78), obsidian, bevel_w=0.005)
    # Angled drawing tabletop + blueprint sheet + ruler
    tilt = 0.22
    add_box("DtTop", (1.92, 0.96, 0.06), (0, 0, 0.92), walnut, rot=(tilt, 0, 0), bevel_w=0.012)
    add_box("DtSheet", (1.42, 0.70, 0.012), (-0.08, 0, 0.956), paper, rot=(tilt, 0, 0), bevel_w=0.001)
    add_box("DtRule", (1.84, 0.04, 0.018), (0, -0.18, 0.924), chrome, rot=(tilt, 0, 0), bevel_w=0.003)
    # Overhead articulated LED task bar
    for px in (-0.46, 0.46):
        add_tube(f"DtLampArm_{px}", [(px, 0.34, 1.00), (px, 0.38, 1.24), (px, 0.26, 1.38)], 0.016, chrome, bevel_res=3)
    add_box("DtLampHead", (1.02, 0.09, 0.045), (0, 0.24, 1.39), obsidian, bevel_w=0.008)
    add_box("DtLampGlow", (0.94, 0.05, 0.02), (0, 0.24, 1.365), led, bevel_w=0.0)

    save_and_export("drafting_table", os.path.join("furniture", "drafting_table.glb"), merge_prefix="Dt")


def build_bookshelf():
    clear_scene()
    walnut = make_pbr_mat("BsWalnut", (0.31, 0.18, 0.105), 0.32, 0.0, "walnut", seed=241)
    obsidian = make_pbr_mat("BsObs", (0.065, 0.072, 0.088), 0.34, 0.72, "brushed", seed=242)
    brass = make_pbr_mat("BsBrass", (0.86, 0.68, 0.26), 0.22, 0.94, "brushed", seed=243)
    b_cols = [
        make_pbr_mat("BsBook1", (0.14, 0.22, 0.32), 0.68, 0.0, "fabric", seed=244),
        make_pbr_mat("BsBook2", (0.58, 0.44, 0.20), 0.62, 0.0, "fabric", seed=245),
        make_pbr_mat("BsBook3", (0.82, 0.80, 0.74), 0.48, 0.0, "solid"),
        make_pbr_mat("BsBook4", (0.46, 0.16, 0.18), 0.65, 0.0, "fabric", seed=246),
    ]
    # Open carcass: back, top, bottom, side walls + 3 interior shelves + brass lip
    add_box("BsBack", (2.40, 0.04, 2.24), (0, 0.20, 1.12), obsidian, bevel_w=0.005)
    for sx in (-1.18, 1.18):
        add_box("BsSide", (0.06, 0.44, 2.26), (sx, 0, 1.13), walnut, bevel_w=0.008)
    for sz in (0.08, 0.56, 1.06, 1.56, 2.04, 2.24):
        add_box("BsShelf", (2.34, 0.42, 0.048), (0, 0, sz), walnut, bevel_w=0.006)
        if sz < 2.20:
            add_box("BsTrim", (2.32, 0.02, 0.022), (0, -0.21, sz), brass, bevel_w=0.003)
    # Archive boxes + upright & stacked books + ceramic vase
    for i in range(4):
        add_box("BsBox", (0.36, 0.30, 0.28), (-0.82 + i * 0.52, -0.02, 0.25), obsidian if i % 2 == 0 else b_cols[0], bevel_w=0.008)
    for sh_z in (0.59, 1.09, 1.59):
        for i in range(7):
            h = 0.26 + (i % 3) * 0.05
            add_box("BsBook", (0.095, 0.26, h), (-0.88 + i * 0.14 + (0.28 if sh_z == 1.09 else 0.0), -0.03, sh_z + h * 0.5), b_cols[(i + int(sh_z * 2)) % 4], bevel_w=0.005)
    add_cone("BsVase", 0.06, 0.11, 0.28, (0.76, -0.02, 1.72), b_cols[2], verts=16, bevel_w=0.008)

    save_and_export("bookshelf", os.path.join("furniture", "bookshelf.glb"), merge_prefix="Bs")


def build_coffee_bar():
    clear_scene()
    walnut = make_pbr_mat("CbWalnut", (0.32, 0.19, 0.11), 0.28, 0.0, "walnut", size=256, seed=251)
    marble = make_pbr_mat("CbMarble", (0.90, 0.88, 0.84), 0.10, 0.0, "marble", size=256, seed=252, coat=0.45)
    chrome = make_pbr_mat("CbChrome", (0.86, 0.89, 0.92), 0.09, 0.98, "brushed", seed=253)
    obsidian = make_pbr_mat("CbObs", (0.065, 0.072, 0.088), 0.34, 0.72, "brushed", seed=254)
    brass = make_pbr_mat("CbBrass", (0.86, 0.68, 0.26), 0.20, 0.94, "brushed", seed=255)
    leather = make_pbr_mat("CbLeather", (0.40, 0.22, 0.12), 0.36, 0.0, "leather", seed=256)
    ceramic = make_pbr_mat("CbCer", (0.94, 0.92, 0.88), 0.08, 0.0, "solid")
    glass = make_pbr_mat("CbGlass", (0.82, 0.92, 0.98), 0.04, 0.06, "glass", alpha_val=0.28, double_sided=True)
    pastry = make_pbr_mat("CbPastry", (0.72, 0.46, 0.20), 0.68, 0.0, "solid")

    # Fluted walnut counter + kickplate + veined marble top
    add_box("CbKick", (0.90, 4.14, 0.08), (0.04, 0, 0.04), brass, bevel_w=0.008)
    add_box("CbCab", (0.98, 4.20, 0.88), (0, 0, 0.52), walnut, bevel_w=0.016)
    for i in range(21):
        add_box("CbFlute", (0.04, 0.08, 0.84), (-0.50, -1.96 + i * 0.196, 0.52), walnut, bevel_w=0.008)
    add_box("CbTop", (1.20, 4.44, 0.08), (0, 0, 0.99), marble, bevel_w=0.014)

    # Dual-group commercial chrome espresso machine + portafilters + steam wands + grinder
    add_box("CbMachBase", (0.56, 0.82, 0.12), (0.08, -0.82, 1.09), obsidian, bevel_w=0.01)
    add_box("CbMachBody", (0.48, 0.78, 0.34), (0.12, -0.82, 1.32), chrome, bevel_w=0.020)
    add_box("CbMachRail", (0.42, 0.72, 0.06), (0.12, -0.82, 1.52), brass, bevel_w=0.006)
    for gy in (-1.02, -0.62):
        add_cyl("CbGrp", 0.055, 0.10, (-0.15, gy, 1.28), brass, verts=14)
        add_cyl("CbHandle", 0.016, 0.18, (-0.25, gy, 1.25), walnut, rot=(0, math.pi / 2 + 0.18, 0), verts=10)
    add_cyl("CbGrinder", 0.11, 0.36, (0.06, -1.48, 1.21), obsidian, verts=16)
    add_cone("CbHopper", 0.05, 0.12, 0.22, (0.06, -1.48, 1.48), glass, verts=16)
    # Pastry dome cloche on brass tray + ceramic cup stack
    add_cyl("CbTray", 0.24, 0.028, (-0.08, 1.12, 1.044), brass, verts=22)
    add_sphere("CbDome", 0.21, (-0.08, 1.12, 1.06), glass, scale=(1.0, 1.0, 0.85), segs=22, rings=12)
    add_sphere("CbKnob", 0.028, (-0.08, 1.12, 1.245), brass, segs=12, rings=8)
    add_sphere("CbCrois", 0.065, (-0.08, 1.10, 1.095), pastry, scale=(1.4, 0.7, 0.6), segs=12, rings=8)

    # Back-bar walnut shelf + porcelain mugs
    add_box("CbBack", (0.10, 4.20, 2.50), (1.22, 0, 2.15), obsidian, bevel_w=0.012)
    add_box("CbShelf", (0.34, 3.10, 0.055), (1.02, 0, 1.94), walnut, bevel_w=0.008)
    for my in (-1.0, -0.45, 0.1, 0.65, 1.15):
        add_cyl("CbMug", 0.055, 0.12, (1.0, my, 2.03), ceramic, verts=12)

    # 3 chrome-and-leather counter barstools
    for sy in (-1.28, 0.0, 1.28):
        add_cyl("CbStBase", 0.22, 0.03, (-0.98, sy, 0.015), chrome, verts=18)
        add_cyl("CbStLeg", 0.028, 0.66, (-0.98, sy, 0.36), chrome, verts=12)
        add_torus("CbStFoot", 0.17, 0.014, (-0.98, sy, 0.24), chrome, maj_seg=18, min_seg=8)
        add_cyl("CbStSeat", 0.22, 0.075, (-0.98, sy, 0.71), leather, verts=18, bevel_w=0.018)

    save_and_export("coffee_bar", os.path.join("furniture", "coffee_bar.glb"), merge_prefix="Cb")


def build_focus_pod():
    clear_scene()
    obsidian = make_pbr_mat("FpObs", (0.07, 0.08, 0.095), 0.36, 0.65, "panel_seam", seed=261)
    walnut = make_pbr_mat("FpWalnut", (0.34, 0.21, 0.12), 0.42, 0.0, "walnut", seed=262)
    brass = make_pbr_mat("FpBrass", (0.86, 0.68, 0.26), 0.20, 0.94, "brushed", seed=263)
    fabric = make_pbr_mat("FpFelt", (0.20, 0.24, 0.30), 0.88, 0.0, "fabric", seed=264)
    glass = make_pbr_mat("FpGlass", (0.68, 0.82, 0.92), 0.04, 0.08, "glass", alpha_val=0.22, double_sided=True)
    led = make_pbr_mat("FpLed", (1.0, 0.88, 0.56), 0.18, 0.0, "emissive", emit_rgb=(1.0, 0.86, 0.52), emit_str=2.0)

    add_box("FpBase", (1.84, 1.54, 0.09), (0, 0, 0.045), obsidian, bevel_w=0.014)
    add_box("FpRoof", (1.88, 1.58, 0.16), (0, 0, 2.46), obsidian, bevel_w=0.022)
    add_box("FpTrim", (1.90, 0.05, 0.045), (0, -0.78, 2.40), led, bevel_w=0.004)
    add_box("FpBack", (1.80, 0.14, 2.34), (0, 0.70, 1.24), walnut, bevel_w=0.012)
    for sx in (-0.86, 0.86):
        add_box("FpSide", (0.09, 1.46, 2.34), (sx, 0, 1.24), obsidian, bevel_w=0.012)
        add_box("FpFelt", (0.04, 1.24, 2.10), (sx * 0.90, 0.04, 1.24), fabric, bevel_w=0.006)
    # Interior laptop ledge + upholstered stool + recessed ceiling halo light
    add_box("FpDesk", (1.50, 0.44, 0.055), (0, 0.40, 0.92), walnut, bevel_w=0.008)
    add_cyl("FpStoolB", 0.18, 0.03, (0, -0.06, 0.11), brass, verts=16)
    add_cyl("FpStoolS", 0.032, 0.46, (0, -0.06, 0.35), obsidian, verts=12)
    add_cyl("FpStoolC", 0.21, 0.09, (0, -0.06, 0.62), fabric, verts=18, bevel_w=0.02)
    add_torus("FpCeilLed", 0.38, 0.025, (0, 0.0, 2.36), led, maj_seg=24, min_seg=8)
    # Glass front door + vertical brass pull handle
    add_box("FpDoor", (1.62, 0.035, 2.28), (0, -0.74, 1.22), glass, bevel_w=0.003)
    add_cyl("FpPull", 0.018, 0.64, (0.58, -0.79, 1.12), brass, verts=12)

    save_and_export("focus_pod", os.path.join("furniture", "focus_pod.glb"), merge_prefix="Fp")


def build_whiteboard_stand():
    clear_scene()
    chrome = make_pbr_mat("WbChrome", (0.76, 0.80, 0.85), 0.18, 0.92, "brushed", seed=271)
    obsidian = make_pbr_mat("WbObs", (0.075, 0.082, 0.095), 0.36, 0.68, "brushed", seed=272)
    board = make_pbr_mat("WbSurface", (0.94, 0.93, 0.90), 0.18, 0.0, "solid", coat=0.45)
    marker = make_pbr_mat("WbMarker", (0.96, 0.80, 0.05), 0.35, 0.0, "solid")

    for lx in (-0.98, 0.98):
        add_box("WbFoot", (0.07, 0.58, 0.05), (lx, 0, 0.07), obsidian, bevel_w=0.008)
        for wy in (-0.25, 0.25):
            add_cyl("WbCaster", 0.032, 0.04, (lx, wy, 0.032), obsidian, rot=(0, math.pi / 2, 0), verts=10)
        add_box("WbLeg", (0.055, 0.055, 1.94), (lx, 0, 1.06), chrome, bevel_w=0.008)
    add_box("WbCross", (1.92, 0.045, 0.045), (0, 0, 0.42), chrome, bevel_w=0.005)
    add_box("WbFrame", (1.92, 0.055, 1.24), (0, 0, 1.44), obsidian, bevel_w=0.012)
    add_box("WbPanel", (1.82, 0.062, 1.14), (0, 0, 1.44), board, bevel_w=0.004)
    # Full-length marker tray + markers + felt eraser
    add_box("WbTray", (1.84, 0.12, 0.03), (0, -0.08, 0.82), chrome, bevel_w=0.005)
    add_cyl("WbMk1", 0.012, 0.13, (-0.34, -0.09, 0.848), marker, rot=(0, math.pi / 2, 0), verts=8)
    add_box("WbEraser", (0.14, 0.06, 0.038), (0.28, -0.09, 0.854), obsidian, bevel_w=0.006)

    save_and_export("whiteboard_stand", os.path.join("furniture", "whiteboard_stand.glb"), merge_prefix="Wb")


def build_prototype_cart():
    clear_scene()
    steel = make_pbr_mat("PcSteel", (0.58, 0.62, 0.68), 0.22, 0.92, "brushed", seed=281)
    obsidian = make_pbr_mat("PcObs", (0.075, 0.085, 0.10), 0.36, 0.68, "brushed", seed=282)
    copper = make_pbr_mat("PcCopper", (0.78, 0.46, 0.25), 0.20, 0.94, "brushed", seed=283)
    scr = make_pbr_mat("PcScr", (0.05, 0.10, 0.14), 0.08, 0.08, "screen", emit_rgb=(0.95, 0.65, 0.14), emit_str=1.1, seed=284)

    for lx in (-0.49, 0.49):
        for ly in (-0.25, 0.25):
            add_cyl("PcWheel", 0.042, 0.036, (lx, ly, 0.042), obsidian, rot=(0, math.pi / 2, 0), verts=12)
            add_cyl("PcPost", 0.020, 0.96, (lx, ly, 0.56), steel, verts=10)
    for sz in (0.16, 0.56, 0.96):
        add_box("PcTray", (1.06, 0.56, 0.035), (0, 0, sz), steel, bevel_w=0.008)
    # Curved push handle on +X end
    add_tube("PcHandle", [(0.49, -0.25, 1.00), (0.64, -0.25, 1.08), (0.64, 0.25, 1.08), (0.49, 0.25, 1.00)], 0.018, obsidian, bevel_res=3)
    # Benchtop oscilloscope + knobs + screen
    add_box("PcScope", (0.46, 0.32, 0.26), (-0.22, 0, 1.11), obsidian, bevel_w=0.012)
    add_box("PcScr", (0.28, 0.02, 0.18), (-0.27, -0.162, 1.12), scr, bevel_w=0.0)
    for kz in (1.06, 1.12, 1.18):
        add_cyl("PcKnob", 0.018, 0.03, (-0.06, -0.172, kz), steel, rot=(math.pi / 2, 0, 0), verts=10)
    # Copper toroidal coil assembly
    add_box("PcCoilBase", (0.28, 0.28, 0.04), (0.26, 0, 1.00), obsidian, bevel_w=0.006)
    add_torus("PcCoil", 0.10, 0.036, (0.26, 0, 1.12), copper, rot=(0, math.pi / 2, 0), maj_seg=22, min_seg=12)

    save_and_export("prototype_cart", os.path.join("furniture", "prototype_cart.glb"), merge_prefix="Pc")


def build_security_camera():
    """Ceiling-mounted sweeping PTZ bullet camera (cam_head kept separate for sweep rotation!)."""
    clear_scene()
    obsidian = make_pbr_mat("CamObs", (0.07, 0.08, 0.095), 0.32, 0.72, "brushed", seed=291)
    steel = make_pbr_mat("CamSteel", (0.36, 0.40, 0.46), 0.24, 0.88, "brushed", seed=292)
    lens_g = make_pbr_mat("CamLens", (0.06, 0.16, 0.26), 0.04, 0.90, "glass", coat=1.0, coat_rough=0.02)
    led = make_pbr_mat("CamLed", (0.96, 0.22, 0.34), 0.12, 0.0, "emissive", emit_rgb=(0.96, 0.22, 0.34), emit_str=3.0)

    # Ceiling plate + drop tube
    add_cyl("CamPlate", 0.11, 0.03, (0, 0, -0.015), obsidian, verts=16)
    add_cyl("CamDrop", 0.032, 0.42, (0, 0, -0.22), steel, verts=12)
    # Camera body (separate pivot group rotated in runtime)
    body = add_box("cam_head", (0.20, 0.42, 0.16), (0, 0.10, -0.46), steel, rot=(-0.34, 0, 0), bevel_w=0.022)
    hood = add_box("CamHood", (0.24, 0.48, 0.05), (0, 0.13, -0.37), obsidian, rot=(-0.34, 0, 0), bevel_w=0.01)
    ring = add_cyl("CamRim", 0.068, 0.06, (0, 0.31, -0.53), obsidian, rot=(math.pi / 2 - 0.34, 0, 0), verts=16)
    glass = add_sphere("CamLensG", 0.052, (0, 0.33, -0.54), lens_g, segs=14, rings=8)
    tally = add_sphere("CamLedT", 0.022, (0.065, 0.31, -0.44), led, segs=8, rings=6)
    bpy.ops.object.select_all(action="DESELECT")
    for o in [body, hood, ring, glass, tally]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()

    save_and_export("security_camera", os.path.join("furniture", "security_camera.glb"), keep_names=["cam_head"])


def build_arc_floor_lamp():
    clear_scene()
    marble = make_pbr_mat("FlMarble", (0.86, 0.84, 0.80), 0.16, 0.0, "marble", seed=301)
    brass = make_pbr_mat("FlBrass", (0.86, 0.68, 0.26), 0.18, 0.96, "brushed", seed=302)
    obsidian = make_pbr_mat("FlObs", (0.075, 0.082, 0.095), 0.34, 0.72, "brushed", seed=303)
    bulb = make_pbr_mat("FlBulb", (1.0, 0.90, 0.62), 0.15, 0.0, "emissive", emit_rgb=(1.0, 0.88, 0.56), emit_str=3.0)

    add_cyl("FlBase", 0.26, 0.09, (0, 0, 0.045), marble, verts=24, bevel_w=0.014)
    # Smooth curved parabolic brass arc tube
    pts = []
    for i in range(18):
        t = i / 17.0
        x = t * 0.94
        z = 0.08 + 2.38 * math.sin(t * math.pi * 0.58)
        pts.append((x, 0, z))
    add_tube("FlArc", pts, 0.020, brass, bevel_res=5)
    add_cyl("FlNeck", 0.024, 0.14, (0.94, 0, pts[-1][2] - 0.06), brass, verts=12)
    add_cone("FlShade", 0.26, 0.10, 0.26, (0.94, 0, pts[-1][2] - 0.22), obsidian, verts=24, bevel_w=0.008)
    add_sphere("FlGlow", 0.085, (0.94, 0, pts[-1][2] - 0.30), bulb, segs=14, rings=10)

    save_and_export("arc_floor_lamp", os.path.join("furniture", "arc_floor_lamp.glb"), merge_prefix="Fl")


def build_hero_centerpiece(theme):
    clear_scene()
    walnut = make_pbr_mat(f"HrWal_{theme}", (0.31, 0.18, 0.105), 0.28, 0.0, "walnut", seed=311)
    obsidian = make_pbr_mat(f"HrObs_{theme}", (0.065, 0.072, 0.088), 0.30, 0.78, "brushed", seed=312)
    brass = make_pbr_mat(f"HrBrass_{theme}", (0.86, 0.68, 0.26), 0.18, 0.96, "brushed", seed=313)
    chrome = make_pbr_mat(f"HrChr_{theme}", (0.84, 0.87, 0.92), 0.10, 0.98, "brushed", seed=314)
    glass = make_pbr_mat(f"HrGlass_{theme}", (0.78, 0.88, 0.96), 0.03, 0.08, "glass", alpha_val=0.18, double_sided=True)
    acc_col = (1.0, 0.83, 0.0) if theme == "globe" else (0.96, 0.24, 0.36) if theme == "quantum" else (0.22, 0.74, 0.97)
    accent = make_pbr_mat(f"HrAcc_{theme}", acc_col, 0.14, 0.15, "emissive", emit_rgb=acc_col, emit_str=2.2)

    # Fluted museum pedestal
    add_cyl("HrPlinth", 0.80, 0.14, (0, 0, 0.07), obsidian, verts=28, bevel_w=0.015)
    add_cyl("HrPed", 0.62, 0.76, (0, 0, 0.52), walnut, verts=28, bevel_w=0.01)
    for i in range(18):
        a = (i / 18.0) * math.pi * 2.0
        add_box("HrFlute", (0.05, 0.05, 0.68), (math.cos(a) * 0.62, math.sin(a) * 0.62, 0.52), obsidian, rot=(0, 0, a), bevel_w=0.008)
    add_torus("HrCap", 0.64, 0.025, (0, 0, 0.92), brass, maj_seg=32, min_seg=10)
    add_torus("HrGlow", 0.56, 0.016, (0, 0, 0.94), accent, maj_seg=32, min_seg=8)
    add_cyl("HrVitrine", 0.64, 1.66, (0, 0, 1.77), glass, verts=28, bevel_w=0.0)

    # Animated sculpture pieces (joined into hero_anim centered around z=1.78!)
    anim_parts = []
    if theme == "globe":
        anim_parts.append(add_sphere("ScCore", 0.28, (0, 0, 1.78), accent, segs=22, rings=14))
        anim_parts.append(add_torus("ScR1", 0.48, 0.020, (0, 0, 1.78), brass, rot=(math.pi / 3, 0, 0), maj_seg=36, min_seg=10))
        anim_parts.append(add_torus("ScR2", 0.42, 0.018, (0, 0, 1.78), brass, rot=(0, math.pi / 4, 0), maj_seg=36, min_seg=10))
        anim_parts.append(add_torus("ScR3", 0.36, 0.014, (0, 0, 1.78), chrome, rot=(math.pi / 2, 0, 0.4), maj_seg=32, min_seg=8))
    elif theme == "quantum":
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.22, location=(0, 0, 1.78))
        core = finish_obj(bpy.context.active_object, accent, smooth=False)
        core.name = "ScQCore"
        anim_parts.append(core)
        anim_parts.append(add_torus("ScQR1", 0.50, 0.024, (0, 0, 1.78), brass, rot=(0.45, 0.3, 0), maj_seg=34, min_seg=10))
        anim_parts.append(add_torus("ScQR2", 0.38, 0.022, (0, 0, 1.78), chrome, rot=(1.2, -0.4, 0.2), maj_seg=30, min_seg=10))
        for dz in (-0.34, 0.34):
            anim_parts.append(add_cyl("ScQPlate", 0.24, 0.03, (0, 0, 1.78 + dz), brass, verts=20))
    else:
        for i in range(10):
            a = i * 0.72
            z = 1.18 + i * 0.132
            anim_parts.append(add_sphere(f"Hx1_{i}", 0.068, (math.cos(a) * 0.32, math.sin(a) * 0.32, z), accent, segs=12, rings=8))
            anim_parts.append(add_sphere(f"Hx2_{i}", 0.068, (-math.cos(a) * 0.32, -math.sin(a) * 0.32, z), brass, segs=12, rings=8))
            anim_parts.append(add_cyl(f"HxR_{i}", 0.014, 0.64, (0, 0, z), chrome, rot=(0, math.pi / 2, a), verts=8))

    bpy.ops.object.select_all(action="DESELECT")
    for o in anim_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = anim_parts[0]
    bpy.ops.object.join()
    anim_parts[0].name = "hero_anim"
    bpy.context.scene.cursor.location = (0, 0, 1.78)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

    save_and_export(f"hero_{theme}", os.path.join("furniture", f"hero_{theme}.glb"), merge_prefix=f"Hr{theme[0].upper()}", keep_names=["hero_anim"])


def run_all():
    print("=== BUILDING FURNITURE, PROPS & HERO CENTERPIECES ===")
    build_server_rack()
    build_data_console()
    build_boardroom_table()
    build_ergonomic_chair()
    build_lounge_sofa_set()
    build_drafting_table()
    build_bookshelf()
    build_coffee_bar()
    build_focus_pod()
    build_whiteboard_stand()
    build_prototype_cart()
    build_security_camera()
    build_arc_floor_lamp()
    build_hero_centerpiece("globe")
    build_hero_centerpiece("quantum")
    build_hero_centerpiece("helix")
    print("=== FURNITURE & PROPS BATCH COMPLETE ===")


if __name__ == "__main__":
    run_all()
