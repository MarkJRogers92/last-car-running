"""Blender 4+ • Build 29 After Hours landmark kit (billboard, celltower, monolith). Zero paid credits.

blender -b --factory-startup --python-exit-code 1 --python tools/build29-landmarks.py -- dist/landmark-meshes.js /tmp/build29-landmarks.blend
"""
import runpy
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

tools = Path(__file__).parent
append = runpy.run_path(str(tools / 'build19-landmarks.py'))['append_to_js']
encode = runpy.run_path(str(tools / 'export-landmarks.py'))['export_mesh']
dest, blend = map(Path, sys.argv[sys.argv.index('--') + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "After Hours Build 29 kit"
library = {}

steel, dark, slate, rust = '2c3245', '1c1f2e', '444f68', '6b4439'
pink, amber, aqua, gold, red, white = '+ff4b91', '+ffbe58', '+68f0ff', '+ffd878', '+ff4438', '+fff3d2'


def material(c):
    if c not in bpy.data.materials:
        m = bpy.data.materials.new(c)
        m.diffuse_color = [pow(v / 255, 2.2) for v in bytes.fromhex(c.strip('+'))] + [1]
        if c.startswith('+'):
            m.use_nodes = True
            shader = m.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Emission Color'].default_value = m.diffuse_color
            shader.inputs['Emission Strength'].default_value = 2
    return bpy.data.materials[c]


class Kit:
    def __init__(self):
        self.v, self.f, self.m = [], [], []

    def panel(self, points, c):
        self.f.append(list(range(len(self.v), len(self.v) + len(points))))
        self.v.extend(points)
        self.m.append(c)

    def join(self, rows, colors, caps=True):
        palette = [colors] if isinstance(colors, str) else colors
        for j, (a, b) in enumerate(zip(rows, rows[1:])):
            for i in range(len(a)):
                self.panel([a[i - 1], a[i], b[i], b[i - 1]], palette[j % len(palette)])
        if caps:
            self.panel(rows[0][::-1], palette[0])
            self.panel(rows[-1], palette[-1])

    def pipe(self, a, b, r, c, end=None, sides=5):
        axis = (Vector(b) - Vector(a)).normalized()
        u = axis.cross(Vector((0, 0, 1) if abs(axis.z) < .99 else (1, 0, 0))).normalized()
        v = axis.cross(u)
        self.join([
            [Vector(pt) + size * (u * cos(i * tau / sides) + v * sin(i * tau / sides)) for i in range(sides)]
            for pt, size in [(a, r), (b, r if end is None else end)]
        ], c)

    def lathe(self, x, y, profile, colors, n=10):
        self.join([[(x + r * cos(i * tau / n), y + r * sin(i * tau / n), z) for i in range(n)] for z, r in profile], colors)

    def block(self, x, y, z, w, d, h, c):
        self.join([[(x + i * w / 2, y + j * d / 2, z + e) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]] for e in (0, h)], c)

    def finish(self, key, loc):
        mesh = bpy.data.meshes.new(key)
        mesh.from_pydata(self.v, [], self.f)
        palette = list(dict.fromkeys(self.m))
        for c in palette:
            mesh.materials.append(material(c))
        for p, c in zip(mesh.polygons, self.m):
            p.material_index = palette.index(c)
        mesh.validate()
        mesh.update()
        obj = bpy.data.objects.new(key, mesh)
        scene.collection.objects.link(obj)
        obj.location = loc
        obj['asset_id'] = key
        library[key] = encode(obj)
        print(key, len(mesh.polygons), 'polygons')
        return obj


# 1. Neon Highway Billboard (rooftop/roadside icon)
k = Kit()
for x in (-120, 120):
    k.pipe((x, 0, 0), (x, 0, 210), 14, steel, 12, 4)
k.pipe((-120, 0, 40), (120, 0, 175), 6, rust, 6, 4)
k.pipe((120, 0, 40), (-120, 0, 175), 6, rust, 6, 4)
# Catwalk ledge
k.block(0, -26, 178, 340, 32, 10, slate)
# Signboard frame
k.block(0, 0, 190, 360, 24, 170, dark)
k.block(0, 0, 358, 370, 28, 10, pink)
k.block(0, 0, 186, 370, 28, 10, amber)
for x in (-182, 182):
    k.block(x, 0, 186, 10, 28, 180, pink)
# Glowing neon accent bars on both faces
for d in (-14, 14):
    k.block(0, d, 305, 290, 4, 18, white)
    k.block(-35, d, 260, 215, 4, 16, aqua)
    k.block(35, d, 222, 195, 4, 14, amber)
k.finish('billboard', (0, 0, 0))

# 2. Lattice Radio/Cell Mast (ridge silhouette beacon)
k = Kit()
for i in range(4):
    a = i * tau / 4 + tau / 8
    x0, y0 = 96 * cos(a), 96 * sin(a)
    x1, y1 = 22 * cos(a), 22 * sin(a)
    k.pipe((x0, y0, 0), (x1, y1, 520), 8, steel, 5, 4)
    b = (i + 1) * tau / 4 + tau / 8
    for f0, f1 in ((0.0, 0.35), (0.35, 0.68), (0.68, 0.96)):
        ax, ay = x0 + (x1 - x0) * f0, y0 + (y1 - y0) * f0
        bx, by = 96 * cos(b) + (22 * cos(b) - 96 * cos(b)) * f1, 96 * sin(b) + (22 * sin(b) - 96 * sin(b)) * f1
        k.pipe((ax, ay, 520 * f0), (bx, by, 520 * f1), 4, rust, 4, 4)
# Glowing cyan relay collar + 3 microwave drums
k.lathe(0, 0, [(345, 58), (368, 60), (376, 48)], aqua, 8)
for i in range(3):
    a = i * tau / 3
    k.pipe((0, 0, 405), (56 * cos(a), 56 * sin(a), 405), 16, slate, 20, 6)
# Spire & red summit warning beacon
k.pipe((0, 0, 515), (0, 0, 640), 5, steel, 3, 4)
k.lathe(0, 0, [(634, 14), (654, 18), (672, 6)], red, 6)
k.finish('celltower', (600, 0, 0))

# 3. After Hours Boss Trophy Monolith / Arch
k = Kit()
k.block(0, 0, 0, 320, 120, 26, slate)
for s in (-1, 1):
    k.pipe((s * 126, 0, 22), (s * 82, 0, 290), 22, dark, 16, 4)
    k.pipe((s * 116, 0, 26), (s * 74, 0, 286), 8, aqua, 6, 4)
k.block(0, 0, 275, 220, 46, 36, dark)
k.block(0, 0, 311, 232, 50, 12, gold)
k.lathe(0, 0, [(323, 28), (365, 38), (410, 14)], [gold, aqua], 6)
k.finish('monolith', (-600, 0, 0))

append(dest, library)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
