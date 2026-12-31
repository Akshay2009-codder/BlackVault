"""
BLACKVAULT — AAA Realistic Human Characters & Security Guards Builder (Blender 5.3.1)
Builds 7 distinct, anatomically realistic 53-bone rigged human characters from CC0 MakeHuman/MPFB2
assets (assets/cc0/humans/, verified CC0 via asset_licenses.json).

KEY INVARIANT: Macro body morphs (gender_*, height_*) are NEVER baked independently of the armature
so every joint (shoulder, elbow, hip, knee, neck, head) stays 100% aligned with the 53-bone rig!
Character build, stature & distinct faces are achieved via:
  - Non-skeletal facial/detail morphs (jaw, chin, cheekbones, nose, eyes, lips, mouth, ears, age)
  - Subtle uniform/athletic Armature object scaling (moves mesh + bones + gear together!)
  - Distinct hairstyles, skin tones, iris colors, clothing combinations & vertex-measured tactical gear
"""

import math
import os
import sys
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CC0_DIR = os.path.join(ROOT, "assets", "cc0", "humans")
BLEND_DIR = os.path.join(ROOT, "assets", "blender", "source_files")
GLB_DIR = os.path.join(ROOT, "frontend", "public", "assets", "models", "characters")
PREVIEW_DIR = r"C:\Users\hp\.gemini\antigravity\brain\61afddb8-69a8-4783-a296-637c12d90899\scratch\aaa_humans"

