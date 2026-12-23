"""Blender 5+ • Build 59 scenery: ground cover, yard and street pieces, and five more Tripo models.

Everything here is made to be used on several maps. The kit needs no source
files: its pieces share one sheet of flat colours, '*' takes the tint of each
copy and '+' is a light, exactly as in tools/build54-props.py, which this
script borrows its tools from.

blender -b --factory-startup --python-exit-code 1 --python tools/build59-props.py -- SOURCE_DIR WORK_DIR name [name ...]
The name `kit` builds the pieces below. The others are Tripo GLBs.
Then: python3 tools/build54-pack.py WORK_DIR dist/yard-models.js LCRYardModels shrub log rowboat forklift trike
"""
import importlib.util
import math
import sys
from pathlib import Path

import numpy as np

cut = sys.argv.index('--') + 1
names = sys.argv[cut + 2:]
sys.argv = sys.argv[:cut + 2]
spec = importlib.util.spec_from_file_location('build54', Path(__file__).with_name('build54-props.py'))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
Piece, save, work = base.Piece, base.save, base.work
WOOD, PALE, IRON, STEEL, DARK, STONE = base.WOOD, base.PALE, base.IRON, base.STEEL, base.DARK, base.STONE

base.MODELS.update({
    'shrub': dict(size=44, faces=(2200, 900, 360), skin=384, far=192, paint=(.14, .50), soft=.72, seal=.026, mute=(.50, .84, .33)),
    'log': dict(size=70, faces=(2200, 900, 380), skin=512, far=256, solid=True, mute=(.62, .62, .17)),
    'rowboat': dict(size=78, faces=(2800, 1100, 480), skin=512, far=256, paint='pale'),
    'forklift': dict(size=54, faces=(3800, 1500, 640), skin=512, far=256, blunt=.024, turn=180),
    'trike': dict(size=96, faces=(3800, 1400, 560), skin=512, far=256, solid=True, soft=.2),
})
TAU, GOLD = math.tau, 2.39996


def blade(o, x, y, turn, high, lean, wide, color, z=0):
    """One leaf of grass, seen from both sides and lit like a soft tuft."""
    c, s = math.cos(turn), math.sin(turn)
    a, b = (x - s * wide, y + c * wide, z), (x + s * wide, y - c * wide, z)
    tip = (x + c * lean, y + s * lean, z + high)
    up = (c * .35, s * .35, .87)
    o.quad([a, b, tip], color, up)
    o.quad([b, a, tip], color, up)


def leaf(o, pts, color):
    o.quad(pts, color, (0, 0, 1))
    o.quad(pts[::-1], color, (0, 0, 1))


def spots(rng, n, r):
    """n places spread evenly over a disc, with some disorder."""
    return [(r * math.sqrt((k + .5) / n) * math.cos(k * GOLD) + rng.uniform(-2, 2), r * math.sqrt((k + .5) / n) * math.sin(k * GOLD) + rng.uniform(-2, 2)) for k in range(n)]


def ring(o, x, y, z, r, inner, high, color, n=10):
    """An open ring: outside, inside and top."""
    p = [(math.cos(i * TAU / n), math.sin(i * TAU / n)) for i in range(n + 1)]
    for (a, b), (c, d) in zip(p, p[1:]):
        o.quad([(x + a * r, y + b * r, z), (x + c * r, y + d * r, z), (x + c * r, y + d * r, z + high), (x + a * r, y + b * r, z + high)], color)
        o.quad([(x + c * inner, y + d * inner, z), (x + a * inner, y + b * inner, z), (x + a * inner, y + b * inner, z + high), (x + c * inner, y + d * inner, z + high)], DARK)
        o.quad([(x + a * r, y + b * r, z + high), (x + c * r, y + d * r, z + high), (x + c * inner, y + d * inner, z + high), (x + a * inner, y + b * inner, z + high)], color)


