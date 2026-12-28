"""Blender 5+ • Build 94: everything that stands on Redeye Airport.

Three models come from Meshy: an airliner, the control tower and a fuel truck.
The rest is made here from code: the radar, the fuel tank, the lattice mast, and
the small things a car can knock about. The airliner's stripes and tail are
stored pale, so one model wears the colours of any airline.

`slim` first turns a Meshy file to face +x, stands it on the ground and thins
it, because the steps in tools/build54-props.py look at every face:

blender -b --factory-startup --python-exit-code 1 --python tools/build94-airport.py -- slim FILE.glb SOURCE_DIR NAME TURN
blender -b --factory-startup --python-exit-code 1 --python tools/build94-airport.py -- SOURCE_DIR WORK_DIR name [name ...]
The name `kit` builds the pieces below.
Then: python3 tools/build54-pack.py WORK_DIR dist/airport-models.js LCRAirportModels air-liner air-tower air-bowser
"""
import importlib.util
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

cut = sys.argv.index('--') + 1
args = sys.argv[cut:]


def slim(file, folder, name, turn, count=90000):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=file)
    o = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    o.data.transform(Matrix.Rotation(math.radians(float(turn)), 4, 'Z') @ o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix()
    p = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    lo, hi = p.min(axis=0), p.max(axis=0)
    o.data.transform(Matrix.Translation((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2])))
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    # The file splits the shape along every picture seam. Joined up again it
    # thins into clean, broad faces instead of thousands of scraps.
    m = o.modifiers.new('weld', 'WELD')
    m.merge_threshold = 2e-5
    bpy.ops.object.modifier_apply(modifier='weld')
    m = o.modifiers.new('thin', 'DECIMATE')
    m.ratio = min(1, count / len(o.data.polygons))
    bpy.ops.object.modifier_apply(modifier='thin')
    bpy.ops.export_scene.gltf(filepath=str(Path(folder) / f'{name}.glb'), export_format='GLB', export_yup=True, export_image_format='AUTO')
    print('SLIM', name, len(o.data.polygons), (hi - lo).round(3))


if args[0] == 'slim':
    slim(*args[1:5])
    sys.exit(0)

names = args[2:]
sys.argv = sys.argv[:cut + 2]
spec = importlib.util.spec_from_file_location('build54', Path(__file__).with_name('build54-props.py'))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
Piece, save, work = base.Piece, base.save, base.work
WOOD, IRON, STEEL, DARK, STONE = base.WOOD, base.IRON, base.STEEL, base.DARK, base.STONE
TAU = math.tau

# `bare` stores the painted hues as pale grey, `lamps` turns dark glass into
# lit windows: (low, high) of the whole height, darkest share, colour, inset
base.MODELS.update({
    'air-liner': dict(size=600 / 1.904, faces=(7600, 2600, 900), skin=1024, far=512, turn=0, paint=(-.02, .13), bare=True, solid=True, soft=1e-4, seal=.006,
                      lamps=[((.405, .47), .52, (1, .84, .52), .115)]),
    'air-tower': dict(size=760 / 1.904, faces=(6400, 2200, 900), skin=1024, far=512, turn=0, solid=True, seal=.006,
                      lamps=[((.80, .905), .46, (.55, .95, .86), 1), ((.05, .66), .40, (1, .78, .46), 1)]),
    'air-bowser': dict(size=116 / 1.904, faces=(5200, 1900, 760), skin=768, far=320, turn=0, solid=True, glow=((.05, .16), .6, .75, (.86, 1.0))),
})


def ring(o, x, y, z, r, high, color, n=12, wide=.5):
    """A hoop of square bar."""
    p = [(x + r * math.cos(i * TAU / n), y + r * math.sin(i * TAU / n), z) for i in range(n)]
    for i in range(n):
        o.rod(p[i], p[(i + 1) % n], wide, color)


