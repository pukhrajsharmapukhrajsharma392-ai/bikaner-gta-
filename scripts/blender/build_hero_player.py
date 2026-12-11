"""
Blender 5.2 Headless Original Hero Player Generator -> assets/models/player.glb
Reconstructs the user's exact character reference from WhatsApp_Video_2026-12-11:
- Young Indian male (~1.76m athletic proportions), wheatish skin, groomed cheek-fade beard & mustache, swooped textured hair
- Charcoal slate-grey softshell tactical jacket (#3c4546) with mandarin collar, snap stud, inner dark tee,
  metal center zipper, vertical left-chest zip pocket, side pockets, sleeve utility pockets, back yoke loop & Velcro cuffs
- Slim-tapered black cargo pants with outer thigh flap pockets
- Olive-charcoal & black tactical lace-up hiking boots with lugged soles
- Sculpted 5-fingered hands & full articulation rig (TorsoPivot, HeadPivot, ArmL/R, ElbowL/R, LegL/R, KneeL/R, EyelidL/R, BrowL/R, Mouth)
"""

import math
import os
import struct
import tempfile
import zlib
import numpy as np
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_PATH = os.path.join(REPO_ROOT, "assets", "models", "player.glb")


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


TEMP_TEX_DIR = tempfile.mkdtemp(prefix="bikaner_hero_tex_")


