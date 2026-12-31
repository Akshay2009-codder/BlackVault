"""
BLACKVAULT — Shared Blender 5.3 PBR Texture, Material & BMesh Utility Library
Produces clean, crisp, game-ready glTF 2.0 PBR materials (Base Color sRGB, packed ORM
[R=AO, G=Roughness, B=Metallic] Non-Color, OpenGL Tangent Normal Non-Color) with ZERO
crumpled height noise.

Coordinate Convention (BlackVault Three.js r188 adapter):
  Blender (x, y, z) with export_yup=True  ==>  BlackVault (x, z, y)
    - Blender +Z  => BlackVault +Y (UP), z=0 is exact ground contact.
    - Blender -Y  => BlackVault -Z (front toward south / viewer when rotY=0).
    - Blender +Y  => BlackVault +Z (forward direction for vehicles/characters facing +Z).
"""

import math
import os
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLEND_DIR = os.path.join(ROOT_DIR, "assets", "blender", "source_files")
PUB_MODELS = os.path.join(ROOT_DIR, "frontend", "public", "assets", "models")

SUBDIRS = [
    BLEND_DIR,
    os.path.join(PUB_MODELS, "interactive"),
    os.path.join(PUB_MODELS, "architecture"),
    os.path.join(PUB_MODELS, "furniture"),
    os.path.join(PUB_MODELS, "vehicles"),
    os.path.join(PUB_MODELS, "characters"),
    os.path.join(PUB_MODELS, "exterior"),
]
for _d in SUBDIRS:
    os.makedirs(_d, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def _tileable_value_noise(size, freq, seed=0):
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
    a, b = grid[iy0, ix0], grid[iy0, ix1]
    c, d = grid[iy1, ix0], grid[iy1, ix1]
    return (a * (1.0 - fx) + b * fx) * (1.0 - fy) + (c * (1.0 - fx) + d * fx) * fy


def tileable_fbm(size, base_freq=4, octaves=4, seed=11):
    total = np.zeros((size, size), dtype=np.float32)
    amp = 0.5
    norm = 0.0
    for o in range(octaves):
        freq = base_freq * (1 << o)
        if freq >= size:
            break
        total += amp * _tileable_value_noise(size, freq, seed + o * 37)
        norm += amp
        amp *= 0.5
    return total / max(norm, 1e-6)


def height_to_normal_rgba(height, strength=1.5):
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
    nx, ny, nz = -dx, dy, np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgba = np.ones((h.shape[0], h.shape[1], 4), dtype=np.float32)
    rgba[..., 0] = np.clip(nx * inv_len * 0.5 + 0.5, 0.0, 1.0)
    rgba[..., 1] = np.clip(ny * inv_len * 0.5 + 0.5, 0.0, 1.0)
    rgba[..., 2] = np.clip(nz * inv_len * 0.5 + 0.5, 0.0, 1.0)
    return rgba


def _get_or_create_gltf_ao_group():
    name = "glTF Material Output"
    if name in bpy.data.node_groups:
        return bpy.data.node_groups[name]
    ng = bpy.data.node_groups.new(name, "ShaderNodeTree")
    if hasattr(ng, "interface"):
        ng.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    else:
        ng.inputs.new("NodeSocketFloat", "Occlusion")
    return ng


def new_packed_image(name, rgba, colorspace="sRGB", alpha=False):
    h, w = rgba.shape[0], rgba.shape[1]
    img = bpy.data.images.new(name, width=w, height=h, alpha=alpha)
    try:
        img.colorspace_settings.name = colorspace
    except Exception:
        pass
    img.pixels.foreach_set(np.ascontiguousarray(rgba, dtype=np.float32).ravel())
    img.pack()
    return img


def make_pbr_mat(
    name,
    base_rgb,
    rough_val=0.45,
    metal_val=0.10,
    pattern="smooth_metal",
    size=256,
    emit_rgb=None,
    emit_str=0.0,
    alpha_val=1.0,
    seed=7,
    coat=0.0,
    coat_rough=0.12,
    double_sided=False,
    use_alpha_blend=False,
):
    """Creates a clean, artifact-free PBR Principled BSDF material exported cleanly to glTF 2.0."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    mat.use_backface_culling = not double_sided
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Clean flat/glass/emissive shortcut when no texture is needed
    if pattern in ("glass", "solid", "emissive"):
        bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = rough_val
        bsdf.inputs["Metallic"].default_value = metal_val
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.58
        if coat > 0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
            bsdf.inputs["Coat Roughness"].default_value = coat_rough
        if alpha_val < 0.999:
            bsdf.inputs["Alpha"].default_value = alpha_val
            if hasattr(mat, "blend_method"):
                mat.blend_method = "BLEND"
        if emit_rgb and emit_str > 0:
            bsdf.inputs["Emission Color"].default_value = (*emit_rgb, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emit_str
        return mat

    t = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    vy, ux = np.meshgrid(t, t, indexing="ij")
    fbm_m = tileable_fbm(size, base_freq=4, octaves=4, seed=seed)
    fbm_f = tileable_fbm(size, base_freq=16, octaves=3, seed=seed + 97)
    aniso = tileable_fbm(size, base_freq=8, octaves=3, seed=seed + 211)
    aniso = np.repeat(np.mean(aniso, axis=1, keepdims=True), size, axis=1) * 0.72 + aniso * 0.28

    br, bg, bb = base_rgb
    albedo = np.ones((size, size, 4), dtype=np.float32)
    height = np.full((size, size), 0.5, dtype=np.float32)
    ao = np.ones((size, size), dtype=np.float32)
    rough = np.full((size, size), rough_val, dtype=np.float32)
    metal = np.full((size, size), metal_val, dtype=np.float32)
    n_strength = 0.8

    if pattern == "brushed":
        # Ultra-clean fine horizontal brushed aluminum / brass / steel
        streak = 0.5 + 0.5 * np.sin((vy * 140.0 + fbm_m * 0.8) * math.pi * 2.0)
        shade = 0.93 + 0.08 * aniso + 0.03 * (streak - 0.5)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * shade, bg * shade, bb * shade
        height = 0.55 * aniso + 0.30 * streak + 0.15 * fbm_f
        ao = 0.92 + 0.08 * np.clip(height, 0.0, 1.0)
        rough = np.clip(rough_val + (aniso - 0.5) * 0.09 + (0.5 - streak) * 0.04, 0.06, 0.92)
        metal = np.full_like(metal, metal_val)
        n_strength = 0.55

    elif pattern == "smooth_metal":
        # Painted / anodized architectural aluminum or automotive chassis panel
        shade = 0.95 + 0.07 * fbm_m + 0.03 * (fbm_f - 0.5)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * shade, bg * shade, bb * shade
        height = 0.5 + 0.08 * fbm_m + 0.04 * fbm_f
        ao = 0.94 + 0.06 * fbm_m
        rough = np.clip(rough_val + (fbm_m - 0.5) * 0.08, 0.06, 0.92)
        metal = np.full_like(metal, metal_val)
        n_strength = 0.35

    elif pattern == "panel_seam":
        # Sleek aviation / automotive / architectural satin panels (whisper-subtle hairline seams, zero chunky rivets!)
        px = (ux * 2.0) % 1.0
        py = (vy * 2.0) % 1.0
        edge = np.minimum(np.minimum(px, 1.0 - px), np.minimum(py, 1.0 - py))
        seam = edge < 0.008
        bevel = np.clip((edge - 0.008) / 0.02, 0.0, 1.0)
        tone = np.where(seam, 0.80, 0.96 + 0.05 * fbm_m)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * tone, bg * tone, bb * tone
        height = np.where(seam, 0.36, 0.50 + 0.06 * bevel + 0.03 * fbm_f)
        ao = np.where(seam, 0.78, 0.95 + 0.05 * bevel)
        rough = np.clip(np.where(seam, rough_val + 0.14, rough_val + (fbm_m - 0.5) * 0.05), 0.10, 0.90)
        n_strength = 0.42

    elif pattern == "walnut":
        # Refined straight quarter-sawn walnut wood grain (zero zebra waves!)
        grain = 0.5 + 0.5 * np.sin((ux * 10.0 + fbm_m * 0.55) * math.pi * 2.0)
        pores = 0.5 + 0.5 * np.sin((ux * 52.0 + fbm_f * 0.4) * math.pi * 2.0)
        tone = 0.88 + 0.12 * grain + 0.04 * pores + 0.04 * (fbm_m - 0.5)
        albedo[..., 0] = br * tone
        albedo[..., 1] = bg * (tone * 0.98)
        albedo[..., 2] = bb * (tone * 0.94)
        height = 0.50 + 0.12 * grain + 0.08 * pores
        ao = 0.92 + 0.08 * grain
        rough = np.clip(rough_val + (0.5 - grain) * 0.08, 0.24, 0.72)
        metal = np.zeros_like(metal)
        n_strength = 0.28

    elif pattern == "marble":
        # Honed veined architectural marble / travertine
        warp = fbm_m * 2.4 + fbm_f * 0.65
        vein1 = np.power(np.clip(1.0 - np.abs(np.sin((ux * 2.0 + vy * 1.4 + warp) * math.pi)), 0.0, 1.0), 12.0)
        vein2 = np.power(np.clip(1.0 - np.abs(np.sin((ux * 3.5 - vy * 2.2 + warp * 1.3) * math.pi)), 0.0, 1.0), 18.0)
        vein = np.clip(vein1 * 0.65 + vein2 * 0.45, 0.0, 1.0)
        tone = 0.92 + 0.10 * (fbm_m - 0.5)
        vr, vg, vb = br * 0.55 + 0.12, bg * 0.52 + 0.10, bb * 0.48 + 0.08
        albedo[..., 0] = br * tone * (1.0 - vein * 0.65) + vr * (vein * 0.65)
        albedo[..., 1] = bg * tone * (1.0 - vein * 0.65) + vg * (vein * 0.65)
        albedo[..., 2] = bb * tone * (1.0 - vein * 0.65) + vb * (vein * 0.65)
        height = 0.52 + 0.08 * fbm_m - 0.08 * vein
        ao = 0.90 + 0.10 * (1.0 - vein * 0.5)
        rough = np.clip(rough_val + (fbm_m - 0.5) * 0.10 + vein * 0.14, 0.06, 0.90)
        metal = np.zeros_like(metal)
        n_strength = 0.42

    elif pattern == "leather":
        # Rich satin-matte architectural upholstery leather (zero shiny cowhide blotches!)
        pebble = tileable_fbm(size, base_freq=24, octaves=3, seed=seed + 53)
        tone = 0.94 + 0.06 * fbm_m + 0.04 * (pebble - 0.5)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * tone, bg * tone, bb * tone
        height = 0.50 + 0.14 * pebble + 0.06 * fbm_m
        ao = 0.92 + 0.08 * pebble
        rough = np.clip(max(0.46, rough_val) + (0.5 - pebble) * 0.06, 0.44, 0.64)
        metal = np.zeros_like(metal)
        n_strength = 0.32

    elif pattern == "fabric":
        # Sleek matte tactical ballistic nylon / acoustic felt (subtle fine weave, zero plaid!)
        wx = 0.5 + 0.5 * np.sin(ux * 96.0 * math.pi * 2.0)
        wy = 0.5 + 0.5 * np.sin(vy * 96.0 * math.pi * 2.0)
        weave = 0.5 * (wx + wy)
        tone = 0.94 + 0.05 * weave + 0.05 * (fbm_m - 0.5)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * tone, bg * tone, bb * tone
        height = 0.48 + 0.08 * weave + 0.06 * fbm_f
        ao = 0.92 + 0.08 * weave
        rough = np.clip(max(0.72, rough_val) + (0.5 - weave) * 0.06, 0.68, 0.92)
        metal = np.zeros_like(metal)
        n_strength = 0.25

    elif pattern == "carbon":
        # Sleek subtle dark stealth composite / kevlar armor finish (zero loud checkerboard!)
        d1 = ((ux * 48.0 + vy * 48.0) % 1.0)
        twill = 0.5 + 0.5 * np.sin(d1 * math.pi * 2.0)
        cross = ((ux * 48.0 - vy * 48.0) % 1.0) > 0.5
        shade = np.where(cross, 0.92 + 0.08 * twill, 1.02 - 0.08 * twill)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * shade, bg * shade, bb * shade
        height = 0.46 + 0.08 * np.where(cross, twill, 1.0 - twill)
        ao = 0.92 + 0.08 * height
        rough = np.clip(rough_val + (0.5 - height) * 0.08, 0.28, 0.54)
        metal = np.full_like(metal, 0.34)
        n_strength = 0.30

    elif pattern == "hemp":
        twist = np.sin((ux * 10.0 + vy * 20.0) * math.pi * 2.0)
        sub = np.sin((ux * 36.0 - vy * 24.0 + fbm_m * 0.6) * math.pi * 2.0)
        strand = 0.5 + 0.5 * twist
        fiber = 0.72 + 0.22 * strand + 0.08 * sub + 0.10 * (fbm_f - 0.5)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * fiber, bg * fiber, bb * fiber
        height = 0.55 * strand + 0.25 * (0.5 + 0.5 * sub) + 0.20 * fbm_f
        ao = 0.58 + 0.42 * np.power(np.clip(strand, 0.0, 1.0), 0.7)
        rough = np.clip(0.86 + (0.5 - fbm_f) * 0.12, 0.72, 0.99)
        metal = np.zeros_like(metal)
        n_strength = 3.8

    elif pattern == "hazard":
        stripe = ((ux * 8.0 + vy * 8.0) % 1.0) < 0.5
        scuff = np.clip((fbm_m * 0.65 + fbm_f * 0.35 - 0.72) * 5.0, 0.0, 1.0)
        sr = np.where(stripe, br, 0.05)
        sg = np.where(stripe, bg, 0.052)
        sb = np.where(stripe, bb, 0.058)
        albedo[..., 0] = sr * (1.0 - scuff * 0.55) + 0.28 * (scuff * 0.55)
        albedo[..., 1] = sg * (1.0 - scuff * 0.55) + 0.29 * (scuff * 0.55)
        albedo[..., 2] = sb * (1.0 - scuff * 0.55) + 0.32 * (scuff * 0.55)
        height = 0.55 * stripe.astype(np.float32) * (1.0 - scuff * 0.5) + 0.45 * fbm_f
        ao = 0.86 + 0.14 * height
        rough = np.clip(np.where(stripe, rough_val, rough_val + 0.10) - scuff * 0.20, 0.18, 0.90)
        metal = np.clip(metal_val + scuff * 0.65, 0.0, 1.0)
        n_strength = 1.4

    elif pattern == "mesh":
        gx = (ux * 48.0) % 1.0
        gy = (vy * 48.0) % 1.0
        dist = np.hypot(gx - 0.5, gy - 0.5)
        hole = dist < 0.24
        bevel = np.clip((dist - 0.20) / 0.14, 0.0, 1.0)
        s = np.where(hole, 0.28, 0.96 + 0.05 * fbm_f)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * s, bg * s, bb * s
        height = bevel * 0.42 + 0.30
        ao = np.where(hole, 0.42, 0.88 + 0.12 * bevel)
        rough = np.clip(np.where(hole, 0.82, rough_val), 0.22, 0.92)
        metal = np.clip(np.where(hole, metal_val * 0.35, metal_val), 0.0, 1.0)
        n_strength = 0.95

    elif pattern == "louver":
        slat = (vy * 24.0) % 1.0
        slot = slat < 0.28
        tone = np.where(slot, 0.22, 0.78 + 0.28 * slat)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * tone, bg * tone, bb * tone
        height = np.where(slot, 0.08, 0.35 + 0.62 * slat)
        ao = np.where(slot, 0.26, 0.74 + 0.26 * slat)
        rough = np.clip(np.where(slot, 0.88, rough_val), 0.20, 0.96)
        n_strength = 3.5

    elif pattern == "tire_tread":
        chevron = np.abs(ux - 0.5) * 4.0 + vy * 16.0
        groove = ((chevron % 1.0) < 0.20) | (np.abs(ux - 0.5) < 0.04)
        tone = np.where(groove, 0.62, 0.96 + 0.04 * fbm_f)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * tone, bg * tone, bb * tone
        height = np.where(groove, 0.34, 0.66 + 0.04 * fbm_f)
        ao = np.where(groove, 0.65, 0.94)
        rough = np.clip(np.where(groove, 0.94, rough_val), 0.76, 0.99)
        metal = np.zeros_like(metal)
        n_strength = 0.95

    elif pattern == "bark":
        furrow = np.sin((ux * 18.0 + fbm_m * 3.8) * math.pi * 2.0) * 0.5 + 0.5
        ridge = np.power(furrow, 0.65)
        tone = 0.62 + 0.42 * ridge + 0.14 * (fbm_f - 0.5)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * tone, bg * (tone * 0.95), bb * (tone * 0.88)
        height = 0.65 * ridge + 0.35 * fbm_f
        ao = 0.52 + 0.48 * ridge
        rough = np.clip(0.88 + (0.5 - ridge) * 0.12, 0.76, 0.99)
        metal = np.zeros_like(metal)
        n_strength = 3.2

    elif pattern == "solar":
        gx = (ux * 8.0) % 1.0
        gy = (vy * 16.0) % 1.0
        cell_gap = (gx < 0.04) | (gy < 0.05)
        bus = (np.abs(gx - 0.5) < 0.015)
        sub_line = ((gy * 6.0) % 1.0) < 0.06
        albedo[..., 0] = np.where(cell_gap, 0.72, np.where(bus, 0.68, br * (0.9 + 0.18 * fbm_m)))
        albedo[..., 1] = np.where(cell_gap, 0.76, np.where(bus, 0.72, bg * (0.9 + 0.18 * fbm_m)))
        albedo[..., 2] = np.where(cell_gap, 0.80, np.where(bus, 0.76, bb * (0.9 + 0.22 * fbm_m)))
        albedo[..., :3] += sub_line[..., None].astype(np.float32) * 0.04
        height = np.where(cell_gap, 0.35, 0.62)
        ao = np.where(cell_gap, 0.72, 1.0)
        rough = np.clip(np.where(cell_gap, 0.42, 0.08), 0.05, 0.75)
        metal = np.where(cell_gap | bus, 0.88, 0.42)
        n_strength = 0.8

    elif pattern == "concrete":
        px = (ux * 2.0) % 1.0
        py = (vy * 2.0) % 1.0
        seam = (px < 0.012) | (py < 0.012)
        tone = np.where(seam, 0.72, 0.90 + 0.14 * fbm_m + 0.06 * (fbm_f - 0.5))
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * tone, bg * tone, bb * tone
        height = np.where(seam, 0.22, 0.56 + 0.12 * fbm_m + 0.08 * fbm_f)
        ao = np.where(seam, 0.62, 0.90 + 0.10 * fbm_m)
        rough = np.clip(np.where(seam, 0.94, rough_val + (fbm_m - 0.5) * 0.14), 0.52, 0.98)
        metal = np.zeros_like(metal)
        n_strength = 1.1

    elif pattern == "screen":
        px = (ux * size).astype(np.int32)
        py = (vy * size).astype(np.int32)
        hdr = vy > 0.86
        grid = (px % 32 == 0) | (py % 32 == 0)
        bar_h = 0.18 + 0.48 * np.abs(np.sin(ux * 16.0 + 0.35))
        bar = (ux > 0.08) & (ux < 0.58) & (vy > 0.14) & (vy < bar_h) & ((px % 24) < 14)
        code = (ux > 0.63) & (ux < 0.92) & (vy > 0.18) & (vy < 0.80) & ((py % 20) < 6) & (np.sin(ux * 19.0 + py * 0.3) > -0.15)
        wave = (ux > 0.08) & (ux < 0.58) & (np.abs(vy - (0.74 + 0.05 * np.sin(ux * 34.0))) < 0.012)
        accent_bar = hdr & (vy > 0.97)
        albedo[..., 0] = np.where(accent_bar, 1.0, np.where(bar, 0.98, np.where(wave, 0.22, np.where(code, 0.36, np.where(hdr, 0.07, np.where(grid, 0.055, br))))))
        albedo[..., 1] = np.where(accent_bar, 0.83, np.where(bar, 0.82, np.where(wave, 0.88, np.where(code, 0.78, np.where(hdr, 0.095, np.where(grid, 0.11, bg))))))
        albedo[..., 2] = np.where(accent_bar, 0.0, np.where(bar, 0.12, np.where(wave, 0.98, np.where(code, 0.98, np.where(hdr, 0.14, np.where(grid, 0.17, bb))))))
        height = np.full_like(height, 0.5)
        ao = np.ones_like(ao)
        rough = np.full_like(rough, 0.08)
        metal = np.full_like(metal, 0.06)
        n_strength = 0.0

    elif pattern == "skyscraper":
        # Realistic architectural curtain-wall glazing with spandrels, mullions, mech floors & warm interior bays
        row_f = vy * 24.0
        col_f = ux * 12.0
        row_i = np.floor(row_f).astype(np.int32)
        col_i = np.floor(col_f).astype(np.int32)
        ry = row_f - row_i
        rx = col_f - col_i
        is_mech = (row_i == 0) | (row_i == 11) | (row_i == 21)
        is_spandrel = (ry < 0.24) | is_mech
        is_mul = (rx < 0.08) | (rx > 0.92)
        # deterministic pseudo-random per bay
        h_bay = np.sin(row_i * 12.9898 + col_i * 78.233 + seed) * 43758.5453
        h_bay = h_bay - np.floor(h_bay)
        lit_warm = (~is_spandrel) & (~is_mul) & (h_bay > 0.76)
        lit_cool = (~is_spandrel) & (~is_mul) & (h_bay > 0.54) & (h_bay <= 0.76)
        albedo[..., 0] = np.where(is_mech, 0.08, np.where(is_spandrel | is_mul, 0.12, np.where(lit_warm, 0.86, np.where(lit_cool, 0.42, br))))
        albedo[..., 1] = np.where(is_mech, 0.09, np.where(is_spandrel | is_mul, 0.14, np.where(lit_warm, 0.70, np.where(lit_cool, 0.58, bg))))
        albedo[..., 2] = np.where(is_mech, 0.12, np.where(is_spandrel | is_mul, 0.18, np.where(lit_warm, 0.46, np.where(lit_cool, 0.76, bb))))
        height = np.where(is_spandrel | is_mul, 0.78, 0.25)
        ao = np.where(is_spandrel | is_mul, 0.95, 0.68)
        rough = np.where(is_spandrel | is_mul, 0.44, 0.08)
        metal = np.where(is_spandrel | is_mul, 0.72, 0.86)
        n_strength = 1.6

    elif pattern == "leaf_cluster":
        # Alpha-cutout organic botanical foliage spray (cluster of ~14 overlapping pointed leaves!)
        albedo = np.zeros((size, size, 4), dtype=np.float32)
        rng = np.random.default_rng(seed)
        alpha = np.zeros((size, size), dtype=np.float32)
        col_r = np.zeros((size, size), dtype=np.float32)
        col_g = np.zeros((size, size), dtype=np.float32)
        col_b = np.zeros((size, size), dtype=np.float32)
        ht = np.full((size, size), 0.5, dtype=np.float32)
        for i in range(18):
            ang = (i / 18.0) * math.pi * 2.0 + rng.uniform(-0.22, 0.22)
            rad = rng.uniform(0.06, 0.30)
            cx = 0.5 + math.cos(ang) * rad
            cy = 0.5 + math.sin(ang) * rad
            la = rng.uniform(0.11, 0.18)
            lb = la * rng.uniform(0.45, 0.62)
            dx = ux - cx
            dy = vy - cy
            ca, sa = math.cos(ang), math.sin(ang)
            lx = dx * ca + dy * sa
            ly = -dx * sa + dy * ca
            # Pointed almond leaf SDF
            t_l = (lx / la)
            mask = (np.abs(t_l) < 1.0) & (np.abs(ly) < lb * np.power(np.clip(1.0 - t_l * t_l, 0.0, 1.0), 0.72))
            shade = rng.uniform(0.76, 1.18) * (0.85 + 0.30 * np.clip(0.5 + t_l * 0.5, 0.0, 1.0))
            col_r = np.where(mask, br * shade, col_r)
            col_g = np.where(mask, bg * shade, col_g)
            col_b = np.where(mask, bb * shade, col_b)
            ht = np.where(mask, 0.45 + 0.45 * (1.0 - np.abs(ly) / max(lb, 1e-4)), ht)
            alpha = np.where(mask, 1.0, alpha)
        albedo[..., 0] = np.clip(col_r, 0.0, 1.0)
        albedo[..., 1] = np.clip(col_g, 0.0, 1.0)
        albedo[..., 2] = np.clip(col_b, 0.0, 1.0)
        albedo[..., 3] = alpha
        img_a = new_packed_image(f"{name}_rgba", albedo, "sRGB", alpha=True)
        tex_a = nt.nodes.new("ShaderNodeTexImage")
        tex_a.image = img_a
        nt.links.new(tex_a.outputs["Color"], bsdf.inputs["Base Color"])
        nt.links.new(tex_a.outputs["Alpha"], bsdf.inputs["Alpha"])
        bsdf.inputs["Roughness"].default_value = rough_val
        bsdf.inputs["Metallic"].default_value = 0.0
        if "Subsurface Weight" in bsdf.inputs:
            bsdf.inputs["Subsurface Weight"].default_value = 0.25
        if hasattr(mat, "blend_method"):
            mat.blend_method = "CLIP"
        if hasattr(mat, "alpha_threshold"):
            mat.alpha_threshold = 0.45
        mat.use_backface_culling = False
        return mat

    else:
        shade = 0.92 + 0.14 * fbm_m + 0.04 * (fbm_f - 0.5)
        albedo[..., 0], albedo[..., 1], albedo[..., 2] = br * shade, bg * shade, bb * shade
        height = 0.65 * fbm_m + 0.35 * fbm_f
        ao = 0.86 + 0.14 * height
        rough = np.clip(rough_val + (fbm_m - 0.5) * 0.14, 0.08, 0.96)
        metal = np.full_like(metal, metal_val)
        n_strength = 0.9

    albedo[..., :3] = np.clip(albedo[..., :3], 0.0, 1.0)
    orm = np.ones((size, size, 4), dtype=np.float32)
    orm[..., 0] = np.clip(ao, 0.0, 1.0)
    orm[..., 1] = np.clip(rough, 0.0, 1.0)
    orm[..., 2] = np.clip(metal, 0.0, 1.0)

    img_albedo = new_packed_image(f"{name}_albedo", albedo, "sRGB")
    img_orm = new_packed_image(f"{name}_orm", orm, "Non-Color")

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.image = img_albedo
    nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    tex_orm.image = img_orm
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    ao_grp = nt.nodes.new("ShaderNodeGroup")
    ao_grp.node_tree = _get_or_create_gltf_ao_group()
    ao_grp.name = "glTF Material Output"
    nt.links.new(sep.outputs["Red"], ao_grp.inputs["Occlusion"])

    if n_strength > 0.05:
        img_nrm = new_packed_image(f"{name}_normal", height_to_normal_rgba(height, strength=n_strength), "Non-Color")
        tex_nrm = nt.nodes.new("ShaderNodeTexImage")
        tex_nrm.image = img_nrm
        nrm_node = nt.nodes.new("ShaderNodeNormalMap")
        nrm_node.space = "TANGENT"
        nrm_node.inputs["Strength"].default_value = 1.0
        nt.links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
        nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.56
    if coat > 0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = coat_rough
    if emit_rgb and emit_str > 0:
        if pattern == "screen":
            nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Emission Color"])
        else:
            bsdf.inputs["Emission Color"].default_value = (*emit_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    if alpha_val < 0.999 and use_alpha_blend:
        bsdf.inputs["Alpha"].default_value = alpha_val

    return mat


def box_uv(mesh, scale=0.65):
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = mesh.vertices[mesh.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer[li].uv = (v.x * scale, v.y * scale)
            elif ax >= ay:
                uv_layer[li].uv = (v.y * scale, v.z * scale)
            else:
                uv_layer[li].uv = (v.x * scale, v.z * scale)


def finish_obj(obj, mat, bevel_w=0.0, segments=2, smooth=False, uv_scale=0.65, auto_uv=True):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    if bevel_w > 0:
        bev = obj.modifiers.new(name="Bevel", type="BEVEL")
        bev.width = bevel_w
        bev.segments = segments
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(32)
        bpy.ops.object.modifier_apply(modifier=bev.name)

    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    if auto_uv:
        box_uv(obj.data, scale=uv_scale)
    if mat is not None:
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
        else:
            obj.data.materials[0] = mat
    return obj


def add_box(name, size, loc, mat, rot=(0, 0, 0), bevel_w=0.01, segments=2, uv_scale=0.65, smooth=False, auto_uv=True):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    return finish_obj(obj, mat, bevel_w=bevel_w, segments=segments, smooth=smooth, uv_scale=uv_scale, auto_uv=auto_uv)


def add_cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=18, bevel_w=0.004, smooth=True, uv_scale=0.8):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return finish_obj(obj, mat, bevel_w=bevel_w, segments=1, smooth=smooth, uv_scale=uv_scale)


def add_cone(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), verts=18, bevel_w=0.0, smooth=True, uv_scale=0.8):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    return finish_obj(obj, mat, bevel_w=bevel_w, segments=1, smooth=smooth, uv_scale=uv_scale)


def add_torus(name, major_r, minor_r, loc, mat, rot=(0, 0, 0), maj_seg=28, min_seg=12, smooth=True):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r, minor_radius=minor_r, location=loc, rotation=rot,
        major_segments=maj_seg, minor_segments=min_seg,
    )
    obj = bpy.context.active_object
    obj.name = name
    return finish_obj(obj, mat, bevel_w=0.0, smooth=smooth)


def add_sphere(name, radius, loc, mat, scale=(1, 1, 1), segs=20, rings=12, smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    return finish_obj(obj, mat, bevel_w=0.0, smooth=smooth)


def add_tube(name, points, radius, mat, bevel_res=5, smooth=True, closed=False):
    cd = bpy.data.curves.new(f"{name}_crv", type="CURVE")
    cd.dimensions = "3D"
    cd.bevel_depth = radius
    cd.bevel_resolution = bevel_res
    cd.use_fill_caps = True
    sp = cd.splines.new("POLY")
    sp.use_cyclic_u = closed
    sp.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        sp.points[i].co = (pt[0], pt[1], pt[2], 1.0)
    obj = bpy.data.objects.new(name, cd)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    return finish_obj(obj, mat, bevel_w=0.0, smooth=smooth, uv_scale=1.2)


def add_loft(name, sections, mat, cap_ends=True, smooth=True, uv_scale=0.55):
    """Lofts a sequence of closed 3D rings (equal vertex count) into a clean solid hull mesh."""
    bm = bmesh.new()
    rings = []
    for sec in sections:
        rings.append([bm.verts.new(Vector(p)) for p in sec])
    n = len(rings[0])
    for r in range(len(rings) - 1):
        ra, rb = rings[r], rings[r + 1]
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((ra[i], ra[j], rb[j], rb[i]))
    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish_obj(obj, mat, bevel_w=0.0, smooth=smooth, uv_scale=uv_scale)


def add_rivet_ring(name, center, radius, count, rivet_r, mat, axis="Z"):
    bm = bmesh.new()
    for i in range(count):
        ang = (i / count) * math.pi * 2.0
        if axis == "Z":
            pos = Vector((center[0] + math.cos(ang) * radius, center[1] + math.sin(ang) * radius, center[2]))
            rot = Matrix.Identity(4)
        elif axis == "Y":
            pos = Vector((center[0] + math.cos(ang) * radius, center[1], center[2] + math.sin(ang) * radius))
            rot = Matrix.Rotation(math.pi / 2, 4, "X")
        else:
            pos = Vector((center[0], center[1] + math.cos(ang) * radius, center[2] + math.sin(ang) * radius))
            rot = Matrix.Rotation(math.pi / 2, 4, "Y")
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=6,
            radius1=rivet_r, radius2=rivet_r * 0.78, depth=rivet_r * 0.85,
            matrix=Matrix.Translation(pos) @ rot,
        )
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish_obj(obj, mat, bevel_w=0.0, smooth=False)


def join_by_material(objs, keep_names=None, prefix="Mesh"):
    """Merges static objects that share the same single material into minimal draw calls."""
    keep_names = set(keep_names or [])
    buckets = {}
    for o in objs:
        if o is None or o.type != "MESH" or o.name in keep_names:
            continue
        if len(o.data.materials) != 1 or o.data.materials[0] is None:
            continue
        key = o.data.materials[0].name
        buckets.setdefault(key, []).append(o)
    for mname, group in buckets.items():
        if len(group) < 2:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for g in group:
            g.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        bpy.ops.object.join()
        group[0].name = f"{prefix}_{mname}"


def save_and_export(blend_name, glb_rel_path, merge_prefix=None, keep_names=None, export_anims=False):
    if merge_prefix:
        join_by_material(list(bpy.context.scene.objects), keep_names=keep_names, prefix=merge_prefix)
    blend_path = os.path.join(BLEND_DIR, f"{blend_name}.blend")
    glb_path = os.path.join(PUB_MODELS, glb_rel_path)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.object.select_all(action="SELECT")
    kwargs = dict(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
        export_normals=True,
        export_tangents=False,
        export_texcoords=True,
        export_image_format="WEBP",
        export_image_quality=78,
        export_animations=export_anims,
    )
    if export_anims:
        kwargs["export_apply"] = False
        kwargs["export_force_sampling"] = True
        kwargs["export_animation_mode"] = "NLA_TRACKS"
    bpy.ops.export_scene.gltf(**kwargs)
    kb = os.path.getsize(glb_path) // 1024
    tris = sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == "MESH")
    print(f"[GLB OK] {glb_rel_path} ({kb} KB, ~{tris} faces)")
    return glb_path
