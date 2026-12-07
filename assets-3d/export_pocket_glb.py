"""Build the stage's Pocket PC from Compaq's 2002 H3950 geometry.

References: https://docs.rs-online.com/0df8/0900766b801ac461.pdf (dimensions)
https://commons.wikimedia.org/wiki/File:H3950.jpg (crown, swept chin and rocker)
Run with Blender 4.5: blender --background --python assets-3d/export_pocket_glb.py
"""

import gzip
import json
import math
import struct
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Matrix, Vector

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE))
sys.dont_write_bytecode = True
from build_mobile_concepts import attach, cable, collection, material, mesh, print_face

# 1.9 scene mm per real mm. Preserve the old quad's transform, including its 12° pitch.
UNIT = .0019
WIDTH, HEIGHT, THICKNESS = (mm * UNIT for mm in (84, 133, 16))
TILT = math.radians(-13.5)
LEGACY_TILT = math.radians(-12)
SCREEN_AT = Vector((0, -.0156, .153))
SCREEN_CENTER = Vector((0, -.004, .033)) + Matrix.Rotation(LEGACY_TILT, 3, "X") @ SCREEN_AT
SCREEN_WIDTH, SCREEN_HEIGHT = .123, .140
COMMANDS = ("Up", "Down", "Left", "Right", "OK", "Back", "Home")

SILVER = ("MAT_iPAQ_Alabaster", "d4dce9", .30, .36)
PEWTER = ("MAT_iPAQ_Satin_Alloy", "aab7cd", .26, .52)
INK = ("MAT_iPAQ_Ink_Navy", "263149", .35, .13)
CROWN = ("MAT_iPAQ_Optical_Navy", "182237", .26, .10)
RECESS = ("MAT_iPAQ_Socket", "0d1320", .55)
GLASS = ("MAT_iPAQ_TFT", "171f32", .24, .12)
RUBBER = ("MAT_iPAQ_USB_Jacket", "21293c", .54)
GLYPH = ("MAT_iPAQ_Button_Icon", "ebf0fa", .45)


def loft(name, rings, col, parent, finish, *, hollow=False, at=(0, 0, 0)):
    """Skin equally sampled, consistently wound sections; keep planar caps crisp."""
    n = len(rings[0])
    faces = []
    for j in range(len(rings) if hollow else len(rings) - 1):
        a, b = j * n, (j + 1) % len(rings) * n
        faces.extend((a+i, b+i, b+(i+1) % n, a+(i+1) % n) for i in range(n))
    side_count = len(faces)
    if not hollow:
        faces.extend((tuple(range(n)), tuple(reversed(range(b, b+n)))))
    obj = mesh(name, [p for ring in rings for p in ring], faces, col, parent, at, material(*finish))
    for face in obj.data.polygons:
        face.use_smooth = face.index < side_count
    return obj


def pill(w, h, r, steps=5):
    """Rounded X/Z contour wound counterclockwise as seen from the face."""
    corners = ((w/2-r, h/2-r), (-w/2+r, h/2-r), (-w/2+r, -h/2+r), (w/2-r, -h/2+r))
    return [(cx+r*math.cos(a), cz+r*math.sin(a)) for i, (cx, cz) in enumerate(corners)
            for j in range(steps+1) for a in ((i+j/steps)*math.pi/2,)]


def oval(rx, rz, steps=32):
    return [(rx*math.cos(i*math.tau/steps), rz*math.sin(i*math.tau/steps)) for i in range(steps)]


def face_ring(points, y, z=0, scale=1):
    return [(x*scale, y, z+v*scale) for x, v in points]


def cap(name, points, col, parent, at, finish, depth=.003, edge=.00065):
    """Rounded tooling edges without adding a modifier stack to every key."""
    return loft(name, [face_ring(points, 0, scale=.94), face_ring(points, edge),
                       face_ring(points, depth-edge), face_ring(points, depth, scale=.94)],
                col, parent, finish, at=at)


def silhouette():
    """Trace crown and chin as one continuous profile; straighter rails between them."""
    segments = (
        ((0, 1), (.20, 1), (.39, .982), (.58, .970), 7),
        ((.58, .970), (.73, .958), (.99, .952), (1, .920), 8),
        ((1, .920), (1, .805), (.969, .405), (.950, .222), 9),
        ((.950, .222), (.947, .178), (.946, .122), (.909, .109), 7),
        ((.909, .109), (.666, .037), (.342, 0), (0, 0), 12),
    )
    right = []
    for a, b, c, d, count in segments:
        for i in range(count):
            t, q = i/count, 1-i/count
            x, z = (q**3*a[k] + 3*q*q*t*b[k] + 3*q*t*t*c[k] + t**3*d[k] for k in (0, 1))
            right.append((x*WIDTH/2, z*HEIGHT))
    return [(0, 0), *right[::-1], *[(-x, z) for x, z in right[1:]]]


