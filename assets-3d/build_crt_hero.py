"""Build and export Javier's Sony CPD-G400 desktop scene."""

from __future__ import annotations

import gzip
import math
import os
import sys
from collections.abc import Callable
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from build_personal_props import (
    build_bezel_stickers,
    build_drive_deck,
    build_lain_overhead_cables,
    build_personal_cd_collection,
    build_trinitron_rear_cables,
    front_legend,
    mold_outline,
    molded_shell,
)
TEXTURE_DIR = SCRIPT_DIR / "textures"
EXPORT_DIR = SCRIPT_DIR / "exports"
RENDER_DIR = SCRIPT_DIR / "renders"

EXPORT_DIR.mkdir(parents=True, exist_ok=True)
RENDER_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Helpers (live-MCP safe, Blender 4.5 node-type lookups)
# ---------------------------------------------------------------------------

def get_or_create_collection(name: str, parent: bpy.types.Collection | None = None) -> bpy.types.Collection:
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


def link_obj(obj: bpy.types.Object, col: bpy.types.Collection) -> bpy.types.Object:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def get_bsdf(mat: bpy.types.Material) -> bpy.types.Node:
    return next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")


def set_smooth_angle(obj: bpy.types.Object, angle_deg: float = 32.0) -> None:
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    for poly in mesh.polygons:
        poly.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(mesh)
    threshold = math.radians(angle_deg)
    for edge in bm.edges:
        if len(edge.link_faces) == 2:
            edge.smooth = edge.calc_face_angle(0.0) <= threshold
        else:
            edge.smooth = False
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def add_bevel(obj: bpy.types.Object, width: float = 0.0025, segments: int = 2, angle_deg: float = 30.0) -> None:
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_deg)
    mod.use_clamp_overlap = True


def rounded_rect_ring(w: float, h: float, r: float, corner_segs: int = 4) -> list[tuple[float, float]]:
    hw, hh = w * 0.5, h * 0.5
    r = min(r, hw * 0.45, hh * 0.45)
    pts: list[tuple[float, float]] = []
    corners = [
        (hw - r, hh - r, 0.0, math.pi * 0.5),
        (-hw + r, hh - r, math.pi * 0.5, math.pi),
        (-hw + r, -hh + r, math.pi, math.pi * 1.5),
        (hw - r, -hh + r, math.pi * 1.5, math.pi * 2.0),
    ]
    for cx, cz, a0, a1 in corners:
        for si in range(corner_segs):
            a = a0 + (a1 - a0) * (si / corner_segs)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def create_box(
    name: str,
    size: tuple[float, float, float],
    location: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    bevel: float = 0.002,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    link_obj(obj, col)
    obj.data.materials.append(mat)
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=2)
    set_smooth_angle(obj, 34.0)
    if parent is not None:
        obj.parent = parent
    return obj


def create_cylinder(
    name: str,
    radius: float,
    depth: float,
    location: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    vertices: int = 32,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0008,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=vertices,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    link_obj(obj, col)
    obj.data.materials.append(mat)
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=2, angle_deg=35.0)
    set_smooth_angle(obj, 40.0)
    if parent is not None:
        obj.parent = parent
    return obj


def create_merged_boxes(
    name: str,
    boxes: list[tuple[tuple[float, float, float], tuple[float, float, float], tuple[float, float, float]]],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    parent: bpy.types.Object | None = None,
    bevel: float = 0.0,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    for size, loc, rot in boxes:
        ret = bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = size
        for v in ret["verts"]:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz
        rot_m = Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X")
        bmesh.ops.transform(bm, matrix=Matrix.Translation(loc) @ rot_m, verts=ret["verts"])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    link_obj(obj, col)
    obj.data.materials.append(mat)
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=1, angle_deg=35.0)
    set_smooth_angle(obj, 34.0)
    if parent is not None:
        obj.parent = parent
    return obj


def create_sticky_note(
    name: str,
    size: float,
    location: tuple[float, float, float],
    rotation_deg: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    parent: bpy.types.Object,
) -> bpy.types.Object:
    """Thin paper sticky note with proper front-face UVs (X->U, Z->V) and subtle bottom-right corner curl."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    nx, nz = 6, 6
    grid = []
    for iz in range(nz + 1):
        v_norm = iz / nz
        z = (v_norm - 0.5) * size
        row = []
        for ix in range(nx + 1):
            u_norm = ix / nx
            x = (u_norm - 0.5) * size
            # Subtle lifted curl near bottom-right free corner (u->1, v->0)
            curl = (u_norm ** 2) * ((1.0 - v_norm) ** 2)
            y = -0.0028 * curl
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iz in range(nz):
        for ix in range(nx):
            v00 = grid[iz][ix]
            v10 = grid[iz][ix + 1]
            v11 = grid[iz + 1][ix + 1]
            v01 = grid[iz + 1][ix]
            face = bm.faces.new((v00, v10, v11, v01))
            for loop, uv in zip(
                face.loops,
                [(ix / nx, iz / nz), ((ix + 1) / nx, iz / nz), ((ix + 1) / nx, (iz + 1) / nz), (ix / nx, (iz + 1) / nz)],
            ):
                loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = tuple(math.radians(a) for a in rotation_deg)
    link_obj(obj, col)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    solid = obj.modifiers.new(name="Solidify", type="SOLIDIFY")
    solid.thickness = 0.0005
    obj.parent = parent
    return obj


def world_pt(parent: bpy.types.Object, local_xyz: tuple[float, float, float]) -> tuple[float, float, float]:
    """Compute world-space coordinates from a parent's transform (works before depsgraph update)."""
    p = parent.matrix_basis @ Vector(local_xyz)
    cur = parent.parent
    while cur is not None:
        p = cur.matrix_basis @ p
        cur = cur.parent
    return (p.x, p.y, p.z)


# ---------------------------------------------------------------------------
# Sony CPD-G400: February 2000 product brochure and Operating Instructions p. 5
# ---------------------------------------------------------------------------

def create_trinitron_front_bezel(
    w: float, h: float, aperture_w: float, aperture_h: float, aperture_z: float, depth: float,
    col: bpy.types.Collection, mats: dict[str, bpy.types.Material], head: bpy.types.Object,
) -> bpy.types.Object:
    """Crown the face and roll its chin into the perimeter without moving the optical seat."""
    outline = mold_outline(w, h, 0.025)
    lip = [(x, z + aperture_z) for x, z in mold_outline(aperture_w + 0.014, aperture_h + 0.014, 0.008)]
    seat = [(x, z + aperture_z) for x, z in mold_outline(aperture_w, aperture_h, 0.0016)]
    rings = []
    for inset, y in ((0.003, depth), (0.0006, 0.045), (0, 0.026), (0.001, 0.014), (0.0016, 0.004), (0.0028, -0.002)):
        outline_ring = mold_outline(w - 2 * inset, h - 2 * inset, 0.025 - inset * 0.5)
        rings.append([(x, y - 0.010 * (1 - (x / (w / 2)) ** 2) * max(0.0, -z / (h / 2)), z) for x, z in outline_ring])
    for t, y in ((0.0, -0.0045), (0.27, -0.0068), (0.56, -0.0061), (0.84, -0.0043), (1.0, -0.0035)):
        ring = []
        for (x, z), (ax, az) in zip(outline, lip):
            x, z = x + (ax - x) * (0.10 + 0.90 * t), z + (az - z) * (0.10 + 0.90 * t)
            chin = max(0.0, min(1.0, (-z - 0.11) / 0.10))
            crown = (1.0 - (x / (w / 2)) ** 2) * (0.002 + 0.009 * chin)
            ring.append((x, y - crown, z))
        rings.append(ring)
    inner_start = len(rings) - 1
    rings.extend([[(x, y, z) for x, z in seat] for y in (0.009, depth)])
    return molded_shell("SM_CRT_FrontBezel", rings, col, mats["crt_putty"], head,
                        close=True, inner_mat=mats["crt_inner"], inner_start=inner_start)


