"""Blender 5+ • Turn the Tripo cars into game models (six from Build 37, two from Build 53).

Each GLB is squared up, mirrored from its better side, given clean lamps, new
wheels and any missing parts, then thinned out. The fine detail of the original
is baked into a colour picture, a normal map and a mask (paint, lamps, glass).

blender -b --factory-startup --python-exit-code 1 --python tools/build37-cars.py -- SOURCE_DIR WORK_DIR car [car ...]
Then: python3 tools/build37-pack.py WORK_DIR dist
"""
import colorsys
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
source, work = Path(argv[0]), Path(argv[1])
work.mkdir(parents=True, exist_ok=True)
SIZE = 1024
RED, AMBER, WARM = 'ff1c2e', 'ff9a2e', 'fff0cf'
DARK, STEEL, CHROME, GLASS = '17171d', '4b4c57', 'c9c9d2', '10151f'
PAINT = 'ff00ff'  # marks a patch that takes the car's own colour

# Source space: 1 unit long, +x forward, z = 0 on the road.
# turn: degrees that bring the front to +x      keep: the side that is mirrored
# scale: game units per source unit             wheel: rear x, front x, height, radius, inner y, outer y
# bend: source x to game x, to shorten a long middle without squashing the wheels
# span: how far a hue may stray from the paint colour and still be repainted
# flank: rebuild the panel between the front door and the wheel arch, see flank()
# mend: (x, y, z) ranges to repaint in the car's own colour, where an original part was taken away
# level: the same ranges with the direction the smoothed surface faces
# chin: how far out the floor is cut away, for bumpers that curl under
# belly: front end of the dark floor, for a nose that is open underneath
# faces: how many triangles the generated body keeps, when added parts need the room
# plate, tail, head: height of the number plate, then |y| and height of the lamps
CARS = {
    'tapedeck': dict(turn=-90, keep=1, scale=(66, 68, 73), shift=1, wheel=(-.300, .329, .087, .0885, .140, .262), radius=6.5, style='twin', paint='e01818', flank='dd060a', plate=.192, tail=(.13, .19), head=(.15, .178)),
    'repotruck': dict(turn=90, keep=1, scale=(78, 84, 70), shift=0, wheel=(-.247, .283, .101, .106, .130, .240), radius=7.8, style='steel', paint='ee7a1a', plate=.222, tail=(.14, .22), head=(.14, .26)),
    'freesample': dict(turn=90, keep=-1, scale=(70, 70, 64), shift=0, wheel=(-.276, .300, .109, .1085, .155, .251), radius=7.35, style='cap', paint='1f7fd6', mend=[((-.5, -.41), (.2405, .30), (.262, .334))], level=[(((.286, .341), (0, .113), (.39, .43)), (.2, 0, .975))], plate=.285, tail=(.218, .28), head=(.155, .30)),
    'switchback': dict(turn=90, keep=-1, scale=(58, 72, 70), shift=0, wheel=(-.293, .319, .080, .084, .135, .232), radius=6.0, style='mesh', paint='1d9a26', mend=[((-.224, -.046), (0, .150), (.3475, .3615))], chin=.40, floor=2.25, plate=.150, tail=(.10, .198), head=(.12, .195)),
    'flatliner': dict(turn=90, keep=-1, scale=(96, 130, 118), shift=0, bend=((-.5, -.24, .31, .5), (-40, -15, 21.8, 40)), floor=2.55, wheel=(-.317, .382, .054, .062, .062, .110), radius=6.3, style='wire', paint='8030b8', plate=.102, tail=(.10, .14), head=(.085, .11)),
    'ironclad': dict(turn=90, keep=-1, scale=(88, 122, 170), shift=0, bend=((-.5, -.24, .24, .385, .5), (-40, -17, 13, 33, 47)), floor=1.3, wheel=(-.304, .312, .058, .058, .131, .187), radius=9.4, style='heavy', paint='dc4a1c', span=(.024, .010), plate=.073, tail=(.09, .072), head=(.075, .085)),
    'undertow': dict(turn=90, keep=1, scale=(76, 82, 65), shift=0, wheel=(-.231, .310, .093, .0905, .137, .222), radius=6.6, style='slot', paint='189880', plate=.132, tail=(.195, .25), head=(.165, .207)),
    'hotwire': dict(turn=90, keep=1, scale=(76, 78, 66), shift=0, wheel=(-.2945, .375, .097, .093, .150, .232), radius=6.7, style='moon', paint='f03000', mend=[((-.145, -.025), (.15, .2035), (.106, .170))], belly=.19, faces=6900, plate=.165, tail=(.19, .195), head=(.108, .235)),
    # Studio imports include the complete textured body and asymmetric trim.  Keep both
    # sides, orient -Y to +X and lift the source tire contact to the road first.
    'lastfare': dict(studio=True, turn=90, keep=1, lift=.198486, scale=(67, 92, 70), shift=0, wheel=(-.255, .326, .079, .079, .124, .188), radius=6.08, style='steel', paint='e0a52d', span=(.105, .034), belt=.20, plate=.162, tail=(.100, .168), head=(.142, .173)),
    'tilt': dict(studio=True, turn=90, keep=1, lift=.150146, scale=(72, 80, 68), shift=0, wheel=(-.329, .240, .092, .092, .136, .212), radius=6.08, style='mesh', paint='e43e9a', span=(.115, .038), belt=.17, plate=.129, tail=(.118, .186), head=(.130, .180)),
    # The source tyres top out at .19. Cutting for the old oversized wheels
    # also deleted the painted fenders around the lamps.
    'detention': dict(studio=True, turn=90, keep=1, lift=.261475, scale=(78, 81, 63), shift=0, wheel=(-.267, .339, .095, .096, .145, .23), radius=6.35, style='heavy', paint='e3a631', span=(.115, .038), belt=.30, plate=.185, tail=(.1665, .260), head=(.165, .202)),
}


