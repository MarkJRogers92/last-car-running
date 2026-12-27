// Lays an arena that was drawn as if flat over ground that rolls. Pure: it
// reads the height map in arenas.js and never changes a match.
(function(root,factory){
 const api=factory(typeof module==='object'?require('./arenas.js'):root.LCRArenas);
 if(typeof module==='object')module.exports=api;else root.LCRHills=api;
})(typeof globalThis==='object'?globalThis:this,function(Arenas){
'use strict';
const landOf=s=>s?.full&&s.hills?.length?s.hills.find(h=>h.kind==='land')?.land||null:null;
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
 const at=(i,j)=>q.z[j*q.nx+i],a=at(i0,j0),u=at(i0+1,j0)-a,v=at(i0,j0+1)-a;
 for(let j=j0;j<=j1+1;j++)for(let i=i0;i<=i1+1;i++)if(Math.abs(a+u*(i-i0)+v*(j-j0)-at(i,j))>.03)return false;
 return true;
}
// Keep the part of a face where d(p) is not negative.
function side(pts,d){
 const out=[];
 for(let k=0;k<pts.length;k++){
  const a=pts[k],b=pts[(k+1)%pts.length],p=d(a),q=d(b);
  if(p>=0)out.push(a);
  if(p>0&&q<0||p<0&&q>0){const t=p/(p-q);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);}
 }
 return out;
}
// Cut a face along the grid until each piece lies over one flat triangle, and
// lift it there. A face on level ground stays whole.
function drape(q,pts,emit){
 if(pts.length<3)return;
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
 for(const p of pts){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}
 const e=1e-4,cell=(v,o,n)=>Math.max(0,Math.min(n-2,Math.floor((v-o)/q.cell)));
 const i0=cell(x0+e,q.x,q.nx),i1=Math.max(i0,cell(x1-e,q.x,q.nx)),j0=cell(y0+e,q.y,q.ny),j1=Math.max(j0,cell(y1-e,q.y,q.ny));
 if(sheet(q,i0,i1,j0,j1)){emit(pts.map(p=>[p[0],p[1],p[2]+height(q,p[0],p[1])]));return;}
 let d;
 if(i1-i0>=j1-j0&&i1>i0){const x=q.x+(i0+i1+1>>1)*q.cell;d=p=>p[0]-x;}
 else if(j1>j0){const y=q.y+(j0+j1+1>>1)*q.cell;d=p=>p[1]-y;}
 else{
  const x=q.x+i0*q.cell,y=q.y+j0*q.cell;d=p=>p[0]-x-(p[1]-y);
  for(const half of [side(pts,d),side(pts,p=>-d(p))])if(half.length>2)emit(half.map(p=>[p[0],p[1],p[2]+height(q,p[0],p[1])]));
  return;
 }
 for(const half of [side(pts,d),side(pts,p=>-d(p))])if(half.length>2)drape(q,half,emit);
}
// The ground as triangles, wherever it leaves the old flat level.
function mesh(q){
 const {nx,ny,z,gx,gy,cell}=q,v=new Float32Array(nx*ny*5),order=[];
 for(let k=0;k<nx*ny;k++){v[k*5]=q.x+k%nx*cell;v[k*5+1]=q.y+Math.floor(k/nx)*cell;v[k*5+2]=z[k];v[k*5+3]=gx[k];v[k*5+4]=gy[k];}
 for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const k=j*nx+i;
  if(z[k]||z[k+1]||z[k+nx]||z[k+nx+1])order.push(k,k+1,k+nx+1,k,k+nx+1,k+nx);
 }
 return {verts:v,order:new Uint32Array(order)};
}
// A see-through picture of the hills for the maps: light from the top left,
// a paler wash with height and a thin line at every `step` of it.
const steps=70;
function relief(q,n=3){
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
return {landOf,height,level,drape,mesh,relief};
});
