"""
BLACKVAULT — Blender 5.2/5.3 Automated PBR Asset Generator (Upgraded v2)
Creates editable .blend source files AND game-ready Y-up .glb exports with:
  - Beveled topology + bmesh micro-detail + clean box-projected UVs
  - Seamless tileable 4-octave fBM noise (NumPy-accelerated, zero dependencies beyond Blender's Python)
  - Full 4-channel glTF 2.0 PBR textures:
      * Base Color (sRGB PNG)
      * Packed ORM (Non-Color PNG: R = Crevice AO, G = Roughness, B = Metallic)
      * Tangent-Space OpenGL Normal Map (Non-Color PNG, Sobel gradient from height field)
      * Wired via Principled BSDF + Normal Map + Separate Color + glTF Material Output (Occlusion)

Usage:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --python generate_blackvault_assets.py
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLEND_DIR = os.path.join(ROOT_DIR, "assets", "blender", "source_files")
PUB_MODELS = os.path.join(ROOT_DIR, "frontend", "public", "assets", "models")

DIRS = [
    BLEND_DIR,
    os.path.join(PUB_MODELS, "interactive"),
    os.path.join(PUB_MODELS, "architecture"),
    os.path.join(PUB_MODELS, "furniture"),
]
for d in DIRS:
    os.makedirs(d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _tileable_value_noise(size, freq, seed=0):
    """Seamless periodic 2D value noise in [0, 1] using bilinear smoothstep interpolation."""
    rng = np.random.default_rng(seed)
    grid = rng.random((freq, freq), dtype=np.float32)
    coords = np.linspace(0.0, freq, size, endpoint=False, dtype=np.float32)
    i0 = np.floor(coords).astype(np.int32) % freq
    i1 = (i0 + 1) % freq
    f = coords - np.floor(coords)
    f = f * f * (3.0 - 2.0 * f)

    iy0, ix0 = np.meshgrid(i0, i0, indexing="ij")
    iy1, ix1 = np.meshgrid(i1, i1, indexing="ij")
    fy, fx = np.meshgrid(f, f, indexing="ij")

    a = grid[iy0, ix0]
    b = grid[iy0, ix1]
    c = grid[iy1, ix0]
    d = grid[iy1, ix1]
    return (a * (1.0 - fx) + b * fx) * (1.0 - fy) + (c * (1.0 - fx) + d * fx) * fy


def _tileable_fbm(size, base_freq=4, octaves=4, seed=11):
    total = np.zeros((size, size), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for o in range(octaves):
        freq = base_freq * (1 << o)
        if freq >= size:
            break
        total += amp * _tileable_value_noise(size, freq, seed + o * 31)
        norm += amp
        amp *= 0.5
    return total / max(norm, 1e-6)


def _height_to_normal_rgba(height, strength=3.2):
    """Sobel operator on periodic height field -> OpenGL tangent-space normal RGBA [0, 1]."""
    h = height.astype(np.float32)
    tl = np.roll(np.roll(h, 1, axis=0), 1, axis=1)
    tc = np.roll(h, 1, axis=0)
    tr = np.roll(np.roll(h, 1, axis=0), -1, axis=1)
    ml = np.roll(h, 1, axis=1)
    mr = np.roll(h, -1, axis=1)
    bl = np.roll(np.roll(h, -1, axis=0), 1, axis=1)
    bc = np.roll(h, -1, axis=0)
    br = np.roll(np.roll(h, -1, axis=0), -1, axis=1)

    dx = ((tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl)) * strength
    dy = ((bl + 2.0 * bc + br) - (tl + 2.0 * tc + tr)) * strength
    nx = -dx
    ny = dy  # OpenGL +Y up
    nz = np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)

    rgba = np.ones((h.shape[0], h.shape[1], 4), dtype=np.float32)
    rgba[..., 0] = np.clip(nx * inv_len * 0.5 + 0.5, 0.0, 1.0)
    rgba[..., 1] = np.clip(ny * inv_len * 0.5 + 0.5, 0.0, 1.0)
    rgba[..., 2] = np.clip(nz * inv_len * 0.5 + 0.5, 0.0, 1.0)
    return rgba


def _get_or_create_gltf_ao_group():
    """Creates official Blender glTF Material Output node group for occlusionTexture export."""
    name = "glTF Material Output"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    ng = bpy.data.node_groups.new(name, "ShaderNodeTree")
    if hasattr(ng, "interface"):
        ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    else:
        ng.inputs.new("NodeSocketFloat", "Occlusion")
    return ng


def _new_packed_image(name, rgba, colorspace="sRGB"):
    size = rgba.shape[0]
    img = bpy.data.images.new(name, width=size, height=size, alpha=False)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    img.pixels.foreach_set(np.ascontiguousarray(rgba, dtype=np.float32).ravel())
    img.pack()
    return img


def make_image_tex_pbr(name, base_rgb, rough_val=0.45, metal_val=0.1,
                       pattern="brushed", size=256, emit_rgb=None, emit_str=0.0, seed=7):
    """Creates a full PBR Principled BSDF material with Base Color, packed ORM (AO/Rough/Metal), and Normal Map."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Coordinate grids
    t = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    vy, ux = np.meshgrid(t, t, indexing="ij")

    fbm_macro = _tileable_fbm(size, base_freq=4, octaves=4, seed=seed)
    fbm_micro = _tileable_fbm(size, base_freq=16, octaves=3, seed=seed + 101)
    # Anisotropic horizontal streak noise for brushed metals
    aniso = _tileable_fbm(size, base_freq=8, octaves=4, seed=seed + 211)
    aniso = np.repeat(np.mean(aniso, axis=1, keepdims=True), size, axis=1) * 0.65 + aniso * 0.35

    br, bg, bb = base_rgb
    albedo = np.ones((size, size, 4), dtype=np.float32)
    height = np.zeros((size, size), dtype=np.float32)
    ao = np.ones((size, size), dtype=np.float32)
    rough = np.full((size, size), rough_val, dtype=np.float32)
    metal = np.full((size, size), metal_val, dtype=np.float32)
    normal_strength = 3.2

    if pattern == "brushed":
        streak = 0.5 + 0.5 * np.sin((vy * 96.0 + fbm_macro * 2.4) * math.pi * 2.0)
        fine = 0.72 * aniso + 0.28 * fbm_micro
        shade = 0.86 + 0.14 * fine + 0.08 * (streak - 0.5)
        albedo[..., 0] = br * shade
        albedo[..., 1] = bg * shade
        albedo[..., 2] = bb * shade
        height = 0.45 * aniso + 0.35 * fbm_micro + 0.20 * streak
        ao = 0.84 + 0.16 * np.clip(height, 0.0, 1.0)
        rough = np.clip(rough_val + (fbm_macro - 0.5) * 0.16 + (0.5 - streak) * 0.08, 0.06, 0.96)
        metal = np.clip(metal_val - (1.0 - fbm_macro) * 0.08, 0.0, 1.0)
        normal_strength = 2.6

    elif pattern == "hemp":
        # Helical twisted 3-strand fiber bundles + fuzzy micro fibers
        twist = np.sin((ux * 10.0 + vy * 18.0) * math.pi * 2.0)
        sub_twist = np.sin((ux * 34.0 - vy * 22.0 + fbm_macro * 0.8) * math.pi * 2.0)
        strand = 0.5 + 0.5 * twist
        fiber = 0.68 + 0.22 * strand + 0.10 * sub_twist + 0.14 * (fbm_micro - 0.5)
        albedo[..., 0] = br * fiber
        albedo[..., 1] = bg * fiber
        albedo[..., 2] = bb * fiber
        height = 0.55 * strand + 0.25 * (0.5 + 0.5 * sub_twist) + 0.20 * fbm_micro
        ao = 0.52 + 0.48 * np.power(np.clip(strand, 0.0, 1.0), 0.7)
        rough = np.clip(rough_val + (0.5 - fbm_micro) * 0.16 + (1.0 - strand) * 0.08, 0.68, 0.99)
        metal = np.full_like(metal, 0.0)
        normal_strength = 6.2

    elif pattern == "hazard":
        # Painted safety stripe with scuffed metallic edge wear via fBM mask
        stripe = ((ux * 6.0 + vy * 6.0) % 1.0) < 0.5
        scuff = np.clip((fbm_macro * 0.65 + fbm_micro * 0.35 - 0.68) * 5.0, 0.0, 1.0)
        sr = np.where(stripe, br, 0.055)
        sg = np.where(stripe, bg, 0.055)
        sb = np.where(stripe, bb, 0.060)
        wear_r, wear_g, wear_b = 0.22, 0.24, 0.27
        albedo[..., 0] = sr * (1.0 - scuff * 0.65) + wear_r * (scuff * 0.65)
        albedo[..., 1] = sg * (1.0 - scuff * 0.65) + wear_g * (scuff * 0.65)
        albedo[..., 2] = sb * (1.0 - scuff * 0.65) + wear_b * (scuff * 0.65)
        height = 0.55 * stripe.astype(np.float32) * (1.0 - scuff * 0.7) + 0.45 * fbm_micro
        ao = 0.80 + 0.20 * height
        rough = np.clip(np.where(stripe, rough_val, rough_val + 0.12) - scuff * 0.22 + (fbm_macro - 0.5) * 0.10, 0.18, 0.92)
        metal = np.clip(metal_val + scuff * 0.72, 0.0, 1.0)
        normal_strength = 2.8

    elif pattern == "screen":
        px = (ux * size).astype(np.int32)
        py = (vy * size).astype(np.int32)
        grid = (px % 32 == 0) | (py % 32 == 0)
        bar_h = 0.26 + 0.42 * np.abs(np.sin(ux * 18.0 + 0.4))
        bar = (ux > 0.12) & (ux < 0.88) & (vy > 0.16) & (vy < bar_h) & ((px % 24) < 14)
        scan = 0.92 + 0.08 * np.sin(vy * size * 0.9)
        albedo[..., 0] = np.where(bar, 0.98, np.where(grid, 0.09, br)) * scan
        albedo[..., 1] = np.where(bar, 0.83, np.where(grid, 0.18, bg)) * scan
        albedo[..., 2] = np.where(bar, 0.16, np.where(grid, 0.27, bb)) * scan
        height = 0.5 + 0.06 * fbm_micro
        ao = np.ones_like(ao)
        rough = np.clip(0.11 + 0.05 * fbm_micro, 0.06, 0.25)
        metal = np.full_like(metal, 0.08)
        normal_strength = 0.5

    elif pattern == "mesh":
        # Perforated enterprise rack / keycap grille with strong recessed hole AO & normal bevel
        gx = (ux * 32.0) % 1.0
        gy = (vy * 32.0) % 1.0
        dist = np.maximum(np.abs(gx - 0.5), np.abs(gy - 0.5))
        hole = dist < 0.27
        bevel = np.clip((dist - 0.23) / 0.12, 0.0, 1.0)
        s = np.where(hole, 0.22, 0.98 + 0.16 * fbm_micro)
        albedo[..., 0] = br * s
        albedo[..., 1] = bg * s
        albedo[..., 2] = bb * s
        height = bevel * 0.85 + 0.15 * fbm_micro
        ao = np.where(hole, 0.24, 0.72 + 0.28 * bevel)
        rough = np.clip(np.where(hole, 0.88, rough_val + (fbm_macro - 0.5) * 0.14), 0.16, 0.96)
        metal = np.clip(np.where(hole, metal_val * 0.25, metal_val), 0.0, 1.0)
        normal_strength = 7.0

    else:
        shade = 0.88 + 0.24 * (0.65 * fbm_macro + 0.35 * fbm_micro)
        albedo[..., 0] = br * shade
        albedo[..., 1] = bg * shade
        albedo[..., 2] = bb * shade
        height = 0.65 * fbm_macro + 0.35 * fbm_micro
        ao = 0.78 + 0.22 * np.clip(height, 0.0, 1.0)
        rough = np.clip(rough_val + (fbm_macro - 0.5) * 0.20, 0.08, 0.96)
        metal = np.full_like(metal, metal_val)
        normal_strength = 3.0

    albedo[..., :3] = np.clip(albedo[..., :3], 0.0, 1.0)

    # Pack glTF ORM: R = AO, G = Roughness, B = Metallic
    orm = np.ones((size, size, 4), dtype=np.float32)
    orm[..., 0] = np.clip(ao, 0.0, 1.0)
    orm[..., 1] = np.clip(rough, 0.0, 1.0)
    orm[..., 2] = np.clip(metal, 0.0, 1.0)

    normal_rgba = _height_to_normal_rgba(height, strength=normal_strength)

    img_albedo = _new_packed_image(f"{name}_albedo", albedo, "sRGB")
    img_orm = _new_packed_image(f"{name}_orm", orm, "Non-Color")
    img_normal = _new_packed_image(f"{name}_normal", normal_rgba, "Non-Color")

    # Wire Base Color
    tex_albedo = nt.nodes.new("ShaderNodeTexImage")
    tex_albedo.image = img_albedo
    nt.links.new(tex_albedo.outputs["Color"], bsdf.inputs["Base Color"])

    # Wire ORM -> Separate Color -> Roughness (G) & Metallic (B) + glTF Material Output Occlusion (R)
    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    tex_orm.image = img_orm
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    ao_group = nt.nodes.new("ShaderNodeGroup")
    ao_group.node_tree = _get_or_create_gltf_ao_group()
    ao_group.name = "glTF Material Output"
    nt.links.new(sep.outputs["Red"], ao_group.inputs["Occlusion"])

    # Wire Tangent-Space Normal Map
    tex_norm = nt.nodes.new("ShaderNodeTexImage")
    tex_norm.image = img_normal
    norm_node = nt.nodes.new("ShaderNodeNormalMap")
    norm_node.space = "TANGENT"
    norm_node.inputs["Strength"].default_value = 1.0
    nt.links.new(tex_norm.outputs["Color"], norm_node.inputs["Color"])
    nt.links.new(norm_node.outputs["Normal"], bsdf.inputs["Normal"])

    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.56

    if emit_rgb and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emit_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str

    return mat


