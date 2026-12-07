"""Real-world personal desk objects for Javier's v19 1xterminal Sony Trinitron setup.

Exact real-world hardware & millimeter proportions (desk surface z = 0.0):
  - BOSS DS-1 Distortion stompbox (73 x 129 x 59 mm) + 1/4" patch cable + 2 Dunlop Tortex picks
  - Sony PSP-1000 Piano Black (170 x 74 x 23 mm) with live XMB screen slot
  - Yamaha CRW-F1UX external CD-RW (181 x 41.3 x 275 mm, 2002 launch specification)
  - Standard CD jewel cases (142 x 125 x 10.4 mm) + loose Verbatim CD-R 700MB (120 mm)
  - Three lived-in Sony Trinitron bezel details (FACGCE masking tape, HTT sticker, WMP 9 orb)
"""

from __future__ import annotations

import math
from collections.abc import Callable

import bmesh
import bpy
from mathutils import Vector


def _link(obj: bpy.types.Object, col: bpy.types.Collection) -> bpy.types.Object:
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def _smooth(obj: bpy.types.Object, angle_deg: float = 34.0) -> None:
    mesh = obj.data
    if not isinstance(mesh, bpy.types.Mesh):
        return
    for poly in mesh.polygons:
        poly.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(mesh)
    thr = math.radians(angle_deg)
    for e in bm.edges:
        e.smooth = (len(e.link_faces) == 2 and e.calc_face_angle(0.0) <= thr)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def _bevel(obj: bpy.types.Object, width: float, segments: int = 2) -> None:
    if width <= 0.0:
        return
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30.0)
    mod.use_clamp_overlap = True


def _box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    bevel: float = 0.0015,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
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
    obj = _link(bpy.data.objects.new(name, mesh), col)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    _bevel(obj, bevel, 2)
    _smooth(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _cyl(
    name: str,
    radius: float,
    depth: float,
    loc: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    verts: int = 28,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.0005,
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=verts,
        radius1=radius,
        radius2=radius,
        depth=depth,
    )
    bm.to_mesh(mesh)
    bm.free()
    obj = _link(bpy.data.objects.new(name, mesh), col)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    _bevel(obj, bevel, 2)
    _smooth(obj, 40.0)
    if parent is not None:
        obj.parent = parent
    return obj


def _uv_quad_xy(
    name: str,
    width: float,
    height: float,
    loc: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Horizontal UV-mapped quad facing +Z (U left->right, V bottom->top)."""
    hw, hh = width * 0.5, height * 0.5
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(-hw, -hh, 0.0), (hw, -hh, 0.0), (hw, hh, 0.0), (-hw, hh, 0.0)], [], [(0, 1, 2, 3)])
    uv = mesh.uv_layers.new(name="UVMap")
    for loop_uv, coords in zip(uv.data, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        loop_uv.uv = coords
    obj = _link(bpy.data.objects.new(name, mesh), col)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def _uv_quad_front_y(
    name: str,
    width: float,
    height: float,
    loc: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Vertical UV-mapped quad facing -Y (toward camera)."""
    hw, hh = width * 0.5, height * 0.5
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(-hw, 0.0, -hh), (hw, 0.0, -hh), (hw, 0.0, hh), (-hw, 0.0, hh)], [], [(0, 1, 2, 3)])
    uv = mesh.uv_layers.new(name="UVMap")
    for loop_uv, coords in zip(uv.data, ((0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0))):
        loop_uv.uv = coords
    obj = _link(bpy.data.objects.new(name, mesh), col)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    if parent is not None:
        obj.parent = parent
    return obj