def face_depth(x, z):
    """Roll silver into the rails and curl the end of the chin away from the keys."""
    return -.0188 + .0045*(2*x/WIDTH)**6 + .0039*max(0, 1-z/.027)**2


def screen_point(x, y, z):
    # Correct the aperture lip independently of the 13.5° handset body.
    return SCREEN_AT + Matrix.Rotation(LEGACY_TILT-TILT, 3, "X") @ Vector((x, y, z))


def chassis(col, root):
    outer = silhouette()
    # Ray mapping keeps the square screen corners and outer silhouette in matching order.
    # Use angular samples from both outlines so neither the square aperture nor crown is rounded off.
    def perimeter(points):
        return sorted((math.atan2(z, x), Vector((x, z))) for x, z in points)

    shell = perimeter([(x, z-SCREEN_AT.z) for x, z in outer])
    aperture = perimeter(pill(.132, .150, .0032, 3))
    angles = sorted(set(angle for angle, _ in shell + aperture))

    def sample(ring, angle):
        ray = Vector((math.cos(angle), math.sin(angle)))
        for i, (end, b) in enumerate(ring):
            if end + 1e-10 >= angle:
                a = ring[i-1][1]
                break
        else:
            a, b = ring[-1][1], ring[0][1]
        edge = b-a
        return a + edge * (-a.cross(ray)/edge.cross(ray))

    hull = [sample(shell, a) for a in angles]
    hole = [sample(aperture, a) for a in angles]

    def shell_ring(sx, sz, y, surf=False):
        return [(x*sx, face_depth(x*sx, z*sz+SCREEN_AT.z)+y if surf else y,
                 z*sz+SCREEN_AT.z) for x, z in hull]

    # Navy wrap seam is part of the sidewall profile, not a stuck-on rail.
    front = shell_ring(.963, .989, 0, True)
    seam = shell_ring(.997, .999, .0047, True)
    rail = shell_ring(1, 1, .0005)
    loft("Handheld__sculpted_alabaster_back", [shell_ring(.911, .982, .0082),
         shell_ring(.894, .976, .0107), shell_ring(.874, .969, -.0188+THICKNESS)], col, root, SILVER)
    loft("Handheld__tapered_ink_grip_rails", [seam, rail, shell_ring(.976, .997, .0062),
         shell_ring(.918, .985, .0091)], col, root, INK)

    def opening(w, h, offset):
        return [screen_point(x*w/.132, offset, z*h/.150) for x, z in hole]

    outer_lip = opening(.132, .150, -.0033)
    # Reflect curvature across the wide chin without faking it with a raised rectangular bezel.
    bevel = shell_ring(.978, .994, .0012, True)
    mid = [(x*.57+a.x*.43, face_depth(x*.57+a.x*.43, z*.57+a.z*.43), z*.57+a.z*.43)
           for (x, _, z), a in zip(front, outer_lip)]
    lip_bottom = opening(.132, .150, .0009)
    loft("Handheld__alabaster_front", [front, bevel, seam, [(x*.96, y+.001, z) for x, y, z in seam],
         lip_bottom, outer_lip, mid], col, root, SILVER, hollow=True)
    loft("Handheld__polished_stepped_aperture", [outer_lip, lip_bottom,
         opening(.126, .144, .0011), opening(.119, .136, -.00018),
         opening(.119, .136, -.00054), opening(.123, .140, -.0029)], col, root, INK, hollow=True)
    quad = print_face("SM_Pocket_Screen_Cutout", col, root, SCREEN_AT, SCREEN_WIDTH, SCREEN_HEIGHT, material(*GLASS))
    quad.rotation_euler.x = LEGACY_TILT-TILT