def add_chamfer_rivet_ring(name, center, radius, count, rivet_r, mat):
    """Uses bmesh directly to generate a single merged ring of hexagonal flange rivets."""
    bm = bmesh.new()
    for i in range(count):
        ang = (i / count) * math.pi * 2.0
        pos = Vector((center[0] + math.cos(ang) * radius, center[1] + math.sin(ang) * radius, center[2]))
        bmesh.ops.create_cone(
            bm,
            cap_ends=True,
            cap_tris=False,
            segments=6,
            radius1=rivet_r,
            radius2=rivet_r * 0.82,
            depth=rivet_r * 0.9,
            matrix=Matrix.Translation(pos),
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bevel_and_uv(obj, width=0.0, segments=1)
    obj.data.materials.append(mat)
    return obj


def bevel_and_uv(obj, width=0.012, segments=2):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    if width > 0:
        bev = obj.modifiers.new(name="Bevel", type='BEVEL')
        bev.width = width
        bev.segments = segments
        bev.limit_method = 'ANGLE'
        bpy.ops.object.modifier_apply(modifier=bev.name)

    mesh = obj.data
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer[li].uv = (v.x * 0.65, v.y * 0.65)
            elif ax >= ay:
                uv_layer[li].uv = (v.y * 0.65, v.z * 0.65)
            else:
                uv_layer[li].uv = (v.x * 0.65, v.z * 0.65)


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel_w=0.012):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(scale=True)
    if bevel_w > 0:
        bevel_and_uv(obj, width=bevel_w, segments=2)
    else:
        bevel_and_uv(obj, width=0.0, segments=1)
    obj.data.materials.append(mat)
    return obj


