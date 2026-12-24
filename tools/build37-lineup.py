"""Draw the garage's strip of side views from the finished car models.

blender -b --factory-startup --python-exit-code 1 --python tools/build37-lineup.py -- WORK_DIR OUT_DIR
Leaves one transparent picture per car, for build37-pack.py to join.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

work, out = map(Path, sys.argv[sys.argv.index('--') + 1:][:2])
out.mkdir(parents=True, exist_ok=True)
PAINT = dict(tapedeck='c72c47', repotruck='dc8735', freesample='437dbe', switchback='72a45a', flatliner='7f4bd6', ironclad='c85a2b', undertow='21b9ae', hotwire='f55938', lastfare='e2b13b', tilt='e43e9a', detention='e3a631')
for name, paint in PAINT.items():
    if not (work / f'{name}.json').exists():
        continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    info, m, t = json.load(open(work / f'{name}.json')), np.load(work / f'{name}-mesh.npz'), np.load(work / f'{name}.npz')
    color = t['color'].astype(np.float32) / 255
    mask = t['mask'][..., :1].astype(np.float32) / 255
    coat = np.array([int(paint[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    shown = color * (1 - mask) + coat * np.clip(color.max(axis=2, keepdims=True) / info['ref'], 0, 1.12) * mask
    n = shown.shape[0]
    image = bpy.data.images.new('skin', n, n)
    image.pixels.foreach_set(np.concatenate([shown.clip(0, 1), np.ones((n, n, 1))], axis=2)[::-1].astype(np.float32).ravel())
    skin = bpy.data.materials.new('skin')
    skin.use_nodes = True
    slot = skin.node_tree.nodes.new('ShaderNodeTexImage')
    slot.image = image
    skin.node_tree.nodes.active = slot

    def add(points, uv=None, tint=None):
        mesh = bpy.data.meshes.new('part')
        mesh.from_pydata(points.tolist(), [], np.arange(len(points)).reshape(-1, 3).tolist())
        if uv is not None:
            mesh.uv_layers.new(name='uv').data.foreach_set('uv', uv.ravel())
            mesh.materials.append(skin)
        else:
            shades = {}
            for f, c in zip(mesh.polygons, tint[::3]):
                key = tuple(c.tolist())
                if key not in shades:
                    q = bpy.data.materials.new('tint')
                    q.diffuse_color = [(v / 255) ** 2.2 for v in key] + [1]
                    shades[key] = len(shades)
                    mesh.materials.append(q)
                f.material_index = shades[key]
        o = bpy.data.objects.new('part', mesh)
        scene.collection.objects.link(o)

    if name in ('lastfare', 'tilt', 'detention'):
        body = m['body'].reshape(-1, 3, 3)[:, [0, 2, 1], :].copy()
        body[:, :, 1] *= -1
        uv = m['uv'].reshape(-1, 3, 2)[:, [0, 2, 1], :].reshape(-1, 2)
        add(body.reshape(-1, 3), uv)
    else:
        add(m['body'], m['uv'])
    rear, front, side = info['axles']
    for x in (rear, front):
        p = m['wheel'] * np.array([info['radius'], info['width'], info['radius']])
        p[:, 1] *= -1
        add((p + np.array([x, -side, info['radius']]))[:, :], tint=m['tint'])
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'TEXTURE'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.exposure = .75
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = 480, 240
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 92
    cam.data.clip_end = 1000
    cam.location = ((info['lo'][0] + info['hi'][0]) / 2, -300, 21)
    cam.rotation_euler = (math.radians(90), 0, 0)
    scene.render.filepath = str(out / f'{name}.png')
    bpy.ops.render.render(write_still=True)
