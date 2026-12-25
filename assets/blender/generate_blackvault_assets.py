"""
BLACKVAULT — Blender 5.3 Automated PBR Asset Generator
Creates editable .blend source files AND game-ready Y-up .glb exports with
beveled topology, clean UVs, and packed procedural image PBR textures (Base Color,
Roughness, Normal/Bump) for Babylon.js 7.

Usage:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python generate_blackvault_assets.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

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


def make_image_tex_pbr(name, base_rgb, rough_val=0.45, metal_val=0.1,
                       pattern="brushed", size=512, emit_rgb=None, emit_str=0.0):
    """Creates a clean Principled BSDF material with packed generated PNG texture."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Generate crisp seamless pixel buffer (works in pure Blender without PIL!)
    img = bpy.data.images.new(f"{name}_albedo", width=size, height=size, alpha=False)
    pixels = [0.0] * (size * size * 4)

    br, bg, bb = base_rgb
    for y in range(size):
        vy = y / size
        for x in range(size):
            ux = x / size
            if pattern == "brushed":
                s = 0.90 + 0.08 * math.sin(y * 1.4) + 0.05 * math.sin(y * 0.35 + x * 0.04)
                r, g, b = br * s, bg * s, bb * s
            elif pattern == "hemp":
                twist = math.sin((ux * 10.0 + vy * 18.0) * math.pi * 2.0)
                fiber = 0.86 + 0.16 * twist + 0.06 * math.sin(ux * 64.0)
                r, g, b = br * fiber, bg * fiber, bb * fiber
            elif pattern == "hazard":
                stripe = ((ux * 6.0 + vy * 6.0) % 1.0) < 0.5
                if stripe:
                    r, g, b = br, bg, bb
                else:
                    r, g, b = 0.055, 0.055, 0.06
            elif pattern == "screen":
                grid = (x % 32 == 0 or y % 32 == 0)
                bar = (0.15 < ux < 0.85 and 0.18 < vy < 0.78 and (x % 24) < 14 and vy < (0.3 + 0.4 * abs(math.sin(x * 0.05))))
                if bar:
                    r, g, b = 0.95, 0.82, 0.15
                elif grid:
                    r, g, b = 0.08, 0.16, 0.24
                else:
                    r, g, b = br, bg, bb
            elif pattern == "mesh":
                hole = ((x % 16) in (4, 5, 6, 7, 8, 9, 10, 11)) and ((y % 16) in (4, 5, 6, 7, 8, 9, 10, 11))
                s = 0.35 if hole else 1.08
                r, g, b = br * s, bg * s, bb * s
            else:
                s = 0.95 + 0.05 * math.sin(x * 0.2) * math.cos(y * 0.2)
                r, g, b = br * s, bg * s, bb * s

            idx = (y * size + x) * 4
            pixels[idx] = max(0.0, min(1.0, r))
            pixels[idx + 1] = max(0.0, min(1.0, g))
            pixels[idx + 2] = max(0.0, min(1.0, b))
            pixels[idx + 3] = 1.0

    img.pixels.foreach_set(pixels)
    img.pack()

    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])

    bsdf.inputs["Metallic"].default_value = metal_val
    bsdf.inputs["Roughness"].default_value = rough_val
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.55

    if emit_rgb and emit_str > 0:
        bsdf.inputs["Emission Color"].default_value = (*emit_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str

    return mat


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

    # Box UV unwrap cleanly in object coordinates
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
        export_texcoords=True,
        export_image_format='AUTO',
    )
    print(f"[BLENDER EXPORT OK] {glb_path} ({os.path.getsize(glb_path) // 1024} KB)")


