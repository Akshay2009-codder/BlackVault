"""
BLACKVAULT — Blender 5.3 Hero Vehicles & Rigged Tactical Operative Character
Exports editable .blend files + Y-up .glb assets:
  - vehicles/helicopter_h145.glb   (separate MainRotor + TailRotor for live spinning)
  - vehicles/extraction_suv.glb    (separate Wheel_FL/FR/RL/RR for live rolling)
  - characters/operator_rig.glb    (17-bone Armature + 6 smooth NLA clips: Idle, Walk, Run, Jump, Sit, Victory)

Orientation Convention:
  - All 3 assets face +Y in Blender  ==>  +Z forward in BlackVault (rotation.y = 0 faces forward!).
  - Exact ground contact at Blender z=0 ==> BlackVault y=0.
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(__file__))
from bv_pbr import (
    clear_scene, make_pbr_mat, add_box, add_cyl, add_cone, add_torus,
    add_sphere, add_tube, add_loft, finish_obj, save_and_export,
)


def _ellipse_ring(y, rx, rz, cz, n=20, pinch_bot=0.0):
    ring = []
    for i in range(n):
        a = (i / n) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        x = ca * rx
        # Slightly flatter belly for realistic fuselage/body hull
        z = cz + sa * rz * (1.0 - pinch_bot * max(0.0, -sa))
        ring.append((x, y, z))
    return ring


def build_helicopter_h145():
    """Twin-engine Airbus H145 stealth executive helicopter facing +Y (BlackVault +Z)."""
    clear_scene()
    hull_m = make_pbr_mat("HeliHull", (0.065, 0.072, 0.088), 0.24, 0.72, "panel_seam", size=512, seed=401, coat=0.55, coat_rough=0.10)
    matte_m = make_pbr_mat("HeliMatte", (0.10, 0.11, 0.13), 0.50, 0.45, "brushed", seed=402)
    brass = make_pbr_mat("HeliGold", (0.86, 0.68, 0.24), 0.20, 0.94, "brushed", seed=403)
    chrome = make_pbr_mat("HeliChrome", (0.82, 0.85, 0.90), 0.10, 0.96, "brushed", seed=404)
    glass = make_pbr_mat("HeliGlass", (0.06, 0.16, 0.26), 0.04, 0.85, "glass", alpha_val=0.66, coat=1.0, coat_rough=0.02, double_sided=True)
    nav_r = make_pbr_mat("HeliNavR", (1.0, 0.18, 0.24), 0.15, 0.0, "emissive", emit_rgb=(1.0, 0.16, 0.22), emit_str=3.0)
    nav_g = make_pbr_mat("HeliNavG", (0.14, 0.92, 0.44), 0.15, 0.0, "emissive", emit_rgb=(0.14, 0.92, 0.44), emit_str=3.0)
    strobe = make_pbr_mat("HeliStrobe", (1.0, 0.96, 0.86), 0.12, 0.0, "emissive", emit_rgb=(1.0, 0.95, 0.84), emit_str=3.2)

    # Smooth 10-station lofted fuselage + tapered tail boom (from nose y=+3.55 to tail y=-7.05)
    stations = [
        _ellipse_ring( 3.55, 0.24, 0.20, 1.12, 20, 0.0),
        _ellipse_ring( 3.10, 0.72, 0.56, 1.24, 20, 0.15),
        _ellipse_ring( 2.40, 1.08, 0.82, 1.46, 20, 0.24),
        _ellipse_ring( 1.20, 1.24, 0.94, 1.54, 20, 0.28),
        _ellipse_ring(-0.20, 1.24, 0.96, 1.56, 20, 0.28),
        _ellipse_ring(-1.35, 1.04, 0.82, 1.68, 20, 0.22),
        _ellipse_ring(-2.45, 0.62, 0.54, 1.80, 20, 0.12),
        _ellipse_ring(-4.20, 0.40, 0.38, 1.88, 20, 0.05),
        _ellipse_ring(-6.05, 0.28, 0.30, 1.94, 20, 0.0),
        _ellipse_ring(-6.95, 0.22, 0.24, 1.98, 20, 0.0),
    ]
    add_loft("H_Fuselage", stations, hull_m, cap_ends=True, smooth=True, uv_scale=0.35)

    # Tinted panoramic bubble cockpit glazing protruding cleanly above fuselage nose
    can_st = [
        _ellipse_ring( 3.22, 0.68, 0.40, 1.46, 20, 0.15),
        _ellipse_ring( 2.38, 1.18, 0.68, 1.72, 20, 0.15),
        _ellipse_ring( 1.25, 1.28, 0.72, 1.78, 20, 0.15),
    ]
    add_loft("H_Canopy", can_st, glass, cap_ends=True, smooth=True)
    add_box("H_CenterPillar", (0.07, 1.05, 0.09), (0, 2.66, 1.84), brass, rot=(0.56, 0, 0), bevel_w=0.008)
    for sx in (-0.98, 0.98):
        add_box("H_SidePillar", (0.08, 0.10, 0.78), (sx, 1.32, 1.72), hull_m, rot=(0.12, 0, 0), bevel_w=0.008)
        # Signature BlackVault gold cheatline stripe along cabin
        add_box("H_Stripe", (0.06, 3.30, 0.11), (sx * 1.25, 0.18, 1.38), brass, bevel_w=0.008)
        add_box("H_DoorSeam", (0.03, 1.30, 0.035), (sx * 1.25, 0.68, 1.56), matte_m, bevel_w=0.0)
        # Boarding steps
        add_box("H_Step", (0.28, 1.90, 0.05), (sx * 1.14, 0.36, 0.62), chrome, bevel_w=0.008)
        # Stub wing pylons + endplate + nav lights
        add_box("H_Wing", (1.42, 0.96, 0.13), (sx * 1.68, -0.35, 1.40), hull_m, rot=(0, sx * 0.08, 0), bevel_w=0.025)
        add_box("H_WTip", (0.07, 0.92, 0.56), (sx * 2.40, -0.35, 1.46), brass, bevel_w=0.012)
        add_sphere("H_Nav", 0.095, (sx * 2.44, -0.02, 1.72), nav_g if sx > 0 else nav_r, segs=12, rings=8)

    # Twin turbine cowling doghouse + sculpted intakes & exhaust nozzles
    add_box("H_Cowl", (1.52, 3.25, 0.56), (0, -0.18, 2.38), hull_m, bevel_w=0.09, segments=3, smooth=True)
    for ex in (-0.82, 0.82):
        add_cyl("H_Pod", 0.36, 2.40, (ex, -0.22, 2.28), hull_m, rot=(math.pi / 2, 0, 0), verts=18, bevel_w=0.02)
        add_torus("H_Intake", 0.34, 0.052, (ex, 0.96, 2.28), brass, rot=(math.pi / 2, 0, 0), maj_seg=22, min_seg=10)
        add_cyl("H_Exhaust", 0.21, 0.34, (ex, -1.52, 2.28), matte_m, rot=(math.pi / 2, 0, 0), verts=16)

    # Swept horizontal stabilizer + endplate fins + tall swept vertical tail fin + Fenestron duct
    add_box("H_Stab", (3.20, 0.64, 0.09), (0, -5.75, 1.94), hull_m, bevel_w=0.022)
    for wx in (-1.60, 1.60):
        add_box("H_StabEp", (0.075, 0.58, 0.78), (wx, -5.75, 2.04), brass, bevel_w=0.014)
    add_box("H_Fin", (0.24, 1.38, 2.35), (0, -7.08, 2.86), hull_m, rot=(-0.28, 0, 0), bevel_w=0.05)
    add_box("H_FinTop", (0.28, 1.18, 0.22), (0, -7.42, 3.92), brass, rot=(-0.18, 0, 0), bevel_w=0.02)
    add_sphere("H_Strobe", 0.12, (0, -7.45, 4.10), strobe, segs=12, rings=8)
    # True hollow Fenestron shroud ring
    add_torus("H_FenRing", 0.68, 0.14, (0, -6.95, 2.06), brass, rot=(0, math.pi / 2, 0), maj_seg=28, min_seg=12)
    # Ventral tail bumper fin
    add_box("H_Keel", (0.10, 1.55, 0.62), (0, -6.02, 1.34), matte_m, rot=(0.24, 0, 0), bevel_w=0.02)

    # FLIR EO/IR gimbal turret + searchlight lens under nose
    add_cyl("H_FlirPost", 0.08, 0.18, (0, 2.48, 0.86), matte_m, verts=12)
    add_sphere("H_Flir", 0.24, (0, 2.52, 0.68), chrome, segs=18, rings=12)
    add_sphere("H_Lens", 0.12, (0, 2.74, 0.66), strobe, segs=14, rings=8)

    # Curved tubular landing skids (ground flush at z=0.0!)
    for sx in (-1.24, 1.24):
        add_tube(f"H_Skid_{sx}", [
            (sx, -2.18, 0.07), (sx, 2.55, 0.07), (sx, 2.98, 0.14), (sx, 3.24, 0.36),
        ], 0.07, chrome, bevel_res=5)
        add_tube(f"H_SkidTip_{sx}", [(sx, 2.98, 0.14), (sx, 3.26, 0.38)], 0.073, brass, bevel_res=4)
        for sy in (-0.98, 1.38):
            add_tube(f"H_Cross_{sx}_{sy}", [
                (sx, sy, 0.08), (sx * 0.88, sy, 0.56), (sx * 0.62, sy, 0.86),
            ], 0.052, chrome, bevel_res=4)

    # Rotor mast & swashplate collar
    add_cyl("H_Mast", 0.13, 0.92, (0, 0.10, 2.86), chrome, verts=16)
    add_torus("H_Swash", 0.30, 0.052, (0, 0.10, 3.06), brass, maj_seg=22, min_seg=10)

    # Separate animated MainRotor (5 airfoil-tapered blades) centered @ (0, 0.10, 3.28)
    main_parts = []
    main_parts.append(add_sphere("MR_Hub", 0.38, (0, 0.10, 3.28), hull_m, scale=(1.0, 1.0, 0.42), segs=18, rings=10))
    for i in range(5):
        a = (i / 5.0) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        main_parts.append(add_box(f"MR_Root_{i}", (0.68, 0.22, 0.08), (ca * 0.52, 0.10 + sa * 0.52, 3.28), matte_m, rot=(0.06, 0, a), bevel_w=0.01))
        main_parts.append(add_box(f"MR_Bld_{i}", (4.65, 0.30, 0.044), (ca * 2.95, 0.10 + sa * 2.95, 3.28), matte_m, rot=(0.09, 0, a), bevel_w=0.008))
        main_parts.append(add_box(f"MR_Tip_{i}", (0.64, 0.30, 0.048), (ca * 5.28, 0.10 + sa * 5.28, 3.28), brass, rot=(0.09, 0, a), bevel_w=0.006))
    bpy.ops.object.select_all(action="DESELECT")
    for o in main_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = main_parts[0]
    bpy.ops.object.join()
    main_parts[0].name = "MainRotor"
    bpy.context.scene.cursor.location = (0, 0.10, 3.28)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

    # Separate animated TailRotor (8 Fenestron blades) centered @ (0, -6.95, 2.06)
    tail_parts = [add_cyl("TR_Hub", 0.14, 0.20, (0, -6.95, 2.06), brass, rot=(0, math.pi / 2, 0), verts=14)]
    for i in range(8):
        a = (i / 8.0) * math.pi * 2.0
        tail_parts.append(add_box(f"TR_Bld_{i}", (0.04, 0.10, 0.52), (0, -6.95 + math.cos(a) * 0.34, 2.06 + math.sin(a) * 0.34), matte_m, rot=(a, 0, 0), bevel_w=0.004))
    bpy.ops.object.select_all(action="DESELECT")
    for o in tail_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = tail_parts[0]
    bpy.ops.object.join()
    tail_parts[0].name = "TailRotor"
    bpy.context.scene.cursor.location = (0, -6.95, 2.06)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")

    save_and_export(
        "helicopter_h145",
        os.path.join("vehicles", "helicopter_h145.glb"),
        merge_prefix="Heli",
        keep_names=["MainRotor", "TailRotor"],
    )


def build_extraction_suv():
    """Sculpted armored tactical extraction SUV facing +Y (BlackVault +Z), wheels ground flush at z=0."""
    clear_scene()
    body_m = make_pbr_mat("SuvBody", (0.075, 0.082, 0.098), 0.26, 0.72, "panel_seam", size=512, seed=411, coat=0.65, coat_rough=0.09)
    armor_m = make_pbr_mat("SuvArmor", (0.12, 0.135, 0.16), 0.44, 0.55, "brushed", seed=412)
    brass = make_pbr_mat("SuvGold", (0.86, 0.68, 0.24), 0.20, 0.94, "brushed", seed=413)
    chrome = make_pbr_mat("SuvChrome", (0.84, 0.87, 0.92), 0.10, 0.96, "brushed", seed=414)
    glass = make_pbr_mat("SuvGlass", (0.05, 0.11, 0.16), 0.04, 0.78, "glass", alpha_val=0.80, coat=1.0, coat_rough=0.02, double_sided=True)
    rubber = make_pbr_mat("SuvTire", (0.08, 0.085, 0.095), 0.88, 0.0, "tire_tread", size=256, seed=415)
    head_l = make_pbr_mat("SuvHeadL", (1.0, 0.96, 0.86), 0.12, 0.0, "emissive", emit_rgb=(1.0, 0.95, 0.84), emit_str=3.0)
    tail_l = make_pbr_mat("SuvTailL", (1.0, 0.14, 0.22), 0.12, 0.0, "emissive", emit_rgb=(1.0, 0.14, 0.22), emit_str=2.6)
    amber = make_pbr_mat("SuvAmber", (1.0, 0.78, 0.05), 0.16, 0.0, "emissive", emit_rgb=(1.0, 0.78, 0.05), emit_str=2.6)

    # Lower armored body tub + sculpted fenders + stepped hood
    add_box("SuvChassis", (2.18, 5.26, 0.66), (0, 0, 0.78), body_m, bevel_w=0.08, segments=3, smooth=True)
    add_box("SuvHood", (2.06, 1.72, 0.26), (0, 1.72, 1.18), body_m, rot=(-0.06, 0, 0), bevel_w=0.06, segments=3, smooth=True)
    add_box("SuvBulge", (1.18, 1.32, 0.08), (0, 1.70, 1.31), armor_m, rot=(-0.06, 0, 0), bevel_w=0.03)
    # Tinted armored greenhouse + A/B/C/D pillars
    add_box("SuvCabinCore", (1.96, 2.98, 0.72), (0, -0.58, 1.50), body_m, bevel_w=0.09, segments=3, smooth=True)
    add_box("SuvRoof", (1.92, 2.86, 0.10), (0, -0.60, 1.90), armor_m, bevel_w=0.035)
    add_box("SuvWindF", (1.72, 0.08, 0.68), (0, 0.92, 1.54), glass, rot=(0.48, 0, 0), bevel_w=0.01)
    add_box("SuvWindR", (1.70, 0.08, 0.62), (0, -2.06, 1.52), glass, rot=(-0.22, 0, 0), bevel_w=0.01)
    for sx in (-0.985, 0.985):
        add_box("SuvSideG", (0.04, 2.58, 0.48), (sx, -0.58, 1.54), glass, bevel_w=0.005)
        for py in (-1.45, -0.52, 0.42):
            add_box("SuvPillar", (0.06, 0.12, 0.52), (sx, py, 1.54), armor_m, bevel_w=0.008)
        # Signature BlackVault gold tactical pinstripe
        add_box("SuvStripe", (0.04, 5.10, 0.085), (sx * 1.12, 0, 0.90), brass, bevel_w=0.008)
        # Side mirrors + door handles + running boards
        add_box("SuvMir", (0.28, 0.16, 0.16), (sx * 1.18, 0.84, 1.32), body_m, bevel_w=0.03)
        add_box("SuvStep", (0.22, 2.15, 0.07), (sx * 1.12, -0.10, 0.42), armor_m, bevel_w=0.012)
        for hy in (-0.92, 0.06):
            add_box("SuvDoorH", (0.06, 0.22, 0.05), (sx * 1.13, hy, 1.12), chrome, bevel_w=0.008)
        # Roof rack rails
        add_tube(f"SuvRail_{sx}", [(sx * 0.78, -1.86, 1.98), (sx * 0.78, -1.86, 2.08), (sx * 0.78, 0.56, 2.08), (sx * 0.78, 0.56, 1.98)], 0.032, armor_m, bevel_res=3)
        # Flared wheel-arch fenders
        for wy in (-1.68, 1.68):
            add_box("SuvFlare", (0.20, 1.10, 0.30), (sx * 1.12, wy, 0.84), armor_m, bevel_w=0.04)

    # Heavy front bullbar + slatted grille + rear tow bumper + spare tire carrier
    add_box("SuvBumpF", (2.28, 0.34, 0.34), (0, 2.68, 0.58), armor_m, bevel_w=0.04)
    add_tube("SuvBull", [(-0.74, 2.86, 0.56), (-0.74, 2.94, 1.06), (0.74, 2.94, 1.06), (0.74, 2.86, 0.56)], 0.036, armor_m, bevel_res=3)
    add_box("SuvGrille", (1.36, 0.14, 0.40), (0, 2.62, 0.96), armor_m, bevel_w=0.02)
    for gz in (0.86, 0.96, 1.06):
        add_box("SuvSlat", (1.28, 0.16, 0.032), (0, 2.63, gz), brass if gz == 0.96 else chrome, bevel_w=0.004)
    add_box("SuvBumpR", (2.28, 0.30, 0.34), (0, -2.68, 0.62), armor_m, bevel_w=0.04)
    # Spare wheel on tailgate
    add_cyl("SuvSpare", 0.40, 0.24, (0, -2.76, 1.24), rubber, rot=(math.pi / 2, 0, 0), verts=22)
    add_cyl("SuvSpareCap", 0.24, 0.26, (0, -2.76, 1.24), brass, rot=(math.pi / 2, 0, 0), verts=16)

    # Roof tactical lightbar + recessed LED headlights & taillights
    add_box("SuvBar", (1.44, 0.22, 0.09), (0, 0.62, 2.04), armor_m, bevel_w=0.02)
    add_box("SuvBarLed", (1.34, 0.08, 0.055), (0, 0.72, 2.04), amber, bevel_w=0.006)
    for hx in (-0.82, 0.82):
        add_box("SuvHL", (0.38, 0.09, 0.16), (hx, 2.63, 1.02), head_l, bevel_w=0.015)
        add_box("SuvTL", (0.44, 0.09, 0.14), (hx, -2.63, 1.12), tail_l, bevel_w=0.015)

    # 4 separate spinning wheels (treaded tire + multi-spoke alloy rim, grounded flush z=0!)
    wheel_names = []
    for nm, wx, wy in [("Wheel_FL", -1.16, 1.68), ("Wheel_FR", 1.16, 1.68), ("Wheel_RL", -1.16, -1.68), ("Wheel_RR", 1.16, -1.68)]:
        t_obj = add_cyl(nm, 0.44, 0.34, (wx, wy, 0.44), rubber, rot=(0, math.pi / 2, 0), verts=24, bevel_w=0.03)
        rim = add_cyl(f"{nm}_rim", 0.26, 0.36, (wx, wy, 0.44), chrome, rot=(0, math.pi / 2, 0), verts=18, bevel_w=0.01)
        hub = add_cyl(f"{nm}_hub", 0.09, 0.39, (wx, wy, 0.44), brass, rot=(0, math.pi / 2, 0), verts=12)
        spokes = []
        for s in range(6):
            a = (s / 6.0) * math.pi * 2.0
            spokes.append(add_box(f"{nm}_sp{s}", (0.37, 0.045, 0.46), (wx, wy, 0.44), armor_m, rot=(a, 0, 0), bevel_w=0.004))
        bpy.ops.object.select_all(action="DESELECT")
        for o in [t_obj, rim, hub] + spokes:
            o.select_set(True)
        bpy.context.view_layer.objects.active = t_obj
        bpy.ops.object.join()
        bpy.context.scene.cursor.location = (wx, wy, 0.44)
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
        wheel_names.append(nm)

    save_and_export(
        "extraction_suv",
        os.path.join("vehicles", "extraction_suv.glb"),
        merge_prefix="Suv",
        keep_names=wheel_names,
    )


def _assign_bone_weight(obj, bone_name, weight=1.0):
    vg = obj.vertex_groups.get(bone_name) or obj.vertex_groups.new(name=bone_name)
    verts = [v.index for v in obj.data.vertices]
    vg.add(verts, weight, "REPLACE")


def build_operator_rig():
    """
    Realistic properly-proportioned tactical stealth operative (~1.76m tall, soles @ z=0, faces +Y).
    Color-coded material slots for effortless per-character tinting in characters.js:
      - OpSuit   (primary tactical jacket/trousers — tinted per squad member / guard!)
      - OpArmor  (dark ballistic chest/knee/helmet/boot plates)
      - OpVisor  (glowing tactical visor goggles)
      - OpTrim   (champagne brass buckles/badges/antenna accents)
      - OpSkin   (warm subtle neck/jawline skin)
    17-bone Armature + 6 crisp baked NLA animation clips: Idle, Walk, Run, Jump, Sit, Victory!
    """
    clear_scene()
    suit = make_pbr_mat("OpSuit", (0.90, 0.90, 0.90), 0.72, 0.04, "fabric", size=256, seed=501)
    armor = make_pbr_mat("OpArmor", (0.09, 0.105, 0.13), 0.36, 0.52, "carbon", size=256, seed=502)
    visor = make_pbr_mat("OpVisor", (0.28, 0.80, 1.0), 0.06, 0.88, "emissive", emit_rgb=(0.24, 0.76, 1.0), emit_str=1.6)
    trim = make_pbr_mat("OpTrim", (0.86, 0.68, 0.26), 0.22, 0.92, "brushed", seed=503)
    skin = make_pbr_mat("OpSkin", (0.72, 0.50, 0.36), 0.58, 0.0, "solid")

    parts = []

    def p_add(obj, bone):
        _assign_bone_weight(obj, bone)
        parts.append(obj)
        return obj

    # ── Feet & Combat Boots (z=0.00..0.18) ──
    for side, sfx in [(-0.125, "L"), (0.125, "R")]:
        bname = f"Foot_{sfx}"
        p_add(add_box(f"BootSole_{sfx}", (0.11, 0.27, 0.045), (side, 0.045, 0.0225), armor, bevel_w=0.008), bname)
        p_add(add_box(f"BootUpper_{sfx}", (0.098, 0.24, 0.095), (side, 0.04, 0.088), armor, bevel_w=0.022, segments=2, smooth=True), bname)
        p_add(add_cyl(f"BootAnkle_{sfx}", 0.056, 0.12, (side, -0.01, 0.15), armor, verts=12), bname)

    # ── Shins & Hard-Shell Kneepads (z=0.18..0.52) ──
    for side, sfx in [(-0.125, "L"), (0.125, "R")]:
        bname = f"Shin_{sfx}"
        p_add(add_cone(f"Shin_{sfx}", 0.056, 0.072, 0.34, (side, -0.005, 0.35), suit, verts=14), bname)
        p_add(add_box(f"KneePad_{sfx}", (0.095, 0.065, 0.12), (side, 0.068, 0.49), armor, bevel_w=0.02, segments=2, smooth=True), bname)
        p_add(add_box(f"ShinStrap_{sfx}", (0.125, 0.125, 0.025), (side, 0.0, 0.41), trim, bevel_w=0.004), bname)

    # ── Thighs & Drop-Leg Holster (z=0.52..0.90) ──
    for side, sfx in [(-0.12, "L"), (0.12, "R")]:
        bname = f"Thigh_{sfx}"
        p_add(add_cone(f"Thigh_{sfx}", 0.074, 0.095, 0.38, (side, 0.0, 0.71), suit, verts=14), bname)
        if sfx == "R":
            p_add(add_box("LegPouch_R", (0.065, 0.11, 0.15), (side + 0.088, 0.01, 0.72), armor, bevel_w=0.012), bname)

    # ── Pelvis / Hips & Tactical Utility Belt (z=0.86..1.04) ──
    p_add(add_box("Pelvis", (0.31, 0.21, 0.16), (0, 0, 0.94), suit, bevel_w=0.045, segments=2, smooth=True), "Hips")
    p_add(add_box("Belt", (0.34, 0.24, 0.065), (0, 0, 0.98), armor, bevel_w=0.012), "Hips")
    p_add(add_box("BeltBuckle", (0.09, 0.03, 0.068), (0, 0.125, 0.98), trim, bevel_w=0.006), "Hips")
    for px in (-0.165, 0.165):
        p_add(add_box(f"BeltPouch_{px}", (0.06, 0.12, 0.11), (px, -0.02, 0.97), armor, bevel_w=0.012), "Hips")

    # ── Abdomen / Spine (z=1.02..1.18) ──
    p_add(add_cyl("Waist", 0.145, 0.18, (0, 0, 1.09), suit, verts=16), "Spine")
    p_add(add_box("AbPlate", (0.24, 0.20, 0.14), (0, 0.01, 1.11), armor, bevel_w=0.028, smooth=True), "Spine")

    # ── Athletic Chest, Armored Vest & Data Backpack (z=1.18..1.48) ──
    p_add(add_box("ChestCore", (0.37, 0.23, 0.30), (0, 0.0, 1.32), suit, bevel_w=0.065, segments=3, smooth=True), "Chest")
    p_add(add_box("VestFront", (0.30, 0.08, 0.26), (0, 0.105, 1.31), armor, bevel_w=0.022, smooth=True), "Chest")
    p_add(add_box("VestBack", (0.30, 0.07, 0.26), (0, -0.105, 1.31), armor, bevel_w=0.022, smooth=True), "Chest")
    p_add(add_box("ChestBadge", (0.12, 0.025, 0.035), (0, 0.148, 1.38), trim, bevel_w=0.004), "Chest")
    p_add(add_box("ChestLed", (0.035, 0.025, 0.035), (-0.10, 0.148, 1.38), visor, bevel_w=0.003), "Chest")
    # Tactical data extraction backpack + antenna
    p_add(add_box("Pack", (0.25, 0.16, 0.34), (0, -0.20, 1.29), armor, bevel_w=0.032, smooth=True), "Chest")
    p_add(add_box("PackStripe", (0.21, 0.03, 0.045), (0, -0.285, 1.38), trim, bevel_w=0.005), "Chest")
    p_add(add_box("PackLight", (0.12, 0.02, 0.032), (0, -0.285, 1.26), visor, bevel_w=0.003), "Chest")
    p_add(add_cyl("PackAnt", 0.008, 0.24, (0.09, -0.20, 1.56), trim, verts=8), "Chest")

    # ── Shoulders, Arms, Forearm Gauntlets & Gloved Hands ──
    for sx, sfx in [(-1, "L"), (1, "R")]:
        p_add(add_sphere(f"Pauldron_{sfx}", 0.088, (sx * 0.245, 0.0, 1.40), armor, scale=(1.1, 1.05, 0.92), segs=14, rings=10), f"UpperArm_{sfx}")
        p_add(add_cone(f"UpperArm_{sfx}", 0.056, 0.068, 0.29, (sx * 0.265, 0.0, 1.26), suit, verts=12), f"UpperArm_{sfx}")
        p_add(add_sphere(f"Elbow_{sfx}", 0.054, (sx * 0.275, -0.01, 1.11), armor, segs=10, rings=8), f"ForeArm_{sfx}")
        p_add(add_cone(f"ForeArm_{sfx}", 0.046, 0.056, 0.26, (sx * 0.275, 0.015, 0.98), suit, rot=(-0.10, 0, 0), verts=12), f"ForeArm_{sfx}")
        p_add(add_box(f"Gauntlet_{sfx}", (0.078, 0.086, 0.14), (sx * 0.275, 0.02, 0.96), armor, bevel_w=0.016), f"ForeArm_{sfx}")
        p_add(add_box(f"Hand_{sfx}", (0.072, 0.058, 0.10), (sx * 0.275, 0.032, 0.81), armor, bevel_w=0.018, smooth=True), f"ForeArm_{sfx}")

    # ── Neck, Sculpted Head, Tactical Helmet & Glowing Visor Goggles (z=1.46..1.77) ──
    p_add(add_cyl("Neck", 0.064, 0.10, (0, 0.0, 1.50), armor, verts=14), "Neck")
    p_add(add_sphere("Head", 0.118, (0, 0.005, 1.62), skin, scale=(0.88, 0.98, 1.08), segs=18, rings=12), "Head")
    p_add(add_box("Mask", (0.185, 0.135, 0.11), (0, 0.03, 1.56), armor, bevel_w=0.032, smooth=True), "Head")
    p_add(add_sphere("Helmet", 0.132, (0, -0.01, 1.655), armor, scale=(0.95, 1.06, 0.92), segs=18, rings=12), "Head")
    p_add(add_box("HelmetBand", (0.245, 0.265, 0.032), (0, -0.01, 1.645), trim, bevel_w=0.008), "Head")
    # Glowing stealth visor curving across eyes
    p_add(add_box("Visor", (0.195, 0.065, 0.062), (0, 0.098, 1.625), visor, bevel_w=0.018, smooth=True), "Head")
    # Comms headset ear-cups + mic boom
    for ex in (-0.125, 0.125):
        p_add(add_cyl(f"EarCup_{ex}", 0.042, 0.032, (ex, -0.01, 1.61), armor, rot=(0, math.pi / 2, 0), verts=12), "Head")
    p_add(add_tube("MicBoom", [(0.12, 0.0, 1.595), (0.11, 0.08, 1.575), (0.04, 0.125, 1.57)], 0.006, trim, bevel_res=2), "Head")

    # Join all body parts into one clean skinned mesh
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = parts[0]
    body.name = "OperatorMesh"

    # Build clean 17-bone Armature
    bpy.ops.object.armature_add(location=(0, 0, 0))
    arm = bpy.context.active_object
    arm.name = "OperatorArmature"
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    eb.remove(eb[0])

    def add_bone(nm, head, tail, parent=None, connect=False):
        b = eb.new(nm)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    add_bone("Root", (0, 0, 0), (0, 0, 0.15))
    add_bone("Hips", (0, 0, 0.94), (0, 0, 1.04), "Root")
    add_bone("Spine", (0, 0, 1.04), (0, 0, 1.18), "Hips", True)
    add_bone("Chest", (0, 0, 1.18), (0, 0, 1.46), "Spine", True)
    add_bone("Neck", (0, 0, 1.46), (0, 0, 1.54), "Chest", True)
    add_bone("Head", (0, 0, 1.54), (0, 0, 1.77), "Neck", True)

    for sx, sfx in [(-1, "L"), (1, "R")]:
        add_bone(f"UpperArm_{sfx}", (sx * 0.255, 0, 1.40), (sx * 0.275, 0, 1.11), "Chest")
        add_bone(f"ForeArm_{sfx}", (sx * 0.275, 0, 1.11), (sx * 0.275, 0.02, 0.81), f"UpperArm_{sfx}", True)
        add_bone(f"Thigh_{sfx}", (sx * 0.125, 0, 0.90), (sx * 0.125, 0, 0.50), "Hips")
        add_bone(f"Shin_{sfx}", (sx * 0.125, 0, 0.50), (sx * 0.125, -0.01, 0.16), f"Thigh_{sfx}", True)
        add_bone(f"Foot_{sfx}", (sx * 0.125, -0.01, 0.16), (sx * 0.125, 0.16, 0.04), f"Shin_{sfx}", True)

    bpy.ops.object.mode_set(mode="OBJECT")
    body.parent = arm
    mod = body.modifiers.new("Armature", "ARMATURE")
    mod.object = arm

    # Create 6 smooth NLA animation clips (Idle, Walk, Run, Jump, Sit, Victory)
    bpy.context.scene.render.fps = 30
    arm.animation_data_create()

    def make_clip(clip_name, length, pose_fn):
        act = bpy.data.actions.new(name=clip_name)
        arm.animation_data.action = act
        bpy.ops.object.select_all(action="DESELECT")
        arm.select_set(True)
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode="POSE")
        for pb in arm.pose.bones:
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = (0, 0, 0)
            pb.location = (0, 0, 0)
        for f in range(0, length + 1, 3 if length >= 24 else 2):
            bpy.context.scene.frame_set(f)
            t = f / float(length)
            ang = t * math.pi * 2.0
            for pb in arm.pose.bones:
                pb.rotation_euler = (0, 0, 0)
                pb.location = (0, 0, 0)
            pose_fn(arm.pose.bones, ang, t)
            for pb in arm.pose.bones:
                pb.keyframe_insert(data_path="rotation_euler", frame=f)
                if pb.name == "Hips":
                    pb.keyframe_insert(data_path="location", frame=f)
        bpy.ops.object.mode_set(mode="OBJECT")
        track = arm.animation_data.nla_tracks.new()
        track.name = clip_name
        strip = track.strips.new(clip_name, 0, act)
        strip.action_frame_start = 0
        strip.action_frame_end = length
        arm.animation_data.action = None

    def p_idle(pb, a, _t):
        s = math.sin(a)
        pb["Hips"].location = (0, 0, s * 0.012)
        pb["Chest"].rotation_euler = (s * 0.025, 0, 0)
        pb["Head"].rotation_euler = (-s * 0.02, math.sin(a * 0.5) * 0.06, 0)
        pb["UpperArm_L"].rotation_euler = (0.04, 0, -0.06 - s * 0.015)
        pb["UpperArm_R"].rotation_euler = (0.04, 0, 0.06 + s * 0.015)
        pb["ForeArm_L"].rotation_euler = (0.18, 0, 0)
        pb["ForeArm_R"].rotation_euler = (0.18, 0, 0)

    def p_walk(pb, a, _t):
        s = math.sin(a)
        c = math.cos(a)
        pb["Hips"].location = (0, 0, abs(c) * 0.035 - 0.02)
        pb["Hips"].rotation_euler = (0, s * 0.04, 0)
        pb["Chest"].rotation_euler = (0.06, -s * 0.06, 0)
        pb["Thigh_L"].rotation_euler = (s * 0.48, 0, 0)
        pb["Thigh_R"].rotation_euler = (-s * 0.48, 0, 0)
        pb["Shin_L"].rotation_euler = (-max(0.0, -c) * 0.58 - 0.08, 0, 0)
        pb["Shin_R"].rotation_euler = (-max(0.0, c) * 0.58 - 0.08, 0, 0)
        pb["Foot_L"].rotation_euler = (s * -0.14, 0, 0)
        pb["Foot_R"].rotation_euler = (s * 0.14, 0, 0)
        pb["UpperArm_L"].rotation_euler = (-s * 0.38, 0, -0.06)
        pb["UpperArm_R"].rotation_euler = (s * 0.38, 0, 0.06)
        pb["ForeArm_L"].rotation_euler = (0.28 + max(0.0, -s) * 0.18, 0, 0)
        pb["ForeArm_R"].rotation_euler = (0.28 + max(0.0, s) * 0.18, 0, 0)

    def p_run(pb, a, _t):
        s = math.sin(a)
        c = math.cos(a)
        pb["Hips"].location = (0, 0, abs(s) * 0.07 - 0.04)
        pb["Chest"].rotation_euler = (0.22, -s * 0.12, 0)
        pb["Head"].rotation_euler = (-0.16, 0, 0)
        pb["Thigh_L"].rotation_euler = (s * 0.82, 0, 0)
        pb["Thigh_R"].rotation_euler = (-s * 0.82, 0, 0)
        pb["Shin_L"].rotation_euler = (-max(0.0, -c) * 0.96 - 0.18, 0, 0)
        pb["Shin_R"].rotation_euler = (-max(0.0, c) * 0.96 - 0.18, 0, 0)
        pb["UpperArm_L"].rotation_euler = (-s * 0.72, 0, -0.10)
        pb["UpperArm_R"].rotation_euler = (s * 0.72, 0, 0.10)
        pb["ForeArm_L"].rotation_euler = (0.92, 0, 0)
        pb["ForeArm_R"].rotation_euler = (0.92, 0, 0)

    def p_jump(pb, a, _t):
        s = math.sin(a)
        pb["Hips"].location = (0, 0, 0.05)
        pb["Chest"].rotation_euler = (0.14, 0, 0)
        pb["Thigh_L"].rotation_euler = (0.48 + s * 0.12, 0, 0)
        pb["Thigh_R"].rotation_euler = (-0.18 - s * 0.10, 0, 0)
        pb["Shin_L"].rotation_euler = (-0.65, 0, 0)
        pb["Shin_R"].rotation_euler = (-0.42, 0, 0)
        pb["UpperArm_L"].rotation_euler = (-0.36, 0, -0.34)
        pb["UpperArm_R"].rotation_euler = (-0.36, 0, 0.34)
        pb["ForeArm_L"].rotation_euler = (0.62, 0, 0)
        pb["ForeArm_R"].rotation_euler = (0.62, 0, 0)

    def p_sit(pb, a, _t):
        pb["Hips"].location = (0, -0.04, -0.40)
        pb["Thigh_L"].rotation_euler = (1.42, 0, -0.06)
        pb["Thigh_R"].rotation_euler = (1.42, 0, 0.06)
        pb["Shin_L"].rotation_euler = (-1.40, 0, 0)
        pb["Shin_R"].rotation_euler = (-1.40, 0, 0)
        pb["UpperArm_L"].rotation_euler = (0.42, 0, -0.10)
        pb["UpperArm_R"].rotation_euler = (0.42, 0, 0.10)
        pb["ForeArm_L"].rotation_euler = (0.68, 0, 0)
        pb["ForeArm_R"].rotation_euler = (0.68, 0, 0)
        pb["Head"].rotation_euler = (math.sin(a) * 0.04, 0, 0)

    def p_victory(pb, a, _t):
        s = math.sin(a)
        pb["Hips"].location = (0, 0, abs(s) * 0.08)
        pb["Chest"].rotation_euler = (-0.10, 0, s * 0.08)
        pb["UpperArm_L"].rotation_euler = (-2.4 + s * 0.18, 0, -0.28)
        pb["UpperArm_R"].rotation_euler = (-2.4 - s * 0.18, 0, 0.28)
        pb["ForeArm_L"].rotation_euler = (0.35, 0, 0)
        pb["ForeArm_R"].rotation_euler = (0.35, 0, 0)

    make_clip("Idle", 60, p_idle)
    make_clip("Walk", 30, p_walk)
    make_clip("Run", 20, p_run)
    make_clip("Jump", 24, p_jump)
    make_clip("Sit", 40, p_sit)
    make_clip("Victory", 30, p_victory)

    # Set neutral relaxed Idle pose active at frame 0 for clean rest preview & glTF export!
    bpy.context.scene.frame_set(0)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    for pb in arm.pose.bones:
        pb.rotation_euler = (0, 0, 0)
        pb.location = (0, 0, 0)
    p_idle(arm.pose.bones, 0.0, 0.0)
    bpy.ops.object.mode_set(mode="OBJECT")
    for tr in arm.animation_data.nla_tracks:
        tr.mute = False

    save_and_export("operator_rig", os.path.join("characters", "operator_rig.glb"), export_anims=True)


def run_all():
    print("=== BUILDING HERO VEHICLES & RIGGED OPERATOR ===")
    build_helicopter_h145()
    build_extraction_suv()
    build_operator_rig()
    print("=== VEHICLES & CHARACTER BATCH COMPLETE ===")


if __name__ == "__main__":
    run_all()
