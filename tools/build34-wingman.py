"""Blender 4+ • Build 34 Wingman drone. Zero paid credits.

One game unit is 20 mesh units. +x is the front of the car and z is height above the road.

blender -b --factory-startup --python-exit-code 1 --python tools/build34-wingman.py -- dist/landmark-meshes.js /tmp/build34-wingman.blend
"""
import runpy
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy

tools = Path(__file__).parent
argv = sys.argv[sys.argv.index('--') + 1:]
dest, blend = map(Path, argv)
append = runpy.run_path(str(tools / 'build19-landmarks.py'))['append_to_js']
encode = runpy.run_path(str(tools / 'export-landmarks.py'))['export_mesh']
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "After Hours Build 34 wingman"
library = {}
U = 20


def material(c):
    if c not in bpy.data.materials:
        m = bpy.data.materials.new(c)
        m.diffuse_color = [pow(v / 255, 2.2) for v in bytes.fromhex(c.strip('+'))] + [1]
    return bpy.data.materials[c]


class Kit:
    def __init__(self):
        self.v, self.f, self.m = [], [], []

    def panel(self, points, c):
        self.f.append(list(range(len(self.v), len(self.v) + len(points))))
        self.v.extend([tuple(U * q for q in p) for p in points])
        self.m.append(c)

    def join(self, rows, colors, caps=True):
        palette = [colors] if isinstance(colors, str) else colors
        for j, (a, b) in enumerate(zip(rows, rows[1:])):
            for i in range(len(a)):
                self.panel([a[i - 1], a[i], b[i], b[i - 1]], palette[j % len(palette)])
        if caps:
            self.panel(rows[0][::-1], palette[0])
            self.panel(rows[-1], palette[-1])

    def pipe(self, a, b, r, c, end=None, sides=6):
        from mathutils import Vector
        axis = (Vector(b) - Vector(a)).normalized()
        u = axis.cross(Vector((0, 0, 1) if abs(axis.z) < .99 else (1, 0, 0))).normalized()
        v = axis.cross(u)
        self.join([
            [Vector(pt) + size * (u * cos(i * tau / sides) + v * sin(i * tau / sides)) for i in range(sides)]
            for pt, size in [(a, r), (b, r if end is None else end)]
        ], c)

    def lathe(self, x, y, profile, colors, n=8):
        self.join([[(x + r * cos(i * tau / n), y + r * sin(i * tau / n), z) for i in range(n)] for z, r in profile], colors)

    def block(self, x, y, z, w, d, h, c, top=1.0):
        """A box centred on x, y. 'top' tapers the upper face."""
        self.join([[(x + i * w / 2 * k, y + j * d / 2 * k, z + e) for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
                   for e, k in ((0, 1), (h, top))], c)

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


# Wingman: a four-rotor drone the size of a hubcap.
k = Kit()
k.block(0, 0, -1.6, 8, 4.6, 3, '2c3444', .75)
k.pipe((3, 0, -1), (8.4, 0, -1.4), .8, 'aeb9cc', sides=4)
k.block(1.4, 0, 1.2, 3, 2.6, 1.1, '+6bf9f3', .7)
for a in (1, 3, 5, 7):
    x, y = 7.4 * cos(a * tau / 8), 7.4 * sin(a * tau / 8)
    k.pipe((0, 0, 0), (x, y, .6), .55, '7f8ba3', sides=4)
    k.lathe(x, y, [(.6, 3), (1.3, 3)], '+58d8ff', 6)
k.finish('wingman', (0, 0, 0))

append(dest, library)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
