"""
Blender 5.2 Headless Custom Bikaner City Landmarks Generator
Generates UV-ready, origin-aligned GLB meshes under assets/models/bikaner/.
"""

import math
import os
import bpy
import bmesh

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "models", "bikaner")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.72, metallic=0.0):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    return mat


def add_mesh(name, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), smooth=True):
    mesh = bpy.data.meshes.new(name)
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
    return obj


def bm_box(sx, sy, sz, c=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def bm_cyl(rt, rb, d, segs=16, c=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=rb, radius2=rt, depth=d)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def bm_sphere(r, segs=14, rings=8, scale=(1, 1, 1), c=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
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
    print(f"[BikanerBlender] Exported {filename} ({os.path.getsize(path) / 1024:.1f} KB)")


def build_fountain_circle():
    clear_scene()
    red = make_mat("FountainDulmera", (0.64, 0.34, 0.24, 1.0), 0.78)
    cream = make_mat("FountainMarble", (0.91, 0.87, 0.79, 1.0), 0.38)
    brass = make_mat("FountainBrass", (0.82, 0.62, 0.22, 1.0), 0.30, 0.85)

    # Circular traffic curb ring + outer sandstone scalloped rim + tiered central lotus bowls
    add_mesh("OuterCurb", bm_cyl(4.9, 5.1, 0.28, 24, (0, 0, 0.14)), red)
    add_mesh("BasinFloor", bm_cyl(4.2, 4.2, 0.14, 24, (0, 0, 0.22)), cream)
    for seg in range(12):
        ang = (seg * math.pi * 2) / 12
        add_mesh(f"RimPost_{seg}", bm_box(0.45, 0.45, 0.78), cream, (math.cos(ang) * 4.4, math.sin(ang) * 4.4, 0.55), (0, 0, ang), smooth=False)
    add_mesh("PedestalLow", bm_cyl(0.95, 1.35, 1.4, 16, (0, 0, 0.95)), red)
    add_mesh("BowlOne", bm_cyl(2.1, 0.85, 0.45, 18, (0, 0, 1.75)), cream)
    add_mesh("PedestalMid", bm_cyl(0.55, 0.72, 1.25, 14, (0, 0, 2.55)), red)
    add_mesh("BowlTwo", bm_cyl(1.2, 0.45, 0.36, 16, (0, 0, 3.25)), cream)
    add_mesh("FinialSpire", bm_cyl(0.05, 0.26, 0.95, 10, (0, 0, 3.85)), brass)
    export_glb("fountain_circle.glb")


def build_collectorate_portico():
    clear_scene()
    red = make_mat("CollRedSandstone", (0.68, 0.37, 0.25, 1.0), 0.78)
    gold = make_mat("CollKhariTrim", (0.82, 0.59, 0.37, 1.0), 0.72)
    cream = make_mat("CollCreamPlaster", (0.90, 0.84, 0.73, 1.0), 0.65)
    glass = make_mat("CollDarkGlass", (0.14, 0.22, 0.28, 1.0), 0.18, 0.15)

    # Grand two-story colonial-Rajasthani Collectorate wing (32m x 14m)
    add_mesh("Plinth", bm_box(34.0, 16.0, 0.7, (0, 0, 0.35)), gold, smooth=False)
    add_mesh("MainBlock", bm_box(31.0, 13.0, 8.6, (0, 0, 5.0)), red, smooth=False)
    # Central projecting double-height portico
    add_mesh("PorticoDeck", bm_box(9.6, 5.0, 0.7, (0, -8.5, 0.35)), gold, smooth=False)
    for px in (-4.0, -1.4, 1.4, 4.0):
        add_mesh(f"Col_{px}", bm_cyl(0.28, 0.34, 7.8, 12, (px, -10.3, 4.55)), cream)
    add_mesh("PedimentGable", bm_box(10.2, 4.4, 1.6, (0, -8.6, 9.5)), cream, smooth=False)
    add_mesh("CentralClockCap", bm_cyl(1.4, 1.4, 0.45, 16), gold, (0, -10.85, 9.6), (math.pi * 0.5, 0, 0))
    # Twin Wing Dome Chhatris & Window Bays
    for sx in (-12.5, 12.5):
        add_mesh(f"DomeDrum_{sx}", bm_cyl(1.6, 1.7, 1.5, 12, (sx, 0, 10.1)), gold)
        add_mesh(f"DomeCap_{sx}", bm_sphere(1.65, 14, 8, (1, 1, 0.85), (sx, 0, 10.9)), cream)
    for wx in (-12, -8, -4.5, 4.5, 8, 12):
        for wz in (2.8, 6.6):
            add_mesh(f"Win_{wx}_{wz}", bm_box(2.1, 0.25, 2.2, (wx, -6.58, wz)), glass, smooth=False)
            add_mesh(f"WinCap_{wx}_{wz}", bm_box(2.4, 0.55, 0.22, (wx, -6.72, wz + 1.25)), cream, smooth=False)
    # Continuous roof parapet cornice
    add_mesh("Cornice", bm_box(32.2, 13.8, 0.55, (0, 0, 9.55)), cream, smooth=False)
    export_glb("collectorate_portico.glb")


def build_minerva_facade():
    clear_scene()
    cream = make_mat("MinervaCream", (0.91, 0.85, 0.72, 1.0), 0.65)
    terra = make_mat("MinervaMaroon", (0.58, 0.19, 0.16, 1.0), 0.68)
    gold = make_mat("MinervaGold", (0.85, 0.66, 0.24, 1.0), 0.35, 0.7)
    glass = make_mat("MinervaFoyer", (0.16, 0.14, 0.12, 1.0), 0.22, 0.1)

    add_mesh("AuditoriumMass", bm_box(16.0, 20.0, 9.2, (0, 0, 4.6)), cream, smooth=False)
    add_mesh("ArtDecoFin", bm_box(5.4, 1.6, 11.4, (0, -10.2, 5.7)), terra, smooth=False)
    for fx in (-6.5, -3.5, 3.5, 6.5):
        add_mesh(f"Flute_{fx}", bm_box(0.65, 0.6, 9.0, (fx, -10.1, 4.5)), terra, smooth=False)
    # Iconic KEM Road projecting cinema marquee
    add_mesh("MarqueeCanopy", bm_box(11.8, 3.4, 1.05, (0, -11.4, 4.2)), terra, smooth=False)
    add_mesh("MarqueeTrim", bm_box(12.0, 3.5, 0.18, (0, -11.4, 4.78)), gold, smooth=False)
    add_mesh("LobbyGlass", bm_box(9.0, 0.35, 3.4, (0, -10.0, 1.7)), glass, smooth=False)
    export_glb("minerva_facade.glb")


def build_soorsagar_ghat_pavilion():
    clear_scene()
    stone = make_mat("GhatKhariStone", (0.78, 0.56, 0.38, 1.0), 0.76)
    cream = make_mat("GhatMarbleRoof", (0.92, 0.88, 0.80, 1.0), 0.52)
    brass = make_mat("GhatBrass", (0.84, 0.65, 0.22, 1.0), 0.28, 0.85)

    add_mesh("BaradariDeck", bm_box(8.8, 8.8, 0.65, (0, 0, 0.32)), stone, smooth=False)
    for px in (-3.4, 0, 3.4):
        for py in (-3.4, 3.4):
            add_mesh(f"Col_{px}_{py}", bm_cyl(0.18, 0.22, 3.3, 10, (px, py, 2.2)), stone)
    for py in (0,):
        for px in (-3.4, 3.4):
            add_mesh(f"ColSide_{px}", bm_cyl(0.18, 0.22, 3.3, 10, (px, py, 2.2)), stone)
    add_mesh("RoofSlab", bm_box(9.4, 9.4, 0.42, (0, 0, 4.05)), stone, smooth=False)
    add_mesh("Chhajja", bm_box(10.4, 10.4, 0.12, (0, 0, 3.82)), stone, smooth=False)
    add_mesh("CenterDome", bm_sphere(2.2, 16, 10, (1, 1, 0.82), (0, 0, 4.55)), cream)
    add_mesh("Kalash", bm_cyl(0.03, 0.14, 0.72, 10, (0, 0, 6.45)), brass)
    export_glb("soorsagar_ghat_pavilion.glb")


def build_traffic_signal_gantry():
    clear_scene()
    pole = make_mat("SignalSteel", (0.20, 0.22, 0.24, 1.0), 0.42, 0.82)
    band = make_mat("SignalYellow", (0.88, 0.68, 0.12, 1.0), 0.45, 0.15)
    add_mesh("BasePlinth", bm_cyl(0.28, 0.34, 0.55, 10, (0, 0, 0.27)), pole)
    add_mesh("MainPost", bm_cyl(0.12, 0.15, 5.4, 10, (0, 0, 2.95)), pole)
    add_mesh("SafetyBand", bm_cyl(0.145, 0.15, 0.45, 10, (0, 0, 1.5)), band)
    add_mesh("CantileverArm", bm_cyl(0.08, 0.11, 4.2, 8), pole, (1.9, 0, 5.35), (0, math.pi * 0.5, 0))
    add_mesh("SignalHead", bm_box(0.55, 0.38, 1.45, (3.2, 0, 4.85)), pole, smooth=False)
    export_glb("traffic_signal_gantry.glb")


def build_bikaner_haveli_detailed():
    clear_scene()
    red = make_mat("HaveliRedStone", (0.64, 0.33, 0.23, 1.0), 0.78)
    gold = make_mat("HaveliKhari", (0.80, 0.57, 0.37, 1.0), 0.72)
    wood = make_mat("HaveliTeak", (0.26, 0.14, 0.08, 1.0), 0.70)
    cream = make_mat("HaveliCream", (0.91, 0.85, 0.74, 1.0), 0.65)

    # 13m x 9.5m x 9.6m two-story detailed sandstone Bikaneri Haveli with colonnade & jharokhas
    add_mesh("Plinth", bm_box(13.4, 9.8, 0.55, (0, 0, 0.27)), gold, smooth=False)
    add_mesh("LowerBody", bm_box(12.6, 8.6, 4.2, (0, 0.3, 2.6)), red, smooth=False)
    add_mesh("UpperBody", bm_box(12.8, 9.0, 4.6, (0, 0.1, 7.0)), gold, smooth=False)
    # Front arcade porch pillars
    for px in (-5.0, -1.7, 1.7, 5.0):
        add_mesh(f"ArcadeCol_{px}", bm_cyl(0.20, 0.24, 3.8, 10, (px, -4.45, 2.4)), cream)
    add_mesh("VerandaRoof", bm_box(13.2, 1.5, 0.35, (0, -4.3, 4.55)), gold, smooth=False)
    # Two protruding carved sandstone jharokha bays + chhajja eaves
    for jx in (-3.6, 3.6):
        add_mesh(f"JharokhaBox_{jx}", bm_box(2.4, 0.85, 2.6, (jx, -4.65, 6.8)), red, smooth=False)
        add_mesh(f"JharokhaShutter_{jx}", bm_box(1.5, 0.18, 1.7, (jx, -5.05, 6.8)), wood, smooth=False)
        add_mesh(f"JharokhaCap_{jx}", bm_box(2.8, 1.15, 0.22, (jx, -4.75, 8.2)), cream, smooth=False)
    add_mesh("RoofParapet", bm_box(13.0, 9.2, 0.85, (0, 0.1, 9.6)), red, smooth=False)
    for tx in (-5.6, 5.6):
        add_mesh(f"CornerTurret_{tx}", bm_sphere(0.75, 10, 6, (1, 1, 0.9), (tx, -4.1, 10.4)), cream)
    export_glb("bikaner_haveli_detailed.glb")


if __name__ == "__main__":
    build_fountain_circle()
    build_collectorate_portico()
    build_minerva_facade()
    build_soorsagar_ghat_pavilion()
    build_traffic_signal_gantry()
    build_bikaner_haveli_detailed()
    print("[BikanerBlender] All 6 city landmark GLBs exported to", OUT_DIR)
