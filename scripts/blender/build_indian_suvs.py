"""
Blender 5.2 Headless Indian Iconic SUVs & Pickup Generator
Generates 3 PBR-ready GLB models under assets/models/vehicles/:
- fortuner.glb      (Toyota Fortuner Legender / 4x4 SUV, ~4.78m x 1.86m)
- thar_og.glb       (Mahindra Thar OG CRDe 4x4 w/ 7-slot grille, round lamps, spare tire, rollbar)
- bolero_camper.glb (Mahindra Bolero Camper Gold ZX 4WD Crew-Cab Pickup + open utility bed)

Orientation (matches vehicle_physics.ts & traffic_customers.ts forward axis):
- Blender -Y = Forward (+Z in glTF -> matches fwd = (sin(rotY), 0, cos(rotY)) & wheel roll +X!)
- Blender +Y = Rear    (-Z in glTF)
- Blender +Z = Up      (+Y in glTF, floor at Z=0.0)
- Wheel axes named WheelFLPivot / WheelFRPivot / WheelRLPivot / WheelRRPivot centered at tire axle!
"""

import math
import os
import bpy
import bmesh
from mathutils import Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(REPO_ROOT, "assets", "models", "vehicles")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, rough=0.45, metal=0.1, emissive=None, emissive_strength=0.0):
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emissive and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emissive
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
    return mat


def make_empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def link_obj(name, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, smooth=True):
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


def bm_box(sx, sy, sz, c=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def bm_cyl(r_top, r_bot, depth, segs=20, c=(0, 0, 0), rot_x=0.0, rot_y=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=depth)
    if rot_x:
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(rot_x, 3, "X"))
    if rot_y:
        bmesh.ops.rotate(bm, verts=bm.verts, matrix=Matrix.Rotation(rot_y, 3, "Y"))
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return bm


