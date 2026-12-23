"""Superseded in Build 53: Undertow and Hotwire now come from tools/build37-cars.py.
Running this again would replace the detailed models with the older simple ones.

Build two original vehicle models and garage portraits.

python3 tools/build52-cars.py dist
Requires numpy and Pillow. The original six packed cars are preserved. Each
polygon uses a colour/normal/mask swatch in a small, lossless texture atlas.
The wheel mesh is the existing rally wheel, scaled to each new vehicle.
"""
import base64
import io
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

out = Path(sys.argv[1])
source = (out / 'car-meshes.js').read_text()
existing = json.loads(source.split('window.LCRCars=', 1)[1].strip().removesuffix(';'))[:6]
strip0 = Image.open(out / 'garage-lineup.webp').convert('RGBA').crop((0, 0, 360, 540))
PALETTE = {
    'undertow': ('21b9ae', '75e8d2'),
    'hotwire': ('f55938', 'ffb078'),
}
STEEL, DARK, RUBBER, CHROME, GLASS = '727b83', '202631', '151a22', 'c8d5d7', '192d3b'
RED, LAMP, GOLD = 'ed4338', 'ffe4a0', 'e4ae60'


def rgb(h):
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))


def unit(v):
    return np.asarray(v, dtype=float) / max(1e-9, np.linalg.norm(v))


def b64(raw):
    return base64.b64encode(raw).decode()


def picture(image):
    b = io.BytesIO()
    image.save(b, 'WEBP', lossless=True, method=6)
    return 'data:image/webp;base64,' + b64(b.getvalue())


