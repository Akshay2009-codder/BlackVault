"""
BLACKVAULT — Blender 5.3 Architecture, Interactive & Exterior Asset Suite
Exports editable .blend files + Y-up .glb assets:
  - interactive/roof_jali.glb
  - interactive/rassi_segment.glb
  - architecture/hatch_frame.glb
  - architecture/elevator_portal.glb
  - architecture/security_portal.glb
  - architecture/biometric_bollard.glb
  - architecture/guard_booth.glb
  - architecture/roof_hvac_unit.glb
  - architecture/solar_array.glb
  - architecture/roof_comms_spire.glb
  - exterior/campus_tree.glb
  - exterior/plaza_bench.glb
  - exterior/plaza_planter.glb
  - exterior/streetlamp.glb
  - exterior/skyline_tower_a.glb
  - exterior/skyline_tower_b.glb
"""

import math
import os
import sys
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

sys.path.insert(0, os.path.dirname(__file__))
from bv_pbr import (
    clear_scene, make_pbr_mat, add_box, add_cyl, add_cone, add_torus,
    add_sphere, add_tube, add_loft, add_rivet_ring, finish_obj, save_and_export,
)


def build_roof_jali():
    clear_scene()
    steel = make_pbr_mat("JaliSteel", (0.19, 0.22, 0.27), 0.30, 0.88, "brushed", seed=1)
    obsidian = make_pbr_mat("JaliObsidian", (0.065, 0.072, 0.085), 0.38, 0.72, "smooth_metal", seed=2)
    brass = make_pbr_mat("JaliBrass", (0.86, 0.67, 0.26), 0.20, 0.94, "brushed", seed=3)
    hazard = make_pbr_mat("JaliHazard", (1.0, 0.83, 0.0), 0.44, 0.16, "hazard", seed=4)

    S = 2.24
    h = S / 2.0
    # Chamfered perimeter angle-iron frame
    add_box("JaliFrame_S", (S, 0.14, 0.095), (0, -h + 0.07, 0), steel, bevel_w=0.015)
    add_box("JaliFrame_N", (S, 0.14, 0.095), (0,  h - 0.07, 0), steel, bevel_w=0.015)
    add_box("JaliFrame_W", (0.14, S - 0.26, 0.095), (-h + 0.07, 0, 0), steel, bevel_w=0.015)
    add_box("JaliFrame_E", (0.14, S - 0.26, 0.095), ( h - 0.07, 0, 0), steel, bevel_w=0.015)
    add_box("JaliHazardLip", (S - 0.28, 0.055, 0.099), (0, -h + 0.07, 0.008), hazard, bevel_w=0.004)
    # Recessed inner gasket trim
    for gx, gy, sx, sy in [(0, -h + 0.15, S - 0.28, 0.025), (0, h - 0.15, S - 0.28, 0.025), (-h + 0.15, 0, 0.025, S - 0.28), (h - 0.15, 0, 0.025, S - 0.28)]:
        add_box("JaliGasket", (sx, sy, 0.075), (gx, gy, -0.006), obsidian, bevel_w=0.003)

    # 11 angled airfoil steel louvers
    for i in range(11):
        py = -0.84 + i * 0.168
        add_box(f"JaliSlat_{i}", (S - 0.30, 0.042, 0.092), (0, py, 0), steel, rot=(0.48, 0, 0), bevel_w=0.007)

    # Stiffening cross ribs + welded corner gussets
    for rx in (-0.52, 0.0, 0.52):
        add_box(f"JaliRib_{rx}", (0.055, S - 0.24, 0.064), (rx, 0, -0.020), obsidian, bevel_w=0.007)
    for gx, gy in [(-0.95, -0.95), (0.95, -0.95), (-0.95, 0.95), (0.95, 0.95)]:
        add_box(f"JaliGusset_{gx}_{gy}", (0.28, 0.28, 0.032), (gx, gy, 0.044), obsidian, bevel_w=0.008)

    # Knurled U-grab handles (real bent tube handles!)
    for hx in (-0.54, 0.54):
        add_tube(f"JaliHandle_{hx}", [
            (hx - 0.16, -0.92, 0.046),
            (hx - 0.16, -0.92, 0.118),
            (hx + 0.16, -0.92, 0.118),
            (hx + 0.16, -0.92, 0.046),
        ], 0.017, brass, bevel_res=4)
        for ox in (-0.16, 0.16):
            add_cyl(f"JaliHandleFl_{hx}_{ox}", 0.032, 0.018, (hx + ox, -0.92, 0.052), obsidian, verts=12)

    # 4 separate removable hex corner bolts (animated independently in cutscenes.js!)
    keep = []
    for idx, (bx, by) in enumerate([(-0.97, -0.97), (0.97, -0.97), (-0.97, 0.97), (0.97, 0.97)]):
        add_cyl(f"jali_bolt_{idx}", 0.060, 0.062, (bx, by, 0.080), brass, verts=6, bevel_w=0.005, smooth=False)
        keep.append(f"jali_bolt_{idx}")
        add_cyl(f"jali_washer_{idx}", 0.088, 0.020, (bx, by, 0.060), obsidian, verts=16)

    save_and_export("roof_jali", os.path.join("interactive", "roof_jali.glb"), merge_prefix="Jali", keep_names=keep)