def bm_profile_extrude(pts_yz, half_widths_x, z_tumblehome_offset=0.0):
    """
    Lofts a closed longitudinal vehicle profile [(y, z), ...] across symmetric X slices.
    Accepts +Y=front authored coords cleanly and flips Y->-Y so Blender -Y (glTF +Z) is forward!
    """
    bm = bmesh.new()
    slices = []
    for _, x_pos in half_widths_x:
        row = []
        for y, z in pts_yz:
            narrow = 1.0 - max(0.0, (z - z_tumblehome_offset) * 0.22) if z_tumblehome_offset > 0 else 1.0
            row.append(bm.verts.new((x_pos * narrow, -y, z)))
        slices.append(row)

    n_pts = len(pts_yz)
    for si in range(len(slices) - 1):
        ra = slices[si]
        rb = slices[si + 1]
        for p in range(n_pts):
            pn = (p + 1) % n_pts
            bm.faces.new((ra[p], rb[p], rb[pn], ra[pn]))

    bm.faces.new(slices[0])
    bm.faces.new(list(reversed(slices[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def add_wheel(parent, name_prefix, x, y_fwd_neg, r_tire, w_tire, spokes, tire_mat, alloy_mat, chrome_mat, brake_mat, knobby=False):
    pivot = make_empty(f"{name_prefix}Pivot", (x, -y_fwd_neg, r_tire), parent)
    t_bm = bmesh.new()
    bmesh.ops.create_cone(t_bm, cap_ends=True, cap_tris=False, segments=26, radius1=r_tire, radius2=r_tire, depth=w_tire)
    bmesh.ops.rotate(t_bm, verts=t_bm.verts, matrix=Matrix.Rotation(math.pi * 0.5, 3, "Y"))
    link_obj(f"{name_prefix}Tire", t_bm, tire_mat, parent=pivot)

    n_treads = 16 if knobby else 12
    for ti in range(n_treads):
        ang = (ti / n_treads) * math.pi * 2.0
        ty = math.cos(ang) * (r_tire - 0.002)
        tz = math.sin(ang) * (r_tire - 0.002)
        lug_w = w_tire * (0.86 if knobby else 0.72)
        lug_h = 0.022 if knobby else 0.010
        lug = bm_box(lug_w, 0.036, lug_h)
        link_obj(f"{name_prefix}Lug_{ti}", lug, tire_mat, loc=(0, ty, tz), rot=(ang, 0, 0), parent=pivot, smooth=False)

    r_rim = r_tire * 0.60
    rim_dir = -1.0 if x < 0 else 1.0
    disk_x = rim_dir * (w_tire * 0.36)
    link_obj(
        f"{name_prefix}BrakeRotor",
        bm_cyl(r_rim * 0.74, r_rim * 0.74, 0.03, segs=18, c=(rim_dir * w_tire * 0.14, 0, 0), rot_y=math.pi * 0.5),
        brake_mat,
        parent=pivot,
    )
    link_obj(
        f"{name_prefix}RimLip",
        bm_cyl(r_rim, r_rim, w_tire * 0.24, segs=22, c=(rim_dir * w_tire * 0.38, 0, 0), rot_y=math.pi * 0.5),
        alloy_mat,
        parent=pivot,
    )
    for si in range(spokes):
        sang = (si / spokes) * math.pi * 2.0
        sy = math.cos(sang) * (r_rim * 0.45)
        sz = math.sin(sang) * (r_rim * 0.45)
        spoke = bm_box(0.035, 0.044, r_rim * 0.85)
        link_obj(f"{name_prefix}Spoke_{si}", spoke, chrome_mat if spokes == 6 else alloy_mat, loc=(disk_x + rim_dir * 0.015, sy, sz), rot=(sang - math.pi * 0.5, 0, 0), parent=pivot, smooth=False)

    link_obj(
        f"{name_prefix}Hub",
        bm_cyl(0.065, 0.065, 0.045, segs=12, c=(disk_x + rim_dir * 0.024, 0, 0), rot_y=math.pi * 0.5),
        chrome_mat,
        parent=pivot,
    )
    return pivot


def export_vehicle(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_materials="EXPORT",
        export_normals=True,
        export_apply=True,
        export_yup=True,
    )
    print(f"[IndianSUVsBlender] Exported {filename} ({os.path.getsize(path) / 1024:.1f} KB)")


# Note: For every vehicle below, authored Y>0 is flipped cleanly to -Y in Blender (glTF +Z forward!)
# ==============================================================================
# 1. TOYOTA FORTUNER 4x4 LEGENDER SUV (Pearl White + Black Roof Contrast)
# ==============================================================================
def build_fortuner():
    clear_scene()
    paint_mat = make_mat("CarPaint", (0.86, 0.88, 0.90, 1.0), rough=0.18, metal=0.28)
    black_roof = make_mat("CarTrim", (0.045, 0.048, 0.052, 1.0), rough=0.35, metal=0.15)
    chrome_mat = make_mat("Chrome", (0.78, 0.81, 0.84, 1.0), rough=0.14, metal=0.92)
    glass_mat = make_mat("CarGlass", (0.04, 0.07, 0.10, 1.0), rough=0.05, metal=0.18)
    drl_mat = make_mat("HeadLamp", (0.95, 0.98, 1.0, 1.0), rough=0.08, emissive=(0.95, 0.98, 1.0, 1.0), emissive_strength=1.5)
    tail_mat = make_mat("TailLamp", (0.75, 0.04, 0.04, 1.0), rough=0.14, emissive=(0.85, 0.08, 0.04, 1.0), emissive_strength=1.2)
    tire_mat = make_mat("Tire", (0.045, 0.046, 0.048, 1.0), rough=0.78)
    alloy_mat = make_mat("Alloy", (0.28, 0.30, 0.34, 1.0), rough=0.22, metal=0.82)
    brake_mat = make_mat("Brake", (0.22, 0.22, 0.24, 1.0), rough=0.45, metal=0.65)
    silver_skid = make_mat("SilverSkid", (0.58, 0.61, 0.64, 1.0), rough=0.32, metal=0.75)

    root = make_empty("FortunerRoot")

    lower_pts = [
        (2.36, 0.32), (2.40, 0.62), (2.28, 0.94), (1.30, 1.06),
        (-2.22, 1.12), (-2.36, 0.72), (-2.34, 0.34), (-1.90, 0.30), (1.95, 0.28)
    ]
    lower_slices = [(-1.0, -0.92), (-0.65, -0.88), (0.0, 0.0), (0.65, 0.88), (1.0, 0.92)]
    link_obj("FortunerLowerBody", bm_profile_extrude(lower_pts, lower_slices), paint_mat, parent=root)

    cabin_pts = [(1.36, 1.04), (0.60, 1.72), (-1.98, 1.72), (-2.26, 1.12)]
    cabin_slices = [(-1.0, -0.78), (0.0, 0.0), (1.0, 0.78)]
    link_obj("FortunerCabinPillars", bm_profile_extrude(cabin_pts, cabin_slices, z_tumblehome_offset=1.02), black_roof, parent=root)

    # Front glass at -0.96, rear glass at +2.13!
    link_obj("FrontGlass", bm_box(1.44, 0.06, 0.78), glass_mat, loc=(0, -0.96, 1.40), rot=(0.78, 0, 0), parent=root, smooth=False)
    link_obj("RearGlass", bm_box(1.42, 0.06, 0.56), glass_mat, loc=(0, 2.13, 1.42), rot=(-0.48, 0, 0), parent=root, smooth=False)
    link_obj("SideGlassL", bm_box(0.05, 2.38, 0.52), glass_mat, loc=(-0.74, 0.68, 1.38), rot=(0, -0.14, 0), parent=root, smooth=False)
    link_obj("SideGlassR", bm_box(0.05, 2.38, 0.52), glass_mat, loc=(0.74, 0.68, 1.38), rot=(0, 0.14, 0), parent=root, smooth=False)

    link_obj("FortunerGrille", bm_box(1.12, 0.12, 0.42), black_roof, loc=(0, -2.37, 0.70), parent=root, smooth=False)
    for gx in (-0.28, 0.0, 0.28):
        link_obj(f"GrilleSlat_{gx}", bm_box(0.32, 0.135, 0.035), chrome_mat, loc=(gx, -2.38, 0.78), parent=root, smooth=False)
    link_obj("FortunerBadge", bm_cyl(0.085, 0.085, 0.04, segs=14, c=(0, -2.43, 0.80), rot_x=math.pi * 0.5), chrome_mat, parent=root)
    link_obj("FrontSkid", bm_box(1.22, 0.16, 0.14), silver_skid, loc=(0, -2.33, 0.34), parent=root, smooth=False)
    link_obj("RearSkid", bm_box(1.28, 0.14, 0.14), silver_skid, loc=(0, 2.33, 0.36), parent=root, smooth=False)

    for sx in (-1, 1):
        link_obj(f"Headlamp_{sx}", bm_box(0.34, 0.14, 0.11), drl_mat, loc=(sx * 0.64, -2.34, 0.88), rot=(0, 0, -sx * 0.16), parent=root, smooth=False)
        link_obj(f"HeadlampPod_{sx}", bm_cyl(0.038, 0.038, 0.16, segs=12, c=(sx * 0.62, -2.36, 0.89), rot_x=math.pi * 0.5), chrome_mat, parent=root)
        link_obj(f"FogVent_{sx}", bm_box(0.24, 0.14, 0.24), black_roof, loc=(sx * 0.68, -2.32, 0.52), parent=root, smooth=False)
        link_obj(f"Taillight_{sx}", bm_box(0.44, 0.12, 0.10), tail_mat, loc=(sx * 0.62, 2.34, 0.98), parent=root, smooth=False)
        link_obj(f"BeltChrome_{sx}", bm_box(0.03, 2.75, 0.035), chrome_mat, loc=(sx * 0.90, 0.55, 1.07), parent=root, smooth=False)
        link_obj(f"DoorHandleF_{sx}", bm_box(0.04, 0.18, 0.035), chrome_mat, loc=(sx * 0.93, -0.18, 0.94), parent=root, smooth=False)
        link_obj(f"DoorHandleR_{sx}", bm_box(0.04, 0.18, 0.035), chrome_mat, loc=(sx * 0.93, 0.72, 0.94), parent=root, smooth=False)
        link_obj(f"ArchFlareF_{sx}", bm_box(0.10, 0.88, 0.10), black_roof, loc=(sx * 0.90, -1.42, 0.82), parent=root, smooth=False)
        link_obj(f"ArchFlareR_{sx}", bm_box(0.10, 0.88, 0.10), black_roof, loc=(sx * 0.90, 1.36, 0.82), parent=root, smooth=False)
        link_obj(f"SideStep_{sx}", bm_box(0.18, 2.15, 0.07), silver_skid, loc=(sx * 0.95, 0.0, 0.26), parent=root, smooth=False)
        link_obj(f"RoofRail_{sx}", bm_box(0.05, 1.95, 0.06), chrome_mat, loc=(sx * 0.58, 0.70, 1.76), parent=root, smooth=False)
        link_obj(f"ORVM_{sx}", bm_box(0.18, 0.12, 0.10), black_roof, loc=(sx * 0.94, -0.92, 1.15), parent=root, smooth=False)

    link_obj("RearChromeBar", bm_box(0.92, 0.06, 0.05), chrome_mat, loc=(0, 2.36, 0.98), parent=root, smooth=False)
    link_obj("RoofSpoiler", bm_box(1.36, 0.24, 0.08), black_roof, loc=(0, 2.02, 1.73), parent=root, smooth=False)
    link_obj("SharkFin", bm_box(0.05, 0.16, 0.08), black_roof, loc=(0, 1.55, 1.76), parent=root, smooth=False)

    for nm, wx, wy in [("WheelFL", -0.84, 1.42), ("WheelFR", 0.84, 1.42), ("WheelRL", -0.84, -1.36), ("WheelRR", 0.84, -1.36)]:
        add_wheel(root, nm, wx, wy, 0.40, 0.26, 6, tire_mat, alloy_mat, chrome_mat, brake_mat, knobby=False)

    export_vehicle("fortuner.glb")


# ==============================================================================
# 2. MAHINDRA THAR OG CRDe 4x4 (Rocky Beige + Bolted Black Fenders + Spare Tire)
# ==============================================================================
def build_thar_og():
    clear_scene()
    paint_mat = make_mat("CarPaint", (0.58, 0.50, 0.38, 1.0), rough=0.38, metal=0.12)
    black_plastic = make_mat("CarTrim", (0.04, 0.042, 0.045, 1.0), rough=0.72, metal=0.05)
    soft_top = make_mat("SoftTop", (0.06, 0.062, 0.066, 1.0), rough=0.88)
    chrome_mat = make_mat("Chrome", (0.76, 0.78, 0.82, 1.0), rough=0.18, metal=0.88)
    glass_mat = make_mat("CarGlass", (0.05, 0.09, 0.12, 1.0), rough=0.05, metal=0.15)
    lamp_mat = make_mat("HeadLamp", (1.0, 0.94, 0.82, 1.0), rough=0.10, emissive=(1.0, 0.92, 0.76, 1.0), emissive_strength=1.4)
    tail_mat = make_mat("TailLamp", (0.78, 0.05, 0.04, 1.0), rough=0.16, emissive=(0.85, 0.08, 0.04, 1.0), emissive_strength=1.2)
    tire_mat = make_mat("Tire", (0.042, 0.044, 0.046, 1.0), rough=0.82)
    alloy_mat = make_mat("Alloy", (0.18, 0.19, 0.21, 1.0), rough=0.32, metal=0.72)
    brake_mat = make_mat("Brake", (0.22, 0.22, 0.24, 1.0), rough=0.48, metal=0.6)

    root = make_empty("TharOGRoot")

    # Front = -Y (Chamfered Bonnet + 7-Slot Grille + Sculpted Canopy Top)
    hood_pts = [(1.82, 0.58), (1.84, 0.94), (1.72, 1.14), (0.62, 1.18), (0.60, 0.58)]
    hood_slices = [(-1.0, -0.58), (0.0, 0.0), (1.0, 0.58)]
    link_obj("TharHood", bm_profile_extrude(hood_pts, hood_slices), paint_mat, parent=root)
    link_obj("TharGrilleMask", bm_box(1.14, 0.10, 0.48), paint_mat, loc=(0, -1.82, 0.88), parent=root, smooth=False)
    for slot_x in (-0.30, -0.20, -0.10, 0.0, 0.10, 0.20, 0.30):
        link_obj(f"TharSlot_{slot_x}", bm_box(0.055, 0.12, 0.34), black_plastic, loc=(slot_x, -1.83, 0.87), parent=root, smooth=False)
    for latch_x in (-0.50, 0.50):
        link_obj(f"TharHoodLatch_{latch_x}", bm_box(0.06, 0.11, 0.045), black_plastic, loc=(latch_x, -1.68, 1.04), parent=root, smooth=False)
    link_obj("TharSnorkel", bm_cyl(0.042, 0.042, 0.62, segs=10, c=(0.76, -0.68, 1.38)), black_plastic, parent=root)

    for sx in (-1, 1):
        link_obj(
            f"TharLampRing_{sx}",
            bm_cyl(0.118, 0.118, 0.08, segs=18, c=(sx * 0.44, -1.84, 0.90), rot_x=math.pi * 0.5),
            chrome_mat,
            parent=root,
        )
        link_obj(
            f"TharRoundLamp_{sx}",
            bm_cyl(0.092, 0.092, 0.095, segs=18, c=(sx * 0.44, -1.85, 0.90), rot_x=math.pi * 0.5),
            lamp_mat,
            parent=root,
        )
        # Sculpted front & rear fender arches with angled front lips + side amber repeater
        link_obj(f"TharFrontFender_{sx}", bm_box(0.32, 0.92, 0.10), black_plastic, loc=(sx * 0.74, -1.26, 0.96), parent=root, smooth=False)
        link_obj(f"TharFrontFenderLip_{sx}", bm_box(0.32, 0.26, 0.10), black_plastic, loc=(sx * 0.74, -1.78, 0.84), rot=(0.68, 0, 0), parent=root, smooth=False)
        link_obj(f"TharRearFlare_{sx}", bm_box(0.24, 0.90, 0.10), black_plastic, loc=(sx * 0.81, 1.16, 0.96), parent=root, smooth=False)
        link_obj(f"TharRearFlareLip_{sx}", bm_box(0.24, 0.26, 0.10), black_plastic, loc=(sx * 0.81, 1.66, 0.84), rot=(-0.65, 0, 0), parent=root, smooth=False)
        link_obj(f"TharRockSlider_{sx}", bm_box(0.16, 1.48, 0.08), black_plastic, loc=(sx * 0.84, -0.05, 0.36), parent=root, smooth=False)
        link_obj(f"TharDoor_{sx}", bm_box(0.10, 1.10, 0.68), paint_mat, loc=(sx * 0.74, -0.08, 0.82), parent=root, smooth=False)
        link_obj(f"TharHandle_{sx}", bm_box(0.04, 0.16, 0.04), black_plastic, loc=(sx * 0.80, 0.18, 0.96), parent=root, smooth=False)
        link_obj(f"TharORVM_{sx}", bm_box(0.14, 0.09, 0.14), black_plastic, loc=(sx * 0.88, -0.58, 1.22), parent=root, smooth=False)
        link_obj(f"TharSideGlass_{sx}", bm_box(0.045, 0.92, 0.44), glass_mat, loc=(sx * 0.70, 1.02, 1.44), rot=(0, sx * 0.14, 0), parent=root, smooth=False)
        link_obj(f"TharTailLamp_{sx}", bm_box(0.12, 0.08, 0.24), tail_mat, loc=(sx * 0.72, 1.82, 0.82), parent=root, smooth=False)

    link_obj("TharLowerTub", bm_box(1.48, 2.52, 0.66), paint_mat, loc=(0, 0.54, 0.78), parent=root, smooth=False)
    link_obj("TharFrontBumper", bm_box(1.74, 0.24, 0.20), black_plastic, loc=(0, -1.94, 0.46), parent=root, smooth=False)
    link_obj("TharBullBar", bm_box(0.86, 0.08, 0.24), black_plastic, loc=(0, -1.98, 0.66), parent=root, smooth=False)
    link_obj("TharRearBumper", bm_box(1.72, 0.20, 0.18), black_plastic, loc=(0, 1.88, 0.46), parent=root, smooth=False)

    link_obj("TharWinFrame", bm_box(1.46, 0.08, 0.68), paint_mat, loc=(0, -0.50, 1.46), rot=(0.24, 0, 0), parent=root, smooth=False)
    link_obj("TharWindshield", bm_box(1.32, 0.05, 0.56), glass_mat, loc=(0, -0.51, 1.46), rot=(0.24, 0, 0), parent=root, smooth=False)
    # Tapered authentic Thar sloped soft-top/hardtop canopy instead of flat brick box
    canopy_pts = [(0.42, 1.78), (-0.45, 1.82), (-1.56, 1.76), (-1.80, 1.14), (-1.62, 1.12), (-1.42, 1.66), (0.34, 1.70)]
    canopy_slices = [(-1.0, -0.73), (-0.85, -0.68), (0.85, 0.68), (1.0, 0.73)]
    link_obj("TharCanopyTop", bm_profile_extrude(canopy_pts, canopy_slices, z_tumblehome_offset=1.14), soft_top, parent=root)
    link_obj("TharRearGlass", bm_box(1.12, 0.05, 0.44), glass_mat, loc=(0, 1.70, 1.48), rot=(-0.24, 0, 0), parent=root, smooth=False)
    for rx in (-0.64, 0.64):
        link_obj(f"RollCageBar_{rx}", bm_cyl(0.032, 0.032, 0.68, segs=8, c=(rx, 0.58, 1.42)), black_plastic, parent=root)
        link_obj(f"RollCageRear_{rx}", bm_cyl(0.032, 0.032, 0.68, segs=8, c=(rx, 1.52, 1.42)), black_plastic, parent=root)

    sp_pivot = add_wheel(root, "SpareTire", 0.0, -1.94, 0.39, 0.24, 5, tire_mat, alloy_mat, chrome_mat, brake_mat, knobby=True)
    sp_pivot.location = (0.0, 1.94, 0.96)
    sp_pivot.rotation_euler = (0, 0, math.pi * 0.5)

    for nm, wx, wy in [("WheelFL", -0.82, 1.26), ("WheelFR", 0.82, 1.26), ("WheelRL", -0.82, -1.16), ("WheelRR", 0.82, -1.16)]:
        add_wheel(root, nm, wx, wy, 0.42, 0.27, 5, tire_mat, alloy_mat, chrome_mat, brake_mat, knobby=True)

    export_vehicle("thar_og.glb")


# ==============================================================================
# 3. MAHINDRA BOLERO CAMPER GOLD ZX 4WD CREW-CAB PICKUP
# ==============================================================================
def build_bolero_camper():
    clear_scene()
    paint_mat = make_mat("CarPaint", (0.88, 0.86, 0.81, 1.0), rough=0.28, metal=0.14)
    gold_stripe = make_mat("CamperStripe", (0.76, 0.56, 0.22, 1.0), rough=0.32, metal=0.45)
    black_trim = make_mat("CarTrim", (0.05, 0.052, 0.056, 1.0), rough=0.68, metal=0.06)
    chrome_mat = make_mat("Chrome", (0.76, 0.78, 0.82, 1.0), rough=0.16, metal=0.88)
    glass_mat = make_mat("CarGlass", (0.06, 0.10, 0.14, 1.0), rough=0.06, metal=0.15)
    lamp_mat = make_mat("HeadLamp", (1.0, 0.96, 0.86, 1.0), rough=0.10, emissive=(1.0, 0.94, 0.78, 1.0), emissive_strength=1.35)
    tail_mat = make_mat("TailLamp", (0.82, 0.05, 0.04, 1.0), rough=0.16, emissive=(0.85, 0.08, 0.04, 1.0), emissive_strength=1.15)
    tire_mat = make_mat("Tire", (0.045, 0.046, 0.048, 1.0), rough=0.80)
    alloy_mat = make_mat("Alloy", (0.45, 0.47, 0.50, 1.0), rough=0.30, metal=0.75)
    brake_mat = make_mat("Brake", (0.22, 0.22, 0.24, 1.0), rough=0.48, metal=0.6)

    root = make_empty("BoleroCamperRoot")

    hood_cab_pts = [
        (2.40, 0.38), (2.42, 0.84), (2.34, 1.10), (1.36, 1.18),
        (1.06, 1.80), (-0.42, 1.80), (-0.42, 0.36), (1.92, 0.36)
    ]
    cab_slices = [(-1.0, -0.86), (0.0, 0.0), (1.0, 0.86)]
    link_obj("CamperFrontCab", bm_profile_extrude(hood_cab_pts, cab_slices, z_tumblehome_offset=1.18), paint_mat, parent=root)

    link_obj("BoleroGrille", bm_box(1.02, 0.10, 0.36), black_trim, loc=(0, -2.39, 0.90), parent=root, smooth=False)
    for gx in (-0.28, 0.0, 0.28):
        link_obj(f"BoleroSlat_{gx}", bm_box(0.24, 0.12, 0.18), chrome_mat, loc=(gx, -2.40, 0.92), parent=root, smooth=False)
    link_obj("CamperFrontBumper", bm_box(1.78, 0.22, 0.22), black_trim, loc=(0, -2.44, 0.44), parent=root, smooth=False)
    link_obj("CamperBullBar", bm_box(1.04, 0.08, 0.30), black_trim, loc=(0, -2.51, 0.72), parent=root, smooth=False)
    link_obj("CamperBashPlate", bm_box(0.92, 0.14, 0.16), chrome_mat, loc=(0, -2.46, 0.34), parent=root, smooth=False)

    link_obj("CamperWindshield", bm_box(1.48, 0.06, 0.62), glass_mat, loc=(0, -1.22, 1.48), rot=(0.44, 0, 0), parent=root, smooth=False)
    link_obj("CamperRearCabGlass", bm_box(1.34, 0.06, 0.48), glass_mat, loc=(0, 0.43, 1.48), parent=root, smooth=False)
    for sx in (-1, 1):
        link_obj(f"CamperLamp_{sx}", bm_box(0.32, 0.10, 0.20), lamp_mat, loc=(sx * 0.68, -2.39, 0.90), parent=root, smooth=False)
        link_obj(f"CamperSideGlass_{sx}", bm_box(0.05, 1.32, 0.48), glass_mat, loc=(sx * 0.78, -0.34, 1.46), rot=(0, sx * 0.10, 0), parent=root, smooth=False)
        link_obj(f"CamperStep_{sx}", bm_box(0.16, 1.56, 0.06), black_trim, loc=(sx * 0.90, -0.38, 0.32), parent=root, smooth=False)
        link_obj(f"CamperArchF_{sx}", bm_box(0.12, 0.88, 0.14), black_trim, loc=(sx * 0.85, -1.48, 0.76), parent=root, smooth=False)
        link_obj(f"CamperDoorHandle_{sx}", bm_box(0.04, 0.16, 0.035), black_trim, loc=(sx * 0.87, -0.02, 1.02), parent=root, smooth=False)
        link_obj(f"CamperORVM_{sx}", bm_box(0.16, 0.10, 0.18), black_trim, loc=(sx * 0.96, -1.12, 1.28), parent=root, smooth=False)
        link_obj(f"CamperGoldDecal_{sx}", bm_box(0.03, 1.65, 0.12), gold_stripe, loc=(sx * 0.87, -0.32, 0.72), parent=root, smooth=False)
        link_obj(f"CamperMudflap_{sx}", bm_box(0.24, 0.04, 0.24), black_trim, loc=(sx * 0.82, 1.98, 0.28), parent=root, smooth=False)

    # Open Pickup Cargo Bed (+Y in Blender -> -Z rear!)
    link_obj("CamperBedFloor", bm_box(1.66, 1.98, 0.16), black_trim, loc=(0, 1.43, 0.64), parent=root, smooth=False)
    link_obj("CamperBedChassis", bm_box(1.42, 1.92, 0.26), black_trim, loc=(0, 1.42, 0.46), parent=root, smooth=False)
    for sx in (-1, 1):
        link_obj(f"CamperBedSide_{sx}", bm_box(0.12, 1.98, 0.56), paint_mat, loc=(sx * 0.81, 1.43, 0.92), parent=root, smooth=False)
        link_obj(f"CamperBedStripe_{sx}", bm_box(0.03, 1.88, 0.12), gold_stripe, loc=(sx * 0.87, 1.43, 0.86), parent=root, smooth=False)
        link_obj(f"CamperBedFlare_{sx}", bm_box(0.14, 0.90, 0.22), black_trim, loc=(sx * 0.85, 1.48, 0.72), parent=root, smooth=False)
        link_obj(f"CamperTailLamp_{sx}", bm_box(0.14, 0.08, 0.32), tail_mat, loc=(sx * 0.78, 2.43, 0.88), parent=root, smooth=False)
        link_obj(f"RollBarPillar_{sx}", bm_cyl(0.036, 0.036, 0.62, segs=10, c=(sx * 0.70, 0.50, 1.48)), black_trim, parent=root)
        link_obj(f"RollBarBrace_{sx}", bm_cyl(0.032, 0.032, 0.78, segs=10, c=(sx * 0.70, 0.82, 1.40), rot_x=-0.72), black_trim, parent=root)
    link_obj("RollBarTop", bm_cyl(0.036, 0.036, 1.42, segs=10, c=(0, 0.50, 1.78), rot_y=math.pi * 0.5), black_trim, parent=root)

    link_obj("CamperTailgate", bm_box(1.52, 0.10, 0.54), paint_mat, loc=(0, 2.38, 0.91), parent=root, smooth=False)
    link_obj("CamperTailLatch", bm_box(0.24, 0.05, 0.08), chrome_mat, loc=(0, 2.44, 1.08), parent=root, smooth=False)
    link_obj("CamperRearBumper", bm_box(1.76, 0.18, 0.16), black_trim, loc=(0, 2.46, 0.44), parent=root, smooth=False)

    for nm, wx, wy in [("WheelFL", -0.82, 1.48), ("WheelFR", 0.82, 1.48), ("WheelRL", -0.82, -1.48), ("WheelRR", 0.82, -1.48)]:
        add_wheel(root, nm, wx, wy, 0.39, 0.25, 5, tire_mat, alloy_mat, chrome_mat, brake_mat, knobby=True)

    export_vehicle("bolero_camper.glb")


if __name__ == "__main__":
    build_fortuner()
    build_thar_og()
    build_bolero_camper()
    print("[IndianSUVsBlender] All 3 Indian SUV/Pickup GLBs exported cleanly.")
