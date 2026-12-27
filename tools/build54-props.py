"""Blender 5+ • Turn the Tripo scenery (Build 54) into game models, and build the street furniture.

Each GLB is turned to face +x and stripped of what nobody can see. The near
level is the model itself, thinned. The middle and far levels are cut from one
closed skin drawn over it, because thinning a mesh with holes and loose parts
that far tears it apart. They share a second, smaller picture copied from the
finished near one, so colour, paint and lights match at every distance.

A picture holds colour with soft shading baked in; its alpha says what may be
repainted and what glows: 255 takes the tint, 191 keeps its own colour, 128 is
a light. Each model is saved to WORK_DIR as NAME.npz: `color` is the near
picture, `far` the one for levels 1 and 2, and p, n and uv 0 to 2 the levels.

blender -b --factory-startup --python-exit-code 1 --python tools/build54-props.py -- SOURCE_DIR WORK_DIR name [name ...]
The name `kit` builds the street furniture, which needs no source files.
Then: python3 tools/build54-pack.py WORK_DIR dist/prop-models.js
"""
import colorsys
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
source, work = Path(argv[0]), Path(argv[1])
work.mkdir(parents=True, exist_ok=True)

# size: game units for one source unit (cars are about 66 long, so 14.6 to a metre)
# faces: triangles near, middle and far      skin: near picture size      far: the other picture
# paint: 'pale' repaints light grey, 'all' everything, (low, high) a range of hues
# glow: hue range, least saturation, least brightness, height range
# soft: how far the shading follows a round shape instead of every leaf
# mute: colour kept, brightness, and a hue to lean towards
# seal: gaps up to twice this wide are closed in the skin (1 is the whole model)
# blunt: the same for the far level, where railings and ladders may fill in
# bare: painted parts are stored as pale grey, so a tint decides their colour
# lamps: dark glass that is lit at night, by height
# solid: windows and doorways count as closed, so the skin has no inside
MODELS = {
    'sedan': dict(size=66, faces=(4300, 1400, 480), skin=640, far=320, paint='pale', solid=True),
    'van': dict(size=74, faces=(4300, 1400, 480), skin=640, far=320, paint='pale', solid=True),
    'caravan': dict(size=84, faces=(4300, 1400, 600), skin=512, far=320, solid=True, glow=((.10, .18), .35, .55, (.25, .55))),
    'cart': dict(size=46, faces=(4000, 1600, 900), skin=512, far=256, glow=((.08, .19), .22, .75, (.42, .66))),
    'booth': dict(size=38, faces=(2600, 1400, 900), skin=512, far=256, glow=((.44, .56), .30, .60, (.80, 1.0))),
    'dumpster': dict(size=26, faces=(1800, 900, 440), skin=384, far=192),
    'planter': dict(size=62, faces=(3200, 1200, 460), skin=512, far=256, solid=True, soft=.45, mute=(.72, .80, None)),
    'tank': dict(size=118, faces=(4600, 1700, 760), skin=768, far=320, blunt=.03, glow=((.04, .12), .75, .80, (.74, 1.0))),
    'scrap': dict(size=104, faces=(4600, 1700, 700), skin=768, far=320, solid=True, seal=.014, blunt=.022),
    'rocks': dict(size=190, faces=(2400, 1000, 460), skin=768, far=320, paint='all'),
    'fir': dict(size=170, faces=(5400, 1500, 700), skin=512, far=256, paint=(.30, .72), soft=.72, seal=.015, mute=(.42, .84, .43)),
    'maple': dict(size=122, faces=(3400, 1300, 440), skin=512, far=256, paint=(.14, .45), soft=.72, seal=.026, mute=(.66, .72, .27)),
    'cactus': dict(size=78, faces=(2600, 1300, 640), skin=512, far=256, solid=True, soft=.2, mute=(.78, .82, None)),
    'house': dict(size=236, faces=(5800, 1500, 680), skin=1024, far=512, paint='pale', glow=((.08, .17), .38, .62, (.05, .95))),
    'bungalow': dict(size=262, faces=(5800, 1500, 680), skin=1024, far=512, paint='pale', glow=((.08, .17), .38, .62, (.05, .95))),
    'cabin': dict(size=226, faces=(5800, 1600, 800), skin=1024, far=512, blunt=.018, glow=((.07, .16), .55, .78, (.05, .95))),
    'diner': dict(size=300, faces=(5800, 1500, 680), skin=1024, far=512, glow=((.09, .17), .30, .66, (.05, .95))),
}