def kit():
    made = {}
    Piece.sheet, Piece.columns = {}, 16

    def piece(name):
        made[name] = o = Piece()
        return o

    YELLOW, ORANGE, RED, WHITE, GLASS = 'e8b52e', 'd9692c', 'b23a30', 'e2ddd0', '2a3f4d'

    # ------------------------------------------------- landmarks, in game units
    # Terminal radar: a hooped dish on a tower with a stair and a red lamp.
    o = piece('air-radar')
    for x, y in ((-34, -34), (34, -34), (34, 34), (-34, 34)):
        o.box(x, y, 0, 16, 16, 4, STONE)
        o.rod((x, y, 4), (x * .62, y * .62, 190), 2.6, ORANGE)
    for k in range(5):
        z0, z1 = 6 + 36 * k, 42 + 36 * k
        f = lambda z: 34 * (1 - .38 * z / 190)
        for i in range(4):
            c, s = [(-1, -1), (1, -1), (1, 1), (-1, 1)][i], [(1, -1), (1, 1), (-1, 1), (-1, -1)][i]
            col = WHITE if k % 2 else ORANGE
            o.rod((c[0] * f(z0), c[1] * f(z0), z0), (s[0] * f(z1), s[1] * f(z1), z1), 1.1, col)
            o.rod((c[0] * f(z1), c[1] * f(z1), z1), (s[0] * f(z1), s[1] * f(z1), z1), 1.3, col)
    o.box(0, 0, 190, 66, 66, 5, IRON)
    for i in range(4):
        for t in (-31, 0, 31):
            x, y = (t, 31) if i == 0 else (t, -31) if i == 1 else (31, t) if i == 2 else (-31, t)
            o.rod((x, y, 195), (x, y, 208), .7, YELLOW)
    for z in (202, 208):
        for a, b in (((-31, -31), (31, -31)), ((31, -31), (31, 31)), ((31, 31), (-31, 31)), ((-31, 31), (-31, -31))):
            o.rod((*a, z), (*b, z), .8, YELLOW)
    o.drum(0, 0, 195, 15, 16, STEEL, 12, n=12)
    o.drum(0, 0, 211, 9, 12, DARK, 9, n=10)
    o.box(-10, 0, 216, 24, 20, 18, STEEL)
    # the dish itself: a curved grille, wide and shallow
    cols, rows = 14, 6
    at = lambda i, j: (34 - 30 * math.cos((i / cols - .5) * 1.5) + 10 * ((j / rows - .42) ** 2) * 2.2, 74 * math.sin((i / cols - .5) * 1.9), 212 + 60 * j / rows + 5 * math.sin(i / cols * math.pi))
    for i in range(cols):
        for j in range(rows):
            a, b, c, d = at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)
            col = RED if j in (0, rows - 1) else 'cf5b43'
            o.quad([a, b, c, d], col)
            o.quad([d, c, b, a], '8c3a30')
    for j in (1, 4):
        o.rod((-4, 0, 226), at(cols // 2, j), 1.6, STEEL)
    for i in (2, cols - 2):
        o.rod((-6, 0, 224), at(i, 2), 1.3, STEEL)
    o.rod((10, 0, 218), (44, 0, 232), 1.4, STEEL)
    o.box(46, 0, 228, 8, 14, 9, IRON)
    o.box(0, 0, 279, 5, 5, 4, IRON)
    o.drum(0, 0, 283, 2.6, 5, '+ff4a35', 1.6, n=8)
    for k in range(12):
        o.box(-37, -8 + 1.3 * k, 6 + 15.5 * k, 12, 5, 1.4, STEEL)
    o.rod((-43, -10, 4), (-43, 7, 192), .8, YELLOW)

    # Fuel tank with a stair wound round it, a rail on the roof and a stripe.
    o = piece('air-fueltank')
    o.drum(0, 0, 0, 88, 5, STONE, n=28)
    o.drum(0, 0, 5, 80, 34, 'd8d3c6', n=28, lid=False)
    o.drum(0, 0, 39, 80.6, 14, ORANGE, n=28, lid=False)
    o.drum(0, 0, 53, 80, 47, 'd8d3c6', n=28, lid=False)
    o.drum(0, 0, 100, 82, 4, 'b9b4a8', n=28, lid=False)
    o.drum(0, 0, 104, 82, 9, 'c9c4b8', 6, n=28, top='b9b4a8')
    ring(o, 0, 0, 116, 79, 1, YELLOW, 24, .8)
    for i in range(24):
        a = i * TAU / 24
        o.rod((79 * math.cos(a), 79 * math.sin(a), 104), (79 * math.cos(a), 79 * math.sin(a), 116), .6, YELLOW)
    for i in range(26):
        a, z = -.5 + i * .085, 6 + i * 3.8
        c, s = math.cos(a), math.sin(a)
        pts = [(80.5 * math.cos(a - .05), 80.5 * math.sin(a - .05), z), (92 * math.cos(a - .05), 92 * math.sin(a - .05), z), (92 * math.cos(a + .05), 92 * math.sin(a + .05), z), (80.5 * math.cos(a + .05), 80.5 * math.sin(a + .05), z)]
        o.quad(pts, STEEL)
        o.quad(pts[::-1], IRON)
        if i % 3 == 0:
            o.rod((91.5 * c, 91.5 * s, z), (91.5 * c, 91.5 * s, z + 12), .5, YELLOW)
        if i % 3 == 0 and i < 24:
            b = a + .255
            o.rod((91.5 * c, 91.5 * s, z + 12), (91.5 * math.cos(b), 91.5 * math.sin(b), z + 12 + 11.4), .6, YELLOW)
    for i in range(3):
        o.rod((-60 - 6 * i, -60 + 14 * i, 12), (-98, -60 + 14 * i, 12), 3, RED)
        o.drum(-90, -60 + 14 * i, 12, 4.4, 5, YELLOW, n=8)
    o.drum(0, 0, 113, 3, 6, IRON, n=8)
    o.drum(0, 0, 119, 2.4, 4, '+ff4a35', 1.4, n=8)

    # The lattice mast that a shot winch drops across the road.
    o = piece('air-mast')
    for x, y in ((-20, -20), (20, -20), (20, 20), (-20, 20)):
        o.box(x, y, 0, 12, 12, 5, STONE)
        o.rod((x, y, 4), (x * .3, y * .3, 440), 2, STEEL)
    for k in range(11):
        z0, z1 = 6 + 39 * k, 45 + 39 * k
        f = lambda z: 20 * (1 - .7 * z / 440)
        col = RED if k % 4 < 2 else WHITE
        q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        for i in range(4):
            c, s = q[i], q[(i + 1) % 4]
            o.rod((c[0] * f(z0), c[1] * f(z0), z0), (s[0] * f(z1), s[1] * f(z1), z1), 1, col)
            o.rod((c[0] * f(z1), c[1] * f(z1), z1), (s[0] * f(z1), s[1] * f(z1), z1), 1.2, col)
    for z, r, t in ((250, 15, 0), (330, 13, 2), (400, 10, 4)):
        x, y = 13 * math.cos(t), 13 * math.sin(t)
        o.rod((0, 0, z), (x, y, z), 1.4, IRON)
        o.drum(x, y, z - 9, r * .72, 18, 'cfd3da', r * .72, n=12)
    o.rod((0, 0, 440), (0, 0, 474), 1.2, WHITE)
    o.drum(0, 0, 474, 2.6, 5, '+ff4a35', 1.6, n=8)
    for z in (160, 320):
        for i in (-1, 1):
            o.drum(i * 20 * (1 - .7 * z / 440), 0, z, 2, 3.4, '+ff4a35', n=6)

    # ------------------------------------------------ things a car can send flying
    def wheels(o, xs, y, r=3, wide=2.4):
        for x in xs:
            for d in (-1, 1):
                n = 10
                for i in range(n):
                    a, b = i * TAU / n, (i + 1) * TAU / n
                    p = lambda t, e: (x + r * math.cos(t), d * (y + e), r + r * math.sin(t))
                    quad = [p(a, 0), p(b, 0), p(b, wide), p(a, wide)]
                    o.quad(quad if d < 0 else quad[::-1], DARK)
                    hub = [(x, d * (y + wide), r), p(a, wide), p(b, wide)]
                    o.quad(hub[::-1] if d < 0 else hub, '4a4c55' if i % 2 else '3b3d46')

    BAGS = ['8a4a3a', '3f5f7c', 'b58a4a', '4a6a4e', '6d4a6c', '35363f', 'a3423a', 'c9b28a']

    def case(o, x, y, z, a, b, c, color):
        o.box(x, y, z, a, b, c, color)
        o.box(x, y, z + c * .42, a + .3, b + .3, c * .16, DARK)
        o.box(x, y, z + c, a * .3, 1, 1, DARK)

    o = piece('air-cart')   # a baggage trailer with a curtain on one side
    wheels(o, (-10, 10), 6.6)
    o.box(0, 0, 4.6, 32, 17, 1.8, STEEL)
    o.rod((16, 0, 5), (25, 0, 4), .7, DARK)
    for x in (-15.2, 15.2):
        for y in (-7.6, 7.6):
            o.rod((x, y, 6), (x, y, 25), .7, YELLOW)
    o.box(0, 0, 25, 33, 18, 1.4, '*c9552e')
    o.box(-15.4, 0, 6.4, .6, 15, 18, 'b9b4a8')
    o.box(15.4, 0, 6.4, .6, 15, 18, 'b9b4a8')
    k = 0
    for x in (-10, -3, 4, 11):
        for y in (-4, 4):
            z = 6.4
            for t in range(2 if (k * 7) % 3 else 1):
                h = 5 + (k * 5) % 3
                case(o, x, y, z, 6, 7, h, BAGS[(k + t * 3) % len(BAGS)])
                z += h + .8
            k += 1

    o = piece('air-cases')  # luggage somebody will miss
    for i, (x, y, z, a, b, c) in enumerate(((-8, -5, 0, 11, 7, 8), (4, -7, 0, 9, 6, 11), (-2, 5, 0, 13, 6, 9), (9, 5, 0, 7, 9, 6), (-7, -4, 8.8, 9, 6, 6), (-1, 5, 9.8, 9, 5, 5), (13, -4, 0, 5, 7, 9))):
        case(o, x, y, z, a, b, c, BAGS[i])

    o = piece('air-uld')    # a cargo container shaped to the inside of a hold
    s = [(-13, 0), (9, 0), (15, 8), (15, 25), (-13, 25)]
    for d in (-1, 1):
        f = [(x * 1.0, d * 12, z + 1.6) for x, z in s]
        o.quad(f if d < 0 else f[::-1], '*c3c8d0')
    for (a, b), (c, d) in zip(s, s[1:] + s[:1]):
        o.quad([(a, 12, b + 1.6), (c, 12, d + 1.6), (c, -12, d + 1.6), (a, -12, b + 1.6)][::-1], '*c3c8d0')
    o.box(-1, 0, 0, 25, 25, 1.6, IRON)
    for x in (-12, -4, 4, 12):
        for d in (-1, 1):
            o.box(x, d * 12.2, 9 if x > 8 else 2, 1, .5, 17 if x > 8 else 24, '*9aa0ac')
    o.box(-13.3, 0, 3, .5, 19, 21, '*9aa0ac')
    for z in (9, 17):
        o.box(-13.8, 0, z, .5, 20, 1, DARK)
    o.box(0, 12.6, 12, 10, .3, 6, ORANGE)
    o.box(0, -12.6, 12, 10, .3, 6, ORANGE)

    o = piece('air-tug')    # a baggage tractor
    wheels(o, (-10, 11), 7.2, 4, 3)
    o.box(0, 0, 4, 34, 15, 6, YELLOW)
    o.box(10, 0, 10, 13, 14, 5, YELLOW, taper=.08)
    o.box(-9, 0, 10, 14, 15, 3, YELLOW)
    o.box(-9, 0, 13, 7, 12, 2, DARK)
    o.box(-13, 0, 14, 2, 12, 8, DARK)
    o.box(2, 0, 14, 1.4, 11, 4, IRON)
    o.rod((1, 0, 17), (-3, 0, 20), .5, DARK)
    ring(o, -3.4, 0, 20, 2.6, 1, DARK, 8, .4)
    for x, y in ((-15, -6.6), (-15, 6.6), (2.6, -6.6), (2.6, 6.6)):
        o.rod((x, y, 12), (x, y, 31), .6, IRON)
    o.box(-6.2, 0, 31, 21, 16, 1.2, WHITE)
    o.drum(-6, 0, 32.2, 1.5, 3, '+ffae34', 1, n=8)
    for y in (-5, 5):
        o.box(16.8, y, 11, .6, 3, 2.4, '+fff0c4')
        o.box(-17.2, y, 7, .6, 3, 1.8, '+ff4a35')
    o.box(17.4, 0, 4, 1.6, 15, 3, DARK)

    o = piece('air-stairs')  # passenger steps on wheels, left where they stood
    wheels(o, (-19, 17), 8, 3.4)
    o.box(-1, 0, 4, 46, 15, 2.4, STEEL)
    for i in range(11):
        o.box(-20 + i * 3.7, 0, 6 + i * 3.4, 3.9, 14, 1.4, 'a8adb8')
    o.box(24, 0, 42, 14, 16, 1.6, 'a8adb8')
    for y in (-7.4, 7.4):
        o.rod((-22, y, 6), (19, y, 43.6), 1.2, '*e2ddd0')
        o.rod((-22, y, 18), (18, y, 55), .7, YELLOW)
        o.rod((18, y, 55), (31, y, 55), .7, YELLOW)
        for t in (0, .33, .66, 1):
            o.rod((-22 + 40 * t, y, 6 + 37 * t), (-22 + 40 * t, y, 18 + 37 * t), .5, YELLOW)
        o.rod((31, y, 43), (31, y, 55), .5, YELLOW)
        o.rod((14, y, 6), (22, y, 42), 1, STEEL)
        o.rod((22, y, 6), (14, y, 36), 1, STEEL)

    # Lights along the taxiways: blue at the edge, white down the runway.
    for name, color in (('air-blue', '+4f7dff'), ('air-white', '+fff0cc')):
        o = piece(name)
        o.drum(0, 0, 0, 2.6, .7, DARK, n=8)
        o.drum(0, 0, .7, .8, 2.6, YELLOW, n=6)
        o.drum(0, 0, 3.3, 1.5, 2.4, color, 1, n=8)

    # A lit taxi sign: a yellow panel with a black arrow and a letter bar.
    o = piece('air-board')
    for y in (-10, 0, 10):
        o.box(0, y, 0, 3, 1.6, 3.4, DARK)
    o.box(0, 0, 3.4, 4.4, 29, 12.4, DARK)
    for d in (-1, 1):
        o.box(d * 2.4, 4.4, 4.4, .5, 18.6, 10.4, '+f2bb2c')
        o.box(d * 2.4, -9.6, 4.4, .5, 8.6, 10.4, '211d18')
        for y, z, a, b in ((-11.6, 5.8, 1.3, 7.4), (-7.6, 5.8, 1.3, 7.4), (-9.6, 11.9, 5.3, 1.3), (-9.6, 8.8, 5.3, 1.2)):
            o.box(d * 2.8, y, z, .4, a, b, '+f2bb2c')
        o.box(d * 2.8, 3, 9, .4, 11, 1.7, '211d18')
        x = d * 3
        head = [(x, 8.4, 13), (x, 12.4, 9.8), (x, 8.4, 6.6)]
        o.quad(head if d < 0 else head[::-1], '211d18')

    o = piece('air-sock')   # windsock
    o.drum(0, 0, 0, 4.4, 2, STONE, n=8)
    o.rod((0, 0, 2), (0, 0, 62), .9, WHITE)
    ring(o, 0, 0, 60, 4.6, 1, STEEL, 10, .4)
    n = 10
    for k in range(5):
        r0, r1 = 5 - .7 * k, 5 - .7 * (k + 1)
        x0, x1, z0, z1 = 4 + 7.6 * k, 4 + 7.6 * (k + 1), 60 - .5 * k * k, 60 - .5 * (k + 1) ** 2
        col = 'e8622c' if k % 2 == 0 else 'f0e8d8'
        for i in range(n):
            a, b = i * TAU / n, (i + 1) * TAU / n
            q = [(x0, r0 * math.cos(a), z0 + r0 * math.sin(a)), (x0, r0 * math.cos(b), z0 + r0 * math.sin(b)), (x1, r1 * math.cos(b), z1 + r1 * math.sin(b)), (x1, r1 * math.cos(a), z1 + r1 * math.sin(a))]
            o.quad(q[::-1], col)
            o.quad(q, 'a8481f' if k % 2 == 0 else 'b9b2a4')
    o.drum(0, 0, 62, 1.3, 2.6, '+ff4a35', .8, n=6)

    for name, o in made.items():
        save(name, [o.level()], np.zeros((1, 1, 4), np.uint8))
    cell = np.zeros((128, 256, 4), np.uint8)
    assert len(Piece.sheet) <= 128, 'too many colours for one sheet'
    for color, i in Piece.sheet.items():
        code, alpha = color[-6:], 128 if color[0] == '+' else 255 if color[0] == '*' else 191
        cell[i // 16 * 16:i // 16 * 16 + 16, i % 16 * 16:i % 16 * 16 + 16] = [int(code[j:j + 2], 16) for j in (0, 2, 4)] + [alpha]
    np.savez_compressed(work / 'kit.npz', color=cell, names=np.array(list(made)))
    print('BUILT kit', len(made), 'pieces', len(Piece.sheet), 'colours')


for name in names:
    kit() if name == 'kit' else base.build(name)