def add_cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bevel_and_uv(obj, width=min(0.008, radius * 0.14), segments=1)
    obj.data.materials.append(mat)
    return obj


def save_and_export(blend_name, glb_rel_path):
    blend_path = os.path.join(BLEND_DIR, f"{blend_name}.blend")
    glb_path = os.path.join(PUB_MODELS, glb_rel_path)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_normals=True,
        export_tangents=True,
        export_texcoords=True,
        export_image_format='AUTO',
    )
    print(f"[BLENDER EXPORT OK] {glb_path} ({os.path.getsize(glb_path) // 1024} KB)")


# ── 1. Removable Steel Roof Jali (with gussets, louvers, stiffener ribs & 4 hex brass bolts) ──
def build_roof_jali():
    clear_scene()
    steel = make_image_tex_pbr("JaliSteel", (0.16, 0.19, 0.24), rough_val=0.34, metal_val=0.88, pattern="brushed", seed=1)
    obsidian = make_image_tex_pbr("JaliObsidian", (0.06, 0.065, 0.075), rough_val=0.42, metal_val=0.72, pattern="brushed", seed=2)
    brass = make_image_tex_pbr("JaliBrass", (0.86, 0.66, 0.24), rough_val=0.22, metal_val=0.94, pattern="brushed", seed=3)
    hazard = make_image_tex_pbr("JaliHazard", (1.0, 0.83, 0.0), rough_val=0.48, metal_val=0.15, pattern="hazard", seed=4)

    S = 2.24
    half = S / 2.0
    add_box("JaliFrame_S", (S, 0.13, 0.09), (0, -half + 0.065, 0), steel, bevel_w=0.014)
    add_box("JaliFrame_N", (S, 0.13, 0.09), (0,  half - 0.065, 0), steel, bevel_w=0.014)
    add_box("JaliFrame_W", (0.13, S - 0.24, 0.09), (-half + 0.065, 0, 0), steel, bevel_w=0.014)
    add_box("JaliFrame_E", (0.13, S - 0.24, 0.09), ( half - 0.065, 0, 0), steel, bevel_w=0.014)
    add_box("JaliHazardLip", (S - 0.30, 0.055, 0.095), (0, -half + 0.065, 0.008), hazard, bevel_w=0.004)

    for i in range(9):
        py = -0.84 + i * 0.21
        add_box(f"JaliSlat_{i}", (S - 0.26, 0.046, 0.088), (0, py, 0), steel, rot=(0.46, 0, 0), bevel_w=0.007)

    for rx in (-0.48, 0.48):
        add_box(f"JaliRib_{rx}", (0.068, S - 0.20, 0.082), (rx, 0, -0.012), obsidian, bevel_w=0.009)
    for gx, gy in [(-0.96, -0.96), (0.96, -0.96), (-0.96, 0.96), (0.96, 0.96)]:
        add_box(f"JaliGusset_{gx}_{gy}", (0.26, 0.26, 0.032), (gx, gy, 0.04), obsidian, bevel_w=0.008)

    for hx in (-0.52, 0.52):
        add_cyl(f"JaliHandleBar_{hx}", 0.018, 0.34, (hx, -0.92, 0.105), brass, rot=(0, math.pi / 2, 0), verts=12)
        for ox in (-0.15, 0.15):
            add_cyl(f"JaliHandlePost_{hx}_{ox}", 0.016, 0.075, (hx + ox, -0.92, 0.07), obsidian, verts=10)

    # 4 separate removable hex corner bolts (animated independently in Babylon.js!)
    for idx, (bx, by) in enumerate([(-0.98, -0.98), (0.98, -0.98), (-0.98, 0.98), (0.98, 0.98)]):
        add_cyl(f"jali_bolt_{idx}", 0.062, 0.065, (bx, by, 0.072), brass, verts=6)
        add_cyl(f"jali_washer_{idx}", 0.084, 0.018, (bx, by, 0.052), obsidian, verts=16)

    save_and_export("roof_jali", os.path.join("interactive", "roof_jali.glb"))


