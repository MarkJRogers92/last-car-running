"""Blender 4+ • Build 53 seaside kit for Blackwater Pier. Everything is modelled here from code.

blender -b --factory-startup --python-exit-code 1 --python tools/build53-landmarks.py -- dist/landmark-meshes.js /tmp/build53-landmarks.blend
"""
import random
import runpy
import sys
from math import atan2, cos, pi, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

tools = Path(__file__).parent
append = runpy.run_path(str(tools / 'build19-landmarks.py'))['append_to_js']
encode = runpy.run_path(str(tools / 'export-landmarks.py'))['export_mesh']
dest, blend = map(Path, sys.argv[sys.argv.index('--') + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = 'Blackwater Build 53 kit'
library = {}

timber, plank, dark, steel, iron = 'b9a48e', '7d6256', '2b2b3b', '66727f', '464f5e'
cream, coral, teal, navy, gold, brick = 'e8d9b8', 'd9596a', '2f9a97', '2c4763', 'c79a4e', '8a4a46'
pink, aqua, amber, warm, white = '+ff6f91', '+59e6d4', '+ffb45e', '+ffd98f', '+fff0cf'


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

    def pipe(self, a, b, r, c, end=None, sides=3, caps=False):
        axis = (Vector(b) - Vector(a)).normalized()
        u = axis.cross(Vector((0, 0, 1) if abs(axis.z) < .99 else (1, 0, 0))).normalized()
        v = axis.cross(u)
        self.join([
            [Vector(pt) + size * (u * cos(i * tau / sides) + v * sin(i * tau / sides)) for i in range(sides)]
            for pt, size in [(a, r), (b, r if end is None else end)]
        ], c, caps)

    def lathe(self, x, y, profile, colors, n=8, stripes=None):
        """stripes: rows that alternate two colours around the ring, as {row: (colour, colour)}."""
        rows = [[(x + r * cos(i * tau / n), y + r * sin(i * tau / n), z) for i in range(n)] for z, r in profile]
        for j, (a, b) in enumerate(zip(rows, rows[1:])):
            for i in range(n):
                c = stripes[j][i % 2] if stripes and j in stripes else colors[j % len(colors)]
                self.panel([a[i - 1], a[i], b[i], b[i - 1]], c)
        self.panel(rows[-1], colors[(len(rows) - 2) % len(colors)])

    def block(self, x, y, z, w, d, h, c, turn=0):
        co, si = cos(turn), sin(turn)
        self.join([[(x + (i * w * co - j * d * si) / 2, y + (i * w * si + j * d * co) / 2, z + e)
                    for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]] for e in (0, h)], c)

    def finish(self, key, **extra):
        mesh = bpy.data.meshes.new(key)
        mesh.from_pydata(self.v, [], self.f)
        palette = list(dict.fromkeys(self.m))
        for c in palette:
            mesh.materials.append(material(c))
        for p, c in zip(mesh.polygons, self.m):
            p.material_index = palette.index(c)
        mesh.update()
        obj = bpy.data.objects.new(key, mesh)
        scene.collection.objects.link(obj)
        obj.location = (len(library) * 1200, 0, 0)
        obj['asset_id'] = key
        library[key] = dict(encode(obj), **extra)
        print(key, len(mesh.polygons), 'polygons')


def loop(points, n):
    """Evenly spaced places along a closed smooth curve through the points."""
    pts, out = [Vector(p) for p in points], []
    for i in range(len(pts)):
        a, b, c, d = (pts[(i + k) % len(pts)] for k in (-1, 0, 1, 2))
        for j in range(40):
            t = j / 40
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    gap = [0]
    for a, b in zip(out, out[1:] + out[:1]):
        gap.append(gap[-1] + (b - a).length)
    even, k = [], 0
    for i in range(n):
        want = gap[-1] * i / n
        while gap[k + 1] < want:
            k += 1
        even.append(out[k].lerp(out[(k + 1) % len(out)], (want - gap[k]) / (gap[k + 1] - gap[k])))
    return even


# 1. A wooden coaster on trestles, 2200 units long in the game
k = Kit()
course = [(-300, -128, 26), (-120, -134, 24), (60, -134, 34), (210, -134, 96), (350, -128, 168), (452, -70, 194),
          (474, 40, 172), (408, 122, 66), (290, 140, 26), (160, 142, 92), (45, 142, 134), (-75, 142, 74), (-180, 142, 26),
          (-290, 136, 84), (-405, 108, 112), (-472, 20, 100), (-446, -82, 52), (-385, -120, 30)]
path = loop(course, 132)
ways = []
for i, p in enumerate(path):
    way = path[(i + 1) % len(path)] - path[i - 1]
    ways.append(Vector((-way.y, way.x, 0)).normalized())
for i, p in enumerate(path):
    q, u, w = path[(i + 1) % len(path)], ways[i], ways[(i + 1) % len(path)]
    drop = Vector((0, 0, -4.2))
    k.panel([p - u * 6, p + u * 6, q + w * 6, q - w * 6], plank)
    for d in (-1, 1):
        a, b = p + u * 6.4 * d, q + w * 6.4 * d
        k.panel([a, b, b + drop, a + drop], cream)
        if i % 2 == 0:
            up = Vector((0, 0, 1.7))
            k.panel([a + up * .2, b + up * .2, b + up, a + up], pink if i // 6 % 2 else aqua)
for i in range(0, len(path), 3):
    p, u = path[i], ways[i]
    top, spread = p.z - 4, 5 + p.z * .085
    feet = [Vector((p.x, p.y, 0)) + u * spread * d for d in (-1, 1)]
    tops = [Vector((p.x, p.y, top)) + u * 5 * d for d in (-1, 1)]
    for a, b in zip(feet, tops):
        k.pipe(a, b, 1.5, timber, 1.2)
    n = max(1, round(top / 38))
    side = Vector((-u.y, u.x, 0)) * .9
    for j in range(n):
        lo, hi = j / n, (j + 1) / n
        a, b = feet[0].lerp(tops[0], hi), feet[1].lerp(tops[1], hi)
        k.panel([a, b, b - Vector((0, 0, 1.8)), a - Vector((0, 0, 1.8))], timber)
        c = feet[j % 2].lerp(tops[j % 2], lo)
        e = (b if j % 2 == 0 else a)
        k.panel([c, e, e - Vector((0, 0, 2)), c - Vector((0, 0, 2))], 'a08c79')
    # long braces tie each trestle to the next one
    if i % 6 == 0 and top > 46:
        q = path[(i + 3) % len(path)]
        for z in (.45, .85):
            a, b = Vector((p.x, p.y, top * z)), Vector((q.x, q.y, (q.z - 4) * z))
            k.panel([a, b, b - Vector((0, 0, 1.8)), a - Vector((0, 0, 1.8))], timber)
# the station, with a striped roof over the platform
k.block(-190, -134, 0, 190, 62, 18, plank)
for x in (-278, -220, -160, -102):
    for y in (-160, -108):
        k.block(x, y, 18, 4, 4, 38, cream)
for i in range(12):
    x = -286 + i * 16
    c = coral if i % 2 else cream
    k.panel([(x, -168, 54), (x + 16, -168, 54), (x + 16, -134, 72), (x, -134, 72)], c)
    k.panel([(x, -100, 54), (x + 16, -100, 54), (x + 16, -134, 72), (x, -134, 72)], c)
for y in (-168.6, -99.4):
    k.panel([(-286, y, 50), (-94, y, 50), (-94, y, 54), (-286, y, 54)], amber)
# a glowing crown on the lift hill
top = max(path, key=lambda p: p.z)
for d in (-1, 1):
    k.pipe((top.x - 8, top.y + d * 9, top.z), (top.x - 8, top.y + d * 9, top.z + 22), 1.2, cream)
k.block(top.x - 8, top.y, top.z + 20, 3, 26, 8, pink)
k.finish('coaster', path=[[round(c, 1) for c in p] for p in path])

# 2. Carousel
k = Kit()
k.lathe(0, 0, [(0, 470), (30, 470), (30, 450), (52, 450), (52, 1)], [navy, gold, coral, plank], 16)
k.lathe(0, 0, [(30, 471), (42, 471)], [amber], 16)
k.lathe(0, 0, [(52, 90), (330, 90)], [cream], 8, {0: (cream, teal)})
k.lathe(0, 0, [(120, 92), (230, 92)], [warm], 8)
k.lathe(0, 0, [(330, 480), (372, 480), (372, 452), (560, 60), (600, 60), (640, 4)], [coral, gold, coral, gold, gold], 16, {0: (cream, coral), 2: (cream, coral)})
k.lathe(0, 0, [(338, 483), (350, 483)], [warm], 16)
k.lathe(0, 0, [(372, 476), (382, 470)], [pink], 16)
for i in range(12):
    a, r = i * tau / 12, 380 if i % 2 else 270
    x, y, z = r * cos(a), r * sin(a), 118 + 34 * (i % 3)
    k.pipe((x, y, 52), (x, y, 330), 6, gold)
    c, t = (cream, coral, teal, 'c9a27a')[i % 4], a + pi / 2
    f = Vector((cos(t), sin(t), 0))
    k.block(x, y, z, 104, 34, 42, c, t)
    n = Vector((x, y, z + 40)) + f * 46
    k.pipe(n, n + f * 26 + Vector((0, 0, 52)), 16, c, 12, 4)
    h = n + f * 24 + Vector((0, 0, 50))
    k.pipe(h, h + f * 44 - Vector((0, 0, 14)), 13, c, 8, 4, True)
    for u in (-38, 38):
        s = Vector((x, y, z + 6)) + f * u
        k.pipe(s, s + f * u * .5 - Vector((0, 0, 48)), 7, c, 4)
    k.block(x, y, z + 40, 42, 38, 9, (pink, aqua, amber)[i % 3], t)
k.finish('carousel')

# 3. Drop tower. The ring of seats is drawn live, so it can fall.
k = Kit()
k.lathe(0, 0, [(0, 128), (22, 128), (22, 96), (40, 96)], [navy, gold, coral], 12)
k.lathe(0, 0, [(9, 129), (15, 129)], [pink], 12)
for i in range(4):
    a = tau / 8 + i * tau / 4
    b = a + tau / 4
    k.pipe((30 * cos(a), 30 * sin(a), 30), (30 * cos(a), 30 * sin(a), 930), 5, cream)
    for j in range(18):
        z = 40 + j * 49
        p, q = Vector((30 * cos(a), 30 * sin(a), z)), Vector((30 * cos(b), 30 * sin(b), z + 49))
        k.panel([p, q, q + Vector((0, 0, 4)), p + Vector((0, 0, 4))], steel)
        if j % 2 == i % 2:
            k.panel([Vector((31.5 * cos(a), 31.5 * sin(a), z)), Vector((31.5 * cos(a), 31.5 * sin(a), z + 24)),
                     Vector((37 * cos(a), 37 * sin(a), z + 24)), Vector((37 * cos(a), 37 * sin(a), z))], aqua if j % 4 < 2 else pink)
k.lathe(0, 0, [(930, 40), (944, 74), (966, 74), (984, 30), (1000, 4)], [navy, gold, coral, gold], 12)
k.lathe(0, 0, [(948, 76), (962, 76)], [warm], 12)
k.finish('droptower')

# 4. Helter skelter
k = Kit()
k.lathe(0, 0, [(0, 250), (40, 250), (40, 215), (690, 122), (690, 150), (715, 150), (715, 118), (820, 110), (820, 140), (985, 6), (1010, 6)],
        [navy, gold, cream, gold, gold, gold, dark, gold, coral, gold], 12, {2: (cream, coral), 8: (coral, cream)})
k.lathe(0, 0, [(738, 121), (796, 117)], [warm], 6)
k.lathe(0, 0, [(12, 252), (24, 252)], [amber], 12)
steps, turns = 66, 3.25
for i in range(steps):
    ends = []
    for t in (i / steps, (i + 1) / steps):
        z = 676 - 622 * t
        r = 215 - 93 * (z - 40) / 650
        a = t * turns * tau
        ends.append((Vector((cos(a), sin(a), 0)), r, z))
    (u, r, z), (w, s, h) = ends
    up = Vector((0, 0, 1))
    k.panel([u * (r + 2) + up * z, u * (r + 58) + up * z, w * (s + 58) + up * h, w * (s + 2) + up * h], teal)
    k.panel([u * (r + 58) + up * (z - 8), u * (r + 58) + up * (z + 20), w * (s + 58) + up * (h + 20), w * (s + 58) + up * (h - 8)], gold)
    k.panel([u * (r + 60) + up * (z + 13), u * (r + 60) + up * (z + 21), w * (s + 60) + up * (h + 21), w * (s + 60) + up * (h + 13)], pink if i % 4 < 2 else warm)
k.block(0, -226, 40, 90, 20, 130, dark)
k.block(0, -238, 170, 120, 8, 26, amber)
k.finish('helter')

# 5. A lighthouse on its own rock
k = Kit()
rand = random.Random(53)
for x, y, r, h in ((0, 0, 330, 96), (-190, 90, 170, 74), (200, -70, 190, 66), (70, 210, 150, 52), (-80, -220, 160, 60)):
    n = 9
    rows = []
    for z, m in ((0, 1), (h * .55, .84), (h, .55)):
        rows.append([(x + r * m * rand.uniform(.82, 1.1) * cos(i * tau / n), y + r * m * rand.uniform(.82, 1.1) * sin(i * tau / n), z * rand.uniform(.9, 1.05)) for i in range(n)])
    k.join(rows, ['3a424d', '4c5560'])
k.lathe(0, 0, [(90, 128), (118, 128), (118, 104), (300, 92), (480, 80), (660, 69), (806, 60)], [steel, steel, cream, brick, cream, brick], 14)
k.lathe(0, 0, [(806, 92), (822, 92), (822, 88), (850, 88)], [iron, iron, dark], 14)
k.lathe(0, 0, [(822, 46), (904, 46)], [white], 8)
for i in range(8):
    a = (i + .5) * tau / 8
    k.pipe((49 * cos(a), 49 * sin(a), 822), (49 * cos(a), 49 * sin(a), 904), 3.5, dark)
k.lathe(0, 0, [(904, 62), (914, 62), (968, 14), (1000, 3)], [iron, brick, iron], 14)
for j, a in enumerate((-2.0, -1.2, -.5)):
    z, r = 210 + j * 170, 98 - j * 11
    k.block((r + 1) * cos(a), (r + 1) * sin(a), z, 8, 26, 44, warm, a)
k.block(190, 60, 60, 150, 104, 66, cream, .3)
k.panel([(118, -22, 124), (262, 24, 124), (246, 74, 164), (102, 28, 164)], brick)
k.panel([(86, 78, 124), (230, 124, 124), (246, 74, 164), (102, 28, 164)], brick)
for u in (-40, 34):
    k.block(190 + 52 * sin(.3) + u * cos(.3), 60 - 52 * cos(.3) + u * sin(.3), 82, 26, 6, 26, warm, .3)
k.finish('beacon')

# 6. Paddle steamer, 1000 long
k = Kit()
line = [(-500, 0), (-484, 62), (-420, 92), (-200, 104), (150, 104), (330, 84), (440, 44), (500, 0), (440, -44), (330, -84), (150, -104), (-200, -104), (-420, -92), (-484, -62)]
k.join([[(x * .97, y * .8, 0) for x, y in line], [(x * .99, y * .95, 34) for x, y in line], [(x, y, 40) for x, y in line], [(x, y, 78) for x, y in line]], [brick, navy, navy])
k.join([[(x * 1.004, y * 1.012, 62) for x, y in line], [(x * 1.004, y * 1.012, 68) for x, y in line]], amber, False)
for n, (x0, x1, y, z, h) in enumerate(((-410, 330, 80, 78, 52), (-370, 250, 68, 136, 48), (-60, 160, 44, 190, 40))):
    k.block((x0 + x1) / 2, 0, z, x1 - x0, y * 2, h, cream)
    k.block((x0 + x1) / 2, 0, z + h, x1 - x0 + 44, y * 2 + 36, 6, coral if n < 2 else navy)
    count = round((x1 - x0) / 36)
    for i in range(count):
        x = x0 + (i + .5) * (x1 - x0) / count
        for d in (-1, 1):
            k.panel([(x - 10, d * (y + 1.5), z + 16), (x + 10, d * (y + 1.5), z + 16), (x + 10, d * (y + 1.5), z + 38), (x - 10, d * (y + 1.5), z + 38)], warm if (i + n) % 5 else dark)
            if n < 2 and i % 2 == 0:
                k.block(x, d * (y + 16), z, 4, 4, h, 'cbbda6')
    for d in (-1, 1):
        k.panel([(x0 - 22, d * (y + 19), z + h), (x1 + 22, d * (y + 19), z + h), (x1 + 22, d * (y + 19), z + h + 5), (x0 - 22, d * (y + 19), z + h + 5)], (pink, aqua, amber)[n])
for d in (-1, 1):
    k.lathe(230, d * 34, [(190, 17), (400, 15), (400, 24), (424, 28)], [dark, coral, dark], 8)
    k.lathe(230, d * 34, [(330, 17.5), (346, 17.5)], [gold], 8)
# stern wheel in its frame
for i in range(12):
    a = i * tau / 12
    b = a + tau / 12
    for y in (-66, 66):
        k.panel([(-520 + 84 * cos(a), y, 74 + 84 * sin(a)), (-520 + 84 * cos(b), y, 74 + 84 * sin(b)), (-520 + 74 * cos(b), y, 74 + 74 * sin(b)), (-520 + 74 * cos(a), y, 74 + 74 * sin(a))], coral)
        k.pipe((-520, y, 74), (-520 + 78 * cos(a), y, 74 + 78 * sin(a)), 3, gold)
    k.panel([(-520 + 60 * cos(a), -66, 74 + 60 * sin(a)), (-520 + 86 * cos(a), -66, 74 + 86 * sin(a)), (-520 + 86 * cos(a), 66, 74 + 86 * sin(a)), (-520 + 60 * cos(a), 66, 74 + 60 * sin(a))], brick)
for x, z in ((420, 210), (-440, 230)):
    k.pipe((x, 0, 78), (x, 0, z + 78), 5, dark, 3)
    k.block(x, 0, z + 74, 12, 12, 12, amber)
k.finish('steamer')

# 7. Moored fishing boat
k = Kit()
line = [(-480, 130), (-160, 165), (200, 150), (400, 80), (500, 0), (400, -80), (200, -150), (-160, -165), (-480, -130)]
k.join([[(x * .9, y * .66, 0) for x, y in line], [(x, y, 120 + max(0, x) * .11) for x, y in line]], navy, False)
k.panel([(x * .97, y * .92, 98 + max(0, x) * .1) for x, y in line], plank)
k.join([[(x * 1.004, y * 1.01, 96 + max(0, x) * .11) for x, y in line], [(x * 1.006, y * 1.02, 118 + max(0, x) * .11) for x, y in line]], coral, False)
k.block(130, 0, 100, 210, 190, 150, cream)
k.block(130, 0, 250, 240, 220, 18, teal)
for d in (-1, 1):
    k.panel([(50, d * 97, 170), (212, d * 97, 170), (212, d * 97, 226), (50, d * 97, 226)], warm)
for x in (236.5, 23.5):
    k.panel([(x, -76, 170), (x, 76, 170), (x, 76, 226), (x, -76, 226)], warm)
k.pipe((-120, 0, 100), (-120, 0, 620), 13, timber, 7, 4)
k.pipe((-120, 0, 190), (-420, 0, 430), 9, timber, 6)
k.pipe((-120, 0, 600), (-420, 0, 430), 3, dark)
k.pipe((-120, 0, 600), (440, 0, 170), 3, dark)
k.block(-120, 0, 620, 30, 30, 30, amber)
for x, y in ((-330, 60), (-250, -70), (-390, -30)):
    k.block(x, y, 98, 80, 70, 54, gold)
k.finish('trawler')

# 8. Promenade stall, facing +y
k = Kit()
k.block(0, 0, 0, 900, 560, 40, plank)
k.block(0, -230, 40, 860, 40, 520, navy)
for d in (-1, 1):
    k.block(d * 410, -40, 40, 40, 380, 520, teal)
    k.block(d * 415, 235, 40, 26, 26, 440, cream)
k.block(0, 150, 40, 780, 70, 220, coral)
k.block(0, 156, 260, 830, 100, 24, cream)
k.panel([(-370, -205, 300), (370, -205, 300), (370, -205, 500), (-370, -205, 500)], warm)
for i in range(7):
    k.block(-318 + i * 106, -186, 320, 54, 22, 70 + 30 * (i % 3), (coral, aqua, gold, pink)[i % 4])
for i in range(10):
    x, c = -480 + i * 96, cream if i % 2 else coral
    k.panel([(x, -250, 640), (x + 96, -250, 640), (x + 96, 320, 480), (x, 320, 480)], c)
    k.panel([(x, 320, 480), (x + 96, 320, 480), (x + 96, 322, 420), (x, 322, 420)], c)
k.panel([(-480, 326, 408), (480, 326, 408), (480, 326, 424), (-480, 326, 424)], amber)
k.block(0, 90, 610, 620, 36, 170, dark)
k.panel([(-290, 110, 630), (290, 110, 630), (290, 110, 760), (-290, 110, 760)], pink)
k.finish('stall')

# 9. Promenade palm wound with lights
k = Kit()
spine = [Vector((70 * (t * t), 24 * sin(t * 2.4), 800 * t)) for t in (0, .2, .4, .6, .8, 1)]
for i, (a, b) in enumerate(zip(spine, spine[1:])):
    k.pipe(a, b, 40 - i * 4, '6b5147' if i % 2 else '7a5e50', 33 - i * 4, 6)
    m = a.lerp(b, .5)
    k.lathe(m.x, m.y, [(m.z - 7, 43 - i * 4), (m.z + 7, 43 - i * 4)], [(amber, pink, aqua)[i % 3]], 6)
top = spine[-1]
for i in range(9):
    a = i * tau / 9 + .2
    f, s = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0))
    long = 330 + 50 * (i % 3)
    ribs = [top + f * long * t + Vector((0, 0, (150 - 24 * (i % 2)) * sin(t * 2.5) - 150 * t * t)) for t in (0, .3, .62, 1)]
    for j, (p, q) in enumerate(zip(ribs, ribs[1:])):
        w, x = (18, 66, 56, 6)[j], (18, 66, 56, 6)[j + 1]
        sag = Vector((0, 0, -26))
        for d in (-1, 1):
            k.panel([p, q, q + s * x * d + sag * (j < 2), p + s * w * d + sag * (j > 0)], ('2f7a63', '3c8f6d', '276a5b')[(i + j) % 3])
k.finish('palm')

append(dest, library)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()), compress=True)