def linear(hexa):
    return [(((int(hexa[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(hexa[i:i + 2], 16) > 10 else int(hexa[i:i + 2], 16) / 255 / 12.92) for i in (0, 2, 4)]


def flat(hexa):
    name = 'flat-' + hexa
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = linear(hexa) + [1]
    return m


class Parts:
    """Small hard-edged parts placed on the car, always in left/right pairs."""

    def __init__(self, mesh):
        self.tree = BVHTree.FromPolygons([v.co[:] for v in mesh.vertices], [tuple(p.vertices) for p in mesh.polygons])
        self.made = []
        self.plate = None

    def surface(self, y, z, d):
        hit = self.tree.ray_cast(Vector((-2 * d, y, z)), Vector((d, 0, 0)))[0]
        return hit.x if hit else None

    def box(self, lo, hi, hexa, bevel=.0025, tilt=0, pair=True):
        for side in ((1, -1) if pair else (1,)):
            bpy.ops.mesh.primitive_cube_add(size=1)
            o = bpy.context.object
            size = [b - a for a, b in zip(lo, hi)]
            mid = [(a + b) / 2 for a, b in zip(lo, hi)]
            o.data.transform(Matrix.Diagonal(size + [1]))
            if bevel:
                m = o.modifiers.new('b', 'BEVEL')
                m.width = min(bevel, min(size) * .35)
                m.segments = 1
                bpy.ops.object.modifier_apply(modifier='b')
            o.data.transform(Matrix.Translation((mid[0], mid[1] * side, mid[2])) @ Matrix.Rotation(tilt, 4, 'Y'))
            o.data.materials.append(flat(hexa))
            self.made.append(o)

    def tube(self, a, b, r, hexa, n=14, r2=None, pair=True):
        a, b = Vector(a), Vector(b)
        for side in ((1, -1) if pair else (1,)):
            u, v = Vector((a.x, a.y * side, a.z)), Vector((b.x, b.y * side, b.z))
            bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=(v - u).length)
            o = bpy.context.object
            o.data.transform(Matrix.Translation((u + v) / 2) @ (v - u).to_track_quat('Z', 'Y').to_matrix().to_4x4())
            o.data.materials.append(flat(hexa))
            self.made.append(o)

    def sheet(self, rows, hexa, out):
        """A smooth patch through rows of points, facing the out direction."""
        n = len(rows[0])
        faces = [(i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1) for i in range(len(rows) - 1) for j in range(n - 1)]
        a, b, c = Vector(rows[0][0]), Vector(rows[1][0]), Vector(rows[1][1])
        if (b - a).cross(c - a).dot(Vector(out)) < 0:
            faces = [f[::-1] for f in faces]
        mesh = bpy.data.meshes.new('sheet')
        mesh.from_pydata([q for r in rows for q in r], [], faces)
        mesh.materials.append(flat(hexa))
        for f in mesh.polygons:
            f.use_smooth = True
        o = bpy.data.objects.new('sheet', mesh)
        bpy.context.scene.collection.objects.link(o)
        self.made.append(o)

    def on(self, d, y, z, hexa, out=.004, deep=.012, bevel=.0025, pair=True, base=None):
        """A panel set on the tail (d=1) or nose (d=-1) over a y and z range.

        base: an earlier panel to sit on, for lamps that would sink into a recess.
        """
        hits = [(self.surface(q, h, d), h) for q in (y[0], sum(y) / 2, y[1]) for h in z]
        hits = [(x, h) for x, h in hits if x is not None]
        low = [x for x, h in hits if h == z[0]]
        high = [x for x, h in hits if h == z[1]]
        x0, x1 = (min(low), min(high)) if d > 0 else (max(low), max(high))
        if base:
            (a, b), (u, v) = base
            x0, x1 = (a + (b - a) * (h - u) / (v - u) for h in z)
        tilt = math.atan2(x1 - x0, z[1] - z[0]) if abs(x1 - x0) < .05 else 0
        x = (x0 + x1) / 2
        self.box((x - out if d > 0 else x - deep, y[0], z[0]), (x + deep if d > 0 else x + out, y[1], z[1]), hexa, bevel, tilt, pair)
        self.last = ((x0, x1), z)
        return x


def drop(mesh, test):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if test(f.calc_center_median())], context='FACES')
    bm.to_mesh(mesh)
    bm.free()


def remove_tyres(mesh, wheel, hubs=False):
    """Remove separate wheels and hubs without cutting into the arches."""
    rear, front, hub, radius, inner, _ = wheel
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # GLB seams split adjacent faces. Join them before following each tyre
    # from its contact patch up to the top of the tread.
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0002)

    def on_wheel(v):
        x, y, z = v.co
        dx = min(abs(x - rear), abs(x - front))
        # Tilt's fixed hubs and axle shafts are separate from the rubber.
        return abs(y) > inner and ((z < .02 and dx < radius * .6) or (hubs and math.hypot(dx, z - hub) < radius * .6))

    queue = [v for v in bm.verts if on_wheel(v)]
    tyres = set(queue)
    while queue:
        v = queue.pop()
        for edge in v.link_edges:
            n = edge.other_vert(v)
            if n not in tyres:
                tyres.add(n)
                queue.append(n)
    contacts = {(v.co.x > 0, v.co.y > 0) for v in tyres if v.co.z < .02}
    if len(contacts) != 4 or any(v.co.z > .20 for v in tyres):
        bm.free()
        raise ValueError('Expected four wheels separate from the body')
    bmesh.ops.delete(bm, geom=list(tyres), context='VERTS')
    bm.to_mesh(mesh)
    bm.free()


def mend(name, mesh, wheel):
    """Clear away what the generated car had where the game's own parts go.

    Returns smooth patches for the gaps, as (rows of points, colour, direction).
    """
    tree = BVHTree.FromPolygons([v.co[:] for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons])
    sheets = []

    def hit(start, way):
        return tree.ray_cast(Vector(start), Vector(way))[0]

    if name == 'switchback':
        # the old wing grew out of the roof, so the roof above the windows is redrawn from just behind it to just ahead
        x0, x1, low, across = -.220, -.048, .349, np.linspace(-1, 1, 29)
        wide = [hit((x, 2, low), (0, -1, 0)).y for x in (x0, x1)]
        ends = [[low if abs(k) == 1 else hit((x, abs(k) * w, 2), (0, 0, -1)).z for k in across] for x, w in zip((x0, x1), wide)]
        drop(mesh, lambda c: x0 + .001 < c.x < x1 - .001 and c.z > .3515)
        rows = []
        for t in np.linspace(0, 1, 9):
            w = wide[0] * (1 - t) + wide[1] * t + .0005
            rows.append([(x0 + (x1 - x0) * t, k * w, a * (1 - t) + b * t + .0004) for k, a, b in zip(across, *ends)])
        sheets.append((rows, PAINT, (0, 0, 1)))
    if name == 'repotruck':
        # the old mast ran along the cab roof, so that strip is redrawn from the back lip forward
        drop(mesh, lambda c: abs(c.y) < .0325 and c.z > .5262 and c.x < .1775)
        lip = [(.0492, .5252), (.0494, .5275), (.0497, .530), (.0510, .534), (.0530, .5362), (.0562, .538), (.0620, .5387), (.07, .5389), (.12, .5375), (.179, .5350)]
        sheets.append(([[(x, y, z + .0003) for y in np.linspace(-.034, .034, 7)] for x, z in lip], PAINT, (0, 0, 1)))
    if name == 'freesample':
        # marker lamps wrapped round the corner where the tail lamps go, so press them back onto the body
        turns = np.radians(np.linspace(-4, 84, 45))

        def corner(z):
            return [math.hypot(h.x + .40, h.y - .19) for h in (hit((-.40 - math.cos(a), .19 + math.sin(a), z), (math.cos(a), -math.sin(a), 0)) for a in turns)]
        under, over = corner(.262), corner(.334)
        for v in mesh.vertices:
            u, w, z = v.co.x + .40, abs(v.co.y) - .19, v.co.z
            a, far = math.atan2(w, -u), math.hypot(u, w)
            if .262 < z < .334 and turns[0] < a < turns[-1] and .055 < far < .12:
                t = (z - .262) / .072
                k = min(1, float(np.interp(a, turns, under) * (1 - t) + np.interp(a, turns, over) * t) / far)
                v.co.x, v.co.y = u * k - .40, math.copysign(w * k + .19, v.co.y)
    if name == 'undertow':
        # the front windows were open holes into a rough cabin, so the cabin goes and real panes go in
        y0, y1 = (hit((.052, 2, z), (0, -1, 0)).y - .007 for z in (.292, .402))
        drop(mesh, lambda c: abs(c.y) < .172 and -.36 < c.x < .2 and .14 < c.z < .404)
        for way in (1, -1):
            pane = []
            for t in np.linspace(0, 1, 5):
                z, y = .292 + .110 * t, y0 + (y1 - y0) * t
                pane.append([(x, way * y, z) for x in np.linspace(.056, .256 - .060 * t, 7)])
            sheets.append((pane, GLASS, (0, way, 0)))
        sheets.append(([[(.2705 - .053 * t, y, .316 + .088 * t) for y in np.linspace(-.176, .176, 11)] for t in (0, .5, 1)], GLASS, (1, 0, .6)))
    if name == 'hotwire':
        # a scuff on the door is pressed flat, and the boot handle pushed in behind the plate
        zs = np.linspace(.100, .176, 12)
        door = [[hit((x, 2, z), (0, -1, 0)).y for z in zs] for x in (-.150, -.020)]
        for v in mesh.vertices:
            x, y, z = v.co
            if -.150 < x < -.020 and .100 < z < .176 and abs(y) > .17:
                t = (x + .150) / .130
                v.co.y = math.copysign(min(abs(y), float(np.interp(z, zs, door[0]) * (1 - t) + np.interp(z, zs, door[1]) * t)), y)
            if x < -.486 and abs(y) < .045 and .132 < z < .26:
                v.co.x = -.486
        # a chopped roof, and no chimney standing on the hood
        drop(mesh, lambda c: abs(c.y) < .035 and .225 < c.x < .305 and c.z > .3425)
        drop(mesh, lambda c: c.x > .468 and .05 < abs(c.y) < .095 and c.z < .118)
        for v in mesh.vertices:
            if v.co.z > .33:
                v.co.z = .33 + (v.co.z - .33) * .78
    if name == 'ironclad':
        # tread standing outside the usual cut
        drop(mesh, lambda c: abs(c.y) > .1055 and math.hypot(c.x + .300, c.z - .0625) < .0615)
        drop(mesh, lambda c: abs(c.y) > .1118 and math.hypot(c.x - .318, c.z - .0615) < .066)
    if name == 'flatliner':
        # the game's rear wheel is taller than the old arch, so the arch is cut again and trimmed
        x, z, rx, rz = wheel[0], wheel[2], .0700, .0578
        zs = np.linspace(.0505, .126, 40)
        cols = [[hit((at, 2, h), (0, -1, 0)).y for h in zs] for at in (-.402, -.225)]

        def side(u, h):
            t = min(1, max(0, (u + .402) / .177))
            return float(np.interp(h, zs, cols[0]) * (1 - t) + np.interp(h, zs, cols[1]) * t)
        drop(mesh, lambda c: abs(c.y) > .056 and c.z > .04 and math.hypot((c.x - x) / (rx + .010), (c.z - z) / (rz + .0085)) < 1)
        turn = np.linspace(-.09, math.pi + .09, 33)
        for way in (1, -1):
            rows, trim = [], []
            for a in turn:
                at = [(x + (rx + .014 * k) * math.cos(a), z + (rz + .0125 * k) * math.sin(a)) for k in (0, .5, 1)]
                rows.append([(u, way * (side(u, h) + .0005), h) for u, h in at])
                ring = []
                for b in np.linspace(0, 2 * math.pi, 7):
                    u, h = x + (rx + .0036 * math.cos(b)) * math.cos(a), z + (rz + .0032 * math.cos(b)) * math.sin(a)
                    ring.append((u, way * (side(u, h) + .0028 * math.sin(b)), h))
                trim.append(ring)
            sheets.append((rows, PAINT, (0, way, 0)))
            u, y, h = trim[0][0]
            sheets.append((trim, CHROME, (u - x, 0, h - z)))
    return sheets