# ── 2. Rooftop Hatch Frame (Curbed beveled steel collar + forged anchor bar + bmesh flange rivets) ──
def build_hatch_frame():
    clear_scene()
    obsidian = make_image_tex_pbr("HatchObsidian", (0.055, 0.058, 0.065), rough_val=0.45, metal_val=0.72, pattern="brushed", seed=11)
    steel = make_image_tex_pbr("HatchSteel", (0.20, 0.23, 0.28), rough_val=0.30, metal_val=0.88, pattern="brushed", seed=12)
    hazard = make_image_tex_pbr("HatchHazard", (1.0, 0.83, 0.0), rough_val=0.48, metal_val=0.14, pattern="hazard", seed=13)
    brass = make_image_tex_pbr("HatchBrass", (0.86, 0.66, 0.24), rough_val=0.22, metal_val=0.94, pattern="brushed", seed=14)

    add_box("HatchCurb_S", (2.72, 0.26, 0.36), (0, -1.23, 0.18), obsidian, bevel_w=0.022)
    add_box("HatchCurb_N", (2.72, 0.26, 0.36), (0,  1.23, 0.18), obsidian, bevel_w=0.022)
    add_box("HatchCurb_W", (0.26, 2.22, 0.36), (-1.23, 0, 0.18), obsidian, bevel_w=0.022)
    add_box("HatchCurb_E", (0.26, 2.22, 0.36), ( 1.23, 0, 0.18), obsidian, bevel_w=0.022)

    add_box("HatchLip_S", (2.82, 0.10, 0.06), (0, -1.33, 0.36), hazard, bevel_w=0.006)
    add_box("HatchLip_N", (2.82, 0.10, 0.06), (0,  1.33, 0.36), hazard, bevel_w=0.006)
    add_box("HatchLip_W", (0.10, 2.56, 0.06), (-1.33, 0, 0.36), hazard, bevel_w=0.006)
    add_box("HatchLip_E", (0.10, 2.56, 0.06), ( 1.33, 0, 0.36), hazard, bevel_w=0.006)

    add_cyl("HatchAnchorBar", 0.056, 2.26, (0, 0.72, 0.24), steel, rot=(0, math.pi / 2, 0), verts=18)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.11, minor_radius=0.026, location=(0, 0.72, 0.20),
        rotation=(0, math.pi / 2, 0), major_segments=24, minor_segments=12
    )
    dring = bpy.context.active_object
    dring.name = "HatchAnchorDRing"
    bevel_and_uv(dring, width=0.0, segments=1)
    dring.data.materials.append(brass)

    for ax in (-1.08, 1.08):
        add_box(f"HatchLug_{ax}", (0.12, 0.20, 0.22), (ax, 0.72, 0.24), brass, bevel_w=0.012)
        add_chamfer_rivet_ring(f"HatchFlangeRivets_{ax}", (ax, 0.72, 0.36), 0.055, 4, 0.012, steel)

    for rx in (-1.15, -0.38, 0.38, 1.15):
        for ry in (-1.23, 1.23):
            add_cyl(f"HatchBolt_{rx}_{ry}", 0.032, 0.04, (rx, ry, 0.37), brass, verts=6)

    save_and_export("hatch_frame", os.path.join("architecture", "hatch_frame.glb"))


