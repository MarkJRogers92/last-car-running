"""Blender 4+ • Build 30 After Hours landmark kit (bunker, clocktower). Zero paid credits.

blender -b --factory-startup --python-exit-code 1 --python tools/build30-landmarks.py -- dist/landmark-meshes.js /tmp/build30-landmarks.blend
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
scene.name = "After Hours Build 30 kit"
library = {}

concrete, dark, steel, rust = '525969', '202433', '353b4f', '704839'
amber, aqua, gold, pink, clock = '+ffbe58', '+68f0ff', '+ffd878', '+ff4b91', '+fff0c2'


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

    def pipe(self, a, b, r, c, end=None, sides=4):
        axis = (Vector(b) - Vector(a)).normalized()
        u = axis.cross(Vector((0, 0, 1) if abs(axis.z) < .99 else (1, 0, 0))).normalized()
        v = axis.cross(u)
        self.join([
            [Vector(pt) + size * (u * cos(i * tau / sides) + v * sin(i * tau / sides)) for i in range(sides)]
            for pt, size in [(a, r), (b, r if end is None else end)]
        ], c)

    def lathe(self, x, y, profile, colors, n=8):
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


# 1. Reinforced Hillside Bunker Vault
k = Kit()
k.block(0, 0, 0, 320, 220, 28, dark)
k.block(0, 0, 28, 280, 180, 128, concrete)
k.block(0, 0, 156, 300, 200, 22, steel)
# Angled blast buttresses
for s in (-1, 1):
    k.pipe((s * 145, -102, 16), (s * 120, -82, 152), 18, steel, 14, 4)
# Heavy double blast doors & glowing vault trim
k.block(0, -92, 28, 130, 14, 100, dark)
k.block(-32, -98, 34, 52, 8, 88, rust)
k.block(32, -98, 34, 52, 8, 88, rust)
k.block(0, -98, 128, 144, 10, 12, amber)
# Roof communications dish & glowing cyan vault beacon
k.pipe((65, 25, 178), (65, 25, 240), 7, steel, 5, 4)
k.lathe(65, 25, [(236, 16), (254, 12), (266, 4)], aqua, 6)
k.block(-60, 0, 178, 84, 56, 34, steel)
k.block(-60, -30, 188, 60, 6, 14, gold)
k.finish('bunker', (0, 0, 0))

# 2. Midnight Mall Clock Tower
k = Kit()
k.block(0, 0, 0, 180, 180, 32, dark)
k.block(0, 0, 32, 146, 146, 360, steel)
for sx in (-74, 74):
    for sy in (-74, 74):
        k.pipe((sx, sy, 32), (sx * .82, sy * .82, 392), 10, pink, 8, 4)
# Upper belfry box + 4 glowing clock dials
k.block(0, 0, 365, 164, 164, 118, dark)
for dx, dy, w, d in ((0, -85, 76, 6), (0, 85, 76, 6), (-85, 0, 6, 76), (85, 0, 6, 76)):
    k.block(dx, dy, 386, w, d, 76, clock)
# Glowing roof band + tapered spire
k.block(0, 0, 483, 174, 174, 12, pink)
k.lathe(0, 0, [(495, 92), (555, 52), (650, 16), (695, 5)], [dark, steel, aqua], 4)
k.finish('clocktower', (550, 0, 0))

append(dest, library)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