def flank(high, wheel, hexa):
    """Swap the pinched join of door, fender and cowl for one smooth panel on each side.

    The generated fender ends in a raised block beside the door. Each cross-section
    is measured as a distance from a line inside the car, then eased from the
    door's outline to the fender's. Returns the panel for the game model.
    """
    x0, x1, ease, inner, sill = .05, .285, .225, .172, .112
    cy, cz = .11, .15
    mesh, (_, front, hub, r, *_) = high.data, wheel
    tree = BVHTree.FromPolygons([v.co[:] for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons])
    X, A = np.arange(x0 - .03, x1 + .03, .002), np.radians(np.arange(-40, 80, .5))
    found = np.full((len(A), len(X)), np.nan)
    for i, a in enumerate(A):
        d = Vector((0, -math.cos(a), -math.sin(a)))
        for j, x in enumerate(X):
            hit = tree.ray_cast(Vector((x, cy, cz)) - d * .4, d, .39)[0]
            if hit:
                found[i, j] = (hit - Vector((x, cy, cz))).length
    for row in found:
        gap = np.isnan(row)
        if gap.any() and not gap.all():
            row[gap] = np.interp(X[gap], X[~gap], row[~gap])

    def blur(g, along, around):
        for axis, width in ((1, along), (0, around)):
            n = int(width * 3) + 1
            k = np.exp(-.5 * (np.arange(-n, n + 1) / width) ** 2)
            pad = [(n, n) if i == axis else (0, 0) for i in (0, 1)]
            g = np.apply_along_axis(lambda v: np.convolve(v, k / k.sum(), 'valid'), axis, np.pad(g, pad, 'edge'))
        return g

    def fade(v):
        v = np.clip(v, 0, 1)
        return v * v * v * (v * (v * 6 - 15) + 10)

    belt = np.where(np.sin(A) > .05, .087 / np.maximum(np.sin(A), .05), 9)
    door = np.minimum(np.median(found[:, (X > x0 - .012) & (X < x0 + .012)], axis=1), belt)[:, None]
    soft = blur(found, 5, 3)
    fender = soft[:, np.maximum(np.arange(len(X)), np.searchsorted(X, ease))]
    k = fade((X - x0) / (ease - x0))
    shape = blur(door * (1 - k) + fender * k, 2, 2)

    def at(g, a, x):
        i, j = np.clip((a - A[0]) / (A[1] - A[0]), 0, len(A) - 1.001), np.clip((x - X[0]) / .002, 0, len(X) - 1.001)
        m, n = int(i), int(j)
        u, v = i - m, j - n
        return (g[m, n] * (1 - u) + g[m + 1, n] * u) * (1 - v) + (g[m, n + 1] * (1 - u) + g[m + 1, n + 1] * u) * v

    def low_edge(x):
        return max(sill, hub + math.sqrt(max(0, (r * 1.29) ** 2 - (x - front) ** 2)))

    def ends(x):
        ys = [cy + at(shape, a, x) * math.cos(a) for a in A]
        zs = [cz + at(shape, a, x) * math.sin(a) for a in A]
        first = next(i for i in range(len(A)) if zs[i] >= low_edge(x))
        last = next(i for i in range(len(A) - 1, 0, -1) if ys[i] >= inner and A[i] < 1.2)
        return A[first], A[last]

    def panel(nx, na, name):
        verts, faces = [], []
        for side in (1, -1):
            start = len(verts)
            for i in range(nx + 1):
                x = x0 + (x1 - x0) * i / nx
                lo, hi = ends(x)
                for j in range(na + 1):
                    a = lo + (hi - lo) * j / na
                    # settle onto the untouched body at the rim; the windshield post simply stands in it
                    rim = min(1, (a - lo) * .1 / .014, (x1 - x) / .02)
                    if x > .16:
                        rim = min(rim, 1 - (1 - min(1, (hi - a) * .1 / .014)) * min(1, (x - .16) / .03))
                    w = float(fade(rim))
                    d = at(shape, a, x) * w + at(soft, a, x) * (1 - w) + .0004
                    verts.append((x, side * (cy + d * math.cos(a)), cz + d * math.sin(a)))
                # a last strip runs up inside the windshield post and cowl, so no gap shows beside them
                top = tree.ray_cast(Vector((x, inner - .004, 1)), Vector((0, 0, -1)))[0]
                verts.append((x, side * (inner - .004), min(top.z - .0005, .256)))
            row = na + 2
            for i in range(nx):
                for j in range(na + 1):
                    q = [start + i * row + j, start + (i + 1) * row + j, start + (i + 1) * row + j + 1, start + i * row + j + 1]
                    faces.append(q[::-1] if side > 0 else q)
        m = bpy.data.meshes.new(name)
        m.from_pydata(verts, [], faces)
        m.materials.append(flat(hexa))
        for f in m.polygons:
            f.use_smooth = True
        o = bpy.data.objects.new(name, m)
        bpy.context.scene.collection.objects.link(o)
        return o

    fine, plain = panel(120, 90, 'flank-high'), panel(18, 14, 'flank')

    def depth(c):
        if c.x < .125 and c.z > .242 or abs(c.y) < .15:
            return -1
        return min(c.x - x0, x1 - c.x, abs(c.y) - inner + .005, c.z - low_edge(c.x))

    drop(mesh, lambda c: depth(c) > .011)
    for v in mesh.vertices:
        d = depth(v.co)
        if d > 0:
            v.co.y -= math.copysign(min(d, .008) * .4, v.co.y)
            v.co.z -= min(d, .008) * (.4 if v.co.z > .225 else 0)
    return fine, plain