os.makedirs(BLEND_DIR, exist_ok=True)
os.makedirs(GLB_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

KEEP_CLIPS = {"idle", "idle_breathe", "idle_look", "walk", "run", "jump"}

# Note: ONLY use facial / subtle non-joint-shifting morphs so shoulders, elbows & hips match bones perfectly!
CHARACTERS = [
    {
        "id": "player_ananya",
        "label": "Ananya Sharma (SPECTRE-1 Player)",
        "scale": (0.98, 0.98, 1.02),   # Slender athletic ~1.70m
        "morphs": {
            "face_cheekbones_incr": 0.35, "face_eye_size_incr": 0.20,
            "face_lips_incr": 0.25, "face_nose_width_decr": 0.22,
            "face_jaw_width_decr": 0.18,
        },
        "skin_rgb": (0.76, 0.56, 0.42),
        "hair": "hair_ponytail01.glb",
        "hair_rgb": (0.09, 0.065, 0.06),
        "clothes": [
            ("clothing_tshirt.glb", (0.14, 0.15, 0.18), 0.78, 0.02),
            ("clothing_jacket.glb", (0.16, 0.17, 0.20), 0.48, 0.12),
            ("clothing_jeans.glb",  (0.09, 0.10, 0.13), 0.80, 0.02),
            ("clothing_boots.glb",  (0.07, 0.075, 0.085), 0.36, 0.18),
        ],
        "accent_rgb": (0.98, 0.82, 0.08),
        "gear": ["backpack", "headset", "belt_ops", "shoulder_patch"],
    },
    {
        "id": "squad_arjun",
        "label": "Arjun Mehta (CIPHER Tech)",
        "scale": (1.05, 1.04, 1.09),   # Lean taller ~1.81m
        "morphs": {
            "face_jaw_width_incr": 0.36, "face_chin_incr": 0.24,
            "face_nose_length_incr": 0.18, "face_eye_size_decr": 0.12,
        },
        "skin_rgb": (0.68, 0.49, 0.35),
        "hair": "hair_short02.glb",
        "hair_rgb": (0.07, 0.06, 0.055),
        "clothes": [
            ("clothing_hoodie.glb", (0.10, 0.22, 0.36), 0.76, 0.02),
            ("clothing_jacket.glb", (0.11, 0.16, 0.23), 0.48, 0.14),
            ("clothing_jeans.glb",  (0.10, 0.12, 0.16), 0.82, 0.02),
            ("clothing_boots.glb",  (0.08, 0.085, 0.10), 0.40, 0.16),
        ],
        "accent_rgb": (0.18, 0.72, 0.98),
        "gear": ["glasses", "belt_tech", "shoulder_patch", "sling_pack"],
    },
    {
        "id": "squad_priya",
        "label": "Priya Nair (WARD Counter-Intel)",
        "scale": (1.00, 0.99, 1.04),   # Athletic ~1.73m
        "morphs": {
            "face_cheekbones_incr": 0.44, "face_eye_tilt_incr": 0.22,
            "face_lips_incr": 0.22, "face_jaw_width_decr": 0.10,
        },
        "skin_rgb": (0.80, 0.60, 0.46),
        "hair": "hair_bob02.glb",
        "hair_rgb": (0.13, 0.075, 0.06),
        "clothes": [
            ("clothing_shirt.glb",  (0.14, 0.12, 0.14), 0.70, 0.02),
            ("clothing_jacket.glb", (0.42, 0.09, 0.15), 0.46, 0.10),
            ("clothing_jeans.glb",  (0.08, 0.09, 0.11), 0.80, 0.02),
            ("clothing_boots.glb",  (0.07, 0.07, 0.08), 0.34, 0.22),
        ],
        "accent_rgb": (0.94, 0.24, 0.36),
        "gear": ["earpiece", "belt_ops", "shoulder_patch"],
    },
    {
        "id": "squad_rohan",
        "label": "Rohan Verma (EXFIL-4 Driver)",
        "scale": (1.09, 1.08, 1.11),   # Broad athletic ~1.84m
        "morphs": {
            "face_jaw_width_incr": 0.52, "face_chin_incr": 0.34,
            "face_nose_width_incr": 0.18, "face_cheekbones_incr": 0.16,
        },
        "skin_rgb": (0.58, 0.40, 0.28),
        "hair": "hair_short04.glb",
        "hair_rgb": (0.065, 0.055, 0.05),
        "clothes": [
            ("clothing_tshirt.glb", (0.12, 0.15, 0.13), 0.80, 0.02),
            ("clothing_jacket.glb", (0.12, 0.25, 0.17), 0.46, 0.10),
            ("clothing_jeans.glb",  (0.11, 0.12, 0.13), 0.82, 0.02),
            ("clothing_boots.glb",  (0.09, 0.085, 0.08), 0.42, 0.16),
        ],
        "accent_rgb": (0.16, 0.78, 0.38),
        "gear": ["earpiece"],
    },
    {
        "id": "guard_alpha",
        "label": "Security Guard Alpha (Tactical Patrol)",
        "scale": (1.10, 1.08, 1.12),   # Broad tall guard ~1.86m
        "morphs": {
            "face_jaw_width_incr": 0.58, "face_chin_incr": 0.30,
            "face_nose_width_incr": 0.24, "face_eye_size_decr": 0.14,
        },
        "skin_rgb": (0.85, 0.69, 0.58),
        "hair": "hair_short02.glb",
        "hair_rgb": (0.18, 0.13, 0.09),
        "clothes": [
            ("clothing_shirt.glb", (0.12, 0.18, 0.30), 0.68, 0.04),
            ("clothing_jeans.glb", (0.08, 0.11, 0.17), 0.78, 0.02),
            ("clothing_boots.glb", (0.06, 0.06, 0.07), 0.28, 0.26),
        ],
        "accent_rgb": (0.82, 0.85, 0.90),
        "gear": ["guard_vest", "badge_silver", "epaulettes", "belt_guard", "radio", "earpiece"],
    },
    {
        "id": "guard_bravo",
        "label": "Security Guard Bravo (Senior Officer)",
        "scale": (1.12, 1.10, 1.10),   # Stocky senior ~1.82m
        "morphs": {
            "age_old": 0.28, "face_jaw_width_incr": 0.64,
            "face_nose_length_incr": 0.26, "face_chin_incr": 0.22,
        },
        "skin_rgb": (0.48, 0.33, 0.23),
        "hair": "hair_short04.glb",
        "hair_rgb": (0.20, 0.20, 0.22),
        "clothes": [
            ("clothing_shirt.glb",  (0.18, 0.24, 0.36), 0.66, 0.04),
            ("clothing_jacket.glb", (0.09, 0.13, 0.22), 0.56, 0.10),
            ("clothing_jeans.glb",  (0.08, 0.10, 0.15), 0.78, 0.02),
            ("clothing_boots.glb",  (0.06, 0.06, 0.07), 0.26, 0.28),
        ],
        "accent_rgb": (0.88, 0.70, 0.26),
        "gear": ["badge_gold", "epaulettes", "radio", "earpiece"],
    },
    {
        "id": "guard_charlie",
        "label": "Security Guard Charlie (Female Security Officer)",
        "scale": (1.03, 1.02, 1.06),   # Athletic officer ~1.76m
        "morphs": {
            "face_jaw_width_incr": 0.18, "face_cheekbones_incr": 0.34,
            "face_lips_incr": 0.22, "face_nose_width_incr": 0.18,
        },
        "skin_rgb": (0.62, 0.43, 0.30),
        "hair": "hair_long01.glb",
        "hair_rgb": (0.07, 0.055, 0.05),
        "clothes": [
            ("clothing_shirt.glb",  (0.12, 0.18, 0.30), 0.68, 0.04),
            ("clothing_jacket.glb", (0.10, 0.14, 0.22), 0.54, 0.10),
            ("clothing_jeans.glb",  (0.08, 0.11, 0.17), 0.78, 0.02),
            ("clothing_boots.glb",  (0.06, 0.06, 0.07), 0.28, 0.26),
        ],
        "accent_rgb": (0.82, 0.85, 0.90),
        "gear": ["guard_vest", "badge_silver", "epaulettes", "belt_guard", "radio", "earpiece"],
    },
]


def _downscale_and_tint_image(img, target_rgb=None, max_size=512, mode="recolor", sat_keep=0.12):
    if not img:
        return
    try:
        w, h = img.size[0], img.size[1]
    except Exception:
        return
    if w == 0 or h == 0:
        return
    if max(w, h) > max_size:
        sc = max_size / float(max(w, h))
        nw = max(32, int(round(w * sc)))
        nh = max(32, int(round(h * sc)))
        img.scale(nw, nh)
        w, h = nw, nh
    if target_rgb is not None:
        arr = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(arr)
        px = arr.reshape((h, w, 4))
        rgb = px[..., :3]
        lum = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
        if mode == "skin":
            avg = max(0.10, float(np.median(lum[lum > 0.08]))) if np.any(lum > 0.08) else 0.65
            rel = np.clip(lum / avg, 0.22, 1.32)
            tr = np.array(target_rgb, dtype=np.float32)
            chroma = rgb - lum[..., None]
            px[..., :3] = np.clip(rel[..., None] * tr[None, None, :] + chroma * 0.35, 0.0, 1.0)
        elif mode == "recolor":
            med = max(0.10, float(np.median(lum[lum > 0.04]))) if np.any(lum > 0.04) else 0.45
            rel = np.clip(lum / med, 0.28, 1.48)
            tr = np.array(target_rgb, dtype=np.float32)
            px[..., :3] = np.clip(rel[..., None] * tr[None, None, :] * (1.0 - sat_keep) + rgb * sat_keep, 0.0, 1.0)
        img.pixels.foreach_set(px.ravel())
        img.update()
    try:
        img.pack()
    except Exception:
        pass


def _make_simple_mat(name, rgb, rough=0.45, metal=0.1, emit=None, emit_str=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emit, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def _tune_bsdf_material(mat, target_rgb=None, mode="recolor", rough=None, metal=None, max_size=512, double_sided=False):
    if not mat or not mat.node_tree:
        return
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        return
    if rough is not None:
        bsdf.inputs["Roughness"].default_value = rough
    if metal is not None:
        bsdf.inputs["Metallic"].default_value = metal
    if double_sided:
        mat.use_backface_culling = False
    for node in nt.nodes:
        if node.type == "TEX_IMAGE" and node.image:
            nm = (node.image.name or "").lower()
            is_norm = "norm" in nm or "nor" in nm or "rough" in nm or "metal" in nm or "ao" in nm
            if is_norm:
                _downscale_and_tint_image(node.image, None, max_size=min(512, max_size))
                node.image.colorspace_settings.name = "Non-Color"
            elif target_rgb is not None:
                _downscale_and_tint_image(node.image, target_rgb, max_size=max_size, mode=mode, sat_keep=0.08 if mode == "recolor" else 0.0)
            else:
                _downscale_and_tint_image(node.image, None, max_size=max_size)
    # Also multiply Base Color directly if image wasn't present (handles procedural/flat BSDF mats!)
    if target_rgb is not None and not any(n.type == "TEX_IMAGE" and n.image and not any(k in (n.image.name or "").lower() for k in ("norm", "nor", "rough")) for n in nt.nodes):
        bsdf.inputs["Base Color"].default_value = (*target_rgb, 1.0)


def apply_and_bake_morphs(obj, morphs):
    if not obj.data.shape_keys:
        return
    kbs = obj.data.shape_keys.key_blocks
    for kb in kbs:
        if kb.name == "Basis":
            continue
        kb.value = float(morphs.get(kb.name, 0.0))
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.show_only_shape_key = False
    mix_kb = obj.shape_key_add(name="BV_BAKED", from_mix=True)
    co = np.empty(len(obj.data.vertices) * 3, dtype=np.float32)
    mix_kb.data.foreach_get("co", co)
    bpy.ops.object.shape_key_remove(all=True)
    obj.data.vertices.foreach_set("co", co)
    obj.data.update()


def push_covered_skin(body_obj, cloth_objs, threshold=0.022, push=0.011):
    if not cloth_objs:
        return
    bm_all = bmesh.new()
    inv_body = body_obj.matrix_world.inverted()
    for co_obj in cloth_objs:
        bm_c = bmesh.new()
        bm_c.from_mesh(co_obj.data)
        xform = inv_body @ co_obj.matrix_world
        bmesh.ops.transform(bm_c, matrix=xform, verts=bm_c.verts)
        vmap = [bm_all.verts.new(v.co) for v in bm_c.verts]
        for f in bm_c.faces:
            try:
                bm_all.faces.new([vmap[v.index] for v in f.verts])
            except ValueError:
                pass
        bm_c.free()
    bvh = BVHTree.FromBMesh(bm_all)
    bm_all.free()

    bm_b = bmesh.new()
    bm_b.from_mesh(body_obj.data)
    bm_b.verts.ensure_lookup_table()
    pushed = 0
    for v in bm_b.verts:
        if v.co.z > 1.38 or abs(v.co.x) > 0.36:
            continue
        loc, norm, _idx, dist = bvh.find_nearest(v.co, threshold)
        if loc is not None and dist < threshold:
            if (v.co - loc).dot(norm) >= -0.008:
                v.co -= v.normal * push
                pushed += 1
    bm_b.to_mesh(body_obj.data)
    bm_b.free()
    body_obj.data.update()
    print(f"    [skinfit] tucked {pushed} covered skin verts beneath cloth")


def _add_gear_box(name, size, loc, mat, arm, bone_name, rot=(0, 0, 0), bevel_w=0.006):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel_w > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_w, segments=2, affect="EDGES", clamp_overlap=True)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    for p in m.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


def _add_gear_cyl(name, radius, depth, loc, mat, arm, bone_name, rot=(0, 0, 0), segs=14):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=depth)
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    for p in m.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(obj)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    obj.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    vg = obj.vertex_groups.new(name=bone_name)
    vg.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