def _uv_disc_xy(
    name: str,
    outer_r: float,
    inner_r: float,
    thickness: float,
    loc: tuple[float, float, float],
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    segs: int = 48,
    rot: tuple[float, float, float] = (0.0, 0.0, 0.0),
    parent: bpy.types.Object | None = None,
) -> bpy.types.Object:
    """Annular disc (real CD-R with center spindle hole) UV-mapped 0..1 on top face."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    hz = thickness * 0.5
    top_out, top_in, bot_out, bot_in = [], [], [], []
    for i in range(segs):
        a = (i / segs) * math.tau
        ca, sa = math.cos(a), math.sin(a)
        top_out.append(bm.verts.new((outer_r * ca, outer_r * sa, hz)))
        top_in.append(bm.verts.new((inner_r * ca, inner_r * sa, hz)))
        bot_out.append(bm.verts.new((outer_r * ca, outer_r * sa, -hz)))
        bot_in.append(bm.verts.new((inner_r * ca, inner_r * sa, -hz)))

    for i in range(segs):
        j = (i + 1) % segs
        f_top = bm.faces.new((top_in[i], top_out[i], top_out[j], top_in[j]))
        for loop in f_top.loops:
            v = loop.vert.co
            loop[uv_layer].uv = (0.5 + v.x / (2.0 * outer_r), 0.5 + v.y / (2.0 * outer_r))
        bm.faces.new((bot_out[i], bot_in[i], bot_in[j], bot_out[j]))
        bm.faces.new((top_out[i], bot_out[i], bot_out[j], top_out[j]))
        bm.faces.new((bot_in[i], top_in[i], top_in[j], bot_in[j]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = _link(bpy.data.objects.new(name, mesh), col)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    _smooth(obj, 42.0)
    if parent is not None:
        obj.parent = parent
    return obj


def _cable_tube(
    name: str,
    points: list[Vector],
    radius: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    desk_edge_y: float = 0.922,
    resolution: int = 16,
) -> bpy.types.Object:
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = resolution
    curve.bevel_depth = radius
    curve.bevel_resolution = 3
    curve.use_fill_caps = True
    spline = curve.splines.new("BEZIER")
    spline.use_smooth = True
    spline.bezier_points.add(len(points) - 1)
    for bp, pt in zip(spline.bezier_points, points):
        bp.co = pt
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    obj = _link(bpy.data.objects.new(name, curve), col)
    curve.materials.append(mat)
    # Prevent AUTO Bezier overshoot from ever dipping below the desk surface (z = radius) before the back edge
    bpy.context.view_layer.update()
    min_z = radius + 0.0004
    for bp in spline.bezier_points:
        if bp.co.y <= desk_edge_y:
            hl = bp.handle_left.copy()
            hr = bp.handle_right.copy()
            changed = False
            if hl.z < min_z:
                hl.z = min_z
                changed = True
            if hr.z < min_z:
                hr.z = min_z
                changed = True
            if changed:
                bp.handle_left_type = "FREE"
                bp.handle_right_type = "FREE"
                bp.handle_left = hl
                bp.handle_right = hr
    return obj


def _rounded_rect_pts(w: float, h: float, r: float, segs: int = 8) -> list[tuple[float, float]]:
    hw, hh = w * 0.5, h * 0.5
    r = min(r, hw * 0.96, hh * 0.96)
    pts: list[tuple[float, float]] = []
    corners = [
        (hw - r, hh - r, 0.0, math.pi * 0.5),
        (-hw + r, hh - r, math.pi * 0.5, math.pi),
        (-hw + r, -hh + r, math.pi, math.pi * 1.5),
        (hw - r, -hh + r, math.pi * 1.5, math.pi * 2.0),
    ]
    for cx, cy, a0, a1 in corners:
        for si in range(segs):
            a = a0 + (a1 - a0) * (si / segs)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def _guitar_pick(
    name: str,
    loc: tuple[float, float, float],
    yaw_deg: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
) -> bpy.types.Object:
    """Real Dunlop Tortex 351 guitar pick (26mm wide x 30mm long x 0.9mm thick)."""
    bm = bmesh.new()
    segs = 32
    top_ring, bot_ring = [], []
    hz = 0.00055
    for i in range(segs):
        t = (i / segs) * math.tau
        # Classic 351 pick silhouette: rounded shoulders + tapered strumming tip toward -Y
        x = 0.0132 * math.sin(t) * (1.0 + 0.16 * math.cos(t))
        y = 0.0148 * math.cos(t) - 0.0022 * math.cos(2.0 * t)
        top_ring.append(bm.verts.new((x, y, hz)))
        bot_ring.append(bm.verts.new((x, y, -hz)))
    bm.faces.new(top_ring)
    bm.faces.new(list(reversed(bot_ring)))
    for i in range(segs):
        j = (i + 1) % segs
        bm.faces.new((top_ring[i], bot_ring[i], bot_ring[j], top_ring[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = _link(bpy.data.objects.new(name, mesh), col)
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
    obj.data.materials.append(mat)
    _smooth(obj, 40.0)
    return obj


# ---------------------------------------------------------------------------
# 1. Real BOSS DS-1 Distortion Stompbox + 1/4" Instrument Cable + Tortex Picks
# ---------------------------------------------------------------------------

def build_boss_ds1_and_picks(
    col_props: bpy.types.Collection,
    col_cables: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Build real-life BOSS DS-1 Distortion (73 x 129 x 59 mm) tucked into the lower-left cluster."""
    root = _link(bpy.data.objects.new("ROOT_BossDS1", None), col_props)
    root.location = (-0.242, -0.092, 0.0)
    root.rotation_euler = (0.0, 0.0, math.radians(26.0))

    # Rubber base pad (sits flush on desk z=0)
    _box("SM_BossDS1_RubberBase", (0.073, 0.129, 0.005), (0.0, 0.0, 0.0025), col_props, mats["rubber_black"], bevel=0.001, parent=root)

    # Lower die-cast orange chassis body
    _box("SM_BossDS1_LowerBody", (0.073, 0.129, 0.032), (0.0, 0.0, 0.021), col_props, mats["boss_orange"], bevel=0.0025, parent=root)

    # Raised rear control deck block (+Y half, iconic BOSS stepped height)
    _box("SM_BossDS1_UpperDeck", (0.073, 0.056, 0.015), (0.0, 0.036, 0.041), col_props, mats["boss_orange"], bevel=0.002, parent=root)

    # UV-mapped BOSS DS-1 control deck silkscreen (TONE / LEVEL / DIST / CHECK)
    _uv_quad_xy(
        "SM_BossDS1_DeckPrint",
        0.066,
        0.044,
        (0.0, 0.036, 0.0488),
        col_props,
        mats["boss_deck"],
        parent=root,
    )

    # 3 real BOSS fluted black knobs with silver brushed top caps
    # Coordinates align cleanly with dial ticks on boss_ds1_deck.png
    knob_specs = [
        ("Tone", -0.0185, 0.0315, 0.0092, 0.0125),
        ("Level", 0.0, 0.0265, 0.0076, 0.0110),
        ("Dist", 0.0185, 0.0315, 0.0092, 0.0125),
    ]
    for label, kx, ky, kr, kh in knob_specs:
        _cyl(f"SM_BossDS1_Knob_{label}", kr, kh, (kx, ky, 0.049 + kh * 0.5), col_props, mats["boss_knob"], verts=20, bevel=0.0007, parent=root)
        _cyl(f"SM_BossDS1_KnobCap_{label}", kr * 0.72, 0.0012, (kx, ky, 0.049 + kh + 0.0005), col_props, mats["chrome"], verts=20, bevel=0.0002, parent=root)

    # Glowing red CHECK LED (sits proudly in its bezel between TONE/DIST knobs so it catches the eye!)
    _cyl("SM_BossDS1_LED", 0.0030, 0.0065, (0.0, 0.0465, 0.0525), col_props, mats["boss_led_red"], verts=16, bevel=0.0006, parent=root)

    # Hinged lower footswitch treadle (slightly sloped toward front -Y)
    treadle_pitch = math.radians(-8.0)
    _box("SM_BossDS1_TreadleMetal", (0.067, 0.068, 0.011), (0.0, -0.028, 0.0405), col_props, mats["boss_orange"], bevel=0.002, rot=(treadle_pitch, 0.0, 0.0), parent=root)
    _box("SM_BossDS1_TreadlePad", (0.061, 0.060, 0.004), (0.0, -0.029, 0.0468), col_props, mats["rubber_black"], bevel=0.001, rot=(treadle_pitch, 0.0, 0.0), parent=root)
    _uv_quad_xy(
        "SM_BossDS1_BadgePrint",
        0.058,
        0.052,
        (0.0, -0.030, 0.0491),
        col_props,
        mats["boss_badge"],
        rot=(treadle_pitch, 0.0, 0.0),
        parent=root,
    )

    # Iconic front chrome knurled thumbscrew
    _cyl("SM_BossDS1_Thumbscrew", 0.0046, 0.009, (0.0, -0.065, 0.034), col_props, mats["chrome"], verts=18, rot=(math.radians(82.0), 0.0, 0.0), bevel=0.0004, parent=root)

    # Side 1/4" input jack hex nut (right side) & output jack (left side) + plugged right-angle TS cable
    _cyl("SM_BossDS1_InputNut", 0.0075, 0.004, (0.0385, -0.006, 0.022), col_props, mats["chrome"], verts=6, rot=(0.0, math.pi / 2, 0.0), bevel=0.0004, parent=root)
    _cyl("SM_BossDS1_OutputNut", 0.0075, 0.004, (-0.0385, -0.006, 0.022), col_props, mats["chrome"], verts=6, rot=(0.0, math.pi / 2, 0.0), bevel=0.0004, parent=root)

    # Right-angle 1/4" TS guitar plug inserted into left OUTPUT jack (clean cable routing away from CRT!)
    _cyl("SM_BossDS1_PlugBarrel", 0.0062, 0.024, (-0.047, 0.003, 0.022), col_props, mats["chrome"], verts=18, rot=(math.pi / 2, 0.0, 0.0), bevel=0.0006, parent=root)
    _cyl("SM_BossDS1_PlugBoot", 0.0046, 0.015, (-0.047, 0.020, 0.022), col_props, mats["rubber_black"], verts=16, rot=(math.pi / 2, 0.0, 0.0), bevel=0.0005, parent=root)

    # Two real Dunlop Tortex guitar picks resting casually near the pedal
    _guitar_pick("SM_Pick_TortexGreen", (-0.165, -0.158, 0.0007), -34.0, col_props, mats["tortex_green"])
    _guitar_pick("SM_Pick_TortexOrange", (-0.140, -0.175, 0.0007), 42.0, col_props, mats["tortex_orange"])


