// Rigged scenery on the simulation clock. Keep the original baked landmark
// until a hinge moves, then draw its parts only for the duration of the fall.
(function(root){
'use strict';
const TAU=Math.PI*2,sat=t=>Math.max(0,Math.min(1,t));
const ink='#27212c',steel='#564855',rust='#9d4332',yellow='#ffc034',red='#ff4921',bone='#ead4a2';
const decoded=new WeakMap();
function geometry(raw){
 let m=decoded.get(raw);if(m)return m;
 const vertices=[],panels=[];
 for(let i=0;i<raw.v.length;i+=3)vertices.push([0,0,0]);
 for(let j=0;j<raw.f.length;){
  const count=raw.f[j++],c=raw.p[raw.f[j++]],pts=[];
  for(let i=0;i<count;i++)pts.push(vertices[raw.f[j++]]);
  const glow=c[0]==='+';
  panels.push({pts,color:'#'+(glow?c.slice(1):c),glow});
 }
 m={vertices,panels};decoded.set(raw,m);return m;
}
// The same drawing tools for a scene laid out from height 0, on ground z high.
function raise(k,z){
 return {...k,cam:{...k.cam,z:k.cam.z-z},face:(pts,...look)=>k.face(pts.map(p=>[p[0],p[1],p[2]+z]),...look),
  box:(x,y,w,h,low,...rest)=>k.box(x,y,w,h,low+z,...rest),halo:(p,...look)=>k.halo([p[0],p[1],p[2]+z],...look),
  sign:(text,x,y,low,...look)=>k.sign(text,x,y,low+z,...look),shade:k.shade&&((x,y,low,...rest)=>k.shade(x,y,low+z,...rest))};
}
const under=(s,x,y)=>root.LCRArenas?.rolling?.(s)?root.LCRArenas.terrainAt(s,x,y).z:0;
// Vertices and face loops are reused. The two renderers consume the
// transformed points immediately, before the next instance is placed.
function prop(k,key,x,y,z,a=0,tip=0,scale=1,squash=1,shade=1,paint){
 const m=root.LCRStunts?.[key];if(!m)return;
 const {vertices,panels}=geometry(m);
 const c=Math.cos(a),s=Math.sin(a),ct=Math.cos(tip),st=Math.sin(tip),h=.1*scale;
 for(let i=0,j=0;i<vertices.length;i++,j+=3){
  const p=vertices[i],u=m.v[j]*h,v=m.v[j+1]*h,w=m.v[j+2]*h*squash;
  const D=v*ct-w*st;
  p[0]=x+u*c-D*s;p[1]=y+u*s+D*c;p[2]=z+v*st+w*ct;
 }
 for(const f of panels){
  const [p,q,r]=f.pts,ux=q[0]-p[0],uy=q[1]-p[1],uz=q[2]-p[2],vx=r[0]-p[0],vy=r[1]-p[1],vz=r[2]-p[2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const light=f.glow?1.12:.68+Math.abs(nz*.79+nx*.36-ny*.35)/Math.max(.01,Math.sqrt(nx*nx+ny*ny+nz*nz))*.52;
  k.face(f.pts,paint?.[f.color]||f.color,light*shade,false,1,0,f.glow&&shade>.7);
 }
}
function beam(k,p,q,r,color,lit=false){
 const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],x=k.cam.x-p[0],y=k.cam.y-p[1],z=k.cam.z-p[2];
 const a=dy*z-dz*y,b=dz*x-dx*z,c=dx*y-dy*x,u=r/Math.max(.001,Math.hypot(a,b,c));
 const side=(p,t)=>[p[0]+a*t,p[1]+b*t,p[2]+c*t];
 k.face([side(p,u),side(q,u),side(q,-u),side(p,-u)],color,.94,false,1,0,lit);
}
function stripe(k,x,y,w,h,z,speed=0){
 const line=(x,y,X,Y,color,a)=>k.face([[x,y,z],[X,y,z],[X,Y,z],[x,Y,z]],color,1,false,a,-1,true);
 line(x-w,y-h,x+w,y+h,red,.12+speed*.1);
 for(const d of [-1,1]){
  line(x-w,y+d*h-4,x+w,y+d*h+4,ink,.95);line(x+d*w-4,y-h,x+d*w+4,y+h,ink,.95);
  for(let j=-w;j<w-9;j+=29)line(x+j,y+d*h-3,x+j+13,y+d*h+3,yellow,.96);
  for(let j=-h;j<h-9;j+=29)line(x+d*w-3,j+y,x+d*w+3,j+y+13,yellow,.96);
 }
}
function warning(q,k,alarmed,age){
 const {x,y,w,h,z,tx,ty,pin}=q;
 const {s,time,sign,halo,calm}=k;
 if(alarmed){
  if(age>=0){
   if(q.arena==='pier'&&age<2.46){
    for(let i=0;i<2;i++){
     const b=root.LCRCollapse.boat(q,i,time);
     if(b.t<.92)beam(k,[b.x,b.y,z+1],[3245,2060+i*105+(i?119:-119),z+1],3.2,yellow,true);
    }
   }
   return;
  }
  const pulse=calm?.55:.5+.5*Math.sin(time*10);
  stripe(k,x,y,w,h,z+1.5,pulse);
  if(q.arena==='pier')stripe(k,3354,2108,106,146,z+1.5,pulse);
  for(const a of [-1,1])for(const b of [-1,1])halo([x+w*a,y+h*b,z+14],49,red,.42+pulse*.38);
  sign('CLEAR!  '+(-age).toFixed(1),x,y,z+84,'#ffbc44',1.48,null,1040,undefined,28);
  return;
 }
 const rise=q.arena==='suburbs'?113:q.arena==='drivein'?93:77;
 const at=pin.z+rise,dy=calm?0:Math.sin(time*3.15)*2.3;
 const u=tx,v=ty,r=16;
 for(const h of [-1,1]){
  const px=u+k.R[0]*r*h,py=v+k.R[1]*r*h;
  beam(k,[px,py,at+dy],[u,v,at-12+dy],2.9,ink);
  beam(k,[px,py,at+2+dy],[u,v,at-10+dy],1.9,yellow,true);
 }
 halo([tx,ty,at-18],30,red,.32);
 const action=root.LCRCollapse.prompt(s);
 if(action||q.arena!=='drivein')sign(action||'COLLAPSE',tx,ty,at+11,'#ffc947',1.18,s.props,700,undefined,20);
}
function movingLandmark(q,k,t){
 const item=k.s.structures?.find(it=>it.mesh===q.mesh);
 if(!item||!root.LCRStreets?.placed||!t)return;
 const {x,y,z}=item,park=q.arena==='fossil',home=q.arena==='suburbs';
 // On real hills a landmark's own height is measured from the ground under it.
 const low=under(k.s,x,y);
 if(low)k=raise(k,low);
 if(t>=1&&!home&&q.mesh!=='mast')return;
 // Each bank of ribs has its own hinge. The taller centre bones break
 // slightly later, carrying the backbone to the pavement.
 if(park){
  const rig=[];
  for(let i=0;i<5;i++){
   const u=sat((t-.038*i)/.848),a=1.16*u*u;
   rig.push([Math.sin(a),Math.cos(a),u]);
  }
  for(const f of root.LCRStreets.placed(item)){
   // The backbone and the skull come down on their own, in fossil().
   if(f.pts.every(p=>Math.abs(p[1]-y)<71))continue;
   const [sn,cs,u]=rig[Math.max(0,Math.min(4,Math.round((f.pts[0][0]-x)/109)+2))];
   if(u>=1)continue;
   const points=f.pts.map(([X,Y,Z])=>{
    const side=Y>y?1:-1,d=379-Math.abs(Y-y);
    return [X+u*12,y+side*(379-d*cs-Z*sn),Math.max(1,Z*cs-d*sn)];
   });
   k.face(points,f.color,f.brightness,false,1,f.bias,f.lit);
  }
 }else if(q.mesh==='mast'){
  // It goes over in one piece, faster as it goes, and folds flat on the road.
  const a=1.5708*t*t,c=Math.cos(a),n=Math.sin(a),flat=t>.94?1-.72*sat((t-.94)/.06):1;
  for(const f of root.LCRStreets.placed(item)){
   const pts=f.pts.map(([X,Y,Z])=>{const h=Z-z,w=X-x;return [x+w*c+h*n,Y+a*a*h*.012*Math.sin(h*.03),Math.max(k.s.hills?.length?0:.7,z*(1-t)+(h*c-w*n+14*n)*(h>40?flat:1)+.7)];});
   k.face(pts,f.color,f.brightness,false,1,f.bias,f.lit&&(t<.9||k.quiet||Math.sin(k.time*23)>.4));
  }
 }else if(home){
  // Fold the original gables into the porch. Foundation and chimney
  // rubble stay on the existing plinth, away from the clear roadway.
  const a=t*t,shrink=1-a*.84;
  for(const f of root.LCRStreets.placed(item)){
   const pts=f.pts.map(([X,Y,Z])=>{
    const d=Z-z,rake=(X-x)/100;
    return [X+a*d*.14,Y-a*d*.58,z+Math.max(0,d*shrink+a*(rake*8+Math.sin(X*.07+Y*.12)*7))];
   });
   k.face(pts,f.color,f.brightness*(1-.46*a),false,1,f.bias,false);
  }
 }else{
  const a=t*t;
  for(const f of root.LCRStreets.placed(item)){
   const pts=f.pts.map(([X,Y,Z])=>[X+(Y-y)*a*.14,Y-a*(Y-y)*.45,Math.max(.8,Z*(1-a)+a*8*Math.sin(X*.05))]);
   k.face(pts,f.color,f.brightness*(1-.43*a),false,1,f.bias,f.lit&&t<.44);
  }
 }
}

const cool={'#a83622':'#26677b','#cc542c':'#3d8785','#c7592c':'#56a094'};
const blue={'#bd3731':'#3399a6','#154154':'#182a52'};
function gallery(q,k,t,age,hidden){
 const {x,y,tx,ty}=q;
 if(!hidden){
  const impact=k.time-q.warnedAt,fire=q.warnedAt!==null&&impact>=0;
  if(!fire){
   prop(k,'cabinet',tx,ty,0,Math.PI-.24,0,1.31);
   k.shade?.(tx,ty,0,0,28,23,.48);
  }else if(!k.quiet&&impact<.84){
   prop(k,'cabinet',tx+24*impact,ty+59*impact,8+120*impact-126*impact*impact,2.9+impact,impact*3,1.23,1,.57);
  }
 }
 // A glass record shop above the walkway. Drop each pane from its own
 // top rail and leave two splintered display bays against the shop wall.
 const a=t*t;
 for(const s of [-1,1]){
  const X=x+s*97,Y=y+282,col=s===1?'#53ebf4':'#ff66a7';
  if(!t||t<1){
   for(let j=-2;j<=2;j++){
    const l=X+j*32-15,r=l+30,ph=sat(a*(1.2-.08*j));
    const b=Y-ph*(146+26*j),h=103-ph*94;
    k.face([[l,b,Math.max(.8,26-ph*78)],[r,b,Math.max(.8,26-ph*78)],[r,Y,h],[l,Y,h]],'#39798f',.8,false,.73);
    beam(k,[l,b,Math.max(1,26-ph*78)],[l,Y,h],1.74,'#6f6d7e');
    beam(k,[l,Y-2,h],[r,Y-2,h],2.2,col,true);
   }
   const l=[X-82,Y-a*165,122-a*119],r=[X+82,Y-a*196,122-a*108];
   beam(k,l,r,14,ink);beam(k,[l[0],l[1]-4,l[2]+9],[r[0],r[1]-4,r[2]+9],2,col,true);
   if(t<.3)k.sign(s>0?'HI-FI':'PLAY AGAIN',X,Y-7,122-a*119,col,1.42,null,1110);
  }
  if(t<1)prop(k,'cabinet',X,Y-6-a*65,5+a*13,-Math.PI*.5,-a*s*1.35,1.02,1,1-.45*a);
  else k.box(X-47,Y-6,93,10,0,13,steel);
 }
 if(age>=0&&age<1.3&&!k.calm)for(let j=0;j<14;j++){
  const u=j*2.39,r=(age+.24)*131;
  k.halo([x+Math.sin(u)*r,y+Math.cos(u)*r,7+Math.max(0,age*(164+j*4)-160*age*age)],14,j%2?'#ff2d81':'#54fff4',.75*sat(1.4-age));
 }
}
function fossil(q,k,t,age){
 const {x,y}=q;
 if(t>=1){
  // A broad jaw settles at the edge of the lane.
  prop(k,'skull',x-156,y+249,19,Math.PI-.55,.15,.64,.54,.7);
  for(let i=-2;i<=2;i++)for(const d of [-1,1]){
   const X=x+109*i;
   beam(k,[X+23,y+d*333,3],[X-34,y+d*284,35],12,bone);
   beam(k,[X-34,y+d*284,35],[X+10,y+d*207,3],8,'#cb9968');
  }
  return;
 }
 const a=t*t,r=1-a;
 const z=286-231*a;
 // The backbone starts exactly where it stood, over the five arches, and its
 // fins lean over to alternate sides as it drops.
 for(let i=-6;i<7;i++){
  const X=x+31+36.33*i,h=z-13*(i/6)**2*r;
  beam(k,[X-17,y,h],[X+17,y,h],14,bone);
  beam(k,[X+1,y,h+10],[X-11,y+(i&1?-34:34)*a,h+61-24*a],6,'#cbb082');
 }
 beam(k,[x-187,y,z-13*r],[x-256+103*a,y+30*a,z-44*r],11,bone);
 prop(k,'skull',x-320+103*a,y+34*a,z-54*r,Math.PI-.35*t,t*.72,1.45-.16*t);
 const tail=j=>[x+249+j*35,y+j*j*.9*t,Math.max(5,z-13*r-4.2*j**1.6)];
 for(let j=0;j<5;j++)beam(k,tail(j),tail(j+1),12-j*1.65,bone);
}
function gantry(q,k,t,age){
 const {x,y}=q;
 // Extend the existing gantry over the service lane, anchored inside
 // the foundry walls so its feet never create an invisible collision.
 for(const d of [-1,1]){
  const Y=y+31*d;
  beam(k,[2880,Y,257],[3680,Y,257],8,rust);
  beam(k,[2880,Y,311],[3680,Y,311],7,'#b95934');
  for(let i=0;i<10;i++)beam(k,[2880+i*80,Y,i%2?257:311],[2960+i*80,Y,i%2?311:257],4,'#b08754');
  beam(k,[2880,Y,21],[2880,Y,304],14,steel);
 }
 k.box(x-49,y-43,98,86,240,44,ink);
 for(let i=0;i<4;i++)k.box(x-42+i*23,y-45,11,92,243,21,yellow);
 const blink=k.calm?.6:.75+.16*Math.cos(k.time*5);
 k.halo([x,y,245],68,red,blink);
 const u=t*t,v=Math.min(1,Math.max(0,age)*2.2),z=123-116*u;
 for(const d of [-1,1])beam(k,[x+d*35,y,250],[x+d*35,y,193+25*u],2.6,'#d2b59f');
 if(t<.35)for(const j of [-1,1])for(const d of [-1,1])beam(k,[x+40*j,y+15*d,182],[x+45*j,y+57*d,z],1.85,'#b4a795');
 k.box(x-59,y-32,118,64,180+24*u,16,'#79533d');
 k.box(x-60,y-33,120,66,178+24*u,5,t?ink:'#64dce9');
 for(const j of [-1,0,1]){
  const X=x+(u*50+v*69)*j,Y=y+j*(41+v*47),h=z+(1-u)*(1-Math.abs(j))*24;
  prop(k,'crushed',X,Y,h+9*v,.11+j*(u*.46+v*.52),j*(u*.35+v*.47),1.14,1-v*.69,1-.37*v,j?undefined:cool);
  k.shade?.(X,Y,.2,.1,62,29,.34-.2*(1-u));
 }
}
function terrace(q,k,t,age,hidden){
 if(hidden)return;
 const a=t*t,X=q.tx,Y=q.ty,z=q.pin.z,h=1-a*.93;
 prop(k,'garage',X+87,Y-49*a,z,.044*a,-.39*a,1,h*.88,1-a*.34);
 const left=X-189;
 for(let i=0;i<15;i++){
  const x=left+i*13,drop=a*(58+i*5),top=z+32*h;
  const front=Y-22-drop;
  k.face([[x-5,Y-22,z],[x+5,Y-22,z],[x+5,front,top],[x,front,top+6*h],[x-5,front,top]],i%3?'#dbc4a7':'#ab896c',.91);
 }
 for(const d of [9,24])beam(k,[left,Y-19,z+d*h],[X-4,Y-19-a*80,z+d*h],3.7,'#936c51');
 if(t<1){
  const u=q.tx-85;
  k.box(u-3,Y-32,6,6,z,41,'#533839');
  k.box(u-12,Y-40,24,18,z+36,12,'#ab3726');
  k.box(u-11,Y-41,22,3,z+37,3,red);
 }
}
function dock(q,k,t,age){
 const {x,y}=q,X=x+113;
 // The outer pontoon peels off the fixed through-road. Slats roll into
 // the water in order, with two launches sliding across the remaining deck.
 for(let i=0;i<16;i++){
  const a=sat(1.32*t-.32*i/15),u=a*a,Y=y-169+i*22;
  beam(k,[X-10,Y,59-u*56],[X+115,Y,62-u*67],10,i%2?'#80543f':'#b08056');
  if(i%4===0)beam(k,[X+101,Y,0],[X+101+53*u,Y,99-u*82],8,'#5b4b3b');
 }
 for(let i=0;i<2;i++){
  let pose={x:3729,y:2060+105*i,z:94,a:Math.PI+(i?-1:1)*.26,t:-1};
  if(q.fellAt!==null&&age>=0){
   const b=root.LCRCollapse.boat(q,i,k.time);if(b.t>1.37)continue;
   pose=b.t<0?{...pose,x:3670}:b;
  }else pose.x-=t*59;
  const {x:X,y:Y,z,a}=pose;
  if(t<1)for(const side of [-1,1]){
   const h=35*(1-t*t);
   k.box(X+side*21-5,Y-24,10,48,59-t*33,h,'#5d3a28');
   beam(k,[X+side*21,Y-24,59-t*33+h],[X-side*21,Y-24,59-t*33],2,'#967249');
  }
  if(!(k.quiet&&pose.t>=1))prop(k,'launch',X,Y,z,a,k.calm?0:.08*Math.sin(k.time*3+i)+sat(pose.t-1)*1.8,.93,1,1,i?blue:undefined);
  if(pose.t>0&&pose.t<1)k.shade?.(X,Y,60,a,52,24,.47);
 }
}

function switchgear(q,k){
 const {tx:x,ty:y,pin:{z}}=q;
 k.box(x-18,y-18,36,36,z,8,steel);
 k.box(x-15,y-15,30,30,z+8,31,'#bc361d');
 k.box(x-16,y-16,32,32,z+35,5,ink);
 k.box(x-6,y-6,12,12,z+40,9,red);
 for(const d of [-1,1]){
  for(const i of [-10,0,10]){
   k.box(x+i-2.5,y+d*15-1,5,2,z+10,12,yellow);
   k.box(x+d*15-1,y+i-2.5,2,5,z+10,12,yellow);
  }
  k.box(x-13,y+d*15-1,26,2,z+30,2,yellow);
  k.box(x+d*15-1,y-13,2,26,z+30,2,yellow);
 }
 k.halo([x,y,z+46],30,red,.73);
}
function rubble(q,k,age){
 const {x,y,z,w,h}=q,park=q.arena==='fossil',home=q.arena==='suburbs';
 const metal=park?bone:home?'#cf9873':q.arena==='mall'?'#b294b2':ink;
 const u=k.quiet?3:Math.min(age,3);
 const pieces=k.calm?13:29;
 const far=Math.hypot(x-k.cam.x,y-k.cam.y)>760;
 for(let i=0;i<(far?7:pieces);i++){
  const a=i*2.399,spread=.16+.79*k.chance(i+.75),X=x+w*Math.cos(a)*spread,Y=y+h*Math.sin(a)*spread;
  const Z=z+.5+(u>=3?0:k.toss(u,53+97*k.chance(i*4),9));
  const size=5+k.chance(i*3.8)*14;
  k.scrap(X,Y,Z,size,a+u*1.15,Z>z+1?u*5:.066,i%3?metal:steel,1,i);
 }
 if(!k.puff||k.quiet||age>1.85||far)return;
 for(let i=0;i<(k.calm?3:7);i++){
  const dt=u-i*.031;if(dt<0)continue;
  const a=i*2.4,px=x+w*.85*Math.sin(a),py=y+h*.85*Math.cos(a);
  const wave=dt*.58;
  k.puff(1,10+wave*46,px,py,z+36+dt*54,65+55*wave,a,.45,.39,.36,.8*sat(1-wave),0,z);
 }
}
// Three wires hold the mast up. The winch lets one go and the rest follow.
function mast(q,k,t,age){
 const {tx,ty,pin:{z}}=q,X=3975,Y=1500,a=1.5708*t*t,top=h=>[X+h*Math.sin(a),Y,12+h*Math.cos(a)];
 if(t<.62)for(const [x,y,h,slack] of [[tx,ty,430,1],[3872,1392,430,0],[3872,1610,300,0],[3872,1392,220,0]]){
  const end=top(h);
  if(slack&&q.warnedAt!==null&&t<=0){
   // Loose now, and lashing about.
   let last=[tx,ty,z+30];
   for(let i=1;i<=5;i++){const u=i/5,p=[tx+(end[0]-tx)*u+(k.quiet?0:Math.sin(k.time*13+i)*26*u*(1-u)*4),ty+(end[1]-ty)*u,z+30+(end[2]-z-30)*u*u];beam(k,last,p,.75,'#aab2c6');last=p;}
  }else if(!slack||t<=0)beam(k,[x,y,slack?z+30:2],end,.75,'#aab2c6');
 }
 const tip=top(478),blink=k.calm?.7:.5+.5*Math.sin(k.time*(t?17:4));
 if(t<1)k.halo(tip,64,red,.35+.5*blink);
 if(age>=0&&age<1.4&&!k.calm)for(let j=0;j<16;j++){
  const u=j*2.39,r=(age+.1)*120,h=70+j*24;
  k.halo([X+h*1.02+Math.sin(u)*r*.6,Y+Math.cos(u)*r,6+Math.max(0,age*(150+j*5)-170*age*age)],13,j%2?'#ffd27a':'#8fd8ff',.8*sat(1.5-age));
 }
}
const acts={airport:mast,mall:gallery,fossil,ironworks:gantry,suburbs:terrace,pier:dock};
function draw(q,t,k){
 const {time,cam,s}=k,hit=q.warnedAt!==null&&time>=q.warnedAt;
 const age=hit?time-q.fellAt:-Infinity;
 const d=Math.hypot(q.x-cam.x,q.y-cam.y);
 const obstructed=k.obstructs(s.props[q.propIndex]);
 // Geometry beyond the actual fall stays in the baked pass. The height
 // and placement of the permanent drive-in legs don't change.
 if(t&&q.mesh&&d<1680)movingLandmark(q,k,t);
 if(d>1540)return;
 const compact=k.quiet&&t?3:age;
 const low=q.arena==='fossil'||q.arena==='ironworks'?under(s,q.x,q.y):0;
 acts[q.arena]?.(q,low?raise(k,low):k,t,compact,obstructed);
 if(!hit&&!obstructed&&!['suburbs','mall','drivein'].includes(q.arena))switchgear(q,k);
 if(age>=0){
  if(q.arena==='drivein')for(let i=0;i<9;i++){
   const y=q.y-266+i*67;
   k.box(q.x-83+Math.sin(i*12)*12,y,163,53,q.z+.4,1.8,i%2?'#7c3f47':'#5c373d');
   beam(k,[q.x-77,y,3],[q.x+64,y+46,3],2,steel);
  }
  rubble(q,k,compact);
 }
 if(!cam.replay&&!k.hideScreen&&d<1000)warning(q,k,hit,age);
}
root.LCRCollapseFX={draw};
})(typeof window==='object'?window:globalThis);