# ── 3. Real 3-Strand Helical Braided Hemp Rope ("Rassi") Segment ──
def build_braided_rope_segment():
    clear_scene()
    hemp = make_image_tex_pbr("RassiHemp", (0.76, 0.56, 0.29), rough_val=0.88, metal_val=0.0, pattern="hemp", seed=21)
    grip = make_image_tex_pbr("RassiGripBand", (0.08, 0.085, 0.095), rough_val=0.72, metal_val=0.08, pattern="brushed", seed=22)

    seg_len = 0.62
    helix_r = 0.032
    strand_r = 0.027
    twists = 1.65
    steps = 22

    for s_idx in range(3):
        phase = (s_idx / 3.0) * math.pi * 2.0
        curve_data = bpy.data.curves.new(f"StrandCurve_{s_idx}", type='CURVE')
        curve_data.dimensions = '3D'
        curve_data.bevel_depth = strand_r
        curve_data.bevel_resolution = 4

        spline = curve_data.splines.new('POLY')
        spline.points.add(steps)
        for i in range(steps + 1):
            t = i / steps
            ang = phase + t * twists * math.pi * 2.0
            px = math.cos(ang) * helix_r
            py = math.sin(ang) * helix_r
            pz = -t * seg_len
            spline.points[i].co = (px, py, pz, 1.0)

        obj = bpy.data.objects.new(f"RassiStrand_{s_idx}", curve_data)
        bpy.context.collection.objects.link(obj)
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.convert(target='MESH')
        bevel_and_uv(obj, width=0.0, segments=1)
        obj.data.materials.append(hemp)

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.060, minor_radius=0.011, location=(0, 0, -seg_len * 0.5),
        major_segments=20, minor_segments=10
    )
    collar = bpy.context.active_object
    collar.name = "RassiCollar"
    bevel_and_uv(collar, width=0.0, segments=1)
    collar.data.materials.append(grip)

    save_and_export("rassi_segment", os.path.join("interactive", "rassi_segment.glb"))