def build_hatch_frame():
    clear_scene()
    obsidian = make_pbr_mat("HatchObsidian", (0.06, 0.065, 0.075), 0.40, 0.72, "panel_seam", seed=11)
    steel = make_pbr_mat("HatchSteel", (0.24, 0.27, 0.32), 0.28, 0.88, "brushed", seed=12)
    hazard = make_pbr_mat("HatchHazard", (1.0, 0.83, 0.0), 0.44, 0.14, "hazard", seed=13)
    brass = make_pbr_mat("HatchBrass", (0.86, 0.67, 0.25), 0.20, 0.94, "brushed", seed=14)
    rubber = make_pbr_mat("HatchRubber", (0.08, 0.085, 0.095), 0.88, 0.02, "solid")

    # Stepped waterproof rooftop hatch curb collar + inner shaft sleeve
    add_box("HatchBase_S", (2.94, 0.18, 0.10), (0, -1.32, 0.05), steel, bevel_w=0.01)
    add_box("HatchBase_N", (2.94, 0.18, 0.10), (0,  1.32, 0.05), steel, bevel_w=0.01)
    add_box("HatchBase_W", (0.18, 2.46, 0.10), (-1.38, 0, 0.05), steel, bevel_w=0.01)
    add_box("HatchBase_E", (0.18, 2.46, 0.10), ( 1.38, 0, 0.05), steel, bevel_w=0.01)

    add_box("HatchCurb_S", (2.74, 0.28, 0.36), (0, -1.23, 0.20), obsidian, bevel_w=0.022)
    add_box("HatchCurb_N", (2.74, 0.28, 0.36), (0,  1.23, 0.20), obsidian, bevel_w=0.022)
    add_box("HatchCurb_W", (0.28, 2.20, 0.36), (-1.23, 0, 0.20), obsidian, bevel_w=0.022)
    add_box("HatchCurb_E", (0.28, 2.20, 0.36), ( 1.23, 0, 0.20), obsidian, bevel_w=0.022)

    # Interior gasket seat + outer hazard rim
    for sx, sy, x, y in [(2.32, 0.05, 0, -1.08), (2.32, 0.05, 0, 1.08), (0.05, 2.12, -1.08, 0), (0.05, 2.12, 1.08, 0)]:
        add_box("HatchGasket", (sx, sy, 0.03), (x, y, 0.385), rubber, bevel_w=0.004)
    add_box("HatchLip_S", (2.86, 0.11, 0.055), (0, -1.34, 0.375), hazard, bevel_w=0.006)
    add_box("HatchLip_N", (2.86, 0.11, 0.055), (0,  1.34, 0.375), hazard, bevel_w=0.006)
    add_box("HatchLip_W", (0.11, 2.58, 0.055), (-1.34, 0, 0.375), hazard, bevel_w=0.006)
    add_box("HatchLip_E", (0.11, 2.58, 0.055), ( 1.34, 0, 0.375), hazard, bevel_w=0.006)

    # Forged steel anchor bar @ y=+0.72 (matched to building.js anchorZOff = 0.72!)
    bar = add_cyl("HatchAnchorBar", 0.055, 2.24, (0, 0.72, 0.24), steel, rot=(0, math.pi / 2, 0), verts=20)
    add_torus("HatchAnchorDRing", 0.115, 0.027, (0, 0.72, 0.20), brass, rot=(0, math.pi / 2, 0))
    for ax in (-1.06, 1.06):
        add_box(f"HatchLug_{ax}", (0.12, 0.24, 0.24), (ax, 0.72, 0.24), brass, bevel_w=0.012)
        add_rivet_ring(f"HatchFlange_{ax}", (ax, 0.72, 0.37), 0.058, 4, 0.012, steel)
    # Corner anchor bolts
    for rx in (-1.18, -0.40, 0.40, 1.18):
        for ry in (-1.23, 1.23):
            add_cyl(f"HatchBolt_{rx}_{ry}", 0.030, 0.038, (rx, ry, 0.395), brass, verts=6, smooth=False)

    # Keep HatchAnchorBar named so blenderAssets.js can read its exact world position!
    save_and_export("hatch_frame", os.path.join("architecture", "hatch_frame.glb"), merge_prefix="Hatch", keep_names=[bar.name])


def build_rassi_segment():
    clear_scene()
    hemp = make_pbr_mat("RassiHemp", (0.74, 0.54, 0.28), 0.88, 0.0, "hemp", size=256, seed=21)
    grip = make_pbr_mat("RassiGripBand", (0.09, 0.10, 0.115), 0.65, 0.18, "brushed", seed=22)

    seg_len = 0.62
    helix_r = 0.033
    strand_r = 0.028
    twists = 1.65
    steps = 28
    for s_idx in range(3):
        phase = (s_idx / 3.0) * math.pi * 2.0
        pts = []
        for i in range(steps + 1):
            t = i / steps
            ang = phase + t * twists * math.pi * 2.0
            pts.append((math.cos(ang) * helix_r, math.sin(ang) * helix_r, -t * seg_len))
        add_tube(f"RassiStrand_{s_idx}", pts, strand_r, hemp, bevel_res=5)

    add_torus("RassiCollarTop", 0.062, 0.012, (0, 0, -seg_len * 0.28), grip, maj_seg=22, min_seg=10)
    add_torus("RassiCollarBot", 0.062, 0.012, (0, 0, -seg_len * 0.72), grip, maj_seg=22, min_seg=10)

    save_and_export("rassi_segment", os.path.join("interactive", "rassi_segment.glb"), merge_prefix="Rassi")


