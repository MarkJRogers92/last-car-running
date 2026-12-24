"""Make the Bus 13 street models, and transparent art for the station.

Decode Tripo's Meshopt inputs with gltf-transform dequantize to INPUT/decoded.
blender -b --factory-startup --offline-mode -Y -P tools/build76-signal.py -- INPUT
python3 tools/build54-pack.py INPUT/packed dist/signal-models.js LCRSignalModels \
    signal-{bus,van,shelter,relay,hydrant,arcade,magnet,fossil,buoy,cinema,beacon,roadblock,cassette}
The four featured PNGs in INPUT/renders can be encoded with cwebp -q 88 -m 6.
"""
import sys
import math
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index('--') + 1:]
folder = Path(args[0])
for sub in ['packed', 'renders']:
    (folder / sub).mkdir(exist_ok=True)
# Longest dimension in game units, angle about the upright axis, max faces.
# +x is down the street. The feet of the model stand at z = 0.
models = {
    'bus': (150, 90, 5500), 'van': (90, 90, 3400), 'shelter': (85, 0, 1900),
    'relay': (43, 0, 1450), 'hydrant': (34, 0, 1350), 'arcade': (42, 0, 1700),
    'magnet': (44, 0, 1600), 'fossil': (42, 0, 1650), 'buoy': (48, 0, 1650),
    'cinema': (44, 0, 1900), 'beacon': (12, 0, 520), 'roadblock': (91, -90, 1150),
    'cassette': (28, -90, 1250), 'laurel': (36, -90, 0), 'boombox': (37, -90, 0)
}


def render(name, obj, material, texture):
    world = bpy.data.worlds.new('Studio')
    s = bpy.context.scene
    s.world = world
    world.use_nodes = True
    sky = world.node_tree.nodes.get('Background')
    sky.inputs[0].default_value = (.85, .88, 1., 1.)
    sky.inputs[1].default_value = 1.32
    s.render.engine = 'CYCLES'
    s.cycles.samples = 40 if name in ('bus', 'laurel', 'cassette', 'boombox') else 5
    s.cycles.use_denoising = s.cycles.samples > 10
    s.cycles.max_bounces = 2
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Standard'
    s.render.resolution_x = s.render.resolution_y = 600 if name in ('laurel', 'boombox', 'cassette', 'bus') else 240
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    target = Vector((0, 0, obj.dimensions.z * .5))
    r = max(obj.dimensions)
    # Broad highlights on the brass and a cool edge on the enamel.
    for at, color, energy in [((-.85, -1.4, 1.85), (1, .87, .65), 55), ((1, .8, .95), (.6, .85, 1), 63)]:
        bpy.ops.object.light_add(type='AREA', location=target+Vector(at)*r)
        lamp = bpy.context.object
        lamp.data.energy = energy*r*r
        lamp.data.color = color
        lamp.data.size = r*1.6
        lamp.rotation_euler = (target-lamp.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.object.camera_add(location=target + Vector((.99 if name == 'bus' else .47, -2.1, .47))*r)
    cam = s.camera = bpy.context.object
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = r*1.24
    cam.data.clip_end = 1600
    cam.rotation_euler = (target-cam.location).to_track_quat('-Z', 'Y').to_euler()
    s.render.filepath = str(folder / 'renders' / (name + '.png'))
    bpy.ops.render.render(write_still=True)


def corners(obj, budget):
    copy = obj.copy()
    copy.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(copy)
    bpy.context.view_layer.objects.active = copy
    copy.select_set(True)
    for kind in ['DECIMATE', 'TRIANGULATE']:
        mod = copy.modifiers.new('reduce', kind)
        if kind == 'DECIMATE':
            mod.ratio = min(1., budget/len(copy.data.polygons))
            mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    mesh = copy.data
    n = len(mesh.loops)
    coords = np.empty(len(mesh.vertices)*3, dtype=np.float32)
    mesh.vertices.foreach_get('co', coords)
    at = np.empty(n, dtype=np.int32)
    mesh.loops.foreach_get('vertex_index', at)
    normal = np.empty(n*3, dtype=np.float32)
    mesh.corner_normals.foreach_get('vector', normal)
    uv = np.empty(n*2, dtype=np.float32)
    mesh.uv_layers.active.data.foreach_get('uv', uv)
    bpy.data.objects.remove(copy, do_unlink=True)
    return coords.reshape(-1, 3)[at], normal.reshape(-1, 3), uv.reshape(-1, 2)


def picture(image, size):
    image.scale(size, size)
    a = np.empty(size*size*4, dtype=np.float32)
    image.pixels.foreach_get(a)
    rgb = a.reshape(size, size, 4)[::-1, :, :3]
    # Blender's byte-backed GLB textures already expose display-space values.
    # Keep the original paint and leave headlights to the WebGL shader.
    if image.is_float and image.colorspace_settings.name == 'sRGB':
        rgb = np.where(rgb <= .0031308, rgb*12.92, 1.055*np.maximum(0, rgb)**(1/2.4)-.055)
    return np.round(rgb.clip(0, 1)*255).astype(np.uint8)


def build(name):
    length, turn, budget = models[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    file = folder / 'decoded' / (name+'.glb')
    if not file.is_file():
        file = folder / file.name
    bpy.ops.import_scene.gltf(filepath=str(file), import_pack_images=True)
    obj, = (o for o in bpy.context.scene.objects if o.type == 'MESH')
    mesh = obj.data
    mesh.transform(Matrix.Rotation(math.radians(turn), 4, 'Z') @ obj.matrix_world)
    if name == 'cassette':
        mesh.transform(Matrix.Rotation(math.pi/2, 4, 'Y'))
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    low = Vector([min(v.co[i] for v in mesh.vertices) for i in range(3)])
    high = Vector([max(v.co[i] for v in mesh.vertices) for i in range(3)])
    off = (low+high)*.5
    off.z = low.z
    mesh.transform(Matrix.Scale(length/max(high-low), 4) @ Matrix.Translation(-off))
    bpy.context.view_layer.update()
    material = obj.data.materials[0]
    img = next(n.image for n in material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image)
    print('signal', name, 'size', [round(x, 1) for x in obj.dimensions], 'texture', img.colorspace_settings.name, img.size[0], flush=True)
    render(name, obj, material, img)
    if not budget:
        return
    data = {}
    for i, faces in enumerate([budget, int(budget*.42), max(110, int(budget*.16))]):
        data['p'+str(i)], data['n'+str(i)], data['uv'+str(i)] = corners(obj, faces)
    size = 768 if name in ('bus', 'van') else 256 if name in ('beacon', 'cassette') else 448
    np.savez_compressed(folder/'packed'/('signal-'+name+'.npz'), color=picture(img, size), far=picture(img, size//3), **data)


for model in args[1:] or models:
    build(model)