# ── 4. Enterprise 42U Dual-Bay Server Rack ──
def build_server_rack():
    clear_scene()
    obsidian = make_image_tex_pbr("RackObsidian", (0.055, 0.06, 0.072), rough_val=0.38, metal_val=0.72, pattern="brushed", seed=31)
    mesh_mat = make_image_tex_pbr("RackMesh", (0.12, 0.14, 0.18), rough_val=0.42, metal_val=0.80, pattern="mesh", seed=32)
    brass = make_image_tex_pbr("RackBrass", (0.86, 0.66, 0.24), rough_val=0.22, metal_val=0.92, pattern="brushed", seed=33)
    led_red = make_image_tex_pbr("RackLedRed", (0.96, 0.24, 0.36), rough_val=0.2, metal_val=0.1, emit_rgb=(0.96, 0.24, 0.36), emit_str=3.5, seed=34)
    led_yel = make_image_tex_pbr("RackLedYel", (1.0, 0.83, 0.0), rough_val=0.2, metal_val=0.1, emit_rgb=(1.0, 0.83, 0.0), emit_str=3.2, seed=35)
    led_grn = make_image_tex_pbr("RackLedGrn", (0.13, 0.78, 0.38), rough_val=0.2, metal_val=0.1, emit_rgb=(0.13, 0.78, 0.38), emit_str=3.2, seed=36)

    add_box("RackBody", (2.15, 0.96, 2.38), (0, 0, 1.24), obsidian, bevel_w=0.024)
    add_box("RackPlinth", (2.22, 1.02, 0.10), (0, 0, 0.05), brass, bevel_w=0.01)
    add_box("RackCrown", (2.22, 1.02, 0.09), (0, 0, 2.45), brass, bevel_w=0.01)

    for bx in (-0.52, 0.52):
        add_box(f"RackDoor_{bx}", (0.96, 0.05, 2.18), (bx, -0.49, 1.24), mesh_mat, bevel_w=0.012)
        add_box(f"RackHandle_{bx}", (0.04, 0.04, 0.34), (bx + (0.36 if bx < 0 else -0.36), -0.54, 1.24), brass, bevel_w=0.008)
        for r in range(8):
            bz = 0.32 + r * 0.25
            add_box(f"Blade_{bx}_{r}", (0.86, 0.04, 0.17), (bx, -0.47, bz), obsidian, bevel_w=0.005)
            lmat = led_yel if (r % 3 == 0) else led_grn if (r % 3 == 1) else led_red
            add_box(f"Led_{bx}_{r}", (0.14, 0.02, 0.024), (bx - 0.26, -0.515, bz), lmat, bevel_w=0.0)

    for dx in (-0.65, 0.65):
        add_cyl(f"RackDuct_{dx}", 0.075, 0.42, (dx, 0.25, 2.68), obsidian, verts=12)
        add_chamfer_rivet_ring(f"RackDuctFlange_{dx}", (dx, 0.25, 2.49), 0.095, 6, 0.011, brass)

    save_and_export("server_rack", os.path.join("furniture", "server_rack.glb"))