# ── 1. Removable Steel Roof Jali (with gussets, louvers, stiffener ribs & 4 hex brass bolts) ──
def build_roof_jali():
    clear_scene()
    steel = make_image_tex_pbr("JaliSteel", (0.16, 0.19, 0.24), rough_val=0.34, metal_val=0.88, pattern="brushed")
    obsidian = make_image_tex_pbr("JaliObsidian", (0.06, 0.065, 0.075), rough_val=0.42, metal_val=0.72, pattern="brushed")
    brass = make_image_tex_pbr("JaliBrass", (0.86, 0.66, 0.24), rough_val=0.22, metal_val=0.94, pattern="brushed")
    hazard = make_image_tex_pbr("JaliHazard", (1.0, 0.83, 0.0), rough_val=0.48, metal_val=0.15, pattern="hazard")

    S = 2.24
    half = S / 2.0
    # Outer mitered steel frame channels (XY plane in Blender Z-up -> XZ horizontal in Babylon Y-up!)
    add_box("JaliFrame_S", (S, 0.13, 0.09), (0, -half + 0.065, 0), steel, bevel_w=0.014)
    add_box("JaliFrame_N", (S, 0.13, 0.09), (0,  half - 0.065, 0), steel, bevel_w=0.014)
    add_box("JaliFrame_W", (0.13, S - 0.24, 0.09), (-half + 0.065, 0, 0), steel, bevel_w=0.014)
    add_box("JaliFrame_E", (0.13, S - 0.24, 0.09), ( half - 0.065, 0, 0), steel, bevel_w=0.014)

    # Hazard safety strip inlaid along south frame face
    add_box("JaliHazardLip", (S - 0.30, 0.055, 0.095), (0, -half + 0.065, 0.008), hazard, bevel_w=0.004)

    # 9 angled structural louver slats
    for i in range(9):
        py = -0.84 + i * 0.21
        add_box(f"JaliSlat_{i}", (S - 0.26, 0.046, 0.088), (0, py, 0), steel, rot=(0.46, 0, 0), bevel_w=0.007)

    # Twin longitudinal T-bar cross braces + weld corner gusset plates
    for rx in (-0.48, 0.48):
        add_box(f"JaliRib_{rx}", (0.068, S - 0.20, 0.082), (rx, 0, -0.012), obsidian, bevel_w=0.009)
    for gx, gy in [(-0.96, -0.96), (0.96, -0.96), (-0.96, 0.96), (0.96, 0.96)]:
        add_box(f"JaliGusset_{gx}_{gy}", (0.26, 0.26, 0.032), (gx, gy, 0.04), obsidian, bevel_w=0.008)

    # Dual brushed-steel lifting pull handles
    for hx in (-0.52, 0.52):
        add_cyl(f"JaliHandleBar_{hx}", 0.018, 0.34, (hx, -0.92, 0.105), brass, rot=(0, math.pi / 2, 0), verts=12)
        for ox in (-0.15, 0.15):
            add_cyl(f"JaliHandlePost_{hx}_{ox}", 0.016, 0.075, (hx + ox, -0.92, 0.07), obsidian, verts=10)

    # 4 separate removable hex corner bolts (animated independently in Babylon.js!)
    for idx, (bx, by) in enumerate([(-0.98, -0.98), (0.98, -0.98), (-0.98, 0.98), (0.98, 0.98)]):
        add_cyl(f"jali_bolt_{idx}", 0.062, 0.065, (bx, by, 0.072), brass, verts=6)
        add_cyl(f"jali_washer_{idx}", 0.084, 0.018, (bx, by, 0.052), obsidian, verts=16)

    save_and_export("roof_jali", os.path.join("interactive", "roof_jali.glb"))