def create_trinitron_rear_housing(
    w: float, h: float, depth: float, col: bpy.types.Collection,
    mats: dict[str, bpy.types.Material], head: bpy.types.Object,
) -> None:
    """Full shoulder, tapered tube neck and inset-looking side slots follow one smooth shell."""
    stations = [
        (0.001, .982, .982, .027, 0), (0.005, .990, .989, .031, 0),
        (0.027, .985, .979, .039, -.002), (0.076, .961, .939, .048, -.008),
        (0.130, .911, .858, .056, -.017), (0.190, .824, .746, .057, -.027),
        (0.251, .719, .619, .049, -.038), (0.307, .621, .508, .037, -.048),
        (0.350, .547, .465, .024, -.051), (0.376, .526, .451, .018, -.051),
        (0.384, .501, .427, .014, -.051),
    ]
    housing = molded_shell("SM_CRT_RearHousing", [
        [(x, depth + y, z + cz) for x, z in mold_outline(w * sw, h * sh, r)]
        for y, sw, sh, r, cz in stations
    ], col, mats["crt_rear_putty"], head)
    tree = BVHTree.FromPolygons([v.co for v in housing.data.vertices], [p.vertices[:] for p in housing.data.polygons])
    verts, faces = [], []
    for side in (-1, 1):
        for i in range(9):
            z = .126 - i * .0070
            start_y = depth + .033
            end_y = depth + .100 + i * .0055
            ring = []
            for y, dz in ((start_y, 0), (start_y + .0015, -.0017), (end_y - .0015, -.0017),
                          (end_y, 0), (end_y - .0015, .0017), (start_y + .0015, .0017)):
                point, *_ = tree.ray_cast(Vector((side, y, z + dz)), Vector((-side, 0, 0)))
                ring.append((point.x + side * .00030, y, z + dz))
            # Subdivide along each slot so the tapered side cannot swallow the dark inlay.
            start = len(verts)
            for j in range(6):
                t = j / 5
                for a, b in ((ring[1], ring[2]), (ring[5], ring[4])):
                    y, zz = a[1] + (b[1] - a[1]) * t, a[2]
                    point, *_ = tree.ray_cast(Vector((side, y, zz)), Vector((-side, 0, 0)))
                    verts.append((point.x + side * .00038, y, zz))
                if j:
                    face = tuple(start + k for k in (2*j-2, 2*j, 2*j+1, 2*j-1))
                    faces.append(face if side == 1 else face[::-1])
            verts.extend([ring[0], ring[3]])
            for face in ((start+1, start+12, start), (start+10, start+13, start+11)):
                faces.append(face if side == 1 else face[::-1])
    mesh = bpy.data.meshes.new("SM_CRT_CoolingLouvers")
    mesh.from_pydata(verts, [], faces)
    louvers = link_obj(bpy.data.objects.new(mesh.name, mesh), col)
    louvers.parent = head
    mesh.materials.append(mats["dark_recess"])


def create_swivel_tilt_stand(
    col: bpy.types.Collection, mat_body: bpy.types.Material,
    mat_dark: bpy.types.Material, parent: bpy.types.Object,
) -> None:
    """Low swept foot, recessed turntable and rise into the tube's belly."""
    def base(name, profile, mat):
        rings = [[(rx * math.cos(a), cy + ry * math.sin(a), z)
                  for i in range(36) for a in (math.tau * i / 36,)] for z, rx, ry, cy in profile]
        molded_shell(name, rings, col, mat, parent)

    base("SM_CRT_SwivelSeam", [(0, .122, .119, .031), (.004, .130, .126, .029),
                              (.010, .131, .128, .028)], mat_dark)
    base("SM_CRT_SwivelBase", [(.004, .125, .120, .028), (.006, .141, .137, .026),
                             (.012, .145, .139, .025), (.018, .142, .136, .028),
                             (.024, .129, .123, .037), (.036, .098, .090, .052),
                             (.043, .082, .078, .060), (.045, .076, .074, .061)], mat_body)
    base("SM_CRT_TiltPivot", [(.043, .074, .071, .060), (.049, .074, .071, .060)], mat_dark)
    base("SM_CRT_TiltBowl", [(.047, .071, .068, .059), (.052, .076, .076, .052),
                            (.061, .087, .103, .042), (.075, .100, .120, .032),
                            (.092, .108, .126, .027), (.120, .102, .123, .028)], mat_body)


def bezel_projector(bezel: bpy.types.Object) -> Callable[[float, float], float]:
    """Sample the triangulated face under each control and vinyl decal."""
    mesh = bezel.data
    mesh.calc_loop_triangles()
    tree = BVHTree.FromPolygons([v.co for v in mesh.vertices], [t.vertices[:] for t in mesh.loop_triangles], all_triangles=True)

    def face_y(x: float, z: float) -> float:
        point, *_ = tree.ray_cast(Vector((x, -0.1, z)), Vector((0, 1, 0)))
        if point is None:
            raise ValueError(f"Bezel detail outside molding at x={x:.4f}, z={z:.4f}")
        return point.y

    return face_y


def seat_control(bezel: bpy.types.Object, cutter: bpy.types.Object) -> None:
    """Cut a shallow blind pocket; keep the insert independently movable and named."""
    mod = bezel.modifiers.new(cutter.name, "BOOLEAN")
    mod.object = cutter
    mod.solver = "EXACT"
    bpy.context.view_layer.objects.active = bezel
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def build_sony_controls(
    bezel: bpy.types.Object, face_y: Callable[[float, float], float], head: bpy.types.Object,
    col: bpy.types.Collection, mats: dict[str, bpy.types.Material],
) -> None:
    """Sony operating instructions p. 5: RESET and INPUT left, DisplayMouse and power right."""
    def round_part(name, at, radius, depth, mat, vertices=24):
        return create_cylinder(name, radius, depth, at, col, mats[mat], vertices=vertices,
                               rotation=(math.pi / 2, 0, 0), bevel=0, parent=head)

    # Preserve untouched mold normals: boolean tessellation otherwise pulls the highlights into each pocket.
    norm_source = bezel.copy()
    norm_source.data = bezel.data.copy()
    col.objects.link(norm_source)
    norm_source.hide_render = True
    for label, x, w in (("Reset", -.123, .009), ("Input", -.091, .022)):
        z = -.179
        y = face_y(x, z)
        cutter = create_box(label, (w, .015, .0065), (x, y-.004, z), col, mats["dark_recess"], parent=head, bevel=0)
        seat_control(bezel, cutter)
        create_box(f"SM_CRT_OSD_MicroButtons_{label}Well", (w-.0003, .0007, .0062), (x, y+.003, z),
                   col, mats["dark_recess"], parent=head, bevel=0)
        create_box(f"SM_CRT_OSD_MicroButtons_{label}", (.005, .0038, .0037), (x + (.004 if label == "Input" else 0), y+.001, z),
                   col, mats["btn_osd"], parent=head, bevel=.0007)
        front_legend(f"SM_CRT_{label}Legend", label.upper(), .019 if label == "Input" else .015,
                     x, z+.008, face_y, col, mats["legend"], head)

    x, z = .077, -.177
    y = face_y(x, z)
    cutter = round_part("DisplayMousePocket", (x, y-.006, z), .0145, .022, "dark_recess")
    seat_control(bezel, cutter)
    round_part("SM_CRT_DisplayMouseCollar", (x, y+.0035, z), .0142, .0025, "dark_recess")
    # Domed 4-way rocker with a broad, almost-flush perimeter.
    rings = [[(x + r * math.cos(a), y + dy, z + r * math.sin(a))
              for i in range(24) for a in (math.tau * i / 24,)]
             for r, dy in ((.0128, .004), (.0128, .0018), (.0119, -.0004), (.009, -.002), (.0045, -.0028), (.001, -.003))]
    molded_shell("SM_CRT_DisplayMouse", rings, col, mats["crt_putty"], head)
    front_legend("SM_CRT_MenuLegend", "MENU", .014, x, z+.022, face_y, col, mats["legend"], head)

    x, z = .125, -.178
    y = face_y(x, z)
    seat_control(bezel, round_part("PowerPocket", (x, y-.006, z), .0113, .020, "dark_recess"))
    ring = [[(x + r*math.cos(a), y+dy, z + r*math.sin(a)) for i in range(24) for a in (math.tau*i/24,)]
            for r, dy in ((.0111, .003), (.0111, .0005), (.0095, .0005), (.0090, .003))]
    molded_shell("SM_CRT_PwrSurround", ring, col, mats["crt_putty"], head, close=True)
    round_part("SM_CRT_PwrRecess", (x, y+.003, z), .0094, .0013, "dark_recess")
    round_part("SM_CRT_PwrButton", (x, y+.0017, z), .0078, .0025, "btn_osd")
    led_x, led_z = x + .016, z+.011
    round_part("SM_CRT_PwrLED", (led_x, face_y(led_x, led_z), led_z), .0017, .001, "led_green", 12)

    normals = bezel.modifiers.new("Molded surface normals", "DATA_TRANSFER")
    normals.object = norm_source
    normals.use_loop_data = True
    normals.data_types_loops = {"CUSTOM_NORMAL"}
    normals.loop_mapping = "POLYINTERP_NEAREST"
    normals.use_max_distance = True
    normals.max_distance = .0015
    bpy.ops.object.modifier_apply(modifier=normals.name)
    source_mesh = norm_source.data
    bpy.data.objects.remove(norm_source, do_unlink=True)
    bpy.data.meshes.remove(source_mesh)

    front_legend("SM_CRT_SonyBadge", "SONY", .048, 0, -.146, face_y, col, mats["sony_badge"], head)
    front_legend("SM_CRT_TrinitronLegend", "Trinitron", .033, -.164, .183, face_y, col, mats["legend"], head)
    front_legend("SM_CRT_ModelLegend", "Multiscan G400", .049, .101, .180, face_y, col, mats["legend"], head)

