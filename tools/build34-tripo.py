"""Blender 4+ • Fit the Build 34 Tripo boss vehicles into the game's flat-colour mesh library.

Each GLB is thinned out, its texture is boiled down to a small palette and the
result is scaled to the game. One game unit is 20 mesh units, +x is the front
of the car and z is height above the road.

blender -b --factory-startup --python-exit-code 1 --python tools/build34-tripo.py -- SOURCE_DIR dist/landmark-meshes.js [preview_dir]
"""
import colorsys
import math
import runpy
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

tools = Path(__file__).parent
argv = sys.argv[sys.argv.index('--') + 1:]
source, dest = Path(argv[0]), Path(argv[1])
preview = Path(argv[2]) if len(argv) > 2 else None
append = runpy.run_path(str(tools / 'build19-landmarks.py'))['append_to_js']
encode = runpy.run_path(str(tools / 'export-landmarks.py'))['export_mesh']
U = 20
# length in game units, degrees that turn the front to +x, faces, palette size
CARS = {
    'warden': dict(key='bossWarden', length=84, turn=180, faces=2600, colors=14,
                   # police lamps on the roof edge and the headlights
                   glow=lambda p, h, s, v: (p[2] > 36 and s > .75 and v > .6) or (p[0] > 33 and 12 < p[2] < 24 and v > .7 and s < .3)),
    'surveyor': dict(key='bossSurveyor', length=66, turn=0, faces=1900, colors=14,
                     # headlights and indicators
                     glow=lambda p, h, s, v: p[0] > 24 and 10 < p[2] < 24 and v > .75 and s < .25),
    'kiln': dict(key='bossKiln', length=88, turn=180, faces=2500, colors=14,
                 # the furnace fire behind its grate, and the headlights
                 glow=lambda p, h, s, v: (p[0] < 2 and 18 < p[2] < 44 and s > .6 and v > .72) or (18 < p[0] < 40 and 14 < p[2] < 28 and v > .72 and s < .2)),
}


def srgb(v):
    return np.where(v <= .0031308, v * 12.92, 1.055 * np.power(np.maximum(v, 1e-6), 1 / 2.4) - .055)


def face_colors(mesh, image):
    """Average the texture over each face, sampled well inside its edges."""
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[:, :, :3]
    uv = mesh.uv_layers.active.data
    spots = [(1/3, 1/3, 1/3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6), (.45, .45, .1), (.1, .45, .45), (.45, .1, .45)]
    out = []
    for p in mesh.polygons:
        a, b, c = [np.array(uv[i].uv) for i in list(p.loop_indices)[:3]]
        rgb = []
        for i, j, k in spots:
            u, v = a * i + b * j + c * k
            rgb.append(px[int(v % 1 * (h - 1)), int(u % 1 * (w - 1))])
        out.append(np.median(rgb, axis=0))
    return np.array(out)


def palette_of(rgb, weight, count):
    """Weighted k-means with a fixed start, so every export gives the same file."""
    order = np.argsort(rgb.sum(axis=1))
    centers = rgb[order[np.linspace(0, len(order) - 1, count).astype(int)]].copy()
    # seed vivid colours that a small lamp or beacon would otherwise lose
    vivid = np.argsort(-(rgb.max(axis=1) - rgb.min(axis=1)))[:max(3, len(rgb) // 40)]
    centers[:3] = rgb[vivid[[0, len(vivid) // 2, -1]]]
    for _ in range(40):
        near = ((rgb[:, None] - centers[None]) ** 2).sum(axis=2).argmin(axis=1)
        for i in range(count):
            pick = near == i
            if pick.any():
                centers[i] = np.average(rgb[pick], axis=0, weights=weight[pick])
    return centers, near


library = {}
for name, q in CARS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source / f'{name}.glb'))
    parts = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    image = next(n.image for m in parts[0].data.materials for n in m.node_tree.nodes
                 if n.type == 'TEX_IMAGE' and any(l.to_socket.name == 'Base Color' for o in n.outputs for l in o.links))
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    obj = bpy.context.object
    obj.data.transform(obj.matrix_world)
    obj.parent = None
    obj.matrix_world = Matrix()
    weld = obj.modifiers.new('weld', 'WELD')
    weld.merge_threshold = .0004
    thin = obj.modifiers.new('thin', 'DECIMATE')
    thin.ratio = q['faces'] / max(1, len(obj.data.polygons))
    tri = obj.modifiers.new('tri', 'TRIANGULATE')
    for m in (weld, thin, tri):
        bpy.ops.object.modifier_apply(modifier=m.name)
    mesh = obj.data
    rgb = face_colors(mesh, image)
    area = np.array([p.area for p in mesh.polygons])
    centers, near = palette_of(rgb, area, q['colors'])
    mesh.transform(Matrix.Rotation(math.radians(q['turn']), 4, 'Z'))
    pts = np.array([v.co[:] for v in mesh.vertices])
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    size = q['length'] / (hi[0] - lo[0]) * U
    mesh.transform(Matrix.Scale(size, 4) @ Matrix.Translation(Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))))
    middles = [p.center / U for p in mesh.polygons]
    glows = [bool(q['glow'](m, *colorsys.rgb_to_hsv(*c))) for m, c in zip(middles, rgb)]
    names = []
    for c in centers:
        r, g, b = np.clip(c, 0, 1)
        h, s, v = colorsys.rgb_to_hsv(r, g, b)
        # The game multiplies by night lighting, so lift the paint a little.
        r, g, b = colorsys.hsv_to_rgb(h, min(1, s * 1.08), min(1, v * 1.12 + .03))
        names.append('%02x%02x%02x' % tuple(round(255 * x) for x in (r, g, b)))
    # rivals must keep one name per colour
    mesh.materials.clear()
    slot = {}
    used = dict.fromkeys(('+' if g else '') + names[i] for i, g in zip(near, glows))
    for n in used:
        m = bpy.data.materials.new(n)
        h = n.lstrip('+')
        rgbv = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        m.diffuse_color = [pow(x, 2.2) for x in rgbv] + [1]
        slot[n] = len(mesh.materials)
        mesh.materials.append(m)
        m.name = n
    for p, i, g in zip(mesh.polygons, near, glows):
        p.material_index = slot[('+' if g else '') + names[i]]
        p.use_smooth = False
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    mesh.update()
    for n, i in slot.items():
        if n[0] == '+':
            at = [m for m, p in zip(middles, mesh.polygons) if p.material_index == i]
            print('GLOW', name, n, len(at), 'around', [round(sum(a[k] for a in at) / len(at)) for k in range(3)])
    library[q['key']] = encode(obj)
    dims = (hi - lo) * size / U
    print('BOSS', name, len(mesh.polygons), 'faces', len(slot), 'colours', 'size', [round(float(x), 1) for x in dims], names)
    if preview:
        scene = bpy.context.scene
        scene.render.engine = 'BLENDER_WORKBENCH'
        scene.display.shading.color_type = 'MATERIAL'
        scene.display.shading.light = 'STUDIO'
        scene.view_settings.exposure = 2.2
        scene.render.resolution_x, scene.render.resolution_y = 700, 460
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        scene.collection.objects.link(cam)
        scene.camera = cam
        cam.data.clip_end = 1e5
        for tag, at in dict(front=(130, 90, 75), back=(-140, -80, 75)).items():
            cam.location = Vector(at) * U
            cam.rotation_euler = (Vector((0, 0, 18 * U)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = str(preview / f'{name}-{tag}.png')
            bpy.ops.render.render(write_still=True)
append(dest, library)