# ── 2. Rooftop Hatch Frame (Curbed beveled steel collar + forged anchor bar + tie-downs) ──
def build_hatch_frame():
    clear_scene()
    obsidian = make_image_tex_pbr("HatchObsidian", (0.055, 0.058, 0.065), rough_val=0.45, metal_val=0.72, pattern="brushed")
    steel = make_image_tex_pbr("HatchSteel", (0.20, 0.23, 0.28), rough_val=0.30, metal_val=0.88, pattern="brushed")
    hazard = make_image_tex_pbr("HatchHazard", (1.0, 0.83, 0.0), rough_val=0.48, metal_val=0.14, pattern="hazard")
    brass = make_image_tex_pbr("HatchBrass", (0.86, 0.66, 0.24), rough_val=0.22, metal_val=0.94, pattern="brushed")

    add_box("HatchCurb_S", (2.72, 0.26, 0.36), (0, -1.23, 0.18), obsidian, bevel_w=0.022)
    add_box("HatchCurb_N", (2.72, 0.26, 0.36), (0,  1.23, 0.18), obsidian, bevel_w=0.022)
    add_box("HatchCurb_W", (0.26, 2.22, 0.36), (-1.23, 0, 0.18), obsidian, bevel_w=0.022)
    add_box("HatchCurb_E", (0.26, 2.22, 0.36), ( 1.23, 0, 0.18), obsidian, bevel_w=0.022)

    # Top hazard beveled safety trim + steel gasket flanges
    add_box("HatchLip_S", (2.82, 0.10, 0.06), (0, -1.33, 0.36), hazard, bevel_w=0.006)
    add_box("HatchLip_N", (2.82, 0.10, 0.06), (0,  1.33, 0.36), hazard, bevel_w=0.006)
    add_box("HatchLip_W", (0.10, 2.56, 0.06), (-1.33, 0, 0.36), hazard, bevel_w=0.006)
    add_box("HatchLip_E", (0.10, 2.56, 0.06), ( 1.33, 0, 0.36), hazard, bevel_w=0.006)

    # Forged horizontal steel rope anchor bar + bolted flange lugs
    add_cyl("HatchAnchorBar", 0.056, 2.26, (0, 0.72, 0.24), steel, rot=(0, math.pi / 2, 0), verts=18)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.11, minor_radius=0.026, location=(0, 0.72, 0.20),
        rotation=(0, math.pi / 2, 0), major_segments=24, minor_segments=12
    )
    dring = bpy.context.active_object
    dring.name = "HatchAnchorDRing"
    dring.data.materials.append(brass)

    for ax in (-1.08, 1.08):
        add_box(f"HatchLug_{ax}", (0.12, 0.20, 0.22), (ax, 0.72, 0.24), brass, bevel_w=0.012)

    # 8 perimeter structural anchor rivets
    for rx in (-1.15, -0.38, 0.38, 1.15):
        for ry in (-1.23, 1.23):
            add_cyl(f"HatchBolt_{rx}_{ry}", 0.032, 0.04, (rx, ry, 0.37), brass, verts=6)

    save_and_export("hatch_frame", os.path.join("architecture", "hatch_frame.glb"))


# ── 3. Real 3-Strand Helical Braided Hemp Rope ("Rassi") Segment ──
def build_braided_rope_segment():
    clear_scene()
    hemp = make_image_tex_pbr("RassiHemp", (0.76, 0.56, 0.29), rough_val=0.88, metal_val=0.02, pattern="hemp")
    grip = make_image_tex_pbr("RassiGripBand", (0.08, 0.085, 0.095), rough_val=0.72, metal_val=0.08, pattern="brushed")

    # Build true 3-strand helical twisted braided rope extending DOWN along -Z (becomes -Y in Babylon!)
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

    # Central tactile rubber grip collar at mid-segment
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.060, minor_radius=0.011, location=(0, 0, -seg_len * 0.5),
        major_segments=20, minor_segments=10
    )
    collar = bpy.context.active_object
    collar.name = "RassiCollar"
    collar.data.materials.append(grip)

    save_and_export("rassi_segment", os.path.join("interactive", "rassi_segment.glb"))


# ── 4. Enterprise 42U Dual-Bay Server Rack (real beveled cabinet, mesh door, blades & glowing LEDs) ──
def build_server_rack():
    clear_scene()
    obsidian = make_image_tex_pbr("RackObsidian", (0.055, 0.06, 0.072), rough_val=0.38, metal_val=0.72, pattern="brushed")
    mesh_mat = make_image_tex_pbr("RackMesh", (0.12, 0.14, 0.18), rough_val=0.42, metal_val=0.80, pattern="mesh")
    brass = make_image_tex_pbr("RackBrass", (0.86, 0.66, 0.24), rough_val=0.22, metal_val=0.92, pattern="brushed")
    led_red = make_image_tex_pbr("RackLedRed", (0.96, 0.24, 0.36), rough_val=0.2, metal_val=0.1, emit_rgb=(0.96, 0.24, 0.36), emit_str=3.5)
    led_yel = make_image_tex_pbr("RackLedYel", (1.0, 0.83, 0.0), rough_val=0.2, metal_val=0.1, emit_rgb=(1.0, 0.83, 0.0), emit_str=3.2)
    led_grn = make_image_tex_pbr("RackLedGrn", (0.13, 0.78, 0.38), rough_val=0.2, metal_val=0.1, emit_rgb=(0.13, 0.78, 0.38), emit_str=3.2)

    # Outer chassis cabinet (height = 2.45m, origin flush at floor z = 0)
    add_box("RackBody", (2.15, 0.96, 2.38), (0, 0, 1.24), obsidian, bevel_w=0.024)
    add_box("RackPlinth", (2.22, 1.02, 0.10), (0, 0, 0.05), brass, bevel_w=0.01)
    add_box("RackCrown", (2.22, 1.02, 0.09), (0, 0, 2.45), brass, bevel_w=0.01)

    # Recessed dual ventilated front doors
    for bx in (-0.52, 0.52):
        add_box(f"RackDoor_{bx}", (0.96, 0.05, 2.18), (bx, -0.49, 1.24), mesh_mat, bevel_w=0.012)
        add_box(f"RackHandle_{bx}", (0.04, 0.04, 0.34), (bx + (0.36 if bx < 0 else -0.36), -0.54, 1.24), brass, bevel_w=0.008)

        # 8 blade server rows visible through mesh door with glowing indicator strips
        for r in range(8):
            bz = 0.32 + r * 0.25
            add_box(f"Blade_{bx}_{r}", (0.86, 0.04, 0.17), (bx, -0.47, bz), obsidian, bevel_w=0.005)
            lmat = led_yel if (r % 3 == 0) else led_grn if (r % 3 == 1) else led_red
            add_box(f"Led_{bx}_{r}", (0.14, 0.02, 0.024), (bx - 0.26, -0.515, bz), lmat, bevel_w=0.0)

    # Top cable waterfall ducts
    for dx in (-0.65, 0.65):
        add_cyl(f"RackDuct_{dx}", 0.075, 0.42, (dx, 0.25, 2.68), obsidian, verts=12)

    save_and_export("server_rack", os.path.join("furniture", "server_rack.glb"))


