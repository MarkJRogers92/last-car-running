"""Build and append 5 industrial Ironworks Scrapyard landmarks to dist/landmark-meshes.js.

blender -b --factory-startup --python-exit-code 1 --python tools/build19-landmarks.py -- dist/landmark-meshes.js
"""
import json
import math
import re
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Matrix


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_obj(name, palette):
    mesh = bpy.data.meshes.new(name)
    for code in palette:
        mat = bpy.data.materials.get(code) or bpy.data.materials.new(name=code)
        mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def add_box(bm, mat_idx, cx, cy, cz, sx, sy, sz, rot_z=0.0):
    m = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Diagonal((sx, sy, sz, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = set(ret["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_cyl(bm, mat_idx, cx, cy, z0, z1, r0, r1, segs=8, rot_z=0.0, cap=True):
    h = z1 - z0
    m = Matrix.Translation((cx, cy, (z0 + z1) * 0.5)) @ Matrix.Rotation(rot_z, 4, "Z")
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=cap,
        cap_tris=False,
        segments=segs,
        radius1=r0,
        radius2=r1,
        depth=h,
        matrix=m,
    )
    verts = set(ret["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_strut(bm, mat_idx, a, b, thickness=16.0):
    from mathutils import Vector
    va = Vector(a)
    vb = Vector(b)
    mid = (va + vb) * 0.5
    diff = vb - va
    length = diff.length
    if length < 1e-4:
        return
    quat = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    m = Matrix.Translation(mid) @ quat.to_matrix().to_4x4() @ Matrix.Diagonal((thickness, thickness, length, 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    verts = set(ret["verts"])
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def export_bmesh(obj, bm):
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    mesh = obj.data
    vertices = [round(value) for point in mesh.vertices for value in point.co]
    palette = [m.name for m in mesh.materials]
    if any(not re.fullmatch(r"\+?[0-9a-f]{6}", color) for color in palette):
        raise ValueError(f"{obj.name} has invalid hex material name: {palette}")
    faces = []
    for polygon in mesh.polygons:
        indices = list(polygon.vertices)
        pts = {tuple(vertices[i * 3:i * 3 + 3]) for i in indices}
        if len(pts) < 3:
            continue
        faces.extend([len(indices), polygon.material_index, *indices])
    return dict(v=vertices, p=palette, f=faces)


def build_furnace():
    # Hexagonal steel blast furnace kiln with glowing molten core & slag chutes.
    pal = ["38333a", "564d54", "8c4832", "+ff5d20", "+ffbd4a", "262228"]
    obj = make_obj("furnace", pal)
    bm = bmesh.new()
    # Heavy plinth base
    add_cyl(bm, 5, 0, 0, 0, 55, 340, 320, 8, math.pi / 8)
    # Main furnace body tiers
    add_cyl(bm, 0, 0, 0, 55, 290, 270, 235, 8)
    add_cyl(bm, 1, 0, 0, 290, 420, 235, 175, 8)
    add_cyl(bm, 0, 0, 0, 420, 620, 175, 145, 8)
    add_cyl(bm, 5, 0, 0, 620, 740, 145, 120, 8)
    # Glowing upper rim & furnace mouth
    add_cyl(bm, 3, 0, 0, 735, 765, 118, 108, 8)
    add_cyl(bm, 4, 0, 0, 740, 775, 84, 72, 8)
    # Catwalk steel rings
    add_cyl(bm, 2, 0, 0, 278, 304, 296, 296, 8)
    add_cyl(bm, 2, 0, 0, 500, 524, 210, 210, 8)
    # 4 vertical buttresses + slag pouring chutes with molten glow
    for i in range(4):
        ang = i * math.pi * 0.5 + math.pi * 0.25
        ca, sa = math.cos(ang), math.sin(ang)
        add_strut(bm, 1, (ca * 310, sa * 310, 40), (ca * 210, sa * 210, 510), 42)
        # Molten tap window
        add_box(bm, 3, ca * 255, sa * 255, 165, 58, 92, 115, ang)
        add_box(bm, 4, ca * 265, sa * 265, 155, 32, 54, 75, ang)
        # Side exhaust stack
        ex, ey = ca * 285, sa * 285
        add_cyl(bm, 5, ex, ey, 280, 650, 34, 28, 6)
        add_cyl(bm, 3, ex, ey, 646, 668, 30, 26, 6)
    return export_bmesh(obj, bm)


def build_crane():
    # Towering red-iron A-frame gantry crane straddling a lane, with glowing electromagnet.
    pal = ["9a342c", "6d2624", "343036", "d89c4a", "+ffcf66", "+55efff"]
    obj = make_obj("crane", pal)
    bm = bmesh.new()
    # Twin A-frame towers on +/- Y outside the road clearance
    for side in (-1, 1):
        y = side * 460
        add_box(bm, 2, 0, y, 22, 340, 84, 44)
        add_strut(bm, 0, (-135, y, 40), (-30, y, 640), 46)
        add_strut(bm, 0, (135, y, 40), (30, y, 640), 46)
        # Cross bracing
        for z in (190, 360, 520):
            t = (z - 40) / 600.0
            half = 135 * (1 - t) + 30 * t
            add_strut(bm, 3, (-half, y, z), (half, y, z), 24)
    # Overhead box-truss bridge spanning the lane
    add_box(bm, 0, 0, 0, 660, 128, 1080, 74)
    add_box(bm, 1, 0, 0, 706, 144, 1096, 22)
    add_box(bm, 3, 0, 0, 616, 138, 1060, 20)
    # End warning beacons
    for side in (-1, 1):
        add_box(bm, 4, 0, side * 520, 740, 44, 44, 44)
    # Operator cab hung off side of bridge
    add_box(bm, 3, 125, -240, 560, 120, 130, 110)
    add_box(bm, 4, 186, -240, 575, 16, 98, 54)
    # Trolley & hoist cable dropping energized electromagnet high above cars
    add_box(bm, 2, 0, 90, 598, 146, 164, 52)
    add_cyl(bm, 2, 0, 90, 385, 580, 12, 12, 6)
    add_cyl(bm, 2, 0, 90, 345, 390, 115, 96, 8)
    add_cyl(bm, 5, 0, 90, 336, 352, 108, 108, 8)
    add_cyl(bm, 5, 0, 90, 330, 340, 56, 56, 8)
    return export_bmesh(obj, bm)


def build_crusher():
    # Monumental hydraulic car-compactor arch straddling Ironworks' main entry avenue.
    pal = ["4b464d", "7a372f", "d89c4a", "+ff6b35", "+ffd46b", "2a252c"]
    obj = make_obj("crusher", pal)
    bm = bmesh.new()
    # Two massive armored pylons straddling the roadway (clear span +/- 420)
    for side in (-1, 1):
        y = side * 490
        add_box(bm, 5, 0, y, 50, 210, 140, 100)
        add_box(bm, 0, 0, y, 270, 175, 120, 380)
        # Yellow caution band
        add_box(bm, 2, 0, y, 125, 188, 132, 34)
        # Top hydraulic beacon housing
        add_box(bm, 1, 0, y, 505, 110, 110, 70)
        add_box(bm, 3, 0, y, 558, 66, 66, 46)
    # Heavy overhead crusher lintel beam
    add_box(bm, 0, 0, 0, 455, 195, 1120, 115)
    add_box(bm, 1, 0, 0, 535, 165, 980, 58)
    add_box(bm, 2, 0, 0, 405, 206, 840, 28)
    # Twin angled hydraulic crusher jaws suspended under the arch
    for side in (-1, 1):
        add_box(bm, 5, 0, side * 195, 340, 160, 180, 78, side * 0.22)
        add_box(bm, 2, 0, side * 195, 305, 148, 150, 18, side * 0.22)
        # Hydraulic pistons
        add_cyl(bm, 4, 0, side * 220, 370, 465, 24, 24, 6)
    # Center glowing warning bar
    add_box(bm, 4, -104, 0, 455, 22, 320, 42)
    add_box(bm, 4, 104, 0, 455, 22, 320, 42)
    return export_bmesh(obj, bm)


def build_stacks():
    # Twin tapered industrial smelter smokestacks joined by a steel truss bridge.
    pal = ["49454c", "696166", "d89c4a", "+ff4438", "2b272e", "9a342c"]
    obj = make_obj("stacks", pal)
    bm = bmesh.new()
    for side in (-1, 1):
        y = side * 210
        add_cyl(bm, 4, 0, y, 0, 75, 165, 150, 8)
        add_cyl(bm, 0, 0, y, 75, 520, 138, 92, 8)
        add_cyl(bm, 2, 0, y, 520, 575, 96, 88, 8)
        add_cyl(bm, 5, 0, y, 575, 645, 88, 76, 8)
        add_cyl(bm, 0, 0, y, 645, 835, 76, 60, 8)
        add_cyl(bm, 4, 0, y, 835, 875, 68, 62, 8)
        # Aviation warning beacon
        add_cyl(bm, 3, 0, y, 875, 915, 26, 20, 6)
    # Elevated connecting catwalk truss bridge
    add_box(bm, 1, 0, 0, 430, 86, 420, 32)
    add_box(bm, 2, 0, 0, 466, 92, 380, 14)
    add_strut(bm, 4, (0, -140, 260), (0, 140, 430), 22)
    add_strut(bm, 4, (0, 140, 260), (0, -140, 430), 22)
    return export_bmesh(obj, bm)


def build_monument():
    # Sculpted Scrapyard Totem / welded wreck obelisk with blazing forge brazier crown.
    pal = ["2d282f", "5a4f52", "9c4632", "d89c4a", "+ff7a2e", "+ffe066"]
    obj = make_obj("monument", pal)
    bm = bmesh.new()
    # Octagonal reinforced concrete & plate base
    add_cyl(bm, 0, 0, 0, 0, 64, 290, 240, 8)
    add_cyl(bm, 1, 0, 0, 64, 108, 225, 195, 8)
    # Central welded girder core
    add_cyl(bm, 0, 0, 0, 108, 560, 118, 72, 6, math.pi / 6)
    # Layered scrap armor fins jutting outward radially
    for i in range(6):
        ang = i * math.pi / 3
        ca, sa = math.cos(ang), math.sin(ang)
        h = 220 + (i % 2) * 115
        add_strut(bm, 2 if i % 2 else 1, (ca * 185, sa * 185, 80), (ca * 62, sa * 62, h + 180), 42)
        add_box(bm, 3, ca * 140, sa * 140, 190 + (i % 3) * 65, 24, 96, 48, ang)
    # Forged crown brazier holding glowing fire core
    add_cyl(bm, 0, 0, 0, 540, 615, 130, 185, 8)
    add_cyl(bm, 4, 0, 0, 608, 685, 115, 62, 6)
    add_cyl(bm, 5, 0, 0, 625, 745, 64, 18, 6)
    return export_bmesh(obj, bm)


def append_to_js(path, new_meshes):
    text = path.read_text(encoding="utf-8")
    marker = "\n};})(globalThis);"
    idx = text.rfind(marker)
    if idx < 0:
        raise RuntimeError(f"Could not find end marker in {path}")
    # Strip any previously appended keys if re-running idempotently
    head = text[:idx]
    for key in new_meshes:
        pattern = re.compile(r',\n"' + re.escape(key) + r'":\{[^\n]*\}')
        head = pattern.sub("", head)
    entries = [
        json.dumps(k) + ":" + json.dumps(v, separators=(",", ":"))
        for k, v in new_meshes.items()
    ]
    out = head + ",\n" + ",\n".join(entries) + marker + "\n"
    path.write_text(out, encoding="utf-8")
    print("Appended", len(new_meshes), "meshes to", path)


if __name__ == "__main__":
    clear_scene()
    out_path = Path(sys.argv[sys.argv.index("--") + 1])
    new_meshes = {
        "furnace": build_furnace(),
        "crane": build_crane(),
        "crusher": build_crusher(),
        "stacks": build_stacks(),
        "monument": build_monument(),
    }
    append_to_js(out_path, new_meshes)