def build_elevator_portal():
    """Monumental chamfered elevator portal (front faces +Y in Blender -> +Z in BlackVault out toward lobby!)."""
    clear_scene()
    obsidian = make_pbr_mat("ElvObsidian", (0.065, 0.072, 0.088), 0.34, 0.74, "brushed", seed=51)
    brass = make_pbr_mat("ElvBrass", (0.85, 0.68, 0.34), 0.20, 0.94, "brushed", seed=52)
    stainless = make_pbr_mat("ElvStainless", (0.62, 0.66, 0.72), 0.19, 0.92, "brushed", seed=53)
    dark_sill = make_pbr_mat("ElvSill", (0.20, 0.23, 0.27), 0.32, 0.86, "brushed", seed=54)
    emit_bar = make_pbr_mat("ElvStatus", (1.0, 0.83, 0.0), 0.22, 0.1, "emissive", emit_rgb=(1.0, 0.83, 0.0), emit_str=2.2)
    kiosk_scr = make_pbr_mat("ElvScreen", (0.04, 0.08, 0.12), 0.08, 0.08, "screen", emit_rgb=(1.0, 0.83, 0.0), emit_str=1.0, seed=55)

    # Hollow surround frame (NO solid backing slab — opens directly into walkable elevator_cabin.glb!)
    # Recessed inner transom top return seals between portal header and cabin doorway
    add_box("ElvTransomReturn", (3.30, 0.56, 0.72), (0, 0.04, 2.98), obsidian, bevel_w=0.008)
    for sx in (-1.92, 1.92):
        add_box("ElvJambOuter", (0.58, 0.62, 3.85), (sx, 0.08, 1.925), obsidian, bevel_w=0.022)
        add_box("ElvJambBrass", (0.12, 0.68, 3.68), (sx + (-0.28 if sx > 0 else 0.28), 0.10, 1.84), brass, bevel_w=0.012)
        # Fluted vertical accent reveals on outer jambs
        for ox in (-0.12, 0.0, 0.12):
            add_box("ElvFlute", (0.04, 0.05, 3.55), (sx + ox, 0.40, 1.82), brass if ox == 0 else dark_sill, bevel_w=0.005)
    # Header entablature + recessed transom + sill track
    add_box("ElvHeader", (4.60, 0.72, 0.68), (0, 0.10, 3.66), obsidian, bevel_w=0.022)
    add_box("ElvHeaderTrimBot", (4.66, 0.76, 0.08), (0, 0.11, 3.32), brass, bevel_w=0.008)
    add_box("ElvHeaderTrimTop", (4.66, 0.76, 0.09), (0, 0.11, 4.02), brass, bevel_w=0.008)
    add_box("ElvSillPlate", (3.92, 0.68, 0.045), (0, 0.14, 0.022), dark_sill, bevel_w=0.006)
    add_box("ElvSillGroove", (3.20, 0.05, 0.018), (0, 0.18, 0.044), obsidian, bevel_w=0.0)
    # Status bar LED strip
    add_box("ElvStatusLED", (2.90, 0.06, 0.10), (0, 0.46, 3.44), emit_bar, bevel_w=0.004)
    # Biometric call pedestal to the right (x=+2.55, front +Y)
    add_box("ElvPedBase", (0.48, 0.40, 0.08), (2.55, 0.56, 0.04), brass, bevel_w=0.01)
    add_box("ElvPedBody", (0.38, 0.28, 1.24), (2.55, 0.56, 0.66), obsidian, bevel_w=0.018)
    add_box("ElvPedTrim", (0.40, 0.30, 0.04), (2.55, 0.56, 1.28), brass, bevel_w=0.006)
    add_box("ElvPedHead", (0.34, 0.24, 0.36), (2.55, 0.62, 1.18), obsidian, rot=(-0.38, 0, 0), bevel_w=0.010)
    add_box("ElvPedScr", (0.28, 0.03, 0.26), (2.55, 0.72, 1.22), kiosk_scr, rot=(-0.38, 0, 0), bevel_w=0.0)

    # 2 separate sliding doors (kept separate for animation in floors.js!)
    d_l = add_box("elv_door_l", (1.46, 0.11, 3.22), (-0.74, 0.16, 1.65), stainless, bevel_w=0.012)
    add_box("elv_door_l_kick", (1.44, 0.12, 0.24), (-0.74, 0.16, 0.16), dark_sill, bevel_w=0.004)
    add_box("elv_door_l_rev", (0.04, 0.125, 2.85), (-0.08, 0.16, 1.68), brass, bevel_w=0.004)
    d_r = add_box("elv_door_r", (1.46, 0.11, 3.22), (0.74, 0.16, 1.65), stainless, bevel_w=0.012)
    add_box("elv_door_r_kick", (1.44, 0.12, 0.24), (0.74, 0.16, 0.16), dark_sill, bevel_w=0.004)
    add_box("elv_door_r_rev", (0.04, 0.125, 2.85), (0.08, 0.16, 1.68), brass, bevel_w=0.004)

    # Join decorative kick/reveal onto each sliding door
    for base_d, extra in [(d_l, ["elv_door_l_kick", "elv_door_l_rev"]), (d_r, ["elv_door_r_kick", "elv_door_r_rev"])]:
        bpy.ops.object.select_all(action="DESELECT")
        base_d.select_set(True)
        for nm in extra:
            bpy.data.objects[nm].select_set(True)
        bpy.context.view_layer.objects.active = base_d
        bpy.ops.object.join()

    save_and_export(
        "elevator_portal",
        os.path.join("architecture", "elevator_portal.glb"),
        merge_prefix="Elv",
        keep_names=["elv_door_l", "elv_door_r", "ElvStatusLED"],
    )


def build_security_portal():
    clear_scene()
    obsidian = make_pbr_mat("SecPObsidian", (0.07, 0.08, 0.095), 0.34, 0.72, "brushed", seed=61)
    brass = make_pbr_mat("SecPBrass", (0.86, 0.67, 0.28), 0.20, 0.94, "brushed", seed=62)
    glass = make_pbr_mat("SecPGlass", (0.55, 0.80, 0.92), 0.06, 0.12, "glass", alpha_val=0.32, double_sided=True)
    led = make_pbr_mat("SecPLed", (0.14, 0.82, 0.42), 0.2, 0.0, "emissive", emit_rgb=(0.14, 0.82, 0.42), emit_str=2.2)

    add_box("SecPRamp", (2.48, 1.02, 0.045), (0, 0, 0.022), obsidian, bevel_w=0.014)
    for sx in (-1.04, 1.04):
        add_box("SecPPil", (0.24, 0.86, 2.38), (sx, 0, 1.22), obsidian, bevel_w=0.022)
        add_box("SecPBrass", (0.045, 0.90, 2.18), (sx + (-0.115 if sx > 0 else 0.115), 0, 1.20), brass, bevel_w=0.008)
        for dy in (-0.435, 0.435):
            add_box("SecPLed", (0.048, 0.04, 1.82), (sx, dy, 1.24), led, bevel_w=0.004)
        add_box("SecPPane", (0.035, 0.68, 1.98), (sx * 0.86, 0, 1.20), glass, bevel_w=0.004)
    # Sculpted curved canopy arch bridging left and right pillars
    add_box("SecPTop", (2.36, 0.92, 0.22), (0, 0, 2.48), obsidian, bevel_w=0.03)
    add_box("SecPTopTrim", (2.42, 0.96, 0.05), (0, 0, 2.60), brass, bevel_w=0.008)
    add_cyl("SecPScanner", 0.09, 0.42, (0, 0, 2.34), obsidian, rot=(0, math.pi / 2, 0), verts=16)

    save_and_export("security_portal", os.path.join("architecture", "security_portal.glb"), merge_prefix="SecP")


