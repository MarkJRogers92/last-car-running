"""Blender 4+ • Build 21 roadside kit, in game units. No downloads.

blender -b --factory-startup --python-exit-code 1 --python tools/build21-landmarks.py -- dist/landmark-meshes.js roadside.blend
The installed low-poly Tripo Rex is read back from the game for scale and staging.
"""
import json
import runpy
import sys
from math import cos, sin, tau, pi
from pathlib import Path

import bpy
from mathutils import Vector

tools = Path(__file__).parent
append = runpy.run_path(str(tools/'build19-landmarks.py'))['append_to_js']
encode = runpy.run_path(str(tools/'export-landmarks.py'))['export_mesh']
dest, blend = map(Path, sys.argv[sys.argv.index('--')+1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Roadside kit • three circuits"
library = {}
steel, blue, brass = '262339', '455478', 'be8754'
gold, white, aqua, pink = '+ffbe54', '+fff0bf', '+50efff', '+ff4b91'


def material(c):
    if c not in bpy.data.materials:
        m = bpy.data.materials.new(c)
        m.diffuse_color = [pow(v/255, 2.2) for v in bytes.fromhex(c.strip('+'))]+[1]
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
        self.f.append(list(range(len(self.v),len(self.v)+len(points))))
        self.v.extend(points)
        self.m.append(c)

    def join(self, rows, colors, caps=True):
        palette = [colors] if isinstance(colors,str) else colors
        for j,(a,b) in enumerate(zip(rows,rows[1:])):
            for i in range(len(a)):
                self.panel([a[i-1],a[i],b[i],b[i-1]],palette[j%len(palette)])
        if caps:
            self.panel(rows[0][::-1],palette[0])
            self.panel(rows[-1],palette[-1])

    def pipe(self, a, b, r, c, end=None, sides=5):
        axis = (Vector(b)-Vector(a)).normalized()
        u = axis.cross(Vector((0,0,1) if abs(axis.z)<.99 else (1,0,0))).normalized()
        v = axis.cross(u)
        self.join([[Vector(pt)+size*(u*cos(i*tau/sides)+v*sin(i*tau/sides)) for i in range(sides)]
                   for pt,size in [(a,r),(b,r if end is None else end)]],c)

    def lathe(self, x,y, profile, colors, n=14):
        self.join([[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n)] for z,r in profile],colors)

    def block(self,x,y,z,w,d,h,c):
        self.join([[(x+i*w/2,y+j*d/2,z+e) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for e in (0,h)],c)

    def finish(self,key,loc):
        mesh = bpy.data.meshes.new(key)
        mesh.from_pydata(self.v,[],self.f)
        palette = list(dict.fromkeys(self.m))
        for c in palette:
            mesh.materials.append(material(c))
        for p,c in zip(mesh.polygons,self.m):
            p.material_index = palette.index(c)
        mesh.validate()
        mesh.update()
        obj = bpy.data.objects.new(key,mesh)
        scene.collection.objects.link(obj)
        obj.location = loc
        obj['asset_id'] = key
        library[key] = encode(obj)
        print(key,len(mesh.polygons),'polygons')
        return obj


# Reassemble the game's Tripo statue in the editable set. Export only the new scenery.
source = dest.read_text().split('"rex":',1)[1].splitlines()[0].rstrip(',')
rex = json.loads(source)
k = Kit()
i = 0
while i<len(rex['f']):
    count, col = rex['f'][i:i+2]
    k.panel([rex['v'][a*3:a*3+3] for a in rex['f'][i+2:i+2+count]],rex['p'][col])
    i += 2+count
o = k.finish('rex',(-1200,0,20))
o.scale = (.468,)*3
o.rotation_euler.z = 1.24
del library['rex']

# Weathered timber railings, backlit fossil eggs and a fern bed around the original Rex.
k = Kit()
for d in [-1,1]:
    k.block(-54,189*d,0,478,13,7,'443438')
    k.block(-54,189*d,7,478,7,4,'+61efd2')
    for x in [-269,-197,91,161]:
        k.lathe(x,d*145,[(0,27),(12,22),(18,26)],['6a5946','93755a'],7)
        for i in range(7):
            a = i*tau/7
            z = 23+9*(i%3)
            k.panel([(x,d*145,12),(x+26*cos(a-.55),d*145+26*sin(a-.55),z),
                     (x+43*cos(a),d*145+43*sin(a),z+11),(x+24*cos(a+.35),d*145+24*sin(a+.35),z)],['419868','83b849','307762'][i%3])
    for j in range(3):
        x,y = -170+j*57,d*(126+24*(j%2))
        k.lathe(x,y,[(0,20),(14,27),(32,23),(45,20),(60,8)],['967548','dbc596','+ffbc4a','f5d897'],7)
k.finish('hatchery',(-1200,0,20))

# The ribs curl above both verges. They are rooted in the existing cliff and pine lots.
k = Kit()
for j,x in enumerate([-218,-109,0,109,218]):
    for d in [-1,1]:
        crest=281-11*abs(j-2)
        path=[(x,d*379,0),(x,d*358,97),(x+4,d*311,173),
              (x+11,d*236,crest-49),(x+19,d*132,crest),(x+34,d*52,crest+12)]
        for i,(a,b) in enumerate(zip(path,path[1:])):
            k.pipe(a,b,29-i*4,['907055','cda779','edd495','ffe4aa','d6a56c'][i],3 if i==4 else 25-i*4,7)
        k.lathe(x,d*377,[(0,42),(43,36),(52,39)],['474451','+56edcf'],8)
        k.pipe((x+1,d*315,169),(x+3,d*306,178),26,'+ffbe54',24,7)
k.finish('ribcage',(0,0,0))

# Basalt wall and split cataract. The surface streaks and splash mist are animated in-game.
k = Kit()
for j in range(11):
    x = (j-5)*51
    z = 217+(j*71)%99
    k.lathe(x,-70,[(0,59),(z-46,44),(z,29),(z+7,27)],['344454','465463','45695e'],6)
    if j in [0,1,5,9,10]:
        k.lathe(x,-19,[(0,36),(z*.58,28),(z*.76,17)],['435563','5c7575'],6)
for j in [-3,-2,-1,1,2,3]:
    x=j*50
    for i in range(3):
        a=x+i*16-24
        t=245+9*cos(j+i)
        for (y,z),(v,h) in zip([(-64,t),(6,t-16),(25,157)],[(6,t-16),(25,157),(57,2)]):
            k.panel([(a,y,z),(a+17,y,z),(a+18,v,h),(a-2,v,h)],['3398b4','+7ee1ed','53cbd8'][i])
k.finish('cascade',(0,-350,0))

# Drive-in double feature • a chromed flying saucer hanging over the back lot.
k = Kit()
k.lathe(0,0,[(0,40),(10,71),(17,77),(43,169),(52,176),(63,159),(80,86),(84,74),(112,64),(136,35),(140,13)],
        [aqua,steel,'544169',pink,'ab8ca5',blue,'+80ffe0','316f83','65c9c4','+99ffed'],24)
for i in range(16):
    x,y = 121*cos(i*tau/16),121*sin(i*tau/16)
    k.lathe(x,y,[(19,7),(25,12),(36,14)],[gold if i%2 else aqua,steel],7)
for d in [-1,1]:
    k.pipe((d*28,0,116),(d*64,0,175),3,steel)
    k.lathe(d*64,0,[(168,6),(177,9),(186,4)],pink,6)
k.finish('saucer',(0,1050,188))

# Roadside diner sculpture with a cherry-red skewer, sesame seeds, lettuce and melted cheese.
k = Kit()
k.lathe(0,0,[(0,68),(11,69),(17,42),(22,39),(31,75),(47,87),(52,85),(58,91),(72,88),(80,92),(87,84),(96,92),(121,80),(135,56),(139,14)],
        [steel,pink,steel,brass,'e69340','ffbd54','80ad3b','773c2a','ffe251','c74335','e18630','f8a947','ffce74','e5a04c'],16)
for j in range(14):
    a = j*2.4
    x,y = cos(a)*(36+j%3*16),sin(a)*(36+j%3*16)
    k.pipe((x-4,y,138-j%3*5),(x+4,y+2,138-j%3*5),2.4,white,2,4)
k.pipe((0,0,130),(0,0,169),4,brass)
k.lathe(0,0,[(153,11),(165,18),(180,13),(184,4)],'ce3146',9)
for d in [-1,1]:
    for i in range(3):
        k.pipe((0,d*80,52+i*19),(0,d*(133+i*17),77+i*23),7,[pink,gold,aqua][i],4,6)
k.finish('burger',(-1200,1050,113))

# Open skylight. Arcade ribs land on the Orbit and Sneakers rooftops.
k = Kit()
for j in range(4):
    x=-153+j*102
    for d in [-1,1]:
        path=[(x,d*305,0 if d<0 else 111),(x,d*305,159),(x,d*224,217),(x,0,278)]
        for i,(a,b) in enumerate(zip(path,path[1:])):
            k.pipe(a,b,11,blue,11,4)
            k.pipe((a[0]-9,a[1],a[2]),(b[0]-9,b[1],b[2]),3,[aqua,pink,aqua][i],3,4)
        for z in [154,163]:
            k.block(x,d*305,z,30,31,5,pink)
for d in [-1,1]:
    for y,z in [(305,156),(224,217),(87,254)]:
        k.block(0,d*y,z,326,10,8,steel)
        k.block(0,d*y,z-4,326,5,4,pink if y==224 else aqua)
    for i in range(7):
        x=-147+i*49
        h=222-13*(i%3)
        k.pipe((x,d*85,255),(x,d*85,h+9),1.4,brass,1.4,4)
        k.lathe(x,d*85,[(h-13,1),(h,10),(h+13,1)],gold if i%2 else pink,4)
k.finish('gallery',(0,2100,0))

# Giant cab-top joystick with a deliberate forward lean and a chrome collar.
k = Kit()
k.lathe(0,0,[(0,106),(12,104),(16,106),(30,96),(38,75),(44,62),(50,45)], [steel,aqua,blue,pink,steel,'9b73c3'],8)
k.pipe((0,0,46),(-33,-7,141),17,'cdd4dc',15,9)
k.pipe((0,0,47),(-8,-2,76),33,steel,21,10)
k.lathe(-36,-8,[(108,24),(126,45),(155,51),(177,44),(192,28),(198,7)],['92204d','d12c62','fc4872','fe7584','ffb896'],12)
for i in range(2):
    k.lathe(0,151-i*302,[(0,36),(15,38),(19,30),(32,27)],[steel,brass,aqua if i else gold],10)
k.finish('joystick',(-1200,2100,126))

append(dest,library)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.clip_end = 20000
        area.spaces.active.region_3d.view_distance = 3200
        area.spaces.active.region_3d.view_location = (-540,930,110)
        area.spaces.active.shading.color_type = 'MATERIAL'
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(blend.resolve()),compress=True)
