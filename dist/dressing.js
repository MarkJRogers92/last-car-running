// Static scenery dressing: roofs, walls and the skyline beyond the fence.
// Recorded once per arena, so the only run-time cost is triangles. Every
// piece is derived from the authored footprints; nothing sits where cars drive.
(function(root){
'use strict';
const TAU=2*Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const heights={lodge:118,camp:78,midway:114,garage:143,shop:128,bowling:132,station:148,cinema:156,record:106,arcade:142,rink:131,food:113,radio:117,motel:128,service:101,depot:110,diner:87,gas:86,quarry:105,foundry:138,smelter:156,suburb:112,porch:84};
const skip=['ramp','wheel','foot','lawn','plinth','lake','pool','slag','stone','forest','pine','cliff','yard','scrap','containers','water','jet'];
const shops=['shop','record','bowling','station','diner','cinema','arcade','rink','food','midway'];
const garages=['depot','garage','quarry','service','radio','gas','foundry','smelter'];
const cabins=['camp','lodge','suburb','porch'];
const themes={
 airport:{trim:['#5b6580','#75615a','#4f6a72','#6a5a6e'],metal:'#7d8699',dark:'#262b3c',pipe:'#6d7688',neon:['#ffb347','#6fc3ff','#ff6a4a','#7de8c8'],lamp:'#ffd6a0'},
 pier:{trim:['#70505b','#536878','#826356','#426e72'],metal:'#77838b',dark:'#303147',pipe:'#857174',neon:['#ff7794','#59e6d4','#ffbc71','#7abce4'],lamp:'#ffce82'},
 mall:{trim:['#655675','#57617c','#6d5266','#4f6676'],metal:'#6c7287',dark:'#2a2a40',pipe:'#565e78',neon:['#e2579f','#4fc9d8','#a873e0','#d9a24e'],lamp:'#ffc98a'},
 fossil:{trim:['#6b5138','#5a4a3a','#5f5a44','#73583a'],metal:'#69706a',dark:'#2e2a28',pipe:'#5a6259',neon:['#e0a44c','#8fc98a','#d9764a','#c9b56a'],lamp:'#ffbe62'},
 drivein:{trim:['#8a4a52','#6c5468','#4e6470','#8c6248'],metal:'#777284',dark:'#2f2233',pipe:'#6d5663',neon:['#ff6f78','#ffb24e','#5fd0cc','#e872b4'],lamp:'#ffc36e'},
 ironworks:{trim:['#6a4436','#55464a','#7a5a38','#4c4448'],metal:'#72665f',dark:'#2a2021',pipe:'#8a5a3c',neon:['#ff7a30','#ffb04a','#e85a34','#d8c070'],lamp:'#ffa650'},
 suburbs:{trim:['#4e5870','#6b5a50','#4f6258','#70505a'],metal:'#737a8c',dark:'#262a3a',pipe:'#8a8f9e',neon:['#ffd584','#8fd8b4','#8ab4e8','#e8a0a0'],lamp:'#ffd48a'}
};
// Integer hash and a small seeded generator: the same map always dresses alike.
const hash=(a,b=0,c=0)=>{
 let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^Math.imul(c|0,2147483647);
 h=Math.imul(h^(h>>>13),1274126177);return (h^(h>>>16))>>>0;
};
function random(seed){
 let n=seed>>>0;
 const r=()=>{n=(n+0x6d2b79f5)>>>0;let t=Math.imul(n^(n>>>15),1|n);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};
 r.pick=list=>list[Math.floor(r()*list.length)];
 r.range=(a,b)=>a+(b-a)*r();
 return r;
}

// Models that stand on the roofs. The renderer places them with the others.
const potted=[];
function draw({s,face,box,stroke,group,halo}){
 potted.length=0;
 if(!group||!s?.full)return;
 let roofOf=null;
 const arena=themes[s.arena]?s.arena:'mall',T=themes[arena];
 const quad=(pts,c,k=1,lit=false,bias=0)=>face(pts,c,k,false,1,bias,lit);
 // Upright n-sided drum or cone.
 function drum(x,y,z0,z1,r0,r1,n,c,cap=true,turn=0){
  const at=(i,r,z)=>{const a=turn+i*TAU/n;return [x+r*Math.cos(a),y+r*Math.sin(a),z];};
  const top=[];
  for(let i=0;i<n;i++){
   const light=.7+.32*Math.max(0,Math.cos(turn+(i+.5)*TAU/n-2.3));
   if(r1>0){quad([at(i,r0,z0),at(i+1,r0,z0),at(i+1,r1,z1),at(i,r1,z1)],c,light);top.push(at(i,r1,z1));}
   else face([at(i,r0,z0),at(i+1,r0,z0),[x,y,z1]],c,light,false,1,0,false);
  }
  if(cap&&r1>0)quad(top,c,1.08);
 }
 const beacon=(x,y,z,r=16)=>{box(x-2,y-2,4,4,z,4,'#5c2630');quad([[x-2.6,y,z+2],[x,y,z+8],[x+2.6,y,z+2]],'#ff4a42',1,true);halo([x,y,z+5],r,'#ff3c38',.34);};

 // ---------------------------------------------------------------- buildings
 // Large landmark meshes rise through some roofs: keep clutter out of them.
 const solids=[];
 for(const item of s.structures||[]){
  const mesh=root.LCRMeshes?.[item.mesh];
  if(!mesh)continue;
  const {v,f}=mesh,c=Math.cos(item.angle),a=Math.sin(item.angle),k=item.size*.001;
  for(let j=0;j<f.length;){
   const n=f[j++];j++;
   let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z1=-Infinity;
   for(let i=0;i<n;i++){
    const q=f[j++]*3,x=item.x+(c*v[q]-a*v[q+1])*k,y=item.y+(a*v[q]+c*v[q+1])*k;
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);z1=Math.max(z1,item.z+v[q+2]*k);
   }
   solids.push([x0,y0,x1,y1,z1]);
  }
 }
 // Where streets.js stands its lamp posts (see lamps()).
 function lampSpots(p){
  const {x,y,w,h}=p,list=[];
  if(w+h<330)return list;
  const seed=Math.abs(Math.round(x*3+y*5));
  for(let i=0;i<(w+h>751?2:1);i++){
   const d=i?1:-1,across=(seed+i)%2,u=across?d:0,v=across?0:d;
   list.push([x+w/2+d*(w/2-(u?8:29)),y+h/2+d*(h/2-(v?8:29))]);
  }
  return list;
 }
 let signCount=0;
 const signKinds=['arrow','star','pin','cup','bolt'];

 function roofItem(kind,cx,cy,z,r,along){
  // along: true when the longer roof axis runs east-west.
  const m=T.metal,d=T.dark;
  const B=(x,y,a,b,z0,h,c)=>box(cx+(along?x:y),cy+(along?y:x),along?a:b,along?b:a,z+z0,h,c);
  const P=(u,v,h)=>[cx+(along?u:v),cy+(along?v:u),z+h];
  if(kind==='ac'){
   const big=r()<.4,a=big?58:40,b=big?34:30;
   for(const u of [-a/2+4,a/2-8])B(u,-b/2+3,4,b-6,0,4,d);
   B(-a/2,-b/2,a,b,4,18,r.pick([m,'#7d8194','#5d6478']));
   for(const u of big?[-14,14]:[r()<.5?-7:7]){
    const q=P(u,0,22.4);
    drum(q[0],q[1],q[2],q[2]+2.4,11.5,11.5,8,d);
    stroke(P(u-9,0,25.6),P(u+9,0,25.6),1,'#8b90a4');
    stroke(P(u,-9,25.6),P(u,9,25.6),1,'#8b90a4');
   }
   for(let i=0;i<2;i++)for(const v of [-b/2-.5,b/2+.5])quad([P(-a/2+5,v,8+i*4.5),P(a/2-5,v,8+i*4.5),P(a/2-5,v,10+i*4.5),P(-a/2+5,v,10+i*4.5)],d,1,false,-1);
  }else if(kind==='duct'){
   const c=r.pick([m,'#80848f','#66616f']),u=r.range(16,24);
   B(-32,-7,13,14,0,26,c);B(-19,-7,u+27,14,13,13,c);B(u+8,-7,13,14,0,13,c);
   for(const q of [-6,6,18])B(q,-8,3,16,12,15,d);
   B(u+6,-9,17,18,0,3,d);
  }else if(kind==='vents'){
   for(let i=0;i<3;i++){
    const q=P(-22+i*22,r.range(-8,8),0),h=r.range(17,34);
    drum(q[0],q[1],z,z+h,3.6,3.6,6,T.pipe,false);
    drum(q[0],q[1],z+h,z+h+5,7,1.4,6,d);
   }
  }else if(kind==='tank'){
   const R=r.range(21,27),h=r.range(32,42),c=r.pick(['#73564a','#5c6878','#6b6472',T.trim[1]]);
   for(const i of [-1,1])for(const j of [-1,1]){
    stroke([cx+i*R*.7,cy+j*R*.7,z],[cx+i*R*.7,cy+j*R*.7,z+24],2,d);
   }
   stroke([cx-R*.7,cy-R*.7,z+2],[cx+R*.7,cy-R*.7,z+22],1.3,d);
   stroke([cx-R*.7,cy+R*.7,z+22],[cx+R*.7,cy+R*.7,z+2],1.3,d);
   drum(cx,cy,z+22,z+22+h,R,R,8,c,false);
   for(const q of [7,h-8])drum(cx,cy,z+22+q,z+25+q,R+1,R+1,8,d,false);
   drum(cx,cy,z+22+h,z+34+h,R+2,1.4,8,'#3b3848');
  }else if(kind==='hut'){
   const c=r.pick(T.trim);
   B(-24,-19,48,38,0,40,c);B(-27,-22,54,44,40,4,d);
   const side=r()<.5?-1:1;
   quad([P(-9,side*19.8,0),P(8,side*19.8,0),P(8,side*19.8,28),P(-9,side*19.8,28)],d,1,false,-1);
   quad([P(-6,side*20.4,14),P(5,side*20.4,14),P(5,side*20.4,24),P(-6,side*20.4,24)],T.lamp,.8,true,-2);
   quad([P(-8,side*20.6,32),P(7,side*20.6,32),P(7,side*20.6,35),P(-8,side*20.6,35)],T.lamp,1,true,-2);
   halo(P(0,side*24,33),22,T.lamp,.25);
  }else if(kind==='dish'){
   const q=P(0,0,0),a=r.range(0,TAU),R=r.range(13,19),f=[Math.cos(a),Math.sin(a)],h=z+R+11;
   stroke([q[0],q[1],z],[q[0],q[1],h],2.4,d);
   const rim=[];
   for(let i=0;i<8;i++){
    const t=i*TAU/8,u=R*Math.cos(t),v=R*Math.sin(t);
    rim.push([q[0]-f[1]*u+f[0]*(4-v*.45),q[1]+f[0]*u+f[1]*(4-v*.45),h+v*.9]);
   }
   quad(rim,'#a9a6b6',.82);
   stroke([q[0]+f[0]*4,q[1]+f[1]*4,h-R*.7],[q[0]+f[0]*18,q[1]+f[1]*18,h+2],1.2,d);
   box(q[0]+f[0]*18-2,q[1]+f[1]*18-2,4,4,h,4,d);
  }else if(kind==='antenna'){
   const q=P(0,0,0),h=r.range(70,128);
   box(q[0]-7,q[1]-7,14,14,z,8,d);
   stroke([q[0],q[1],z+8],[q[0],q[1],z+h],1.8,m);
   for(const [t,l] of [[.55,13],[.72,10],[.87,7]])stroke(P(-l,0,h*t),P(l,0,h*t),1.3,m);
   for(const i of [-1,1])stroke(P(i*24,i*14,0),P(0,0,h*.68),1.2,d);
   beacon(q[0],q[1],z+h,19);
  }else if(kind==='sky'){
   const warm=r.pick(['#a8875a','#8f7550','#5f8190']);
   B(-30,-19,60,38,0,7,d);
   for(const v of [-1,1])for(let i=0;i<3;i++){
    const u=-27+i*18.4;
    quad([P(u,v*16,7.5),P(u+16,v*16,7.5),P(u+16,v*1,18),P(u,v*1,18)],warm,v<0?.82:.66,true);
   }
   for(const u of [-27,27])face([P(u,-16,7),P(u,16,7),P(u,0,18)],m,.9,false,1,0,false);
   stroke(P(-29,0,18.5),P(29,0,18.5),1.3,m);
   halo(P(0,0,18),34,warm,.16);
  }else if(kind==='cable'){
   B(-30,-13,12,12,0,9,d);B(18,4,12,12,0,9,d);
   for(const o of [0,4.5]){
    stroke(P(-19,-7+o,3),P(3,-7+o,3),1.2,o?'#33303f':'#8a6a4a');
    stroke(P(3,-7+o,3),P(3+o,10,3),1.2,o?'#33303f':'#8a6a4a');
    stroke(P(3+o,10,3),P(19,10,3),1.2,o?'#33303f':'#8a6a4a');
   }
  }else if(kind==='rack'){
   for(const u of [-30,0,30]){B(u-2,-15,4,4,0,22,d);B(u-2,11,4,4,0,22,d);B(u-2.5,-16,5,32,22,3,d);}
   for(const [v,R,c] of [[-9,4.6,T.pipe],[1,3.2,'#b0793f'],[10,4,'#6c6a70']]){
    B(-36,v-R,72,R*2,25,R*2,c);
    for(const u of [-18,17])B(u,v-R-.8,3,R*2+1.6,24.4,R*2+1.4,d);
   }
  }else if(kind==='flare'){
   const q=P(0,0,0),h=r.range(84,126);
   drum(q[0],q[1],z,z+h,7,5,8,'#66514c',false);
   for(const t of [.45,.92])drum(q[0],q[1],z+h*t,z+h*t+5,7.5,7.5,8,'#a85634',false);
   for(const i of [-1,1])stroke([q[0]+i*26,q[1],z],[q[0],q[1],z+h*.66],1.2,d);
   const top=z+h;
   for(const [dx,dy] of [[7,0],[0,7]]){
    quad([[q[0]-dx,q[1]-dy,top+3],[q[0],q[1],top],[q[0]+dx,q[1]+dy,top+4],[q[0]+2,q[1],top+31]],'#ff7a2a',1,true);
    face([[q[0]-dx*.5,q[1]-dy*.5,top+4],[q[0]+dx*.5,q[1]+dy*.5,top+4],[q[0],q[1],top+19]],'#ffd070',1,false,1,-1,true);
   }
   halo([q[0],q[1],top+14],44,'#ff7a28',.46);
  }else if(kind==='moss'){
   for(let i=0;i<4;i++){
    const u=r.range(-24,24),v=r.range(-24,24),R=r.range(9,19),pts=[];
    for(let j=0;j<6;j++){const t=j*TAU/6,k=R*(.65+.5*r());pts.push(P(u+k*Math.cos(t),v+k*Math.sin(t)*.8,.7+i*.35));}
    quad(pts,r.pick(['#3d5a3c','#4a6a42','#35503f']),1);
   }
   const q=P(0,0,0);drum(q[0],q[1],z,z+9,7,3,5,'#4a6a42');
  }else if(kind==='canopy'){
   for(const u of [-28,28])for(const v of [-15,15])stroke(P(u,v,0),P(u,v,v<0?29:21),2,m);
   quad([P(-32,-19,31),P(32,-19,31),P(32,19,21),P(-32,19,21)],'#4b7d93',.95);
   for(const u of [-31,-10,11,31])stroke(P(u,-19,31.8),P(u,19,21.8),1.2,'#a8c4d0');
   stroke(P(-32,-19,31),P(32,-19,31),1.5,r.pick(T.neon),true);
   B(-20,-4,40,9,0,9,d);
  }else if(kind==='planter'){
   B(-27,-10,54,20,0,11,'#57465a');
   // Real shrubs, the same as down in the street, sunk to the rim of the box.
   for(let i=0;i<3;i++){
    const [x,y]=P(-16+i*16,r.range(-2,2),8.5),k=r.range(.42,.56);
    potted.push({m:'shrub',x,y,z:z+9.5,a:r.range(0,TAU),k,dye:[.80*r.range(.9,1.1),.96*r.range(.9,1.1),.90],own:roofOf});
   }
  }
 }

 function roofSign(cx,cy,z,along,seed){
  const kind=signKinds[(signCount++ + (arena==='mall'?0:arena==='drivein'?1:2))%5];
  const col=T.neon[seed%4],col2=T.neon[(seed+1)%4];
  const P=(u,h,v=0)=>[cx+(along?u:v),cy+(along?v:u),z+h];
  const H=34; // foot of the artwork
  for(const u of [-28,28]){
   stroke(P(u,0),P(u,H+56),2.4,T.dark);
   stroke(P(u,0,-20),P(u,H+22),1.5,T.dark);
   stroke(P(u,0,20),P(u,H+22),1.5,T.dark);
  }
  for(const h of [15,H,H+56])stroke(P(-30,h),P(30,h),1.8,T.dark);
  stroke(P(-28,0),P(28,H),1.3,T.dark);stroke(P(28,0),P(-28,H),1.3,T.dark);
  const shapes={
   arrow:[[-46,42],[8,42],[8,29],[47,54],[8,79],[8,66],[-46,66]],
   star:Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,R=i%2?15:36;return [R*Math.cos(a),62+R*Math.sin(a)];}),
   pin:[[-10,32],[10,32],[18,48],[17,58],[7,70],[10,82],[6,90],[-6,90],[-10,82],[-7,70],[-17,58],[-18,48]],
   cup:[[-27,66],[-20,42],[-10,35],[10,35],[20,42],[27,66]],
   bolt:[[4,92],[-22,58],[-4,58],[-14,28],[24,66],[5,66],[17,92]]
  };
  const pts=shapes[kind];
  for(const v of [-3,3]){
   quad(pts.map(([u,h])=>P(u,h,v)),col,.62,true);
   pts.forEach(([u,h],i)=>{const [a,b]=pts[(i+1)%pts.length];stroke(P(u,h,v*1.4),P(a,b,v*1.4),1.3,col2,true);});
   if(kind==='cup'){
    for(const u of [-10,4,18])stroke(P(u,73,v),P(u-5,83,v),1.6,'#d8d4e4',true),stroke(P(u-5,83,v),P(u,94,v),1.6,'#d8d4e4',true);
    stroke(P(26,60,v),P(37,55,v),2,col2,true);stroke(P(37,55,v),P(22,45,v),2,col2,true);
   }
   if(kind==='pin')quad([P(-9,68,v*1.6),P(9,68,v*1.6),P(8,73,v*1.6),P(-8,73,v*1.6)],'#e8e0ea',.8,true);
  }
  halo(P(0,60),74,col,.17);
 }

 function roof(p,r,height,rz){
  const {x,y,w,h,style}=p,bz=p.baseZ||0;
  const stacked=style==='motel'||style==='cinema';
  const along=w>=h;
  const blocked=[];
  for(const [a,b] of lampSpots(p))blocked.push([a-20,b-20,a+20,b+20]);
  if(!stacked&&!['bowling','radio','gas'].includes(style))blocked.push([x+w*.25,y+h*.44,x+w*.25+Math.min(w*.43,113),y+h*.44+Math.min(h*.36,75)]);
  if(style==='smelter'||style==='foundry')for(let i=0;i<(style==='smelter'?3:1);i++){
   const u=x+w*.62+51*(i-1),v=y+h*.36;blocked.push([u-25,v-25,u+25,v+25]);
  }
  for(const q of root.LCRStreets?.storeys?.(s,p)||[])blocked.push([q.x-6,q.y-6,q.x+q.w+6,q.y+q.h+6]);
  const near=solids.filter(q=>q[4]>rz-6&&q[0]<x+w&&q[2]>x&&q[1]<y+h&&q[3]>y);
  const free=(a,b,c,d,list)=>!list.some(q=>a<q[2]&&c>q[0]&&b<q[3]&&d>q[1]);
  const inx=stacked?14:12,iny=stacked?10:12;
  const uw=w-2*inx,uh=h-2*iny;
  if(uw<52||uh<52)return;
  const cols=Math.max(1,Math.floor(uw/76)),rows=Math.max(1,Math.floor(uh/76)),cw=uw/cols,ch=uh/rows;
  const cells=[];
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
   const a=x+inx+i*cw,b=y+iny+j*ch,hw=Math.min(33,cw/2),hh=Math.min(33,ch/2),mx=a+cw/2,my=b+ch/2;
   if(free(mx-hw,my-hh,mx+hw,my+hh,blocked)&&free(mx-hw,my-hh,mx+hw,my+hh,near))cells.push({x:mx,y:my,cw,ch,edge:!i||!j||i===cols-1||j===rows-1,k:r()});
  }
  cells.sort((a,b)=>a.k-b.k);
  // Broad roofs get a long raised run of ductwork down one side.
  if(w*h>150000){
   const long=(along?w:h)-70,n=Math.max(1,Math.floor(long/150)),len=long/n,far=r()<.5;
   const off=far?(along?h:w)-iny-30:iny+14,iron=arena==='ironworks';
   const c=iron?'#8a5a3c':r.pick(['#777b8a','#66616f',T.metal]);
   for(let i=0;i<n;i++){
    const a=35+i*len,rect=along?[x+a,y+off,len,16]:[x+off,y+a,16,len];
    const [X,Y,A,B]=rect;
    if(!free(X,Y,X+A,Y+B,blocked)||!free(X,Y,X+A,Y+B,near))continue;
    box(X,Y,A,B,rz+9,iron?11:14,c);
    for(const t of [.02,.52]){
     if(along){box(X+A*t,Y+3,6,10,rz,9,T.dark);box(X+A*t,Y-1.5,7,19,rz+8,iron?13:16,T.dark);}
     else{box(X+3,Y+B*t,10,6,rz,9,T.dark);box(X-1.5,Y+B*t,19,7,rz+8,iron?13:16,T.dark);}
    }
   }
  }
  let count=clamp(Math.round(w*h/(arena==='ironworks'?30000:23000)),2,arena==='mall'||arena==='ironworks'?5:6);
  // A few roofs carry a big shaped sign.
  if(cells.length>1&&signCount<(arena==='ironworks'?2:arena==='fossil'?3:6)&&hash(x,y,7)%(arena==='drivein'?2:3)===0&&w*h>60000){
   const i=cells.findIndex(c=>c.edge);
   if(i>=0){const c=cells.splice(i,1)[0];roofSign(c.x,c.y,rz,along,hash(x,y,9));}
  }
  const menu={
   airport:['ac','duct','dish','vents','antenna','ac','sky','tank','hut','dish'],
   mall:['ac','ac','duct','vents','sky','dish','hut','antenna','canopy','planter','cable','tank'],
   fossil:['moss','moss','tank','vents','hut','antenna','sky','moss','ac'],
   drivein:['ac','ac','duct','vents','dish','antenna','hut','tank','sky','cable'],
   ironworks:['rack','rack','flare','duct','vents','tank','ac','antenna','cable','rack'],
   pier:['canopy','ac','vents','antenna','tank','sky'],
   suburbs:['ac','vents','dish','sky','antenna','tank','hut']
  }[arena];
  let at=Math.floor(r()*menu.length),tall=0;
  for(const c of cells){
   if(!count--)break;
   let kind=menu[at++%menu.length];
   if((kind==='antenna'||kind==='flare'||kind==='tank'||kind==='hut')&&++tall>3)kind='vents';
   // Narrow cells only take small pieces.
   if(Math.min(c.cw,c.ch)<68&&!['vents','antenna','flare','dish'].includes(kind))kind='vents';
   roofItem(kind,c.x,c.y,rz,r,along?c.cw>=68:c.ch<68);
  }
 }

 function parapet(p,r,height,rz){
  const {x,y,w,h,style}=p,bz=p.baseZ||0,top=bz+height+4;
  const rise=style==='motel'||style==='cinema'?5:r.pick([7,10,13]);
  const c=r.pick(T.trim),cap=r.pick(['#8c8698','#9a8a7c','#77808f']);
  const X=x-3,Y=y-3,W=w+6,H=h+6;
  for(const [a,b,d,e] of [[X,Y,W,4.5],[X,Y+H-4.5,W,4.5],[X,Y+4.5,4.5,H-9],[X+W-4.5,Y+4.5,4.5,H-9]]){
   box(a,b,d,e,top,rise,c);
   box(a-1,b-1,d+2,e+2,top+rise,2.2,cap);
  }
  if(arena==='drivein'||arena==='mall'&&hash(x,y,3)%4===0){
   // Bulb strip just under the cap, one colour pair per building.
   const k=hash(x,y,4)%4,z=top+rise-4.2;
   for(const [a,b,u,v,len,ox,oy] of [[X,Y,1,0,W,0,-1],[X,Y+H,1,0,W,0,1],[X,Y,0,1,H,-1,0],[X+W,Y,0,1,H,1,0]]){
    const n=Math.floor(len/(arena==='drivein'?30:54));
    for(let i=0;i<n;i++){
     const t=(i+.5)*len/n,q=(d,q)=>[a+u*(t+d)+ox*.8,b+v*(t+d)+oy*.8,z+q];
     quad([q(-2.6,0),q(2.6,0),q(2.6,3.8),q(-2.6,3.8)],arena==='drivein'?(i%2?'#ffdc8a':T.neon[k]):T.neon[k],.88,true,-1);
    }
   }
  }
 }

 function walls(p,r,height){
  const {x,y,w,h,style,name}=p,bz=p.baseZ||0;
  const shop=shops.includes(style),cabin=cabins.includes(style),garage=garages.includes(style);
  const trim=r.pick(T.trim),neon=r.pick(T.neon);
  const faces4=[[x,y+h/2,-1,0,h],[x+w,y+h/2,1,0,h],[x+w/2,y,0,-1,w],[x+w/2,y+h,0,1,w]];
  faces4.forEach(([X,Y,dx,dy,W],side)=>{
   const covered=(u,d)=>{
    const a=X+dx*d-dy*u,b=Y+dy*d+dx*u;
    return s.props.some(q=>q!==p&&q.style&&!['foot','ramp','wheel','jet'].includes(q.style)&&a>q.x&&a<q.x+q.w&&b>q.y&&b<q.y+q.h);
   };
   if(W<80||covered(0,12))return;
   const r=random(hash(x*2+side*977,y,11));
   const at=(u,z,d=0)=>[X+dx*d-dy*u,Y+dy*d+dx*u,bz+z];
   // A block on the wall: front, sides, lid and underside.
   const lump=(u,z,a,b,d,c,d0=0)=>{
    const l=u-a/2,q=u+a/2;
    quad([at(l,z,d),at(q,z,d),at(q,z+b,d),at(l,z+b,d)],c,.96);
    quad([at(l,z,d0),at(l,z,d),at(l,z+b,d),at(l,z+b,d0)],c,.72);
    quad([at(q,z,d),at(q,z,d0),at(q,z+b,d0),at(q,z+b,d)],c,.6);
    quad([at(l,z+b,d0),at(q,z+b,d0),at(q,z+b,d),at(l,z+b,d)],c,1.16);
   };
   const flat=(u,z,a,b,c,d,lit=false,k=1)=>quad([at(u-a/2,z,d),at(u+a/2,z,d),at(u+a/2,z+b,d),at(u-a/2,z+b,d)],c,k,lit,-d*.25);
   const half=W/2,sign=name&&W>=84?Math.min(201,W-17)/2:0;
   const count=Math.max(1,Math.round(W/(shop?67:garage?128:88))),step=W/count;
   const margin=half-sign; // bare wall beyond each end of the name board
   // Corners: pilaster, drain pipe or neon.
   for(const t of [-1,1]){
    const u=t*(half-3.2),pick=hash(x+side,y+t,13)%6;
    // Every corner gets something on the long walls; short ends only one.
    if(W<200&&t>0)continue;
    // A neighbour built against this corner has its own front and sign.
    if(covered(t*(half+9),3)||covered(t*(half-3),12))continue;
    const neonOk=arena==='mall'||arena==='drivein';
    if(pick<2&&margin>=10){
     lump(u,13,5,height-25,4.4,T.pipe);
     for(const z of [30,height-24])flat(u,z,6.4,2.6,T.dark,5.2);
     lump(u,height-12,9,7,5.6,T.dark);
    }else if(pick===2&&neonOk){
     lump(u,18,5,height-34,3.8,T.dark);
     flat(u,21,2.2,height-40,neon,4.6,true);
     halo(at(u,height*.55,6),26,neon,.13);
    }else{
     lump(u,0,6.4,height-12,4,trim);
     lump(u,height-12,9,6,5.4,trim);
    }
   }
   if(!shop&&!cabin&&style!=='motel'&&W>100)lump(0,height-50,W-14,2.6,4.6,trim);
   // Conduit and junction boxes in the gaps between bays.
   for(let j=1;j<count;j+=count>(arena==='mall'||arena==='ironworks'?4:6)?2:1){
    const u=-half+j*step,under=Math.abs(u)<sign+4,roll=r();
    if(roll<(arena==='ironworks'?.2:.27)){
     const top=under?height-50:height-13;
     if(top<36)continue;
     lump(u,21,2.4,top-21,3.9,T.pipe);
     lump(u,Math.min(23+r()*14,top-11),7.5,10,5.6,T.metal);
     if(!under&&arena!=='ironworks')lump(u,top-9,8,8,5.6,T.dark);
    }else if(roll<.45){
     const z=Math.min(height-62,r.range(50,66));
     if(z>30){
      lump(u,z+7,7,2.4,5.6,T.dark);
      flat(u,z,5,7,T.lamp,4.8,true);
      flat(u,z,1.3,7,T.dark,5.3);
      halo(at(u,z+3,6),24,T.lamp,.3);
     }
    }
   }
   if(margin>=34){
    // Clear wall either side of the sign.
    const zones=[-1,1];
    zones.forEach((t,zi)=>{
     if(covered(t*(half+9),3))return;
     const mid=t*(half+sign)/2,room=margin-14;
     const roll=hash(x*3+side,y+zi,17)%7;
     if(roll<2){
      const n=room>70&&r()<.6?2:1;
      for(let i=0;i<n;i++){
       const u=mid+(n>1?(i?17:-17):0),z=height-40-r()*4;
       lump(u,z,24,17,6,'#858a9c');
       const disc=[];for(let k=0;k<8;k++)disc.push(at(u-3+6.4*Math.cos(k*TAU/8),z+8.5+6.4*Math.sin(k*TAU/8),6.5));
       quad(disc,T.dark,1,false,-2);
       flat(u+7.5,z+3,3,11,T.dark,6.4);
      }
     }else if(roll===2){
      const u=mid,z=height-40;
      lump(u,z,22,17,3.4,T.dark);
      for(let i=0;i<3;i++)flat(u,z+3+i*4.6,18,2,T.metal,4.2);
      lump(u,z-13,4,13,4,T.pipe);
     }else if(roll===3&&garage&&height>=110&&room>=30){
      // Fire escape.
      const a=Math.min(58,room),top=height-8;
      for(const z of [74,top]){
       lump(mid,z,a,3,15,T.dark);
       stroke(at(mid-a/2,z+15,14),at(mid+a/2,z+15,14),1.5,T.metal);
       for(const q of [-a/2,0,a/2])stroke(at(mid+q,z+3,14),at(mid+q,z+15,14),1.2,T.metal);
       for(const q of [-a/2+2,a/2-2])stroke(at(mid+q,z-11,1.5),at(mid+q,z,13),1.4,T.dark);
      }
      for(const q of [-5,5])stroke(at(mid+t*a*.22+q,18,4.4),at(mid+t*a*.22+q,height+17,4.4),1.3,T.metal);
      for(let z=24;z<height+16;z+=13)stroke(at(mid+t*a*.22-5,z,4.4),at(mid+t*a*.22+5,z,4.4),1.2,T.metal);
     }else if(arena==='mall'){
      if(roll<5||shop){
       const u=mid,z=height-31,R=Math.min(16,room/2),shape=hash(x,y+side,zi)%3,n=[3,4,6][shape];
       for(let k=0;k<n;k++){
        const P=(k,q)=>at(u+R*q*Math.sin(k*TAU/n),z+R*q*Math.cos(k*TAU/n),4.5);
        stroke(P(k,1),P(k+1,1),1.3,neon,true);
        stroke(P(k,.48),P(k+1,.48),1.2,T.neon[(side+k)%2?1:0],true);
       }
       halo(at(u,z,6),31,neon,.15);
      }else{
       const low=Math.max(62,height-47),top=low+8;
       lump(mid,low,Math.min(46,room),8,11,'#564659');
       for(let i=-1;i<2;i++){
        const u=mid+i*12,q=r.range(9,17);
        for(const [d,c] of [[5,'#2c5a4c'],[9,'#397256']])quad([at(u-7,top,d),at(u+7,top,d),at(u+5,top+q*.7,d),at(u,top+q,d),at(u-5,top+q*.7,d)],c,.95);
       }
      }
     }else if(arena==='fossil'){
      const a=Math.min(48,room);
      for(const q of [-a/2,a/2])lump(mid+q,height-47,5.5,38,5,'#6d4a31');
      lump(mid,height-47,a,4.5,5.4,'#7a5637');lump(mid,height-13,a,4.5,5.4,'#7a5637');
      if(roll<5){
       stroke(at(mid-a/2,height-43,2.4),at(mid+a/2,height-13,2.4),3.6,'#5e402c');
       stroke(at(mid-a/2,height-13,2.4),at(mid+a/2,height-43,2.4),3.6,'#5e402c');
      }else{
       // Skull and antlers.
       const u=mid,z=height-34;
       quad([at(u-6,z+9,4.6),at(u+6,z+9,4.6),at(u+3,z-6,4.6),at(u-3,z-6,4.6)],'#d9ccaa',.92);
       for(const q of [-1,1]){
        stroke(at(u+q*5,z+8,4),at(u+q*16,z+15,4),2.2,'#cdbd98');
        stroke(at(u+q*16,z+15,4),at(u+q*19,z+25,4),1.7,'#cdbd98');
        stroke(at(u+q*13,z+13,4),at(u+q*11,z+22,4),1.5,'#cdbd98');
        flat(u+q*2.6,z+3,2.4,2.8,T.dark,5.4);
       }
      }
     }else if(arena==='ironworks'){
      for(const z of [height-44,height-31]){
       lump(mid,z,room+8,6,6,z>height-40?'#8a5a3c':'#6c6a70');
       for(const q of [-room/3,room/3])lump(mid+q,z-1.4,4,8.8,6,T.dark);
      }
      if(roll>4){
       stroke(at(mid,height-18,6.5),at(mid,height-18,9),9,'#b8442e');
      }
     }else if(arena==='drivein'){
      // Retro speed stripes with a lit middle band.
      for(const [z,c,lit] of [[height-40,trim,false],[height-31,neon,true],[height-22,trim,false]])flat(mid,z,room,lit?3:5,c,3,lit,lit?.85:1);
      if(roll>4)halo(at(mid,height-30,6),32,neon,.14);
     }
    });
   }
   // Arena accents at ground and roof level.
   if(arena==='ironworks'&&r()<.32){
    const j=Math.floor(r()*(count+1)),base=clamp(-half+j*step,-half+14,half-14);
    for(let i=0;i<2;i++){
     const u=base+(i-.5)*6.6,c=r.pick(['#8a4434','#4e6a58','#8f7a44','#5a5e70']),q=at(u,0,3.1);
     drum(q[0],q[1],bz,bz+27,2.8,2.8,6,c,false);
     drum(q[0],q[1],bz+27,bz+32,2.8,1.2,6,T.metal);
    }
    lump(base,17,14,2,6,T.dark);
   }
   if(arena==='drivein'&&margin>=16&&side<2===(hash(x,y,19)%2===0)){
    // Tail fins above the corners.
    for(const t of [-1,1]){
     const u=t*(half-5);
     quad([at(u,height-30,5),at(u+t*5,height+6,11),at(u+t*6,height+52,13),at(u-t*5,height+14,6)],neon,.62);
     stroke(at(u+t*5,height+6,11.6),at(u+t*6,height+52,13.6),1.6,'#ffd9a0',true);
    }
   }
   if(arena==='fossil'){
    for(const t of [-1,1])if(margin>=18&&hash(x+t,y+side,23)%2){
     const u=t*(half-13),z=Math.min(66,height-24);
     stroke(at(u,z+13,0),at(u,z+13,6),2,T.dark);
     lump(u,z+9,8,2.5,6,T.dark,1);
     flat(u,z,5.6,9,'#ffb24e',5,true);
     flat(u,z,1.2,9,T.dark,5.5);
     halo(at(u,z+4,6),27,'#ffa640',.34);
    }
   }
   if(arena==='suburbs'&&style!=='depot'){
    const shutter=['#4f7a6a','#8a4c52','#55618c','#8a7448'][hash(x,y,29)%4];
    for(let j=0;j<count;j++){
     const a=-half+j*step+5,b=step-10;
     for(const u of [a+1.6,a+4+b*.56+2.4]){
      flat(u,15,4,30,shutter,3.6);
      for(const z of [21,29,37])flat(u,z,3,1.6,T.dark,4.1);
     }
     flat(a+4+b*.28,11,b*.6,3,'#b9ae9c',4.5);
     // Porch light over the door.
     if((j+side)%2===0){
      const u=a+b*.82;
      lump(u,55,8,2.4,5.8,T.dark);
      flat(u,49,4.6,6,'#ffd48a',5,true);
      halo(at(u,51,6),25,'#ffc86e',.34);
     }
    }
    // Wall meter and its conduit.
    if(side===hash(x,y,31)%4){
     const u=clamp(-half+step,-half+14,half-14);
     lump(u,22,9,15,5.6,T.metal);
     flat(u,28,5,5,'#cfd6e0',6);
     lump(u,37,2,(Math.abs(u)<sign+2?height-50:height-35)-37,4,T.pipe);
    }
   }
  });
 }

 function cabinTrim(p,r,height){
  const {x,y,w,h}=p,bz=p.baseZ||0,eave=bz+height,roof=eave+Math.min(79,h*.28);
  if(arena==='suburbs'||arena==='fossil'){
   for(const d of [-1,1]){
    const v=y+h/2+d*(h/2+11.5);
    box(x-7,v-2,w+14,4,eave-5,5,arena==='suburbs'?'#8a8f9e':'#6d4a31');
    for(const u of [x+4,x+w-4])stroke([u,v,eave-4],[u,y+h/2+d*(h/2+3),eave-18],2.2,'#7d8292');
    // Two pitched dormers high on the house. Their cheeks and ridge
    // terminate right at the slope rather than resting on a flat box.
    if(w>=318&&h>=245){
     const reach=h/2+10,rise=roof-eave,white='#e1c492';
     for(const side of [-1,1]){
      const center=x+w*(.5+side*.32),start=y+h/2+d*reach*.8;
      const point=(u,k,depth=0)=>[center+u,start+d*depth,eave+rise*k];
      const light=hash(x,y,side+d*11)%4;
      const cornice=light===2?'#73899f':T.trim[light];
      const top=point(0,.82,4),peak=point(0,.82,-reach*.62);
      quad([point(-29,.2),point(29,.2),point(29,.59),point(0,.82),point(-29,.59)],cornice,1.03);
      for(const s of [-1,1]){
       const a=point(s*29,.59),b=point(s*29,.59,-reach*.39);
       quad([point(s*29,.2),a,b],T.dark,.95);
       const edge=point(s*29,.59,4);
       quad([edge,b,peak,top],T.dark,s>0?1.15:.92);
       stroke(edge,top,2.3,white);stroke(edge,b,1.3,T.pipe);
      }
      const glass=light===1?T.dark:light===2?'#b3d8f5':T.lamp;
      quad([point(-16,.26,1),point(16,.26,1),point(16,.56,1),point(-16,.56,1)],glass,.78,light!==1);
      for(const u of [-16,0,16])stroke(point(u,.25,2),point(u,.58,2),1.45,T.dark);
      for(const k of [.25,.42,.58])stroke(point(-18,k,2.1),point(18,k,2.1),1.24,white);
     }
    }
    // Barge boards along the gable.
    for(const u of [x-2,x+w+2])stroke([u,v,eave],[u,y+h/2,roof+1],3,arena==='suburbs'?'#b8ab98':'#8a6038');
   }
   box(x-6,y+h/2-3,w+12,6,roof-2,5,'#33303e');
  }
  // Brick chimney breast up one end wall.
  const spare=h/2-(p.name&&h>=84?Math.min(201,h-17)/2:0);
  if(w<60||spare<34)return;
  const east=hash(x,y,37)%2,cx=east?x+w:x-6,cy=hash(x,y,41)%2?y+spare/2-13:y+h-spare/2-13;
  box(cx,cy,6,26,bz,height+2,'#6d463e');
  const top=roof+16;
  box(east?x+w-10:x-6,cy+2,16,22,eave-2,top-eave,'#754c42');
  box(east?x+w-12:x-8,cy,20,26,eave-2+top-eave,6,'#3d3038');
  for(let z=18;z<height-10;z+=17){
   const u=east?x+w+6.4:x-6.4;
   quad([[u,cy+3,bz+z],[u,cy+23,bz+z],[u,cy+23,bz+z+2],[u,cy+3,bz+z+2]],'#8c6252',1,false,-1);
  }
 }

 for(const p of s.props){
  if(!p.style||skip.includes(p.style)||p.feature)continue;
  const height=p.height||heights[p.style]||108,cabin=cabins.includes(p.style);
  const stacked=p.style==='motel'||p.style==='cinema';
  const r=random(hash(p.x,p.y,5));
  group(p.x+p.w/2,p.y+p.h/2,Math.hypot(p.w,p.h)/2+150,()=>{
   walls(p,r,height);
   if(cabin){cabinTrim(p,r,height);return;}
   const rz=(p.baseZ||0)+height+(stacked?29:4);
   parapet(p,r,height,rz);
   roofOf=p;roof(p,r,height,rz);
  },p,root.LCRProps?.standin(s,p));
 }
 skyline();

 // ---------------------------------------------------------------- beyond the fence
 function skyline(){
  const {left,top,right,bottom}=s.bounds;
  const sides=[
   {a:left-1500,b:right+1500,na:left-430,nb:right+430,map:(t,o,z)=>[t,top-o,z]},
   {a:left-1500,b:right+1500,na:left-430,nb:right+430,map:(t,o,z)=>[t,bottom+o,z]},
   {a:top,b:bottom,na:top,nb:bottom,map:(t,o,z)=>[left-o,t,z]},
   {a:top,b:bottom,na:top,nb:bottom,map:(t,o,z)=>[right+o,t,z]}
  ];
  sides.forEach((side,index)=>{
   const M=side.map;
   // Near ring: its own blocks, faded like any wall if the lens passes through.
   const nn=Math.ceil((side.nb-side.na)/1650),nl=(side.nb-side.na)/nn;
   for(let i=0;i<nn;i++){
    const t0=side.na+i*nl,t1=t0+nl,c=M((t0+t1)/2,270,0),a=M(t0,115,0),b=M(t1,430,0);
    group(c[0],c[1],Math.hypot(nl/2,165)+40,()=>scene(M,t0,t1,0,random(hash(index,i,101)),index,i),
     {x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),w:Math.abs(a[0]-b[0]),h:Math.abs(a[1]-b[1])});
   }
   const fn=Math.ceil((side.b-side.a)/1380),fl=(side.b-side.a)/fn;
   for(let i=0;i<fn;i++){
    const t0=side.a+i*fl,c=M(t0+fl/2,1000,0);
    group(c[0],c[1],Math.min(895,Math.hypot(fl/2,520)+40),()=>{
     scene(M,t0,t0+fl,1,random(hash(index,i,211)),index,i);
     scene(M,t0,t0+fl,2,random(hash(index,i,307)),index,i);
    });
   }
  });
 }
 // One stretch of one ring. ring 0 is 140..420 out, 1 is 560..900, 2 is 1100..1480.
 function scene(M,t0,t1,ring,r,side,index){
  const P=(t,o,z)=>M(t,o,z);
  // Front, two flanks and lid of a block seen from inside the arena.
  const block=(t,o,w,d,z,h,c,lid=true)=>{
   const a=t-w/2,b=t+w/2;
   quad([P(a,o,z),P(b,o,z),P(b,o,z+h),P(a,o,z+h)],c,1);
   quad([P(a,o,z),P(a,o+d,z),P(a,o+d,z+h),P(a,o,z+h)],c,.72);
   quad([P(b,o,z),P(b,o+d,z),P(b,o+d,z+h),P(b,o,z+h)],c,.6);
   if(lid)quad([P(a,o,z+h),P(b,o,z+h),P(b,o+d,z+h),P(a,o+d,z+h)],c,1.15);
  };
  const pane=(t,o,z,w,h,c,k=1)=>quad([P(t-w/2,o-1.6,z),P(t+w/2,o-1.6,z),P(t+w/2,o-1.6,z+h),P(t-w/2,o-1.6,z+h)],c,k,true,-1);
  const windows=(t,o,w,z,h,colors,lit,size=13)=>{
   const cols=Math.max(1,Math.floor((w-14)/(size*2.1))),rows=Math.max(1,Math.floor((h-16)/(size*2.4)));
   const c=r.pick(colors),all=[];
   for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)if(r()<lit)all.push([i,j]);
   for(const [i,j] of all.slice(0,ring?6:9))pane(t-w/2+(i+.5)*w/cols,o,z+10+j*(h-14)/rows,size,size*1.15,c,r.range(.55,.85));
  };
  const post=(t,o,z0,z1,wide,c)=>stroke(P(t,o,z0),P(t,o,z1),wide/2,c);
  const round=(t,o,z0,z1,r0,r1,n,c,cap=true)=>{const q=P(t,o,0);drum(q[0],q[1],z0,z1,r0,r1,n,c,cap);};
  const light=(t,o,z,size=18)=>{const q=P(t,o,z);beacon(q[0],q[1],z,size);};
  const origin=[140,560,1100][ring],depth=[260,330,360][ring];
  const shade=(list)=>list[ring];
  // Slots across the stretch, so nothing overlaps its neighbour.
  const slots=(size,fn)=>{
   const n=Math.max(1,Math.round((t1-t0)/size)),w=(t1-t0)/n;
   for(let i=0;i<n;i++)fn(t0+w*(i+.5),w,i);
  };

  if(arena==='airport'){
   const paints=['#c8402a','#1f7f86','#d98a1c','#2f4f9e','#7a3a86','#d9dbe2'];
   // A tail fin with its stripe and a lamp on top, cut out against the sky.
   const fin=(t,o,z,h,dir,c)=>{
    const p=(u,v)=>P(t+dir*u*h,o,z+v*h),q=(u,v)=>P(t+dir*u*h,o+h*.05,z+v*h);
    for(const [g,l] of [[p,1.1],[q,.7]])quad([g(-.42,0),g(.34,0),g(.72,1),g(.40,1)],c,l);
    quad([p(.02,.30),p(.445,.30),p(.52,.46),p(.12,.46)],'#f0ead9',1,ring<2,-1);
    if(ring<2)light(t+dir*.56*h,o,z+h,13);
   };
   // Body, tail and the near wing of a plane standing side on.
   const parked=(t,o,l,dir)=>{
    const c=r.pick(paints),R=l*.052,z=l*.095,body=ring?'#6d7488':'#99a0b2';
    const n=ring?6:8,ends=[[-.5,.32,.55],[-.36,1,0],[.38,1,0],[.46,.72,-.12],[.5,.2,-.25]];
    const at=(k,j)=>{const [u,s,e]=ends[k],a=j*TAU/n;return P(t+dir*u*l,o+Math.cos(a)*R*s,z+R*(e+Math.sin(a)*s));};
    for(let k=1;k<ends.length;k++)for(let j=0;j<n;j++)quad([at(k-1,j),at(k,j),at(k,j+1),at(k-1,j+1)],body,.62+.42*Math.max(0,Math.sin((j+.5)*TAU/n)));
    quad([P(t-dir*l*.36,o-R-1,z-R*.1),P(t+dir*l*.38,o-R-1,z-R*.1),P(t+dir*l*.38,o-R-1,z+R*.16),P(t-dir*l*.36,o-R-1,z+R*.16)],c,1,false,-1);
    if(ring<2)for(let k=0;k<12;k++)if(r()<.6)pane(t+dir*l*(-.30+k*.055),o-R,z+R*.3,l*.018,l*.022,'#ffd9a0',.75);
    fin(t-dir*l*.41,o,z+R*.8,l*.17,-dir,c);
    quad([P(t+dir*l*.08,o-R*.6,z-R*.4),P(t-dir*l*.06,o-R*.6,z-R*.4),P(t-dir*l*.20,o-l*.30,z+R*.3),P(t-dir*l*.13,o-l*.30,z+R*.3)],body,.9);
    for(const u of [-.02,.34])post(t+dir*l*u,o,0,z-R*.7,l*.012,'#3a3f4d');
   };
   // Lamps on a lattice pole, four to a head.
   const flood=(t,o,h)=>{
    for(const u of [-7,7])stroke(P(t+u,o,0),P(t+u*.4,o,h),1.6,'#596177');
    for(let z=20;z<h-16;z+=34)stroke(P(t-6*(1-z/h*.6),o,z),P(t+6*(1-(z+34)/h*.6),o,z+34),1,'#596177');
    block(t,o-4,46,7,h,9,'#333a4c');for(const u of [-17,-6,6,17])pane(t+u,o-4,h+1,8,7,'#fff3d8',1);
    halo(P(t,o-12,h+4),ring?88:120,'#ffe9c4',.34);
   };
   if(side===1&&ring===0){
    // Past the runway: open grass, approach lights and the odd parked jet.
    quad([P(t0,125,0),P(t1,125,0),P(t1,430,0),P(t0,430,0)],'#232e2c',.9);
    for(let t=t0+60,i=0;t<t1;t+=150,i++){const o=160+(i%3)*60;post(t,o,0,12,2.4,'#4a5164');halo(P(t,o,15),26,i%4?'#ffcf8a':'#ff5a44',.6);}
    slots(820,(t,w,i)=>{if((i+index)%2)parked(t,320,Math.min(560,w*.7),r()<.5?1:-1);else flood(t,300,r.range(190,240));});
    return;
   }
   slots([560,640,700][ring],(t,w,i)=>{
    const o=origin+r.range(0,depth*.25),kind=(i*2+index+side+ring)%5;
    if(kind===0||kind===3){
     // A barrel-roofed hangar, open and lit, with a tail standing in the door.
     const bw=w*r.range(.62,.78),h=[96,150,210][ring],arch=bw*.17,c=shade(['#4a5268','#363e55','#272f45']),n=ring===2?5:8,d=ring===2?90:150;
     const top=k=>[t-bw/2+bw*k/n,h+arch*Math.sin(Math.PI*k/n)];
     quad([P(t-bw/2,o,0),P(t-bw/2,o+d,0),P(t-bw/2,o+d,h),P(t-bw/2,o,h)],c,.7);quad([P(t+bw/2,o,0),P(t+bw/2,o+d,0),P(t+bw/2,o+d,h),P(t+bw/2,o,h)],c,.6);
     for(let k=0;k<n;k++){const [a,p]=top(k),[b,q]=top(k+1);quad([P(a,o,h*.80),P(b,o,h*.80),P(b,o,q),P(a,o,p)],c,1);quad([P(a,o,p),P(b,o,q),P(b,o+d,q),P(a,o+d,p)],c,1.25);if(ring<2)stroke(P(a,o-1,p),P(b,o-1,q),1.7,'#ffb347',true);}
     for(const u of [-1,1])quad([P(t+u*bw*.5,o,0),P(t+u*bw*.34,o,0),P(t+u*bw*.34,o,h*.8),P(t+u*bw*.5,o,h*.8)],c,.88);
     quad([P(t-bw*.34,o+4,0),P(t+bw*.34,o+4,0),P(t+bw*.34,o+4,h*.8),P(t-bw*.34,o+4,h*.8)],'#ffca80',ring?.52:.62,true);
     if(ring<2){for(let k=-2;k<=2;k++)stroke(P(t+k*bw*.13,o+3,0),P(t+k*bw*.13,o+3,h*.8),1.3,'#6a4a34');fin(t+bw*r.range(-.12,.12),o+2,h*.10,h*.60,r()<.5?1:-1,r.pick(paints));halo(P(t,o-10,h*.35),bw*.36,'#ffc27a',.18);}
    }else if(kind===1&&ring<2){
     // Terminal: a long glass front, a folded roof and boarding bridges.
     const bw=w*.86,h=ring?118:84,c=ring?'#39435e':'#4b5674',n=Math.max(5,Math.round(bw/62));
     block(t,o,bw,90,0,h,c);
     quad([P(t-bw/2+8,o-1.5,20),P(t+bw/2-8,o-1.5,20),P(t+bw/2-8,o-1.5,h-14),P(t-bw/2+8,o-1.5,h-14)],'#ffd9a0',.52,true,-1);
     for(let k=0;k<=n;k++){const u=t-bw/2+8+(bw-16)*k/n;stroke(P(u,o-2,16),P(u,o-2,h-12),1.5,'#2c3346');}
     stroke(P(t-bw/2+8,o-2,h*.55),P(t+bw/2-8,o-2,h*.55),1.5,'#2c3346');
     for(let k=0;k<n;k++){const a=t-bw/2+bw*k/n,b=a+bw/n,m=(a+b)/2;quad([P(a,o-16,h),P(m,o-16,h+20),P(m,o+90,h+20),P(a,o+90,h)],'#8b93a8',.86);quad([P(m,o-16,h+20),P(b,o-16,h),P(b,o+90,h),P(m,o+90,h+20)],'#8b93a8',1.12);}
     stroke(P(t-bw/2,o-17,h-2),P(t+bw/2,o-17,h-2),1.8,r.pick(T.neon),true);
     if(!ring)for(const u of [-.3,.24])post(t+u*bw,o-30,0,26,5,'#353c50'),block(t+u*bw,o-64,22,64,26,20,'#7b8399');
    }else if(kind===2){
     if(ring<2){parked(t,o+80,w*(ring?.86:.80),r()<.5?1:-1);flood(t+w*.44,o+20,r.range(170,230)+ring*60);}
     else for(let k=0;k<3;k++)fin(t+(k-1)*w*.26,o,20,r.range(110,150),1,r.pick(paints));
    }else if(kind===4&&ring===1&&index%2===0){
     // The tower of the old field.
     const h=330;round(t,o+40,0,h,19,13,8,'#454e66');round(t,o+40,h,h+12,24,42,8,'#59627c',false);round(t,o+40,h+12,h+44,42,46,8,'#8ff0de',false);round(t,o+40,h+44,h+56,49,30,8,'#39425a');
     halo(P(t,o+20,h+28),120,'#8ff0de',.26);post(t,o+40,h+56,h+104,3,'#59627c');light(t,o+40,h+104,22);
    }else{
     // Airport hotels and offices, mostly dark by now.
     const bw=w*r.range(.34,.52),h=r.range(...[[110,190],[180,340],[250,460]][ring]),c=r.pick(shade([['#3f465f','#4c465c','#3a4a58'],['#2d344c','#373449'],['#20273c','#262a40']]));
     block(t,o,bw,depth*.4,0,h,c);
     if(ring<2)windows(t,o,bw,14,h-14,['#ffd9a0','#9fd0ff','#ffb87a'],ring?.24:.32,ring?14:12);
     else for(let k=0;k<3;k++)pane(t+r.range(-.3,.3)*bw,o,r.range(.3,.85)*h,bw*.2,6,'#b89468',.7);
     if(ring<2){stroke(P(t-bw/2,o-1,h-4),P(t+bw/2,o-1,h-4),2,r.pick(T.neon),true);if(i%2)light(t,o+20,h+4,18);}
    }
   });
   return;
  }
  if(arena==='pier'){
   // Fishing boats beyond the seawall, with high bridges and lit wheelhouses.
   slots([690,920,1250][ring],(t,w,i)=>{
    const o=origin+r.range(20,depth*.25),len=w*r.range(.47,.72),beam=ring?62:48;
    const hull=(u,v,z)=>P(t+u*len,o+v*beam,z);
    const outline=[[-.5,0],[-.32,-.5],[.43,-.5],[.5,-.3],[.5,.3],[.43,.5],[-.32,.5]];
    const low=outline.map(([u,v])=>hull(u*.86,v*.68,0)),high=outline.map(([u,v])=>hull(u,v,25+ring*8));
    for(let j=0;j<low.length;j++){const k=(j+1)%low.length;quad([low[j],low[k],high[k],high[j]],'#3d5361',j<3?.8:1);}
    quad(high,'#716263',1);
    block(t+len*.15,o-beam*.33,len*.23,beam*.66,25+ring*8,32,'#68818b');
    if(ring<2){
     pane(t+len*.15,o-beam*.33,44+ring*8,len*.18,8,'#ffc47d',.8);
     stroke(hull(-.4,-.43,29+ring*8),hull(.42,-.43,29+ring*8),1.3,'#ff9c66',true);
     post(t-len*.18,o,25+ring*8,105+ring*8,3.8,'#697888');
     stroke(P(t-len*.28,o,45+ring*8),P(t-len*.18,o,101+ring*8),1,'#3c4c57');
     light(t-len*.18,o,105+ring*8,15);
    }
   });
   if(!ring&&side===1&&index%3===0){
    // Stone lighthouse and a warm lantern above the breakwater.
    const t=(t0+t1)/2,o=origin+depth*.7;
    round(t,o,0,23,43,37,10,'#4b5961');
    round(t,o,23,158,30,19,10,'#a28979');
    round(t,o,76,92,27,25,10,'#9c4d52');
    round(t,o,157,164,27,27,10,'#60545c');
    round(t,o,164,196,19,19,8,'#ffc57a');
    round(t,o,196,211,27,5,8,'#5b5161');
    light(t,o,184,60);
   }
   return;
  }
  if(arena==='mall'){
   const skins=shade([['#3b3556','#343d5c','#46354f','#2f4358'],['#2c2a48','#27304a','#34294a'],['#201f38','#23233f']]);
   slots([280,350,450][ring],(t,w,i)=>{
    const o=origin+r.range(0,depth*.3),bw=w*r.range(.62,.84),h=r.range(...[[120,280],[220,430],[280,560]][ring]),c=r.pick(skins),d=depth*.5;
    block(t,o,bw,d,0,h,c);
    if(ring<2)windows(t,o,bw,20,h-20,['#f0c27a','#8fd4e8','#e89ac8','#c9d6f0'],ring?.2:.34,ring?15:13);
    else for(let k=0;k<3;k++)pane(t+r.range(-.3,.3)*bw,o,r.range(.3,.85)*h,bw*.22,7,r.pick(['#b8905e','#6f9fb8']),.7);
    const step=r();
    if(step<.55){
     const tw=bw*r.range(.45,.7),th=r.range(45,120);
     block(t+r.range(-.15,.15)*bw,o+22,tw,d*.6,h,th,c);
     if(!ring)windows(t,o+22,tw,h,th,['#f0c27a','#8fd4e8'],.3,11);
     if(ring<2&&step<.28){post(t,o+40,h+th,h+th+70,3.4,'#4a4660');light(t,o+40,h+th+70);}
    }else if(ring<2&&step<.82){
     // Rooftop billboard: a blank glowing panel on legs.
     const bw2=bw*.72,col=r.pick(['#8a3f78','#2f7488','#8c5a3a','#4a4796']),bh=bw2*.38;
     for(const k of [-1,1])post(t+k*bw2*.34,o+8,h,h+22,4,'#35324a');
     quad([P(t-bw2/2,o+8,h+20),P(t+bw2/2,o+8,h+20),P(t+bw2/2,o+8,h+20+bh),P(t-bw2/2,o+8,h+20+bh)],col,.8,true);
     for(const z of [h+19,h+21+bh])stroke(P(t-bw2/2,o+7,z),P(t+bw2/2,o+7,z),2.4,r.pick(T.neon),true);
     pane(t-bw2*.18,o+8,h+20+bh*.3,bw2*.4,bh*.4,'#d8c6d8',.62);
    }else{
     block(t-bw*.2,o+20,bw*.25,d*.3,h,18,c);
     if(ring<2)stroke(P(t-bw/2,o-1,h-3),P(t+bw/2,o-1,h-3),2,r.pick(T.neon),true);
    }
   });
   if(ring===1&&(side===0||side===3)){
    // Elevated monorail with a short lit train.
    const o=500,z=226;
    quad([P(t0,o,z),P(t1,o,z),P(t1,o,z+16),P(t0,o,z+16)],'#4a4668',1);
    quad([P(t0,o,z+16),P(t1,o,z+16),P(t1,o+26,z+16),P(t0,o+26,z+16)],'#5a5678',1);
    stroke(P(t0,o-1,z+4),P(t1,o-1,z+4),2.6,'#4fc9d8',true);
    for(let t=t0+90;t<t1;t+=330){block(t,o+6,24,16,0,z,'#3c3856',false);block(t,o+2,56,22,z-10,10,'#3c3856',false);}
    if(index%2===0){
     for(let k=0;k<3;k++){
      const t=t0+260+k*118;
      block(t,o+2,108,20,z+17,34,'#8a84a8');
      for(let j=0;j<5;j++)pane(t-40+j*20,o+2,z+30,13,12,'#ffd9a0',.8);
     }
    }
   }
  }else if(arena==='ironworks'){
   const skins=shade([['#4a3434','#43383f','#523a30'],['#35272c','#3a2a28'],['#281e26','#2c2026']]);
   slots([450,540,660][ring],(t,w,i)=>{
    const o=origin+r.range(0,depth*.35),c=r.pick(skins),kind=(i+index+ring*2+side)%4;
    if(kind===0){
     // Chimney cluster.
     const n=ring?2:3;
     for(let k=0;k<n;k++){
      const u=t+(k-(n-1)/2)*w*.24,h=r.range(...[[190,330],[280,460],[320,560]][ring]),R=r.range(14,22),oo=o+(k%2)*40;
      round(u,oo,0,h,R,R*.66,ring?5:7,c,!!ring);
      if(ring<2){
       for(const z of [h*.9])round(u,oo,z,z+10,R*.74+1.5,R*.72+1.5,6,'#8a4a34',false);
       light(u,oo,h+2,20);
      }
     }
     block(t,o+10,w*.7,110,0,r.range(48,80),c);
     for(let k=0;k<3;k++)pane(t-w*.2+k*w*.18,o+10,14,w*.09,20,'#ff8a2e',.85);
     if(!ring){const q=P(t,o-6,26);halo(q,w*.42,'#ff6a1e',.24);}
    }else if(kind===1){
     // Silos, with a conveyor feeding them.
     const n=ring?2:3,R=w*.11,h=r.range(130,210)+ring*40;
     for(let k=0;k<n;k++){
      const u=t-w*.28+k*(R*2+5);
      round(u,o+50,0,h,R,R,ring?5:8,k%2?c:'#4e4248',false);
      round(u,o+50,h,h+R*.8,R+2,3,ring?5:8,'#5a4640');
      if(!ring)round(u,o+50,h*.55,h*.55+6,R+1.4,R+1.4,8,'#8a5a3c',false);
     }
     const a=t+w*.43,b=t-w*.28,z=h+R*.8;
     quad([P(a,o+50,26),P(b,o+50,z),P(b,o+50,z+22),P(a,o+50,48)],'#59423a',1);
     stroke(P(a,o+49,48),P(b,o+49,z+22),3,'#a2683c');
     for(const k of [.35,.68])post(a+(b-a)*k,o+52,0,26+(z-26)*k,5,'#3a2c30');
     if(!ring)for(let k=1;k<4;k++)pane(a+(b-a)*k/4,o+50,30+(z-26)*k/4,11,9,'#ffb45a',.8);
     block(a,o+28,w*.14,60,0,52,c);
    }else if(kind===2){
     // Cooling tower.
     const R=w*r.range(.24,.31),h=r.range(220,330)+ring*60,n=ring?7:10;
     round(t,o+R*.6,0,h*.45,R,R*.7,n,c,false);
     round(t,o+R*.6,h*.45,h*.76,R*.7,R*.62,n,c,false);
     round(t,o+R*.6,h*.76,h,R*.62,R*.74,n,c,false);
     if(ring<2){round(t,o+R*.6,h-7,h,R*.73,R*.76,n,'#8a5a48',false);light(t-R*.7,o+R*.6,h,18);}
     if(!ring)for(let k=0;k<3;k++){const q=P(t+r.range(-20,20),o+R*.6,h+26+k*34);halo(q,R*(.5+k*.16),'#6a4450',.3);}
    }else{
     // Mill shed with a saw-tooth roof and glowing doors.
     const bw=w*.82,h=r.range(80,150)+ring*30;
     block(t,o,bw,130,0,h,c,false);
     const n=4;
     for(let k=0;k<n;k++){
      const a=t-bw/2+k*bw/n,b=a+bw/n;
      face([P(a,o,h),P(b,o,h),P(a,o,h+34)],c,1,false,1,0,false);
      quad([P(a,o,h+34),P(b,o,h),P(b,o+130,h),P(a,o+130,h+34)],'#4a3a3c',1);
      if(ring<2)pane(a+bw/n*.18,o,h+5,6,18,'#ffae58',.8);
     }
     for(const u of [-.24,.22]){pane(t+u*bw,o,0,bw*.16,42,'#ff7424',.9);if(!ring)halo(P(t+u*bw,o-9,22),bw*.2,'#ff6a1e',.3);}
     if(ring<2)windows(t,o,bw,48,h-42,['#ffb45a','#e88a4a'],.3,13);
    }
   });
  }else if(arena==='drivein'){
   if(ring===0){
    // Motel strip, billboard frames and the line of telephone poles.
    let prior=null;
    for(let t=t0+80;t<t1;t+=260){
     post(t,142,0,172,5,'#5a3e44');
     for(const z of [150,166])stroke(P(t-26,142,z),P(t+26,142,z),1.6,'#6c4a48');
     if(prior!==null)for(const [u,z] of [[-24,168],[24,168],[-24,152]]){
      let last=P(prior+u,142,z);
      for(let k=1;k<=5;k++){const q=k/5,next=P(prior+(t-prior)*q+u,142,z-60*q*(1-q));stroke(last,next,.7,'#2e2130');last=next;}
     }
     prior=t;
    }
    slots(540,(t,w,i)=>{
     const o=260+r.range(0,60),kind=(i+index+side)%3;
     if(kind<2){
      const bw=w*.72,c=r.pick(['#5c3a4a','#4a3d58','#64453c']),h=r.pick([92,104,140]),n=Math.floor(bw/48);
      block(t,o,bw,90,0,h,c);
      quad([P(t-bw/2-9,o-24,h-8),P(t+bw/2+9,o-24,h-8),P(t+bw/2+9,o,h+2),P(t-bw/2-9,o,h+2)],'#7a4a52',1);
      stroke(P(t-bw/2-9,o-25,h-8),P(t+bw/2+9,o-25,h-8),2.2,kind?'#5fd0cc':'#ff6f78',true);
      for(let k=0;k<n;k++){
       const u=t-bw/2+(k+.5)*bw/n;
       pane(u-9,o,4,11,34,'#8a5a48',.55);
       pane(u+10,o,16,19,20,r()<.6?'#ffc37a':'#4a4a6c',.8);
       if(h>100)pane(u+4,o,h-36,22,19,r()<.45?'#ffc37a':'#3c3c5c',.75);
      }
      // Sign pylon.
      const u=t+bw/2+34;
      post(u,o,0,150,7,'#4a3040');
      block(u,o-3,44,7,112,58,'#382444');
      pane(u,o-3,148,34,15,'#ff6f78',.85);pane(u,o-3,121,34,19,'#e8c48a',.7);
      const q=P(u,o-10,142);halo(q,54,'#ff5a70',.22);
     }else{
      // Wind pump.
      const h=r.range(190,240);
      for(const u of [-27,27])for(const v of [0,44])stroke(P(t+u,o+v,0),P(t+u*.2,o+22,h),2,'#6a4a4a');
      for(const z of [h*.3,h*.62]){const k=1-z/h*.8;stroke(P(t-27*k,o+22-22*k,z),P(t+27*k,o+22-22*k,z),1.3,'#6a4a4a');}
      for(let k=0;k<10;k++){
       const a=k*TAU/10,b=a+.34;
       face([P(t,o-2,h+4),P(t+44*Math.cos(a),o-2,h+4+44*Math.sin(a)),P(t+44*Math.cos(b),o-2,h+4+44*Math.sin(b))],'#8a6a70',k%2?.9:1.1,false,1,0,false);
      }
      face([P(t,o+4,h+4),P(t+62,o+4,h+18),P(t+62,o+4,h-10)],'#7a4a48',1,false,1,0,false);
      round(t+w*.27,o+20,0,62,30,30,9,'#4e3a48');
     }
    });
   }else{
    // Mesas in strata.
    slots(ring===1?440:640,(t,w,i)=>{
     if(ring===1&&r()<.35){
      // Cactus and low rocks between the buttes.
      const o=origin+r.range(0,200),h=r.range(70,120);
      post(t,o,0,h,13,'#2f4440');
      for(const k of [-1,1]){const z=h*r.range(.35,.6);stroke(P(t,o,z),P(t+k*23,o,z),5,'#2f4440');stroke(P(t+k*23,o,z),P(t+k*23,o,z+h*.3),5,'#2f4440');}
      round(t+50,o+30,0,30,46,22,6,'#5a3238');
      return;
     }
     const o=origin+r.range(40,depth*.6),R=w*r.range(.24,.4),h=r.range(...ring===1?[180,330]:[290,520]),n=7;
     const c=ring===1?['#7a3f3a','#93503f','#633440']:['#4c2d3c','#573240','#412838'];
     const wob=Array.from({length:n},()=>r.range(.76,1.18));
     const ringAt=(k,z)=>Array.from({length:n},(_,j)=>{const a=j*TAU/n+.2;return P(t+Math.cos(a)*R*k*wob[j],o+Math.sin(a)*R*k*wob[j]*.6,z);});
     const levels=[[1.42,0],[1.06,h*.3],[.99,h*.62],[.86,h*.66],[.8,h]];
     let last=ringAt(...levels[0]);
     for(let l=1;l<levels.length;l++){
      const next=ringAt(...levels[l]);
      for(let j=0;j<n;j++){const k=(j+1)%n;quad([last[j],last[k],next[k],next[j]],c[l%3],.74+.3*Math.max(0,Math.cos(j*TAU/n+2)));}
      last=next;
     }
     quad(last,c[1],1.12);
    });
   }
  }else if(arena==='fossil'){
   const fir=(t,o,h,c)=>{
    const R=h*.2;
    post(t,o,0,h*.25,R*.22,'#3c2e30');
    const n=ring?5:6;
    for(let k=0;k<(ring===2?2:3);k++){
     const z=h*(.14+k*(ring===2?.3:.23)),q=P(t,o,0);
     drum(q[0],q[1],z,Math.min(h,z+h*(ring===2?.56:.42)),R*(1-k*.22),0,n,c,false,k*.6+t);
    }
   };
   const ridge=(o,lo,hi,c,n)=>{
    const w=(t1-t0)/n;
    let last=[t0,lo+(hash(side,Math.round(t0),o)%1000)/1000*(hi-lo)];
    for(let i=1;i<=n;i++){
     const t=t0+w*i,z=lo+(hash(side,Math.round(t),o)%1000)/1000*(hi-lo),mid=[t-w/2,Math.max(z,last[1])+r.range(-12,55)];
     for(const [a,b] of [[last,mid],[mid,[t,z]]]){
      quad([P(a[0],o,0),P(b[0],o,0),P(b[0],o+40,b[1]),P(a[0],o+40,a[1])],c,b[1]>a[1]?1.12:.8);
     }
     last=[t,z];
    }
   };
   if(ring===0){
    slots(130,(t,w,i)=>{
     const o=r.range(150,370);
     if((i+side*3+index)%11===6){
      // Watch tower.
      const h=r.range(200,250);
      for(const u of [-30,30])for(const v of [-24,24])stroke(P(t+u,o+v,0),P(t+u*.62,o+v*.62,h),3,'#6d4a31');
      for(const z of [h*.34,h*.68]){stroke(P(t-26,o-20,z-35),P(t+26,o-20,z+20),1.6,'#5a3f30');stroke(P(t+26,o-20,z-35),P(t-26,o-20,z+20),1.6,'#5a3f30');}
      block(t,o-28,64,56,h,8,'#7a5637');
      block(t,o-20,44,40,h+8,34,'#5a3f30');
      pane(t,o-20,h+16,30,15,'#ffb24e',.85);
      for(const k of [-1,1])face([P(t+k*36,o-26,h+42),P(t,o-26,h+68),P(t,o+26,h+68)],'#33282c',k<0?1:.8,false,1,0,false),face([P(t+k*36,o-26,h+42),P(t+k*36,o+26,h+42),P(t,o+26,h+68)],'#33282c',k<0?1:.8,false,1,0,false);
      halo(P(t,o-30,h+24),46,'#ffa640',.3);
     }else{
      if(r()<.68)fir(t+r.range(-45,45),o,r.range(60,290),r.pick(['#1d3f40','#27504a','#31594a']));
      if(i%3===0)round(t+w*.5,o-r.range(0,20),0,r.range(16,42),r.range(26,44),12,5,'#4a5560');
     }
    });
   }else if(ring===1){
    ridge(690,90,200,'#2c3b4e',Math.max(2,Math.round((t1-t0)/230)));
    slots(185,(t,w)=>fir(t+r.range(-40,40),r.range(540,660),r.range(130,270),r.pick(['#17343a','#1e3d42'])));
   }else{
    ridge(1330,170,400,'#232c42',Math.max(2,Math.round((t1-t0)/300)));
    slots(340,(t)=>fir(t+r.range(-70,70),r.range(1150,1260),r.range(220,330),'#152a34'));
   }
  }else{
   // Suburbs: rows of gabled houses on rising ground.
   const rise=[0,58,150][ring],front=[132,500,1060][ring];
   quad([P(t0,front,0),P(t1,front,0),P(t1,front+30,rise),P(t0,front+30,rise)],'#24383a',.9);
   if(rise)quad([P(t0,front+30,rise),P(t1,front+30,rise),P(t1,front+440,rise),P(t0,front+440,rise)],'#22343a',.8);
   const skins=shade([['#56506a','#6a5458','#46586a','#625a4e'],['#3e3b56','#4a3c4c','#354658'],['#2a2b42','#2e3048']]);
   const house=(t,o,z,w,h,c)=>{
    const d=ring===2?70:96,rf=w*.34,roofCol=r.pick(['#2b2638','#3a2830','#26303e']);
    block(t,o,w,d,z,h,c,false);
    if(r()<.5){
     // Gable to the street.
     face([P(t-w/2,o,z+h),P(t+w/2,o,z+h),P(t,o,z+h+rf)],c,1,false,1,0,false);
     for(const k of [-1,1]){
      quad([P(t+k*(w/2+7),o-7,z+h-4),P(t,o-7,z+h+rf+2),P(t,o+d,z+h+rf+2),P(t+k*(w/2+7),o+d,z+h-4)],roofCol,k<0?1.15:.8);
      if(!ring)stroke(P(t+k*(w/2+7),o-7.6,z+h-4),P(t,o-7.6,z+h+rf+2),2,'#8d879a');
     }
     if(ring<2&&r()<.5)pane(t,o,z+h+4,12,12,'#ffd584',.75);
    }else{
     quad([P(t-w/2-6,o-8,z+h-3),P(t+w/2+6,o-8,z+h-3),P(t+w/2+6,o+d/2,z+h+rf),P(t-w/2-6,o+d/2,z+h+rf)],roofCol,1.1);
     for(const k of [-1,1])face([P(t+k*w/2,o,z+h),P(t+k*w/2,o+d,z+h),P(t+k*w/2,o+d/2,z+h+rf)],c,k<0?.75:.6,false,1,0,false);
     if(ring<2)block(t+w*.25,o+d*.3,14,14,z+h+rf*.4,rf*.9,'#5c3c3a');
    }
    const n=ring===2?1:2;
    for(let k=0;k<n;k++){
     const u=t+(n>1?(k-.5)*w*.5:0);
     for(const q of h>75?[14,50]:[18]){
      if(r()<(ring===2?.55:.6))pane(u,o,z+q,ring===2?12:17,18,r.pick(['#ffd584','#ffc070','#a8d0e8']),r.range(.6,.82));
      else if(!ring)quad([P(u-8.5,o-1.2,z+q),P(u+8.5,o-1.2,z+q),P(u+8.5,o-1.2,z+q+18),P(u-8.5,o-1.2,z+q+18)],'#1f2438',1,false,-1);
     }
    }
    if(!ring){
     pane(t,o,z+38,8,5,'#ffd48a',.9);
     quad([P(t-7,o-1.4,z),P(t+7,o-1.4,z),P(t+7,o-1.4,z+31),P(t-7,o-1.4,z+31)],'#2a2236',1,false,-1);
    }
   };
   const mark=hash(side,index,53)%5;
   slots([190,230,330][ring],(t,w,i)=>{
    const o=front+[40,60,90][ring]+r.range(0,[90,110,120][ring]);
    if(ring===1&&i===1&&mark===0){
     // Church.
     block(t,o,70,110,rise,90,'#565066');
     face([P(t-35,o,rise+90),P(t+35,o,rise+90),P(t,o,rise+126)],'#565066',1,false,1,0,false);
     block(t-52,o-4,36,36,rise,170,'#625c74');
     for(const k of [0,1])face(k?[P(t-72,o-6,rise+170),P(t-32,o-6,rise+170),P(t-52,o+14,rise+330)]:[P(t-72,o+34,rise+170),P(t-72,o-6,rise+170),P(t-52,o+14,rise+330)],'#2c2a42',k?1:.75,false,1,0,false);
     pane(t-52,o-4,rise+132,13,26,'#ffe2a8',.85);
     for(const u of [-12,14])pane(t+u,o,rise+22,11,40,'#e8b070',.75);
     light(t-52,o+14,rise+330,16);
    }else if(ring===1&&i===2&&mark===1){
     // Water tower.
     for(const u of [-30,30])for(const v of [0,50])stroke(P(t+u,o+v,rise),P(t+u*.55,o+25+(v-25)*.55,rise+180),3,'#565a70');
     for(const z of [60,120])stroke(P(t-26,o+4,rise+z),P(t+26,o+4,rise+z),1.6,'#565a70');
     round(t,o+25,rise+170,rise+232,42,46,10,'#626a84',false);
     round(t,o+25,rise+232,rise+264,48,3,10,'#44465e');
     round(t,o+25,rise+196,rise+204,45.5,45.5,10,'#8a5a5a',false);
     light(t,o+25,rise+264,20);
    }else if(ring===2&&i===1&&mark===2){
     // Radio mast.
     const h=rise+420;
     for(const u of [-24,24])stroke(P(t+u,o,rise),P(t,o,h),2.4,'#4c4e68');
     for(let z=rise+40;z<h-50;z+=58){const k=1-(z-rise)/(h-rise),j=1-(z+58-rise)/(h-rise);stroke(P(t-24*k,o,z),P(t+24*j,o,z+58),1.3,'#4c4e68');}
     light(t,o,h,26);light(t,o,rise+240,18);
    }else{
     const bw=w*r.range(.55,.74),h=r.pick(ring===2?[60,82]:[62,82,104]);
     house(t+r.range(-12,12),o,rise,bw,h,r.pick(skins));
     if(ring<2&&r()<.4){
      const u=t+w*.45,oo=o-r.range(10,30),q=P(u,oo,0);
      drum(q[0],q[1],rise+14,rise+r.range(75,125),22,0,6,'#1f4040',false,i);
      post(u,oo,rise,rise+20,6,'#33282e');
     }
     if(!ring&&i%2===0){
      // Street lamp along the road behind the fence.
      post(t-w*.48,150,0,92,3.6,'#4a4e62');
      pane(t-w*.48,151,88,13,5,'#ffd48a',.95);
      halo(P(t-w*.48,146,90),30,'#ffc86e',.34);
     }
    }
   });
   if(!ring)for(let t=t0+8;t<t1-8;t+=34)post(t,124,0,24,4,'#77758a');
   if(!ring)stroke(P(t0,124,17),P(t1,124,17),1.4,'#77758a');
  }
 }
}
root.LCRDressing={draw,potted};
})(globalThis);