def _png_chunk(tag, data):
    return struct.pack("!I", len(data)) + tag + data + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def make_packed_image(name, rgba_float_srgb, is_color=True):
    """Encodes real RGBA PNG bytes cleanly from numpy array, loads into Blender, and packs into GLB."""
    h, w, _ = rgba_float_srgb.shape
    # Standard PNG stores rows top-to-bottom (row 0 = v=1.0), whereas our numpy grids use row 0 = v=0.0
    u8 = (np.clip(np.flipud(rgba_float_srgb), 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)
    raw = b"".join(b"\x00" + u8[y].tobytes() for y in range(h))
    ihdr = struct.pack("!IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png_bytes = b"\x89PNG\r\n\x1a\n" + _png_chunk(b"IHDR", ihdr) + _png_chunk(b"IDAT", zlib.compress(raw, 6)) + _png_chunk(b"IEND", b"")

    out_png = os.path.join(TEMP_TEX_DIR, f"{name}.png")
    with open(out_png, "wb") as f:
        f.write(png_bytes)

    loaded = bpy.data.images.load(out_png)
    loaded.name = name
    loaded.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
    loaded.pack()
    return loaded


def make_textured_pbr_mat(name, color_img=None, base_rgba=(0.5, 0.5, 0.5, 1.0), rough=0.72, metal=0.0, bump_img=None, bump_strength=0.12, rough_img=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.35

    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    if color_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = color_img
        tex.extension = "REPEAT"
        nt.links.new(tex_coord.outputs["UV"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = base_rgba

    if rough_img is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.image = rough_img
        nt.links.new(tex_coord.outputs["UV"], rtex.inputs["Vector"])
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])

    if bump_img is not None:
        btex = nt.nodes.new("ShaderNodeTexImage")
        btex.image = bump_img
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.008
        nt.links.new(tex_coord.outputs["UV"], btex.inputs["Vector"])
        nt.links.new(btex.outputs["Color"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def generate_hero_textures():
    rng = np.random.default_rng(42)

    # 1. Neutral-bright softshell micro-weave texture (#dadfe0) tinted at runtime or charcoal default
    # Making base image clean neutral silver-white micro-weave + dark stitch seams lets Three.js material.color tint cleanly!
    # For default look (#3c4546), Three.js multiplies cleanly; so we encode subtle seam & pocket stitch contrast cleanly.
    w, h = 512, 512
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    u = xx / w
    v = yy / h  # v=0 bottom, v=1 top

    # Crisp smooth matte softshell weave (micro-grain without Moire sine waves) + thin dark seam stitching
    weave = 0.94 + rng.normal(0, 0.010, (h, w)).astype(np.float32)
    jk_col = np.clip(np.stack([weave * 0.95, weave * 0.97, weave * 0.98, np.ones_like(weave)], axis=-1), 0, 1)

    # Horizontal chest/back yoke seam around v ~ 0.68
    yoke_band = np.exp(-((v - 0.68) ** 2) / (2 * 0.0035 ** 2))
    # Bottom waistband stitch seam around v ~ 0.09
    hem_band = np.exp(-((v - 0.09) ** 2) / (2 * 0.004 ** 2))
    front_seam = np.exp(-((np.abs(u - 0.25) - 0.025) ** 2) / (2 * 0.0025 ** 2)) * (v > 0.06)
    chest_box_h = ((np.abs(v - 0.48) < 0.003) | (np.abs(v - 0.67) < 0.003)) & (u > 0.31) & (u < 0.385)
    chest_box_v = ((np.abs(u - 0.31) < 0.0025) | (np.abs(u - 0.385) < 0.0025)) & (v > 0.48) & (v < 0.67)
    seam_mask = np.clip(yoke_band * 0.26 + hem_band * 0.28 + front_seam * 0.24 + (chest_box_h | chest_box_v) * 0.22, 0, 0.34)
    jk_col[..., :3] *= (1.0 - seam_mask[..., None])

    tex_jacket = make_packed_image("HeroJacketDiffuse", jk_col, is_color=True)

    # 2. Face + Groomed Cheek-Fade Beard Texture (Equirectangular UV centered at front +Y -> u = 0.25, neck->crown v = 0..1)
    fw, fh = 512, 512
    fyy, fxx = np.mgrid[0:fh, 0:fw].astype(np.float32)
    fu = fxx / fw  # 0=+X right, 0.25=+Y front center, 0.5=-X left, 0.75=-Y back
    fv = fyy / fh  # 0=neck base, 1=skull crown

    # Warm Indian wheatish complexion
    skin_r = np.full((fh, fw), 0.77, dtype=np.float32)
    skin_g = np.full((fh, fw), 0.54, dtype=np.float32)
    skin_b = np.full((fh, fw), 0.38, dtype=np.float32)
    # Pore noise & warm cheek / nose blush
    skin_noise = rng.normal(0, 0.012, (fh, fw)).astype(np.float32)
    cheek_warmth = np.exp(-((np.abs(fu - 0.25) - 0.075) ** 2) / (2 * 0.04 ** 2) - ((fv - 0.50) ** 2) / (2 * 0.07 ** 2))
    eye_shadow = np.exp(-((np.abs(fu - 0.25) - 0.055) ** 2) / (2 * 0.025 ** 2) - ((fv - 0.575) ** 2) / (2 * 0.024 ** 2))
    skin_r += cheek_warmth * 0.05 - eye_shadow * 0.08 + skin_noise
    skin_g += cheek_warmth * 0.01 - eye_shadow * 0.08 + skin_noise * 0.85
    skin_b += -cheek_warmth * 0.01 - eye_shadow * 0.06 + skin_noise * 0.7

    # Natural cheek-fade beard & jawline growth around fv = 0.16..0.46, frontal/side arcs fu = 0.04..0.46
    ang_dist = np.abs(fu - 0.25)  # 0 at center face, 0.15 at cheek/earline
    # Jawline envelope rises toward sideburns!
    beard_top = 0.325 + 0.16 * np.clip((ang_dist - 0.05) / 0.12, 0.0, 1.0)
    beard_bot = 0.18 - 0.04 * np.clip(ang_dist / 0.15, 0.0, 1.0)
    # Keep mouth zone (ang_dist < 0.045, fv in 0.29..0.37) open except soul patch below lip!
    mouth_hole = np.exp(-((ang_dist / 0.042) ** 4) - (((fv - 0.335) / 0.032) ** 4))
    beard_prob = (
        np.clip((beard_top - fv) * 18.0, 0, 1)
        * np.clip((fv - beard_bot) * 18.0, 0, 1)
        * np.clip((0.185 - ang_dist) * 20.0, 0, 1)
        * (1.0 - mouth_hole * 0.92)
    )
    # Feathered stubble dots on upper cheek fade
    stubble_grain = rng.uniform(0, 1, (fh, fw)) < (beard_prob * 0.88 + 0.12 * beard_prob)
    beard_alpha = beard_prob * np.where(stubble_grain, 0.92, 0.45)

    # Dark hair tint on beard regions
    face_r = skin_r * (1.0 - beard_alpha) + 0.085 * beard_alpha
    face_g = skin_g * (1.0 - beard_alpha) + 0.068 * beard_alpha
    face_b = skin_b * (1.0 - beard_alpha) + 0.058 * beard_alpha
    face_rgba = np.clip(np.stack([face_r, face_g, face_b, np.ones_like(face_r)], axis=-1), 0, 1)
    tex_face = make_packed_image("HeroFaceDiffuse", face_rgba, is_color=True)

    # 3. Black Cargo Cotton-Ripstop Texture (clean matte charcoal-black cotton without sine aliasing)
    twill = 0.135 + rng.normal(0, 0.007, (h, w)).astype(np.float32)
    cargo_rgba = np.clip(np.stack([twill * 0.95, twill * 0.98, twill * 1.04, np.ones_like(twill)], axis=-1), 0, 1)
    tex_cargo = make_packed_image("HeroCargoDiffuse", cargo_rgba, is_color=True)

    # 4. Olive-Charcoal Tactical Cordura Boot Texture (#474b3d crisp olive quarters)
    cord = 0.29 + rng.normal(0, 0.010, (h, w)).astype(np.float32)
    boot_rgba = np.clip(np.stack([cord * 1.00, cord * 1.04, cord * 0.84, np.ones_like(cord)], axis=-1), 0, 1)
    tex_boot = make_packed_image("HeroBootOlive", boot_rgba, is_color=True)

    # 5. Hair Fiber Texture (#181311 with smooth vertical hair strands)
    strands = 0.075 + 0.016 * np.sin(xx * 0.45) + rng.normal(0, 0.007, (h, w)).astype(np.float32)
    hair_rgba = np.clip(np.stack([strands * 1.06, strands * 0.88, strands * 0.78, np.ones_like(strands)], axis=-1), 0, 1)
    tex_hair = make_packed_image("HeroHairDiffuse", hair_rgba, is_color=True)

    return {
        "jacket": tex_jacket,
        "face": tex_face,
        "cargo": tex_cargo,
        "boot": tex_boot,
        "hair": tex_hair,
    }


def make_empty(name, loc=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = loc
    bpy.context.collection.objects.link(emp)
    if parent is not None:
        emp.parent = parent
    return emp


def link_obj(name, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, smooth=True):
    if bm.loops.layers.uv.active is None:
        uv_layer = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            for loop in f.loops:
                co = loop.vert.co
                loop[uv_layer].uv = (0.5 + co.x * 3.0, 0.5 + co.z * 3.0)
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def bm_loft(rings, segs=24, cap_top=True, cap_bot=True, u_offset=0.0):
    """Loft a smooth anatomical tube from ring tuples (z, cx, cy, rx, ry, rot_y_tilt)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    ring_verts = []
    n_rings = len(rings)
    for r_idx, r in enumerate(rings):
        z, cx, cy, rx, ry = r[0], r[1], r[2], r[3], r[4]
        tilt = r[5] if len(r) > 5 else 0.0
        row = []
        for s in range(segs):
            th = (s / segs) * math.pi * 2.0
            vx = cx + math.cos(th) * rx
            vy = cy + math.sin(th) * ry
            vz = z + math.sin(th) * tilt
            row.append(bm.verts.new((vx, vy, vz)))
        ring_verts.append(row)

    for r_idx in range(n_rings - 1):
        v0_val = r_idx / max(1, n_rings - 1)
        v1_val = (r_idx + 1) / max(1, n_rings - 1)
        row_a = ring_verts[r_idx]
        row_b = ring_verts[r_idx + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            u0 = (s / segs + u_offset) % 1.0
            u1 = ((s + 1) / segs + u_offset) % 1.0
            if u1 < u0:
                u1 += 1.0
            f = bm.faces.new((row_a[s], row_a[sn], row_b[sn], row_b[s]))
            uvs = [(u0, v0_val), (u1, v0_val), (u1, v1_val), (u0, v1_val)]
            for loop, uv in zip(f.loops, uvs):
                loop[uv_layer].uv = uv

    if cap_bot:
        bm.faces.new(list(reversed(ring_verts[0])))
    if cap_top:
        bm.faces.new(ring_verts[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def bm_box_uv(sx, sy, sz, c=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for i, loop in enumerate(f.loops):
            loop[uv_layer].uv = ((i in (1, 2)) * 1.0, (i in (2, 3)) * 1.0)
    return bm


def bm_capsule(r_top, r_bot, length, segs=14, c=(0, 0, 0), tilt_x=0.0):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=length)
    for v in bm.verts:
        if abs(v.co.z) > length * 0.49:
            v.co.z *= 1.05
    if tilt_x:
        bm.verts.ensure_lookup_table()
        rot_m = Vector((0, 0, 1))
        for v in bm.verts:
            y, z = v.co.y, v.co.z
            v.co.y = y * math.cos(tilt_x) - z * math.sin(tilt_x)
            v.co.z = y * math.sin(tilt_x) + z * math.cos(tilt_x)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    for f in bm.faces:
        for i, loop in enumerate(f.loops):
            loop[uv_layer].uv = ((i in (1, 2)) * 1.0, (i in (2, 3)) * 1.0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def build_finger(parent, x, y, z, length, radius, curl_deg, mat, idx_name):
    """Creates a realistic tapered 2-segment slightly curled finger matching reference idle hands."""
    base_rad = radius
    seg1 = length * 0.56
    seg2 = length * 0.44
    f_bm = bm_loft(
        [
            (0.0, 0.0, 0.0, base_rad, base_rad * 0.95),
            (-seg1 * 0.5, 0.0, math.sin(math.radians(curl_deg * 0.5)) * seg1 * 0.5, base_rad * 0.88, base_rad * 0.84),
            (-seg1, 0.0, math.sin(math.radians(curl_deg)) * seg1 * 0.65, base_rad * 0.82, base_rad * 0.78),
            (-(seg1 + seg2 * 0.6), 0.0, math.sin(math.radians(curl_deg * 1.45)) * (seg1 + seg2 * 0.35), base_rad * 0.72, base_rad * 0.68),
            (-(seg1 + seg2), 0.0, math.sin(math.radians(curl_deg * 1.7)) * (seg1 + seg2 * 0.52), base_rad * 0.52, base_rad * 0.48),
        ],
        segs=10,
    )
    return link_obj(idx_name, f_bm, mat, loc=(x, y, z), parent=parent, smooth=True)


def build_sculpted_head_mesh():
    """Creates an anatomically shaped male head mesh (+Y forward) with spherical face UVs matching tex_face."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=26, radius=0.112)
    uv_layer = bm.loops.layers.uv.new("UVMap")

    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Elongate vertical oval & slightly narrower temples
        nx = x * 0.88
        ny = y * 0.96
        nz = z * 1.15 + 0.194  # base height centered around 0.194 (chin ~0.072, crown ~0.31)

        # Jaw taper cleanly below z = 0.18
        if nz < 0.185:
            t = max(0.0, min(1.0, (0.185 - nz) / 0.115))
            nx *= (1.0 - 0.28 * t)
            if ny > 0:
                ny *= (1.0 - 0.16 * t)  # pointed manly chin profile
            else:
                ny *= (1.0 - 0.36 * t)  # undercut behind jaw toward neck

        # Slight cheek/zygomatic prominence & subtle eye socket indent at +Y front
        if ny > 0.03:
            ang_x = abs(nx)
            # Eye socket shallow indent around z=0.20, x=±0.038
            eye_d = math.exp(-((ang_x - 0.036) ** 2) / (2 * 0.018 ** 2) - ((nz - 0.202) ** 2) / (2 * 0.015 ** 2))
            ny -= eye_d * 0.011
            # Brow ridge slightly proud
            brow_d = math.exp(-((ang_x - 0.032) ** 2) / (2 * 0.025 ** 2) - ((nz - 0.228) ** 2) / (2 * 0.012 ** 2))
            ny += brow_d * 0.008
            # Cheekbones
            chk_d = math.exp(-((ang_x - 0.056) ** 2) / (2 * 0.022 ** 2) - ((nz - 0.168) ** 2) / (2 * 0.02 ** 2))
            ny += chk_d * 0.008
            # Lip mound around z=0.136, center
            lip_d = math.exp(-((ang_x) ** 2) / (2 * 0.024 ** 2) - ((nz - 0.136) ** 2) / (2 * 0.014 ** 2))
            ny += lip_d * 0.010

        v.co = Vector((nx, ny, nz))

    for f in bm.faces:
        for loop in f.loops:
            co = loop.vert.co
            theta = math.atan2(co.y, co.x)
            if theta < 0:
                theta += math.pi * 2.0
            u = theta / (math.pi * 2.0)  # 0.25 = exact center +Y front!
            v_uv = max(0.0, min(1.0, (co.z - 0.07) / 0.25))
            loop[uv_layer].uv = (u, v_uv)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def build_hero():
    clear_scene()
    imgs = generate_hero_textures()

    # Materials cleanly separated for runtime customization + PBR highlights
    jacket_mat = make_textured_pbr_mat(
        "JacketCloth",
        color_img=imgs["jacket"],
        rough=0.72,
        metal=0.0,
    )
    inner_tee_mat = make_textured_pbr_mat("InnerTee", base_rgba=(0.045, 0.048, 0.052, 1.0), rough=0.88)
    zipper_mat = make_textured_pbr_mat("GunmetalZipper", base_rgba=(0.14, 0.15, 0.16, 1.0), rough=0.36, metal=0.72)
    silver_pull_mat = make_textured_pbr_mat("SilverHardware", base_rgba=(0.56, 0.59, 0.62, 1.0), rough=0.25, metal=0.88)
    cargo_mat = make_textured_pbr_mat("CargoPant", color_img=imgs["cargo"], rough=0.84, metal=0.0)
    boot_olive_mat = make_textured_pbr_mat("BootOlive", color_img=imgs["boot"], rough=0.66, metal=0.02)
    boot_black_mat = make_textured_pbr_mat("BootBlack", base_rgba=(0.05, 0.052, 0.055, 1.0), rough=0.58, metal=0.02)
    sole_mat = make_textured_pbr_mat("BootSole", base_rgba=(0.032, 0.033, 0.035, 1.0), rough=0.82)
    face_skin_mat = make_textured_pbr_mat("FaceSkin", color_img=imgs["face"], rough=0.56, metal=0.01)
    skin_mat = make_textured_pbr_mat("Skin", base_rgba=(0.55, 0.27, 0.14, 1.0), rough=0.56, metal=0.01)
    # Match exact sRGB tone #c68b64 in linear space for unadorned limbs/ears/nose/hands
    bsdf_skin = skin_mat.node_tree.nodes.get("Principled BSDF")
    bsdf_skin.inputs["Base Color"].default_value = (
        float(srgb_to_linear(np.array(0.77))),
        float(srgb_to_linear(np.array(0.54))),
        float(srgb_to_linear(np.array(0.38))),
        1.0,
    )
    hair_mat = make_textured_pbr_mat("Hair", color_img=imgs["hair"], rough=0.62, metal=0.04)
    eye_white_mat = make_textured_pbr_mat("EyeWhite", base_rgba=(0.90, 0.88, 0.85, 1.0), rough=0.14)
    iris_mat = make_textured_pbr_mat("EyeIris", base_rgba=(0.038, 0.020, 0.012, 1.0), rough=0.06, metal=0.04)
    lip_mat = make_textured_pbr_mat("Lips", base_rgba=(0.24, 0.075, 0.055, 1.0), rough=0.52)

    # Root hierarchy matching src/character.ts + articulated Knee/Elbow pivots
    char_root = make_empty("CharacterRoot")
    make_empty("HeroBodyMarker", parent=char_root)

    # 1. TORSO PIVOT (y = 0.86m -> Z=0.86 in Blender)
    torso_pivot = make_empty("TorsoPivot", (0, 0, 0.86), char_root)

    # Sculpted jacket torso (covers hip overlap z=-0.075 up to collar base z=0.55)
    jacket_rings = [
        (-0.075, 0, -0.004, 0.174, 0.118, 0.0),   # bottom hem around hips
        (-0.025, 0, 0.002, 0.168, 0.115, 0.0),    # jacket lower waist band
        (0.08, 0, 0.004, 0.164, 0.114, 0.0),      # natural waist
        (0.22, 0, 0.008, 0.180, 0.125, 0.0),      # lower ribcage
        (0.36, 0, 0.006, 0.202, 0.136, 0.0),      # broad athletic chest
        (0.455, 0, 0.002, 0.198, 0.118, 0.0),     # tailored shoulder slope
        (0.545, 0, -0.005, 0.118, 0.088, -0.010), # trapezius neck slope
    ]
    link_obj("HeroJacketTorso", bm_loft(jacket_rings, segs=32, cap_top=True, cap_bot=True), jacket_mat, parent=torso_pivot)

    # Inner dark crewneck shirt peeking at top throat V + jacket collar
    link_obj(
        "InnerCrewTee",
        bm_loft([(0.44, 0, 0.012, 0.076, 0.072), (0.575, 0, 0.006, 0.068, 0.066)], segs=20),
        inner_tee_mat,
        parent=torso_pivot,
    )

    # Mandarin Stand-up Collar (leaving subtle V gap in center front + snap button on right collar tab)
    collar_rings = [
        (0.542, 0, -0.004, 0.094, 0.088),
        (0.575, 0, -0.004, 0.089, 0.084),
        (0.602, 0, -0.004, 0.086, 0.081),
    ]
    link_obj("HeroJacketCollar", bm_loft(collar_rings, segs=24), jacket_mat, parent=torso_pivot)

    # Front Collar Snap Stud (frame_05.png collar button!)
    snap_bm = bmesh.new()
    bmesh.ops.create_cone(snap_bm, cap_ends=True, segments=12, radius1=0.009, radius2=0.009, depth=0.008)
    link_obj("CollarSnapButton", snap_bm, silver_pull_mat, loc=(-0.032, 0.081, 0.588), rot=(math.radians(82), 0, -0.32), parent=torso_pivot)

    # Center Full-Length Zipper Track & Pulls (runs along +Y chest contour)
    zip_bm = bm_loft(
        [
            (-0.070, 0, 0.118, 0.011, 0.007),
            (0.080, 0, 0.116, 0.011, 0.007),
            (0.240, 0, 0.130, 0.011, 0.007),
            (0.380, 0, 0.141, 0.011, 0.007),
            (0.520, 0, 0.106, 0.011, 0.007),
            (0.565, 0, 0.088, 0.011, 0.007),
        ],
        segs=8,
    )
    link_obj("CenterZipperTrack", zip_bm, zipper_mat, parent=torso_pivot, smooth=False)
    link_obj("CenterZipPullTop", bm_box_uv(0.013, 0.012, 0.034), silver_pull_mat, loc=(0.0, 0.102, 0.525), rot=(0.24, 0, 0), parent=torso_pivot, smooth=False)
    link_obj("CenterZipPullBot", bm_box_uv(0.012, 0.010, 0.028), silver_pull_mat, loc=(0.0, 0.124, -0.056), parent=torso_pivot, smooth=False)

    # Left-Chest Vertical Zipper Pocket (Wearer's Left = -X in Blender!)
    chest_pkt_bm = bm_box_uv(0.082, 0.010, 0.142)
    link_obj("ChestPocketPanel", chest_pkt_bm, jacket_mat, loc=(-0.092, 0.125, 0.345), rot=(-0.12, 0, 0.34), parent=torso_pivot, smooth=False)
    link_obj("ChestPocketZip", bm_box_uv(0.012, 0.012, 0.115), zipper_mat, loc=(-0.072, 0.133, 0.352), rot=(-0.12, 0, 0.28), parent=torso_pivot, smooth=False)
    link_obj("ChestPocketPull", bm_box_uv(0.011, 0.012, 0.026), silver_pull_mat, loc=(-0.072, 0.137, 0.398), parent=torso_pivot, smooth=False)

    # Side Waist Slanted Pockets (frame_07.png)
    for sx in (-1, 1):
        link_obj(
            f"WaistZip_{sx}",
            bm_box_uv(0.011, 0.012, 0.145),
            zipper_mat,
            loc=(sx * 0.136, 0.092, 0.095),
            rot=(-0.10, sx * 0.16, -sx * 0.65),
            parent=torso_pivot,
            smooth=False,
        )
        link_obj(
            f"WaistZipPull_{sx}",
            bm_box_uv(0.010, 0.011, 0.024),
            silver_pull_mat,
            loc=(sx * 0.125, 0.104, 0.155),
            parent=torso_pivot,
            smooth=False,
        )

    # Upper-Back Horizontal Locker Loop Strap (frame_03.png!)
    link_obj("BackLockerLoop", bm_box_uv(0.044, 0.012, 0.016), jacket_mat, loc=(0, -0.108, 0.485), parent=torso_pivot, smooth=False)

    # Seamless Charcoal Hip-Seat Bridge under Jacket Hem so striding legs never expose gap
    hip_bridge = bm_loft([(-0.08, 0, 0, 0.156, 0.102), (0.04, 0, 0, 0.162, 0.106)], segs=24)
    link_obj("PelvisCargoSeat", hip_bridge, cargo_mat, parent=torso_pivot)

    # 2. HEAD PIVOT (inside TorsoPivot at z=0.562 -> natural athletic neck sit above collar!)
    head_pivot = make_empty("HeadPivot", (0, 0, 0.562), torso_pivot)

    # Muscular realistic Neck
    link_obj(
        "HeroNeck",
        bm_loft([(-0.032, 0, -0.008, 0.068, 0.064), (0.042, 0, -0.004, 0.059, 0.057), (0.094, 0, 0.004, 0.056, 0.055)], segs=20),
        skin_mat,
        parent=head_pivot,
    )

    # Sculpted Head & Cheek-Fade Groomed Beard UV Map
    link_obj("HeroHeadSkull", build_sculpted_head_mesh(), face_skin_mat, parent=head_pivot)

    # 3D Sculpted Indian Nose Bridge + Alar Tip (frame_05.png)
    nose_bm = bm_loft(
        [
            (0.0, 0, 0, 0.017, 0.016),
            (0.025, 0, -0.005, 0.014, 0.014),
            (0.052, 0, -0.014, 0.009, 0.009),
        ],
        segs=14,
    )
    link_obj("HeroNose", nose_bm, skin_mat, loc=(0, 0.106, 0.168), rot=(0.30, 0, 0), parent=head_pivot)

    # 3D Contoured Ears (slightly angled outward & back, frame_05)
    for sx, nm in [(-1, "EarL"), (1, "EarR")]:
        ear_bm = bmesh.new()
        bmesh.ops.create_uvsphere(ear_bm, u_segments=14, v_segments=10, radius=0.022)
        bmesh.ops.scale(ear_bm, vec=(0.42, 0.82, 1.25), verts=ear_bm.verts)
        link_obj(nm, ear_bm, skin_mat, loc=(sx * 0.098, -0.006, 0.190), rot=(0.08, sx * 0.16, -sx * 0.25), parent=head_pivot)

    # 3D Expressive Eyes + Skin Eyelids + Arched Dark Eyebrows + Lips (`EyelidL`, `EyelidR`, `BrowL`, `BrowR`, `Mouth` exact heights!)
    for sx, side in [(-1, "L"), (1, "R")]:
        eyelid_loc_y = 0.095
        ey_bm = bmesh.new()
        bmesh.ops.create_uvsphere(ey_bm, u_segments=14, v_segments=10, radius=0.0115)
        bmesh.ops.scale(ey_bm, vec=(1.15, 0.65, 0.72), verts=ey_bm.verts)
        link_obj(f"EyeWhite{side}", ey_bm, eye_white_mat, loc=(sx * 0.035, eyelid_loc_y, 0.202), parent=head_pivot)

        ir_bm = bmesh.new()
        bmesh.ops.create_uvsphere(ir_bm, u_segments=12, v_segments=8, radius=0.0072)
        bmesh.ops.scale(ir_bm, vec=(1.0, 0.55, 1.0), verts=ir_bm.verts)
        link_obj(f"EyeIris{side}", ir_bm, iris_mat, loc=(sx * 0.034, eyelid_loc_y + 0.0055, 0.202), parent=head_pivot)

        lid_bm = bmesh.new()
        bmesh.ops.create_uvsphere(lid_bm, u_segments=12, v_segments=8, radius=0.0125)
        bmesh.ops.scale(lid_bm, vec=(1.18, 0.72, 0.88), verts=lid_bm.verts)
        link_obj(f"Eyelid{side}", lid_bm, skin_mat, loc=(sx * 0.035, eyelid_loc_y + 0.0015, 0.208), parent=head_pivot)

        # Natural thick slightly arched eyebrows at z=0.230 (matches character.ts!)
        brow_bm = bm_loft(
            [
                (-0.019, 0, -0.002, 0.0045, 0.005),
                (0.0, 0, 0.0025, 0.0052, 0.006),
                (0.019, 0, -0.001, 0.0040, 0.0045),
            ],
            segs=10,
        )
        # Rotate loft so axis lies along X!
        bmesh.ops.rotate(brow_bm, verts=brow_bm.verts, matrix=Matrix.Rotation(math.pi * 0.5, 3, "Y"))
        link_obj(f"Brow{side}", brow_bm, hair_mat, loc=(sx * 0.037, 0.100, 0.230), rot=(0, -sx * 0.08, sx * 0.10), parent=head_pivot)

    # Realistic Warm Natural Lips at z=0.132 (matches character.ts `mouth` baseline!)
    mouth_bm = bmesh.new()
    bmesh.ops.create_uvsphere(mouth_bm, u_segments=14, v_segments=8, radius=0.022)
    bmesh.ops.scale(mouth_bm, vec=(1.05, 0.55, 0.28), verts=mouth_bm.verts)
    link_obj("Mouth", mouth_bm, lip_mat, loc=(0, 0.102, 0.132), parent=head_pivot)

    # 3D Tailored Chin Beard & Mustache Trim (complementing cheek-fade stubble in FaceSkin texture!)
    beard_chin_bm = bm_loft(
        [
            (0.072, 0, 0.030, 0.048, 0.047),
            (0.094, 0, 0.028, 0.061, 0.057),
            (0.110, 0, 0.022, 0.066, 0.057),
        ],
        segs=20,
    )
    uv_bc = beard_chin_bm.loops.layers.uv.get("UVMap")
    for v in beard_chin_bm.verts:
        if v.co.y < -0.01:
            v.co.y = -0.01
            v.co.x *= 0.85
    link_obj("HeroBeardChin", beard_chin_bm, hair_mat, parent=head_pivot)

    # Mustache arch + soul-patch (cx maps to -Z after +Y rot, so +cx lowers mustache ends neatly around mouth corners!)
    stache_bm = bm_loft(
        [
            (-0.034, 0.007, -0.010, 0.0045, 0.0055),
            (-0.015, -0.001, 0.004, 0.0070, 0.0075),
            (0.0, -0.003, 0.006, 0.0065, 0.0075),
            (0.015, -0.001, 0.004, 0.0070, 0.0075),
            (0.034, 0.007, -0.010, 0.0045, 0.0055),
        ],
        segs=12,
    )
    bmesh.ops.rotate(stache_bm, verts=stache_bm.verts, matrix=Matrix.Rotation(math.pi * 0.5, 3, "Y"))
    link_obj("HeroMustache", stache_bm, hair_mat, loc=(0, 0.101, 0.148), parent=head_pivot)
    soul_bm = bmesh.new()
    bmesh.ops.create_uvsphere(soul_bm, u_segments=10, v_segments=8, radius=0.011)
    bmesh.ops.scale(soul_bm, vec=(0.9, 0.65, 0.8), verts=soul_bm.verts)
    link_obj("HeroSoulPatch", soul_bm, hair_mat, loc=(0, 0.102, 0.118), parent=head_pivot)

    # Sculpted Textured Wavy Hair Crown + Swooped Forehead Fringe (frame_05.png!)
    hair_crown_bm = bmesh.new()
    bmesh.ops.create_uvsphere(hair_crown_bm, u_segments=28, v_segments=16, radius=0.116)
    uv_h = hair_crown_bm.loops.layers.uv.new("UVMap")
    for v in hair_crown_bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        nx = x * 0.94
        ny = y * 1.02 - 0.009
        nz = z * 1.10 + 0.214
        # Trim lower front opening cleanly for face/forehead, keep back nape down to z=0.145
        if ny > 0.015 and nz < 0.238:
            nz = 0.238 + (nz - 0.238) * 0.12
        if abs(nx) > 0.068 and nz < 0.198:
            nx *= 0.93  # tapered temple sides / sideburns near ears
        # Textured wavy hair bumps on crown
        if nz > 0.242:
            wave = 0.0075 * math.sin(nx * 55.0 + ny * 38.0)
            nz += max(0.0, wave + 0.009)
        v.co = Vector((nx, ny, nz))
    for f in hair_crown_bm.faces:
        for i, loop in enumerate(f.loops):
            loop[uv_h].uv = ((loop.vert.co.x + 0.12) * 4.0, (loop.vert.co.y + 0.12) * 4.0)
    bmesh.ops.recalc_face_normals(hair_crown_bm, faces=hair_crown_bm.faces)
    link_obj("HeroHairCrown", hair_crown_bm, hair_mat, parent=head_pivot)

    # 7 Sculpted Front Fringe Swoop Locks curving over upper forehead (exact match to frame_01 & frame_05!)
    for idx, (fx, fy, fz, rx_s, yaw_s, pitch_s) in enumerate([
        (-0.062, 0.080, 0.264, 0.026, -0.35, 0.56),
        (-0.038, 0.094, 0.266, 0.029, -0.22, 0.66),
        (-0.013, 0.102, 0.264, 0.030, -0.10, 0.70),
        (0.015, 0.101, 0.263, 0.029, 0.05, 0.66),
        (0.042, 0.092, 0.265, 0.026, 0.20, 0.60),
        (0.066, 0.077, 0.264, 0.022, 0.42, 0.48),
        (0.0, 0.090, 0.283, 0.042, -0.15, 0.42),
    ]):
        lock_bm = bmesh.new()
        bmesh.ops.create_uvsphere(lock_bm, u_segments=12, v_segments=8, radius=1.0)
        bmesh.ops.scale(lock_bm, vec=(rx_s, 0.022, 0.038), verts=lock_bm.verts)
        link_obj(f"HeroHairFringe_{idx}", lock_bm, hair_mat, loc=(fx, fy, fz), rot=(pitch_s, 0, yaw_s), parent=head_pivot)

    # 3. ARMS & SLEEVES + VELCRO CUFFS + 5-FINGERED HANDS
    for sx, side in [(-1, "L"), (1, "R")]:
        arm_pivot = make_empty(f"Arm{side}Pivot", (sx * 0.204, 0.0, 0.456), torso_pivot)

        # Tailored softshell shoulder blend cap (flows smoothly down from collar seam without ball-joint bulge!)
        cap_bm = bmesh.new()
        bmesh.ops.create_uvsphere(cap_bm, u_segments=18, v_segments=12, radius=0.058)
        bmesh.ops.scale(cap_bm, vec=(0.94, 0.98, 0.88), verts=cap_bm.verts)
        uv_c = cap_bm.loops.layers.uv.new("UVMap")
        for f in cap_bm.faces:
            for lp in f.loops:
                lp[uv_c].uv = (0.5 + lp.vert.co.x * 2.0, 0.5 + lp.vert.co.z * 2.0)
        link_obj(f"ShoulderCap{side}", cap_bm, jacket_mat, loc=(-sx * 0.020, 0, -0.010), parent=arm_pivot)

        # Upper Sleeve (`0 -> -0.225` matching z=0.458 shoulder)
        up_slv = bm_loft(
            [
                (-0.225, 0, 0, 0.054, 0.056),
                (-0.12, 0, 0, 0.058, 0.060),
                (-0.015, 0, 0, 0.058, 0.060),
            ],
            segs=20,
        )
        link_obj(f"UpperSleeve{side}", up_slv, jacket_mat, parent=arm_pivot)

        # Utility Pocket + Zipper on Upper Sleeve (frame_01/03/09)
        link_obj(f"SleevePkt{side}", bm_box_uv(0.012, 0.054, 0.098), jacket_mat, loc=(sx * 0.055, 0.0, -0.105), parent=arm_pivot, smooth=False)
        link_obj(f"SleeveZip{side}", bm_box_uv(0.014, 0.010, 0.078), zipper_mat, loc=(sx * 0.057, 0.015, -0.105), parent=arm_pivot, smooth=False)

        # Elbow Pivot (`z = -0.225` below shoulder)
        elbow_pivot = make_empty(f"Elbow{side}Pivot", (0, 0, -0.225), arm_pivot)

        # Lower Sleeve (`0 -> -0.195`)
        low_slv = bm_loft(
            [
                (-0.195, 0, 0, 0.044, 0.045),
                (-0.10, 0, 0, 0.050, 0.051),
                (0.015, 0, 0, 0.053, 0.055),
            ],
            segs=18,
        )
        link_obj(f"ForearmSleeve{side}", low_slv, jacket_mat, parent=elbow_pivot)

        # Tailored Velcro Tab Cuff Adjuster around sleeve wrist (`z = -0.182`, frame_03/07)
        cuff_bm = bm_loft([(-0.192, 0, 0, 0.048, 0.049), (-0.164, 0, 0, 0.049, 0.050)], segs=18)
        link_obj(f"VelcroCuff{side}", cuff_bm, jacket_mat, parent=elbow_pivot)
        link_obj(f"VelcroTab{side}", bm_box_uv(0.014, 0.042, 0.022), zipper_mat, loc=(sx * 0.046, 0.0, -0.178), parent=elbow_pivot, smooth=False)

        # Bare Wrist emerging naturally from sleeve (`z = -0.188 .. -0.222`)
        wrist_bm = bm_loft([(-0.222, 0, 0, 0.028, 0.034), (-0.184, 0, 0, 0.032, 0.036)], segs=16)
        link_obj(f"Wrist{side}", wrist_bm, skin_mat, parent=elbow_pivot)

        # Hand Marker & Sculpted Palm + 5 Fingers (`Hand{L/R}` at z=-0.252)
        hand_pivot = make_empty(f"Hand{side}", (0, 0, -0.252), elbow_pivot)
        palm_bm = bm_loft(
            [
                (-0.046, 0, 0.002, 0.021, 0.039),
                (-0.018, 0, 0.001, 0.019, 0.038),
                (0.030, 0, 0.0, 0.017, 0.032),
            ],
            segs=14,
        )
        link_obj(f"Palm{side}", palm_bm, skin_mat, parent=hand_pivot)

        # Thumb (angled slightly forward & inward toward palm)
        thumb = build_finger(hand_pivot, sx * -0.008, 0.038, -0.002, 0.048, 0.009, 30, skin_mat, f"Thumb{side}")
        thumb.rotation_euler = (-0.28, -sx * 0.25, 0)

        # Index, Middle, Ring, Pinky fingers in relaxed slight curl matching frame_01 & frame_07!
        finger_specs = [
            ("Index", 0.026, 0.068, 0.0075, 24),
            ("Middle", 0.009, 0.074, 0.0078, 26),
            ("Ring", -0.008, 0.069, 0.0074, 29),
            ("Pinky", -0.025, 0.056, 0.0065, 32),
        ]
        for fname, fy, flen, frad, fcurl in finger_specs:
            build_finger(hand_pivot, 0.0, fy, -0.045, flen, frad, fcurl, skin_mat, f"{fname}{side}")

    # 4. LEGS, BLACK CARGO PANTS, THIGH POCKETS & OLIVE-BLACK TACTICAL HIKING BOOTS
    for sx, side in [(-1, "L"), (1, "R")]:
        leg_pivot = make_empty(f"Leg{side}Pivot", (sx * 0.102, 0.0, 0.86), char_root)

        # Thigh (`0 -> -0.405`)
        thigh_bm = bm_loft(
            [
                (-0.405, 0, 0.002, 0.065, 0.068),
                (-0.22, 0, 0.004, 0.082, 0.084),
                (-0.04, 0, 0.0, 0.092, 0.094),
                (0.02, 0, 0, 0.090, 0.092),
            ],
            segs=22,
        )
        link_obj(f"Thigh{side}", thigh_bm, cargo_mat, parent=leg_pivot)

        # Mid-thigh Flapped Cargo Pocket (frame_01, frame_03 outer thighs!)
        pkt_x = sx * 0.080
        link_obj(f"CargoPocket{side}", bm_box_uv(0.022, 0.108, 0.138), cargo_mat, loc=(pkt_x, 0.0, -0.225), parent=leg_pivot, smooth=False)
        link_obj(f"CargoFlap{side}", bm_box_uv(0.026, 0.112, 0.034), cargo_mat, loc=(sx * 0.082, 0.0, -0.165), parent=leg_pivot, smooth=False)

        # Knee Pivot (`z = -0.40` -> world `Y = 0.46m`)
        knee_pivot = make_empty(f"Knee{side}Pivot", (0, 0, -0.40), leg_pivot)

        # Slim Tapered Lower Cargo Pant (`0.015 -> -0.345`)
        shin_bm = bm_loft(
            [
                (-0.345, 0, 0.0, 0.052, 0.054),
                (-0.18, 0, -0.004, 0.060, 0.064),
                (0.015, 0, 0.002, 0.066, 0.068),
            ],
            segs=20,
        )
        link_obj(f"Shin{side}", shin_bm, cargo_mat, parent=knee_pivot)

        # Olive-Charcoal & Black Tactical Hiking Boot (`z = -0.305` top ankle down to sole bottom `-0.460` -> exact Y=0.000 ground!)
        boot_shaft_bm = bm_loft(
            [
                (-0.432, 0, 0.012, 0.054, 0.072),
                (-0.380, 0, 0.006, 0.056, 0.068),
                (-0.312, 0, 0.0, 0.056, 0.062),
            ],
            segs=18,
        )
        link_obj(f"BootShaft{side}", boot_shaft_bm, boot_olive_mat, parent=knee_pivot)

        # Boot Upper Olive Quarter + Black Toe Bumper & Heel Counter (point forward +Y!)
        vamp_bm = bm_loft(
            [
                (-0.435, 0, 0.055, 0.054, 0.118),
                (-0.398, 0, 0.048, 0.051, 0.106),
                (-0.365, 0, 0.025, 0.047, 0.080),
            ],
            segs=18,
        )
        link_obj(f"BootVamp{side}", vamp_bm, boot_olive_mat, parent=knee_pivot)

        # Black Toe Cap & Heel Counter
        toe_bm = bmesh.new()
        bmesh.ops.create_uvsphere(toe_bm, u_segments=16, v_segments=10, radius=0.054)
        bmesh.ops.scale(toe_bm, vec=(0.98, 1.38, 0.72), verts=toe_bm.verts)
        link_obj(f"BootToeCap{side}", toe_bm, boot_black_mat, loc=(0, 0.112, -0.415), parent=knee_pivot)
        link_obj(f"BootHeelCounter{side}", bm_box_uv(0.098, 0.072, 0.056), boot_black_mat, loc=(0, -0.026, -0.414), parent=knee_pivot, smooth=False)

        # Padded Collar Cuff
        collar_bm = bm_loft([(-0.320, 0, -0.002, 0.058, 0.064), (-0.300, 0, -0.002, 0.055, 0.061)], segs=18)
        link_obj(f"BootCollar{side}", collar_bm, boot_black_mat, parent=knee_pivot)

        # Crisp 3D Crisscross Laces + Metallic Eyelets along Boot Tongue!
        for l_idx, (ly, lz) in enumerate([(0.088, -0.392), (0.074, -0.368), (0.062, -0.344)]):
            link_obj(f"BootLaceX_{side}_{l_idx}", bm_box_uv(0.042, 0.010, 0.008), boot_black_mat, loc=(0, ly, lz), rot=(0.25, 0.45, 0), parent=knee_pivot, smooth=False)
            link_obj(f"BootLaceY_{side}_{l_idx}", bm_box_uv(0.042, 0.010, 0.008), boot_black_mat, loc=(0, ly, lz), rot=(0.25, -0.45, 0), parent=knee_pivot, smooth=False)
            for ex in (-0.024, 0.024):
                ey_m = bmesh.new()
                bmesh.ops.create_uvsphere(ey_m, u_segments=8, v_segments=6, radius=0.0055)
                link_obj(f"BootEyelet_{side}_{l_idx}_{ex}", ey_m, silver_pull_mat, loc=(ex, ly, lz), parent=knee_pivot)

        # Thick Lugged Rubber Outsole (`bottom at -0.460` => world Z = 0.000!)
        sole_main = bm_loft(
            [
                (-0.460, 0, 0.058, 0.059, 0.136),
                (-0.440, 0, 0.058, 0.060, 0.137),
                (-0.428, 0, 0.056, 0.057, 0.132),
            ],
            segs=20,
        )
        link_obj(f"BootOutsole{side}", sole_main, sole_mat, parent=knee_pivot)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PATH,
        export_format="GLB",
        export_image_format="AUTO",
        export_materials="EXPORT",
        export_normals=True,
        export_apply=True,
        export_yup=True,
    )
    print(f"[HeroBlender] Exported original hero character GLB -> {OUT_PATH} ({os.path.getsize(OUT_PATH) / 1024:.1f} KB)")


if __name__ == "__main__":
    build_hero()