def crown(col, root):
    # Crown insert follows the verified H3950 curve; omit brand and redundant power key.
    n = 20
    top = [(.050*(1-2*i/n), .2507-.0102*(1-2*i/n)**2) for i in range(n+1)]
    bottom = [(.047*(2*i/n-1), .2195+.0046*(2*i/n-1)**2) for i in range(n+1)]
    outline = top + bottom
    slot_z = .2305
    # Match the corresponding outline vertices around the speaker channel.
    slot = [(x, z+slot_z) for x, z in
            [((.019*math.cos(a)+.0013*math.cos(a)**9), .0017*math.sin(a))
             for i in range(2*(n+1)) for a in (math.tau*(i+0.5)/(2*(n+1)),)]]
    # The outer crown is sampled from upper-right along the roof first, then along the foot.
    slot = sorted(slot, key=lambda p: (0, -p[0]) if p[1] >= slot_z else (1, p[0]))
    def panel_ring(points, offset):
        return [(x, face_depth(x, z)+offset, z) for x, z in points]

    loft("Handheld__smoked_crown_insert", [panel_ring(outline, -.00054), panel_ring(outline, .00085),
         panel_ring(slot, .00085), panel_ring(slot, -.00032)], col, root, CROWN, hollow=True)
    cap("Speaker / acoustic backing", pill(.041, .004, .00135), col, root,
        (0, face_depth(0, slot_z)-.00008, slot_z), RECESS, .0015, .00025)
    led = ("MAT_iPAQ_Status_LED", "31e99a", .23, .10, 0, 1.5)
    cap("SM_Pocket_PwrLED", oval(.00158, .00135, 20), col, root,
        (-.036, face_depth(-.036, .2314)-.00074, .2314), led, .0016, .00030)


def controls(col, root):
    z = .033
    y = face_depth(0, z)
    # Silver-rimmed shallow dish; four nearly contiguous sectors read as one oval rocker.
    def ring(rx, rz, offset):
        return face_ring(oval(rx, rz), y+offset, z)

    loft("Rocker / sculpted silver dish", [ring(.0352, .0202, .00060), ring(.0332, .0190, -.00125),
         ring(.0310, .0178, -.00185), ring(.0292, .0167, -.00165), ring(.0275, .0155, .00020),
         ring(.024, .0135, .00065)], col, root, SILVER, hollow=True)
    cap("Rocker / dark gasket", oval(.0298, .0171), col, root, (0, y-.00146, z), RECESS, .003)

    for index, direction in enumerate(("Right", "Up", "Left", "Down")):
        a = index*math.pi/2
        angles = [a+math.radians(-43.4+i*86.8/12) for i in range(13)]
        # Narrow angular seams preserve separate raycast targets without a toy cross-key.
        radii = (.0288, .01565)
        rings = [[(radii[0]*r*math.cos(t), by, radii[1]*r*math.sin(t))
                  for r, ts in ((outer, angles), (inner, angles[::-1])) for t in ts]
                 for outer, inner, by in ((.967, .443, 0), (1, .415, .00050),
                                          (1, .415, .00235), (.974, .441, .0028))]
        key = loft("SM_Pocket_Btn_"+direction, rings, col, root, PEWTER, at=(0, y-.00255, z))
        cx, cz = .73*radii[0]*math.cos(a), .73*radii[1]*math.sin(a)
        mark = oval(.0019 if index % 2 else .00285, .00135 if index % 2 else .00075, 14)
        cap("Rocker / "+direction+" index", mark, col, key, (cx, -.00015, cz), INK, .0003, .00008)
    cap("SM_Pocket_Btn_OK", oval(.01145, .0061), col, root, (0, y-.00278, z), SILVER, .0032)

    back = [(-.0042, 0), (-.0005, -.0028), (-.0005, -.00085), (.0041, -.00085),
            (.0041, .00085), (-.0005, .00085), (-.0005, .0028)]
    home = [(-.0033, -.0027), (-.0009, -.0027), (-.0009, -.0002), (.0009, -.0002),
            (.0009, -.0027), (.0033, -.0027), (.0033, .0005), (.0042, .0005), (0, .0038),
            (-.0042, .0005), (-.0033, .0005)]
    for side, action, finish, icon, mark in ((-1, "Back", INK, back, GLYPH), (1, "Home", SILVER, home, INK)):
        x, zh = side*.0508, .0414
        depth = face_depth(x, zh)
        # Taper each end and follow the rising sides of the chin.
        def swept(w, h):
            return [(u, v+.0009*(u/(w/2))**2) for u, v in pill(w, h, h*.42)]
        well = cap(action+" / recessed seam", swept(.0325, .0144), col, root,
                   (x, depth-.00114, zh), RECESS, .003)
        key = cap("SM_Pocket_Btn_"+action, swept(.0299, .0118), col, root,
                  (x, depth-.00267, zh), finish, .0042)
        for obj in (well, key):
            obj.rotation_euler.y = side*-.24
        cap(action+" / raised icon", icon, col, key, (0, -.00026, 0), mark, .00045, .00008)