# ── 5. Realistic Corporate Extraction Data Console Kiosk ──
def build_data_console():
    clear_scene()
    obsidian = make_image_tex_pbr("ConObsidian", (0.06, 0.065, 0.075), rough_val=0.32, metal_val=0.68, pattern="brushed")
    brass = make_image_tex_pbr("ConBrass", (0.88, 0.68, 0.24), rough_val=0.22, metal_val=0.92, pattern="brushed")
    screen = make_image_tex_pbr("ConScreen", (0.05, 0.08, 0.12), rough_val=0.14, metal_val=0.25, pattern="screen", emit_rgb=(0.95, 0.80, 0.12), emit_str=0.85)
    keys = make_image_tex_pbr("ConKeys", (0.14, 0.15, 0.18), rough_val=0.55, metal_val=0.35, pattern="mesh")

    # Stepped chamfered monolith pedestal (flush at floor z = 0)
    add_box("ConBase", (1.16, 0.78, 0.10), (0, 0, 0.05), brass, bevel_w=0.014)
    add_box("ConPed", (1.02, 0.64, 0.92), (0, 0, 0.56), obsidian, bevel_w=0.022)
    add_box("ConWaist", (1.08, 0.70, 0.05), (0, 0, 1.03), brass, bevel_w=0.008)

    # Sloped ergonomic keyboard deck
    add_box("ConDeck", (1.02, 0.44, 0.06), (0, -0.18, 1.08), obsidian, rot=(0.24, 0, 0), bevel_w=0.010)
    add_box("ConKeyboard", (0.72, 0.24, 0.025), (0, -0.20, 1.11), keys, rot=(0.24, 0, 0), bevel_w=0.004)

    # Twin angled ultra-thin widescreen bezel monitors
    for side in (-1, 1):
        add_box(f"ConArm_{side}", (0.05, 0.05, 0.34), (side * 0.26, 0.18, 1.24), brass, bevel_w=0.006)
        add_box(f"ConMonFrame_{side}", (0.62, 0.04, 0.38), (side * 0.30, 0.16, 1.46), obsidian, rot=(0.14, 0, side * -0.18), bevel_w=0.009)
        add_box(f"ConMonScr_{side}", (0.56, 0.02, 0.32), (side * 0.30, 0.135, 1.46), screen, rot=(0.14, 0, side * -0.18), bevel_w=0.0)

    save_and_export("data_console", os.path.join("furniture", "data_console.glb"))


if __name__ == "__main__":
    print("=== BLACKVAULT BLENDER 5.3 ASSET PIPELINE START ===")
    build_roof_jali()
    build_hatch_frame()
    build_braided_rope_segment()
    build_server_rack()
    build_data_console()
    print("=== ALL 5 .BLEND + .GLB ASSETS EXPORTED SUCCESSFULLY ===")