def build_pedal_to_amp_cable(
    col_props: bpy.types.Collection,
    col_cables: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Physically connect BOSS DS-1 OUTPUT to the Guitar Amp INPUT jack behind the CRT."""
    for name in ("SM_Cable_GuitarTS", "SM_AmpInput_PlugBarrel", "SM_AmpInput_PlugBoot"):
        existing = bpy.data.objects.get(name)
        if existing:
            bpy.data.objects.remove(existing, do_unlink=True)

    pedal_root = bpy.data.objects.get("ROOT_BossDS1")
    panel_root = bpy.data.objects.get("ROOT_FenderAmp_Panel")
    if not pedal_root or not panel_root:
        return

    # Right-angle 1/4" TS plug seated in the amp INPUT jack (panel-local (-0.13728, -0.0025, -0.0022))
    # Angled left (-X) along the panel edge so the lead drops cleanly down the amp's left side without crossing the grille
    in_x, in_z = -0.13728, -0.0022
    _cyl(
        "SM_AmpInput_PlugBarrel",
        0.0056,
        0.020,
        (in_x - 0.006, -0.0115, in_z),
        col_props,
        mats["chrome"],
        verts=16,
        rot=(0.0, math.pi / 2, 0.0),
        bevel=0.0005,
        parent=panel_root,
    )
    _cyl(
        "SM_AmpInput_PlugBoot",
        0.0042,
        0.014,
        (in_x - 0.021, -0.0115, in_z),
        col_props,
        mats["rubber_black"],
        verts=14,
        rot=(0.0, math.pi / 2, 0.0),
        bevel=0.0004,
        parent=panel_root,
    )

    bpy.context.view_layer.update()
    plug_exit = pedal_root.matrix_world @ Vector((-0.047, 0.027, 0.022))
    amp_boot_exit = panel_root.matrix_world @ Vector((in_x - 0.028, -0.0115, in_z))
    amp_drop = panel_root.matrix_world @ Vector((in_x - 0.044, -0.006, in_z - 0.055))

    rad = 0.0036
    # Route cleanly along floor OUTSIDE the burned CD-R & CD stack, behind the CRT, and up into Amp INPUT
    amp_left = panel_root.matrix_world @ Vector((in_x - 0.048, 0.012, -0.20))
    cable_pts = [
        plug_exit,
        Vector((-0.345, -0.115, 0.0070)),
        Vector((-0.435, -0.030, rad + 0.0008)),
        Vector((-0.435, 0.245, rad + 0.0008)),
        Vector((-0.260, 0.440, rad + 0.0008)),
        Vector((0.080, 0.500, rad + 0.0008)),
        Vector((0.360, 0.390, rad + 0.0008)),
        Vector((amp_left.x, amp_left.y, rad + 0.0008)),
        Vector((amp_drop.x, amp_drop.y + 0.015, 0.115)),
        amp_drop,
        amp_boot_exit,
    ]
    _cable_tube("SM_Cable_GuitarTS", cable_pts, rad, col_cables, mats["cable"])


def mold_outline(w: float, h: float, r: float, *, edges: int = 5) -> list[tuple[float, float]]:
    """Sample corners and straight runs so the mold can crown in both axes."""
    x, z = w / 2, h / 2
    corners = ((x - r, z - r), (-x + r, z - r), (-x + r, -z + r), (x - r, -z + r))
    points = []
    for i, (cx, cz) in enumerate(corners):
        for j in range(5):
            a = (i + j / 4) * math.pi / 2
            points.append((cx + r * math.cos(a), cz + r * math.sin(a)))
        ex, ez = points[-1]
        nx, nz = corners[(i + 1) % 4]
        nx -= r * math.sin(i * math.pi / 2)
        nz += r * math.cos(i * math.pi / 2)
        points.extend((ex + (nx - ex) * j / edges, ez + (nz - ez) * j / edges) for j in range(1, edges))
    return points


def molded_shell(
    name: str, rings: list[list[tuple[float, float, float]]], col: bpy.types.Collection,
    mat: bpy.types.Material, parent: bpy.types.Object, *, close: bool = False,
    inner_mat: bpy.types.Material | None = None, inner_start: int = 0,
) -> bpy.types.Object:
    """Build a smooth molding; closed loops form the hollow bezel around its optical seat."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    loops = [[bm.verts.new(pt) for pt in ring] for ring in rings]
    for i, (a, b) in enumerate(zip(loops, loops[1:] + (loops[:1] if close else []))):
        for j in range(len(a)):
            k = (j + 1) % len(a)
            face = bm.faces.new((a[j], a[k], b[k], b[j]))
            face.material_index = int(inner_mat is not None and i >= inner_start)
    if not close:
        bm.faces.new(loops[0])
        bm.faces.new(loops[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = _link(bpy.data.objects.new(name, mesh), col)
    obj.parent = parent
    mesh.materials.append(mat)
    if inner_mat is not None:
        mesh.materials.append(inner_mat)
    _smooth(obj, 43)
    return obj


def front_legend(
    name: str, text: str, width: float, x: float, z: float, face_y: Callable[[float, float], float],
    col: bpy.types.Collection, mat: bpy.types.Material, parent: bpy.types.Object,
) -> bpy.types.Object:
    """Convert small lettering to one mesh, then seat it on the front molding."""
    font = bpy.data.curves.new(name, "FONT")
    font.body = text
    font.align_x = "CENTER"
    font.align_y = "CENTER"
    font.resolution_u = 2
    obj = _link(bpy.data.objects.new(name, font), col)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    width_scale = width / obj.dimensions.x
    for v in obj.data.vertices:
        sx, sz = x + width_scale * v.co.x, z + width_scale * v.co.y
        v.co = (sx, face_y(sx, sz) - .00020, sz)
    obj.parent = parent
    obj.data.materials.append(mat)
    return obj

def build_drive_deck(col_props: bpy.types.Collection, mats: dict[str, bpy.types.Material]) -> list[Vector]:
    """Yamaha CRW-F1UX; June 2002 launch envelope: 181 × 41.3 × 275 mm."""
    root = _link(bpy.data.objects.new("ROOT_Y2KDriveDeck", None), col_props)
    root.location = (.349, -.038, 0)
    root.rotation_euler.z = math.radians(-6)
    prefix = "SM_Y2KDeck_"
    silver, trim = mats["yamaha_shell"], mats["yamaha_band"]

    def enclosure(name, profile, mat):
        rings = [[(x, y, z) for x, y in mold_outline(w, d, r, edges=3)] for z, w, d, r in profile]
        return molded_shell(prefix + name, rings, col_props, mat, root)

    def part(name, size, loc, mat, bevel=.0006):
        return _box(prefix + name, size, loc, col_props, mats[mat], bevel=bevel, parent=root)

    enclosure("Foot", [(0, .154, .241, .017), (.0023, .157, .248, .018)], mats["rubber_black"])
    enclosure("LowerShell", [(.002, .154, .242, .014), (.004, .160, .250, .014),
                             (.009, .175, .266, .013), (.013, .181, .274, .010)], mats["yamaha_lower"])
    enclosure("SideBand", [(.0125, .1795, .270, .010), (.014, .181, .271, .010),
                           (.0345, .181, .271, .010), (.0375, .176, .268, .010)], trim)
    enclosure("Lid", [(.0345, .180, .272, .010), (.037, .181, .2745, .010),
                      (.0393, .178, .275, .010), (.0406, .175, .2725, .010),
                      (.04125, .168, .264, .010)], silver)

    # Light face bridges the ribbed dark returns; tray reveal stays a hairline, not a second bay.
    part("Fascia", (.160, .0052, .025), (0, -.13345, .0256), "yamaha_shell", .0013)
    part("TrayRecess", (.140, .0019, .0165), (0, -.13622, .028), "dark_recess", .0013)
    part("Tray", (.1384, .00165, .0149), (0, -.13664, .0282), "yamaha_tray", .0012)
    part("TrayLip", (.131, .0007, .0009), (0, -.13712, .0217), "yamaha_lower", .00018)
    front_legend(prefix + "Wordmark", "YAMAHA", .023, 0, .029, lambda x, z: -.13725,
                 col_props, mats["legend"], root)

    def socket(name, x, z, rad, mat, y=-.13715):
        return _cyl(prefix + name, rad, .00065, (x, y, z), col_props, mats[mat], verts=16,
                    rot=(math.pi / 2, 0, 0), bevel=0, parent=root)

    socket("HeadphonesRim", -.058, .0168, .0026, "yamaha_lower")
    socket("Headphones", -.058, .0168, .00175, "dark_recess", -.13717)
    part("VolumeRecess", (.012, .00075, .0039), (-.0445, -.1371, .0168), "dark_recess", .00035)
    part("VolumeThumbwheel", (.0095, .001, .0027), (-.0445, -.137, .0168), "connector_boot", .0004)
    socket("ManualEject", .0225, .019, .00066, "dark_recess", -.13712)
    part("EjectRecess", (.013, .0009, .0058), (.054, -.13692, .0162), "dark_recess", .0012)
    part("Eject", (.0118, .0009, .0047), (.054, -.13703, .0162), "yamaha_tray", .00095)
    socket("PowerLED", 0, .0383, .0011, "yamaha_ice", -.13714)
    part("StatusLED", (.014, .0016, .00165), (0, -.13669, .0193), "yamaha_blue", .0004)

    # Side and lower vents are ribs in a recessed dark panel; no perforations at this scale.
    ribs = [((.00038, .00038, .0023), (-.0484 + i * .00155, -.13730, .0168)) for i in range(6)]
    for side in (-1, 1):
        for i in range(5):
            ribs.append(((.00055, .253, .00078), (side * .0902, 0, .0165 + i * .0035)))
    for i in range(4):
        ribs.append(((.046 - i * .003, .00075, .00050), (0, -.123 - i * .0035, .0044 + i * .00165)))
    add_drive_vent_ribs(prefix + "VentRibs", ribs, col_props, mats["yamaha_lower"], root)
    top_slots = [((.0010, .020, .00010), ((i - 13) * .0045, .104, .04125)) for i in range(27)]
    add_drive_vent_ribs(prefix + "LidGrille", top_slots, col_props, trim, root)

    bpy.context.view_layer.update()
    # Check enclosure before adding removable cable plugs.
    points = [obj.matrix_local @ v.co for obj in root.children for v in obj.data.vertices]
    bounds = [(min(p[i] for p in points), max(p[i] for p in points)) for i in range(3)]
    for (lo, hi), expected in zip(bounds, (.181, .275, .0413)):
        assert math.isclose(hi - lo, expected, abs_tol=1e-5), bounds
    assert abs(bounds[2][0]) < 1e-6, bounds

    exits = []
    for name, x in (("USB", .055), ("DC", .022)):
        part(name + "Boot", (.012, .016, .009), (x, .143, .022), "connector_boot", .0012)
        exits.append(Vector((x, .1506, .022)))
    bpy.context.view_layer.update()
    return [root.matrix_world @ point for point in exits]


def add_drive_vent_ribs(
    name: str, ribs: list[tuple[tuple[float, float, float], tuple[float, float, float]]],
    col: bpy.types.Collection, mat: bpy.types.Material, parent: bpy.types.Object,
) -> None:
    """Batch hairline ribs as one mesh rather than one draw call per molding detail."""
    bm = bmesh.new()
    for dimensions, position in ribs:
        cube = bmesh.ops.create_cube(bm, size=1)["verts"]
        for v in cube:
            v.co = tuple(v.co[i] * dimensions[i] + position[i] for i in range(3))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = _link(bpy.data.objects.new(mesh.name, mesh), col)
    obj.parent = parent
    mesh.materials.append(mat)

def build_lain_overhead_cables(
    col_cables: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
    deck_exits: list[Vector],
) -> None:
    """Sweep four staggered trunks from behind the housing into the upper-right cove."""
    path = (
        (0.13, 0.45, 0.20), (0.28, 0.48, 0.36), (0.52, 0.49, 0.48),
        (0.70, 0.54, 0.60), (0.83, 0.68, 0.82), (1.03, 1.30, 1.26),
    )
    for name, dx, dz, radius, color in (
        ("TrunkA", -0.045, 0.060, 0.0060, "ink"),
        ("TrunkB", -0.014, 0.025, 0.0080, "pale"),
    ):
        points = [Vector((x + dx, y, z + dz)) for x, y, z in path]
        _cable_tube(f"SM_Cable_Lain_{name}", points, radius, col_cables, mats[f"cable_lain_{color}"], resolution=9)

    for i, (exit, color, radius) in enumerate(zip(deck_exits, ("ink", "pale"), (0.0065, 0.0050))):
        path = ((0.51, 0.40, 0.18), (0.81, 0.56, 0.34), (0.99, 0.70, 0.58), (1.23, 1.30, 1.20))
        points = [exit, exit + Vector((0.009, 0.065, 0.001))]
        points.extend(Vector((x + i * 0.038, y, z - i * 0.025)) for x, y, z in path)
        _cable_tube(f"SM_Cable_Lain_Deck{i}", points, radius, col_cables, mats[f"cable_lain_{color}"], resolution=9)

# ---------------------------------------------------------------------------
# 2. Real Sony PSP-1000 Piano Black (170 x 74 x 23 mm) with Live XMB Screen
# ---------------------------------------------------------------------------

def build_sony_psp_1000(
    col_props: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Build real-life Sony PSP-1000 Piano Black with seamless pill-shaped UV faceplate, segmented D-pad, and zero floating."""
    root = _link(bpy.data.objects.new("ROOT_SonyPSP", None), col_props)
    w, h, d = 0.170, 0.074, 0.021
    tilt_rad = math.radians(28.0)
    root.location = (0.312, -0.168, 0.045)
    root.rotation_euler = (-tilt_rad, 0.0, math.radians(-22.0))

    # Pill-oval glossy Piano Black chassis loft (local X=width, Z=height, -Y=front face)
    # Front cap (material slot 1) carries the exact rounded-pill UV faceplate — zero rectangular overhang!
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    stations = [
        (-d * 0.50, w * 0.965, h * 0.960, 0.0335),
        (-d * 0.32, w * 1.000, h * 1.000, 0.0362),
        (d * 0.26, w * 1.000, h * 1.000, 0.0362),
        (d * 0.50, w * 0.935, h * 0.925, 0.0310),
    ]
    rings = [
        [bm.verts.new((px, y_pos, pz)) for px, pz in _rounded_rect_pts(sw, sh, sr, 9)]
        for y_pos, sw, sh, sr in stations
    ]
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(len(r0)):
            j = (i + 1) % len(r0)
            f = bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
            f.material_index = 0

    # Front rounded-pill faceplate cap (strictly flush with pill body, exact 170:74 UV projection)
    front_cap = bm.faces.new(list(reversed(rings[0])))
    front_cap.material_index = 1
    for loop in front_cap.loops:
        v = loop.vert.co
        loop[uv_layer].uv = (0.5 + v.x / w, 0.5 + v.z / h)

    back_cap = bm.faces.new(rings[-1])
    back_cap.material_index = 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    body_mesh = bpy.data.meshes.new("SM_PSP_Body")
    bm.to_mesh(body_mesh)
    bm.free()
    body = _link(bpy.data.objects.new("SM_PSP_Body", body_mesh), col_props)
    body.parent = root
    body.data.materials.append(mats["psp_piano_black"])
    body.data.materials.append(mats["psp_faceplate"])
    _smooth(body, 42.0)

    # Signature chrome-silver perimeter ring hugging the PSP-1000 waist
    bm_r = bmesh.new()
    outer_pts = _rounded_rect_pts(w * 1.006, h * 1.006, 0.0365, 9)
    r_front = [bm_r.verts.new((px, -0.0032, pz)) for px, pz in outer_pts]
    r_back = [bm_r.verts.new((px, 0.0032, pz)) for px, pz in outer_pts]
    for i in range(len(r_front)):
        j = (i + 1) % len(r_front)
        bm_r.faces.new((r_front[i], r_front[j], r_back[j], r_back[i]))
    bmesh.ops.recalc_face_normals(bm_r, faces=bm_r.faces)
    rim_mesh = bpy.data.meshes.new("SM_PSP_ChromeTrim")
    bm_r.to_mesh(rim_mesh)
    bm_r.free()
    rim = _link(bpy.data.objects.new("SM_PSP_ChromeTrim", rim_mesh), col_props)
    rim.parent = root
    rim.data.materials.append(mats["chrome"])
    _smooth(rim, 45.0)

    # Flush 4.3" 16:9 LCD Screen sitting cleanly inside the Piano Black front cap
    scr_w, scr_h = 0.095, 0.0535
    scr_z = 0.0030
    _box("SM_PSP_ScreenFrame", (scr_w + 0.0024, 0.0008, scr_h + 0.0024), (0.0, -d * 0.502, scr_z), col_props, mats["dark_recess"], bevel=0.0002, parent=root)
    _uv_quad_front_y(
        "SM_PSP_Screen",
        scr_w,
        scr_h,
        (0.0, -d * 0.525, scr_z),
        col_props,
        mats["psp_screen"],
        parent=root,
    )

    # Real Sony PSP-1000 segmented 4-button directional pad (4 distinct directional keys, not a solid cross!)
    dpad_x, dpad_z = -0.0645, 0.010
    dpad_y = -d * 0.535
    for dname, dx, dz, sx, sz in (
        ("Up", 0.0, 0.0074, 0.0056, 0.0068),
        ("Down", 0.0, -0.0074, 0.0056, 0.0068),
        ("Left", -0.0074, 0.0, 0.0068, 0.0056),
        ("Right", 0.0074, 0.0, 0.0068, 0.0056),
    ):
        _box(f"SM_PSP_DPad_{dname}", (sx, 0.0022, sz), (dpad_x + dx, dpad_y, dpad_z + dz), col_props, mats["psp_button"], bevel=0.0007, parent=root)

    # Low-profile textured analog thumbstick nub below the D-pad
    _cyl("SM_PSP_AnalogNub", 0.0058, 0.0020, (-0.0625, -d * 0.532, -0.0145), col_props, mats["psp_button"], verts=20, rot=(math.pi / 2, 0.0, 0.0), bevel=0.0005, parent=root)

    # Right tactile PlayStation face buttons (Triangle, Circle, Cross, Square)
    face_x, face_z = 0.0645, 0.006
    for bname, bx, bz in (
        ("Tri", 0.0, 0.0095),
        ("Cir", 0.0095, 0.0),
        ("Cro", 0.0, -0.0095),
        ("Sqr", -0.0095, 0.0),
    ):
        _cyl(f"SM_PSP_Btn_{bname}", 0.0036, 0.0024, (face_x + bx, -d * 0.535, face_z + bz), col_props, mats["psp_button"], verts=16, rot=(math.pi / 2, 0.0, 0.0), bevel=0.0005, parent=root)

    # Raised curved bottom HOME / VOL / SELECT / START toolbar ridge (strictly below PSP logo!)
    _box("SM_PSP_BottomBar", (0.090, 0.0014, 0.0038), (0.0, -d * 0.514, -0.0338), col_props, mats["psp_piano_black"], bevel=0.0007, parent=root)

    # Translucent clear L & R shoulder triggers hugging the top curved shoulders cleanly
    for side, sx, rot_y in (("L", -0.052, math.radians(-11.0)), ("R", 0.052, math.radians(11.0))):
        _box(f"SM_PSP_Trigger_{side}", (0.024, 0.010, 0.0034), (sx, -0.001, h * 0.478), col_props, mats["acrylic_clear"], bevel=0.0011, rot=(0.0, rot_y, 0.0), parent=root)

    # Tiny glowing green POWER LED on right edge
    _cyl("SM_PSP_PowerLED", 0.0014, 0.0018, (0.074, -d * 0.528, -0.011), col_props, mats["led_green"], verts=12, rot=(math.pi / 2, 0.0, 0.0), bevel=0.0, parent=root)

    # Exact desk grounding: snap lowest world vertex of the tilted PSP flush onto desk z = 0.0!
    bpy.context.view_layer.update()
    min_z = min((body.matrix_world @ v.co).z for v in body.data.vertices)
    root.location.z -= min_z


# ---------------------------------------------------------------------------
# 3. Real Standard CD Jewel Cases (142 x 125 x 10.4 mm) + Loose Verbatim CD-R
# ---------------------------------------------------------------------------

def _jewel_case(
    name: str,
    loc: tuple[float, float, float],
    yaw_deg: float,
    col: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
    cover_mat: bpy.types.Material,
) -> bpy.types.Object:
    root = _link(bpy.data.objects.new(f"ROOT_{name}", None), col)
    root.location = loc
    root.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
    cw, cd, ch = 0.142, 0.125, 0.0104
    # Deep matte-black inner disc tray + slim ribbed left spine hinge
    _box(f"SM_{name}_Tray", (cw * 0.992, cd * 0.992, ch * 0.82), (0.0, 0.0, ch * 0.41), col, mats["cd_tray"], bevel=0.0005, parent=root)
    _box(f"SM_{name}_Spine", (0.0095, cd * 0.996, ch * 0.98), (-cw * 0.464, 0.0, ch * 0.49), col, mats["cd_tray"], bevel=0.0004, parent=root)
    # Thin glossy clear polycarbonate rim around the booklet insert (actually transparent in WebGL)
    _box(f"SM_{name}_Lid", (cw, cd, ch * 0.16), (0.0, 0.0, ch * 0.92), col, mats["acrylic_clear"], bevel=0.0004, parent=root)
    # Printed booklet insert filling cleanly inside the clear top lid beside the slim black left spine
    _uv_quad_xy(f"SM_{name}_Insert", 0.126, 0.122, (0.0055, 0.0, ch + 0.0004), col, cover_mat, parent=root)
    return root


def build_personal_cd_collection(
    col_props: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Personal CD collection nestled cleanly at the lower-left base of the Sony CRT: Census Designated, Ghostholding, E + burned CD-R."""
    _jewel_case("CDCase_Ghostholding", (-0.366, 0.084, 0.0), 7.0, col_props, mats, mats["cd_cover_ghostholding"])
    _jewel_case("CDCase_EccoE", (-0.085, -0.195, 0.0), -10.0, col_props, mats, mats["cd_cover_e"])
    # Ground the hinge corner; the rear edge rests against the cheek without clipping.
    pitch = math.radians(64.0)
    census = _jewel_case("CDCase_Census", (-0.265, -0.176, 0.0625 * math.sin(pitch) - 0.00038136), 8.0, col_props, mats, mats["cd_cover_census"])
    census.rotation_euler.x = pitch

    # Loose custom burned Verbatim CD-R 700MB ("my playlists") resting naturally in front of the stack
    _uv_disc_xy(
        "SM_BurnedCDR_Playlists",
        outer_r=0.060,
        inner_r=0.0082,
        thickness=0.0012,
        loc=(-0.387, -0.091, 0.0006),
        col=col_props,
        mat=mats["cd_burned_playlist"],
        segs=48,
        rot=(0.0, 0.0, math.radians(22.0)),
    )


# ---------------------------------------------------------------------------
# 4. Real Lived-In Bezel Stickers on Hero Sony FD Trinitron
# ---------------------------------------------------------------------------

def build_bezel_stickers(
    head: bpy.types.Object, face_y: Callable[[float, float], float],
    col_crt: bpy.types.Collection, mats: dict[str, bpy.types.Material],
) -> None:
    """Project tessellated vinyl onto the actual bezel, keeping its printed UVs intact."""
    for name, material, x, z, w, h, angle, circle in (
        ("Tape_FACGCE", "sticker_facgce", .170, .181, .054, .017, -3.5, False),
        ("Sticker_HTT", "sticker_htt", -.182, -.152, .028, .027, 4.5, False),
        ("Sticker_WMP9", "sticker_wmp9", -.206, .182, .023, .023, 0, True),
    ):
        a = math.radians(angle)
        uvs = [(i / 4, j / 4) for j in range(5) for i in range(5)]
        faces = [(i, i+1, i+6, i+5) for i in range(19) if i % 5 < 4]
        if circle:
            uvs = [(.5, .5)] + [(.5 + .5 * math.cos(t), .5 + .5 * math.sin(t))
                                for i in range(24) for t in (math.tau * i / 24,)]
            faces = [(0, i+1, (i+1) % 24 + 1) for i in range(24)]
        points = []
        for u, v in uvs:
            dx, dz = (u - .5) * w, (v - .5) * h
            sx = x + dx * math.cos(a) + dz * math.sin(a)
            sz = z - dx * math.sin(a) + dz * math.cos(a)
            points.append((sx, face_y(sx, sz) - .00030, sz))
        mesh = bpy.data.meshes.new(f"SM_CRT_{name}")
        mesh.from_pydata(points, [], faces)
        uv = mesh.uv_layers.new(name="UVMap")
        for loop in mesh.loops:
            uv.data[loop.index].uv = uvs[loop.vertex_index]
        obj = _link(bpy.data.objects.new(mesh.name, mesh), col_crt)
        obj.parent = head
        mesh.materials.append(mats[material])

# ---------------------------------------------------------------------------
# 5. Clean Real Rear Trinitron Cables (IEC C13 Power + VGA HD-15 w/ Ferrite Choke)
# ---------------------------------------------------------------------------

def build_trinitron_rear_cables(
    exits: list[tuple[str, bpy.types.Object, tuple[float, float, float], str, float, float]],
    col_cables: bpy.types.Collection,
    mats: dict[str, bpy.types.Material],
) -> None:
    """Carry both rear leads into the right cove, with the VGA ferrite on a straight run."""
    # Shared arc keeps all three lanes parallel through the turn.
    path = (
        (0.33, 0.58, 0.174), (0.59, 0.60, 0.194), (0.80, 0.61, 0.306),
        (0.93, 0.67, 0.47), (1.02, 0.77, 0.71), (1.20, 1.30, 1.25),
    )
    bpy.context.view_layer.update()
    for name, root, local, _side, _z, radius in exits:
        origin = root.matrix_world @ Vector(local)
        vga = name == "Sony_VGA"
        if vga:
            axis = Vector((0.13, 1.0, -0.17)).normalized()
            p_in, p_out = origin + axis * 0.033, origin + axis * 0.090
            entry = [origin, p_in, p_out]
            choke_rot = axis.to_track_quat("Z", "Y").to_euler()
            _cyl("SM_VGA_FerriteChoke", 0.0092, 0.032, tuple((p_in + p_out) / 2), col_cables,
                 mats["rubber_black"], verts=24, rot=tuple(choke_rot), bevel=0.0012)
        else:
            entry = [origin, origin + Vector((0.015, 0.091, -0.026))]

        # The lower sheaf first dips, then turns upward; no lead crosses the left silhouette.
        dx, dz = (-0.021, 0.023) if vga else (0.024, -0.025)
        points = entry + [Vector((x + dx, y, z + dz)) for x, y, z in path]
        obj = _cable_tube(f"SM_Cable_{name}", points, radius * 1.15, col_cables, mats["cable"], resolution=9)
        if vga:
            bps = obj.data.splines[0].bezier_points
            for i in range(2):
                bps[i].handle_right_type = bps[i + 1].handle_left_type = "VECTOR"

    ice = [Vector(p) for p in ((0.13, 0.53, 0.16), *path)]
    _cable_tube("SM_Cable_Lain_SideIce", ice, 0.0070, col_cables, mats["cable_lain_pale"], resolution=9)