def build_biometric_bollard():
    clear_scene()
    obsidian = make_pbr_mat("BolObsidian", (0.065, 0.072, 0.088), 0.30, 0.78, "brushed", seed=71)
    brass = make_pbr_mat("BolBrass", (0.86, 0.68, 0.28), 0.20, 0.94, "brushed", seed=72)
    steel = make_pbr_mat("BolSteel", (0.34, 0.38, 0.45), 0.24, 0.88, "brushed", seed=73)
    crimson = make_pbr_mat("BolLaser", (0.94, 0.24, 0.36), 0.16, 0.0, "emissive", emit_rgb=(0.94, 0.24, 0.36), emit_str=2.6)

    add_cyl("BolPlinth", 0.33, 0.10, (0, 0, 0.05), brass, verts=24, bevel_w=0.01)
    add_cyl("BolPlinth2", 0.28, 0.06, (0, 0, 0.13), obsidian, verts=16, bevel_w=0.008)
    add_cone("BolBody", 0.22, 0.16, 1.18, (0, 0, 0.75), obsidian, verts=10, bevel_w=0.008, smooth=False)
    for i in range(6):
        ang = (i / 6.0) * math.pi * 2.0
        add_box(f"BolFin_{i}", (0.032, 0.055, 0.98), (math.cos(ang) * 0.185, math.sin(ang) * 0.185, 0.76), steel, rot=(0, 0, ang), bevel_w=0.004)
    add_torus("BolGlowRing", 0.17, 0.022, (0, 0, 1.32), crimson, maj_seg=24, min_seg=10)
    add_cyl("BolHead", 0.18, 0.18, (0, 0, 1.44), steel, verts=16, bevel_w=0.012)
    add_sphere("BolLens", 0.095, (0, 0, 1.54), crimson, scale=(1.0, 1.0, 0.65), segs=18, rings=10)
    add_rivet_ring("BolRivets", (0, 0, 0.105), 0.295, 6, 0.012, steel)

    save_and_export("biometric_bollard", os.path.join("architecture", "biometric_bollard.glb"), merge_prefix="Bol")


def build_guard_booth():
    clear_scene()
    obsidian = make_pbr_mat("GbObsidian", (0.075, 0.082, 0.095), 0.36, 0.68, "panel_seam", seed=81)
    steel = make_pbr_mat("GbSteel", (0.28, 0.32, 0.38), 0.26, 0.86, "brushed", seed=82)
    brass = make_pbr_mat("GbBrass", (0.86, 0.68, 0.28), 0.22, 0.92, "brushed", seed=83)
    glass = make_pbr_mat("GbGlass", (0.12, 0.24, 0.34), 0.05, 0.52, "glass", alpha_val=0.58, double_sided=True)
    led = make_pbr_mat("GbLed", (1.0, 0.92, 0.72), 0.18, 0.0, "emissive", emit_rgb=(1.0, 0.90, 0.68), emit_str=1.6)

    # Raised concrete/steel base pad
    add_box("GbPlinth", (3.50, 3.70, 0.16), (0, 0, 0.08), steel, bevel_w=0.02)
    # Lower insulated wall shell
    add_box("GbLower", (3.16, 3.36, 1.08), (0, 0, 0.70), obsidian, bevel_w=0.024)
    add_box("GbSill", (3.30, 3.50, 0.08), (0, 0, 1.26), brass, bevel_w=0.01)
    # Corner aluminum mullions + wrap glazing
    for cx in (-1.52, 1.52):
        for cy in (-1.62, 1.62):
            add_box("GbPost", (0.16, 0.16, 1.55), (cx, cy, 2.02), steel, bevel_w=0.012)
    add_box("GbGlassF", (2.92, 0.04, 1.38), (0, -1.62, 1.98), glass, bevel_w=0.0)
    add_box("GbGlassB", (2.92, 0.04, 1.38), (0,  1.62, 1.98), glass, bevel_w=0.0)
    add_box("GbGlassL", (0.04, 3.12, 1.38), (-1.52, 0, 1.98), glass, bevel_w=0.0)
    add_box("GbGlassR", (0.04, 3.12, 1.38), ( 1.52, 0, 1.98), glass, bevel_w=0.0)
    # Mid mullions & interior security desk
    add_box("GbMulF", (0.06, 0.09, 1.40), (-0.52, -1.62, 1.98), steel, bevel_w=0.005)
    add_box("GbMulF2", (0.06, 0.09, 1.40), (0.52, -1.62, 1.98), steel, bevel_w=0.005)
    add_box("GbDesk", (2.60, 0.72, 0.06), (0, -1.16, 1.18), steel, bevel_w=0.008)
    # Cantilevered roof fascia + recessed soffit light + rooftop mini AC unit
    add_box("GbRoof", (4.16, 4.36, 0.28), (0, 0, 2.86), obsidian, bevel_w=0.025)
    add_box("GbRoofTrim", (4.24, 4.44, 0.08), (0, 0, 2.98), brass, bevel_w=0.01)
    add_box("GbSoffitLed", (3.20, 0.14, 0.03), (0, -1.96, 2.71), led, bevel_w=0.0)
    add_box("GbAC", (0.92, 0.68, 0.44), (0.92, 0.85, 3.22), steel, bevel_w=0.016)
    add_cyl("GbACFan", 0.22, 0.08, (0.92, 0.85, 3.44), obsidian, verts=14)
    # Exterior badge keypad
    add_box("GbKeypad", (0.20, 0.08, 0.30), (-1.70, -1.15, 1.24), brass, bevel_w=0.006)

    save_and_export("guard_booth", os.path.join("architecture", "guard_booth.glb"), merge_prefix="Gb")