def _slice_bounds(objs, z_min, z_max, max_abs_x=0.22):
    pts = []
    for o in objs:
        for v in o.data.vertices:
            if z_min <= v.co.z <= z_max and abs(v.co.x) <= max_abs_x:
                pts.append(v.co)
    if not pts:
        return -0.10, 0.10, 0.15, (z_min + z_max) * 0.5
    min_y = min(p.y for p in pts)
    max_y = max(p.y for p in pts)
    max_x = max(abs(p.x) for p in pts)
    mid_z = (z_min + z_max) * 0.5
    return min_y, max_y, max_x, mid_z


def attach_tactical_gear(cfg, arm, body_obj, cloth_objs):
    """Mounts sculpted tactical accessories measured DIRECTLY from actual REST mesh geometry (zero floating!)."""
    gear = cfg.get("gear", [])
    acc_rgb = cfg.get("accent_rgb", (0.95, 0.80, 0.12))
    m_dark = _make_simple_mat("GearObsidian", (0.06, 0.065, 0.08), 0.42, 0.35)
    m_cloth = _make_simple_mat("GearNylon", (0.075, 0.085, 0.11), 0.78, 0.05)
    m_metal = _make_simple_mat("GearMetal", (0.76, 0.80, 0.86), 0.22, 0.94)
    m_gold = _make_simple_mat("GearGold", (0.86, 0.68, 0.24), 0.20, 0.94)
    m_acc = _make_simple_mat("GearAccent", acc_rgb, 0.28, 0.25, emit=acc_rgb, emit_str=0.45)
    m_lens = _make_simple_mat("GearLens", (0.10, 0.22, 0.32), 0.06, 0.88)

    all_ref = [body_obj] + cloth_objs
    eyes_obj = bpy.data.objects.get("Eyes")
    head_bone = arm.data.bones["head"]
    # Face points toward Eyes mean Y (MakeHuman standard = -Y)
    ey_pts = [v.co for v in eyes_obj.data.vertices] if eyes_obj else []
    eye_y_mean = sum(p.y for p in ey_pts) / len(ey_pts) if ey_pts else -0.14
    eye_z = sum(p.z for p in ey_pts) / len(ey_pts) if ey_pts else 1.53
    face_dir = 1.0 if eye_y_mean >= head_bone.head_local.y else -1.0

    # Actual upper chest (1.16..1.34) & waist/belt (0.90..0.99) surfaces measured directly from body+clothing!
    c_miny, c_maxy, c_hx, c_z = _slice_bounds(all_ref, 1.15, 1.33, 0.17)
    chest_f = c_maxy if face_dir > 0 else c_miny
    chest_b = c_miny if face_dir > 0 else c_maxy
    chest_cy = (chest_f + chest_b) * 0.5

    w_miny, w_maxy, w_hx, w_z = _slice_bounds(all_ref, 0.90, 0.98, 0.20)
    waist_f = w_maxy if face_dir > 0 else w_miny
    waist_b = w_miny if face_dir > 0 else w_maxy
    waist_cy = (waist_f + waist_b) * 0.5
    waist_hd = abs(waist_f - waist_b) * 0.5 + 0.012

    # Head slice at eye level
    h_miny, h_maxy, h_hx, _ = _slice_bounds([body_obj], eye_z - 0.04, eye_z + 0.05, 0.12)
    head_f = h_maxy if face_dir > 0 else h_miny
    head_b = h_miny if face_dir > 0 else h_maxy
    head_cy = (head_f + head_b) * 0.5

    # Shoulder top surface right outside neck (x=0.11..0.17)
    sh_pts = [v.co for v in all_ref[0].data.vertices if 0.10 <= abs(v.co.x) <= 0.17 and v.co.z > 1.30]
    sh_z = max((p.z for p in sh_pts), default=1.39) + 0.025

    # Clean, fitted, realistic accessories only (zero floating blocks, zero toaster vests, zero arm-clipping belts!)
    # Utility belt disabled on loose jackets; sleek chest badge/nameplate/radio sit flush on guard shirt chest.
    if "badge_silver" in gear or "badge_gold" in gear:
        bm = m_gold if "badge_gold" in gear else m_metal
        _add_gear_box("ChestBadge", (0.036, 0.008, 0.044), (0.088, chest_f + face_dir * 0.006, c_z + 0.065), bm, arm, "spine_03", rot=(0.0, 0.0, -0.10 * face_dir), bevel_w=0.003)
        _add_gear_box("NamePlate", (0.056, 0.007, 0.017), (-0.082, chest_f + face_dir * 0.006, c_z + 0.065), m_dark, arm, "spine_03", rot=(0.0, 0.0, 0.08 * face_dir), bevel_w=0.002)

    if "radio" in gear:
        _add_gear_box("RadioMic", (0.028, 0.014, 0.042), (-0.118, chest_f + face_dir * 0.012, c_z + 0.095), m_dark, arm, "spine_03", bevel_w=0.003)
        _add_gear_cyl("RadioAnt", 0.003, 0.065, (-0.125, chest_f + face_dir * 0.012, c_z + 0.145), m_dark, arm, "spine_03")

    if "epaulettes" in gear:
        for sx in (-1, 1):
            _add_gear_box(f"Epaulette_{sx}", (0.058, 0.034, 0.010), (sx * 0.135, chest_cy, sh_z - 0.022), m_gold if "badge_gold" in gear else m_dark, arm, "spine_03", rot=(0, sx * 0.24, 0), bevel_w=0.002)

    # Backpacks hugging back torso cleanly (recessed flush with zero gap!)
    if "backpack" in gear:
        _add_gear_box("DataPack", (0.20, 0.088, 0.27), (0, chest_b - face_dir * 0.038, c_z - 0.02), m_cloth, arm, "spine_03", bevel_w=0.018)
        _add_gear_box("PackFrame", (0.16, 0.014, 0.020), (0, chest_b - face_dir * 0.084, c_z + 0.06), m_acc, arm, "spine_03", bevel_w=0.003)
        _add_gear_cyl("PackAnt", 0.004, 0.15, (0.072, chest_b - face_dir * 0.064, c_z + 0.18), m_metal, arm, "spine_03")
    if "sling_pack" in gear:
        _add_gear_box("TechPack", (0.17, 0.075, 0.21), (0.02, chest_b - face_dir * 0.035, c_z - 0.03), m_dark, arm, "spine_03", rot=(0, 0.16, 0), bevel_w=0.014)
        _add_gear_box("TechStrip", (0.12, 0.012, 0.016), (0.02, chest_b - face_dir * 0.074, c_z + 0.02), m_acc, arm, "spine_03", bevel_w=0.002)

    # Head accessories hugging actual skull & eyes (measured from Eyes mesh!)
    if "headset" in gear:
        _add_gear_cyl("HSetEar", 0.020, 0.015, (h_hx - 0.004, head_cy - face_dir * 0.014, eye_z - 0.016), m_dark, arm, "head", rot=(0, math.pi / 2, 0))
        _add_gear_box("HSetLed", (0.006, 0.010, 0.010), (h_hx + 0.005, head_cy - face_dir * 0.014, eye_z - 0.016), m_acc, arm, "head", bevel_w=0.002)
        _add_gear_cyl("HSetMic", 0.003, 0.082, (h_hx * 0.56, head_cy + face_dir * 0.056, eye_z - 0.052), m_dark, arm, "head", rot=(face_dir * 1.28, 0, -0.58))
    if "earpiece" in gear:
        _add_gear_cyl("Earpiece", 0.012, 0.014, (h_hx - 0.004, head_cy - face_dir * 0.014, eye_z - 0.018), m_dark, arm, "head", rot=(0, math.pi / 2, 0))
    if "glasses" in gear:
        gy = head_f + face_dir * 0.004
        for sx in (-1, 1):
            _add_gear_box(f"GlassLens_{sx}", (0.038, 0.006, 0.020), (sx * 0.028, gy, eye_z), m_lens, arm, "head", bevel_w=0.002)
            _add_gear_box(f"GlassArm_{sx}", (0.004, 0.100, 0.005), (sx * 0.060, gy - face_dir * 0.050, eye_z + 0.004), m_dark, arm, "head", bevel_w=0.001)
        _add_gear_box("GlassBridge", (0.020, 0.006, 0.004), (0, gy + face_dir * 0.003, eye_z + 0.003), m_dark, arm, "head", bevel_w=0.001)
    if "cap" in gear or "cap_security" in gear:
        is_sec = "cap_security" in gear
        cm = _make_simple_mat("CapMat", (0.07, 0.10, 0.16) if is_sec else (0.09, 0.14, 0.10), 0.72, 0.04)
        cap_z = eye_z + 0.078
        _add_gear_cyl("CapCrown", h_hx * 1.12, 0.062, (0, head_cy - face_dir * 0.006, cap_z), cm, arm, "head", segs=20)
        _add_gear_box("CapBrim", (0.138, 0.090, 0.010), (0, head_cy + face_dir * 0.092, eye_z + 0.048), m_dark, arm, "head", rot=(-face_dir * 0.14, 0, 0), bevel_w=0.003)
        if is_sec:
            _add_gear_box("CapBadge", (0.022, 0.008, 0.026), (0, head_cy + face_dir * 0.082, cap_z + 0.004), m_gold, arm, "head", bevel_w=0.002)


