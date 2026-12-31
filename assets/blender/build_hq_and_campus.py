"""
BLACKVAULT — AAA Round HQ Exterior Shell, Campus Plaza & Architectural Doorways (Blender 5.3.1)
Uses REAL scanned 1K CC0 Poly Haven PBR texture sets (assets/cc0/textures/):
  - concrete_floor_02 (rooftop coping, architectural concrete slabs, curbs)
  - precast_stone_paving (circular granite promenade & plaza pavers)
  - metal_plate_02 (anodized dark-titanium spandrels, canopy soffit, mullions)
  - slate_floor_02 (reflecting pool basin & dark honed architectural plinths)
  - asphalt_02 (boulevard apron texture reference)

Coordinate mapping (export_yup=True -> Three.js Y-up):
  - Blender (x, y, z) == BlackVault (x, z, y)
  - Blender +Y = BlackVault +Z (North), Blender -Y = BlackVault -Z (South entrance/breach)
  - Exact constants matched to frontend/src/heist/constants.js:
      OUTER_R=25.0, SHELL_R=25.6, CORE_R=4.6, FLOOR_H=5.4, TOTAL_STORIES=5, ROOF_Y=27.0
"""

import math
import os
import sys
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

sys.path.insert(0, os.path.dirname(__file__))
from bv_pbr import clear_scene, add_box, add_cyl, add_torus, add_sphere, add_tube, finish_obj, make_pbr_mat, save_and_export

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PH_TEX = os.path.join(ROOT, "assets", "cc0", "textures")

OUTER_R = 25.0
SHELL_R = 25.6
CORE_R = 4.6
FLOOR_H = 5.4
TOTAL_STORIES = 5
ROOF_Y = TOTAL_STORIES * FLOOR_H  # 27.0
ROOF_DECK_TOP = ROOF_Y + 1.39     # 28.39


def _load_ph_img(tex_id, channel, max_size=512, non_color=False):
    path = os.path.join(PH_TEX, tex_id, f"{tex_id}_{channel}_1k.jpg")
    if not os.path.exists(path):
        return None
    img = bpy.data.images.load(path, check_existing=True)
    if max(img.size[0], img.size[1]) > max_size:
        sc = max_size / float(max(img.size[0], img.size[1]))
        img.scale(max(32, int(img.size[0] * sc)), max(32, int(img.size[1] * sc)))
    img.colorspace_settings.name = "Non-Color" if non_color else "sRGB"
    try:
        img.pack()
    except Exception:
        pass
    return img


def make_ph_mat(name, tex_id, tint=(1.0, 1.0, 1.0), rough_mul=1.0, metal_add=0.0, uv_scale=4.0, normal_str=0.8, max_size=512):
    """Builds a Principled BSDF wired directly to real scanned Poly Haven Diffuse + nor_gl + arm textures!"""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])

    img_d = _load_ph_img(tex_id, "Diffuse", max_size=max_size, non_color=False)
    if img_d:
        td = nt.nodes.new("ShaderNodeTexImage")
        td.image = img_d
        nt.links.new(mp.outputs["Vector"], td.inputs["Vector"])
        if tint != (1.0, 1.0, 1.0):
            mx = nt.nodes.new("ShaderNodeMix")
            mx.data_type = "RGBA"
            mx.blend_type = "MULTIPLY"
            mx.inputs["Factor"].default_value = 1.0
            mx.inputs["B"].default_value = (*tint, 1.0)
            nt.links.new(td.outputs["Color"], mx.inputs["A"])
            nt.links.new(mx.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(td.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*tint, 1.0)

    img_arm = _load_ph_img(tex_id, "arm", max_size=max_size, non_color=True)
    if img_arm:
        ta = nt.nodes.new("ShaderNodeTexImage")
        ta.image = img_arm
        nt.links.new(mp.outputs["Vector"], ta.inputs["Vector"])
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(ta.outputs["Color"], sep.inputs["Color"])
        # Roughness (G channel)
        rm = nt.nodes.new("ShaderNodeMath")
        rm.operation = "MULTIPLY"
        rm.use_clamp = True
        rm.inputs[1].default_value = rough_mul
        nt.links.new(sep.outputs["Green"], rm.inputs[0])
        nt.links.new(rm.outputs["Value"], bsdf.inputs["Roughness"])
        # Metallic (B channel + subtle offset)
        if metal_add > 0.01:
            mm = nt.nodes.new("ShaderNodeMath")
            mm.operation = "ADD"
            mm.use_clamp = True
            mm.inputs[1].default_value = metal_add
            nt.links.new(sep.outputs["Blue"], mm.inputs[0])
            nt.links.new(mm.outputs["Value"], bsdf.inputs["Metallic"])
        else:
            nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    img_n = _load_ph_img(tex_id, "nor_gl", max_size=max_size, non_color=True)
    if img_n:
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img_n
        nt.links.new(mp.outputs["Vector"], tn.inputs["Vector"])
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_str
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])

    return m