def build_roof_hvac_unit():
    clear_scene()
    body = make_pbr_mat("HvacBody", (0.34, 0.37, 0.42), 0.50, 0.32, "panel_seam", seed=91)
    louver = make_pbr_mat("HvacLouver", (0.18, 0.20, 0.24), 0.46, 0.58, "louver", seed=92)
    dark = make_pbr_mat("HvacDark", (0.08, 0.09, 0.11), 0.40, 0.72, "smooth_metal", seed=93)
    copper = make_pbr_mat("HvacCopper", (0.76, 0.47, 0.28), 0.24, 0.92, "brushed", seed=94)

    # Vibration isolation skid rails
    for ry in (-0.86, 0.86):
        add_box("HvacRail", (2.82, 0.14, 0.14), (0, ry, 0.07), dark, bevel_w=0.01)
    # Main cabinet
    add_box("HvacMain", (2.68, 1.92, 1.38), (0, 0, 0.83), body, bevel_w=0.032)
    # Recessed louvered intake banks front & back
    for sy in (-0.97, 0.97):
        add_box("HvacLouv", (2.28, 0.04, 0.98), (0, sy, 0.85), louver, bevel_w=0.004)
    # Top twin shroud fan wells with 7-blade pitched fans
    for fx in (-0.66, 0.66):
        add_torus("HvacShroud", 0.48, 0.065, (fx, 0, 1.56), dark, maj_seg=24, min_seg=10)
        add_cyl("HvacHub", 0.11, 0.10, (fx, 0, 1.54), body, verts=14)
        for bi in range(7):
            ang = (bi / 7.0) * math.pi * 2.0
            add_box("HvacBlade", (0.36, 0.12, 0.022), (fx + math.cos(ang) * 0.24, math.sin(ang) * 0.24, 1.54), dark, rot=(0.32, 0, ang), bevel_w=0.002)
        add_torus("HvacGuard", 0.42, 0.012, (fx, 0, 1.62), body, maj_seg=20, min_seg=6)
    # Copper refrigerant manifold loop on side
    add_tube("HvacPipe1", [(1.34, -0.35, 0.55), (1.52, -0.35, 0.55), (1.52, -0.35, 1.15), (1.34, -0.35, 1.15)], 0.038, copper)
    add_tube("HvacPipe2", [(1.34, 0.25, 0.42), (1.56, 0.25, 0.42), (1.56, 0.25, 0.98), (1.34, 0.25, 0.98)], 0.032, copper)
    # Service control box
    add_box("HvacCtrl", (0.12, 0.52, 0.68), (-1.38, -0.25, 0.88), dark, bevel_w=0.012)

    save_and_export("roof_hvac_unit", os.path.join("architecture", "roof_hvac_unit.glb"), merge_prefix="Hvac")


def build_solar_array():
    clear_scene()
    steel = make_pbr_mat("SolSteel", (0.36, 0.40, 0.46), 0.34, 0.85, "brushed", seed=101)
    frame = make_pbr_mat("SolFrame", (0.58, 0.62, 0.68), 0.28, 0.88, "brushed", seed=102)
    pv = make_pbr_mat("SolPV", (0.06, 0.13, 0.26), 0.08, 0.54, "solar", size=256, seed=103, coat=0.65, coat_rough=0.05)

    # A-frame ballast rails
    for x in (-0.64, 0.64):
        add_box("SolFoot", (0.16, 2.38, 0.08), (x, 0, 0.04), steel, bevel_w=0.01)
        add_box("SolPostF", (0.07, 0.07, 0.42), (x, -0.92, 0.25), steel, bevel_w=0.006)
        add_box("SolPostB", (0.07, 0.07, 1.06), (x,  0.92, 0.56), steel, bevel_w=0.006)
        add_box("SolStrut", (0.05, 1.98, 0.06), (x, 0.0, 0.56), steel, rot=(0.34, 0, 0), bevel_w=0.005)
    # Cross brace
    add_box("SolCross", (1.36, 0.05, 0.05), (0, 0.92, 0.72), steel, bevel_w=0.004)
    # 2 side-by-side framed solar panels tilted at 20 degrees
    tilt = 0.34
    add_box("SolFrameAll", (1.68, 2.66, 0.055), (0, 0, 0.64), frame, rot=(tilt, 0, 0), bevel_w=0.012)
    for py in (-0.64, 0.64):
        add_box("SolPanel", (1.56, 1.24, 0.025), (0, py * math.cos(tilt), 0.67 + py * math.sin(tilt)), pv, rot=(tilt, 0, 0), bevel_w=0.002, uv_scale=0.75)

    save_and_export("solar_array", os.path.join("architecture", "solar_array.glb"), merge_prefix="Sol")