def tube(o, path, radii, color, side=(1, 0, 0), n=7, ends=True):
    """A round bar that may bend and swell. `side` has to lie across all of it."""
    path, side, rings = [np.array(p, float) for p in path], np.array(side, float), []
    for i, (p, r) in enumerate(zip(path, radii)):
        d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        up = np.cross(d / np.linalg.norm(d), side)
        rings.append([tuple(p + r * (math.cos(j * TAU / n) * side + math.sin(j * TAU / n) * up)) for j in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            o.quad([a[i], a[j], b[j], b[i]], color)
    if ends:
        o.quad(rings[0][::-1], color)
        o.quad(rings[-1], color)


def kit():
    made = {}
    Piece.sheet, Piece.columns = {}, 16

    def piece(name):
        made[name] = Piece()
        return made[name], np.random.default_rng(len(made) + 590)

    # ---------------------------------------------------------- ground cover
    # Drawn where cars may drive, so all of it is low, thin and soft.
    o, rng = piece('turf')
    for x, y in spots(rng, 10, 30):
        k = rng.uniform(.7, 1.25)
        for j in range(5):
            blade(o, x + rng.uniform(-1.5, 1.5), y + rng.uniform(-1.5, 1.5), j * TAU / 5 + rng.uniform(-.4, .4), 7.5 * k, 3 * k, 1.1, ('*7d9a62', '*8fae6e', '*6b8755')[j % 3])

    o, rng = piece('meadow')
    for i, (x, y) in enumerate(spots(rng, 11, 29)):
        for j in range(4):
            blade(o, x, y, j * TAU / 4 + rng.uniform(-.4, .4), rng.uniform(5, 8), 3, 1, ('6f8f5c', '5d7d50')[j % 2])
        if i % 4 != 3:
            a, b, h = x + rng.uniform(-2, 2), y + rng.uniform(-2, 2), rng.uniform(8, 11)
            o.rod((x, y, 0), (a, b, h), .25, '5d7d50')
            o.drum(a, b, h, .8, 1.4, '*f0e6f2', 2, n=6)
            o.drum(a, b, h + 1.4, .8, .5, 'e8c04a', n=5)

    o, rng = piece('fern')
    for x, y in spots(rng, 4, 20):
        k = rng.uniform(.8, 1.2)
        for j in range(8):
            t = j * TAU / 8 + rng.uniform(-.25, .25)
            c, s = math.cos(t), math.sin(t)
            f = lambda d, z, w: ((x + c * d * k - s * w, y + s * d * k + c * w, z * k), (x + c * d * k + s * w, y + s * d * k - c * w, z * k))
            (a, b), (d, e), (g, _) = f(0, .3, .5), f(6, 7, 2.2), f(13, 4.6, 0)
            col = ('*5f8a5e', '*4f7852')[j % 2]
            leaf(o, [a, b, e, d], col)
            leaf(o, [d, e, g], col)

    o, rng = piece('scrub')
    for i, (x, y) in enumerate(spots(rng, 5, 25)):
        k = rng.uniform(.7, 1.3)
        for j in range(9):
            blade(o, x, y, j * TAU / 9 + rng.uniform(-.3, .3), rng.uniform(5, 10) * k, rng.uniform(4, 7) * k, .7, ('*b89a6a', '*9c8058', '*c9ae7c')[j % 3])
        if i % 2:
            o.drum(x + 8, y - 5, 0, 2.6, 1.8, '*a88870', 1.4, n=5)

    o, rng = piece('reeds')
    for i, (x, y) in enumerate(spots(rng, 15, 20)):
        h = rng.uniform(15, 25)
        blade(o, x, y, rng.uniform(0, TAU), h * .8, 5, .9, '*7e9668')
        blade(o, x, y, rng.uniform(0, TAU), h * .6, 6, .9, '*6a8258')
        if i % 2:
            o.rod((x, y, 0), (x + 1, y, h), .3, '*7e9668')
            o.drum(x + 1, y, h - 4, .9, 4, '6b4a34', n=5)

    o, rng = piece('pebbles')
    for i, (x, y) in enumerate(spots(rng, 11, 28)):
        r = rng.uniform(1.4, 4.4)
        o.drum(x, y, 0, r, r * .62, ('*a09c96', '*8a8680', '*b4afa6')[i % 3], r * .55, n=6)

    o, rng = piece('rubble')
    for i, (x, y) in enumerate(spots(rng, 10, 26)):
        a, b = rng.uniform(3, 8), rng.uniform(3, 6)
        o.box(x, y, 0, a, b, rng.uniform(1.6, 4), ('8c5644', '*8d8781', '*77716c', '6a4034')[i % 4], taper=rng.uniform(.1, .4))
    for t in (.6, 2.9, 4.4):
        x, y = 14 * math.cos(t), 14 * math.sin(t)
        o.rod((x, y, .4), (x + 13 * math.cos(t * 3), y + 13 * math.sin(t * 3), 5), .35, '8a4c30')

    o, rng = piece('leaves')
    for i, (x, y) in enumerate(spots(rng, 30, 29)):
        t, r, z = rng.uniform(0, TAU), rng.uniform(1.5, 2.6), max(.7, 3.4 - math.hypot(x, y) * .12) + rng.uniform(0, .5)
        c, s = math.cos(t) * r, math.sin(t) * r
        o.quad([(x + c, y + s, z), (x - s * .6, y + c * .6, z + .5), (x - c, y - s, z), (x + s * .6, y - c * .6, z + .6)], ('*d0905a', '*b87444', '*e0b070')[i % 3], (0, 0, 1))

    o, rng = piece('litter')
    for i, (x, y) in enumerate(spots(rng, 12, 28)):
        t = rng.uniform(0, TAU)
        if i % 3 == 0:
            o.drum(x, y, 0, 1, 3.2, 'e6e0d4', 1.4, n=6, top='7a3c34')
        else:
            c, s, w = math.cos(t) * 2.6, math.sin(t) * 2.6, .7
            o.quad([(x + c, y + s, w), (x - s * w, y + c * w, w + .7), (x - c, y - s, w), (x + s * w, y - c * w, w)], ('d8d4c8', '*c8606a', 'b8c4cc')[i % 3], (0, 0, 1))

    o, rng = piece('weeds')
    for x, y in spots(rng, 7, 27):
        for j in range(4):
            blade(o, x, y, j * TAU / 4 + rng.uniform(-.5, .5), rng.uniform(3, 7), 3.6, .8, ('*74805a', '*8a8c62')[j % 2])
    for x, y in spots(rng, 3, 18):
        o.drum(y, x, 0, 1.6, 1, '6e6a68', .9, n=5)

    o, rng = piece('shells')
    for i, (x, y) in enumerate(spots(rng, 12, 27)):
        if i % 4 == 3:
            blade(o, x, y, i, 5, 5, 1.1, '*7c8a5c')
            blade(o, x, y, i + 2, 4, 5, 1.1, '*7c8a5c')
        else:
            o.drum(x, y, 0, rng.uniform(1, 2.2), 1.1, ('e8d8c4', 'd8b8a8', '8f8a90')[i % 3], .3, n=6)

    # ------------------------------------------------ yard and street pieces
    o, rng = piece('tires')
    for x, y, h in ((0, 0, 4), (15, 3, 2), (6, 14, 1)):
        for k in range(h):
            ring(o, x + rng.uniform(-.8, .8), y + rng.uniform(-.8, .8), k * 4.3, 7.2, 3.8, 4.1, '2c2c34' if k % 2 else '35353f')

    o, rng = piece('crates')
    for x, y, z, w in ((0, -8, 0, 14), (1, 8, 0, 13), (0, -1, 14, 12)):
        o.box(x, y, z, w, w, w, PALE, '*c49a68')
        for e in (-1, 1):
            o.box(x + e * w * .5, y, z + 1, .9, w + 1, 2, WOOD)
            o.box(x + e * w * .5, y, z + w - 3, .9, w + 1, 2, WOOD)
            o.box(x, y + e * w * .5, z + w - 3, w + 1, .9, 2, WOOD)
            o.box(x, y + e * w * .5, z + 1, w + 1, .9, 2, WOOD)

    o, rng = piece('spool')
    o.drum(0, 0, 0, 14, 1.8, WOOD, n=14, top=PALE)
    o.drum(0, 0, 1.8, 7.4, 11, '*4f7f9a', n=12)
    o.drum(0, 0, 12.8, 14, 1.8, WOOD, n=14, top=PALE)
    o.drum(0, 0, 14.6, 2.2, .5, DARK, n=8)

    o, rng = piece('pipes')
    for k, row in enumerate((3, 2, 1)):
        for i in range(row):
            x, z = (i - (row - 1) / 2) * 9.4, 4.7 + k * 8
            tube(o, [(x, -24, z), (x, 24, z)], (4.6, 4.6), '*8f8a86', n=10, ends=False)
            p, q = ([(x + r * math.cos(j * TAU / 10), z + r * math.sin(j * TAU / 10)) for j in range(11)] for r in (4.6, 3.6))
            for y, turn in ((-24, 1), (24, -1)):
                o.quad([(a, y, b) for a, b in q[:10]][::turn], DARK)
                for j in range(10):
                    o.quad([(a, y, b) for a, b in (p[j], p[j + 1], q[j + 1], q[j])][::turn], '*8f8a86')
    for y in (-17, 17):
        for x in (-15, 15):
            o.box(x, y, 0, 1.8, 2.4, 9, WOOD)

    o, rng = piece('campfire')
    for i in range(9):
        o.drum(9 * math.cos(i * TAU / 9), 9 * math.sin(i * TAU / 9), 0, 2.8, 2.8, STONE, 1.6, n=5)
    for i in range(5):
        t = i * TAU / 5
        o.rod((6 * math.cos(t), 6 * math.sin(t), .8), (.8 * math.cos(t), .8 * math.sin(t), 7), 1, WOOD)
    for i, h in enumerate((13, 10, 9, 11)):
        t = i * TAU / 4 + .4
        o.drum(2 * math.cos(t), 2 * math.sin(t), 1.5, 2.2, h, '+ff9a3a' if i % 2 else '+ffc95a', .2, n=5, lid=False)

    o, rng = piece('tent')
    for y in (-15, 15):
        o.rod((0, y, 0), (0, y, 22), .6, STEEL)
    for e in (-1, 1):
        # The lining hangs clear of the cloth: two faces in one place flicker.
        side = [(e * 14, -15, 0), (e * 14, 15, 0), (0, 15, 21), (0, -15, 21)]
        lining = [(e * 13.2, -15, 0), (e * 13.2, 15, 0), (0, 15, 19.8), (0, -15, 19.8)]
        hem = [side[0], side[3], lining[3], lining[0]]
        o.quad(side[::e], '*d9865a')
        o.quad(lining[::-e], '7a5a48')
        o.quad(hem[::e], '*d9865a')
        for y in (-1, 1):
            o.rod((e * 7, y * 15, 10.5), (e * 18, y * 19, 0), .2, PALE)
    o.quad([(14, 15, 0), (-14, 15, 0), (0, 15, 21)], '*c87448')
    o.quad([(13.5, -14, 0), (4, -14, 0), (0, -14, 20.3)][::-1], '*c87448')
    o.quad([(-4, -14, 0), (-13.5, -14, 0), (0, -14, 20.3)][::-1], '*c87448')
    o.quad([(-4, -13.6, .5), (4, -13.6, .5), (0, -13.6, 17)], '+ffd28a')

    o, rng = piece('lantern')
    o.box(0, 0, 0, 5, 5, 2, STONE)
    o.box(0, 0, 2, 2, 2, 24, WOOD)
    o.box(4, 0, 24, 9, 1.4, 1.4, WOOD)
    o.drum(7, 0, 15.6, 2.4, 6, '+ffcf7a', 2.6, n=6, lid=False)
    o.drum(7, 0, 21.6, 3.4, 2, IRON, .6, n=6)
    o.drum(7, 0, 14.6, 3, 1, IRON, n=6)

    o, rng = piece('trailsign')
    o.box(0, 0, 0, 2.6, 2.6, 34, WOOD)
    for z, turn, col in ((26, 1, PALE), (18.5, -1, '*c49a68'), (11, 1, PALE)):
        o.box(1.8, 0, z, 1.2, 18, 5.6, col)
        f = lambda x: [(x, 9 * turn, z), (x, 13 * turn, z + 2.8), (x, 9 * turn, z + 5.6)]
        o.quad(f(2.4)[::turn], col)
        o.quad(f(1.2)[::-turn], col)
        for (a, b), (c, d) in zip(zip(f(2.4), f(1.2)), zip(f(2.4)[1:], f(1.2)[1:])):
            o.quad([a, b, d, c][::turn], col)
        o.box(2.5, -1, z + 2.2, .3, 11, 1.2, WOOD)

    o, rng = piece('flamingo')
    for x, y, t in ((0, -7, 1), (4, 6, -1)):
        for e in (-1, 1):
            o.rod((x + e, y, 0), (x + e * .7, y, 8), .28, STEEL)
        # Tail, body, a neck like an S, and the head; then the beak.
        bird = ((-7, 9.4, .4), (-4.6, 9.4, 1.8), (-1.2, 9.2, 2.9), (1.8, 9.5, 2.6), (3.9, 10.4, 1.6), (5.3, 11.8, 1), (5.7, 13.4, .8), (4.9, 14.9, .75), (4.8, 16.3, .75), (5.8, 17.2, .95), (7.1, 17.1, 1.1), (8.2, 16.6, .7))
        tube(o, [(x, y + d * t, z) for d, z, _ in bird], [r for *_, r in bird], '*f27aa0', side=(t, 0, 0))
        tube(o, [(x, y + d * t, z) for d, z in ((8.1, 16.6), (9.5, 15.9), (10.3, 14.9))], (.62, .5, .2), DARK, side=(t, 0, 0))

    o, rng = piece('swing')
    for y in (-24, 24):
        for x in (-11, 11):
            o.rod((x, y * 1.1, 0), (0, y, 36), 1.1, '*5a86b8')
    o.rod((0, -25, 36), (0, 25, 36), 1.2, '*5a86b8')
    for y, x in ((-13, 5), (0, -2), (13, 0)):
        for e in (-3.4, 3.4):
            o.rod((0, y + e, 36), (x, y + e, 9), .25, STEEL)
        o.box(x, y, 8, 4, 8.4, 1.2, 'd05848')

    o, rng = piece('hoop')
    o.box(-8, 0, 0, 13, 15, 4, '3a4a66')
    o.rod((-6, 0, 4), (-3, 0, 44), 1.4, STEEL)
    o.box(0, 0, 38, 1.2, 24, 16, 'e6e8ec')
    o.box(.7, 0, 41, .4, 9, 7, 'd4553c')
    o.box(.9, 0, 42, .4, 7, 5, 'e6e8ec')
    ring(o, 6, 0, 39.6, 5, 4.3, .9, 'e8703a', 8)
    for i in range(8):
        a, b = i * TAU / 8, (i + 1) * TAU / 8
        o.rod((6 + 4.6 * math.cos(a), 4.6 * math.sin(a), 39.6), (6 + 2.8 * math.cos(b), 2.8 * math.sin(b), 33), .2, 'dfe3ea')

    o, rng = piece('trampoline')
    ring(o, 0, 0, 9, 18, 15, 1.6, '*4a86c8', 14)
    o.quad([(15 * math.cos(i * TAU / 14), 15 * math.sin(i * TAU / 14), 9.8) for i in range(14)], DARK)
    for i in range(6):
        t = i * TAU / 6
        o.rod((17 * math.cos(t), 17 * math.sin(t), 0), (17 * math.cos(t), 17 * math.sin(t), 9), .7, STEEL)

    o, rng = piece('pool')
    for k, col in enumerate(('*f07a8a', 'f4efe4', '*f07a8a')):
        ring(o, 0, 0, k * 2.6, 19 - k * .5, 16, 2.6, col, 14)
    o.quad([(16.2 * math.cos(i * TAU / 14), 16.2 * math.sin(i * TAU / 14), 5.4) for i in range(14)], '+6fd8e8')
    ring(o, 5, 4, 5.6, 4.4, 2.2, 2, 'f2c84a', 8)

    o, rng = piece('arcade')
    o.box(0, 0, 0, 13, 13, 11, '*7a4ab8')
    o.box(2.4, 0, 11, 11, 13, 2, DARK)
    o.box(-2.4, 0, 13, 8, 13, 13, '*7a4ab8')
    o.box(1.8, 0, 14.4, .5, 10.6, 9, '+7af0ff')
    o.box(0, 0, 26, 13, 13, 4.6, '*7a4ab8')
    o.box(6.6, 0, 26.8, .4, 11.6, 3.2, '+ff7ac8')
    o.drum(5, -3, 13, .5, 2.4, 'e04848', 1, n=6)
    for y in (1, 3.4):
        o.drum(5, y, 13, .7, .6, 'f0c040', n=6)
    o.box(6.6, 0, 3, .3, 7, 5, DARK)

    o, rng = piece('vending')
    o.box(0, 0, 0, 13, 17, 31, '*c8443c', DARK)
    o.box(6.6, -2.4, 11, .4, 10, 17, '+cdeeff')
    for k in range(4):
        for i in range(4):
            o.box(6.9, -6 + 2.4 * i, 12.4 + 4 * k, .3, 1.5, 2.6, ('d8483c', '3f86c8', 'e8b83c', '4aa060')[(i + k) % 4])
    o.box(6.6, 5.6, 12, .4, 3, 12, IRON)
    o.box(6.9, 5.6, 19, .3, 2, 2, '+8affa8')
    o.box(6.6, -2.4, 4, .4, 10, 4, DARK)

    o, rng = piece('sandwich')  # a folding pavement sign
    for e in (-1, 1):
        s = [(e * 5, -7, 0), (e * 5, 7, 0), (0, 7, 21), (0, -7, 21)]
        o.quad(s if e > 0 else s[::-1], IRON)
        s = [(e * 4.5, -7, 0), (e * 4.5, 7, 0), (0, 7, 19), (0, -7, 19)]
        o.quad(s[::-e], IRON)
        at = lambda z, off: e * (5 - 5 * z / 21 + off)
        s = [(at(3, .25), -5.4, 3), (at(3, .25), 5.4, 3), (at(18, .25), 5.4, 18), (at(18, .25), -5.4, 18)]
        o.quad(s if e > 0 else s[::-1], '*f0d070')
        for k, w in ((13, 7), (9.6, 5), (6.4, 6.4)):
            t = [(at(k, .45), -w / 2, k), (at(k, .45), w / 2, k), (at(k + 1.4, .45), w / 2, k + 1.4), (at(k + 1.4, .45), -w / 2, k + 1.4)]
            o.quad(t if e > 0 else t[::-1], DARK)

    o, rng = piece('palmpot')
    o.drum(0, 0, 0, 7, 10, '*c8785a', 9, n=10, top='4a3428')
    p = [(0, 0, 9), (1, 0, 20), (3, .5, 31)]
    for a, b in zip(p, p[1:]):
        o.rod(a, b, 1.5, '8a6a48')
    for j in range(9):
        t = j * TAU / 9 + .2
        c, s, h = math.cos(t), math.sin(t), 4 + 3 * (j % 2)
        f = lambda d, z, w: ((3 + c * d - s * w, .5 + s * d + c * w, 31 + z), (3 + c * d + s * w, .5 + s * d - c * w, 31 + z))
        (a, b), (d, e), (g, _) = f(0, 0, .6), f(9, h, 2.8), f(19, h - 9, 0)
        leaf(o, [a, b, e, d], ('4f8a5a', '5f9a62')[j % 2])
        leaf(o, [d, e, g], ('4f8a5a', '5f9a62')[j % 2])

    o, rng = piece('buoy')
    o.drum(0, 0, 0, 9, 4, '*d84a3c', 11, n=10)
    o.drum(0, 0, 4, 11, 4, '*d84a3c', 8, n=10)
    for i in range(4):
        t = i * TAU / 4
        o.rod((6 * math.cos(t), 6 * math.sin(t), 8), (2 * math.cos(t), 2 * math.sin(t), 26), .7, STEEL)
    o.drum(0, 0, 16, 4.4, 1.2, 'f1e6cd', n=8)
    o.drum(0, 0, 26, 2.4, 1, DARK, n=8)
    o.drum(0, 0, 27, 1.8, 3.4, '+ff7a5a', 1.4, n=8)

    o, rng = piece('lifering')
    o.box(0, 0, 0, 2.2, 2.2, 27, 'e8e2d4')
    o.box(1.4, 0, 12, 1, 15, 15, '3f6f9c')
    n = 12
    for i in range(n):
        a, b = i * TAU / n, (i + 1) * TAU / n
        col = 'e8553c' if i % 3 == 0 else 'f6f0e4'
        f = lambda t, r, x: (x, r * math.cos(t), 19.5 + r * math.sin(t))
        o.quad([f(a, 3.6, 3.6), f(a, 6.6, 3.6), f(b, 6.6, 3.6), f(b, 3.6, 3.6)], col)
        o.quad([f(a, 6.6, 3.6), f(a, 6.6, 2), f(b, 6.6, 2), f(b, 6.6, 3.6)], col)

    o, rng = piece('nest')  # dinosaur eggs
    for i in range(16):
        t = i * TAU / 16
        o.rod((12 * math.cos(t), 12 * math.sin(t), .8 + i % 3), (12 * math.cos(t + .9), 12 * math.sin(t + .9), 1.6 + i % 2), 1.1, ('8a6a44', 'a5835a')[i % 2])
    for x, y, h in ((0, -5, 11), (4, 4, 13), (-6, 3, 10)):
        o.drum(x, y, .5, 2.8, h * .35, '*cfe0c0', 4.6, n=8, lid=False)
        o.drum(x, y, .5 + h * .35, 4.6, h * .35, '*cfe0c0', 3.4, n=8, lid=False)
        o.drum(x, y, .5 + h * .7, 3.4, h * .3, '*b8d0a8', .7, n=8)

    o, rng = piece('tumbleweed')
    for i in range(34):
        # A stick laid back along another one would flicker.
        if i > (i * 13 + 5) % 34 and (((i * 13 + 5) % 34) * 13 + 5) % 34 == i:
            continue
        z = 1 - 2 * (i + .5) / 34
        s = math.sqrt(1 - z * z)
        a = (7 * s * math.cos(i * GOLD), 7 * s * math.sin(i * GOLD), 7.4 + 7 * z)
        j = (i * 13 + 5) % 34
        w = 1 - 2 * (j + .5) / 34
        q = math.sqrt(1 - w * w)
        b = (6.4 * q * math.cos(j * GOLD), 6.4 * q * math.sin(j * GOLD), 7.4 + 6.4 * w)
        if math.dist(a, b) > 3:
            o.rod(a, b, .28, ('b08c58', '94724a', 'c8a470')[i % 3])

    o, rng = piece('wheel')  # an old wagon wheel against a post
    o.box(-3, 0, 0, 3, 3, 24, WOOD)
    n = 12
    f = lambda t, r, x: (x + 2.5 - .12 * (11 + r * math.sin(t)), r * math.cos(t), 11 + r * math.sin(t))
    for i in range(n):
        a, b = i * TAU / n, (i + 1) * TAU / n
        for x, turn in ((1.4, 1), (0, -1)):
            o.quad([f(a, 8.8, x), f(a, 11, x), f(b, 11, x), f(b, 8.8, x)][::turn], '7a5236')
        o.quad([f(a, 11, 1.4), f(a, 11, 0), f(b, 11, 0), f(b, 11, 1.4)], IRON)
        o.quad([f(a, 8.8, 0), f(a, 8.8, 1.4), f(b, 8.8, 1.4), f(b, 8.8, 0)], '7a5236')
        if i % 2:
            o.rod(f(a, 1, .7), f(a, 9, .7), .6, PALE)
    tube(o, [f(0, 0, -1), f(0, 0, 2.6)], (1.9, 1.6), IRON, side=(0, 1, 0), n=8)

    o, rng = piece('worklight')
    for i in range(3):
        t = i * TAU / 3
        o.rod((9 * math.cos(t), 9 * math.sin(t), 0), (0, 0, 15), .7, 'd8a83a')
    o.rod((0, 0, 14), (0, 0, 32), .8, STEEL)
    o.box(0, 0, 31, 1.4, 20, 1.4, STEEL)
    for y in (-7, 7):
        o.box(1, y, 32, 4, 9, 7, 'd8a83a')
        o.box(3.2, y, 32.8, .4, 7.6, 5.4, '+fff0c4')

    o, rng = piece('ingots')
    for k, row in enumerate((4, 3, 2)):
        for i in range(row):
            o.box((i - (row - 1) / 2) * 7, 0, 1.6 + 4.4 * k, 6, 26, 4.2, '+ff8a3a' if (i + k) % 3 == 1 else '7a6a66', taper=.14)
    for y in (-9, 9):
        o.box(0, y, 0, 29, 3, 1.6, WOOD)

    o, rng = piece('trolley')  # a runaway shopping cart
    for x, y in ((-6, -4), (-6, 4), (6, -4), (6, 4)):
        o.drum(x, y, 0, 1, 1.6, DARK, n=6)
        o.rod((x, y, 1.6), (x * .9, y, 7), .4, STEEL)
    for z, a, b in ((7, 13, 8.6), (11, 15, 10), (15, 17, 11.4)):
        for e in (-1, 1):
            o.box(0, e * b / 2, z, a, .5, .6, 'b8c0cc')
            o.box(e * a / 2, 0, z, .5, b, .6, 'b8c0cc')
    for i in range(-2, 3):
        for e in (-1, 1):
            o.rod((i * 3, e * 4.3, 7), (i * 3.6, e * 5.6, 15), .22, 'b8c0cc')
        o.box(i * 2.6, 0, 6.8, .5, 8.6, .4, 'b8c0cc')
    for y in (-5, 5):
        o.rod((-7.4, y * 1.08, 15.2), (-9, y * .9, 17), .3, 'b8c0cc')
    o.rod((-9, -5.4, 17), (-9, 5.4, 17), .75, '*e05a4a')

    # Beyond the fence, facing in: a floodlight mast and a big poster.
    o, rng = piece('mast')
    for x, y in ((-4, -4), (4, -4), (4, 4), (-4, 4)):
        o.rod((x * 1.4, y * 1.4, 0), (x * .6, y * .6, 150), 1.1, STEEL)
    for k in range(7):
        r, z = 5.6 - .45 * k, 12 + 21 * k
        o.box(0, 0, z, r * 2, r * 2, 1.2, IRON)
        o.rod((-r, -r, z), (r, -r, z + 20), .6, STEEL)
        o.rod((r, r, z), (-r, r, z + 20), .6, STEEL)
    o.box(2, 0, 150, 6, 46, 2, IRON)
    for k in range(2):
        for y in (-16, -5.4, 5.4, 16):
            o.box(5, y, 153 + 11 * k, 5, 9, 9, IRON)
            o.box(7.7, y, 154 + 11 * k, .4, 7.4, 7, '+fff2d0')

    o, rng = piece('hoarding')
    for y in (-46, 0, 46):
        o.rod((-3, y, 0), (-3, y, 124), 2, IRON)
        o.rod((-24, y, 0), (-3, y, 90), 1.3, IRON)
    o.box(0, 0, 66, 4, 132, 60, IRON)
    o.box(2.2, 0, 69, .5, 126, 54, '*d8c8a0')
    for y, a, z, b, col in ((-34, 44, 78, 36, '*f0e4c0'), (22, 66, 104, 11, '2c2a3c'), (14, 50, 92, 6, '2c2a3c'), (18, 58, 81, 6, '2c2a3c')):
        o.box(2.7, y, z, .5, a, b, col)
    o.drum(3, -34, 84, 11, .1, 'd8584a', n=5)
    o.box(4, 0, 61, 8, 134, 3, STEEL)
    for y in (-44, -15, 15, 44):
        o.box(9, y, 62, 3, 9, 3, '+ffe8b8')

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