def linear(hexa):
    return [(((int(hexa[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 if int(hexa[i:i + 2], 16) > 10 else int(hexa[i:i + 2], 16) / 255 / 12.92) for i in (0, 2, 4)]


def apply(obj, name):
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=name)


def visible_only(obj):
    """Drop faces no camera in the game can reach."""
    mesh = obj.data
    tree = BVHTree.FromPolygons([v.co[:] for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons])
    views = []
    for i in range(96):
        z = (i * 7 % 96 + .5) / 96
        a, s = i * 2.39996, math.sqrt(max(0, 1 - z * z))
        views.append(Vector((s * math.cos(a), s * math.sin(a), z)))

    def seen(f):
        # A long face may show only one of its ends.
        spots = [f.center] + [f.center.lerp(mesh.vertices[i].co, .8) for i in f.vertices]
        for v in views:
            lift = (f.normal if f.normal.dot(v) > 0 else -f.normal) * .0012
            if any(tree.ray_cast(p + lift, v)[0] is None for p in spots):
                return True
        return False

    hidden = [f.index for f in mesh.polygons if f.normal.z < -.8 and f.center.z < .03 or not seen(f)]
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in hidden], context='FACES')
    bm.to_mesh(mesh)
    bm.free()


def thin(obj, count):
    obj.modifiers.new('tri', 'TRIANGULATE')
    apply(obj, 'tri')
    m = obj.modifiers.new('thin', 'DECIMATE')
    m.ratio = min(1, count / max(1, len(obj.data.polygons)))
    m.use_collapse_triangulate = True
    apply(obj, 'thin')


def twin(obj):
    o = obj.copy()
    o.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(o)
    return o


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
    mesh.uv_layers.active.data.foreach_get('uv', uv)
    return co.reshape(-1, 3)[at], nor.reshape(-1, 3), uv.reshape(-1, 2)


def polygons(obj):
    mesh = obj.data
    return BVHTree.FromPolygons([v.co[:] for v in mesh.vertices], [tuple(f.vertices) for f in mesh.polygons])


def spread(mask, steps):
    """Grow a set of grid cells by whole steps in every direction."""
    for _ in range(steps):
        for axis in range(3):
            m = np.moveaxis(mask, axis, 0)
            grown = m.copy()
            grown[1:] |= m[:-1]
            grown[:-1] |= m[1:]
            mask = np.moveaxis(grown, 0, axis)
    return mask


def outside(free):
    """The free cells that can be reached from the edge of the grid."""
    shape, flat = free.shape, free.reshape(-1)
    seen = np.zeros(flat.size, bool)
    front = np.zeros(1, int)
    seen[0] = True
    steps = [shape[1] * shape[2], shape[2], 1]
    while len(front):
        found = []
        for step in steps:
            for way in (front + step, front - step):
                way = way[(way >= 0) & (way < flat.size)]
                way = np.unique(way[flat[way] & ~seen[way]])
                seen[way] = True
                found.append(way)
        front = np.concatenate(found)
    return seen.reshape(shape)


def surface(field, corner, step, name):
    """The skin around the cells of a grid that are below nought."""
    grid = openvdb.FloatGrid(1e3)
    grid.copyFromArray(field.astype(np.float32))
    p, tri, quad = grid.convertToPolygons(isovalue=0, adaptivity=0)
    p = p * step + corner
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(p.tolist(), [], [f[::-1] for f in tri.tolist() + quad.tolist()])
    o = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(o)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return o


def closed_skin(obj, seal, solid, cells=140, slim=.0052):
    """One watertight skin over a shape made of many loose or open parts.

    The shape is swollen until its gaps close, the inside is filled, and the
    result is shrunk again. Sheets and poles keep a thickness of twice `slim`."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    co = np.array([v.co[:] for v in mesh.vertices])
    tri = np.array([t.vertices[:] for t in mesh.loop_triangles])
    step = float((co.max(axis=0) - co.min(axis=0)).max()) / cells
    rim = int(math.ceil(seal / step)) + 3
    corner = co.min(axis=0) - rim * step
    shape = tuple(np.ceil((co.max(axis=0) - corner) / step).astype(int) + rim + 1)
    # which cells touch a face
    near = np.zeros(shape, bool)
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    parts = np.maximum(1, np.ceil(np.maximum(np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1)) / step * 1.5).astype(int))
    for n in np.unique(parts):
        i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1))
        ok = i + j <= n
        u, v = (i[ok] / n)[None, :, None], (j[ok] / n)[None, :, None]
        k = parts == n
        spots = a[k][:, None] * (1 - u - v) + b[k][:, None] * u + c[k][:, None] * v
        at = ((spots.reshape(-1, 3) - corner) / step).round().astype(int)
        near[at[:, 0], at[:, 1], at[:, 2]] = True
    tree = polygons(obj)
    band = np.argwhere(spread(near, rim - 1))
    far = np.full(shape, 9.)
    far[tuple(band.T)] = [tree.find_nearest(p)[3] for p in (band * step + corner).tolist()]
    free = far > seal
    if solid:
        # something above and on four of the other five sides: that is indoors
        wall = far < step * .75
        ways = []
        for axis in range(3):
            ways += [np.maximum.accumulate(wall, axis=axis), np.flip(np.maximum.accumulate(np.flip(wall, axis), axis=axis), axis)]
        indoors = ways[5] & (sum(w.astype(int) for w in ways) >= 5)
        free &= ~indoors
    out = outside(free)
    swollen = np.where(out, far - seal, np.where(far <= seal, far - seal, -seal))
    first = surface(swollen, corner, step, 'swollen')
    reach = seal - slim
    if reach > step * .5:
        edge = polygons(first)
        band = np.argwhere(spread(near | (spread(~out, 1) & spread(out, 1)), rim - 1))
        field = np.where(out, 1., -1.)
        away = np.array([edge.find_nearest(p)[3] for p in (band * step + corner).tolist()])
        at = tuple(band.T)
        field[at] = np.where(swollen[at] < 0, reach - away, reach + away)
        skin = surface(field, corner, step, 'skin')
        bpy.data.objects.remove(first)
    else:
        skin = first
    # Drop bubbles.
    bm = bmesh.new()
    bm.from_mesh(skin.data)
    seen, crumbs = set(), []
    for f in bm.faces:
        if f in seen:
            continue
        shell, todo = [], [f]
        seen.add(f)
        while todo:
            g = todo.pop()
            shell.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h not in seen:
                        seen.add(h)
                        todo.append(h)
        volume = sum(g.calc_center_median().dot(g.normal) * g.calc_area() for g in shell) / 3
        if volume < (step * 2) ** 3:
            crumbs += shell
    bmesh.ops.delete(bm, geom=crumbs, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update()
    bm.to_mesh(skin.data)
    bm.free()
    return skin


def settle(obj, shape, reach, slim=.0052):
    """Lay a thinned skin back on the shape it was drawn over, except where
    that would press a sheet or a pole flat."""
    inner = polygons(obj)
    moved = []
    for v in obj.data.vertices:
        p, _, _, d = shape.find_nearest(v.co)
        if d < reach and inner.ray_cast(v.co - v.normal * slim * .1, -v.normal, slim * 4)[0] is None:
            moved.append((v, p))
    for v, p in moved:
        v.co = p


def fit(obj, lo, hi):
    """Stretch a thinned level so that it fills the same box as the near one."""
    p = np.array([v.co[:] for v in obj.data.vertices])
    a, b = p.min(axis=0), p.max(axis=0)
    grow = (hi - lo) / (b - a)
    for v in obj.data.vertices:
        v.co = [lo[k] + (v.co[k] - a[k]) * grow[k] for k in range(3)]
    return [round(float(g), 3) for g in grow]


def unwrap(obj, margin, **options):
    while obj.data.uv_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])
    obj.data.uv_layers.new(name='game')
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin * .75, **options)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')


def share(middle, far, size):
    """Lay both levels out on one picture, the far one at a smaller scale."""
    for o in (middle, far):
        unwrap(o, .01, area_weight=.3)
    both = [twin(middle), twin(far)]
    for uv in both[1].data.uv_layers.active.data:
        uv.uv *= .62
    # equal shapes get equal room, whatever each layout was scaled by
    for o, k in zip(both, (1, .62)):
        p, _, uv = corners(o.data)
        p, uv = p.reshape(-1, 3, 3), uv.reshape(-1, 3, 2)
        real = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum()
        e, f = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
        flat = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]).sum()
        by = k * .3 * math.sqrt(real / flat)
        for d in o.data.uv_layers.active.data:
            d.uv *= by
    for uv in both[1].data.uv_layers.active.data:
        uv.uv.x += 3
    bpy.ops.object.select_all(action='DESELECT')
    for o in both:
        o.select_set(True)
    bpy.context.view_layer.objects.active = both[0]
    bpy.ops.object.join()
    sheet = bpy.context.object
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=1.6 / size, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    laid = [Vector(d.uv) for d in sheet.data.uv_layers.active.data]
    n = len(middle.data.loops)
    for o, part in ((middle, laid[:n]), (far, laid[n:])):
        assert len(o.data.loops) == len(part)
        for d, uv in zip(o.data.uv_layers.active.data, part):
            d.uv = uv
    bpy.data.objects.remove(sheet)


def sample(picture, uv):
    """Read a picture (top row first) at many places, blending four texels."""
    h, w = picture.shape[:2]
    x, y = (uv[:, 0] * w - .5).clip(0, w - 1.001), ((1 - uv[:, 1]) * h - .5).clip(0, h - 1.001)
    i, j = x.astype(int), y.astype(int)
    fx, fy = (x - i)[:, None], (y - j)[:, None]
    q = picture.astype(np.float64)
    return (q[j, i] * (1 - fx) + q[j, i + 1] * fx) * (1 - fy) + (q[j + 1, i] * (1 - fx) + q[j + 1, i + 1] * fx) * fy


def flood(picture, known):
    """Carry colour into the unused parts, so smaller copies stay clean."""
    if picture.shape[0] < 2 or known.min() >= .999:
        return picture
    h, w = picture.shape[:2]
    H, W = (h + 1) // 2, (w + 1) // 2
    total, count = np.zeros((H, W, picture.shape[2])), np.zeros((H, W))
    for a in (0, 1):
        for b in (0, 1):
            q, k = picture[a::2, b::2], known[a::2, b::2]
            total[:q.shape[0], :q.shape[1]] += q * k[..., None]
            count[:q.shape[0], :q.shape[1]] += k
    small = flood(total / np.maximum(count, 1e-6)[..., None], np.minimum(count, 1))
    big = np.repeat(np.repeat(small, 2, axis=0), 2, axis=1)[:h, :w]
    return picture * known[..., None] + big * (1 - known[..., None])


def copy_picture(near, picture, levels, size, fine=3):
    """Paint the picture the two skins share from the finished near level."""
    mesh = near.data
    tree = polygons(near)
    p, _, uv = corners(mesh)
    p, uv = p.reshape(-1, 3, 3), uv.reshape(-1, 3, 2)
    big = size * fine
    total, count = np.zeros((size, size, 4)), np.zeros((size, size))
    for o, lift in levels:
        mp, _, muv = corners(o.data)
        at, spot, face = [], [], []
        for f, (q, t) in enumerate(zip(mp.reshape(-1, 3, 3), muv.reshape(-1, 3, 2) * big)):
            lo, hi = np.floor(t.min(axis=0) - .5).astype(int), np.ceil(t.max(axis=0) + .5).astype(int)
            x, y = np.meshgrid(np.arange(max(lo[0], 0), min(hi[0], big)), np.arange(max(lo[1], 0), min(hi[1], big)))
            x, y = x.ravel(), y.ravel()
            e, g = t[1] - t[0], t[2] - t[0]
            area = e[0] * g[1] - e[1] * g[0]
            if abs(area) < 1e-9 or not len(x):
                continue
            dx, dy = x + .5 - t[0][0], y + .5 - t[0][1]
            u, v = (dx * g[1] - dy * g[0]) / area, (dy * e[0] - dx * e[1]) / area
            ok = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
            u, v = u[ok][:, None], v[ok][:, None]
            at.append(np.stack([x[ok], y[ok]], axis=1))
            spot.append(q[0] * (1 - u - v) + q[1] * u + q[2] * v)
            face += [f] * int(ok.sum())
        at, spot = np.concatenate(at), np.concatenate(spot)
        way = [f.normal.copy() for f in o.data.polygons]
        hits, where = np.empty(len(spot), int), np.empty((len(spot), 3))
        for i, s in enumerate(spot):
            s, n = Vector(s), way[face[i]]
            start, left, hit = s + n * lift, lift * 2.6, None
            for _ in range(4):  # skip faces that look the other way
                got, turn, k, d = tree.ray_cast(start, -n, left)
                if got is None:
                    break
                if turn.dot(n) > .15:
                    hit = got, k
                    break
                start, left = got - n * 1e-4, left - d - 1e-4
            if hit is None:  # a flat face can cut below a rounded surface
                got, turn, k, d = tree.ray_cast(s, n, .08)
                if got is not None and turn.dot(n) > .15:
                    hit = got, k
            if hit is None:  # a window: look inside, as the near level does
                got, turn, k, d = tree.find_nearest(s)
                deep = tree.ray_cast(s, -n, .6) if d > lift else (None,) * 4
                hit = (deep[0], deep[2]) if deep[0] is not None else (got, k)
            where[i], hits[i] = hit
        a, b, c = p[hits, 0], p[hits, 1], p[hits, 2]
        e, g, r = b - a, c - a, where - a
        ee, eg, gg, re, rg = [(m * n).sum(axis=1) for m, n in ((e, e), (e, g), (g, g), (r, e), (r, g))]
        den = np.maximum(ee * gg - eg * eg, 1e-18)
        v, w = ((gg * re - eg * rg) / den).clip(0, 1)[:, None], ((ee * rg - eg * re) / den).clip(0, 1)[:, None]
        texel = sample(picture, uv[hits, 0] * (1 - v - w) + uv[hits, 1] * v + uv[hits, 2] * w)
        x, y = at[:, 0] // fine, size - 1 - at[:, 1] // fine
        np.add.at(total, (y, x), texel)
        np.add.at(count, (y, x), 1)
    known = np.minimum(count, 1)
    return flood(total / np.maximum(count, 1)[..., None], known).round().clip(0, 255).astype(np.uint8)


def smooth_by_angle(obj, degrees):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(degrees))


def build(name):
    q = MODELS[name]
    size = q['skin']
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source / f'{name}.glb'))
    parts = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    high = bpy.context.object
    high.data.transform(Matrix.Rotation(math.radians(q.get('turn', 90)), 4, 'Z') @ high.matrix_world)
    high.parent = None
    high.matrix_world = Matrix()
    low = twin(high)
    m = low.modifiers.new('weld', 'WELD')
    m.merge_threshold = .0006
    apply(low, 'weld')
    visible_only(low)
    whole = twin(low)
    thin(low, q['faces'][0])
    low.data.materials.clear()
    plain = bpy.data.materials.new('plain')
    plain.use_nodes = True
    low.data.materials.append(plain)
    for f in low.data.polygons:
        f.material_index = 0
    while low.data.uv_layers:
        low.data.uv_layers.remove(low.data.uv_layers[0])
    unwrap(low, .004, area_weight=.4)
    smooth_by_angle(low, 50 if 'soft' in q else 38)

    # Chrome has no colour of its own to bake, which would leave it black.
    for m in high.data.materials:
        for node in m.node_tree.nodes:
            if node.type == 'BSDF_PRINCIPLED':
                metal = node.inputs['Metallic']
                for link in list(metal.links):
                    m.node_tree.links.remove(link)
                metal.default_value = 0

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.use_denoising = False
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 3

    def bake(kind, samples, over, **options):
        image = bpy.data.images.new(kind, size, size, alpha=True, float_buffer=True, is_data=True)
        image.generated_color = (0, 0, 0, 0)
        nodes = plain.node_tree.nodes
        slot = next((n for n in nodes if n.type == 'TEX_IMAGE'), None) or nodes.new('ShaderNodeTexImage')
        slot.image = image
        nodes.active = slot
        bpy.ops.object.select_all(action='DESELECT')
        if over:
            high.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        scene.cycles.samples = samples
        bpy.ops.object.bake(type=kind, use_selected_to_active=over, cage_extrusion=.018, max_ray_distance=.05, margin=6, **options)
        px = np.empty(size * size * 4, dtype=np.float32)
        image.pixels.foreach_get(px)
        return px.reshape(size, size, 4)[::-1]

    color = bake('DIFFUSE', 2, True, pass_filter={'COLOR'})
    known = (color[..., 3] > .5).astype(float)
    color = flood(color[..., :3].astype(float), known)
    fine = bake('NORMAL', 1, True, normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Y', normal_b='POS_Z')[..., :3] * 2 - 1
    flat = bake('NORMAL', 1, False, normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Y', normal_b='POS_Z')[..., :3] * 2 - 1
    high.hide_render = whole.hide_render = True
    shade = bake('AO', 24, False)
    used = (shade[..., 3] > .5).astype(float)
    shade = shade[..., 0]
    # where every texel sits on the model
    tree = plain.node_tree
    glow = tree.nodes.new('ShaderNodeEmission')
    where = tree.nodes.new('ShaderNodeNewGeometry')
    out = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
    lift = tree.nodes.new('ShaderNodeVectorMath')
    lift.inputs[1].default_value = (1, 1, 1)
    tree.links.new(where.outputs['Position'], lift.inputs[0])
    tree.links.new(lift.outputs[0], glow.inputs['Color'])
    tree.links.new(glow.outputs[0], out.inputs['Surface'])
    at = bake('EMIT', 1, False) - 1
    z = at[..., 2] / max(v.co.z for v in low.data.vertices)

    rgb = np.where(color <= .0031308, color * 12.92, 1.055 * np.power(np.maximum(color, 1e-6), 1 / 2.4) - .055).clip(0, 1)
    top, bottom = rgb.max(axis=2), rgb.min(axis=2)
    c = np.maximum(top - bottom, 1e-5)
    sat = c / np.maximum(top, 1e-4)
    hue = np.where(top == rgb[..., 0], ((rgb[..., 1] - rgb[..., 2]) / c) % 6, np.where(top == rgb[..., 1], (rgb[..., 2] - rgb[..., 0]) / c + 2, (rgb[..., 0] - rgb[..., 1]) / c + 4)) / 6

    def ramp(a, b, v):
        t = np.clip((v - a) / (b - a), 0, 1)
        return t * t * (3 - 2 * t)

    paint = np.zeros_like(top)
    kind = q.get('paint')
    if kind == 'all':
        paint[:] = 1
    elif kind == 'pale':
        paint = ramp(.50, .64, top) * ramp(.20, .12, sat)
    elif kind:
        if q.get('bare'):  # reds on both sides of nought
            hue = np.where(hue > .9, hue - 1, hue)
        paint = ramp(kind[0] - .03, kind[0], hue) * ramp(kind[1] + .03, kind[1], hue) * ramp(.14, .26, sat)
    light = np.zeros_like(top)
    if 'glow' in q:
        (h0, h1), s0, v0, (z0, z1) = q['glow']
        light = ((hue > h0) & (hue < h1) & (z > z0) & (z < z1)) * ramp(s0 - .06, s0 + .06, sat) * ramp(v0 - .08, v0 + .08, top)
        if name == 'diner':  # the neon tubes along the roof as well
            light = np.maximum(light, ((hue > .84) & (hue < .97) & (z > .45)) * ramp(.30, .42, sat) * ramp(.66, .78, top))
        paint = paint * (1 - light)
    for (z0, z1), dark, lamp, inset in q.get('lamps', ()):  # dark glass becomes a lit window
        on = ((z > z0) & (z < z1) & (np.abs(at[..., 1]) < inset)) * ramp(dark, dark - .1, top)
        glass = np.array(lamp) * (.72 + .28 * np.sin(at[..., :1] * 71 + at[..., 1:2] * 97 + z[..., None] * 40) ** 2)
        rgb = rgb * (1 - on[..., None]) + glass * on[..., None]
        light, paint = np.maximum(light, on), paint * (1 - on)
    if q.get('bare'):
        rgb = rgb * (1 - paint[..., None]) + (top * paint)[..., None]
    if 'mute' in q:
        keep, bright, lean = q['mute']
        lum = (rgb * [.2126, .7152, .0722]).sum(axis=2, keepdims=True)
        toned = (lum + (rgb - lum) * keep) * bright
        if lean is not None:
            to = np.array(colorsys.hsv_to_rgb(lean, .55, 1)).reshape(1, 1, 3)
            to = to / (to * [.2126, .7152, .0722]).sum()
            toned = toned * (1 - .62 * paint[..., None]) + lum * to * bright * .62 * paint[..., None]
        rgb = toned.clip(0, 1)
    # Folds and rivets that the thin model has lost, lit from above, stay as shading.
    crease = 1 + .55 * known * ((fine * [.25, -.2, .75]).sum(axis=2) - (flat * [.25, -.2, .75]).sum(axis=2))
    dim = (.40 + .60 * shade.clip(0, 1)) * crease.clip(.55, 1.4)
    dim = dim + (1 - dim) * light
    rgb = (rgb * dim[..., None]).clip(0, 1)
    alpha = 191 + 64 * paint - 63 * light
    picture = flood(np.dstack([rgb * 255, alpha]), used).round().clip(0, 255).astype(np.uint8)

    scale = q['size']
    levels = []
    middle = Vector((0, 0, .55 * max(v.co.z for v in low.data.vertices)))
    skin = closed_skin(whole, q.get('seal', .011), q.get('solid', False))
    shape = polygons(whole)
    box = np.array([v.co[:] for v in low.data.vertices])
    coarse = closed_skin(whole, q['blunt'], q.get('solid', False)) if 'blunt' in q else skin
    made, grown = [low], []
    for cut, count in zip((skin, coarse), q['faces'][1:]):
        o = twin(cut)
        thin(o, count)
        settle(o, shape, .012)
        grown.append(fit(o, box.min(axis=0), box.max(axis=0)))
        smooth_by_angle(o, 50 if 'soft' in q else 38)
        made.append(o)
    share(made[1], made[2], q['far'])
    small = copy_picture(low, picture, ((made[1], .012), (made[2], .024)), q['far'])
    print('FIT', name, len(skin.data.polygons), grown)
    for o in made:
        p, n, uv = corners(o.data)
        if 'soft' in q:
            around = p - np.array(middle)
            around /= np.maximum(np.linalg.norm(around, axis=1, keepdims=True), 1e-4)
            k = q['soft'] * (p[:, 2:3] > .12)
            n = n * (1 - k) + around * k
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-4)
        levels.append((p * scale, n, uv))
    save(name, levels, picture, small)


def save(name, levels, picture, far=None):
    data = {} if far is None else {'far': far}
    for i, (p, n, uv) in enumerate(levels):
        data[f'p{i}'], data[f'n{i}'], data[f'uv{i}'] = p.astype(np.float32), n.astype(np.float32), uv.astype(np.float32)
    np.savez_compressed(work / f'{name}.npz', color=picture, **data)
    p = levels[0][0]
    info = dict(lo=[round(float(v), 1) for v in p.min(axis=0)], hi=[round(float(v), 1) for v in p.max(axis=0)], faces=[len(l[0]) // 3 for l in levels])
    print('BUILT', name, json.dumps(info), 'paint', round(float((picture[..., 3] > 230).mean()), 3), 'glow', round(float((picture[..., 3] < 150).mean()), 3))


# ---------------------------------------------------------------- street furniture
# Every piece shares one small sheet of flat colours, so all of them together
# cost one picture. '+' marks a light and '*' takes the tint of each copy.
class Piece:
    sheet = {}
    columns = 8

    def __init__(self):
        self.p, self.n, self.uv = [], [], []

    def quad(self, pts, color, normal=None):
        cell = Piece.sheet.setdefault(color, len(Piece.sheet))
        u, v = (cell % Piece.columns + .5) / Piece.columns, 1 - (cell // Piece.columns + .5) / 8
        a, b, c = (Vector(p) for p in pts[:3])
        n = Vector(normal) if normal else (b - a).cross(c - a).normalized()
        for i in range(1, len(pts) - 1):
            for q in (pts[0], pts[i], pts[i + 1]):
                self.p.append(tuple(q))
                self.n.append(tuple(n))
                self.uv.append((u, v))

    def box(self, x, y, z, a, b, c, color, top=None, taper=0):
        """Centred on x and y, standing on z. taper draws the top in."""
        t = 1 - taper
        lo = [(x - a / 2, y - b / 2, z), (x + a / 2, y - b / 2, z), (x + a / 2, y + b / 2, z), (x - a / 2, y + b / 2, z)]
        hi = [(x - a * t / 2, y - b * t / 2, z + c), (x + a * t / 2, y - b * t / 2, z + c), (x + a * t / 2, y + b * t / 2, z + c), (x - a * t / 2, y + b * t / 2, z + c)]
        for i in range(4):
            j = (i + 1) % 4
            self.quad([lo[i], lo[j], hi[j], hi[i]], color)
        self.quad(hi, top or color)
        if z > 1:
            self.quad(lo[::-1], color)

    def drum(self, x, y, z, r, c, color, r2=None, n=10, top=None, lid=True):
        r2 = r if r2 is None else r2
        ring = [(math.cos(i * math.tau / n), math.sin(i * math.tau / n)) for i in range(n)]
        for i in range(n):
            (a, b), (d, e) = ring[i], ring[(i + 1) % n]
            pts = [(x + a * r, y + b * r, z), (x + d * r, y + e * r, z), (x + d * r2, y + e * r2, z + c), (x + a * r2, y + b * r2, z + c)]
            self.quad(pts if r2 > .01 else pts[:3], color)
        if lid and r2 > .01:
            self.quad([(x + a * r2, y + b * r2, z + c) for a, b in ring], top or color)

    def rod(self, a, b, r, color):
        """A square bar. Thick ones are closed, or their ends show as holes."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized() * r
        v = d.cross(u)
        k = [u + v, v - u, -u - v, u - v]
        for i in range(4):
            j = (i + 1) % 4
            self.quad([a + k[i], a + k[j], b + k[j], b + k[i]], color)
        if r > .7:
            self.quad([a + q for q in k[::-1]], color)
            self.quad([b + q for q in k], color)

    def level(self):
        """Soft shading from the piece itself, kept in the fourth normal value."""
        p, n = np.array(self.p, np.float32), np.array(self.n, np.float32)
        tree = BVHTree.FromPolygons([tuple(v) for v in p], [(i, i + 1, i + 2) for i in range(0, len(p), 3)])
        ways = []
        for i in range(24):
            z = (i + .5) / 24
            s = math.sqrt(1 - z * z)
            ways.append(Vector((s * math.cos(i * 2.39996), s * math.sin(i * 2.39996), z)))
        ao = np.ones(len(p), np.float32)
        for i in range(len(p)):
            face = p[i - i % 3:i - i % 3 + 3].mean(axis=0)
            at, normal = Vector(p[i] * .9 + face * .1), Vector(n[i])
            spin = normal.to_track_quat('Z', 'Y')
            open_ = 0
            for w in ways:
                d = spin @ w
                hit = tree.ray_cast(at + normal * .05, d, 14)[0]
                open_ += hit is None and not (d.z < 0 and at.z + d.z * 14 < 0)
            ao[i] = .42 + .58 * open_ / len(ways)
        return p, np.hstack([n, ao[:, None]]), np.array(self.uv, np.float32)


WOOD, PALE, IRON, STEEL, DARK, STONE = '8a5f3e', 'b58a5c', '34343f', '7d8291', '22222b', '9a968f'


def kit():
    made = {}

    def piece(name):
        made[name] = Piece()
        return made[name]

    # A park bench. The front of every piece faces +x.
    o = piece('bench')
    for y in (-13, 13):
        o.box(-1, y, 0, 10, 2, 6.2, IRON)
        o.box(-5.4, y, 6, 1.8, 2, 8.6, IRON)
    for i in range(3):
        o.box(-3.4 + 3.4 * i, 0, 6.2, 2.7, 34, 1.3, WOOD, PALE)
    for i in range(2):
        o.box(-5 - .5 * i, 0, 9 + 3.5 * i, 1.2, 34, 2.8, WOOD, PALE)

    o = piece('bin')
    o.drum(0, 0, 0, 4.4, 1.4, DARK)
    o.drum(0, 0, 1.4, 4.5, 11, '2f5a4a', 5)
    o.drum(0, 0, 9.2, 5.1, 1.4, 'd9a441', lid=False)
    o.drum(0, 0, 12.4, 5.4, 1.6, DARK, 4.2)
    o.drum(0, 0, 14, 2.4, 1.6, DARK, .8)

    o = piece('hydrant')
    o.drum(0, 0, 0, 3.8, 1.4, 'a02c2c')
    o.drum(0, 0, 1.4, 2.6, 7.4, 'd43c34', n=8)
    o.drum(0, 0, 8.8, 3.3, 1.2, 'a02c2c', n=8)
    o.drum(0, 0, 10, 2.7, 2.6, 'd43c34', .9, n=8)
    for a, b in ((0, 3.6), (0, -3.6), (3.6, 0)):
        o.rod((0, 0, 6.6), (a, b, 6.6), 1.3, 'c9c2b4')

    o = piece('mailbox')
    for x, y in ((-3, -3), (3, -3), (-3, 3), (3, 3)):
        o.box(x, y, 0, 1.3, 1.3, 3, DARK)
    o.box(0, 0, 2.6, 9, 9, 10.6, '*4c78c8')
    for i in range(6):
        a, b = math.pi * i / 6, math.pi * (i + 1) / 6
        f = lambda t, y: (4.5 * math.cos(t), y, 13.2 + 4 * math.sin(t))
        o.quad([f(a, -4.5), f(a, 4.5), f(b, 4.5), f(b, -4.5)], '*4c78c8')
    for y in (-4.5, 4.5):
        cap = [(4.5 * math.cos(math.pi * i / 6), y, 13.2 + 4 * math.sin(math.pi * i / 6)) for i in range(7)]
        o.quad(cap if y < 0 else cap[::-1], '*4c78c8')
    o.box(4.6, 0, 13, .5, 6, 1.6, DARK)
    o.box(4.6, 0, 6.4, .5, 5, 4, 'e8e2d0')

    o = piece('bollard')
    o.drum(0, 0, 0, 2.6, 1, DARK, n=8)
    o.drum(0, 0, 1, 1.9, 10, IRON, n=8)
    o.drum(0, 0, 9, 2.1, 1.6, '+ffcf7a', n=8, lid=False)
    o.drum(0, 0, 11, 2.3, 1.8, IRON, .9, n=8)

    o = piece('cafe')
    o.drum(0, 0, 0, 4.6, 1, DARK)
    o.drum(0, 0, 1, .8, 33, 'd8d2c4', n=6)
    o.drum(0, 0, 10.4, 9.4, 1, 'cfc6b4', n=12)
    n = 8
    for i in range(n):
        a, b = i * math.tau / n, (i + 1) * math.tau / n
        color = '*d9574e' if i % 2 else 'f1e6cd'
        o.quad([(19 * math.cos(a), 19 * math.sin(a), 28), (19 * math.cos(b), 19 * math.sin(b), 28), (0, 0, 36)], color)
        o.quad([(19 * math.cos(a), 19 * math.sin(a), 25.6), (19 * math.cos(b), 19 * math.sin(b), 25.6), (19 * math.cos(b), 19 * math.sin(b), 28), (19 * math.cos(a), 19 * math.sin(a), 28)], color)
        o.quad([(19 * math.cos(b), 19 * math.sin(b), 27.9), (19 * math.cos(a), 19 * math.sin(a), 27.9), (0, 0, 35.8)], '7a4a48')
    for t in (.5, 2.6, 4.7):
        x, y = 14 * math.cos(t), 14 * math.sin(t)
        o.box(x, y, 0, 5.4, 5.4, 6.4, IRON, '*d9574e', .1)
        o.box(x + 2.6 * math.cos(t), y + 2.6 * math.sin(t), 6.4, 1.4 + 3.4 * abs(math.sin(t)), 1.4 + 3.4 * abs(math.cos(t)), 6, IRON)

    o = piece('shelter')
    for y in (-27, 27):
        for x in (-8, 8):
            o.box(x, y, 0, 1.8, 1.8, 36, STEEL)
    o.box(1, 0, 36, 23, 62, 2.6, IRON, '565c6b')
    o.box(12.6, 0, 35.4, .8, 62, 3.6, '+8fe6ff')
    o.box(-8, 0, 5, .8, 53, 28, '4f6f86')
    for y in (-13, 0, 13):
        o.box(-7.4, y, 5, .6, 1, 28, STEEL)
    o.box(-3.6, -5, 7.2, 7, 36, 1.4, WOOD, PALE)
    for y in (-20, 10):
        o.box(-3.6, y, 0, 5, 1.6, 7.2, IRON)
    o.box(0, 27, 6, 13, 2, 27, DARK)
    o.box(0, 28.2, 7.6, 10.6, .5, 23.6, '+ffd9a0')
    o.box(0, 25.8, 7.6, 10.6, .5, 23.6, '+ff9fc4')

    o = piece('hedge')
    rng = np.random.default_rng(54)
    nx, ny, nz = 3, 9, 3
    grid = {}

    def leaf(i, j, k):
        if (i, j, k) not in grid:
            jig = rng.uniform(-1.1, 1.1, 3)
            grid[i, j, k] = (-7 + 14 * i / nx + jig[0], -30 + 60 * j / ny + (jig[1] if 0 < j < ny else 0), max(0, 19 * k / nz + (jig[2] if k else 0)))
        return grid[i, j, k]
    greens = ('*3f6b45', '*4b7b4c', '*355c40', '*568a52')
    for j in range(ny):
        for k in range(nz):
            for i in (0, nx):
                s = [leaf(i, j, k), leaf(i, j + 1, k), leaf(i, j + 1, k + 1), leaf(i, j, k + 1)]
                o.quad(s if i else s[::-1], greens[int(rng.integers(0, 3)) + (k == nz - 1)])
        for i in range(nx):
            o.quad([leaf(i, j, nz), leaf(i + 1, j, nz), leaf(i + 1, j + 1, nz), leaf(i, j + 1, nz)], greens[int(rng.integers(1, 4))])
    for i in range(nx):
        for k in range(nz):
            for j in (0, ny):
                s = [leaf(i, j, k), leaf(i + 1, j, k), leaf(i + 1, j, k + 1), leaf(i, j, k + 1)]
                o.quad(s[::-1] if j else s, greens[int(rng.integers(0, 3))])

    # Picket fence, 60 long, running along y.
    o = piece('picket')
    for i in range(9):
        y = -26.7 + 6.67 * i
        o.box(.9, y, 1, 1, 3.6, 13, '*efe9dc')
        for x in (.4, 1.4):
            o.quad([(x, y - 1.8, 14), (x, y + 1.8, 14), (x, y, 16.4)] if x > 1 else [(x, y + 1.8, 14), (x, y - 1.8, 14), (x, y, 16.4)], '*efe9dc')
    for z in (4, 10.4):
        o.box(-.2, 0, z, 1, 60, 1.6, '*d8d0c0')
    for y in (-29, 29):
        o.box(-.4, y, 0, 2.4, 2.4, 17, '*efe9dc')

    o = piece('cone')
    o.box(0, 0, 0, 8, 8, 1, DARK)
    o.drum(0, 0, 1, 3, 3.4, 'f0692c', 2.25, n=8, lid=False)
    o.drum(0, 0, 4.4, 2.25, 2.4, 'f4efe4', 1.7, n=8, lid=False)
    o.drum(0, 0, 6.8, 1.7, 3.6, 'f0692c', .7, n=8)

    o = piece('pots')  # lobster pots and a coil of rope
    for x, y, z in ((0, -7, 0), (0, 7, 0), (0, 0, 8.6)):
        o.box(x, y, z, 11, 12.6, 1, WOOD)
        for i in range(5):
            a = math.pi * i / 5
            b = math.pi * (i + 1) / 5
            f = lambda t, v: (5.4 * math.cos(t), y + v, z + 1 + 7.2 * math.sin(t))
            o.quad([f(a, -6), f(a, 6), f(b, 6), f(b, -6)], '6f5540' if i % 2 else PALE)
        for v in (-6, 6):
            cap = [(5.4 * math.cos(math.pi * i / 5), y + v, z + 1 + 7.2 * math.sin(math.pi * i / 5)) for i in range(6)]
            o.quad(cap if v < 0 else cap[::-1], '43403f')
    o.drum(12, 3, 0, 5, 2.6, 'd8b878', n=9)
    o.drum(12, -8, 0, 2.6, 6.4, '*e85c4a', 1.4, n=7)

    o = piece('newsbox')
    o.box(0, 0, 0, 7, 7, 4.4, DARK, taper=.2)
    o.box(0, 0, 4.4, 8.6, 9, 12, '*d8b13c')
    o.box(4.5, 0, 9, .5, 7, 6, 'dfe6ea')
    o.box(3.4, 0, 16.4, 2, 9, 1.6, '*d8b13c')

    o = piece('meter')
    o.drum(0, 0, 0, .8, 15, STEEL, n=6)
    o.box(0, 0, 15, 3, 4, 5, '5b6478')
    o.drum(0, 0, 20, 2, 2, '5b6478', .8, n=8)
    o.box(1.7, 0, 17.4, .3, 2.6, 1.9, '+9ff0c0')

    o = piece('tub')  # half barrel of flowers
    o.drum(0, 0, 0, 7, 9, WOOD, 8, n=10, top='3a2c26')
    for z in (1.4, 6.4):
        o.drum(0, 0, z, 7.4 + z * .09, 1, IRON, n=10, lid=False)
    for i in range(9):
        a, r = i * 2.4, 2.1 * math.sqrt(i)
        o.drum(r * math.cos(a), r * math.sin(a), 8.6, 2.8, 4.6 + (i * 7 % 4), '4f7f4c', .6, n=6)
        o.drum(r * math.cos(a), r * math.sin(a), 12.2 + (i * 7 % 4), 1.7, 1.5, '*f28cb4', 1, n=6)

    # Traffic signal: a mast by the kerb with an arm over the road along +x.
    o = piece('signal')
    o.drum(0, 0, 0, 3.6, 3, DARK, n=8)
    o.drum(0, 0, 3, 1.9, 108, IRON, 1.5, n=8)
    o.rod((0, 0, 104), (74, 0, 109), 1.3, IRON)
    o.rod((0, 0, 88), (26, 0, 105), .9, IRON)
    for x, z in ((40, 88), (70, 90)):
        o.rod((x, 0, z + 17), (x, 0, z + 21), .6, IRON)
        o.box(x, 0, z, 7, 5, 18, 'd8a83a')
        for y, s in ((2.9, 1), (-2.9, -1)):
            o.box(x, y, z + .6, 6, .6, 16.8, DARK)
            for i, color in enumerate(('2c5a48', '+ffb43c', '5a2a2a')):
                o.box(x, y + .5 * s, z + 2 + 5.2 * i, 3.6, .5, 3.6, color)
    o.box(0, 2.4, 34, 3.4, 2.4, 7, 'd8a83a')
    o.box(12, 0, 91, 21, 1, 6, '2f6a52')

    o = piece('picnic')
    for y in (-11, 11):
        o.rod((-9, y, 0), (4, y, 11), .9, WOOD)
        o.rod((9, y, 0), (-4, y, 11), .9, WOOD)
    for i in range(4):
        o.box(-5.4 + 3.6 * i, 0, 11, 3.1, 34, 1.2, WOOD, PALE)
    for x in (-12, 12):
        o.box(x, 0, 6, 5, 34, 1.2, WOOD, PALE)
        o.rod((x * .6, -11, 6), (x, -11, 6), .7, WOOD)
        o.rod((x * .6, 11, 6), (x, 11, 6), .7, WOOD)

    o = piece('lounger')  # striped deck chair
    for y in (-5, 5):
        o.rod((-8, y, 0), (6, y, 10), .6, PALE)
        o.rod((8, y, 0), (-7, y, 13.5), .6, PALE)
    for i in range(5):
        y = -4 + 2 * i
        c = '*e8685a' if i % 2 else 'f4ead2'
        o.quad([(5.6, y - 1, 9.4), (5.6, y + 1, 9.4), (-1, y + 1, 5.6), (-1, y - 1, 5.6)], c)
        o.quad([(-1, y - 1, 5.6), (-1, y + 1, 5.6), (-7, y + 1, 13.6), (-7, y - 1, 13.6)], c)
        o.quad([(-7.2, y - 1, 13.5), (-7.2, y + 1, 13.5), (-1.2, y + 1, 5.4), (-1.2, y - 1, 5.4)], c)

    o = piece('drums')  # oil drums on a pallet
    for i in range(3):
        o.box(0, -10 + 10 * i, 0, 26, 3, 2, WOOD)
    for i in range(5):
        o.box(-11 + 5.5 * i, 0, 2, 4.4, 26, 1, PALE)
    for x, y, c in ((-6, -6, '*3f7a8c'), (6.4, -5.6, 'a8472e'), (-5.6, 6.6, 'c98f2e'), (6.4, 6.4, '*3f7a8c')):
        o.drum(x, y, 3, 5.7, 15.6, c, n=10, top='4a4a52')
        for z in (7.6, 13):
            o.drum(x, y, z, 6, .9, DARK, n=10, lid=False)

    o = piece('barrier')  # concrete road barrier, 44 long
    for y in (-22, 22):
        side = [(-6, y, 0), (6, y, 0), (6, y, 2.4), (2.6, y, 7), (1.9, y, 14), (-1.9, y, 14), (-2.6, y, 7), (-6, y, 2.4)]
        o.quad(side if y < 0 else side[::-1], STONE)
    for s in (1, -1):
        for (a, b), (c, d), color in (((6, 0), (6, 2.4), STONE), ((6, 2.4), (2.6, 7), STONE), ((2.6, 7), (1.9, 14), STONE)):
            pts = [(s * a, -22, b), (s * a, 22, b), (s * c, 22, d), (s * c, -22, d)]
            o.quad(pts if s > 0 else pts[::-1], color)
        for i in range(3):
            y = -15 + 13 * i
            pts = [(s * 2.75, y, 8), (s * 2.75, y + 5, 8), (s * 2.3, y + 8, 12.6), (s * 2.3, y + 3, 12.6)]
            o.quad(pts if s > 0 else pts[::-1], 'e08a35')
    o.quad([(-1.9, -22, 14), (1.9, -22, 14), (1.9, 22, 14), (-1.9, 22, 14)], 'b4b0a8')

    o = piece('speaker')  # drive-in cinema speaker post
    o.drum(0, 0, 0, 3.4, 1.4, STONE, n=8)
    o.drum(0, 0, 1.4, 1, 21, STEEL, n=6)
    for y in (-3.4, 3.4):
        o.box(0, y, 15, 3.6, 5, 6.4, '*d85a48', taper=.12)
        for z in (16.6, 18.2):
            o.box(1.9, y, z, .3, 3.4, .7, DARK)
    o.drum(0, 0, 22.4, 1.8, 2.4, '+ffcf7a', 1, n=8)

    o = piece('pallets')
    for k in range(5):
        for i in range(3):
            o.box(.8 * (k % 2), -10 + 10 * i, 3.2 * k, 25, 2.6, 2, WOOD)
        for i in range(5):
            o.box(-10.5 + 5.3 * i + .8 * (k % 2), 0, 3.2 * k + 2, 4.2, 25, 1.2, PALE)

    o = piece('sacks')  # grain or cement on a pallet, tied down
    for k in range(3):
        for i in range(2):
            for j in range(3):
                o.box(-6 + 12 * i + (k % 2), -10 + 10 * j, 5.2 * k, 11.4, 9.4, 5, '*c8b48c' if (i + j + k) % 3 else '*b39d76', taper=.12)

    o = piece('chair')  # garden chair
    for x in (-3.4, 3.4):
        for y in (-4, 4):
            o.box(x, y, 0, 1, 1, 6, 'e8e4da')
    o.box(0, 0, 6, 8.4, 9.4, 1.2, '*e8e4da')
    o.box(-4, 0, 7, 1.2, 9.4, 8.6, '*e8e4da')
    for y in (-4.6, 4.6):
        o.box(0, y, 10, 8, 1.2, 1, '*e8e4da')

    o = piece('grill')
    for x, y in ((-3, -3), (3, -3), (0, 4)):
        o.rod((x * 1.5, y * 1.5, 0), (x * .6, y * .6, 9), .6, STEEL)
    o.drum(0, 0, 8, 3.4, 3.4, '*c23b34', 6, n=10)
    o.drum(0, 0, 11.4, 6, 3.6, '*c23b34', 2.4, n=10)
    o.drum(0, 0, 15, .8, 1, DARK, n=6)

    names = list(made)
    for name in names:
        save(name, [made[name].level()], np.zeros((1, 1, 4), np.uint8))
    cell = np.zeros((128, 128, 4), np.uint8)
    for color, i in Piece.sheet.items():
        code, alpha = color[-6:], 128 if color[0] == '+' else 255 if color[0] == '*' else 191
        assert i < 64, 'too many colours'
        # Tinted parts are stored pale, so the tint decides the colour.
        cell[i // 8 * 16:i // 8 * 16 + 16, i % 8 * 16:i % 8 * 16 + 16] = [int(code[j:j + 2], 16) for j in (0, 2, 4)] + [alpha]
    np.savez_compressed(work / 'kit.npz', color=cell, names=np.array(names))
    print('BUILT kit', len(names), 'pieces', len(Piece.sheet), 'colours')


for name in argv[2:]:
    kit() if name == 'kit' else build(name)