def create_fd_trinitron_screen(
    name: str,
    width: float,
    height: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    parent: bpy.types.Object,
    location: tuple[float, float, float],
    bulge: float = 0.010,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    nx, ny = 24, 18
    grid = []
    for iy in range(ny + 1):
        v_norm = iy / ny
        z = (v_norm - 0.5) * height
        row = []
        for ix in range(nx + 1):
            u_norm = ix / nx
            x = (u_norm - 0.5) * width
            ux = (u_norm - 0.5) * 2.0
            vz = (v_norm - 0.5) * 2.0
            y = -bulge * max(0.0, 1.0 - 0.88 * ux * ux - 0.12 * vz * vz)
            row.append(bm.verts.new((x, y, z)))
        grid.append(row)

    for iy in range(ny):
        for ix in range(nx):
            v00, v10, v11, v01 = grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]
            face = bm.faces.new((v00, v10, v11, v01))
            for loop, uv in zip(
                face.loops,
                [(ix / nx, iy / ny), ((ix + 1) / nx, iy / ny), ((ix + 1) / nx, (iy + 1) / ny), (ix / nx, (iy + 1) / ny)],
            ):
                loop[uv_layer].uv = uv

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    link_obj(obj, col)
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.parent = parent
    return obj


# ---------------------------------------------------------------------------
# Tactile 2001 ABS Plastic + Packed Screen & Sticky-Note Materials
# ---------------------------------------------------------------------------

def load_packed_image(path: Path, size: tuple[int, int]) -> bpy.types.Image:
    """Fail on missing or mismatched artwork rather than saving a fallback scene."""
    image = bpy.data.images.load(str(path), check_existing=True)
    if tuple(image.size) != size:
        raise ValueError(f"{path}: expected {size}, got {tuple(image.size)}")
    image.pack()
    return image

