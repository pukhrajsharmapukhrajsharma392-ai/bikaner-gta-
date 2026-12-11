"""
Blender 5.2 Headless Historical Asset Builder for Junagarh Fort (Bikaner)
Generates UV-ready, origin-aligned GLB meshes under assets/models/junagarh/.

Usage:
  "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --python scripts/blender/build_junagarh_assets.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "models", "junagarh")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.72, metallic=0.0, coat=0.0):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if coat > 0 and "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = coat
    return mat


def add_mesh_obj(name, bm, mat, location=(0, 0, 0), rotation=(0, 0, 0), smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    if mat is not None:
        obj.data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def bm_box(sx, sy, sz, center=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=center, verts=bm.verts)
    return bm


def bm_cyl(r_top, r_bot, depth, segs=12, center=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r_bot,
        radius2=r_top,
        depth=depth,
    )
    bmesh.ops.translate(bm, vec=center, verts=bm.verts)
    return bm


def bm_sphere(radius, segs=12, rings=8, scale=(1, 1, 1), center=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.translate(bm, vec=center, verts=bm.verts)
    return bm


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_materials="EXPORT",
        export_normals=True,
        export_apply=True,
        export_yup=True,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"[JunagarhBlender] Exported {filename} ({size_kb:.1f} KB)")


def build_suraj_pol_elephant():
    """Twin sculpted red-sandstone ceremonial war elephant statue for Suraj Pol plinths."""
    clear_scene()
    red_stone = make_mat("DulmeraRedStone", (0.58, 0.27, 0.19, 1.0), roughness=0.80)
    gold_trim = make_mat("RoyalCaparisonGold", (0.78, 0.56, 0.20, 1.0), roughness=0.45, metallic=0.35)
    red_cloth = make_mat("CrimsonHowdahCloth", (0.52, 0.12, 0.10, 1.0), roughness=0.72)
    ivory = make_mat("ElephantTusk", (0.91, 0.87, 0.78, 1.0), roughness=0.42)

    # Pedestal slab
    add_mesh_obj("Plinth", bm_box(1.5, 2.2, 0.24, (0, 0, 0.12)), red_stone, smooth=False)
    # Torso (Blender Z is up; Y is forward/back)
    add_mesh_obj("Torso", bm_sphere(0.68, 14, 10, (0.85, 1.25, 0.82), (0, 0, 1.18)), red_stone)
    # Four pillar legs
    for lx, ly in [(-0.34, 0.52), (0.34, 0.52), (-0.34, -0.52), (0.34, -0.52)]:
        add_mesh_obj(f"Leg_{lx}_{ly}", bm_cyl(0.17, 0.20, 0.82, 10, (lx, ly, 0.65)), red_stone)
    # Head + cranial dome + ears
    add_mesh_obj("Head", bm_sphere(0.42, 12, 10, (0.95, 1.05, 1.08), (0, 0.88, 1.48)), red_stone)
    for side in (-1, 1):
        add_mesh_obj(
            f"Ear_{side}",
            bm_sphere(0.28, 10, 8, (0.28, 0.9, 1.15), (side * 0.43, 0.78, 1.48)),
            red_stone,
            rotation=(0, 0, side * 0.22),
        )
        # Curved tusk (oriented +Y forward)
        add_mesh_obj(
            f"Tusk_{side}",
            bm_cyl(0.02, 0.065, 0.55, 8),
            ivory,
            location=(side * 0.20, 1.18, 1.26),
            rotation=(math.radians(-68), 0, side * 0.15),
        )
    # Sculpted raised arched trunk
    for i in range(6):
        t = i / 5.0
        ty = 1.24 + math.sin(t * 1.9) * 0.30
        tz = 1.38 - t * 0.65 + (t * t) * 0.28
        r = 0.13 * (1 - 0.52 * t)
        add_mesh_obj(
            f"Trunk_{i}",
            bm_cyl(r * 0.88, r, 0.19, 8),
            red_stone,
            location=(0, ty, tz),
            rotation=(math.radians(-20 + t * 55), 0, 0),
        )
    # Saddle blanket (jhul) + miniature carved howdah ridge + gold fore-band
    add_mesh_obj("SaddleCloth", bm_box(1.18, 1.05, 0.52, (0, -0.05, 1.48)), red_cloth, smooth=False)
    add_mesh_obj("SaddleTrim", bm_box(1.22, 1.10, 0.10, (0, -0.05, 1.24)), gold_trim, smooth=False)
    add_mesh_obj("HowdahSeat", bm_box(0.68, 0.72, 0.28, (0, -0.04, 1.82)), gold_trim, smooth=False)
    # Sculpted mahout torso + turban
    add_mesh_obj("MahoutBody", bm_cyl(0.14, 0.18, 0.44, 8, (0, 0.46, 1.92)), red_stone)
    add_mesh_obj("MahoutHead", bm_sphere(0.11, 10, 8, (1, 1, 1), (0, 0.46, 2.22)), red_stone)
    add_mesh_obj("MahoutTurban", bm_sphere(0.13, 10, 6, (1.1, 1.1, 0.65), (0, 0.46, 2.30)), gold_trim)

    export_glb("suraj_pol_elephant.glb")


def build_spiked_pol_door():
    """Single heavy teak Pol gate leaf (hinge at X=0, Y=0, Z=0 in Three.js space; width=2.1m, height=4.2m)."""
    clear_scene()
    teak = make_mat("TeakTimber", (0.24, 0.13, 0.08, 1.0), roughness=0.78)
    iron = make_mat("ForgedIron", (0.14, 0.14, 0.16, 1.0), roughness=0.45, metallic=0.88)
    brass = make_mat("PolBrassRing", (0.76, 0.55, 0.22, 1.0), roughness=0.32, metallic=0.90)

    w, h, t = 2.10, 4.20, 0.14
    # Main leaf sits in +X (0..2.10), Z height (0..4.20)
    add_mesh_obj("DoorLeaf", bm_box(w, t, h, (w * 0.5, 0, h * 0.5)), teak, smooth=False)
    # Raised panel stiles & iron horizontal strap bands
    for hz in [0.45, 1.35, 2.30, 3.30]:
        add_mesh_obj(f"IronStrap_{hz}", bm_box(w * 0.96, t + 0.03, 0.12, (w * 0.5, 0, hz)), iron, smooth=False)
    # 5 columns x 6 rows of war-elephant deterrent iron spikes facing front (-Y)
    for row_z in [1.15, 1.70, 2.25, 2.80, 3.35, 3.85]:
        for col_x in [0.28, 0.65, 1.05, 1.45, 1.82]:
            for face_sgn in (-1, 1):
                add_mesh_obj(
                    f"Spike_{row_z}_{col_x}_{face_sgn}",
                    bm_cyl(0.005, 0.042, 0.16, 6),
                    iron,
                    location=(col_x, face_sgn * (t * 0.5 + 0.07), row_z),
                    rotation=(face_sgn * math.pi * 0.5, 0, 0),
                )
    # Heavy brass knocker ring
    add_mesh_obj("BrassBoss", bm_cyl(0.09, 0.10, 0.04, 12), brass, location=(w * 0.78, -t * 0.52, 1.65), rotation=(math.pi * 0.5, 0, 0))
    add_mesh_obj("KnockerRing", bm_cyl(0.08, 0.08, 0.03, 14), brass, location=(w * 0.78, -t * 0.56, 1.54), rotation=(math.pi * 0.5, 0, 0))

    export_glb("spiked_pol_door.glb")


def build_jharokha_carved():
    """Carved Rajput overhanging balcony box (Jharokha) with serpentine brackets and chhajja eaves."""
    clear_scene()
    sandstone = make_mat("KhariSandstone", (0.76, 0.53, 0.36, 1.0), roughness=0.78)
    dark_wood = make_mat("JharokhaWood", (0.28, 0.16, 0.10, 1.0), roughness=0.72)
    lattice = make_mat("JaaliScreen", (0.64, 0.43, 0.28, 1.0), roughness=0.82)

    # Corbelled serpentine brackets under sill
    for bx in (-0.95, 0.0, 0.95):
        add_mesh_obj(f"BracketTop_{bx}", bm_box(0.24, 0.78, 0.32, (bx, -0.39, 0.46)), sandstone, smooth=False)
        add_mesh_obj(f"BracketStep_{bx}", bm_box(0.20, 0.48, 0.26, (bx, -0.24, 0.20)), sandstone, smooth=False)
    # Floor slab & pierced jaali balustrade front + sides
    add_mesh_obj("BalconyFloor", bm_box(2.40, 0.92, 0.18, (0, -0.46, 0.70)), sandstone, smooth=False)
    add_mesh_obj("ParapetFront", bm_box(2.36, 0.12, 0.78, (0, -0.86, 1.15)), lattice, smooth=False)
    for sx in (-1.12, 1.12):
        add_mesh_obj(f"ParapetSide_{sx}", bm_box(0.12, 0.86, 0.78, (sx, -0.46, 1.15)), lattice, smooth=False)
        # Fluted corner colonnette pillars
        add_mesh_obj(f"ColFront_{sx}", bm_cyl(0.08, 0.095, 1.45, 10, (sx, -0.84, 2.25)), sandstone)
    add_mesh_obj("ColMidL", bm_cyl(0.07, 0.085, 1.45, 10, (-0.38, -0.84, 2.25)), sandstone)
    add_mesh_obj("ColMidR", bm_cyl(0.07, 0.085, 1.45, 10, (0.38, -0.84, 2.25)), sandstone)
    # Recessed dark timber shutter backdrop
    add_mesh_obj("TimberBack", bm_box(2.15, 0.10, 1.85, (0, -0.05, 1.72)), dark_wood, smooth=False)
    # Triple arched lintel & sloped Rajput chhajja canopy roof
    add_mesh_obj("ArchBand", bm_box(2.48, 0.96, 0.32, (0, -0.48, 3.05)), sandstone, smooth=False)
    add_mesh_obj(
        "ChhajjaEave",
        bm_box(2.85, 0.65, 0.10, (0, -0.92, 2.95)),
        sandstone,
        rotation=(math.radians(24), 0, 0),
        smooth=False,
    )
    # Curved ribbed Bangla roof crest
    add_mesh_obj("BanglaRoof", bm_sphere(1.25, 14, 8, (1.12, 0.48, 0.42), (0, -0.46, 3.22)), sandstone)
    add_mesh_obj("RoofKalash", bm_cyl(0.02, 0.08, 0.34, 8, (0, -0.46, 3.74)), lattice)

    export_glb("jharokha_carved.glb")


def build_chhatri_dome():
    """Sandstone 4-pillar Chhatri pavilion with chhajja eaves, fluted dome & brass kalash."""
    clear_scene()
    stone = make_mat("DulmeraPinkStone", (0.74, 0.46, 0.34, 1.0), roughness=0.78)
    cream = make_mat("CreamStucco", (0.91, 0.85, 0.74, 1.0), roughness=0.68)
    gold = make_mat("KalashBrass", (0.86, 0.68, 0.22, 1.0), roughness=0.28, metallic=0.88)

    add_mesh_obj("Plinth", bm_box(3.8, 3.8, 0.36, (0, 0, 0.18)), stone, smooth=False)
    for px in (-1.35, 1.35):
        for py in (-1.35, 1.35):
            add_mesh_obj(f"PillarBase_{px}_{py}", bm_box(0.42, 0.42, 0.28, (px, py, 0.50)), stone, smooth=False)
            add_mesh_obj(f"Pillar_{px}_{py}", bm_cyl(0.14, 0.17, 2.45, 10, (px, py, 1.85)), stone)
            add_mesh_obj(f"Cap_{px}_{py}", bm_box(0.46, 0.46, 0.22, (px, py, 3.16)), stone, smooth=False)
    # Architrave + cantilevered chhajja eaves
    add_mesh_obj("Entablature", bm_box(3.55, 3.55, 0.34, (0, 0, 3.44)), stone, smooth=False)
    for i, rot in enumerate([0, math.pi * 0.5, math.pi, math.pi * 1.5]):
        r_vec = Vector((0, -2.05, 3.22))
        r_vec.rotate(Euler((0, 0, rot)))
        add_mesh_obj(
            f"Chhajja_{i}",
            bm_box(4.2, 0.72, 0.09),
            stone,
            location=r_vec,
            rotation=(math.radians(26), 0, rot),
            smooth=False,
        )
    # Octagonal drum + fluted onion dome + inverted lotus + kalash spire
    add_mesh_obj("Drum", bm_cyl(1.42, 1.48, 0.42, 8, (0, 0, 3.82)), stone, smooth=False)
    add_mesh_obj("MainDome", bm_sphere(1.42, 16, 10, (1.0, 1.0, 0.88), (0, 0, 4.18)), cream)
    add_mesh_obj("LotusCap", bm_cyl(0.16, 0.42, 0.18, 12, (0, 0, 5.42)), stone)
    add_mesh_obj("KalashSpire", bm_cyl(0.02, 0.11, 0.58, 10, (0, 0, 5.78)), gold)

    export_glb("chhatri_dome.glb")


def build_cusped_arch_pillar():
    """Two-pillar cusped Rajput-Mughal archway bay (span=3.4m, height=3.8m) for courtyards & durbar."""
    clear_scene()
    stone = make_mat("ArcadePinkSandstone", (0.78, 0.50, 0.37, 1.0), roughness=0.76)
    gilt = make_mat("ArchGildTrim", (0.80, 0.62, 0.26, 1.0), roughness=0.38, metallic=0.65)

    span = 3.40
    h = 3.80
    for px in (-span * 0.5 + 0.22, span * 0.5 - 0.22):
        add_mesh_obj(f"ColBase_{px}", bm_box(0.46, 0.46, 0.30, (px, 0, 0.15)), stone, smooth=False)
        add_mesh_obj(f"Shaft_{px}", bm_cyl(0.16, 0.19, 2.35, 12, (px, 0, 1.46)), stone)
        add_mesh_obj(f"ColCap_{px}", bm_box(0.48, 0.48, 0.24, (px, 0, 2.75)), gilt, smooth=False)
    # Multi-foil cusped arch segments across the top
    num_vous = 9
    arch_r = (span - 0.55) * 0.5
    for i in range(num_vous):
        ang = math.pi * (0.12 + 0.76 * (i / (num_vous - 1)))
        ax = -math.cos(ang) * arch_r
        az = 2.78 + math.sin(ang) * (arch_r * 0.65)
        add_mesh_obj(
            f"Cusp_{i}",
            bm_cyl(0.14, 0.18, 0.36, 8),
            stone,
            location=(ax, 0, az),
            rotation=(math.pi * 0.5, ang - math.pi * 0.5, 0),
        )
    # Upper spandrel beam + relief molding
    add_mesh_obj("LintelBeam", bm_box(span, 0.42, 0.38, (0, 0, h - 0.19)), stone, smooth=False)
    add_mesh_obj("CorniceLine", bm_box(span + 0.12, 0.52, 0.10, (0, 0, h - 0.04)), gilt, smooth=False)

    export_glb("cusped_arch_pillar.glb")


def build_sandstone_stair_flight():
    """12-step Dulmera sandstone stair flight (width 3.4m, run 6.4m in +Y / -Z Three.js, rise 4.0m)."""
    clear_scene()
    step_stone = make_mat("StairRedSandstone", (0.64, 0.33, 0.23, 1.0), roughness=0.84)
    rail_stone = make_mat("StairBalustrade", (0.76, 0.54, 0.36, 1.0), roughness=0.76)

    steps = 12
    w = 3.40
    total_run = 6.40
    total_rise = 4.00
    step_run = total_run / steps
    step_rise = total_rise / steps
    for i in range(steps):
        cz = (i + 0.5) * step_rise
        cy = (i + 0.5) * step_run - total_run * 0.5
        # Solid riser block downward cleanly so steps never look paper-thin
        add_mesh_obj(
            f"Step_{i}",
            bm_box(w - 0.28, step_run + 0.04, (i + 1) * step_rise),
            step_stone,
            location=(0, cy, ((i + 1) * step_rise) * 0.5),
            smooth=False,
        )
    # Angled side balustrade cheeks (slope pitch = atan2(4.0, 6.4))
    slope_len = math.hypot(total_run, total_rise)
    pitch = math.atan2(total_rise, total_run)
    for sx in (-w * 0.5 + 0.08, w * 0.5 - 0.08):
        add_mesh_obj(
            f"Stringer_{sx}",
            bm_box(0.18, slope_len, 0.92),
            rail_stone,
            location=(sx, 0, total_rise * 0.5 + 0.35),
            rotation=(pitch, 0, 0),
            smooth=False,
        )
        add_mesh_obj(
            f"NewelLow_{sx}",
            bm_box(0.28, 0.28, 1.10, (sx, -total_run * 0.5, 0.55)),
            rail_stone,
            smooth=False,
        )
        add_mesh_obj(
            f"NewelTop_{sx}",
            bm_box(0.28, 0.28, 1.10, (sx, total_run * 0.5, total_rise + 0.55)),
            rail_stone,
            smooth=False,
        )

    export_glb("sandstone_stair_flight.glb")


def build_ww1_biplane_exhibit():
    """Museum replica WWI De Havilland DH.9-style biplane housed in Ganga Niwas Durbar Hall."""
    clear_scene()
    canvas_wing = make_mat("DopedLinenWing", (0.76, 0.67, 0.48, 1.0), roughness=0.68)
    olive_body = make_mat("OliveFuselage", (0.28, 0.31, 0.21, 1.0), roughness=0.62)
    mahogany = make_mat("PropWood", (0.34, 0.16, 0.08, 1.0), roughness=0.45)
    steel = make_mat("BracedSteel", (0.24, 0.25, 0.27, 1.0), roughness=0.42, metallic=0.80)
    rubber = make_mat("TireRubber", (0.10, 0.10, 0.11, 1.0), roughness=0.90)

    # Fuselage (aligned along Y)
    add_mesh_obj("FuselageMain", bm_box(0.84, 4.40, 0.78, (0, 0.10, 1.25)), olive_body, smooth=False)
    add_mesh_obj("EngineCowling", bm_cyl(0.32, 0.40, 0.95, 10), steel, location=(0, 2.75, 1.25), rotation=(math.pi * 0.5, 0, 0))
    # Tailplane & fin
    add_mesh_obj("TailHoriz", bm_box(2.30, 0.78, 0.06, (0, -2.15, 1.38)), canvas_wing, smooth=False)
    add_mesh_obj("TailVert", bm_box(0.06, 0.85, 0.92, (0, -2.15, 1.78)), olive_body, smooth=False)
    # Upper & lower cambered biplane wings (6.8m span!)
    add_mesh_obj("UpperWing", bm_box(6.80, 1.22, 0.10, (0, 0.95, 2.42)), canvas_wing, smooth=False)
    add_mesh_obj("LowerWing", bm_box(6.40, 1.15, 0.10, (0, 0.88, 1.02)), canvas_wing, smooth=False)
    # Interplane wooden wing struts
    for sx in (-2.55, -1.35, -0.45, 0.45, 1.35, 2.55):
        for sy in (0.58, 1.26):
            add_mesh_obj(f"Strut_{sx}_{sy}", bm_cyl(0.032, 0.032, 1.40, 6, (sx, sy, 1.72)), mahogany)
    # Two-blade mahogany propeller + brass hub
    add_mesh_obj("PropBlade", bm_box(0.16, 0.05, 1.95), mahogany, location=(0, 3.26, 1.25), rotation=(0, math.radians(28), 0), smooth=False)
    add_mesh_obj("PropSpinner", bm_cyl(0.04, 0.15, 0.24, 10), steel, location=(0, 3.30, 1.25), rotation=(math.pi * 0.5, 0, 0))
    # Undercarriage struts + twin main landing wheels resting at Z=0
    add_mesh_obj("Axle", bm_cyl(0.035, 0.035, 1.65, 8), steel, location=(0, 1.35, 0.36), rotation=(0, math.pi * 0.5, 0))
    for wx in (-0.82, 0.82):
        add_mesh_obj(f"Wheel_{wx}", bm_cyl(0.36, 0.36, 0.14, 16), rubber, location=(wx, 1.35, 0.36), rotation=(0, math.pi * 0.5, 0))
        add_mesh_obj(f"WheelHub_{wx}", bm_cyl(0.22, 0.22, 0.16, 12), canvas_wing, location=(wx, 1.35, 0.36), rotation=(0, math.pi * 0.5, 0))
        add_mesh_obj(f"GearLeg_{wx}", bm_cyl(0.035, 0.035, 0.95, 6), steel, location=(wx * 0.65, 1.35, 0.78), rotation=(0, math.radians(-wx * 18), 0))
    # Tail skid resting cleanly at ground
    add_mesh_obj("TailSkid", bm_cyl(0.03, 0.03, 0.55, 6), mahogany, location=(0, -2.05, 0.65), rotation=(math.radians(32), 0, 0))

    export_glb("ww1_biplane_exhibit.glb")


def build_royal_swing_jhoola():
    """Ornate brass and carved wood royal swing (Jhoola) for Gaj Mandir apartment."""
    clear_scene()
    wood = make_mat("CarvedTeakGaj", (0.28, 0.13, 0.07, 1.0), roughness=0.58)
    brass = make_mat("JhoolaGiltBrass", (0.85, 0.65, 0.22, 1.0), roughness=0.25, metallic=0.90)
    velvet = make_mat("RoyalCrimsonVelvet", (0.56, 0.09, 0.14, 1.0), roughness=0.88)

    # Side carved pedestal posts + cross transom bar
    for sx in (-1.10, 1.10):
        add_mesh_obj(f"Foot_{sx}", bm_box(0.28, 1.15, 0.16, (sx, 0, 0.08)), wood, smooth=False)
        add_mesh_obj(f"Post_{sx}", bm_cyl(0.065, 0.085, 2.38, 10, (sx, 0, 1.32)), wood)
        add_mesh_obj(f"Finial_{sx}", bm_cyl(0.02, 0.08, 0.24, 10, (sx, 0, 2.62)), brass)
        # Hanging brass chain rods down to swing seat
        for cy in (-0.28, 0.28):
            add_mesh_obj(f"Chain_{sx}_{cy}", bm_cyl(0.015, 0.015, 1.72, 6, (sx * 0.78, cy, 1.56)), brass)
    add_mesh_obj("TopBeam", bm_box(2.48, 0.16, 0.18, (0, 0, 2.46)), brass, smooth=False)
    # Suspended wooden throne bench + crimson velvet bolster cushions
    add_mesh_obj("SeatPlank", bm_box(1.82, 0.72, 0.10, (0, 0, 0.68)), wood, smooth=False)
    add_mesh_obj("SeatCushion", bm_box(1.66, 0.64, 0.12, (0, 0, 0.78)), velvet, smooth=False)
    add_mesh_obj("SeatBack", bm_box(1.74, 0.10, 0.56, (0, -0.32, 1.02)), velvet, smooth=False)

    export_glb("royal_swing_jhoola.glb")


if __name__ == "__main__":
    build_suraj_pol_elephant()
    build_spiked_pol_door()
    build_jharokha_carved()
    build_chhatri_dome()
    build_cusped_arch_pillar()
    build_sandstone_stair_flight()
    build_ww1_biplane_exhibit()
    build_royal_swing_jhoola()
    print("[JunagarhBlender] All 8 GLB assets ready in", OUT_DIR)
