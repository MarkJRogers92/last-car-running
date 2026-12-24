"""Build 77. Run in Blender with --factory-startup -b --python ... -- stunts.blend dist/stunts.js.
Individual local pivots are retained. All the moving pieces use the game's
existing face palette, so Canvas, reflections and the 3D pass share one kit.
"""
import bpy, json, sys
from math import sin,cos,tau
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
parts={}
materials={}
def material(c):
    if c in materials:return materials[c]
    m=bpy.data.materials.new(c)
    h=c.lstrip('+')
    rgb=[(int(h[i:i+2],16)/255)**2.2 for i in [0,2,4]]
    m.diffuse_color=(*rgb,1)
    if c[0]=='+':
        m.use_nodes=True
        node=m.node_tree.nodes.get('Principled BSDF')
        node.inputs['Emission Color'].default_value=(*rgb,1)
        node.inputs['Emission Strength'].default_value=2.0
    materials[c]=m
    return m
class Part:
    def __init__(self):
        self.pts=[];self.faces=[];self.colors=[];self.indices={};self.canvas=[]
    def put(self,p):
        a=tuple(round(x*10) for x in p)
        if a not in self.indices:
            self.indices[a]=len(self.pts);self.pts.append(a)
        return self.indices[a]
    def panel(self,c,*pts):
        ids=list(dict.fromkeys(self.put(p) for p in pts))
        if len(ids)<3:return
        if c not in self.colors:self.colors.append(c)
        self.faces.append((self.colors.index(c),ids))
    def loft(self,rows,colors,ends=True):
        flip=type(colors)==str
        if flip:colors=[colors]
        for i,(a,b) in enumerate(zip(rows,rows[1:])):
            for j in range(len(a)):
                self.panel(colors[i%len(colors)],a[j-1],a[j],b[j],b[j-1])
        if ends:
            self.panel(colors[0],*rows[0][::-1]);self.panel(colors[-1],*rows[-1])
    def block(self,c,x,y,z,w,d,h):
        self.loft([[(x+a*w/2,y+b*d/2,Z) for a,b in [(-1,-1),(1,-1),(1,1),(-1,1)]] for Z in [z,z+h]],c)
    def pipe(self,c,a,b,r,r2=None,n=6):
        d=(Vector(b)-Vector(a)).normalized()
        u=d.orthogonal().normalized()
        v=d.cross(u)
        self.loft([[Vector(p)+(u*cos(i*tau/n)+v*sin(i*tau/n))*radius for i in range(n)] for p,radius in [(a,r),(b,r if r2 is None else r2)]],c)
    def finish(self,name):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(q*.1 for q in v) for v in self.pts],[],[f for c,f in self.faces])
        mesh.update()
        ob=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(ob)
        ob.location=((len(parts)%3)*168,(len(parts)//3)*205,0)
        for c in self.colors:mesh.materials.append(material(c))
        for p,(c,_) in zip(mesh.polygons,self.faces):p.material_index=c
        # Use only the mesh data that survived the Blender round-trip.
        flat=[round(x*10) for v in mesh.vertices for x in v.co]
        fs=[i for p in mesh.polygons for i in [len(p.vertices),p.material_index,*p.vertices]]
        parts[name]=dict(v=flat,p=self.colors,f=fs)
        print(name,len(mesh.vertices),'vertices',len(mesh.polygons),'faces')

ink='201929'; chrome='d1bda1'; mint='+56ffe4'; amber='+ffbe42'; red='+ff3c31'
# An upright coin-op. Recessed CRT with a pixel invader, two buttons and a coin return.
o=Part()
side=[(-13,0),(11,0),(11,22),(16,27),(16,30),(9,33),(4,47),(12,49),(12,56),(-13,56)]
o.loft([[(x,y,z) for x,z in side] for y in [-12,12]],'3b2055')
for d in [-1,1]:
    y=d*12.25
    for z,c in [(3,'f5489b'),(10,'ea8948'),(16,'53e6db')]:
        o.panel(c,(-11,y,z+8),(8,y,z),(8,y,z+3),(-11,y,z+17))
    o.panel(amber,(-8,y,28),(6,y,24),(-2,y,36),(3,y,34),(-9,y,47),(-4,y,33))
o.block(ink,0,0,0,29,25,3)
o.block(ink,12,0,49,2,24,7)
o.block('+fe428f',13.2,0,50,1,21,4.7)
for y in [-7,-3,1,5]:o.block('+ffed9f',14,y,50.3,.7,1.8,3.9)
def screen(x,y):return (9.8-y*.33,x,33+y)
def pixel(a,b,c,d,col):o.panel(col,screen(a,b),screen(c,b),screen(c,d),screen(a,d))
pixel(-10,0,10,14,'10142f')
# Backlit pixel sprite.
for i,row in enumerate(['0010100','0111110','1101011','1111111','1011101','0100010']):
    for j,c in enumerate(row):
        if c=='1':pixel(-6+j*1.8,11-i*1.49,-4.3+j*1.8,12.4-i*1.49,mint)
o.block('e0377d',12,0,30,7,24,1)
o.pipe(ink,(13,-6,31),(13,-6,35),.85)
o.pipe(red,(13,-6,34),(13,-6,36.3),2,1.6)
for y,col in [(5,amber),(8,mint)]:o.pipe(col,(13,y,31),(13,y,32),1.25)
o.block(ink,11.5,0,11,2,9,9);o.block(red,12.7,0,14,1,3,4)
o.finish('cabinet')

# The last two beams of a giant skull are tapering jaws. Cut-outs, tooth
# gaps and a separate hinged suspension make it readable against the sky.
o=Part()
bone='d3ac75';ivory='f8e0ab';dark='74533d';shadow='372e39'
def skullring(x,y,z,h):
    return [(x,dy*y,z+dz*h) for dy,dz in [(1,0),(.72,.86),(0,1),(-.72,.86),(-1,0),(-.7,-.81),(0,-1),(.7,-.81)]]
o.loft([skullring(*v) for v in [(-47,22,14,21),(-30,32,13,32),(-11,35,12,36),(9,25,8,23),(40,21,7,16),(64,14,4,12)]],[dark,bone,ivory,bone,ivory])
o.loft([skullring(*v) for v in [(-26,18,-8,10),(-6,26,-25,7),(18,20,-36,7),(42,12,-45,5)]],bone)
for d in [-1,1]:
    def eye(cx,y,z,rx,rz,c):
        o.panel(c,*[(cx+rx*cos(tau*i/8),d*y,z+rz*sin(tau*i/8)) for i in range(8)])
    eye(-10,35,18,15,16,dark);eye(-10,35.7,18,11,12,shadow)
    eye(-9,36.5,17,4,3,amber);eye(40,22,10,6,4,dark)
    o.pipe(ivory,(-29,d*28,28),(-3,d*34,35),7,4)
    o.pipe(bone,(-26,d*27,-10),(10,d*24,-31),6,4)
    for i in range(8):
        x=5+i*7;y=d*(21-i*.8)
        o.pipe(ivory,(x,y,-3),(x+2,y,-17-3*(i%3)),3.5,.4,4)
        if i<6:o.pipe(ivory,(x-7,y,-27-i*3),(x-6,y,-20-i*2.8),2.6,.25,4)
    for x,y,z in [(-42,13,23),(-29,19,30),(-18,17,39)]:
        o.pipe(bone,(x,y*d,z),(x-12,(y+5)*d,z+21),6,.35,5)
o.finish('skull')

# A broad 1950s fishing launch, cut sheer, two-tone paint and an outboard.
o=Part()
def hull(y,x,z):
    return [(X*x,Y*y,z+f) for X,Y,f in [(-.95,-.74,0),(-.43,-1,0),(.48,-.86,2),(.88,-.45,6),(1,0,9),(.88,.45,6),(.48,.86,2),(-.43,1,0),(-.95,.74,0)]]
o.loft([hull(*v) for v in [(10,46,0),(21,52,13),(22,52,15),(23,52,22),(23.5,52,24)]],['154154','e5cc93','bd3731','ffe5b4'],False)
o.panel('976748',*hull(23.5,52,24))
o.block('574436',-20,0,24,47,37,1)
for x in [-31,-12]:o.block('b37945',x,0,26,12,35,6)
for d in [-1,1]:
    o.panel('5b9caa',(-7,d*17,26),(19,d*17,26),(10,d*17,43),(-7,d*17,43))
    o.pipe(chrome,(-6,d*17,26),(-6,d*17,47),1.1)
    o.pipe(chrome,(19,d*17,26),(10,d*17,47),1.15)
    o.pipe('cc985f',(-46,d*17,26),(15,d*20,27),1.15)
    for i in range(4):
        a=i*tau/4
        o.pipe('ed6026',(-29+6*cos(a),d*23,22+6*sin(a)),(-29+6*cos(a+tau/4),d*23,22+6*sin(a+tau/4)),2)
o.panel('406580',(19,-16,26),(19,16,26),(10,16,44),(10,-16,44))
o.block('ecd199',1,0,44,32,38,3)
o.block('243444',-54,0,7,12,19,24);o.block('587182',-54,0,29,13,20,5)
o.pipe('67554a',(-5,0,47),(-5,0,65),.93)
o.panel('e33826',(-5,0,65),(-21,0,62),(-5,0,57))
o.block(amber,-5,0,47,4,4,3)
o.finish('launch')

# A salvage load composed of the same crushed sedan with two body finishes.
o=Part()
def body(w,l,z,hit):
    return [(x*l,y*w,z+(i%3-1)*hit) for i,(x,y) in enumerate([(-1,-.8),(-.8,-1),(.8,-1),(1,-.8),(1,.8),(.8,1),(-.8,1),(-1,.8)])]
o.loft([body(14,38,1,1),body(19,42,7,1),body(18,41,14,1.8),body(16,37,17,1)],['373236','a83622','cc542c'])
o.loft([body(16,26,16,1),body(13,20,25,2.4),body(14,21,26,2.4)],['302733','c7592c'])
for d in [-1,1]:
    for x in [-27,25]:
        o.pipe('292633',(x,13*d,7),(x,20*d,7),7.7,6.9,9)
        o.pipe('847570',(x,20*d,7),(x,21*d,7),4.5,4.3,7)
    o.pipe('b54026',(-6,d*16,15),(-9,d*12,24),1.5)
    for x in [-42,42]:
        o.block(amber if x>0 else red,x,10*d,10,3,7,4.5)
    for i in range(4):
        o.panel('6b4334',(-12+7*i,19*d,8),(-8+7*i,19.4*d,12),(-6+7*i,19*d,15),(0+7*i,19*d,10))
for x in [-42,42]:
    o.block('a7987b',x,0,5,4,34,4)
o.finish('crushed')

# Freestanding shiplap garage, wide enough for an estate wagon.
o=Part()
o.block('ded2a4',0,0,0,148,71,72)
o.block('55423e',0,-36,0,133,3,64)
o.block('866c5d',0,-38,0,122,2,57)
for i in range(7):
    o.block('eac886',0,-40,1+i*8,119,2,7)
    for x in [-45,-15,15,45]:
        if i==5:o.block('+ffc273',x,-41.5,41,22,1,6)
o.block('644645',0,-41,18,9,3,3)
for d in [-1,1]:
    o.panel('e9cda4',(-78,36*d,72),(78,36*d,72),(0,36*d,106))
    a=(d*81,-43,70);b=(0,-43,108)
    o.panel('794243',a,b,(0,43,108),(d*81,43,70))
    o.pipe('fed69b',a,b,2.6,2.6,4)
    o.pipe('85464a',(70*d,-37,0),(70*d,-37,70),3.5,3.5,4)
    o.block('+ffefaa',70*d,-41,42,5,5,10)
for z in range(81,92,3):o.block('735151',0,-37,z,22,2,1.5)
o.finish('garage')

# The master remains editable in Blender. The release carries just the
# quantised vertex positions, indexed face loops and material palette.
bpy.ops.wm.save_as_mainfile(filepath=str(Path(args[0]).resolve()),compress=True)
Path(args[1]).write_text("// Build 77. Quantised meshes from tools/build77-stunts.py\n'use strict';\nwindow.LCRStunts={\n"+
    ',\n'.join(k+':'+json.dumps(v,separators=(',',':')) for k,v in parts.items())+'\n};\n')