def make_abs_plastic(
    name: str,
    color: tuple[float, float, float, float],
    roughness: float = 0.46,
    bump_scale: float = 560.0,
    bump_strength: float = 0.030,
    ao_darken: float = 0.22,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = get_bsdf(mat)
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.40

    # Local seam/cavity AO grime + subtle 1998 matte yellowing/roughness breakup
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.016
    ao.inputs["Color"].default_value = color

    grime = nt.nodes.new("ShaderNodeMix")
    grime.data_type = "RGBA"
    grime.blend_type = "MIX"
    grime.inputs["A"].default_value = (color[0] * (1.0 - ao_darken), color[1] * (1.0 - ao_darken), color[2] * (1.0 - ao_darken * 0.9), 1.0)
    grime.inputs["B"].default_value = color
    nt.links.new(ao.outputs["AO"], grime.inputs["Factor"])
    nt.links.new(grime.outputs["Result"], bsdf.inputs["Base Color"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise_macro = nt.nodes.new("ShaderNodeTexNoise")
    noise_macro.inputs["Scale"].default_value = 14.0
    noise_macro.inputs["Detail"].default_value = 4.0
    nt.links.new(tc.outputs["Object"], noise_macro.inputs["Vector"])

    r_map = nt.nodes.new("ShaderNodeMapRange")
    r_map.inputs["To Min"].default_value = max(0.18, roughness - 0.07)
    r_map.inputs["To Max"].default_value = min(0.85, roughness + 0.09)
    nt.links.new(noise_macro.outputs["Fac"], r_map.inputs["Value"])
    nt.links.new(r_map.outputs["Result"], bsdf.inputs["Roughness"])

    noise_grain = nt.nodes.new("ShaderNodeTexNoise")
    noise_grain.inputs["Scale"].default_value = bump_scale
    noise_grain.inputs["Detail"].default_value = 6.0
    noise_grain.inputs["Roughness"].default_value = 0.70
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_strength
    bump.inputs["Distance"].default_value = 0.0005
    nt.links.new(tc.outputs["Object"], noise_grain.inputs["Vector"])
    nt.links.new(noise_grain.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_simple_pbr(
    name: str,
    color: tuple[float, float, float, float],
    metallic: float = 0.0,
    roughness: float = 0.42,
    coat: float = 0.0,
    emission: tuple[float, float, float, float] | None = None,
    emission_strength: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = get_bsdf(mat)
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs and coat > 0.0:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if emission is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def make_sticky_paper_mat(name: str, image: bpy.types.Image) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = get_bsdf(mat)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.extension = "CLIP"
    nt.links.new(tc.outputs["UV"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.82
    bsdf.inputs["Specular IOR Level"].default_value = 0.18
    return mat


def make_hero_crt_screen_mat(name: str, image: bpy.types.Image) -> bpy.types.Material:
    """Native 4:3 crop of 1200x630 social-preview.png (left 70% holds all typography undistorted!) + subtle Trinitron scanlines."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = get_bsdf(mat)

    tc = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    # 1200x630 -> 840x630 = exact 4:3 (scale X = 0.70, slight X shift = 0.012 to center typography cleanly)
    mapping.inputs["Scale"].default_value = (0.70, 1.0, 1.0)
    mapping.inputs["Location"].default_value = (0.012, 0.0, 0.0)
    nt.links.new(tc.outputs["UV"], mapping.inputs["Vector"])

    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.extension = "CLIP"
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])

    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Y"
    wave.inputs["Scale"].default_value = 155.0
    wave.inputs["Distortion"].default_value = 0.0
    nt.links.new(tc.outputs["UV"], wave.inputs["Vector"])

    scan = nt.nodes.new("ShaderNodeMapRange")
    scan.inputs["To Min"].default_value = 0.90
    scan.inputs["To Max"].default_value = 1.02
    nt.links.new(wave.outputs["Fac"], scan.inputs["Value"])

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    nt.links.new(tex.outputs["Color"], mix.inputs["A"])
    nt.links.new(scan.outputs["Result"], mix.inputs["B"])

    bsdf.inputs["Base Color"].default_value = (0.010, 0.016, 0.024, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.07
    bsdf.inputs["Specular IOR Level"].default_value = 0.36
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.38
        bsdf.inputs["Coat Roughness"].default_value = 0.05
    bsdf.inputs["Emission Strength"].default_value = 1.80
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Emission Color"])
    return mat


def make_aux_crt_screen_mat(name: str, image: bpy.types.Image, strength: float, phase: float,
                            tint: tuple[float, float, float]) -> bpy.types.Material:
    """Keep the dim phosphor pedestal visible at the curved tube boundary."""
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = get_bsdf(mat)

    tc = nt.nodes.new("ShaderNodeTexCoord")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.extension = "REPEAT"
    signal_uv = nt.nodes.new("ShaderNodeMapping")
    signal_uv.inputs["Location"].default_value = (0.0, phase, 0.0)
    nt.links.new(tc.outputs["UV"], signal_uv.inputs["Vector"])
    nt.links.new(signal_uv.outputs["Vector"], tex.inputs["Vector"])

    centered = nt.nodes.new("ShaderNodeMapping")
    centered.inputs["Location"].default_value = (-1, -1, 0)
    centered.inputs["Scale"].default_value = (2, 2, 1)
    nt.links.new(tc.outputs["UV"], centered.inputs["Vector"])
    gradient = nt.nodes.new("ShaderNodeTexGradient")
    gradient.gradient_type = "QUADRATIC_SPHERE"
    nt.links.new(centered.outputs["Vector"], gradient.inputs["Vector"])
    vignette = nt.nodes.new("ShaderNodeMapRange")
    vignette.inputs["To Min"].default_value = 0.30
    vignette.inputs["To Max"].default_value = 1.0
    nt.links.new(gradient.outputs["Fac"], vignette.inputs["Value"])

    pedestal = nt.nodes.new("ShaderNodeVectorMath")
    pedestal.operation = "MULTIPLY_ADD"
    pedestal.inputs[1].default_value = (0.70, 0.53, 0.39)
    pedestal.inputs[2].default_value = (0.119, 0.139, 0.167)
    nt.links.new(tex.outputs["Color"], pedestal.inputs[0])
    phosphor = nt.nodes.new("ShaderNodeVectorMath")
    phosphor.operation = "MULTIPLY"
    phosphor.inputs[1].default_value = tint
    nt.links.new(pedestal.outputs["Vector"], phosphor.inputs[0])
    falloff = nt.nodes.new("ShaderNodeVectorMath")
    falloff.operation = "SCALE"
    nt.links.new(phosphor.outputs["Vector"], falloff.inputs[0])
    nt.links.new(vignette.outputs["Result"], falloff.inputs["Scale"])

    bsdf.inputs["Base Color"].default_value = (0.008, 0.012, 0.018, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.19
    bsdf.inputs["Specular IOR Level"].default_value = 0.18
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.16
        bsdf.inputs["Coat Roughness"].default_value = 0.06
    bsdf.inputs["Emission Strength"].default_value = strength
    nt.links.new(falloff.outputs["Vector"], bsdf.inputs["Emission Color"])
    return mat


def linear_srgb(hex_rgb: str) -> tuple[float, float, float, float]:
    rgb = [int(hex_rgb[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    r, g, b = (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb)
    return (r, g, b, 1.0)


def contour_material(name: str, hex_rgb: str, roughness: float) -> bpy.types.Material:
    """Dim grazing pigment without dimming specular."""
    color = linear_srgb(hex_rgb)
    mat = make_simple_pbr(name, color, roughness=roughness)
    nt = mat.node_tree
    facing = nt.nodes.new("ShaderNodeLayerWeight")
    facing.inputs["Blend"].default_value = 0.5
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    for element, position, value in zip(ramp.color_ramp.elements, (0.65, 0.95), (1.0, 0.82)):
        element.position = position
        element.color = (value,) * 3 + (1.0,)
    pigment = nt.nodes.new("ShaderNodeVectorMath")
    pigment.operation = "MULTIPLY"
    pigment.inputs[0].default_value = color[:3]
    nt.links.new(facing.outputs["Facing"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], pigment.inputs[1])
    nt.links.new(pigment.outputs["Vector"], get_bsdf(mat).inputs["Base Color"])
    return mat


def print_material(name: str, image: bpy.types.Image, roughness: float, lift: float) -> bpy.types.Material:
    """Low ink lift preserves baked lettering at night without lighting the hardware."""
    mat = make_sticky_paper_mat(name, image)
    bsdf = get_bsdf(mat)
    bsdf.inputs["Roughness"].default_value = roughness
    color = bsdf.inputs["Base Color"].links[0].from_socket
    mat.node_tree.links.new(color, bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = lift
    return mat


def uv_plate(name: str, center: tuple[float, float, float], u: tuple[float, float, float], height: float,
             col: bpy.types.Collection, mat: bpy.types.Material, parent: bpy.types.Object) -> bpy.types.Object:
    """U follows the horizontal edge as viewed from outside; V points up."""
    half_u, half_v = Vector(u) / 2, Vector((0, 0, height / 2))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([-half_u - half_v, half_u - half_v, half_u + half_v, -half_u + half_v], [], [(0, 1, 2, 3)])
    uv = mesh.uv_layers.new(name="UVMap")
    for loop_uv, coords in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop_uv.uv = coords
    obj = link_obj(bpy.data.objects.new(name, mesh), col)
    obj.location = center
    obj.parent = parent
    obj.data.materials.append(mat)
    return obj


def shell_loft(name: str, stations: list[tuple[float, float, float, float, float]], col: bpy.types.Collection,
               mat: bpy.types.Material, root: bpy.types.Object) -> bpy.types.Object:
    """Rounded, capped housing cross sections ordered from front to rear."""
    bm = bmesh.new()
    rings = [[bm.verts.new((x, y, z + center)) for x, z in rounded_rect_ring(w, h, radius, 4)]
             for y, w, h, radius, center in stations]
    for front, back in zip(rings, rings[1:]):
        for i in range(len(front)):
            j = (i + 1) % len(front)
            bm.faces.new((front[i], front[j], back[j], back[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = link_obj(bpy.data.objects.new(name, mesh), col)
    obj.parent = root
    mesh.materials.append(mat)
    add_bevel(obj, width=0.0014, segments=2)
    set_smooth_angle(obj)
    return obj


def join_parts(primary: bpy.types.Object, details: list[bpy.types.Object]) -> None:
    """Bake fixed detail into its chassis without losing bevels, UVs, or material slots."""
    group = [primary, *details]
    for obj in group:
        bpy.context.view_layer.objects.active = obj
        for modifier in list(obj.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    with bpy.context.temp_override(active_object=primary, selected_editable_objects=group, selected_objects=group):
        bpy.ops.object.join()

CableExit = tuple[str, bpy.types.Object, tuple[float, float, float], str, float, float]


def build_aux(unit: str, side: str, location: tuple[float, float, float], size: tuple[float, float, float],
              yaw: float, roll: float, col: bpy.types.Collection, mats: dict[str, bpy.types.Material]) -> list[CableExit]:
    """PVM fronts carry full-width control art; rolled CRTs sit on level foot pads."""
    root = link_obj(bpy.data.objects.new(f"ROOT_{unit}", None), col)
    root.location = location
    root.rotation_euler = (0, math.radians(roll), math.radians(yaw))
    w, h, d = size
    pvm = unit.endswith("PVM")
    prefix = f"SM_{unit}"
    front, back = -d / 2, d / 2
    if pvm:
        strip_h = w / 4
        hood_h = h - strip_h
        hood_z = strip_h + hood_h / 2
        bezel_d = 0.026
        opening_w = min(w - 0.039, (hood_h - 0.034) * 4 / 3)
        exterior = mats["pvm_paint"]
        chassis = create_box(f"{prefix}_SteelShell", (w, d - bezel_d, h), (0, bezel_d / 2, h / 2), col, exterior, bevel=0, parent=root)
        add_bevel(chassis, width=0.006, segments=3)
        for x in (-w / 2 + 0.022, w / 2 - 0.022):
            for y in (front + 0.028, back - 0.028):
                create_cylinder(f"{prefix}_RubberFoot", 0.010, 0.004, (x, y, -0.002), col, mats["feet"], parent=root)
        rail = create_box(f"{prefix}_ControlRail", (w, bezel_d, strip_h), (0, front + bezel_d / 2, strip_h / 2), col, exterior, bevel=0.001, parent=root)
        plate_y = front - 0.00045
        uv_plate(f"{prefix}_ControlStrip", (0, plate_y, strip_h / 2), (w, 0, 0), strip_h, col, mats["pvm_print"], root)
        cheek = min(h - 0.022, d - bezel_d - 0.027)
        for sign, hand in ((-1, "Left"), (1, "Right")):
            uv_plate(f"{prefix}_{hand}Cheek", (sign * (w / 2 + 0.0003), bezel_d / 2, h / 2),
                     (0, sign * cheek, 0), cheek, col, mats["pvm_side"], root)
        front_details = [rail]
        for pixel, led in ((184, "green"), (948, "amber")):
            front_details.append(create_box(f"{prefix}_Tally_{led}", (w * 6 / 1024, 0.001, strip_h * 3 / 256),
                       ((pixel / 1024 - 0.5) * w, plate_y - 0.0004, (1 - 124 / 256) * strip_h),
                       col, mats[f"led_{led}"], bevel=0.0002, parent=root))
        join_parts(chassis, front_details)
    else:
        foot_h = 0.010
        create_box(f"{prefix}_Foot", (w * 0.54, d * 0.56, foot_h), (0, -0.012 if roll else 0, foot_h / 2 / math.cos(math.radians(roll))),
                   col, mats["dark_recess"], bevel=0.0008, rotation=(0, -math.radians(roll), 0), parent=root)
        hood_h = h - (foot_h + math.tan(abs(math.radians(roll))) * w / 2)
        hood_z = h - hood_h / 2
        bezel_d = 0.036
        opening_w = (hood_h - 0.036) * 4 / 3
        exterior = mats["compact_paint"]
        hood = shell_loft(f"{prefix}_RearHood", [
            (front + bezel_d - 0.001, w * 0.976, hood_h * 0.976, 0.007, hood_z),
            (0.005, w * 0.91, hood_h * 0.85, 0.009, hood_z - 0.004),
            (back, w * 0.55, hood_h * 0.64, 0.010, hood_z - 0.010),
        ], col, exterior, root)

    opening_h = opening_w * 0.75
    bezel = create_trinitron_front_bezel(f"{prefix}_Bezel", w, hood_h, opening_w, opening_h,
                                         0.003, bezel_d, col, exterior, root, mats["aux_lip"],
                                         edge_round=0.006 if pvm else 0.0, seat_depth=0.010,
                                         seat_radius=opening_w * 0.085)
    bezel.location = (0, front, hood_z)
    if not pvm:
        join_parts(bezel, [hood])
    create_fd_trinitron_screen(f"SM_AuxScreen_{unit.removesuffix('CRT')}", opening_w * 1.03, opening_h * 1.03,
                               col, mats[unit], root, (0, front + 0.017, hood_z + 0.003), bulge=0.006)

    z_io = h * (0.32 if pvm else 0.42)
    rear = create_box(f"{prefix}_RearIO", (w * (0.62 if pvm else 0.34), 0.005, 0.039 if pvm else 0.025),
               (0, back + 0.001, z_io), col, mats["dark_recess"], bevel=0.0015, parent=root)
    exits = []
    rear_parts = []
    if pvm:
        for port, x, radius, attach_z in (("BNC", -w * 0.17, 0.0032, 0.38), ("IEC", w * 0.17, 0.0040, 0.32)):
            if port == "BNC":
                rear_parts.append(create_cylinder(f"{prefix}_BNC_LockRing", 0.0073, 0.006, (x, back + 0.005, z_io), col, mats["bnc"],
                                vertices=16, rotation=(math.pi / 2, 0, 0), bevel=0.0004, parent=root))
                rear_parts.append(create_cylinder(f"{prefix}_BNC_Sleeve", 0.0058, 0.013, (x, back + 0.012, z_io), col, mats["boot"],
                                vertices=16, rotation=(math.pi / 2, 0, 0), bevel=0.0006, parent=root))
            else:
                rear_parts.append(create_box(f"{prefix}_IEC_Sleeve", (0.019, 0.019, 0.013), (x, back + 0.010, z_io), col, mats["boot"], bevel=0.002, parent=root))
            exits.append((f"{unit}_{port}", root, (x, back + 0.018, z_io), side, attach_z, radius))
    else:
        rear_parts.append(create_cylinder(f"{prefix}_Sleeve", 0.0065, 0.017, (0, back + 0.0105, z_io), col, mats["boot"],
                        vertices=16, rotation=(math.pi / 2, 0, 0), bevel=0.001, parent=root))
        exits.append((unit, root, (0, back + 0.0175, z_io), side, 0.44, 0.0034))
    join_parts(rear, rear_parts)
    return exits



def build_hero(col_crt: bpy.types.Collection, mats: dict[str, bpy.types.Material]) -> list[CableExit]:
    crt = bpy.data.objects.new("ROOT_TrinitronCRT", None)
    crt.location = (0.0, 0.0, 0.0)
    crt.rotation_euler = (0.0, 0.0, 0.0)
    link_obj(crt, col_crt)

    create_swivel_tilt_stand(col_crt, mats["crt_putty"], mats["dark_recess"], crt)

    head = bpy.data.objects.new("PIVOT_CRTHead", None)
    head.location = (0.0, -0.14, 0.285)
    head.rotation_euler = (math.radians(3.0), 0.0, 0.0)
    link_obj(head, col_crt)
    head.parent = crt

    mw, mh = 0.465, 0.430
    inner_w, inner_h = 0.366, 0.275
    ap_z = 0.028
    bezel_d = 0.062

    bezel = create_trinitron_front_bezel(mw, mh, inner_w, inner_h, ap_z, bezel_d, col_crt, mats, head)
    create_trinitron_rear_housing(mw, mh, bezel_d, col_crt, mats, head)

    create_fd_trinitron_screen(
        "SM_CRT_Main_Screen",
        width=inner_w + 0.010,
        height=inner_h + 0.010,
        col=col_crt,
        mat=mats["screen_main"],
        parent=head,
        location=(0.0, 0.016, ap_z),
        bulge=0.0,
    )

    # CSS3D contract: leave this 4:3 quad and its parent transform unchanged.
    cut_mesh = bpy.data.meshes.new("SM_CRT_Screen_Cutout")
    bm_c = bmesh.new()
    # Bleed behind the bevel so oblique rays never pick up a sliver of set behind the glass.
    hw_c, hh_c = inner_w * 0.51, inner_w * 0.3825
    vc0 = bm_c.verts.new((-hw_c, 0.0, -hh_c))
    vc1 = bm_c.verts.new((hw_c, 0.0, -hh_c))
    vc2 = bm_c.verts.new((hw_c, 0.0, hh_c))
    vc3 = bm_c.verts.new((-hw_c, 0.0, hh_c))
    bm_c.faces.new((vc0, vc1, vc2, vc3))
    bmesh.ops.recalc_face_normals(bm_c, faces=bm_c.faces)
    bm_c.to_mesh(cut_mesh)
    bm_c.free()
    cut_obj = bpy.data.objects.new("SM_CRT_Screen_Cutout", cut_mesh)
    cut_obj.location = (0.0, 0.016, ap_z)
    link_obj(cut_obj, col_crt)
    cut_obj.data.materials.append(mats["dark_recess"])
    cut_obj.parent = head
    cut_obj.hide_render = True
    cut_obj.hide_viewport = True

    face_y = bezel_projector(bezel)
    build_sony_controls(bezel, face_y, head, col_crt, mats)
    build_bezel_stickers(head, face_y, col_crt, mats)

    # Molded Rear I/O connector bay & strain-relief boots on Sony cathode neck (exact cable launch points!)
    sony_io_y = bezel_d + 0.386
    create_box("SM_CRT_RearIO_Panel", (0.11, 0.008, 0.046), (0.0, sony_io_y, -0.105), col_crt, mats["dark_recess"], bevel=0.001, parent=head)
    sony_vga_local = (0.028, sony_io_y + 0.016, -0.105)
    sony_pwr_local = (-0.028, sony_io_y + 0.016, -0.105)
    create_box("SM_CRT_Boot_VGA", (0.022, 0.032, 0.015), sony_vga_local, col_crt, mats["connector_boot"], bevel=0.002, parent=head)
    create_box("SM_CRT_Boot_Power", (0.020, 0.030, 0.016), sony_pwr_local, col_crt, mats["connector_boot"], bevel=0.002, parent=head)

    return [
        ("Sony_Power", head, (-0.028, sony_io_y + 0.030, -0.105), "left", 0.49, 0.0043),
        ("Sony_VGA", head, (0.028, sony_io_y + 0.031, -0.105), "right", 0.49, 0.0044),
    ]


def trunk_point(side: str, z: float) -> Vector:
    """Bold asymmetrical lula.gg-style upward sweeps: heavy diagonal left-center sheaf + steeper right cluster."""
    t = max(0.0, z - 0.30)
    if side == "left":
        # Heavy sweeping diagonal arc rising from behind Left PVM/Hero and fanning strongly upper-right
        return Vector((
            -0.255 + 0.44 * (t ** 1.28) + 0.055 * math.sin(t * 3.1),
            0.415 + 0.085 * t,
            z,
        ))
    # Steeper asymmetrical right cluster curving slightly outward then sweeping up-right
    return Vector((
        0.245 + 0.16 * math.sin(t * 2.5) * math.exp(-0.75 * t) + 0.24 * (t ** 1.38),
        0.465 + 0.105 * t,
        z,
    ))


def cable_curve(name: str, points: list[Vector], radius: float, col: bpy.types.Collection,
                mat: bpy.types.Material, handles: list[tuple[Vector, Vector]] | None = None) -> bpy.types.Object:
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 20
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    curve.use_fill_caps = True
    spline = curve.splines.new("BEZIER")
    spline.use_smooth = True
    spline.bezier_points.add(len(points) - 1)
    for i, (bp, point) in enumerate(zip(spline.bezier_points, points)):
        bp.co = point
        if handles is None:
            bp.handle_left_type = bp.handle_right_type = "AUTO"
        else:
            bp.handle_left_type = bp.handle_right_type = "FREE"
            bp.handle_left, bp.handle_right = handles[i]
    obj = link_obj(bpy.data.objects.new(name, curve), col)
    curve.materials.append(mat)
    return obj


def cable_band(name: str, center: Vector, direction: Vector, radius: float, width: float,
               col: bpy.types.Collection, mat: bpy.types.Material) -> bpy.types.Object:
    return create_cylinder(name, radius, width, tuple(center), col, mat, vertices=32,
                           rotation=direction.to_track_quat("Z", "Y").to_euler(), bevel=0.00035)


def build_cables(exits: list[CableExit], col: bpy.types.Collection, mats: dict[str, bpy.types.Material]) -> None:
    mat = mats["cable"]
    for side, phase, radius in (("left", 0.0, 0.018), ("right", 1.3, 0.019)):
        prefix = f"SM_Trunk_{side.title()}"

        def tangent(z: float) -> Vector:
            return (trunk_point(side, z + 0.001) - trunk_point(side, z - 0.001)).normalized()

        # Tape stations follow distance along each spline, not vertical spacing.
        tape_z, distance = [], 0.072 if side == "left" else 0.045
        last = trunk_point(side, 0.32)
        for millimeter in range(321, 1721):
            z = millimeter / 1000
            point = trunk_point(side, z)
            distance += (point - last).length
            if distance >= 0.15:
                tape_z.append(z)
                distance -= 0.15
            last = point
        zs = sorted({e[4] for e in exits if e[3] == side} | set(tape_z) | {0.32, 1.72})
        cable_curve(f"{prefix}_Core", [trunk_point(side, z) for z in zs], radius, col, mat)
        def braid_axis(z: float) -> Vector:
            a = phase + (z - 0.32) * (2.4 if side == "left" else 3.0)
            axis = tangent(z)
            across = axis.cross(Vector((0, 1, 0))).normalized()
            return across * math.cos(a) + axis.cross(across) * math.sin(a)

        for sign, rad in ((1, 0.0135), (-1, 0.012)):
            points = []
            for z in zs:
                reach = min(1.0, (z - 0.32) / 0.07) * 0.027
                points.append(trunk_point(side, z) + sign * reach * braid_axis(z))
            cable_curve(f"{prefix}_Braid{'A' if sign > 0 else 'B'}", points, rad, col, mat)
        for i, z in enumerate(tape_z, 1):
            axis = tangent(z)
            u = braid_axis(z)
            radius = min(1.0, (z - 0.32) / 0.07) * 0.027 + 0.015
            wrap = cable_band(f"{prefix}_Tape_{i:02}", trunk_point(side, z), axis, radius, 0.011, col, mats["tape"])
            wrap.rotation_euler = Matrix((u, axis.cross(u), axis)).transposed().to_euler()
            wrap.scale.y = 0.023 / radius

    for name, root, local, side, z, radius in exits:
        origin = Vector(world_pt(root, local))
        axis = Vector(world_pt(root, (local[0], local[1] + 1, local[2]))) - origin
        sag = origin + axis * 0.059 - Vector((0, 0, 0.009))
        join = trunk_point(side, z)
        tangent = (trunk_point(side, z + 0.001) - join).normalized()
        bend = sag.lerp(join, 0.65)
        bend.y = max(sag.y, join.y) + (0.092 if name.startswith("Sony") else 0.024)
        bend.z = origin.z + (join.z - origin.z) * 0.47
        if name == "RightTopCRT":
            bend.x = 0.55
            bend.y = 0.30
        direction = (join - sag).normalized()
        cable_curve(f"SM_Cable_{name}", [origin, sag, bend, join], radius * 1.28, col, mat, [
            (origin - axis * 0.012, origin + axis * 0.018),
            (sag - axis * 0.018, sag + axis * 0.047),
            (bend - direction * 0.047, bend + direction * 0.044),
            (join - tangent * 0.058, join + tangent * 0.019),
        ])
        if name == "RightPVM_IEC":
            center = origin + axis * 0.020 - Vector((0, 0, 0.002))
            cable_band("SM_RightJunction_ZipTie", center, axis, 0.0061, 0.0032, col, mats["zip_tie"])
            create_box("SM_RightJunction_CutTail", (0.012, 0.0032, 0.0016), tuple(center + Vector((0.009, 0, 0.003))),
                       col, mats["zip_tie"], bevel=0.0004, rotation=(0, -0.36, 0.30))


def build_betacam(col: bpy.types.Collection, cables: bpy.types.Collection, mats: dict[str, bpy.types.Material]) -> None:
    """Recess the window into the shell and give the desk lead real metal ends."""
    root = link_obj(bpy.data.objects.new("ROOT_BetacamSP", None), col)
    root.location = (0.32, -0.263, 0)
    root.rotation_euler.z = math.radians(-24)
    shell = mats["cassette"]
    create_box("SM_Betacam_Shell", (0.156, 0.096, 0.022), (0, 0, 0.011), col, shell, bevel=0.002, parent=root)
    top = [((0.152, 0.048, 0.005), (0, -0.022, 0.0225), (0, 0, 0)),
           ((0.152, 0.016, 0.005), (0, 0.038, 0.0225), (0, 0, 0))]
    top += [((0.023, 0.028, 0.005), (x, 0.016, 0.0225), (0, 0, 0)) for x in (-0.0645, 0.0645)]
    create_merged_boxes("SM_Betacam_WindowRebate", top, col, shell, parent=root, bevel=0.0008)
    create_box("SM_Betacam_TapeWindow", (0.105, 0.026, 0.001), (0, 0.016, 0.022), col, mats["window"], bevel=0.0004, parent=root)
    for x in (-0.031, 0.031):
        create_cylinder("SM_Betacam_Spool", 0.009, 0.0012, (x, 0.016, 0.0227), col, mats["spool"], vertices=24, parent=root)
        create_cylinder("SM_Betacam_SpoolCenter", 0.0035, 0.0007, (x, 0.016, 0.0234), col, shell, vertices=12, parent=root)
    create_box("SM_Betacam_TopLabel", (0.103, 0.029, 0.0003), (-0.006, -0.022, 0.0251), col,
               mats["label"], bevel=0.0001, parent=root)
    create_box("SM_Betacam_SpineLabel", (0.112, 0.0004, 0.010), (0, -0.0481, 0.0115), col,
               mats["label"], bevel=0.0001, parent=root)

    lead_r = 0.00165
    unplugged = Vector((0.436, -0.324, 0.004))
    points = [unplugged, Vector((0.462, -0.326, lead_r))]
    for i in range(13):
        a = -math.pi / 2 + i * 0.52
        r = 0.040 + i * 0.00058
        points.append(Vector((0.503 + r * math.cos(a), -0.274 + r * math.sin(a), lead_r + 0.0036 * max(0, 1 - abs(i - 12) / 2))))
    pvm = bpy.data.objects["ROOT_RightPVM"]
    port = Vector(world_pt(pvm, (0.070, 0.143, 0.096)))
    axis = Vector(world_pt(pvm, (0.070, 1.143, 0.096))) - port
    plugged = port + axis * 0.022
    points += [Vector((0.688, -0.313, lead_r)), Vector((0.735, -0.165, lead_r)),
               Vector((0.685, 0.153, lead_r)), Vector((0.595, 0.243, 0.013)),
               plugged + axis * 0.068 - Vector((0, 0, 0.044)), plugged]
    lead = cable_curve("SM_Betacam_LooseBNCLead", points, lead_r, cables, mats["cable"])
    bpy.context.view_layer.update()
    for point in lead.data.splines[0].bezier_points:
        for side in ("left", "right"):
            handle = getattr(point, f"handle_{side}").copy()
            if handle.z < lead_r:
                setattr(point, f"handle_{side}_type", "FREE")
                setattr(point, f"handle_{side}", (handle.x, handle.y, lead_r))
    tip = lead.data.splines[0].bezier_points[-1]
    tip.handle_left_type = "FREE"
    tip.handle_left = plugged + axis * 0.025
    cable_band("SM_Lead_PVMJack", port, axis, 0.0058, 0.007, cables, mats["bnc"])
    cable_band("SM_Lead_PVMLockPlug", port + axis * 0.010, axis, 0.0052, 0.015, cables, mats["bnc"])
    cable_band("SM_Lead_PVMStrainRelief", port + axis * 0.019, axis, 0.0032, 0.008, cables, mats["boot"])
    cable_band("SM_Lead_LoosePlug", unplugged - Vector((0.006, 0, 0)), Vector((1, 0, 0)), 0.004, 0.013, cables, mats["bnc"])
    cable_band("SM_Lead_LooseFerrule", unplugged, Vector((1, 0, 0)), 0.0028, 0.006, cables, mats["boot"])


def build_scene() -> tuple[list[bpy.types.Collection], bpy.types.Object]:
    for blocks in (bpy.data.objects, bpy.data.collections, bpy.data.materials, bpy.data.images):
        for block in list(blocks):
            blocks.remove(block, do_unlink=True)

    col_crt, col_props, col_cables, col_cameras, col_stage, col_lights = [
        get_or_create_collection(f"COL_{name}")
        for name in ("CRT_Trinitron", "Personal_Props", "Cables", "Cameras", "Stage", "Lights")
    ]
    packed = {name: load_packed_image(TEXTURE_DIR / f"{name}.png", size) for name, size in (
        ("sticker_facgce_tape", (512, 160)),
        ("sticker_htt_kon", (256, 256)),
        ("sticker_wmp9", (256, 256)),
        ("cd_cover_census", (512, 512)),
        ("cd_cover_ghostholding", (512, 512)),
        ("cd_cover_e", (512, 512)),
        ("cd_burned_playlist", (512, 512)),
    )}
    img_hero = load_packed_image(SCRIPT_DIR.parent / "public" / "social-preview.png", (1200, 630))
    mats = {
        # Authentic slightly warmer aged Sony silver-putty separating cleanly from the dark midnight desk
        "crt_putty": make_abs_plastic("MAT_CRT_PuttyOffWhite", linear_srgb("C8C6BF"), roughness=0.56),
        "crt_rear_putty": make_abs_plastic("MAT_CRT_RearPutty", linear_srgb("B8B6AE"), roughness=0.62),
        "crt_inner": make_simple_pbr("MAT_CRT_InnerBevel", (0.24, 0.25, 0.27, 1), roughness=0.42),
        "dark_recess": make_simple_pbr("MAT_Dark_Recess", (0.012, 0.014, 0.018, 1), roughness=0.64),
        "connector_boot": make_simple_pbr("MAT_Connector_Boot", (0.022, 0.026, 0.034, 1), roughness=0.52),
        "btn_osd": make_simple_pbr("MAT_OSD_Silver", (0.44, 0.48, 0.52, 1), metallic=0.25, roughness=0.38),
        "led_green": make_simple_pbr("MAT_LED_Green", (0.12, 0.90, 0.34, 1), roughness=0.18, emission=(0.16, 1, 0.40, 1), emission_strength=2.8),
        "screen_main": make_hero_crt_screen_mat("MAT_CRT_Screen", img_hero),
        "sony_badge": make_simple_pbr("MAT_Sony_MoldedBadge", linear_srgb("E7E4D9"), roughness=0.36),
        "legend": make_simple_pbr("MAT_Hardware_Legend", linear_srgb("545456"), roughness=0.68),
        "yamaha_shell": make_simple_pbr("MAT_Yamaha_Alabaster", linear_srgb("D0D0CB"), roughness=0.44),
        "yamaha_lower": make_simple_pbr("MAT_Yamaha_BaseAlloy", linear_srgb("85858A"), metallic=0.20, roughness=0.47),
        "yamaha_band": make_simple_pbr("MAT_Yamaha_InkBand", linear_srgb("222737"), roughness=0.49),
        "yamaha_tray": make_simple_pbr("MAT_Yamaha_SilverTray", linear_srgb("C7C8CD"), metallic=0.23, roughness=0.42),
        "yamaha_ice": make_simple_pbr("MAT_Yamaha_PowerIce", linear_srgb("A3E2FF"), roughness=0.26,
                                      emission=(.21, .62, 1, 1), emission_strength=1.1),
        "yamaha_blue": make_simple_pbr("MAT_Yamaha_StatusBlue", linear_srgb("214CFA"), roughness=0.26,
                                       emission=(.02, .14, 1, 1), emission_strength=.75),

        "cable": contour_material("MAT_Cable_Midnight_Rubber", "161B24", 0.52),
        "cable_lain_ink": make_simple_pbr("MAT_Cable_Lain_Ink", linear_srgb("171E35"), roughness=0.42),
        "cable_lain_pale": make_simple_pbr("MAT_Cable_Lain_Pale", linear_srgb("8AA4D8"), roughness=0.38),
        "desk": make_simple_pbr("MAT_Stage_Desk", (0x12 / 255, 0x16 / 255, 0x20 / 255, 1), roughness=0.52),
        # Real-world personal desk prop materials
        "rubber_black": make_simple_pbr("MAT_Rubber_Black", (0.018, 0.020, 0.024, 1), roughness=0.78),
        "sticker_facgce": print_material("MAT_Sticker_FACGCE", packed["sticker_facgce_tape"], 0.84, 0.04),
        "sticker_htt": print_material("MAT_Sticker_HTT", packed["sticker_htt_kon"], 0.42, 0.05),
        "sticker_wmp9": print_material("MAT_Sticker_WMP9", packed["sticker_wmp9"], 0.30, 0.05),
        "acrylic_clear": make_simple_pbr("MAT_Acrylic_Clear", (0.05, 0.055, 0.065, 1), metallic=0.06, roughness=0.08, coat=0.92),
        "cd_tray": make_simple_pbr("MAT_CD_Tray", (0.015, 0.017, 0.020, 1), roughness=0.42),
        "cd_cover_census": print_material("MAT_CD_Cover_Census", packed["cd_cover_census"], 0.48, 0.05),
        "cd_cover_ghostholding": print_material("MAT_CD_Cover_Ghostholding", packed["cd_cover_ghostholding"], 0.48, 0.05),
        "cd_cover_e": print_material("MAT_CD_Cover_EccoE", packed["cd_cover_e"], 0.48, 0.05),
        "cd_burned_playlist": print_material("MAT_CD_Burned_Playlist", packed["cd_burned_playlist"], 0.28, 0.05),
    }

    exits = build_hero(col_crt, mats)
    build_trinitron_rear_cables(exits, col_cables, mats)
    build_personal_cd_collection(col_props, mats)
    deck_exits = build_drive_deck(col_props, mats)
    build_lain_overhead_cables(col_cables, mats, deck_exits)

    scene = bpy.context.scene
    world = bpy.data.worlds.new("WLD_Midnight_Sapphire")
    scene.world = world
    world.use_nodes = True
    bg = next(node for node in world.node_tree.nodes if node.type == "BACKGROUND")
    bg.inputs["Color"].default_value = linear_srgb("020307")
    bg.inputs["Strength"].default_value = 0.03
    desk = create_box("STAGE_Satin_Desk", (2.4, 1.3, 0.046), (0, 0.27, -0.023), col_stage, mats["desk"], bevel=0)
    add_bevel(desk, 0.005, 3)

    get_bsdf(mats["dark_recess"]).inputs["Specular IOR Level"].default_value = 0.10
    get_bsdf(mats["desk"]).inputs["Specular IOR Level"].default_value = 0.24

    def area(name: str, loc: tuple[float, float, float], target: tuple[float, float, float], energy: float,
             color: tuple[float, float, float], width: float, height: float, glossy: bool = True) -> None:
        light = bpy.data.lights.new(name, "AREA")
        light.energy = energy
        light.color = color
        light.shape = "RECTANGLE"
        light.size, light.size_y = width, height
        obj = link_obj(bpy.data.objects.new(name, light), col_lights)
        obj.location = loc
        obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        obj.visible_glossy = glossy
        if not glossy:
            light.specular_factor = 0

    # 3 AM bedroom lighting keeps the putty and album art below the CRT in brightness.
    night_tint = (0.76, 0.84, 0.98)
    warm_lamp = (1.0, 0.80, 0.60)
    area("LGT_Top_Night_Whisper", (0.0, -0.35, 1.85), (0.0, 0.04, 0.22), 1.3, night_tint, 2.4, 1.8, False)
    area("LGT_Front_Night_Whisper", (-0.18, -1.35, 0.58), (0.0, -0.04, 0.20), 0.95, night_tint, 1.8, 1.2, False)
    # Subtle warm bedroom desk-lamp kiss from front-left (adds soul & breaks monochrome blue!)
    area("LGT_Warm_Bedroom_Kiss", (-0.95, -0.58, 0.62), (-0.05, -0.10, 0.14), 1.65, warm_lamp, 0.65, 0.65, True)
    bpy.data.lights["LGT_Warm_Bedroom_Kiss"].specular_factor = 0.35
    # Crisp cool rim separating the Sony Trinitron & props cleanly from the pitch-dark background
    area("LGT_LeftRear_EdgeRim", (-0.82, 0.68, 0.62), (0.06, -0.02, 0.28), 2.1, (0.72, 0.86, 1.0), 0.55, 1.20)
    bpy.data.lights["LGT_LeftRear_EdgeRim"].specular_factor = 0.45

    def camera(name: str, loc: tuple[float, float, float], target: tuple[float, float, float], lens: float, fstop: float | None = None) -> bpy.types.Object:
        data = bpy.data.cameras.new(name)
        data.lens = lens
        data.clip_start = 0.02
        if fstop is not None:
            data.dof.use_dof = True
            data.dof.focus_object = bpy.data.objects.get("SM_CRT_Main_Screen")
            data.dof.aperture_fstop = fstop
            data.dof.aperture_blades = 7
        obj = link_obj(bpy.data.objects.new(name, data), col_cameras)
        obj.location = loc
        obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return obj

    # Clean Hero Sony Trinitron + personal desk framing (generous 3 AM breathing room!)
    hero = camera("CAM_Desk_Hero", (0.015, -1.78, 0.56), (0.010, -0.035, 0.213), 52)
    camera("CAM_Desktop_Reference", (-0.85, -1.49, 0.68), (0.035, -0.013, 0.260), 39)
    scene.camera = hero
    bpy.context.view_layer.update()


    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.cycles.adaptive_threshold = 0.025
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = -0.35
    scene.use_nodes = True
    nt = scene.node_tree
    nt.nodes.clear()
    layers = nt.nodes.new("CompositorNodeRLayers")

    # Dreamy 2000s lula.gg-style soft halation & low-res optical softness (NO sharp clinical edge filter!)
    grade = nt.nodes.new("CompositorNodeCurveRGB")
    composite_curve = grade.mapping.curves[3]
    for x, y in ((0.030, 0.044), (0.24, 0.225), (0.72, 0.735)):
        composite_curve.points.new(x, y)
    grade.mapping.update()

    # Restrained halation on screens only (keeps plastics calm & matte!)
    glow = nt.nodes.new("CompositorNodeGlare")
    glow.glare_type = "FOG_GLOW"
    glow.quality = "HIGH"
    for name, value in (("Threshold", 0.75), ("Strength", 0.32), ("Size", 0.22)):
        if name in glow.inputs:
            glow.inputs[name].default_value = value

    # Subtle 2000s camcorder / WebGL optical softness veil (blended 34% soft Gaussian over bloomed frame)
    soft_blur = nt.nodes.new("CompositorNodeBlur")
    soft_blur.filter_type = "FAST_GAUSS"
    soft_blur.size_x = 2
    soft_blur.size_y = 2
    soft_mix = nt.nodes.new("CompositorNodeMixRGB")
    soft_mix.blend_type = "MIX"
    soft_mix.inputs["Fac"].default_value = 0.34

    # Delicate chromatic aberration fringe for authentic 2000s digital feel
    lens = nt.nodes.new("CompositorNodeLensdist")
    lens.use_jitter = False
    lens.inputs["Distortion"].default_value = 0.0
    lens.inputs["Dispersion"].default_value = 0.008

    comp = nt.nodes.new("CompositorNodeComposite")
    layers.location = (0, 0)
    grade.location = (220, 0)
    glow.location = (440, 0)
    soft_blur.location = (660, -140)
    soft_mix.location = (880, 0)
    lens.location = (1100, 0)
    comp.location = (1320, 0)

    nt.links.new(layers.outputs["Image"], grade.inputs["Image"])
    nt.links.new(grade.outputs["Image"], glow.inputs["Image"])
    nt.links.new(glow.outputs["Image"], soft_blur.inputs["Image"])
    nt.links.new(glow.outputs["Image"], soft_mix.inputs[1])
    nt.links.new(soft_blur.outputs["Image"], soft_mix.inputs[2])
    nt.links.new(soft_mix.outputs["Image"], lens.inputs["Image"])
    nt.links.new(lens.outputs["Image"], comp.inputs["Image"])
    return [col_crt, col_props, col_cables, col_stage, col_cameras], hero



def export_glb(export_cols: list[bpy.types.Collection], filepath: Path) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    for col in export_cols:
        for obj in col.all_objects:
            obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=True,
        export_lights=False,
    )


def export_web_glb(export_cols: list[bpy.types.Collection], filepath: Path) -> None:
    """Export the CRT cutout and pack printed artwork as WebP."""
    filepath.parent.mkdir(parents=True, exist_ok=True)
    cut_obj = next((o for o in bpy.data.objects if o.name.startswith("SM_CRT_Screen_Cutout")), None)

    if cut_obj:
        cut_obj.hide_viewport = False
        cut_obj.hide_render = False

    # Temporarily optimize curve tessellation for lean web GLB (smooth-shaded 8-sided tubes look identical!)
    orig_curves: dict[str, tuple[int, int]] = {}
    for col in export_cols:
        for obj in col.all_objects:
            if obj.type == "CURVE":
                orig_curves[obj.name] = (obj.data.resolution_u, obj.data.bevel_resolution)
                obj.data.resolution_u = min(obj.data.resolution_u, 7)
                obj.data.bevel_resolution = min(obj.data.bevel_resolution, 1)

    bpy.ops.object.select_all(action="DESELECT")
    for col in export_cols:
        for obj in col.all_objects:
            if obj.name.startswith(("STAGE_Satin_Desk", "SM_CRT_Main_Screen")) or obj.type == "CAMERA":
                continue
            obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=74,
        export_cameras=False,
        export_lights=False,
    )

    for cname, (ru, br) in orig_curves.items():
        cobj = bpy.data.objects.get(cname)
        if cobj and cobj.type == "CURVE":
            cobj.data.resolution_u = ru
            cobj.data.bevel_resolution = br
    if cut_obj:
        cut_obj.hide_viewport = True
        cut_obj.hide_render = True




def render_desktop_reference() -> None:
    scene = bpy.context.scene
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
        try:
            devices = [d for d in prefs.get_devices_for_type(backend) if d.type == backend]
        except (RuntimeError, TypeError, ValueError):
            continue
        if devices:
            prefs.compute_device_type = backend
            for device in prefs.devices:
                device.use = device.type == backend
            scene.cycles.device = "GPU"
            break
    # Product-check lighting exposes rollovers, vent details and contact shadows without grading.
    scene.camera = bpy.data.objects["CAM_Desktop_Reference"]
    scene.render.resolution_x, scene.render.resolution_y = 1680, 1050
    bpy.data.objects["STAGE_Satin_Desk"].scale = (3, 3, 1)
    scene.use_nodes = False
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.view_settings.exposure = 0.1
    for name, watts in (("Top_Night_Whisper", 35), ("Front_Night_Whisper", 19),
                        ("Warm_Bedroom_Kiss", 8), ("LeftRear_EdgeRim", 20)):
        bpy.data.lights[f"LGT_{name}"].energy = watts
    scene.render.filepath = str(RENDER_DIR / "ref_desktop_check.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    export_cols, _hero = build_scene()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(SCRIPT_DIR / "1xterminal-crt-hero.blend"))
    if os.environ.get("EXPORT_WEB_GLB", "1") == "1":
        web_glb = SCRIPT_DIR.parent / "public" / "models" / "trinitron-crt.glb"
        export_web_glb(export_cols, web_glb)
        payload = web_glb.read_bytes()
        compressed = len(gzip.compress(payload, mtime=0))
        assert len(payload) <= 1_100_000 and compressed < 330_000, "Desktop GLB exceeded asset budget"
        print(f"WEB_GLB_READY raw={len(payload)} gzip={compressed}", flush=True)
    print(f"BUILD_DESKTOP_OK objects={len(bpy.context.scene.objects)}", flush=True)
    if os.environ.get("RENDER_DESKTOP", "1") == "1":
        render_desktop_reference()