def edge_details(col, root):
    y, z = -.0024, .194
    for title, width, height, x, finish in (("Voice / side recess", .007, .025, -.0794, CROWN),
                                            ("Voice / flush slider", .0044, .015, -.0798, PEWTER)):
        obj = cap(title, pill(width, height, .002), col, root, (x, y, z), finish, .002, .00035)
        obj.rotation_euler.z = -math.pi/2
    # Recessed-looking sockets follow the cap's actual crown slope.
    for x, zt, title, r, finish in ((-.045, .2458, "3.5 mm jack", .00465, PEWTER),
                                    (.049, .2446, "Stylus cap", .00355, SILVER)):
        for suffix, radius, depth, mat in ((" rim", r, 0, finish), (" inset", r*.66, .00035, RECESS if x < 0 else PEWTER)):
            obj = cap(title+suffix, oval(radius, radius, 24), col, root,
                      (x, -.0015, zt+depth), mat, .0025, .0004)
            obj.rotation_euler = (-math.pi/2, math.copysign(.19, x), 0)


def cradle(col, root):
    # +Z-up dock sections. The molded silver cover narrows into the navy ballast base.
    outline = pill(.192, .148, .038, 8)

    def dock_ring(z, sx, sy):
        return [(x*sx*(1-.14*max(0, v/.074)), .013-v*sy, z) for x, v in reversed(outline)]

    loft("SM_Pocket_Dock_Base", [dock_ring(z, s, t) for z, s, t in
         ((.0138, .995, .997), (.010, 1, 1), (.0031, .993, .985), (0, .958, .956))], col, root, INK)
    loft("Dock / alabaster upper shell", [dock_ring(z, s, t) for z, s, t in
         ((.0242, .853, .844), (.023, .93, .927), (.019, .973, .971), (.0132, .994, .992))], col, root, SILVER)

    def saddle(z, center_y, w, d, r):
        return [(x, center_y-v, z) for x, v in reversed(pill(w, d, r))]

    loft("Dock / molded reclining saddle", [saddle(z, y, w, d, r) for z, y, w, d, r in
         ((.076, .038, .086, .031, .012), (.068, .036, .102, .035, .014),
          (.035, .030, .131, .064, .025), (.022, .018, .150, .086, .028))], col, root, SILVER)
    loft("Dock / elastomer seat liner", [saddle(z, y, w, d, r) for z, y, w, d, r in
         ((.0312, -.004, .134, .045, .015), (.0298, -.004, .142, .049, .017),
          (.0232, -.004, .145, .053, .018))], col, root, INK)

    # Open-top curved retaining lip scoops down at center to leave the rocker and chin readable.
    pts = pill(.128, .0185, .008, 9)
    def lip(y, scale, rise):
        return [(x*scale, y+.007*(x/.064)**2, .033+v*scale+rise*(x/.064)**2) for x, v in pts]
    loft("Dock / contoured front retaining lip", [lip(-.0365, .90, .008), lip(-.0350, .99, .008),
         lip(-.0274, 1, .008), lip(-.0248, .90, .008)], col, root, SILVER)
    cap("Dock / sync strain relief", oval(.0044, .0035, 22), col, root,
        (0, .099, .0117), INK, .015, .0013).rotation_euler.z = math.pi
    lead = cable("SM_Pocket_Dock_Cable", col, root, [(0, .095, .0117), (.0012, .113, .0109),
                 (.0135, .150, .00205), (.071, .181, .00205), (.191, .211, .00205),
                 (.362, .243, .00205), (.84, .39, .00205)], .00205, material(*RUBBER), ground=True)
    lead.data.resolution_u, lead.data.bevel_resolution = 11, 2


def build():
    col = collection("Compaq iPAQ H3950 / stage asset")
    root = attach("PMC-05 Pocket Media Center", None, col)
    case = collection("Handheld", col)
    body = attach("iPAQ / 13.5 degree cradle pitch", None, case, root,
                  SCREEN_CENTER-Matrix.Rotation(TILT, 3, "X") @ SCREEN_AT)
    body.rotation_euler.x = TILT
    chassis(case, body)
    crown(case, body)
    controls(collection("Navigation", col), body)
    edge_details(case, body)
    cradle(collection("USB desktop sync cradle", col), root)