def build_roof_comms_spire():
    clear_scene()
    obsidian = make_pbr_mat("SpObs", (0.08, 0.09, 0.11), 0.38, 0.72, "panel_seam", seed=111)
    steel = make_pbr_mat("SpSteel", (0.58, 0.62, 0.68), 0.24, 0.92, "brushed", seed=112)
    brass = make_pbr_mat("SpBrass", (0.86, 0.68, 0.28), 0.22, 0.92, "brushed", seed=113)
    beacon = make_pbr_mat("SpBeacon", (1.0, 0.20, 0.28), 0.15, 0.0, "emissive", emit_rgb=(1.0, 0.18, 0.26), emit_str=3.0)

    add_cyl("SpBase", 1.15, 0.55, (0, 0, 0.275), obsidian, verts=12, bevel_w=0.02)
    add_box("SpCab", (0.82, 0.64, 1.28), (0.58, 0.0, 1.12), obsidian, bevel_w=0.018)
    # Tapered mast sections with bolted collar flanges
    add_cone("SpMast1", 0.34, 0.22, 5.2, (0, 0, 3.15), steel, verts=14)
    add_cone("SpMast2", 0.20, 0.11, 5.8, (0, 0, 8.65), steel, verts=14)
    add_cone("SpMast3", 0.10, 0.04, 5.6, (0, 0, 14.35), steel, verts=12)
    for hz, hr in [(5.75, 0.29), (11.55, 0.17)]:
        add_cyl("SpCollar", hr, 0.12, (0, 0, hz), brass, verts=12)
    # 3 sector panel antennas arranged radially at z=6.2
    for i in range(3):
        a = (i / 3.0) * math.pi * 2.0
        add_box("SpArm", (0.68, 0.06, 0.06), (math.cos(a) * 0.48, math.sin(a) * 0.48, 6.2), steel, rot=(0, 0, a), bevel_w=0.005)
        add_box("SpPanel", (0.12, 0.36, 1.55), (math.cos(a) * 0.86, math.sin(a) * 0.86, 6.2), obsidian, rot=(0, 0, a), bevel_w=0.012)
    # Parabolic microwave dish at z=4.6
    dish = add_cone("SpDish", 0.68, 0.10, 0.26, (-0.72, -0.22, 4.6), steel, rot=(0, math.pi / 2 + 0.12, 0.3), verts=22)
    add_sphere("SpFeed", 0.06, (-0.98, -0.30, 4.64), brass, segs=10, rings=8)
    # Aviation obstruction beacon
    add_torus("SpCage", 0.24, 0.02, (0, 0, 17.32), brass, maj_seg=16, min_seg=6)
    add_sphere("SpTip", 0.20, (0, 0, 17.34), beacon, segs=12, rings=8)

    save_and_export("roof_comms_spire", os.path.join("architecture", "roof_comms_spire.glb"), merge_prefix="Sp")


def build_campus_tree():
    """Realistic organic multi-branch architectural tree with alpha-cutout leaf cluster cards (ZERO lollipop spheres!)."""
    clear_scene()
    bark = make_pbr_mat("TreeBark", (0.24, 0.17, 0.12), 0.90, 0.0, "bark", size=256, seed=121)
    leaf_d = make_pbr_mat("TreeLeafDark", (0.22, 0.39, 0.21), 0.62, 0.0, "leaf_cluster", size=256, seed=122, double_sided=True)
    leaf_l = make_pbr_mat("TreeLeafLight", (0.34, 0.54, 0.28), 0.58, 0.0, "leaf_cluster", size=256, seed=123, double_sided=True)

    rng = random.Random(42)
    # Tapered trunk with root flare
    sections = []
    for k in range(8):
        t = k / 7.0
        z = t * 3.15
        r = 0.28 * (1.0 - t * 0.58) + (0.09 if k == 0 else 0.0)
        ox = math.sin(t * 2.1) * 0.12
        oy = math.cos(t * 1.6) * 0.08
        ring = []
        for s in range(9):
            a = (s / 9.0) * math.pi * 2.0
            flare = 1.0 + (0.26 * abs(math.cos(a * 2.0)) if k == 0 else 0.0)
            ring.append((ox + math.cos(a) * r * flare, oy + math.sin(a) * r * flare, z))
        sections.append(ring)
    add_loft("TreeTrunk", sections, bark, cap_ends=True, smooth=True, uv_scale=0.9)

    branch_tips = []
    # 5 primary forked boughs + secondary twigs
    for i in range(5):
        a = (i / 5.0) * math.pi * 2.0 + rng.uniform(-0.22, 0.22)
        z0 = rng.uniform(2.05, 2.75)
        r_mid = rng.uniform(0.95, 1.35)
        r_end = rng.uniform(1.65, 2.35)
        z_mid = z0 + rng.uniform(0.95, 1.45)
        z_end = z_mid + rng.uniform(0.75, 1.35)
        p0 = (0.08 * math.cos(a), 0.08 * math.sin(a), z0)
        p1 = (math.cos(a) * r_mid, math.sin(a) * r_mid, z_mid)
        p2 = (math.cos(a) * r_end, math.sin(a) * r_end, z_end)
        add_tube(f"TreeBranch_{i}", [p0, p1, p2], 0.085, bark, bevel_res=3)
        branch_tips.append(p1)
        branch_tips.append(p2)
        for sub in (-0.52, 0.52):
            sa = a + sub + rng.uniform(-0.15, 0.15)
            sp = (p1[0] + math.cos(sa) * 0.92, p1[1] + math.sin(sa) * 0.92, p1[2] + rng.uniform(0.55, 1.1))
            add_tube(f"TreeTwig_{i}_{sub}", [p1, sp], 0.042, bark, bevel_res=2)
            branch_tips.append(sp)
    # Central crown tip tucked seamlessly inside trunk top
    add_tube("TreeLeader", [(0.06, 0.03, 2.35), (0.04, 0.02, 3.3), (0.0, 0.0, 4.45), (-0.1, 0.12, 5.45)], 0.095, bark, bevel_res=3)
    branch_tips.extend([(0.0, 0.0, 4.65), (-0.1, 0.12, 5.45), (0.35, -0.35, 5.1)])

    # Build crossed curved foliage leaf-card clusters around every branch tip
    bm_d = bmesh.new()
    bm_l = bmesh.new()
    uv_d = bm_d.loops.layers.uv.new("UVMap")
    uv_l = bm_l.loops.layers.uv.new("UVMap")

    def add_leaf_card(bm, uv_l_layer, center, size, rx, ry, rz):
        rot = Euler((rx, ry, rz), "XYZ").to_matrix()
        hs = size * 0.5
        # Slightly arched 2x2 quad grid for lush volumetric leaf cluster
        pts = [(-hs, -hs, -hs * 0.12), (hs, -hs, -hs * 0.12), (hs, hs, -hs * 0.12), (-hs, hs, -hs * 0.12),
               (0, -hs, hs * 0.16), (0, hs, hs * 0.16)]
        vs = [bm.verts.new(Vector(center) + rot @ Vector(p)) for p in pts]
        quads = [
            ((vs[0], vs[4], vs[5], vs[3]), ((0, 0), (0.5, 0), (0.5, 1), (0, 1))),
            ((vs[4], vs[1], vs[2], vs[5]), ((0.5, 0), (1, 0), (1, 1), (0.5, 1))),
        ]
        for qvs, quvs in quads:
            f = bm.faces.new(qvs)
            f.smooth = True
            for lp, uv in zip(f.loops, quvs):
                lp[uv_l_layer].uv = uv

    for tip in branch_tips:
        for c in range(5):
            bm_cur, uv_cur = (bm_d, uv_d) if (c % 2 == 0) else (bm_l, uv_l)
            off = (rng.uniform(-0.62, 0.62), rng.uniform(-0.62, 0.62), rng.uniform(-0.28, 0.56))
            center = (tip[0] + off[0], tip[1] + off[1], tip[2] + off[2])
            sz = rng.uniform(1.18, 1.82)
            add_leaf_card(bm_cur, uv_cur, center, sz, rng.uniform(-0.9, 0.9), rng.uniform(-0.9, 0.9), rng.uniform(0, 6.28))

    for nm, bm, mat in [("TreeLeavesDark", bm_d, leaf_d), ("TreeLeavesLight", bm_l, leaf_l)]:
        m = bpy.data.meshes.new(nm)
        bm.to_mesh(m)
        bm.free()
        o = bpy.data.objects.new(nm, m)
        bpy.context.collection.objects.link(o)
        o.data.materials.append(mat)

    save_and_export("campus_tree", os.path.join("exterior", "campus_tree.glb"), merge_prefix="Tree")