def details(name, p):
    """What each car needs beyond the generated shape. Returns lamp boxes as (x, y, z) ranges of |y|."""
    lamps = []

    def tail(y, z, hexa=RED, **k):
        x = p.on(1, y, z, hexa, **k)
        lamps.append(((x - .03, x + .03), y, z))

    def nose(y, z, hexa=WARM, **k):
        x = p.on(-1, y, z, hexa, **k)
        lamps.append(((x - .03, x + .03), y, z))

    if name == 'tapedeck':
        p.on(1, (0, .180), (.166, .216), DARK, out=.001)
        back = p.plate = p.last
        for i in range(3):
            tail((.090 + i * .029, .115 + i * .029), (.173, .209), out=.006, base=back)
        p.on(1, (0, .180), (.216, .220), CHROME, out=.003, bevel=0, base=back)
        p.on(1, (0, .180), (.162, .166), CHROME, out=.003, bevel=0, base=back)
        p.tube((-.45, .135, .098), (-.512, .135, .098), .0165, CHROME)
        p.tube((-.508, .135, .098), (-.5135, .135, .098), .0125, DARK)
        p.on(-1, (.115, .185), (.158, .196), DARK, out=.001)
        face = p.last
        nose((.122, .149), (.164, .190), out=.004, base=face)
        nose((.153, .179), (.164, .190), out=.004, base=face)
    if name == 'repotruck':
        # The recovery boom now leans over the tail, with a hook on a cable.
        p.box((-.49, -.195, .282), (.047, .195, .307), '2b2f44', pair=False)
        for z in (.330, .352):
            p.tube((-.47, .188, z), (.02, .188, z), .0045, 'c8761f')
        for x in (-.465, -.3, -.14, .01):
            p.tube((x, .188, .30), (x, .188, .357), .006, STEEL)
        p.box((-.17, -.075, .30), (-.02, .075, .345), STEEL, pair=False)
        p.tube((-.095, .06, .372), (-.095, 0, .372), .034, '8b6a3c')
        p.tube((-.06, .085, .315), (-.44, .018, .520), .0135, 'e8872a')
        p.tube((-.27, .095, .305), (-.33, .036, .458), .0105, STEEL)
        p.tube((-.44, .034, .520), (-.44, 0, .520), .021, DARK)
        p.tube((-.455, 0, .515), (-.462, 0, .405), .0035, 'b9b4ac', pair=False)
        p.box((-.476, 0, .368), (-.450, .012, .408), 'd8a13a')
        tail((.112, .166), (.196, .244))
        tail((.178, .196), (.196, .244), AMBER)
        p.on(1, (.0, .19), (.253, .264), 'f0b13a', out=.003, bevel=0)
        lamps.append(((.12, .20), (.10, .20), (.548, .60)))
    if name == 'freesample':
        p.on(1, (0, .2125), (.388, .421), 'e0529a', out=.0022, bevel=0)
        p.on(1, (0, .2125), (.357, .388), '3cc9a4', out=.0022, bevel=0)
        p.on(1, (.012, .176), (.455, .610), CHROME, out=.003)
        p.on(1, (.024, .164), (.467, .598), GLASS, out=.006)
        p.on(1, (0, .003), (.225, .640), '8a8c93', out=.005, bevel=0)
        p.on(1, (.010, .020), (.330, .420), CHROME, out=.012)
        for z in (.26, .60):
            p.on(1, (.168, .194), (z, z + .02), CHROME, out=.007)
        p.on(1, (.196, .240), (.240, .352), DARK, out=.004)
        box = p.last
        tail((.202, .234), (.247, .312), out=.009, base=box)
        tail((.202, .234), (.318, .345), AMBER, out=.009, base=box)
        for y in (.03, .085, .14):
            tail((y, y + .028), (.648, .660), AMBER)
    if name == 'switchback':
        p.on(1, (0, .175), (.176, .221), DARK, out=.001)
        back = p.last
        tail((.060, .128), (.182, .215), out=.006, base=back)
        tail((.133, .165), (.182, .215), AMBER, out=.006, base=back)
        p.tube((-.46, .095, .098), (-.505, .095, .098), .013, CHROME)
        p.tube((-.502, .095, .098), (-.5065, .095, .098), .0095, DARK)
        # the plate stands on a holder in front of the bumper's ledge
        p.box((-.5015, -.066, .1225), (-.470, .066, .1775), DARK, pair=False)
        p.plate = (-.4965, -.4965), (.1225, .1775)
        # a proper hatch wing on struts
        p.box((-.345, -.158, .352), (-.272, .158, .362), 'e0a92e', .003, tilt=.12, pair=False)
        p.box((-.350, .152, .325), (-.262, .160, .378), DARK)
        p.box((-.318, .078, .285), (-.292, .088, .356), DARK)
        # four lamps on a bar across the front of the roof
        p.tube((.031, .112, .3495), (.031, -.112, .3495), .0045, DARK, pair=False)
        for y in (.033, .088):
            p.box((.025, y - .007, .336), (.037, y + .007, .354), DARK)
            p.box((.018, y - .023, .351), (.043, y + .023, .381), DARK)
            p.box((.041, y - .019, .355), (.047, y + .019, .377), WARM)
    if name == 'ironclad':
        p.on(1, (0, .108), (.0585, .0875), DARK, out=.004)
        back = p.plate = p.last
        tail((.062, .080), (.062, .084), out=.009, base=back)
        tail((.083, .101), (.062, .084), out=.009, base=back)
        tail((.046, .058), (.062, .084), AMBER, out=.009, base=back)
        p.on(1, (0, .105), (.030, .050), DARK, out=.006, bevel=0)
        step = p.last
        for i in range(5):
            p.on(1, (.004 + i * .021, .014 + i * .021), (.032, .048), 'f2b01e', out=.009, bevel=0, base=step)
    if name == 'undertow':
        # three fins at the tail of the surfboard
        for y, x in ((0, -.392), (.045, -.370)):
            p.box((x - .016, y - .002, .494), (x + .020, y + .002, .512), 'f2603f', .001, pair=y > 0)
            p.box((x - .024, y - .002, .506), (x + .004, y + .002, .5215), 'f2603f', .001, pair=y > 0)
    if name == 'hotwire':
        # a blower and scoop through the hood
        p.box((.188, -.050, .300), (.348, .050, .347), DARK, pair=False)
        p.box((.195, -.050, .344), (.340, .050, .380), 'aeb0ba', .006, pair=False)
        for i in range(6):
            p.box((.205 + i * .0225, -.054, .347), (.2125 + i * .0225, .054, .383), CHROME, .001, pair=False)
        p.box((.205, -.040, .380), (.322, .040, .392), DARK, .001, pair=False)
        p.box((.200, -.052, .391), (.338, .052, .424), CHROME, .009, pair=False)
        p.box((.330, -.044, .397), (.3405, .044, .419), DARK, .001, pair=False)
        for y in (0, .029):
            p.tube((.336, y, .408), (.3425, y, .408), .0105, 'd8203a', 10, pair=y > 0)
        # belt and pulleys on its nose
        p.box((.344, -.020, .326), (.358, .020, .372), DARK, .004, pair=False)
        for z, r in ((.366, .017), (.336, .013)):
            p.tube((.350, 0, z), (.364, 0, z), r, CHROME, 12, pair=False)
        # side pipes along the running boards
        p.tube((.205, .196, .136), (.150, .217, .114), .0125, CHROME, 12)
        p.tube((.152, .217, .114), (-.150, .217, .114), .0125, CHROME, 12)
        p.tube((-.148, .217, .114), (-.186, .232, .110), .0125, CHROME, 12, .0155)
        p.tube((-.182, .2305, .1104), (-.1872, .2325, .1099), .0118, DARK, 12)
        for x in (.09, -.03, -.13):
            p.tube((x, .217, .114), (x - .012, .217, .114), .0155, STEEL, 12)
        # bullet tail lamps in chrome rims, and a nerf bar where two stray lamps hung
        p.tube((-.405, .190, .195), (-.440, .190, .195), .0225, CHROME, 18)
        p.tube((-.438, .190, .195), (-.452, .190, .195), .0180, RED, 18, .0105)
        p.tube((.486, .128, .106), (.496, 0, .106), .0085, CHROME, 10)
        p.tube((.460, .128, .106), (.486, .128, .106), .0085, CHROME, 10)
        # the plate covers the old handle on the boot
        p.box((-.4935, -.062, .139), (-.455, .062, .191), DARK, pair=False)
        p.plate = (-.4890, -.4890), (.139, .191)
        # a clean grille: slats that follow the V of the nose, inside a rim
        def nose_line(points):
            at = [((p.surface(y, z, -1) or .47) + .0012, y, z) for y, z in points]
            return list(zip(at, at[1:]))
        edge = [(.0555, .287), (.0565, .250), (.0525, .200), (.0400, .150), (.0230, .120), (.0030, .101)]
        for a, b in nose_line(edge):
            p.tube(a, b, .0034, CHROME, 7)
        for i in range(6):
            y = .0050 + i * .0082
            low = float(np.interp(-y, [-e[0] for e in edge[1:]], [e[1] for e in edge[1:]])) + .004
            for a, b in nose_line([(y, z) for z in np.linspace(low, .285, 4)]):
                p.tube(a, b, .0019, CHROME, 5)
        # a bright rim round the chopped windshield
        for a, b in nose_line([(0, .4135), (.070, .4120), (.125, .4040), (.1435, .3880), (.1470, .3520), (.1400, .3390), (.070, .3450), (0, .3475)]):
            p.tube(a, b, .0030, CHROME, 6)
        # front axle and frame rails, seen under the open nose
        p.tube((.375, .150, .097), (.375, -.150, .097), .0085, STEEL, 10, pair=False)
        p.box((.200, .050, .098), (.440, .066, .122), DARK, .001)
    return lamps