class Model:
    def __init__(self, name):
        self.name = name
        self.paint, self.trim = PALETTE[name]
        self.faces = []

    def face(self, pts, color, flag=0, out=None):
        pts = [np.array(p, dtype=float) for p in pts]
        for i in range(1, len(pts)-1):
            tri = [pts[0], pts[i], pts[i+1]]
            n = np.cross(tri[1]-tri[0], tri[2]-tri[0])
            if np.linalg.norm(n) < .0001:
                continue
            n = unit(n)
            if out is not None and np.dot(n, out) < 0:
                tri[1], tri[2] = tri[2], tri[1]
                n = -n
            self.faces.append((tri, n, color, flag))

    def box(self, lo, hi, color, flag=0):
        x, y, z = lo
        X, Y, Z = hi
        v = [(x,y,z),(X,y,z),(X,Y,z),(x,Y,z),
             (x,y,Z),(X,y,Z),(X,Y,Z),(x,Y,Z)]
        for f, n in [((0,1,2,3),(0,0,-1)), ((4,5,6,7),(0,0,1)),
                     ((0,1,5,4),(0,-1,0)), ((3,2,6,7),(0,1,0)),
                     ((0,3,7,4),(-1,0,0)), ((1,2,6,5),(1,0,0))]:
            self.face([v[i] for i in f], color, flag, n)

    def tube(self, a, b, r, color, n=10, r2=None, flag=0):
        a, b = np.array(a), np.array(b)
        d = unit(b-a)
        u = unit(np.cross(d, (0,0,1) if abs(d[2]) < .9 else (0,1,0)))
        v = np.cross(d, u)
        rings = []
        for p, radius in [(a,r),(b,r if r2 is None else r2)]:
            rings.append([p + radius*(u*math.cos(i*math.tau/n)+v*math.sin(i*math.tau/n)) for i in range(n)])
        for i in range(n):
            j = (i+1) % n
            self.face([rings[0][i],rings[0][j],rings[1][j],rings[1][i]],color,flag,
                      (rings[0][i]+rings[0][j])/2-a)
        self.face(rings[0],color,flag,-d)
        self.face(rings[1],color,flag,d)

    def panel(self, corners, color, flag=0, normal=None, inset=.08):
        # A narrow rubber gasket outlines the inset glass.
        self.face(corners, DARK, 0, normal)
        center = np.mean(corners, axis=0)
        n = unit(normal if normal is not None else np.cross(np.array(corners[1])-corners[0],np.array(corners[2])-corners[0]))
        inner = [np.array(p)*(1-inset)+center*inset+n*.08 for p in corners]
        self.face(inner, color, flag, n)

    def shell(self, axle, rad, sections):
        # Cross-sections define a bevelled pressed-steel body. The lower
        # edge rises over the wheel, leaving a real opening around the tyre.
        xs = sorted(set([s[0] for s in sections] +
            [round(a + rad*1.22*math.cos(i*math.pi/12),3) for a in axle for i in range(13)]))
        xs = [x for x in xs if sections[0][0] <= x <= sections[-1][0]]
        rings = []
        for x in xs:
            w, low, shoulder, topw, top = [float(np.interp(x,[s[0] for s in sections],[s[j] for s in sections])) for j in range(1,6)]
            for a in axle:
                dx = abs(x-a)
                r = rad*1.22
                if dx < r:
                    low = max(low, rad + math.sqrt(max(0,r*r-dx*dx))*.91)
            low = min(low, shoulder-.5)
            side = max(low+.15, shoulder-1.4)
            rings.append([(x,-w*.86,low),(x,-w,side),(x,-topw,top),
                          (x,topw,top),(x,w,side),(x,w*.86,low)])
        for i in range(len(rings)-1):
            for j in range(6):
                k=(j+1)%6
                normal=[(0,-1,0),(0,-1,1),(0,0,1),(0,1,1),(0,1,0),(0,0,-1)][j]
                self.face([rings[i][j],rings[i+1][j],rings[i+1][k],rings[i][k]],self.paint,1,normal)
        self.face(rings[0],self.paint,1,(-1,0,0))
        self.face(rings[-1],self.paint,1,(1,0,0))
        for a in axle:
            for side in (-1,1):
                # Thin rolled lip along the opening.
                pts=[]
                for i in range(13):
                    t=math.pi*i/12
                    x=a+rad*1.22*math.cos(t)
                    w=float(np.interp(x,[s[0] for s in sections],[s[1] for s in sections]))
                    z=rad+rad*1.22*math.sin(t)*.91
                    pts.append((x,side*(w+.06),z))
                for a0,b0 in zip(pts,pts[1:]):
                    self.tube(a0,b0,.32,STEEL,6)

    def cabin(self, rear, front, roofrear, rooffront, width, roofwidth, base, roof):
        a=[(rear,-width,base),(front,-width,base),(front,width,base),(rear,width,base)]
        b=[(roofrear,-roofwidth,roof),(rooffront,-roofwidth,roof),(rooffront,roofwidth,roof),(roofrear,roofwidth,roof)]
        for i,n in [(0,(0,-1,0)),(1,(1,0,1)),(2,(0,1,0)),(3,(-1,0,1))]:
            j=(i+1)%4
            self.panel([a[i],a[j],b[j],b[i]],GLASS,4,n,.15)
        self.face(b,self.paint,1,(0,0,1))
        for side in (-1,1):
            x=rear+(front-rear)*.49
            self.tube((x,side*width,base+.1),(x,side*roofwidth,roof-.1),.60,self.paint,8,flag=1)

    def lights(self, rear, front, width, z):
        for side in (-1,1):
            y=side*width
            self.box((rear-.32,y-2.1,z-1.3),(rear+.25,y+2.1,z+1.3),DARK)
            self.box((rear-.48,y-1.65,z-.90),(rear-.31,y+1.65,z+.90),RED,2)
            self.box((front-.2,y-2.0,z-1.3),(front+.35,y+2.0,z+1.3),STEEL)
            self.box((front+.34,y-1.65,z-.9),(front+.52,y+1.65,z+.9),LAMP,2)

    def board(self, side):
        # Long teardrop boards on twin roof racks, with contrasting stringers.
        y=side*6.3
        xs=[(-29,.45,30.2),(-24,2.0,30.0),(-12,2.55,29.5),(4,2.15,29.2),(13,.95,29.4),(16,.08,30.0)]
        rings=[]
        for x,w,z in xs:
            rings.append([(x,y-w,z),(x,y,z+.58),(x,y+w,z),(x,y,z-.4)])
        for a,b in zip(rings,rings[1:]):
            for j in range(4):
                k=(j+1)%4
                self.face([a[j],b[j],b[k],a[k]],self.trim if j<2 else GOLD,0,
                          (0,0,1) if j<2 else (0,0,-1))
        self.face(rings[0],self.trim,0,(-1,0,0))
        self.face(rings[-1],self.trim,0,(1,0,0))
        for a,b in zip(xs,xs[1:]):
            self.tube((a[0],y,a[2]+.59),(b[0],y,b[2]+.59),.12,CHROME,6)

    def wagon(self):
        axle=(-22,22); r=7.5
        self.shell(axle,r,[(-37,15,7,17,13,19),(-32,17,6.2,19,14,21),
          (-19,17.5,6.2,20,14,22),(8,17.2,6.2,20,14,22),
          (24,16.5,7,18.7,13,20),(35,14.5,8,16,12,18),(37,13,9,15,11,17)])
        self.cabin(-32,10,-28,1,13,11,20.2,28.4)
        for side in (-1,1):
            # Armoured side rails, wood-look inset panels and contrasting trim.
            self.box((-16,side*17.4-.18,11), (9,side*17.4+.18,13),DARK)
            self.box((-16,side*17.6-.15,13.5),(10,side*17.6+.15,14.3),self.trim)
            for x in (-14,-7,0,7):
                self.tube((x,side*17.85,11.8),(x,side*18.1,11.8),.33,CHROME,8)
            self.box((-27,side*11-.6,28.0),(5,side*11+.6,28.8),DARK)
            self.board(side)
        for x in (-22,-3):
            self.tube((x,-12,28.9),(x,12,28.9),.46,STEEL)
        self.box((-37.4,-15.2,7),(-35.8,15.2,10),STEEL)
        self.box((35.7,-15.2,7.8),(37.7,15.2,10),STEEL)
        self.lights(-37,37,10,15)
        for z in (11,12.1,13.2,14.3):
            self.box((37.05,-6,z),(37.4,6,z+.35),DARK)
        self.box((-37.6,-4,10.3),(-37.15,4,13.1),CHROME)
        return dict(radius=r,width=7.5,axles=[*axle,14.9],plate=[-37.7,-37.7,11.7],
                    tail=[-37.5,10,15],head=[37.5,10,15])

    def rod(self):
        axle=(-23,23); r=7
        self.shell(axle,r,[(-37,14.5,5.9,13,12,15),(-32,17.1,6,18,14,19),
            (-16,16.7,6,18.7,13,20),(1,15.3,6,17.2,12,18.5),
            (22,12.8,6,15,10.5,16.5),(34,10.4,7,13,9,15),(37,9,8,13,8,14)])
        self.cabin(-29,-2,-25,-9,12,9.2,18.3,27.2)
        # Open hood with exposed intake and layered polished air cleaner.
        self.box((1,-6,17.5),(25,6,19.2),DARK)
        self.box((5,-4.8,19),(18,4.8,23.8),STEEL)
        for x in (6,9,12,15):
            self.box((x,-5.2,21),(x+.55,5.2,23.6),CHROME)
        self.tube((11,0,23.5),(11,0,26.7),4.5,CHROME,20)
        self.tube((11,0,26.7),(11,0,27.5),4.8,DARK,20)
        self.tube((11,0,27.5),(11,0,28.2),4.7,CHROME,20)
        for side in (-1,1):
            y=side*15.5
            self.box((-15,y-.25,8.7),(8,y+.25,10),self.trim)
            # Polished side pipes and short curved headers.
            self.tube((-15,side*18,9.2),(12,side*18,9.2),1.25,CHROME,12)
            self.tube((-15,side*18,9.2),(-18,side*19,10.5),1.25,STEEL,12)
            for x in (0,3.6,7.2,10.8):
                self.tube((x,side*12,17),(x-1,side*18,9.4),.65,STEEL,10)
            # Rear fender shoulder and hot-rod flame-shaped inlay.
            yy=side*16.95
            self.face([(-30,yy,17),(-20,yy,17),(-13,yy,15),(-22,yy,15)],GOLD,0,(0,side,0))
            self.face([(-26,yy+side*.03,16.4),(-20,yy+side*.03,16.4),(-15,yy+side*.03,15.4),(-23,yy+side*.03,15.4)],self.trim,0,(0,side,0))
        self.box((-37.5,-14,7),(-35.8,14,9),STEEL)
        self.box((35.8,-9.5,7),(37.5,9.5,9),CHROME)
        self.lights(-37,37,6.5,12.5)
        for y in np.arange(-5,5.1,1.25):
            self.box((37.08,y,10),(37.4,y+.36,13.8),STEEL)
        self.box((-37.65,-3.7,9.4),(-37.2,3.7,12),CHROME)
        return dict(radius=r,width=7,axles=[*axle,14.3],plate=[-37.7,-37.7,10.7],
                    tail=[-37.5,6.5,12.5],head=[37.5,6.5,12.5])

    def pack(self, meta):
        size, tile = 512, 8
        swatches = {}
        color=Image.new('RGB',(size,size))
        normal=Image.new('RGB',(size,size),(128,128,255))
        mask=Image.new('RGB',(size,size))
        cd,nd,md = map(ImageDraw.Draw,(color,normal,mask))
        rows=[]
        for tri,n,c,flag in self.faces:
            n8=tuple(int(round((v*.5+.5)*255)) for v in n)
            key=(c,n8,flag)
            if key not in swatches:
                i=len(swatches)
                assert i < (size//tile)**2
                x,y=(i%(size//tile))*tile,(i//(size//tile))*tile
                rect=(x,y,x+tile-1,y+tile-1)
                cd.rectangle(rect,fill=rgb(c))
                nd.rectangle(rect,fill=n8)
                md.rectangle(rect,fill=(255 if flag==1 else 0,255 if flag==2 else 0,255 if flag==4 else 0))
                # DOM images upload top row first with UNPACK_FLIP_Y_WEBGL off.
                swatches[key]=((x+tile/2)/size,(y+tile/2)/size)
            uv=swatches[key]
            for p in tri:
                rows.append((*np.round(p*400).astype(int),0,*np.round(np.array(uv)*65535).astype(int)))
        dtype=np.dtype([('p','<i2',3),('pad','<i2'),('uv','<u2',2)])
        verts=np.zeros(len(rows),dtype=dtype)
        for i,r in enumerate(rows):
            verts[i]['p'],verts[i]['uv']=r[:3],r[4:]
        uniq,idx=np.unique(verts.view(np.dtype((np.void,12))),return_inverse=True)
        assert len(uniq)<65536
        points=np.array([p for tri,_,_,_ in self.faces for p in tri])
        meta.update(ref=max(rgb(self.paint))/255,lo=points.min(axis=0).round(2).tolist(),
                    hi=points.max(axis=0).round(2).tolist(),
                    body=[b64(uniq.tobytes()),b64(idx.astype('<u2').tobytes()),len(idx)],
                    wheel=existing[3]['wheel'],color=picture(color),normal=picture(normal),mask=picture(mask))
        print(self.name,len(self.faces),'triangles',len(swatches),'swatches')
        return meta

    def portrait(self):
        # Orthographic three-quarter garage thumbnail, rendered at 3x.
        scale=5
        img=Image.new('RGBA',(360*scale,90*scale))
        draw=ImageDraw.Draw(img)
        eye=unit((.58,-1,.52))
        right=unit(np.cross((0,0,1),eye))
        up=unit(np.cross(eye,right))
        light=unit((.3,-.6,1))
        def project(p):
            return np.array([np.dot(p,right),-np.dot(p,up)])
        flat=np.array([project(p) for tri,_,_,_ in self.faces for p in tri])
        lo,hi=flat.min(axis=0),flat.max(axis=0)
        k=min(330*scale/(hi[0]-lo[0]),78*scale/(hi[1]-lo[1]))
        offset=np.array([180*scale,84*scale])-np.array([(lo[0]+hi[0])/2,hi[1]])*k
        visible=sorted(self.faces,key=lambda f:float(np.dot(np.mean(f[0],axis=0),eye)))
        for tri,n,c,flag in visible:
            if np.dot(n,eye)<-.02:
                continue
            brightness=.57+.42*max(0,float(np.dot(n,light)))
            fill=tuple(min(255,round(v*brightness+9)) for v in rgb(c))+(255,)
            draw.polygon([tuple(project(p)*k+offset) for p in tri],fill=fill)
        # Wheels use the same visual sizes as the mesh in the game.
        for x in ((-22,22) if self.name=='undertow' else (-23,23)):
            r=7.5 if self.name=='undertow' else 7
            y=-18 if self.name=='undertow' else -16
            for radius,col in [(r,RUBBER),(r*.68,CHROME),(r*.53,STEEL),(r*.18,CHROME)]:
                pts=[project((x+radius*math.cos(a*math.tau/32),y-.03, r+radius*math.sin(a*math.tau/32)))*k+offset for a in range(32)]
                draw.polygon([tuple(p) for p in pts],fill=rgb(col)+(255,))
        return img.resize((360,90),Image.Resampling.LANCZOS)


models=[]
for name in PALETTE:
    model=Model(name)
    meta=model.wagon() if name=='undertow' else model.rod()
    models.append((model,model.pack(meta)))
cars=existing+[meta for _,meta in models]
(out/'car-meshes.js').write_text("'use strict';\n// Original vehicle models. Build 37 and Build 52.\nwindow.LCRCars=[\n"+',\n'.join(json.dumps(c,separators=(',',':')) for c in cars)+'\n];\n')
strip=Image.new('RGBA',(360,720))
strip.alpha_composite(strip0)
for i,(model,_) in enumerate(models,6):
    strip.alpha_composite(model.portrait(),(0,90*i))
strip.save(out/'garage-lineup.webp','WEBP',quality=90,method=6)