def build_plaza_bench():
    clear_scene()
    walnut = make_pbr_mat("BenchWalnut", (0.34, 0.20, 0.12), 0.34, 0.0, "walnut", seed=131)
    iron = make_pbr_mat("BenchIron", (0.09, 0.10, 0.12), 0.38, 0.82, "brushed", seed=132)
    brass = make_pbr_mat("BenchBrass", (0.86, 0.68, 0.28), 0.22, 0.92, "brushed", seed=133)

    # Slatted seat + subtly angled ergonomic backrest
    for i in range(5):
        sy = -0.22 + i * 0.11
        add_box(f"BnSlat_{i}", (2.28, 0.088, 0.042), (0, sy, 0.46), walnut, bevel_w=0.008)
    for i in range(3):
        t = i / 2.0
        add_box(f"BnBack_{i}", (2.28, 0.042, 0.092), (0, -0.32 - t * 0.07, 0.62 + t * 0.24), walnut, rot=(-0.22, 0, 0), bevel_w=0.008)
    # 3 sculpted cast-iron leg frames + brass bolt caps
    for lx in (-0.92, 0.0, 0.92):
        add_box("BnLegF", (0.08, 0.08, 0.46), (lx, 0.22, 0.23), iron, rot=(0.12, 0, 0), bevel_w=0.01)
        add_box("BnLegB", (0.08, 0.08, 0.92), (lx, -0.28, 0.46), iron, rot=(-0.18, 0, 0), bevel_w=0.01)
        add_box("BnSeatRail", (0.08, 0.56, 0.06), (lx, 0.0, 0.42), iron, bevel_w=0.008)
        add_box("BnFoot", (0.14, 0.64, 0.03), (lx, -0.02, 0.015), iron, bevel_w=0.006)
        if abs(lx) > 0.5:
            add_box("BnArm", (0.07, 0.52, 0.045), (lx, 0.0, 0.64), iron, bevel_w=0.008)
            add_box("BnArmPost", (0.055, 0.055, 0.22), (lx, 0.21, 0.54), iron, bevel_w=0.006)
        add_cyl("BnBolt", 0.016, 0.018, (lx, 0.16, 0.485), brass, verts=6, smooth=False)

    save_and_export("plaza_bench", os.path.join("exterior", "plaza_bench.glb"), merge_prefix="Bn")


def build_plaza_planter():
    clear_scene()
    stone = make_pbr_mat("PlanterStone", (0.76, 0.74, 0.70), 0.72, 0.0, "concrete", seed=141)
    brass = make_pbr_mat("PlanterBrass", (0.86, 0.68, 0.28), 0.22, 0.92, "brushed", seed=142)
    soil = make_pbr_mat("PlanterSoil", (0.14, 0.10, 0.07), 0.95, 0.0, "solid")
    leaf = make_pbr_mat("PlanterLeaf", (0.28, 0.48, 0.24), 0.60, 0.0, "leaf_cluster", size=256, seed=143, double_sided=True)

    add_cyl("PlBase", 0.86, 0.10, (0, 0, 0.05), stone, verts=24, bevel_w=0.012)
    add_cone("PlPot", 0.82, 0.98, 0.72, (0, 0, 0.46), stone, verts=24, bevel_w=0.025)
    add_torus("PlBand", 0.96, 0.026, (0, 0, 0.76), brass, maj_seg=28, min_seg=10)
    add_cyl("PlSoil", 0.88, 0.08, (0, 0, 0.78), soil, verts=20, bevel_w=0.0)
    # Layered arched ornamental grass & foliage cluster cards (zero blobs!)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    rng = random.Random(19)
    for i in range(12):
        ang = (i / 12.0) * math.pi * 2.0
        rad = rng.uniform(0.10, 0.44)
        cx, cy, cz = math.cos(ang) * rad, math.sin(ang) * rad, 1.08 + rng.uniform(-0.08, 0.22)
        rot = Euler((rng.uniform(-0.7, 0.7), rng.uniform(-0.7, 0.7), ang), "XYZ").to_matrix()
        hs = rng.uniform(0.42, 0.64)
        vs = [bm.verts.new(Vector((cx, cy, cz)) + rot @ Vector(p)) for p in [(-hs, -hs, 0), (hs, -hs, 0), (hs, hs, 0), (-hs, hs, 0)]]
        f = bm.faces.new(vs)
        for lp, uv in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            lp[uv_l].uv = uv
    m = bpy.data.meshes.new("PlShrubCards")
    bm.to_mesh(m)
    bm.free()
    o = bpy.data.objects.new("PlShrubCards", m)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(leaf)

    save_and_export("plaza_planter", os.path.join("exterior", "plaza_planter.glb"), merge_prefix="Pl")