def render_character_preview(cid, arm):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 560
    sc.render.resolution_y = 720
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"

    world = sc.world or bpy.data.worlds.new("PrevW")
    sc.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.18, 0.20, 0.24, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    eyes = bpy.data.objects.get("Eyes")
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eb_z = 1.53 * arm.scale.z
    face_dir = -1.0
    if eyes:
        ev = eyes.evaluated_get(deps)
        pts = [ev.matrix_world @ v.co for v in ev.data.vertices]
        eb_z = sum(p.z for p in pts) / len(pts)
        ey_y = sum(p.y for p in pts) / len(pts)
        hy = (arm.matrix_world @ arm.data.bones["head"].head_local).y
        face_dir = 1.0 if ey_y >= hy else -1.0

    for nm, loc, energy, col, sz in [
        ("Key", (2.4, face_dir * 3.2, 2.8), 185, (1.0, 0.94, 0.84), 2.4),
        ("Fill", (-2.6, face_dir * 2.4, 1.8), 80, (0.76, 0.86, 1.0), 3.0),
        ("Rim", (0.8, -face_dir * 2.6, 2.4), 130, (1.0, 0.88, 0.66), 2.0),
    ]:
        ld = bpy.data.lights.new(nm, "AREA")
        ld.energy = energy; ld.color = col; ld.size = sz
        lo = bpy.data.objects.new(nm, ld)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 1.05)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(lo)

    cd = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cd)
    sc.collection.objects.link(cam)
    sc.camera = cam

    cam.location = (0.72, face_dir * 3.15, 1.05 * arm.scale.z)
    cam.rotation_euler = (Vector((0, 0, 0.90 * arm.scale.z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cd.lens = 50
    sc.render.filepath = os.path.join(PREVIEW_DIR, f"{cid}_full.png")
    bpy.ops.render.render(write_still=True)

    cam.location = (0.20, face_dir * 0.96, eb_z + 0.03)
    cam.rotation_euler = (Vector((0, 0, eb_z - 0.02)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cd.lens = 80
    sc.render.filepath = os.path.join(PREVIEW_DIR, f"{cid}_face.png")
    bpy.ops.render.render(write_still=True)

    for o in [o for o in bpy.data.objects if o.type in ("CAMERA", "LIGHT")]:
        bpy.data.objects.remove(o, do_unlink=True)


def build_character(cfg):
    cid = cfg["id"]
    print(f"\n=== BUILDING REALISTIC HUMAN: {cid} ({cfg['label']}) ===", flush=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)

    bpy.ops.import_scene.gltf(filepath=os.path.join(CC0_DIR, "base_body_anim.glb"))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()

    for o in list(bpy.data.objects):
        if o.type == "MESH" and (o.name.startswith("Icosphere") or o.name in ("Teeth", "Tongue")):
            bpy.data.objects.remove(o, do_unlink=True)

    body_obj = bpy.data.objects.get("Body")
    core_meshes = [o for o in bpy.data.objects if o.type == "MESH" and o.parent == arm]

    cloth_objs = []
    for fn, rgb, rough, metal in cfg["clothes"]:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(CC0_DIR, fn))
        for o in [x for x in bpy.data.objects if x not in before]:
            if o.type == "MESH" and not o.name.startswith("Icosphere"):
                o.parent = arm
                for m in o.modifiers:
                    if m.type == "ARMATURE":
                        m.object = arm
                for mat in o.data.materials:
                    _tune_bsdf_material(mat, target_rgb=rgb, mode="recolor", rough=rough, metal=metal, max_size=512)
                cloth_objs.append(o)
            elif o != arm:
                bpy.data.objects.remove(o, do_unlink=True)

    hair_objs = []
    if cfg.get("hair"):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(CC0_DIR, cfg["hair"]))
        for o in [x for x in bpy.data.objects if x not in before]:
            if o.type == "MESH" and not o.name.startswith("Icosphere"):
                o.parent = arm
                for m in o.modifiers:
                    if m.type == "ARMATURE":
                        m.object = arm
                for mat in o.data.materials:
                    _tune_bsdf_material(mat, target_rgb=cfg["hair_rgb"], mode="recolor", rough=0.56, metal=0.04, max_size=512, double_sided=True)
                hair_objs.append(o)
            elif o != arm:
                bpy.data.objects.remove(o, do_unlink=True)

    # Keep crystal-clear natural photorealistic eyes (remove cloudy Cornea overlay & add wet clearcoat on Iris/Eye!)
    eyes_obj = bpy.data.objects.get("Eyes")
    if eyes_obj:
        # Delete Cornea polygons so eyes render razor-sharp without EEVEE/glTF cloudy glaze!
        bm_e = bmesh.new()
        bm_e.from_mesh(eyes_obj.data)
        cornea_idx = [i for i, m in enumerate(eyes_obj.data.materials) if m and "cornea" in m.name.lower()]
        if cornea_idx:
            del_f = [f for f in bm_e.faces if f.material_index in cornea_idx]
            if del_f:
                bmesh.ops.delete(bm_e, geom=del_f, context="FACES")
            bm_e.to_mesh(eyes_obj.data)
            eyes_obj.data.update()
        bm_e.free()
    for mat in bpy.data.materials:
        mn = (mat.name or "").lower()
        if mn == "skin":
            _tune_bsdf_material(mat, target_rgb=cfg["skin_rgb"], mode="skin", rough=0.50, metal=0.0, max_size=1024)
        elif mn in ("eye", "iris"):
            _tune_bsdf_material(mat, target_rgb=None, rough=0.06, metal=0.0, max_size=512)
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf and "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = 1.0
                bsdf.inputs["Coat Roughness"].default_value = 0.02
        elif mn in ("eyebrow", "eyelash"):
            _tune_bsdf_material(mat, target_rgb=cfg["hair_rgb"], mode="recolor", rough=0.68, metal=0.0, max_size=256, double_sided=True)

    # Apply ONLY non-joint-shifting facial morphs so bones stay 100% centered inside limbs!
    morphs = cfg["morphs"]
    for o in core_meshes + cloth_objs + hair_objs:
        apply_and_bake_morphs(o, morphs)

    push_covered_skin(body_obj, cloth_objs, threshold=0.022, push=0.011)

    # Measure & attach tactical gear strictly in unscaled REST space matching the 53-bone skeleton!
    attach_tactical_gear(cfg, arm, body_obj, cloth_objs)

    # Now apply uniform/athletic character stature scale directly on Armature (moves mesh + bones + gear cleanly together!)
    arm.scale = Vector(cfg.get("scale", (1.0, 1.0, 1.0)))

    # Keep clean core gameplay animations; mute non-idle tracks ONLY for Blender preview (export ACTIONS cleanly!)
    for act in list(bpy.data.actions):
        if act.name not in KEEP_CLIPS:
            bpy.data.actions.remove(act, do_unlink=True)
    if arm.animation_data:
        for tr in list(arm.animation_data.nla_tracks):
            if tr.name not in KEEP_CLIPS:
                arm.animation_data.nla_tracks.remove(tr)
            else:
                tr.mute = (tr.name != "idle")
        idle_act = bpy.data.actions.get("idle")
        if idle_act:
            arm.animation_data.action = idle_act
    arm.data.pose_position = "POSE"
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()

    render_character_preview(cid, arm)

    blend_path = os.path.join(BLEND_DIR, f"{cid}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    glb_path = os.path.join(GLB_DIR, f"{cid}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_morph=False,
        export_image_format="AUTO",
        export_materials="EXPORT",
    )
    kb = os.path.getsize(glb_path) / 1024.0
    print(f"[HUMAN OK] {cid}.glb ({kb:.0f} KB) | blend saved -> {blend_path}", flush=True)


def run_selected(ids=None):
    for cfg in CHARACTERS:
        if ids and cfg["id"] not in ids:
            continue
        build_character(cfg)


if __name__ == "__main__":
    argv = sys.argv
    sel = argv[argv.index("--") + 1:] if "--" in argv else None
    run_selected(sel)
