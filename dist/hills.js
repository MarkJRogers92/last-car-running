// Lays an arena that was drawn as if flat over ground that rolls. Pure: it
// reads the height map in arenas.js and never changes a match.
(function(root,factory){
 const api=factory(typeof module==='object'?require('./arenas.js'):root.LCRArenas);
 if(typeof module==='object')module.exports=api;else root.LCRHills=api;
})(typeof globalThis==='object'?globalThis:this,function(Arenas){
'use strict';
const landOf=s=>s?.full&&s.hills?.length?s.hills.find(h=>h.kind==='land')?.land||null:null;
// Ground up to here still mirrors the street a little; see surface() in roadgl.js.
const LEVEL=20;
const height=(land,x,y)=>x<land.x||y<land.y||x>land.x+land.w||y>land.y+land.h?0:Arenas.heightOf(land,x,y);
// The same arena with its ground pressed flat, for code that places scenery.
// `own` leads from a pressed prop back to the real one.
const views=new WeakMap();
function level(s){
 if(!landOf(s))return {s,own:p=>p};
 let v=views.get(s);
 if(!v||v.props!==s.props||v.count!==s.props.length){
  const real=new Map(),press=(q,z)=>{const c=Object.create(q,{[z]:{value:0,enumerable:true}});real.set(c,q);return c;};
  const flat=Object.create(s,{hills:{value:[]},props:{value:s.props.map(p=>p.bridge===undefined?press(p,'baseZ'):p)},
   pads:{value:(s.pads||[]).map(p=>press(p,'z'))},portals:{value:(s.portals||[]).map(p=>press(p,'z'))}});
  v={s:flat,own:p=>real.get(p)||p,props:s.props,count:s.props.length};views.set(s,v);
 }
 return v;
}
// Is the ground one flat sheet over these grid cells?
function sheet(q,i0,i1,j0,j1){
 const {z,nx}=q,k=j0*nx+i0,a=z[k],u=z[k+1]-a,v=z[k+nx]-a;
 for(let j=j0;j<=j1+1;j++)for(let i=i0;i<=i1+1;i++)if(Math.abs(a+u*(i-i0)+v*(j-j0)-z[j*nx+i])>.03)return false;
 return true;
}
// Split both sides in one walk. They share the exact same seam until lifted.
function split(pts,d){
 const positive=[],negative=[];
 let p=d(pts[0]);
 for(let k=0;k<pts.length;k++){
  const a=pts[k],b=pts[(k+1)%pts.length],q=d(b);
  if(p>=0)positive.push(a);
  if(p<=0)negative.push(a);
  if(p>0&&q<0||p<0&&q>0){
   const t=p/(p-q),edge=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
   positive.push(edge);negative.push(edge);
  }
  p=q;
 }
 return [positive,negative];
}
function lift(q,pts,emit){
 const raised=new Array(pts.length);
 for(let i=0;i<pts.length;i++){
  const p=pts[i];raised[i]=[p[0],p[1],p[2]+height(q,p[0],p[1])];
 }
 emit(raised);
}
// Cut a face along the grid until each piece lies over one flat triangle, and
// lift it there. A face on level ground stays whole.
const cellIndex=(v,o,n,size)=>Math.max(0,Math.min(n-2,Math.floor((v-o)/size)));
function drape(q,pts,emit){
 if(pts.length<3)return;
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
 for(const p of pts){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}
 const e=1e-4;
 const i0=cellIndex(x0+e,q.x,q.nx,q.cell),i1=Math.max(i0,cellIndex(x1-e,q.x,q.nx,q.cell));
 const j0=cellIndex(y0+e,q.y,q.ny,q.cell),j1=Math.max(j0,cellIndex(y1-e,q.y,q.ny,q.cell));
 if(sheet(q,i0,i1,j0,j1))return lift(q,pts,emit);
 let d;
 if(i1-i0>=j1-j0&&i1>i0){const x=q.x+(i0+i1+1>>1)*q.cell;d=p=>p[0]-x;}
 else if(j1>j0){const y=q.y+(j0+j1+1>>1)*q.cell;d=p=>p[1]-y;}
 else{
  const x=q.x+i0*q.cell,y=q.y+j0*q.cell;d=p=>p[0]-x-(p[1]-y);
  for(const half of split(pts,d))if(half.length>2)lift(q,half,emit);
  return;
 }
 for(const half of split(pts,d))if(half.length>2)drape(q,half,emit);
}
// The ground as triangles, wherever it leaves the old flat level.
function mesh(q){
 const {nx,ny,z,gx,gy,cell}=q,v=new Float32Array(nx*ny*5),order=[];
 for(let k=0;k<nx*ny;k++){v[k*5]=q.x+k%nx*cell;v[k*5+1]=q.y+Math.floor(k/nx)*cell;v[k*5+2]=z[k];
  // Where a bank meets level ground it starts out level, so no line shows.
  if(z[k]){v[k*5+3]=gx[k];v[k*5+4]=gy[k];}}
 // In blocks, so that a view draws only the ones it can see.
 // Keep the same 60-metre culling blocks on the finer mesh.
 const parts=[],side=Math.round(600/cell);
 for(let J=0;J<ny-1;J+=side)for(let I=0;I<nx-1;I+=side){
  const from=order.length;let x0=nx,x1=0,y0=ny,y1=0,top=0;
  for(let j=J;j<Math.min(ny-1,J+side);j++)for(let i=I;i<Math.min(nx-1,I+side);i++){
   const k=j*nx+i,most=Math.max(z[k],z[k+1],z[k+nx],z[k+nx+1]);
   if(!most)continue;
   order.push(k,k+1,k+nx+1,k,k+nx+1,k+nx);
   x0=Math.min(x0,i);x1=Math.max(x1,i+1);y0=Math.min(y0,j);y1=Math.max(y1,j+1);top=Math.max(top,most);
  }
  if(order.length>from)parts.push({from,count:order.length-from,mx:q.x+(x0+x1)*cell/2,my:q.y+(y0+y1)*cell/2,rx:(x1-x0)*cell/2,ry:(y1-y0)*cell/2,z:top,r:0});
 }
 return {verts:v,order:new Uint32Array(order),parts};
}
// What the hills hide from one eye. Rays go out over the land, each keeping the
// steepest rise it has met so far. Anything lower than that, further out, need
// not be drawn. Rises are taken a little low, because land swells between rays.
// `eye` is {x,y,z}, the way it looks {fx,fy}, its pitch {sp,cp}, and how far
// it sees to each side of that {left,right}, for one unit of depth.
const STRIDE=60,STEPS=47,FAN=.025;
let rise=new Float32Array(0),wet=new Float32Array(0);
function outlook(q,eye){
 const {x,y,z,fx,fy,sp,cp}=eye,wide=Math.min(Math.PI,Math.atan(Math.max(eye.left,eye.right)/Math.max(.2,cp))+.25),n=Math.ceil(wide*2/FAN)+1;
 if(rise.length<n*STEPS){rise=new Float32Array(n*STEPS);wet=new Float32Array(n*2);}
 // The part of the view that shows level ground: the only part that mirrors.
 let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
 const show=(d,a,h)=>{
  const along=d*Math.cos(a),depth=along*cp-(h-z)*sp;
  if(depth<4){v0=u0=-Infinity;u1=Infinity;return;}
  const u=d*Math.sin(a)/depth,v=(along*sp+(h-z)*cp)/depth;
  u0=Math.min(u0,u);u1=Math.max(u1,u);v0=Math.min(v0,v);v1=Math.max(v1,v);
 };
 for(let i=0;i<n;i++){
  const a=i*FAN-wide,c=Math.cos(a),s=Math.sin(a),dx=fx*c-fy*s,dy=fy*c+fx*s;
  let most=-Infinity,first=0,last=0;
  for(let k=0;k<STEPS;k++){
   const d=(k+1)*STRIDE,h=height(q,x+dx*d,y+dy*d);
   if(h<LEVEL&&(h-z)/d>=most){first||=d;last=d;}
   most=Math.max(most,(h-4-d*.006-z)/d);
   rise[i*STEPS+k]=most;
  }
  // How far down the eye looks to the last and the first of it. Level road
  // ends somewhere between two steps, or between two rays.
  const near=height(q,x,y)<LEVEL?1:first-STRIDE;
  wet[i*2]=first?(z-LEVEL)/(last+STRIDE):1e9;wet[i*2+1]=first||near===1?z/Math.max(1,near):-1e9;
  if(first)for(const b of [a-FAN,a+FAN]){show(Math.max(1,first-STRIDE),b,0);show(last+STRIDE,b,LEVEL);}
 }
 if(height(q,x,y)<LEVEL){v0=u0=-Infinity;u1=Infinity;}
 return {
  // Is a thing of this radius and top wholly behind a hill?
  hides(tx,ty,r,top){
   const ex=tx-x,ey=ty-y,d=Math.hypot(ex,ey),near=d-r,k=Math.min(STEPS,Math.floor(near/STRIDE))-1;
   if(k<0)return false;
   const a=Math.atan2(ey*fx-ex*fy,ex*fx+ey*fy);
   if(Math.abs(a)>wide)return false;
   const half=Math.asin(Math.min(1,r/d)),need=(top-z)/(top>z?near:d+r);
   for(let i=Math.max(0,Math.floor((a-half+wide)/FAN)),to=Math.min(n-1,Math.ceil((a+half+wide)/FAN));i<=to;i++)if(rise[i*STEPS+k]<need)return false;
   return true;
  },
  // Could a puddle anywhere in view show it? Its likeness hangs as far below
  // the ground as it stands above, and ripples swing it about a little.
  mirrors(tx,ty,r,base,top){
   const ex=tx-x,ey=ty-y,d=Math.hypot(ex,ey),near=d-r;
   if(near<STRIDE)return true;
   const a=Math.atan2(ey*fx-ex*fy,ex*fx+ey*fy),half=Math.asin(Math.min(1,r/d))+.06,low=(z+Math.max(0,base))/(d+r)-.12,high=(z+top)/near+.12;
   if(Math.abs(a)>wide)return true;
   for(let i=Math.max(0,Math.floor((a-half+wide)/FAN)),to=Math.min(n-1,Math.ceil((a+half+wide)/FAN));i<=to;i++)if(wet[i*2]<=high&&wet[i*2+1]>=low)return true;
   return false;
  },
  level:v1>-Infinity?{u0,u1,v0,v1}:null
 };
}
// The land for browsers without WebGL, which sort whole shapes by distance.
// Coarse squares of grass, then the roads over them in small strips, so none
// reaches from in front of a car to behind it.
const GRASS={soil:['#2c493f','#2f4d42'],road:['#343c40','#373f43']},SAND={soil:['#5b3c39','#613f3b'],road:['#45343b','#49373e']},TURF={soil:['#25392f','#283d33'],road:['#31353f','#343843']},CINDER={soil:['#35292b','#3a2d2e'],road:['#3a3338','#3e363b']};
function sketch(q,{s,face,visible,x,y,reach=1500}){
 const look={drivein:SAND,suburbs:TURF,ironworks:CINDER}[s.arena]||GRASS;
 const n=Math.round(100/q.cell),size=q.cell*n,at=(X,Y,up)=>[X,Y,height(q,X,Y)+up],far=(X,Y)=>Math.hypot(X-x,Y-y)>reach;
 const col=v=>Math.max(0,Math.min(q.nx-1,Math.floor((v-q.x)/size)*n)),row=v=>Math.max(0,Math.min(q.ny-1,Math.floor((v-q.y)/size)*n));
 for(let j=row(y-reach);j<Math.min(q.ny-n,row(y+reach));j+=n)for(let i=col(x-reach);i<Math.min(q.nx-n,col(x+reach));i+=n){
  const X=q.x+i*q.cell,Y=q.y+j*q.cell;
  if(far(X+size/2,Y+size/2)||!visible(X+size/2,Y+size/2,size))continue;
  const p=[at(X,Y,0),at(X+size,Y,0),at(X+size,Y+size,0),at(X,Y+size,0)];
  if(!p.some(v=>v[2]>.05))continue;
  const gx=(p[1][2]+p[2][2]-p[0][2]-p[3][2])/2/size,gy=(p[3][2]+p[2][2]-p[0][2]-p[1][2])/2/size;
  face(p,look.soil[(i+j)/n%2?0:1],Math.max(.5,Math.min(1.5,1-gx*1.1+gy*.9)),false,1,190);
 }
 for(const r of s.roads)for(let k=0;k+3<r.pts.length;k+=2){
  const [a,b,c,d]=r.pts.slice(k,k+4),len=Math.hypot(c-a,d-b),m=Math.max(1,Math.round(len/60));if(len<1)continue;
  const u=(c-a)/len,v=(d-b)/len,point=(t,w,up)=>at(a+u*t-v*w,b+v*t+u*w,up);
  const strip=(t,e,l,w,up,...look)=>face([point(t,l,up),point(e,l,up),point(e,w,up),point(t,w,up)],...look);
  for(let i=0;i<m;i++){
   const t=i*len/m,e=(i+1)*len/m,X=a+u*(t+e)/2,Y=b+v*(t+e)/2,h=r.width/2;
   if(far(X,Y)||!visible(X,Y,h+60)||height(q,X,Y)<.05)continue;
   const rise=(point(e,0,0)[2]-point(t,0,0)[2])/(e-t),light=Math.max(.6,Math.min(1.4,1-rise*(u*1.1-v*.9)));
   const lanes=Math.max(1,Math.round(r.width/65));
   for(let w=0;w<lanes;w++)strip(t,e,-h+w*r.width/lanes,-h+(w+1)*r.width/lanes,.4,look.road[i%2?0:1],light,false,1,75);
   if(Math.hypot(X-x,Y-y)>950)continue;
   for(const w of [-h+9,h-9])strip(t,e,w-1.5,w+1.5,.8,'#aeb7a2',light,false,.6,60);
   if(i%2)strip(t,(t+e)/2,-2,2,.8,'#d5cfa9',light,false,.8,60);
  }
 }
}
// A see-through picture of the hills for the maps: light from the top left,
// a paler wash with height and a thin line at every `step` of it.
const steps=70;
function relief(q,n=2){
 const w=(q.nx-1)*n,h=(q.ny-1)*n,data=new Uint8ClampedArray(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=(i+.5)/n,v=(j+.5)/n,a=Math.floor(u),b=Math.floor(v),k=b*q.nx+a,p=u-a,r=v-b;
  const mix=t=>(t[k]*(1-p)+t[k+1]*p)*(1-r)+(t[k+q.nx]*(1-p)+t[k+q.nx+1]*p)*r;
  const z=mix(q.z);if(z<1)continue;
  const gx=mix(q.gx),gy=mix(q.gy),light=(gx+gy)*.9+z*.0005,at=(j*w+i)*4;
  const off=Math.abs(z/steps-Math.round(z/steps))*steps,run=Math.hypot(gx,gy)*q.cell/n;
  const line=z>steps*.5?Math.max(0,1-off/(run*.75+.4)):0;
  const shade=light>0?255:0,alpha=Math.min(.3,Math.abs(light)*.55);
  const all=line*.34+alpha*(1-line*.34);
  data[at]=data[at+1]=data[at+2]=(255*line*.34+shade*alpha*(1-line*.34))/(all||1);data[at+3]=all*255;
 }
 return {w,h,data};
}
return {landOf,height,level,drape,mesh,outlook,sketch,relief};
});