def check_export(raw):
    """Check the named Three.js contract and compact download at the actual GLB boundary."""
    chunk_size, = struct.unpack_from("<I", raw, 12)
    gltf = json.loads(raw[20:20+chunk_size])
    nodes = {node["name"]: node for node in gltf["nodes"]}
    buttons = {"SM_Pocket_Btn_"+name for name in COMMANDS}
    assert {name for name in nodes if name.startswith("SM_Pocket_Btn_")} == buttons
    for name in buttons | {"SM_Pocket_PwrLED", "SM_Pocket_Dock_Base", "SM_Pocket_Dock_Cable", "SM_Pocket_Screen_Cutout"}:
        assert len(gltf["meshes"][nodes[name]["mesh"]]["primitives"]) == 1, name
    [quad] = gltf["meshes"][nodes["SM_Pocket_Screen_Cutout"]["mesh"]]["primitives"]
    pos = gltf["accessors"][quad["attributes"]["POSITION"]]
    assert pos["count"] == 4 and "TEXCOORD_0" in quad["attributes"]
    assert all(math.isclose(b-a, width, abs_tol=1e-7) for a, b, width in
               zip(pos["min"], pos["max"], (SCREEN_WIDTH, SCREEN_HEIGHT, 0)))
    assert len(gzip.compress(raw)) <= 120_000, "Pocket asset exceeds 120 KB gzip"
    bpy.context.view_layer.update()
    plane = bpy.data.objects["SM_Pocket_Screen_Cutout"]
    assert (plane.matrix_world.translation-SCREEN_CENTER).length < 1e-7
    normal = plane.matrix_world.to_3x3() @ Vector((0, -1, 0))
    assert (normal-Matrix.Rotation(LEGACY_TILT, 3, "X") @ Vector((0, -1, 0))).length < 1e-7


def studio():
    """Studio exists in the editable blend, never in the browser's GLB."""
    col = collection("Verification studio")
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Cool white studio")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .32
    mesh("Porcelain sweep", [(-5, -5, -.00014), (5, -5, -.00014), (5, 5, -.00014), (-5, 5, -.00014)],
         [(0, 1, 2, 3)], col, mat=material("Porcelain", "c9d2e3", .77))
    target = Vector((0, .008, .139))
    for name, at, watts, size in (("Key", (-.33, -.40, .55), 27, .46), ("Fill", (.42, -.32, .34), 12, .40),
                                 ("Rim", (.13, .27, .48), 21, .32)):
        data = bpy.data.lights.new(name, "AREA")
        data.energy, data.shape, data.size = watts, "DISK", size
        light = attach(name, data, col, at=at)
        light.rotation_euler = (target-light.location).to_track_quat("-Z", "Y").to_euler()
    cameras = []
    view = Vector((0, .008, .139))
    for name, position in (("01 / Three-quarter", (.37, -.59, .375)),
                           ("02 / Front elevation", (0, -.65, .287))):
        data = bpy.data.cameras.new(name)
        data.type, data.ortho_scale = "ORTHO", .335
        cam = attach(name, data, col, at=position)
        cam.rotation_euler = (view-cam.location).to_track_quat("-Z", "Y").to_euler()
        cameras.append(cam)
    scene.camera = cameras[0]
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 24, True
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = 520, 640, 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    for layout in bpy.data.screens:
        for area in layout.areas:
            if area.type == "VIEW_3D":
                area.spaces.active.region_3d.view_perspective = "CAMERA"
                area.spaces.active.overlay.show_overlays = False
    return cameras


def render_pair(cameras, output):
    """Render both viewpoints under the same light, then place them side by side."""
    scene = bpy.context.scene
    w, h = scene.render.resolution_x, scene.render.resolution_y
    panels = []
    with TemporaryDirectory(prefix="ipaq-check-") as tmp:
        for i, cam in enumerate(cameras):
            scene.camera = cam
            scene.render.filepath = str(Path(tmp) / f"{i}.png")
            bpy.ops.render.render(write_still=True)
            panel = bpy.data.images.load(scene.render.filepath)
            pixels = np.empty(h*w*4, dtype=np.float32)
            panel.pixels.foreach_get(pixels)
            panels.append(pixels.reshape(h, w, 4))
            bpy.data.images.remove(panel)
        pair = bpy.data.images.new("iPAQ / three-quarter and front", w*2, h)
        pair.pixels.foreach_set(np.concatenate(panels, axis=1).ravel())
        pair.filepath_raw, pair.file_format = str(output), "PNG"
        pair.save()
    scene.camera = cameras[0]
    scene.render.filepath = str(output)


def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    build()
    output = BASE.parent / "public" / "models" / "pocket-pmc05.glb"
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(output), export_apply=True, export_yup=True, export_animations=False)
    raw = output.read_bytes()
    check_export(raw)
    print(f"{output}: {len(raw)} B raw, {len(gzip.compress(raw))} B gzip", flush=True)

    cameras = studio()
    output = BASE / "renders" / "ref_mobile_check.png"
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.context.scene.render.filepath = str(output)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(BASE / "1xterminal-pocket-ipaq.blend"), compress=True)
    render_pair(cameras, output)


if __name__ == "__main__":
    export()
