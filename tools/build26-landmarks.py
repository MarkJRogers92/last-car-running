"""Blender 4+ • Build 26 Hillcrest Suburbs landmark kit, in game units. No downloads.

blender -b --factory-startup --python-exit-code 1 --python tools/build26-landmarks.py -- dist/landmark-meshes.js /tmp/hillcrest-landmarks.blend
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
scene.name = "Hillcrest Suburbs kit"
library = {}

# Muted nocturnal suburban palette with crisp sodium/neon accents (+ = emissive).
steel, rust, slate, brick, cream, wood, roof = '2d3142', '6d463a', '424c62', '6b3c3c', '8d877a', '523a30', '292535'
aqua, amber, red, gold, warm = '+68f0ff', '+ff9b48', '+ff4438', '+ffd878', '+ffaa55'
rose, clock = '+ff4b72', '+fff0c2'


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

    def lathe(self, x, y, profile, colors, n=12):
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


# 1. Water Tower (Hillcrest Overlook summit landmark)
k = Kit()
for i in range(4):
    a = i * tau / 4 + tau / 8
    x0, y0 = 195 * cos(a), 195 * sin(a)
    x1, y1 = 122 * cos(a), 122 * sin(a)
    k.pipe((x0, y0, 0), (x1, y1, 395), 14, steel, 12, 4)
    # Cross braces to next leg
    b = (i + 1) * tau / 4 + tau / 8
    nx0, ny0 = 195 * cos(b), 195 * sin(b)
    nx1, ny1 = 122 * cos(b), 122 * sin(b)
    k.pipe((x0, y0, 60), (nx1 * .78 + nx0 * .22, ny1 * .78 + ny0 * .22, 300), 6, rust, 6, 4)
    k.pipe((nx0, ny0, 60), (x1 * .78 + x0 * .22, y1 * .78 + y0 * .22, 300), 6, rust, 6, 4)
# Central riser pipe
k.lathe(0, 0, [(0, 42), (390, 38)], slate, 8)
# Catwalk deck
k.lathe(0, 0, [(386, 178), (402, 182), (410, 170)], steel, 10)
# Cylindrical tank with glowing cyan water-level band and conical roof
k.lathe(0, 0, [(404, 150), (470, 154), (496, 156), (578, 152), (594, 166), (668, 72), (696, 12)],
        [slate, aqua, slate, rust, roof, roof], 12)
# Summit beacon spire
k.pipe((0, 0, 690), (0, 0, 760), 6, steel, 3, 4)
k.lathe(0, 0, [(754, 14), (772, 18), (788, 6)], red, 6)
k.finish('watertower', (0, 0, 0))

# 2. Abandoned Hillside Ferris Wheel (Carnival Bluff landmark)
k = Kit()
# Dual A-frame support legs centered on Y axis
for d in (-62, 62):
    k.pipe((-190, d, 0), (0, d, 430), 16, steel, 14, 4)
    k.pipe((190, d, 0), (0, d, 430), 16, steel, 14, 4)
    k.pipe((-120, d, 160), (120, d, 160), 10, rust, 10, 4)
# Base plinth bar
k.block(0, 0, 0, 420, 170, 26, slate)
# Axle hub
k.pipe((0, -82, 430), (0, 82, 430), 26, amber, 26, 8)
# Dual spoked rims + 12 gondolas
R = 305
for i in range(12):
    a = i * tau / 12
    b = (i + 1) * tau / 12
    x0, z0 = R * cos(a), 430 + R * sin(a)
    x1, z1 = R * cos(b), 430 + R * sin(b)
    rim_col = amber if i % 2 == 0 else rose
    k.pipe((x0, -28, z0), (x1, -28, z1), 10, rim_col, 10, 4)
    k.pipe((x0, 28, z0), (x1, 28, z1), 10, rim_col, 10, 4)
    k.pipe((0, -28, 430), (x0, -28, z0), 6, slate, 6, 4)
    k.pipe((0, 28, 430), (x0, 28, z0), 6, slate, 6, 4)
    # Hanging gondola cab
    k.block(x0, 0, z0 - 46, 38, 52, 34, rust if i % 2 else slate)
    k.block(x0, 0, z0 - 18, 40, 54, 7, amber if i % 3 == 0 else rose)
k.finish('ferris', (800, 0, 0))

# 3. Midnight Suburban Chapel & Steeple (Chapel Ridge landmark)
k = Kit()
# Stone foundation + nave
k.block(0, 0, 0, 320, 240, 36, slate)
k.block(0, 0, 36, 290, 210, 175, brick)
# Pitched nave roof
k.panel([(-162, -120, 206), (162, -120, 206), (162, 0, 310), (-162, 0, 310)], roof)
k.panel([(162, 120, 206), (-162, 120, 206), (-162, 0, 310), (162, 0, 310)], roof)
k.panel([(-162, -120, 206), (-162, 0, 310), (-162, 120, 206)], brick)
k.panel([(162, 120, 206), (162, 0, 310), (162, -120, 206)], brick)
# Glowing stained-glass lancet windows along both flanks
for d in (-107, 107):
    for x in (-76, 0, 76):
        k.block(x, d, 88, 28, 8, 84, amber)
# Tall front bell tower & spire
k.block(-122, 0, 36, 118, 118, 420, cream)
# Glowing clock dial on west & south faces
k.block(-183, 0, 386, 8, 48, 48, clock)
k.block(-122, -61, 386, 48, 8, 48, clock)
# Belfry cap + steep spire
k.lathe(-122, 0, [(456, 74), (476, 60), (540, 44), (725, 6)], [roof, slate, roof], 4)
k.finish('steeple', (-800, 0, 0))

# 4. Two-Story Suburban Split-Level House (Elmwood Terrace landmark)
k = Kit()
# Foundation & main body
k.block(0, 0, 0, 340, 250, 26, slate)
k.block(0, 0, 26, 320, 224, 186, cream)
# Front porch overhang & posts
k.block(0, -138, 0, 210, 62, 22, wood)
k.block(0, -138, 108, 224, 70, 14, roof)
for x in (-94, 0, 94):
    k.pipe((x, -162, 22), (x, -162, 108), 8, wood, 8, 4)
# Gable roof
k.panel([(-178, -128, 208), (178, -128, 208), (178, 0, 315), (-178, 0, 315)], roof)
k.panel([(178, 128, 208), (-178, 128, 208), (-178, 0, 315), (178, 0, 315)], roof)
k.panel([(-178, -128, 208), (-178, 0, 315), (-178, 128, 208)], cream)
k.panel([(178, 128, 208), (178, 0, 315), (178, -128, 208)], cream)
# Brick chimney
k.block(98, 62, 220, 48, 48, 132, brick)
# Warm lit suburban windows (front & back)
for x in (-92, 0, 92):
    k.block(x, -114, 142, 48, 6, 40, gold if x == 0 else warm)
    k.block(x, 114, 142, 48, 6, 40, warm if x == 0 else gold)
for x in (-92, 92):
    k.block(x, -114, 52, 54, 6, 46, gold)
# Glowing front door transom
k.block(0, -114, 44, 34, 6, 62, warm)
k.finish('subhouse', (0, 800, 0))

append(dest, library)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