def build_streetlamp():
    clear_scene()
    pole_m = make_pbr_mat("LampPole", (0.085, 0.095, 0.115), 0.34, 0.84, "brushed", seed=151)
    brass = make_pbr_mat("LampBrass", (0.86, 0.68, 0.28), 0.24, 0.92, "brushed", seed=152)
    diff = make_pbr_mat("LampDiff", (1.0, 0.94, 0.80), 0.12, 0.0, "emissive", emit_rgb=(1.0, 0.92, 0.76), emit_str=3.0)

    add_cyl("LpBase", 0.28, 0.10, (0, 0, 0.05), pole_m, verts=12, bevel_w=0.012)
    add_cyl("LpPlinth", 0.18, 0.82, (0, 0, 0.50), pole_m, verts=12, bevel_w=0.015)
    add_torus("LpRing", 0.16, 0.022, (0, 0, 0.92), brass, maj_seg=18, min_seg=8)
    # Tapered mast + gracefully curved cantilever arm extending along +X
    add_cone("LpMast", 0.11, 0.065, 4.9, (0, 0, 3.35), pole_m, verts=14)
    add_tube("LpArm", [
        (0.0, 0, 5.45), (0.08, 0, 5.88), (0.36, 0, 6.18), (0.88, 0, 6.26), (1.72, 0, 6.22),
    ], 0.055, pole_m, bevel_res=5)
    # Die-cast LED luminaire head
    add_box("LpHead", (0.86, 0.32, 0.11), (1.92, 0, 6.18), pole_m, bevel_w=0.02)
    add_box("LpLens", (0.72, 0.24, 0.03), (1.92, 0, 6.12), diff, bevel_w=0.0)

    save_and_export("streetlamp", os.path.join("exterior", "streetlamp.glb"), merge_prefix="Lp")


def build_skyline_tower(variant="a"):
    clear_scene()
    glass_col = (0.14, 0.24, 0.36) if variant == "a" else (0.18, 0.24, 0.30)
    facade = make_pbr_mat(f"SkyGlass_{variant}", glass_col, 0.14, 0.82, "skyscraper", size=512, seed=161 if variant == "a" else 171)
    stone = make_pbr_mat(f"SkyStone_{variant}", (0.34, 0.37, 0.42), 0.62, 0.14, "concrete", seed=162)
    trim = make_pbr_mat(f"SkyTrim_{variant}", (0.64, 0.68, 0.74), 0.32, 0.74, "brushed", seed=163)
    beacon = make_pbr_mat(f"SkyBcn_{variant}", (1.0, 0.22, 0.26), 0.15, 0.0, "emissive", emit_rgb=(1.0, 0.2, 0.24), emit_str=2.4)

    # Normalized unit tower height ~ 1.0 scaled cleanly in building.js!
    if variant == "a":
        add_box("SkPodium", (1.06, 0.96, 0.10), (0, 0, 0.05), stone, bevel_w=0.01)
        add_box("SkMain", (0.94, 0.88, 0.68), (0, 0, 0.44), facade, bevel_w=0.008, uv_scale=1.1)
        for cx in (-0.47, 0.47):
            for cy in (-0.44, 0.44):
                add_box("SkFin", (0.06, 0.06, 0.70), (cx, cy, 0.44), trim, bevel_w=0.004)
        add_box("SkLedge1", (1.00, 0.94, 0.024), (0, 0, 0.78), trim, bevel_w=0.004)
        add_box("SkSet1", (0.70, 0.66, 0.16), (0, 0, 0.87), facade, bevel_w=0.006, uv_scale=1.2)
        add_box("SkCrown", (0.46, 0.44, 0.07), (0, 0, 0.985), stone, bevel_w=0.006)
        add_cyl("SkSpire", 0.018, 0.18, (0, 0, 1.11), trim, verts=8)
        add_sphere("SkTip", 0.026, (0, 0, 1.20), beacon, segs=8, rings=6)
    else:
        add_box("SkPodium", (1.06, 0.92, 0.10), (0, 0, 0.05), stone, bevel_w=0.01)
        add_box("SkLower", (0.96, 0.84, 0.52), (0, 0, 0.36), facade, bevel_w=0.008, uv_scale=1.1)
        add_box("SkMech", (0.98, 0.86, 0.045), (0, 0, 0.64), trim, bevel_w=0.004)
        add_box("SkUpper", (0.80, 0.70, 0.28), (0, 0, 0.80), facade, bevel_w=0.008, uv_scale=1.1)
        add_box("SkSlant", (0.84, 0.74, 0.045), (0, 0, 0.955), trim, bevel_w=0.005)
        add_box("SkPent", (0.48, 0.40, 0.09), (0, 0.0, 1.01), stone, bevel_w=0.006)

    save_and_export(f"skyline_tower_{variant}", os.path.join("exterior", f"skyline_tower_{variant}.glb"), merge_prefix=f"Sky{variant.upper()}")


def run_all():
    print("=== BUILDING ARCHITECTURE, INTERACTIVE & EXTERIOR ASSETS ===")
    build_roof_jali()
    build_hatch_frame()
    build_rassi_segment()
    build_elevator_portal()
    build_security_portal()
    build_biometric_bollard()
    build_guard_booth()
    build_roof_hvac_unit()
    build_solar_array()
    build_roof_comms_spire()
    build_campus_tree()
    build_plaza_bench()
    build_plaza_planter()
    build_streetlamp()
    build_skyline_tower("a")
    build_skyline_tower("b")
    print("=== ARCHITECTURE & EXTERIOR BATCH COMPLETE ===")


if __name__ == "__main__":
    run_all()