def shell(obj, crumbs=True, only='', chin=1):
    """Keep only what can be seen from outside, at road level or above."""
    mesh = obj.data
    tree = BVHTree.FromPolygons([v.co[:] for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons])
    views = []
    for i in range(44):
        z = -.12 + 1.12 * (i + .5) / 44
        a, s = i * 2.39996, math.sqrt(max(0, 1 - z * z))
        views.append(Vector((s * math.cos(a), s * math.sin(a), z)))
    hidden = set()
    for f in mesh.polygons:
        if only and not mesh.materials[f.material_index].name.startswith(only):
            continue
        n, c = f.normal, f.center
        # one long face of an added part can be covered in the middle and still show at its ends
        spots = [c] + ([c.lerp(mesh.vertices[i].co, .75) for i in f.vertices] if only else [])
        if n.z < -.7 and c.z < .13 and abs(c.x) < chin or not any(tree.ray_cast(at + (n if n.dot(v) > 0 else -n) * .0012, v)[0] is None for at in spots for v in views):
            hidden.add(f.index)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in hidden], context='FACES')
    # crumbs too small to read at any distance
    seen = set()
    for f in bm.faces[:]:
        if f in seen:
            continue
        island, queue = [], [f]
        seen.add(f)
        while queue:
            g = queue.pop()
            island.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen:
                        seen.add(h)
                        queue.append(h)
        if crumbs and sum(g.calc_area() for g in island) < .00009:
            for g in island:
                g.tag = True
    bmesh.ops.delete(bm, geom=[g for g in bm.faces if g.tag], context='FACES')
    bm.to_mesh(mesh)
    bm.free()


def join(objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects) > 1:
        bpy.ops.object.join()
    return bpy.context.object


def bake(kind, low, high, **options):
    image = bpy.data.images.new(kind, SIZE, SIZE, float_buffer=True, is_data=True)
    nodes = low.data.materials[0].node_tree.nodes
    slot = next((n for n in nodes if n.type == 'TEX_IMAGE'), None) or nodes.new('ShaderNodeTexImage')
    slot.image = image
    nodes.active = slot
    bpy.ops.object.select_all(action='DESELECT')
    if high:
        high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(type=kind, use_selected_to_active=bool(high), cage_extrusion=.012, max_ray_distance=.03, margin=10, **options)
    px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    return px.reshape(SIZE, SIZE, 4)[::-1, :, :3]


def wheel(style):
    """One wheel of radius 1 and width 1 around the y axis, outside face at +y."""
    verts, faces, tints = [], [], []

    def ring(profile, tint, n=30, lug=0):
        first = len(verts)
        for i in range(n):
            a = i * math.tau / n
            for r, y in profile:
                q = r - (lug if i % 2 and r > .94 else 0)
                verts.append((q * math.cos(a), y, q * math.sin(a)))
        k = len(profile)
        for i in range(n):
            for j in range(k - 1):
                a, b = first + i * k + j, first + (i + 1) % n * k + j
                faces.append((a, a + 1, b + 1, b))
                tints.append(tint)

    def disc(r, y, tint, n=30, bulge=0):
        ring([(r, y), (r * .55, y + bulge * .8), (.001, y + bulge)], tint, n)

    def spoke(a, r0, r1, w0, w1, y0, y1, thick, tint):
        first = len(verts)
        c, s = math.cos(a), math.sin(a)
        for r, w, y in ((r0, w0, y0), (r1, w1, y1)):
            for u, h in ((-w, y - thick), (w, y - thick), (w * .72, y), (-w * .72, y)):
                verts.append((r * c - u * s, h, r * s + u * c))
        for q in ((3, 2, 6, 7), (0, 3, 7, 4), (2, 1, 5, 6)):
            faces.append(tuple(first + i for i in q))
            tints.append(tint)

    rubber, tread, metal, dim, hole = '1b1b20', '141418', 'c4c5cd', '5a5b66', '0c0c10'
    heavy = style in ('steel', 'heavy', 'slot')
    rim = .60 if heavy else .68
    ring([(rim, -.40), (.84, -.50), (.95, -.46), (1, -.36)], rubber)
    ring([(1, -.36), (1, -.13), (.965, -.12), (.965, -.08), (1, -.07), (1, .07), (.965, .08), (.965, .12), (1, .13), (1, .36)], tread, 36 if heavy else 30, .055 if heavy else 0)
    ring([(1, .36), (.95, .46), (.84, .50), (rim, .42)], rubber)
    if style == 'twin':
        metal, dim = 'd9dae2', '6d6e7a'
        ring([(rim, .43), (rim - .05, .45), (rim - .08, .36), (rim - .10, .02)], metal)
        disc(rim - .10, .02, hole)
        ring([(.46, .06), (.46, .10), (.18, .10)], dim)
        for i in range(5):
            for d in (-.13, .13):
                spoke(i * math.tau / 5 + d, .12, rim - .05, .055, .05, .30, .40, .16, metal)
        disc(.17, .32, metal, 16, .05)
        disc(.07, .375, 'd8203a', 12, .02)
    elif style == 'mesh':
        metal, dim = 'e0b04a', '8f6a22'
        ring([(rim, .43), (rim - .05, .46), (rim - .09, .34), (rim - .10, .05)], 'ecd9a0')
        disc(rim - .10, .03, hole)
        for i in range(12):
            for d in (-.16, .16):
                a = i * math.tau / 12
                spoke(a, .14, rim - .06, .028, .026, .30, .36 + d * .1, .10, metal)
        ring([(.36, .27), (.36, .345), (.31, .345), (.31, .27)], dim)
        disc(.17, .33, metal, 16, .07)
    elif style == 'cap':
        ring([(rim, .43), (rim - .06, .46), (rim - .10, .33)], 'e9e6dc')
        disc(rim - .10, .33, 'cfd2d8', 30, .10)
        ring([(.42, .405), (.40, .43), (.30, .432), (.28, .41)], '3f86c9')
        disc(.16, .435, metal, 16, .05)
    elif style == 'wire':
        ring([(rim, .43), (rim + .13, .505), (rim + .02, .47)], 'eee9dc')
        ring([(rim, .43), (rim - .05, .46), (rim - .09, .30), (rim - .10, .05)], 'dcdde6')
        disc(rim - .10, .04, hole)
        for i in range(18):
            spoke(i * math.tau / 18, .12, rim - .07, .02, .02, .36, .32, .06, 'd2d3dc')
        disc(.17, .35, 'e6e7ee', 16, .10)
    elif style == 'slot':
        # white steel wheels with five slots and a teal cap
        white = 'e6e5df'
        ring([(rim, .42), (rim - .05, .46), (rim - .10, .32), (.40, .24), (.30, .30)], white)
        for i in range(5):
            spoke(i * math.tau / 5, .34, .46, .085, .115, .305, .305, .03, hole)
        disc(.30, .30, white, 20, .03)
        ring([(.19, .31), (.19, .40), (.15, .43)], metal, 16)
        disc(.15, .43, '21a893', 16, .03)
    elif style == 'moon':
        # whitewalls, red steel wheels and polished baby moons
        ring([(rim, .43), (rim + .17, .508), (rim + .03, .472)], 'eee9dc')
        ring([(rim, .43), (rim - .05, .47), (rim - .09, .36)], 'e2e3ea')
        ring([(rim - .09, .36), (.50, .22), (.42, .20)], 'b8241c')
        ring([(.42, .20), (.41, .33), (.34, .41)], 'dcdde6')
        disc(.34, .41, 'e6e7ee', 24, .10)
    else:
        base = 'b8a48c' if style == 'steel' else '6b6460'
        ring([(rim, .42), (rim - .05, .45), (rim - .10, .30), (.36, .16), (.30, .26)], base)
        for i in range(8):
            a = (i + .5) * math.tau / 8
            spoke(a - .08, .40, .48, .045, .045, .225, .265, .03, hole)
        disc(.30, .26, base, 20, .03)
        for i in range(6):
            a = i * math.tau / 6
            first = len(verts)
            for r, y in ((.045, .27), (.045, .34), (.0, .34)):
                for j in range(6):
                    verts.append((.22 * math.cos(a) + r * math.cos(j * math.tau / 6), y, .22 * math.sin(a) + r * math.sin(j * math.tau / 6)))
            for k in range(2):
                for j in range(6):
                    b = (j + 1) % 6
                    faces.append((first + k * 6 + j, first + k * 6 + 6 + j, first + k * 6 + 6 + b, first + k * 6 + b))
                    tints.append('d9d2c6')
        disc(.13, .28, 'd06a2a' if style == 'steel' else 'e2a033', 14, .10)
    mesh = bpy.data.meshes.new('wheel')
    mesh.from_pydata(verts, [], faces)
    slots = {}
    for t in tints:
        if t not in slots:
            slots[t] = len(slots)
            mesh.materials.append(flat(t))
    for f, t in zip(mesh.polygons, tints):
        f.material_index = slots[t]
    obj = bpy.data.objects.new('wheel', mesh)
    bpy.context.scene.collection.objects.link(obj)
    join([obj])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    return obj, list(slots)