# ── 5. Realistic Corporate Extraction Data Console Kiosk ──
def build_data_console():
    clear_scene()
    obsidian = make_image_tex_pbr("ConObsidian", (0.06, 0.065, 0.075), rough_val=0.32, metal_val=0.68, pattern="brushed", seed=41)
    brass = make_image_tex_pbr("ConBrass", (0.88, 0.68, 0.24), rough_val=0.22, metal_val=0.92, pattern="brushed", seed=42)
    screen = make_image_tex_pbr("ConScreen", (0.05, 0.08, 0.12), rough_val=0.14, metal_val=0.08, pattern="screen", emit_rgb=(0.95, 0.80, 0.12), emit_str=0.85, seed=43)
    keys = make_image_tex_pbr("ConKeys", (0.14, 0.15, 0.18), rough_val=0.55, metal_val=0.35, pattern="mesh", seed=44)

    add_box("ConBase", (1.16, 0.78, 0.10), (0, 0, 0.05), brass, bevel_w=0.014)
    add_box("ConPed", (1.02, 0.64, 0.92), (0, 0, 0.56), obsidian, bevel_w=0.022)
    add_box("ConWaist", (1.08, 0.70, 0.05), (0, 0, 1.03), brass, bevel_w=0.008)

    add_box("ConDeck", (1.02, 0.44, 0.06), (0, -0.18, 1.08), obsidian, rot=(0.24, 0, 0), bevel_w=0.010)
    add_box("ConKeyboard", (0.72, 0.24, 0.025), (0, -0.20, 1.11), keys, rot=(0.24, 0, 0), bevel_w=0.004)

    for side in (-1, 1):
        add_box(f"ConArm_{side}", (0.05, 0.05, 0.34), (side * 0.26, 0.18, 1.24), brass, bevel_w=0.006)
        add_box(f"ConMonFrame_{side}", (0.62, 0.04, 0.38), (side * 0.30, 0.16, 1.46), obsidian, rot=(0.14, 0, side * -0.18), bevel_w=0.009)
        add_box(f"ConMonScr_{side}", (0.56, 0.02, 0.32), (side * 0.30, 0.135, 1.46), screen, rot=(0.14, 0, side * -0.18), bevel_w=0.0)

    save_and_export("data_console", os.path.join("furniture", "data_console.glb"))


if __name__ == "__main__":
    print("=== BLACKVAULT BLENDER 5.2 FULL PBR ASSET PIPELINE v2 START ===")
    build_roof_jali()
    build_hatch_frame()
    build_braided_rope_segment()
    build_server_rack()
    build_data_console()
    print("=== ALL 5 .BLEND + .GLB ASSETS EXPORTED WITH NORMAL + ORM + AO ===")