def _add_ring_arc(name, r_in, r_out, z0, z1, a0, a1, segs, mat):
    """Creates a solid closed cylindrical wall/spandrel/parapet arc with crisp box-projected UVs."""
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")
    ring_verts = []
    for i in range(segs + 1):
        t = i / float(segs)
        a = a0 + (a1 - a0) * t
        ca, sa = math.cos(a), math.sin(a)
        v_in_b = bm.verts.new((ca * r_in, sa * r_in, z0))
        v_out_b = bm.verts.new((ca * r_out, sa * r_out, z0))
        v_out_t = bm.verts.new((ca * r_out, sa * r_out, z1))
        v_in_t = bm.verts.new((ca * r_in, sa * r_in, z1))
        ring_verts.append((v_in_b, v_out_b, v_out_t, v_in_t, t * (a1 - a0) * r_out))

    h = max(0.01, z1 - z0)
    for i in range(segs):
        a = ring_verts[i]
        b = ring_verts[i + 1]
        u0, u1 = a[4] * 0.25, b[4] * 0.25
        v1 = h * 0.25
        for quad, uvs in [
            ((a[1], b[1], b[2], a[2]), ((u0, 0), (u1, 0), (u1, v1), (u0, v1))),       # outer wall
            ((b[0], a[0], a[3], b[3]), ((u1, 0), (u0, 0), (u0, v1), (u1, v1))),       # inner wall
            ((a[2], b[2], b[3], a[3]), ((u0, 0), (u1, 0), (u1, 0.25), (u0, 0.25))),   # top cap
            ((a[0], b[0], b[1], a[1]), ((u0, 0), (u1, 0), (u1, 0.25), (u0, 0.25))),   # bottom soffit
        ]:
            f = bm.faces.new(quad)
            f.smooth = (quad[0] in (a[1], a[0]))
            for lp, uv in zip(f.loops, uvs):
                lp[uv_l].uv = uv
    # End caps if partial arc
    if abs((a1 - a0) - math.pi * 2.0) > 0.01:
        bm.faces.new((ring_verts[0][0], ring_verts[0][1], ring_verts[0][2], ring_verts[0][3]))
        bm.faces.new((ring_verts[-1][3], ring_verts[-1][2], ring_verts[-1][1], ring_verts[-1][0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    obj = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def build_hq_exterior_shell():
    """Monumental Round HQ structural shell — spandrels, bronze cornices, tapered fins, portico canopy, parapet & pavilion!"""
    clear_scene()
    m_titanium = make_ph_mat("HqTitanium", "metal_plate_02", tint=(0.24, 0.27, 0.32), rough_mul=0.58, metal_add=0.68, uv_scale=2.4, normal_str=0.35, max_size=512)
    m_concrete = make_ph_mat("HqConcrete", "concrete_floor_02", tint=(0.82, 0.79, 0.74), rough_mul=0.88, metal_add=0.0, uv_scale=2.8, normal_str=0.45, max_size=512)
    m_slate    = make_ph_mat("HqSlate", "slate_floor_02", tint=(0.30, 0.33, 0.38), rough_mul=0.72, metal_add=0.08, uv_scale=3.0, normal_str=0.42, max_size=512)
    m_brass    = make_pbr_mat("HqBrass", (0.86, 0.68, 0.30), 0.22, 0.94, "brushed", size=256, seed=701)
    m_steel    = make_pbr_mat("HqSteel", (0.48, 0.53, 0.60), 0.26, 0.90, "brushed", size=256, seed=702)
    m_glass    = make_pbr_mat("HqPavGlass", (0.14, 0.26, 0.36), 0.05, 0.62, "glass", alpha_val=0.42, double_sided=True)
    m_led_w    = make_pbr_mat("HqLedWarm", (1.0, 0.94, 0.80), 0.14, 0.0, "emissive", emit_rgb=(1.0, 0.92, 0.74), emit_str=2.2)

    # 1. Stepped architectural spandrel drums + recessed bronze drip ledges (Floors 0..5)
    for f in range(TOTAL_STORIES + 1):
        fy = f * FLOOR_H
        if f == TOTAL_STORIES:
            # Crown deep fascia drum + overhanging cornice
            _add_ring_arc(f"HqSpand_{f}", OUTER_R - 0.1, SHELL_R + 0.82, fy - 0.12, fy + 1.40, 0, math.pi * 2.0, 64, m_titanium)
            _add_ring_arc(f"HqCrownCap_{f}", SHELL_R - 0.1, SHELL_R + 1.05, fy + 1.32, fy + 1.48, 0, math.pi * 2.0, 64, m_brass)
            _add_ring_arc(f"HqCorniceBot_{f}", SHELL_R + 0.15, SHELL_R + 0.98, fy - 0.22, fy - 0.06, 0, math.pi * 2.0, 64, m_brass)
        elif f == 0:
            # Ground plinth base collar with South lobby entrance gap (±4.8m!)
            gap = 0.205
            _add_ring_arc("HqPlinth", SHELL_R - 0.20, SHELL_R + 0.64, -0.05, 0.56, -math.pi * 0.5 + gap, math.pi * 1.5 - gap, 60, m_slate)
            _add_ring_arc("HqBaseBrass", SHELL_R + 0.56, SHELL_R + 0.68, 0.06, 0.18, -math.pi * 0.5 + gap, math.pi * 1.5 - gap, 60, m_brass)
        else:
            # Mid-story beveled anodized spandrel + upper/lower bronze drip trims
            _add_ring_arc(f"HqSpand_{f}", SHELL_R - 0.12, SHELL_R + 0.52, fy - 0.78, fy + 0.04, 0, math.pi * 2.0, 64, m_titanium)
            _add_ring_arc(f"HqDripT_{f}", SHELL_R + 0.48, SHELL_R + 0.60, fy - 0.10, fy + 0.04, 0, math.pi * 2.0, 64, m_brass)
            _add_ring_arc(f"HqDripB_{f}", SHELL_R + 0.34, SHELL_R + 0.52, fy - 0.80, fy - 0.72, 0, math.pi * 2.0, 64, m_steel)

    # 2. Sculptural chamfered vertical curtain-wall fins (24 radial, skip South breach fin!)
    for i in range(24):
        a = (i / 24.0) * math.pi * 2.0
        fx = math.cos(a) * (SHELL_R + 0.48)
        fy = math.sin(a) * (SHELL_R + 0.48)
        if fy < -SHELL_R + 1.4 and abs(fx) < 1.8:
            continue
        is_ent = (fy < -SHELL_R + 4.2 and abs(fx) < 7.2)
        z0 = FLOOR_H if is_ent else 0.0
        z1 = ROOF_Y if is_ent else ROOF_Y + 1.28
        mat_f = m_brass if (i % 4 == 0) else m_titanium
        add_box(f"HqFin_{i}", (0.28, 0.96, z1 - z0), (fx, fy, (z0 + z1) * 0.5), mat_f, rot=(0, 0, a - math.pi * 0.5), bevel_w=0.03)
        # Subtle recessed outer steel reveal rib
        if i % 2 == 0:
            add_box(f"HqFinRib_{i}", (0.08, 0.22, z1 - z0), (math.cos(a) * (SHELL_R + 0.98), math.sin(a) * (SHELL_R + 0.98), (z0 + z1) * 0.5), m_brass, rot=(0, 0, a - math.pi * 0.5), bevel_w=0.01)

    # 3. Cantilevered Rooftop Sky-Deck Walk Rim, Concrete Parapet Coping & Guardrail (CLEAN South Breach Gap!)
    gap_r = 0.205 # ±5.2m wide breach cutout centered at -Y (BlackVault -Z)
    _add_ring_arc("HqSkyWalk", SHELL_R + 0.45, SHELL_R + 1.78, ROOF_Y - 0.36, ROOF_Y + 0.06, 0, math.pi * 2.0, 64, m_titanium)
    _add_ring_arc("HqParapet", SHELL_R + 0.36, SHELL_R + 0.92, ROOF_Y + 1.38, ROOF_Y + 1.72, -math.pi * 0.5 + gap_r, math.pi * 1.5 - gap_r, 56, m_concrete)
    _add_ring_arc("HqParapetCap", SHELL_R + 0.30, SHELL_R + 0.98, ROOF_Y + 1.70, ROOF_Y + 1.82, -math.pi * 0.5 + gap_r, math.pi * 1.5 - gap_r, 56, m_brass)
    _add_ring_arc("HqRailTop", SHELL_R + 1.62, SHELL_R + 1.72, ROOF_Y + 1.12, ROOF_Y + 1.20, -math.pi * 0.5 + gap_r, math.pi * 1.5 - gap_r, 56, m_brass)
    _add_ring_arc("HqRailMid", SHELL_R + 1.64, SHELL_R + 1.70, ROOF_Y + 0.62, ROOF_Y + 0.68, -math.pi * 0.5 + gap_r, math.pi * 1.5 - gap_r, 56, m_steel)
    for i in range(36):
        a = (i / 36.0) * math.pi * 2.0
        px, py = math.cos(a) * (SHELL_R + 1.67), math.sin(a) * (SHELL_R + 1.67)
        if py < -SHELL_R + 2.5 and abs(px) < 5.6:
            continue
        add_box(f"HqRailPost_{i}", (0.08, 0.08, 1.16), (px, py, ROOF_Y + 0.62), m_titanium, rot=(0, 0, a), bevel_w=0.01)

    # Helipad beveled curb apron flush on roof deck (inner radius 9.2m)
    _add_ring_arc("HqHeliCurb", 9.22, 9.76, ROOF_DECK_TOP - 0.02, ROOF_DECK_TOP + 0.14, 0, math.pi * 2.0, 48, m_concrete)

    # 4. Monumental Cantilevered South Entrance Portico Canopy (at -Y == BlackVault -Z)
    cy = -SHELL_R - 4.0  # -29.6
    add_box("EntSlab", (18.2, 9.6, 0.68), (0, cy, 5.20), m_titanium, bevel_w=0.08)
    add_box("EntFascia", (18.4, 9.8, 0.18), (0, cy, 5.56), m_brass, bevel_w=0.025)
    add_box("EntSoffitRecess", (16.4, 7.8, 0.10), (0, cy, 4.86), m_slate, bevel_w=0.02)
    # Recessed linear soffit warm light troughs
    for ly in (-32.4, -30.2, -28.0):
        add_box(f"EntLed_{ly}", (13.8, 0.22, 0.06), (0, ly, 4.81), m_led_w, bevel_w=0.0)
    # 4 Fluted Architectural Columns with plinth bases & brass capitals
    for cx in (-7.8, -5.0, 5.0, 7.8):
        col_m = m_brass if abs(cx) > 6 else m_titanium
        add_cyl(f"EntPlinth_{cx}", 0.44, 0.36, (cx, -SHELL_R - 7.4, 0.18), m_slate, verts=16, bevel_w=0.03)
        add_cyl(f"EntCol_{cx}", 0.29, 4.46, (cx, -SHELL_R - 7.4, 2.55), col_m, verts=18)
        add_cyl(f"EntCap_{cx}", 0.42, 0.18, (cx, -SHELL_R - 7.4, 4.82), m_brass, verts=16, bevel_w=0.02)
    # Steel mounting stanchions for backlit BLACKVAULT sign
    for bx in (-4.2, 4.2):
        add_box(f"EntBrk_{bx}", (0.28, 0.28, 0.90), (bx, -SHELL_R - 8.40, 5.88), m_steel, bevel_w=0.02)

    # 5. North Rooftop Stairwell Bulkhead Pavilion with Glazed Vestibule & Steel Door + Panic Handle
    add_box("PavPlinth", (12.4, 5.2, 0.18), (0, 16.0, ROOF_DECK_TOP + 0.09), m_concrete, bevel_w=0.02)
    add_box("PavRoof", (12.8, 5.6, 0.30), (0, 16.0, ROOF_Y + 3.92), m_titanium, bevel_w=0.04)
    add_box("PavRoofTrim", (13.0, 5.8, 0.09), (0, 16.0, ROOF_Y + 4.08), m_brass, bevel_w=0.015)
    add_box("PavGlassF", (11.2, 0.08, 2.40), (0, 13.85, ROOF_Y + 2.68), m_glass, bevel_w=0.0)
    add_box("PavGlassB", (11.2, 0.08, 2.40), (0, 18.15, ROOF_Y + 2.68), m_glass, bevel_w=0.0)
    for sx in (-5.65, -2.0, 2.0, 5.65):
        add_box(f"PavPostF_{sx}", (0.20, 0.22, 2.52), (sx, 13.85, ROOF_Y + 2.68), m_titanium, bevel_w=0.015)
        add_box(f"PavPostB_{sx}", (0.20, 0.22, 2.52), (sx, 18.15, ROOF_Y + 2.68), m_titanium, bevel_w=0.015)
    for sx in (-5.65, 5.65):
        add_box(f"PavSide_{sx}", (0.18, 4.30, 2.52), (sx, 16.0, ROOF_Y + 2.68), m_titanium, bevel_w=0.02)
    # Framed Steel Roof Access Door + Brass Panic Bar
    add_box("PavDoorFrame", (1.84, 0.26, 2.22), (0, 13.80, ROOF_Y + 2.56), m_steel, bevel_w=0.015)
    add_box("PavDoorLeaf", (1.58, 0.12, 2.12), (0, 13.78, ROOF_Y + 2.52), m_titanium, bevel_w=0.012)
    add_box("PavPanicBar", (1.06, 0.08, 0.06), (0, 13.68, ROOF_Y + 2.48), m_brass, bevel_w=0.008)

    # 6. Exterior Glass Elevator Shaft Guide Rails (East side +X)
    add_box("LiftShaftBack", (0.28, 2.38, ROOF_Y + 1.2), (SHELL_R + 0.96, 0.0, ROOF_Y * 0.5 + 0.4), m_titanium, bevel_w=0.03)
    for ly in (-1.18, 1.18):
        add_box(f"LiftRail_{ly}", (0.24, 0.18, ROOF_Y + 1.3), (SHELL_R + 1.12, ly, ROOF_Y * 0.5 + 0.45), m_brass, bevel_w=0.02)

    save_and_export("hq_exterior_shell", os.path.join("architecture", "hq_exterior_shell.glb"), merge_prefix="HqShell")


def build_campus_plaza():
    """Stepped granite circular plaza, brass inlays, beveled pool basins, organic curved boxwood hedges & granite curbs!"""
    clear_scene()
    m_pave   = make_ph_mat("CzPave", "precast_stone_paving", tint=(0.84, 0.82, 0.78), rough_mul=0.88, metal_add=0.0, uv_scale=8.0, normal_str=0.55, max_size=512)
    m_slate  = make_ph_mat("CzSlate", "slate_floor_02", tint=(0.30, 0.34, 0.40), rough_mul=0.68, metal_add=0.06, uv_scale=10.0, normal_str=0.45, max_size=512)
    m_conc   = make_ph_mat("CzConc", "concrete_floor_02", tint=(0.82, 0.80, 0.76), rough_mul=0.90, metal_add=0.0, uv_scale=6.0, normal_str=0.40, max_size=512)
    m_brass  = make_pbr_mat("CzBrass", (0.86, 0.68, 0.28), 0.22, 0.94, "brushed", size=256, seed=711)
    m_hedge  = make_ph_mat("CzHedge", "leafy_grass", tint=(0.38, 0.56, 0.34), rough_mul=0.92, metal_add=0.0, uv_scale=2.2, normal_str=1.35, max_size=512)

    # Tiered Circular Granite Plaza Aprons (flush heights matching building.js: top ~0.07m)
    add_cyl("CzStepOuter", 41.2, 0.16, (0, 0, -0.10), m_conc, verts=64, bevel_w=0.03)
    add_cyl("CzDeckMain", 37.2, 0.22, (0, 0, -0.04), m_pave, verts=64, bevel_w=0.04)
    _add_ring_arc("CzInlayOuter", 36.88, 37.24, 0.04, 0.085, 0, math.pi * 2.0, 64, m_brass)
    _add_ring_arc("CzInlayInner", 28.60, 28.86, 0.055, 0.080, 0, math.pi * 2.0, 56, m_brass)

    # Sculpted Flanking Reflecting Pool Basins (x=±18.0, y=-32.2)
    for sx in (-18.0, 18.0):
        add_box(f"PoolWallN_{sx}", (12.4, 0.56, 0.40), (sx, -28.8, 0.12), m_slate, bevel_w=0.04)
        add_box(f"PoolWallS_{sx}", (12.4, 0.56, 0.40), (sx, -35.6, 0.12), m_slate, bevel_w=0.04)
        add_box(f"PoolWallW_{sx}", (0.56, 7.2, 0.40), (sx - 5.95, -32.2, 0.12), m_slate, bevel_w=0.04)
        add_box(f"PoolWallE_{sx}", (0.56, 7.2, 0.40), (sx + 5.95, -32.2, 0.12), m_slate, bevel_w=0.04)
        add_box(f"PoolFloor_{sx}", (11.5, 6.2, 0.08), (sx, -32.2, -0.04), m_slate, bevel_w=0.0)
        # Sculpted bronze water nozzle plinth in center
        add_cyl(f"PoolPed1_{sx}", 0.72, 0.22, (sx, -32.2, 0.12), m_slate, verts=20, bevel_w=0.02)
        add_cyl(f"PoolPed2_{sx}", 0.42, 0.42, (sx, -32.2, 0.36), m_brass, verts=20, bevel_w=0.02)
        add_sphere(f"PoolFinial_{sx}", 0.18, (sx, -32.2, 0.68), m_brass, segs=16, rings=10)

    # Organic Mounded Clipped Boxwood Hedge Ring + Granite Garden Curb (r=40.8, ZERO flat green boxes!)
    rng = random.Random(77)
    for i in range(42):
        a = (i / 42.0) * math.pi * 2.0
        hx, hy = math.cos(a) * 40.8, math.sin(a) * 40.8
        if hy < -32.0 and abs(hx) < 14.5:
            continue
        add_box(f"CzCurb_{i}", (1.88, 5.2, 0.24), (hx, hy, 0.05), m_conc, rot=(0, 0, a), bevel_w=0.03)
        # Organic multi-cluster leaf mound along hedge segment
        bm = bmesh.new()
        uv_l = bm.loops.layers.uv.new("UVMap")
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
        for v in bm.verts:
            v.co.x *= 1.38
            v.co.y *= 4.65
            v.co.z = (v.co.z + 0.5) * 1.05
            # Natural rounded hedge crown & subtle leaf jitter
            if v.co.z > 0.72:
                v.co.x *= 0.88
            v.co.x += rng.uniform(-0.08, 0.08)
            v.co.y += rng.uniform(-0.06, 0.06)
            v.co.z += rng.uniform(-0.06, 0.08)
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(a, 3, "Z"), verts=bm.verts)
        bmesh.ops.translate(bm, vec=Vector((hx, hy, 0.14)), verts=bm.verts)
        for f in bm.faces:
            f.smooth = True
            for lp in f.loops:
                co = lp.vert.co
                lp[uv_l].uv = ((co.x + co.y) * 0.45, co.z * 0.65)
        m_h = bpy.data.meshes.new(f"CzHedge_{i}")
        bm.to_mesh(m_h)
        bm.free()
        o_h = bpy.data.objects.new(f"CzHedge_{i}", m_h)
        bpy.context.collection.objects.link(o_h)
        o_h.data.materials.append(m_hedge)

    # Entrance Security Gate Pylons (replacing primitive gate boxes in building.js!)
    for gx in (-9.2, 9.2):
        add_box(f"GateBase_{gx}", (1.76, 1.76, 0.34), (gx, -36.5, 0.17), m_slate, bevel_w=0.04)
        add_box(f"GatePyl_{gx}", (1.36, 1.36, 4.50), (gx, -36.5, 2.52), m_slate, bevel_w=0.06)
        add_box(f"GateBrass_{gx}", (0.18, 1.46, 4.10), (gx, -36.5, 2.54), m_brass, bevel_w=0.02)
        add_box(f"GateCap_{gx}", (1.58, 1.58, 0.18), (gx, -36.5, 4.84), m_brass, bevel_w=0.02)

    save_and_export("campus_plaza", os.path.join("exterior", "campus_plaza.glb"), merge_prefix="Cz")


def run_all():
    print("=== BUILDING HQ EXTERIOR SHELL & CAMPUS PLAZA (Poly Haven 1K PBR) ===")
    build_hq_exterior_shell()
    build_campus_plaza()
    print("=== ARCHITECTURE & CAMPUS COMPLETE ===")


if __name__ == "__main__":
    run_all()