def corners(mesh):
    """Per-corner position, normal and uv, three corners to a face."""
    n = len(mesh.loops)
    co = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get('co', co)
    at = np.empty(n, dtype=np.int32)
    mesh.loops.foreach_get('vertex_index', at)
    nor = np.empty(n * 3, dtype=np.float32)
    mesh.corner_normals.foreach_get('vector', nor)
    uv = np.zeros(n * 2, dtype=np.float32)
    if mesh.uv_layers.active:
        mesh.uv_layers.active.data.foreach_get('uv', uv)
    return co.reshape(-1, 3)[at], nor.reshape(-1, 3), uv.reshape(-1, 2)


def repair_studio_decals(name):
    """Unmirror only the text faces whose Studio atlas artwork is backwards."""
    regions = {
        # Atlas coordinates use the usual top-left image origin. The Y reflection
        # selects the correct side for the side markings; only these roof boards
        # still have backwards UVs in the game-facing view.
        'lastfare': ((1306, 780, 1492, 858),),  # rear TAXI roof-sign face
        'detention': (
            (96, 500, 340, 582),     # rear roof LAST STOP
            (850, 804, 960, 918),    # stop paddle artwork
        ),
    }.get(name, ())
    if not regions:
        return
    image = bpy.data.images.get('Image_0')
    if not image:
        return
    width, height = image.size
    body_names = {'lastfare': 'Last Fare • Meshy body', 'detention': 'Detention • Meshy body'}
    obj = bpy.data.objects.get(body_names.get(name))
    if not obj or not obj.data.uv_layers.active:
        return
    uv = obj.data.uv_layers.active.data
    changed = 0
    for x0, y0, x1, y1 in regions:
        u0, u1 = x0 / width, x1 / width
        v0, v1 = 1 - y1 / height, 1 - y0 / height
        for face in obj.data.polygons:
            values = [uv[index].uv for index in face.loop_indices]
            if all(u0 <= value.x <= u1 and v0 <= value.y <= v1 for value in values):
                for index in face.loop_indices:
                    uv[index].uv.x = u0 + u1 - uv[index].uv.x
                changed += 1
    print('DECAL UV faces', name, changed)


