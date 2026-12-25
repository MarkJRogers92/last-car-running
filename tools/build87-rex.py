"""Blender 5+ • Build 87: a skin for the Fossil Falls T. rex.

The statue keeps the shape, teeth, plates and eyes it has in landmark-meshes.js.
Its flat faces are rounded a little and covered in scales, folds and mottled
colour. The result is saved as SOURCE_DIR/landmark-rex.glb and goes through the
same steps as the Tripo models in tools/build54-props.py. The plain mesh still
casts the shadow and serves Canvas.

blender -b --factory-startup --python-exit-code 1 --python tools/build87-rex.py -- SOURCE_DIR WORK_DIR
Then: python3 tools/build54-pack.py WORK_DIR dist/landmark-models.js LCRLandmarkModels landmark-rex
"""
import importlib.util
import json
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise
from mathutils.bvhtree import BVHTree

spec = importlib.util.spec_from_file_location('build54', Path(__file__).with_name('build54-props.py'))
base = importlib.util.module_from_spec(spec)
argv = sys.argv[sys.argv.index('--') + 1:]
sys.argv = sys.argv[:sys.argv.index('--') + 3]
spec.loader.exec_module(base)


def ramp(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t[:, None]


def rgb(code):
    return np.array([int(code[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def loose(bm):
    """The corners of each separate piece."""
    seen, out = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        shell, todo = [], [v]
        seen.add(v)
        while todo:
            a = todo.pop()
            shell.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    todo.append(b)
        out.append(shell)
    return out


def statue():
    """The pieces of the plain mesh, largest first: (corners, faces, colours)."""
    text = (Path(__file__).parents[1] / 'dist/landmark-meshes.js').read_text()
    q = json.loads(text.split('"rex":', 1)[1].splitlines()[0].rstrip(','))
    spots, at = {}, []
    for i in range(0, len(q['v']), 3):
        at.append(spots.setdefault(tuple(c / 1000 for c in q['v'][i:i + 3]), len(spots)))
    spots = list(spots)
    faces, i = [], 0
    while i < len(q['f']):
        n, color = q['f'][i:i + 2]
        faces.append(([at[k] for k in q['f'][i + 2:i + 2 + n]], q['p'][color].strip('+')))
        i += 2 + n
    root = list(range(len(spots)))

    def top(a):
        while root[a] != a:
            a = root[a]
        return a

    for f, _ in faces:
        for k in f[1:]:
            root[top(k)] = top(f[0])
    pieces = {}
    for f, color in faces:
        pieces.setdefault(top(f[0]), []).append((f, color))
    out = []
    for piece in sorted(pieces.values(), key=len, reverse=True):
        order = {k: n for n, k in enumerate(dict.fromkeys(k for f, _ in piece for k in f))}
        out.append(([spots[k] for k in order], [tuple(order[k] for k in f) for f, _ in piece], [c for _, c in piece]))
    return out


def hide(pts, faces, colors):
    """Round, fold and scale the body. Returns the object and a colour for each corner."""
    mesh = bpy.data.meshes.new('hide')
    mesh.from_pydata(pts, [], faces)
    plain = BVHTree.FromPolygons([Vector(p) for p in pts], faces)
    o = bpy.data.objects.new('hide', mesh)
    bpy.context.scene.collection.objects.link(o)
    # Flat pieces overlap inside the head. One new skin leaves only the outside.
    whole = o.modifiers.new('whole', 'REMESH')
    whole.mode, whole.voxel_size = 'VOXEL', .0042
    base.apply(o, 'whole')
    soft = o.modifiers.new('soft', 'SMOOTH')
    soft.factor, soft.iterations = .5, 5
    base.apply(o, 'soft')
    mesh = o.data
    n = len(mesh.vertices)
    p, way = np.empty(n * 3), np.empty(n * 3)
    mesh.vertices.foreach_get('co', p)
    mesh.vertices.foreach_get('normal', way)
    p, way = p.reshape(-1, 3), way.reshape(-1, 3)
    coarse, fine, cell = np.empty(n), np.empty(n), np.empty(n)

    def under(spot, out):
        """The colour of the old face that shows at a spot."""
        hit = plain.ray_cast(spot + out * .012, -out, .03)[2]
        return colors[plain.find_nearest(spot)[2] if hit is None else hit]

    tint, mouth = np.empty((n, 3)), np.zeros(n, bool)
    for i, q in enumerate(p.tolist()):
        v = Vector(q)
        coarse[i] = noise.noise(v * 15) + .5 * noise.noise(v * 34)
        fine[i] = noise.noise(v * 90)
        d = noise.voronoi(v * 72, distance_metric='DISTANCE')[0]
        cell[i] = d[1] - d[0]
        # The old colours, with their straight edges broken up.
        out = Vector(way[i])
        own = under(v, out)
        near = under(v + noise.noise_vector(v * 42) * .016, out)
        mouth[i] = own == 'c44134'
        tint[i] = rgb(own if mouth[i] or near == 'c44134' else near)
    fold = np.abs(np.sin((p[:, 0] * .78 + p[:, 2] * .62) * 120 + coarse * 2.4)) ** .6 - .6
    neck = np.exp(-((p[:, 0] - .20) / .08) ** 2)
    lift = .0016 * coarse + .0026 * fold * neck + .0019 * (ramp(.0, .22, cell) - .7) + .0006 * fine
    p += way * (lift * np.where(mouth, .2, 1))[:, None]
    mesh.vertices.foreach_set('co', p.reshape(-1))
    mesh.update()
    skin = tint * (1 + .13 * coarse + .08 * fine)[:, None]
    skin = mix(skin, skin * [.80, .92, .84], ramp(.1, .8, coarse))
    skin *= (.74 + .30 * ramp(.0, .20, cell))[:, None]
    skin[mouth] = (tint * (1 + .10 * coarse)[:, None])[mouth]
    return o, skin


def rex():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body, *rest = statue()
    o, skin = hide(*body)
    mesh = o.data
    pts = [tuple(v.co) for v in mesh.vertices]
    faces = [tuple(f.vertices) for f in mesh.polygons]
    tint = [skin[list(f)].mean(axis=0) for f in faces]
    for v, f, colors in rest:
        # Plates and teeth stay to the last; eyes are too small to see that far.
        PARTS.append(((v, f), 1 if len(f) > 11 else 2))
        k = len(pts)
        pts += v
        faces += [tuple(i + k for i in q) for q in f]
        tint += [rgb(c) for c in colors]

    # One picture holds every colour: 32 steps each of red, green and blue.
    whole = bpy.data.meshes.new('rex')
    whole.from_pydata(pts, [], faces)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('rex', whole))
    bpy.data.objects.remove(o)
    image = bpy.data.images.new('hide', 256, 128)
    j, i = np.mgrid[0:128, 0:256]
    code = j * 256 + i
    px = np.stack([(code >> 10) / 31, (code >> 5 & 31) / 31, (code & 31) / 31, np.ones_like(code)], axis=2)
    image.pixels.foreach_set(px.astype(np.float32).reshape(-1))
    image.pack()
    layer = whole.uv_layers.new(name='UVMap')
    rng = np.random.default_rng(87)
    uv = np.empty((len(whole.loops), 2), np.float32)
    for f, c in zip(whole.polygons, tint):
        c = (np.clip(c, 0, 1) * 31 + rng.uniform(-.5, .5)).round().clip(0, 31).astype(int)
        n = int(c[0]) << 10 | int(c[1]) << 5 | int(c[2])
        uv[f.loop_start:f.loop_start + f.loop_total] = ((n % 256 + .5) / 256, (n // 256 + .5) / 128)
    layer.data.foreach_set('uv', uv.reshape(-1))
    m = bpy.data.materials.new('hide')
    m.use_nodes = True
    tex = m.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image, tex.interpolation = image, 'Closest'
    shader = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
    m.node_tree.links.new(tex.outputs['Color'], shader.inputs['Base Color'])
    whole.materials.append(m)
    whole.shade_smooth()
    base.source.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(base.source / 'landmark-rex.glb'), export_format='GLB', export_yup=True)
    print('SKIN', len(pts), len(faces), 'parts', len(PARTS))


PARTS = []
COUNTS = (4200, 1900, 800)
plain_thin = base.thin


def thin(o, count):
    """Thin the hide only: plates, teeth and eyes are few faces already,
    and are the first things the plain way smooths off."""
    level = COUNTS.index(count)
    kept = [shape for shape, last in PARTS if last >= level]
    if level == 0:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        small = [v for s in loose(bm) if len(s) < 80 for v in s]
        bmesh.ops.delete(bm, geom=small, context='VERTS')
        bm.to_mesh(o.data)
        bm.free()
    plain_thin(o, count - sum(len(f) - 2 for _, faces in kept for f in faces))
    pts, faces = [], []
    for v, f in kept:
        k = len(pts)
        pts += v
        faces += [tuple(i + k for i in q) for q in f]
    mesh = bpy.data.meshes.new('parts')
    mesh.from_pydata(pts, [], faces)
    extra = bpy.data.objects.new('parts', mesh)
    bpy.context.scene.collection.objects.link(extra)
    bpy.ops.object.select_all(action='DESELECT')
    extra.select_set(True)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
    o.modifiers.new('tri', 'TRIANGULATE')
    base.apply(o, 'tri')


base.thin = thin
# The body is one sealed skin: there is nothing hidden to remove, and looking for
# it tears the roof of the mouth.
base.visible_only = lambda o: None
base.MODELS['landmark-rex'] = dict(size=468, faces=COUNTS, skin=768, far=256, turn=0, solid=True, soft=1e-4, seal=.006,
                                   glow=((.09, .125), .56, .90, (.88, .95)))
rex()
if '--look' not in argv:
    base.build('landmark-rex')