def build(name):
    q = CARS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source / f'{name}.glb'))
    repair_studio_decals(name)
    objects = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    high = join(objects)
    high.data.transform(Matrix.Rotation(math.radians(q['turn']), 4, 'Z') @ high.matrix_world)
    high.parent = None
    high.matrix_world = Matrix()
    if q.get('studio'):
        # The Studio art is intentionally asymmetric (door lettering and one stop paddle).
        # Orient, lift and apply these source transforms before removing static tires.
        high.data.transform(Matrix.Translation((0, 0, q['lift'])))
    else:
        # one good half, mirrored
        bm = bmesh.new()
        bm.from_mesh(high.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, -q['keep'], 0), clear_outer=True)
        bm.to_mesh(high.data)
        bm.free()
        m = high.modifiers.new('mirror', 'MIRROR')
        m.use_axis = (False, True, False)
        m.merge_threshold = .0015
        bpy.ops.object.modifier_apply(modifier='mirror')
    rear, front, hub, r, inner, outer = q['wheel']
    separate = name in ('tilt', 'lastfare', 'undertow')
    if separate:
        remove_tyres(high.data, q['wheel'], hubs=name == 'tilt')
    sheets = mend(name, high.data, q['wheel'])
    if name == 'repotruck':
        drop(high.data, lambda c: c.z > .288 and c.x < .036)
    if not separate:
        drop(high.data, lambda c: min(math.hypot(c.x - x, c.z - hub) for x in (rear, front)) < r * 1.05 and abs(c.y) > inner - .012)
    fine = plain = None
    if 'flank' in q:
        fine, plain = flank(high, q['wheel'], q['flank'])
    p = Parts(high.data)
    lamps = [] if q.get('studio') else details(name, p)
    if name == 'tilt':
        # Anchor the plate to the raised pad between the bumper blocks.
        p.plate = (-.509, -.509), (.1106, .1476)
    for s in sheets:
        p.sheet(*s)
    def twin(o):
        c = o.copy()
        c.data = o.data.copy()
        bpy.context.scene.collection.objects.link(c)
        return c

    # the added parts are already simple, so only the generated body is thinned
    low, extras = twin(high), [twin(o) for o in p.made]
    high = join([high] + p.made + ([fine] if fine else []))
    if plain:
        extras.append(plain)
    join([low])
    weld = low.modifiers.new('weld', 'WELD')
    weld.merge_threshold = .0004
    thin = low.modifiers.new('thin', 'DECIMATE')
    tri = low.modifiers.new('tri', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier='weld')
    thin.ratio = min(1, 34000 / len(low.data.polygons))
    bpy.ops.object.modifier_apply(modifier='thin')
    bpy.ops.object.modifier_apply(modifier='tri')
    # Studio models have long panels behind trim. Their centres are
    # hidden even when the ends are exposed at the arches and doors.
    if not q.get('studio'):
        shell(low, chin=q.get('chin', 1))
    thin = low.modifiers.new('thin', 'DECIMATE')
    thin.ratio = min(1, q.get('faces', 8000) / len(low.data.polygons))
    bpy.ops.object.modifier_apply(modifier='thin')
    low = join([low] + extras)
    tri = low.modifiers.new('tri', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier='tri')
    shell(low, crumbs=False, only='flat-')
    low.data.materials.clear()
    plain = flat('808080')
    low.data.materials.append(plain)
    for f in low.data.polygons:
        f.material_index = 0
    while low.data.uv_layers:
        low.data.uv_layers.remove(low.data.uv_layers[0])
    low.data.uv_layers.new(name='game')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.002, area_weight=.4)
    bpy.ops.uv.pack_islands(margin=.002, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 1
    scene.cycles.use_denoising = False
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    color = bake('DIFFUSE', low, high, pass_filter={'COLOR'})
    normal = bake('NORMAL', low, high, normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Y', normal_b='POS_Z')
    high.hide_render = True
    scene.cycles.samples = 16
    shade = bake('AO', low, None)
    scene.cycles.samples = 1
    # where every texel sits on the car
    tree = plain.node_tree
    glow = tree.nodes.new('ShaderNodeEmission')
    where = tree.nodes.new('ShaderNodeNewGeometry')
    out = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
    lift = tree.nodes.new('ShaderNodeVectorMath')
    lift.inputs[1].default_value = (1, 1, 1)
    tree.links.new(where.outputs['Position'], lift.inputs[0])
    tree.links.new(lift.outputs[0], glow.inputs['Color'])
    tree.links.new(glow.outputs[0], out.inputs['Surface'])
    spot = bake('EMIT', low, None) - 1

    rgb = np.where(color <= .0031308, color * 12.92, 1.055 * np.power(np.maximum(color, 1e-6), 1 / 2.4) - .055).clip(0, 1)
    same = (rgb[..., 0] > .9) & (rgb[..., 1] < .1) & (rgb[..., 2] > .9)
    rgb[same] = [int(q['paint'][i:i + 2], 16) / 255 for i in (0, 2, 4)]
    top, bottom = rgb.max(axis=2), rgb.min(axis=2)
    sat = (top - bottom) / np.maximum(top, 1e-4)
    want = colorsys.rgb_to_hsv(*[int(q['paint'][i:i + 2], 16) / 255 for i in (0, 2, 4)])
    c = np.maximum(top - bottom, 1e-5)
    hue = np.where(top == rgb[..., 0], ((rgb[..., 1] - rgb[..., 2]) / c) % 6, np.where(top == rgb[..., 1], (rgb[..., 2] - rgb[..., 0]) / c + 2, (rgb[..., 0] - rgb[..., 1]) / c + 4)) / 6
    away = np.abs((hue - want[0] + .5) % 1 - .5)
    paint = (np.clip((q.get('span', (.075, .025))[0] - away) / q.get('span', (.075, .025))[1], 0, 1) * np.clip((sat - .42) / .14, 0, 1) * np.clip((top - .16) / .1, 0, 1))
    lamp = np.zeros_like(paint)
    x, y, z = spot[..., 0], np.abs(spot[..., 1]), spot[..., 2]

    def within(box):
        (x0, x1), (y0, y1), (z0, z1) = box
        return (x > x0) & (x < x1) & (y >= y0) & (y < y1) & (z > z0) & (z < z1)
    for box in q.get('mend', []) + [b for b, _ in q.get('level', [])]:
        same |= within(box)
    if same.any():
        beside = (paint > .9) & ~same
        rgb[same] = np.median(rgb[beside], axis=0)
        for box in q.get('mend', []) + [b for b, _ in q.get('level', [])]:
            near = beside & within([(a - .03, b + .03) for a, b in box])
            if near.sum() > 200:
                rgb[within(box)] = np.median(rgb[near], axis=0)
        paint[same] = 1
        top, bottom = rgb.max(axis=2), rgb.min(axis=2)
        sat = (top - bottom) / np.maximum(top, 1e-4)
    for box, way in q.get('level', []):
        normal[within(box)] = np.array(Vector(way).normalized()) * .5 + .5
    for (x0, x1), (y0, y1), (z0, z1) in lamps:
        inside = (x > x0) & (x < x1) & (y > y0 - .001) & (y < y1 + .001) & (z > z0 - .001) & (z < z1 + .001)
        lamp[inside & (top > .45)] = 1
    # glass already in the picture: bright lamps on the nose, dark panes above the belt
    if name in ('repotruck', 'freesample', 'switchback', 'flatliner', 'ironclad'):
        lamp[(x > .38) & (top > .62) & (sat < .26) & (y > .07) & (y < .2) & (z > (.235 if name == 'freesample' else hub)) & (z < hub * 3.4) & (name != 'freesample' or y > .118)] = 1
    if name == 'switchback':
        # The green at the ends of the wiper recess is yellower than the hood.
        cowl = within(((.155, .19), (.105, .18), (.22, .24)))
        paint[cowl & (away < .15) & (sat > .45) & (top > .29)] = 1
    if name == 'lastfare':
        # Restrict the rear glow to red lenses. The taxi's yellow quarter
        # panels and trunk also pass a brightness-only test.
        red = (rgb[..., 0] > 1.7 * np.maximum(rgb[..., 1], rgb[..., 2])) & (top > .42)
        tail = (x < -.485) & (y > .048) & (y < .149) & (z > .145) & (z < .192)
        marker = (x < -.425) & (y > .178) & (z > .15) & (z < .175)
        lamp[((tail | marker) & red) |
             ((x > .42) & (z > .15) & (z < .21) & (sat < .35) & (top > .45))] = 1
        # Amber inserts in the silver bumper and the small cab sign lights.
        indicator = (x > .47) & (abs(y - .139) < .024) & (abs(z - .105) < .012)
        paint[indicator | (z > .382)] = 0
        lamp[indicator & (sat > .5) & (top > .5)] = 1
    if name == 'tilt':
        # The eight red lenses share a bar below the painted deck.
        tail = (x < -.49) & (y > .058) & (y < .175) & (z > .166) & (z < .206)
        head = (abs(x - .391) < .007) & (y > .096) & (y < .166) & (z > .16) & (z < .20)
        lamp[((tail & (rgb[..., 0] > 1.7 * rgb[..., 2])) | (head & (sat < .4))) & (top > .4)] = 1
    if name == 'detention':
        # Lens faces only. The original yellow metal also passes a brightness test.
        head = (x > .46) & (np.hypot(y - q['head'][0], z - q['head'][1]) < .028) & (sat < .5)
        dz = np.minimum(abs(z - .181), abs(z - q['tail'][1]))  # amber and brake lenses
        rear_lenses = (x < -.489) & (np.hypot(y - q['tail'][0], dz) < .013)
        lamp[(head | rear_lenses) & (top > .35)] = 1
        # Repaint dark yellow seams along the bumpers and fenders, too.
        paint[(z < .42) & (away < .055) & (sat > .34) & (top > .1)] = 1
        # The indicator lenses project beyond their painted housings. Keep
        # the roof markers and red warning lights out of the paint as well.
        indicator = (x > .4675) & (abs(y - .165) < .022) & (abs(z - .151) < .010)
        marker = (y > .2174) & (abs(x + .446) < .014) & (abs(z - .172) < .016)
        paint[indicator | marker | (z > .49) | ((z > .42) & (rgb[..., 0] > rgb[..., 1] * 2.5))] = 0
        lamp[(indicator | marker) & (sat > .62) & (top > .5)] = 1
    if name == 'flatliner':
        # Neutralize the plum in the recessed trim behind the plate, keeping
        # the shading and bright chrome ribs between the two tail lights.
        trim = (x < -.47) & (y < .084) & (z > .088) & (z < .11)
        rgb[trim] = rgb[trim].mean(axis=1, keepdims=True)
        paint[trim] = 0
        lamp[(x < -.43) & (top > .5) & (sat > .5) & (np.minimum(hue, 1 - hue) < .05)] = 1
        lamp[(z > .222) & (top > .45) & (sat > .3) & (np.abs(hue - .5) < .06)] = 1
    if name == 'ironclad':
        lamp[(x > .29) & (top > .62) & (sat < .4) & (y > .03) & (y < .11) & (z > .06)] = 1
        lamp[(x > .2) & (z > .138) & (top > .5) & (sat > .5) & (hue > .075) & (hue < .17)] = 1
        lamp[(x < -.44) & (z > .12) & (y > .07) & (top > .5) & (sat > .75) & (np.minimum(hue, 1 - hue) < .02)] = 1
    if name == 'undertow':
        # stripes along the board, lit lenses, and glass only where the panes are
        board = (z > .455) & (top > .6) & (hue > .10) & (hue < .20) & (y < .115)
        for mid, half, hexa in ((0, .005, '8a5a35'), (.038, .008, 'f2603f'), (.0525, .0025, '16a08a')):
            k = (np.clip((half - np.abs(y - mid)) / .0014 + .5, 0, 1) * board)[..., None]
            rgb = rgb * (1 - k) + np.array([int(hexa[i:i + 2], 16) / 255 for i in (0, 2, 4)]) * k
        lamp[(x < -.42) & (z > .195) & (z < .30) & (top > .45) & (sat > .6) & (np.minimum(hue, 1 - hue) < .04)] = 1
        lens = (x > .43) & (np.hypot(y - .165, z - .207) < .0255)
        rgb[lens], lamp[lens] = [1, .94, .81], 1
    if name == 'hotwire':
        # the picture's blue cast comes off the bright metal, and the panes match the other cars
        cold = (hue > .48) & (hue < .66) & (paint < .5)
        rgb[cold & (top > .5)] = top[cold & (top > .5)][:, None] * np.array([.93, .94, 1])
        rgb[cold & (top <= .5) & (z > .33)] = [int(GLASS[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        rgb[(x > .425) & (y < .054) & (z > .105) & (z < .288) & (paint < .5) & (top < .8)] = [.07, .07, .08]
        lens = (x > .435) & (np.hypot(y - .108, z - .235) < .0275)
        rgb[lens], lamp[lens] = [1, .94, .81], 1
        lamp[(x < -.4395) & (np.hypot(y - .190, z - .195) < .0185) & (top > .5) & (sat > .5)] = 1
        top, bottom = rgb.max(axis=2), rgb.min(axis=2)
        sat = (top - bottom) / np.maximum(top, 1e-4)
    if name == 'freesample':
        # The inside of the van's front arch shares the body colour on
        # the source mesh. Give the recessed well a dark lining.
        well = (np.hypot(x - front, z - hub) < .130) & (y < .230) & (z > hub)
        rgb[well], paint[well] = .055, 0
    paint[lamp > 0] = 0
    belt = q.get('belt', dict(tapedeck=.235, repotruck=.36, freesample=.40, switchback=.235, flatliner=.142, undertow=.29, hotwire=.33).get(name, .2))
    glass = ((z > belt) & (top < .44) & (sat < .5) & (paint < .2)).astype(np.float32)
    if name == 'undertow':
        glass[(x < .05) | (y > .206) | (z > .405)] = 0
    if name == 'hotwire':
        glass[(x > .13) | (y > .19)] = 0
    if name == 'repotruck':
        glass[x < .04] = 0
    if name == 'lastfare':
        glass[(x < -.03) | (x > .39)] = 0
    if name == 'tilt':
        # Keep the rear glass and windshield. The dark engine louvres and trim
        # sit outside this upper-window band.
        glass[(z < .205) | (z > .335) | (y > .225)] = 0
    if name == 'detention':
        # Side windows span most of the bus, with separate end glazing at the
        # front and rear. Keep all three groups while dropping the destination
        # boards above them and the dark bumper/trim below.
        side_windows = (x > -.37) & (x < .36) & (y > .075) & (z > .31) & (z < .49)
        end_windows = (np.abs(x) >= .37) & (y < .16) & (z > .31) & (z < .46)
        glass *= side_windows | end_windows
    ref = float(np.median(top[paint > .9])) if (paint > .9).any() else 1
    # the game multiplies in its own lights, so only a soft contact shade is kept
    soft = np.clip(shade.mean(axis=2, keepdims=True) * 1.15, 0, 1)
    if 'flank' in q:
        # the rim of the new panel lies on the body, so it must not be outlined
        arch = np.maximum(.112, hub + np.sqrt(np.maximum(0, (r * 1.29) ** 2 - (x - front) ** 2)))
        rim = np.minimum(np.minimum(x - .05, .285 - x), np.minimum(z - arch, y - .172))
        edge = (np.abs(rim) < .007) & (y > .14) & (z < .25)
        soft[edge] = np.maximum(soft[edge], .95)
    # a patch lies on the body, so its rim must not be outlined
    soft[same] = np.maximum(soft[same], .9)
    rgb = rgb * (.42 + .58 * soft)
    if 'flank' in q:
        # the door's front edge, as a fine line
        away = np.abs(x - np.interp(z, (.113, .227), (.167, .150)))
        line = np.exp(-(away / .0013) ** 2) * (y > .17) * np.clip((z - .108) / .006, 0, 1) * np.clip((.232 - z) / .006, 0, 1)
        rgb = rgb * (1 - .55 * line[..., None])
    # one dark corner texel block for the underside
    rgb[-6:, :6], normal[-6:, :6], paint[-6:, :6], lamp[-6:, :6], glass[-6:, :6] = .05, (.5, .5, 1), 0, 0, 0
    # the car is stretched to its game size, so its normals are too
    n = (normal * 2 - 1) / np.array(q['scale'], dtype=np.float32)
    normal = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9) * .5 + .5
    np.savez_compressed(work / f'{name}.npz', color=(rgb * 255).round().astype(np.uint8),
                        normal=(normal.clip(0, 1) * 255).round().astype(np.uint8),
                        mask=(np.stack([paint, lamp, glass], axis=2) * 255).round().astype(np.uint8))

    sx, sy, sz = q['scale']
    S = np.array([sx, sy, sz], dtype=np.float32)
    co, _, uv = corners(low.data)
    # dark underside, so nothing shows through the wheel arches
    a, b = np.array([rear - r * 1.2, .022 - inner, hub * .7]), np.array([q.get('belly', front + r * 1.15), inner - .022, hub * q.get('floor', 1.9)])
    quads = [((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)), ((0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)),
             ((0, 0, 0), (0, 1, 0), (0, 1, 1), (0, 0, 1)), ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)), ((0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0))]
    under = np.array([a + (b - a) * np.array(g[i]) for g in quads for i in (0, 1, 2, 0, 2, 3)], dtype=np.float32)
    if name == 'flatliner':
        # Close the backs of the headlamp buckets above the steered wheels.
        liner = np.array([[.455, y, z] for y, z in ((-.106, .045), (-.106, .135), (.106, .135), (.106, .045))], dtype=np.float32)
        under = np.concatenate([under, liner[[0, 1, 2, 0, 2, 3]]])
    co = np.concatenate([co, under])
    uv = np.concatenate([uv, np.full((len(under), 2), .003, dtype=np.float32)])
    along = (lambda v: np.interp(v, *q['bend'])) if 'bend' in q else (lambda v: np.asarray(v) * sx + q['shift'])
    body = co * S
    body[:, 0] = along(co[:, 0])
    # Match the lips to the rolling wheels after scaling. Ease the adjustment
    # into the surrounding panels, keeping the chassis and the texture intact.
    def fit_arch(centre, stretch, height, extent):
        x, y, z = body[:-len(under)].T
        dx, dz = x - along(centre), z - q['radius']
        weight = np.clip((abs(y) - 8) / 3, 0, 1) * np.clip((extent - np.hypot(dx, dz)) / 2.3, 0, 1)
        if name == 'lastfare':
            weight *= np.clip((13.65 - z) / 1.1, 0, 1)  # below the checker stripe
        x += stretch * dx * weight
        z += height * dz * weight

    if name == 'lastfare':
        for centre in (rear, front):
            fit_arch(centre, .11, .12, 8.35)
    if name == 'tilt':
        fit_arch(front, 0, .08, 8.5)
    if name == 'flatliner':
        fit_arch(front, .080, -.12, 10)
    if name == 'freesample':
        fit_arch(front, .055, .025, 9.8)
    if name == 'undertow':
        fit_arch(rear, .03, .15, 9.3)
        fit_arch(front, .03, .12, 9.3)
    if name == 'switchback':
        # Keep the source wheel cut independent of the new running gear. The rear
        # flare sits high and both arches were squeezed by the shorter chassis.
        rear, front, inner, outer = -.284, .321, .136, .219
        x, y, z = body[:-len(under)].T
        for hub_x, stretch, height in ((along(rear), .17, -.215), (along(front), .29, .04)):
            dx, dz = x - hub_x, z - q['radius']
            # Taper into the quarter panels below the windows. Leave the floor,
            # bumpers, door handles and running surface alone.
            extent = ((1.45 * dx) ** 4 + dz ** 4) ** .25
            weight = np.clip((abs(y) - 7) / 2, 0, 1) * np.clip((11 - extent) / 2, 0, 1)
            x += stretch * dx * weight
            z += height * dz * weight
    tyre, names = wheel(q['style'])
    wp, wn, _ = corners(tyre.data)
    tints = [names[f.material_index] for f in tyre.data.polygons for _ in range(3)]
    np.savez_compressed(work / f'{name}-mesh.npz', body=body, uv=uv, wheel=wp, wheelN=wn,
                        tint=np.array([[int(t[i:i + 2], 16) for i in (0, 2, 4)] for t in tints], dtype=np.uint8))
    h = q['plate']
    px = [float(along(p.surface(0, z, 1) or -.48)) for z in (h - 1.6 / sz, h + 1.6 / sz)]
    if p.plate:
        (a, b), (u, v) = p.plate
        px = [float(along(a + (b - a) * (z - u) / (v - u) - .005)) for z in (h - 1.6 / sz, h + 1.6 / sz)]
    ends = [p.surface(*q['tail'], 1), p.surface(*q['head'], -1)]
    json.dump(dict(ref=ref, radius=q['radius'], width=(outer - inner) * sy * .96,
                   axles=[float(along(rear)), float(along(front)), (inner + outer) / 2 * sy],
                   lo=body.min(axis=0).tolist(), hi=body.max(axis=0).tolist(), plate=[px[0], px[1], h * sz],
                   tail=[float(along(ends[0] or -.48)), q['tail'][0] * sy, q['tail'][1] * sz],
                   head=[float(along(ends[1] or .48)), q['head'][0] * sy, q['head'][1] * sz]), open(work / f'{name}.json', 'w'))
    print('BUILT', name, 'body', len(low.data.polygons), 'wheel', len(tyre.data.polygons), 'paint', round(float(paint.mean()), 3), 'lamp', round(float(lamp.mean()), 4), 'size', body.min(axis=0).round(1), body.max(axis=0).round(1))


for car in argv[2:]:
    build(car)
