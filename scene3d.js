(function(root){
'use strict';
let gpu,horizon=1180,fullMap=false,dash=1,frameTime=1/60;
// Where the hood camera sits: ahead of the car's middle, and above the road.
const HOOD=[9,20];
const NEAR=7,TAU=2*Math.PI,limit=(n,a,b)=>Math.max(a,Math.min(b,n));
const UNIT={};for(const n of [6,8,10,12,36])UNIT[n]=Array.from({length:n},(_,i)=>[Math.cos(i*TAU/n),Math.sin(i*TAU/n)]);
const ease=(a,b,k)=>a+(b-a)*k,ang=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
let viewId=0,cam,prev,ctx,w,h,f,cx,cy,F,R,sp,cp,faces=[],labels=[],colors=new Map();
const grime=['#48484a','#49413b','#595049','#3d4246','#504843','#4b453f','#574e4a','#3b4040'];
const concrete=['#4a504e','#4c514f','#50544f','#535450'];
const brokenLamps=c=>root.LCRDynamics?.brokenLamps?.(c)??c.metal?.lamps??0;
const damageStage=hp=>hp<=0?3:hp<.35?2:hp<.7?1:0;
const pools=[[275,443,210,.25],[529,440,180,.19],[768,485,260,.26],[1178,459,245,.26],[1330,494,180,.12],[755,135,285,.25],[796,799,300,.21]];
function floorLight(x,y,p){
 const dx=x-p.x,dy=y-p.y,ca=Math.cos(p.a),sa=Math.sin(p.a);
 const f=dx*ca+dy*sa,l=Math.abs(dx*sa-dy*ca);
 const cone=f>4&&f<265?limit(1-l/(14+f*.27),0,1)*limit(1-f/290,0,1)*.55:0;
 let local=0;
 for(const [u,v,r,power] of pools)local=Math.max(local,limit(1-((x-u)**2+(y-v)**2)/(r*r),0,1)*power);
 return .67+local+(p.hp>0?cone:0);
}
const neon=['#ffa552','#7d9eeb','#e460b1','#6ec8b9'];
const paintwork=['#c72c47','#dc8735','#437dbe','#72a45a','#7f4bd6','#c85a2b','#21b9ae','#f55938','#edc647','#f24698','#d91c34'];
// Top, face and trim of each car's torn bumper. An empty one takes the car's paint.
const looseBar=[['','','#1b1a22'],['#33323c','#45444f','#5b5a66'],['#8e919b','#a8abb4','#cdcfd6'],['','','#1b1a22'],['#25242d','#34333e','#b9bac6'],['','#1d1c23','#e3ad22'],['#3a3436','#4c4446','#6a6062'],['#8e919b','#a8abb4','#cdcfd6'],['#c6c9ce','#d7d6d2','#e9d28b'],['#55434d','#6c5963','#45e2d2'],['#39363a','#554c4a','#cd202a']];
function tint(c,k,d){const n=Math.round(limit((d-235)/770,0,.84)*16), shade=Math.round(k*20),key=c+'|'+shade+'|'+n;if(colors.has(key))return colors.get(key);let hex=c.slice(1);if(hex.length===3)hex=hex.split('').map(x=>x+x).join('');const x=parseInt(hex,16),s=shade/20,t=n/16;const out='rgb('+Math.round(ease((x>>16)*s,21,t))+','+Math.round(ease(((x>>8)&255)*s,24,t))+','+Math.round(ease((x&255)*s,39,t))+')';colors.set(key,out);return out;}
function view(v){const x=v[0]-cam.x,y=v[1]-cam.y,z=v[2]-cam.z,a=x*F[0]+y*F[1];return [x*R[0]+y*R[1],a*sp+z*cp,a*cp-z*sp];}
function clip(vs){const out=[];for(let i=0;i<vs.length;i++){const a=vs[i],b=vs[(i+1)%vs.length],ok=a[2]>=NEAR,next=b[2]>=NEAR;if(ok)out.push(a);if(ok!==next){const t=(NEAR-a[2])/(b[2]-a[2]);out.push([ease(a[0],b[0],t),ease(a[1],b[1],t),NEAR]);}}return out;}
function screen(p){return [cx+p[0]*f/p[2],cy-p[1]*f/p[2]];}
function trace(points){ctx.beginPath();for(let i=0;i<points.length;i++){const p=points[i];if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);}ctx.closePath();}
// Marks on the road are drawn as if it were level around (x,y), at height z. On
// rolling ground each one is cut along the height map and laid on the slope.
let hug=null;
function rolls(x,y,z){
 const H=root.LCRHills,land=scene&&H?.landOf(scene);
 return land&&Math.abs(H.height(land,x,y)-z)<9?land:null;
}
function pressed(pts,x,y,z){
 return cutToLand(pts,rolls(x,y,z),z);
}
function cutToLand(pts,land,z){
 if(!land)return [pts];
 const out=[];
 root.LCRHills.drape(land,pts.map(p=>[p[0],p[1],p[2]-z]),q=>out.push(Object.freeze(q)));
 return out;
}
function lay(x,y,z,draw){
 const land=rolls(x,y,z);
 if(!land)return draw();
 hug={land,z};
 try{draw();}finally{hug=null;}
}
// The same for painted lines that cover a wide area.
function onLand(draw){
 const land=root.LCRHills?.landOf(scene);
 if(!land)return draw();
 hug={land,z:0};
 try{draw();}finally{hug=null;}
}
// A round glow is a flat picture that faces the camera, and a slope would cut
// it off in a straight line. Closer and smaller looks the same and clears it.
function glowOn(land,p,r,...look){
 if(!land)return gpu?.halo(p,r,...look);
 const x=cam.x-p[0],y=cam.y-p[1],z=cam.z-p[2],k=Math.min(.5,2*r/Math.max(1,Math.hypot(x,y,z)));
 return gpu?.halo([p[0]+x*k,p[1]+y*k,p[2]+z*k],r*(1-k),...look);
}
const fixedCuts=new WeakMap();
function bend(pts,draw){
 const q=hug;hug=null;
 try{
  if(!Object.isFrozen(pts))return root.LCRHills.drape(q.land,pts.map(p=>[p[0],p[1],p[2]-q.z]),draw);
  let cut=fixedCuts.get(pts);
  if(!cut||cut.land!==q.land||cut.z!==q.z){
   cut={land:q.land,z:q.z,parts:cutToLand(pts,q.land,q.z)};fixedCuts.set(pts,cut);
  }
  for(const part of cut.parts)draw(part);
 }finally{hug=q;}
}
// Only faces that touch rolling ground need a callback per resulting piece.
function groundFace(pts,c,light,instant,opacity,bias,emissive){
 bend(pts,p=>face(p,c,light,instant,opacity,bias,emissive));
}
function face(pts,c,light=1,instant=false,opacity=1,bias=0,emissive=false){
 if(hug)return groundFace(pts,c,light,instant,opacity,bias,emissive);
 if(gpu)return gpu.face(pts,c,light,opacity,bias,emissive,NEAR);
 let vs=pts.map(view);if(vs.every(x=>x[2]<NEAR)||vs.every(x=>x[2]>horizon+20))return;if(vs.some(x=>x[2]<NEAR))vs=clip(vs);if(vs.length<3)return;const d=vs.reduce((sum,v)=>sum+v[2],0)/vs.length;const a=vs.map(screen);if(a.every(p=>p[0]<-6)||a.every(p=>p[0]>w+6)||a.every(p=>p[1]<-6)||a.every(p=>p[1]>h+6))return;
 if(fullMap){
  const fade=limit((horizon-d)/360,0,1);
  opacity*=fade*fade*(3-2*fade);
  if(opacity<=0)return;
 }
 const row={points:a,d:d+bias,c:tint(c,light,emissive?d*.4:d),opacity};if(instant)paint(row);else faces.push(row);}
// Keep the Canvas deck behind the car while driving on the upper road.
function deckFace(pts,c,aboard){
 if(gpu)return gpu.face(pts,c,1,1,0,false,NEAR,false,true);
 face(pts,c,1,false,1,aboard?112:0);
}
function paint(q){trace(q.points);ctx.globalAlpha=q.opacity;ctx.fillStyle=q.c;ctx.fill();ctx.globalAlpha=1;}
function ground(x,y,a,b,z,c,l=1,now=true,opacity=1){face([[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]],c,l,now,opacity);}
function polyBox(v,c,lights=[.67,.94,.77,.53,.98]){
 face([v[0],v[1],v[5],v[4]],c,lights[0]);face([v[1],v[2],v[6],v[5]],c,lights[1]);face([v[2],v[3],v[7],v[6]],c,lights[2]);face([v[3],v[0],v[4],v[7]],c,lights[3]);face([v[4],v[5],v[6],v[7]],c,lights[4]);
}
function box(x,y,a,b,z,d,c){polyBox([[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z],[x,y,z+d],[x+a,y,z+d],[x+a,y+b,z+d],[x,y+b,z+d]],c);}
// A cut across the whole view exposes hollow walls beside the car. Instead
// test each footprint against the short line from the lens to the driver.
// Keep a small margin for fascia, door trim and the width of the near plane.
function obstructs(p){
 if(!cam.chase||p.broken)return false;
 if(p.mesh==='airliner')return screened({x:p.x,y:p.y,z:p.z,a:p.angle});
 if(p.style==='ramp'){
  if(p.bridge===cam.deck)return false;
  const b=cam.bridges[p.bridge];
  // Looking down the last part of a slope after leaving the deck is safe.
  if(Math.abs(b.vertical?cam.driverY-b.y:cam.driverX-b.x)>=b.reach)return false;
 }
 // Clear the near shoulder as well as the centre of the lens on a
 // diagonal cut. The margin stays inside a parked car's wall clearance.
 const pad=7+9*Math.abs(Math.sin(2*cam.a));
 if(crosses(p,pad,1))return true;
 // Galleries and porch roofs reach further than that. They only matter up by
 // the lens: at the car's end the line of sight has dropped below them.
 const trim=scene&&root.LCRStreets?.overhang?.(scene.arena,p);
 // Half-faded, that trim looks like flying shards, so 2 asks for a quick fade.
 return !!trim&&trim[0]>pad&&cam.z>trim[1]-8&&crosses(p,trim[0],.6)?2:false;
}
// A rival or a wreck between the lens and the player thins out, as a wall does.
// The line drops from the lens to the player's sills, so a car the camera
// already looks over stays solid.
const sheer=new WeakMap();
function hides(c){
 if(!cam.chase)return false;
 const info=root.LCRCars?.[c.type],L=(info?.hi[0]||34)+5,W=(info?.hi[1]||17)+5,top=(c.z||0)+(info?.hi[2]||30);
 const ca=Math.cos(c.a),sa=Math.sin(c.a),x=cam.x-c.x,y=cam.y-c.y,dx=cam.driverX-cam.x,dy=cam.driverY-cam.y;
 // One alongside or in front is part of the fight, even when they touch.
 if(-x*dx-y*dy>(dx*dx+dy*dy)*.84)return false;
 let lo=0,hi=.9;
 for(const [from,step,reach] of [[x*ca+y*sa,dx*ca+dy*sa,L],[y*ca-x*sa,dy*ca-dx*sa,W]]){
  if(Math.abs(step)<.0001){if(Math.abs(from)>reach)return false;continue;}
  const a=(-reach-from)/step,b=(reach-from)/step;
  lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
 }
 return lo<=hi&&top>cam.z+hi*((cam.driverZ||0)+6-cam.z);
}
// A plane does the same. Its wings pass over the car, and so over the view.
const screened=q=>!!cam.chase&&!!root.LCRAirfield?.screens(q,[cam.x,cam.y,cam.z],[cam.driverX,cam.driverY,(cam.driverZ||0)+6]);
function sheerness(c,dt=1,hidden=hides(c)){
 const last=sheer.get(c),aim=hidden?.24:1;
 const k=last===undefined?aim:aim<last?Math.max(aim,last-dt/.18):Math.min(aim,last+dt/.35);
 sheer.set(c,k);return k;
}
function crosses(p,pad,end){
 const dx=(cam.driverX-cam.x)*end,dy=(cam.driverY-cam.y)*end;
 const x=p.x-pad-cam.x,y=p.y-pad-cam.y,X=x+p.w+2*pad,Y=y+p.h+2*pad;
 if(x>Math.max(dx,0)||X<Math.min(dx,0)||y>Math.max(dy,0)||Y<Math.min(dy,0))return false;
 let lo=0,hi=1;
 if(Math.abs(dx)>.0001){lo=Math.max(lo,(dx>0?x:X)/dx);hi=Math.min(hi,(dx>0?X:x)/dx);}
 if(Math.abs(dy)>.0001){lo=Math.max(lo,(dy>0?y:Y)/dy);hi=Math.min(hi,(dy>0?Y:y)/dy);}
 return lo<=hi;
}
function blocked(x,y,z,props){
 const dx=x-cam.x,dy=y-cam.y;
 // A cutaway must not hide labels behind it.
 const start=.015;
 for(const p of props){
  if(p.broken||p.style==='water'||p.kind!=='wall'&&p.kind!=='gate'&&p.feature!=='volcano'||obstructs(p))continue;
  let lo=start,hi=.985;
  if(Math.abs(dx)<.0001){if(cam.x<p.x||cam.x>p.x+p.w)continue;}
  else{const t=(p.x-cam.x)/dx,u=(p.x+p.w-cam.x)/dx;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));}
  if(Math.abs(dy)<.0001){if(cam.y<p.y||cam.y>p.y+p.h)continue;}
  else{const t=(p.y-cam.y)/dy,u=(p.y+p.h-cam.y)/dy;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));}
  if(lo<=hi&&Math.min(ease(cam.z,z,lo),ease(cam.z,z,hi))<=(p.baseZ||0)+(p.kind==='gate'?59:p.feature==='volcano'?76:110))return true;
 }
 return false;
}
function sign(text,x,y,z,color,scale=1,props,range=670,armor,cap=36,pickup=false,car=0){
 const p=view([x,y,z]);if(p[2]<NEAR*2||p[2]>range)return;const a=screen(p);if(a[0]<-220||a[0]>w+220||a[1]<-30||a[1]>h+30)return;
 if(props&&(a[0]<0||a[0]>w||blocked(x,y,z,props)))return;
 // Names grow with the dash, so a far one can still be read on a big screen.
 const size=limit(f/p[2]*10*scale,(armor===undefined?8:11)*dash,w<500?Math.min(cap,armor===undefined?22:16):(armor===undefined?cap:25)*dash);
 const inset=Math.ceil(size*text.length*.36+4);
 const opacity=fullMap?limit((range-p[2])/Math.min(116,range*.26),0,1):1;
 labels.push({text,armor,opacity,pickup,car,marker:!!props,x:props?limit(a[0],inset,w-inset):a[0],y:a[1],s:size,d:p[2],color});
}
function storefront(x,y,width,name,copy,col,side){
 const a=x+side*7;
 box(x-3,y-width/2,6,width,69,29,'#251f2b');
 box(a-1,y-width/2,2,width,95,3,col);
 box(a-1,y-width/2,2,width,69,2,col);
 if((cam.x-x)*side<=0)return;
 // It hangs right over the road, so it has to hold up from under the bumper:
 // steel panels, a tube along the top and a row of bulbs.
 const X=x+side*3.4,near=side*.35,to=y-width/2,part=(u,v,z,h,c,d=0,lit=false,l=1)=>face([[X+d*near,to+u,z],[X+d*near,to+v,z],[X+d*near,to+v,h],[X+d*near,to+u,h]],c,l,false,1,-3-d,lit);
 const bays=Math.round(width/21),bay=width/bays;
 for(let i=0;i<bays;i++){
  const u=i*bay;
  part(u+1,u+bay-1,78,93.5,i%2?'#3b3348':'#42394f',1);part(u+1,u+bay-1,78,79.2,'#1b1722',2);part(u+1,u+bay-1,92.4,93.5,'#665a78',2);
  for(const v of [u+3,u+bay-4])for(const z of [80.5,90.5])part(v,v+1,z,z+1,'#8d82a0',3);
  for(const v of [u+bay*.25,u+bay*.75])part(v-.8,v+.8,69.6,71.4,'#ffe1a6',3,true);
 }
 part(0,width,94.6,95.8,col,3,true);
 sign(name,a+side*.8,y,84,col,1.26);
 sign(copy,a+side*.9,y,73,'#e8ccb1',.60);
}
// Shell only: shaded slab ceilings, a sawtooth skylight and half-lit support bars.
// Paint before the arena and never add collision volumes. The car stays readable.
function overhead(){
 for(const [x,a,c,edge] of [[0,404,'#292328','#785641'],[405,728,'#202225','#72645a'],[1134,406,'#1b2528','#4b706d']]){
  ground(x,0,a,930,154,c,1,true);
  for(const y of [37,249,702,894])ground(x,y,a,13,149,edge,.68,true);
 }
 // The middle roof reads as a broken, cloudy skylight rather than empty sky.
 for(let x=454;x<1110;x+=104){
  const c=x%3?'#435456':'#38464d';
  face([[x,270,154],[x+79,270,154],[x+79,401,184],[x,401,184]],c,1,true);
  face([[x,401,184],[x+79,401,184],[x+79,438,154],[x,438,154]],'#272c33',1,true);
  ground(x+81,266,9,176,149,'#6e6256',.76,true);
  if((x-454)%208===0)ground(x+10,407,53,3,150,'#1f242b',1,true,.6);
 }
}
function dockPaint(){
 // Old freight positions are paint only. Amber warning edges stay distinct
 // from mint shortcut arrows and the solid pickups.
 for(const y of [177,250,323,605,678,751]){
  ground(1231,y,275,3,.045,'#b29462',.8,true,.56);
  ground(1484,y,3,56,.046,'#b29462',.77,true,.44);
 }
 for(const y of [165,764]){
  ground(1206,y,310,6,.044,'#b39761',.82,true,.53);
  for(let x=1217;x<1508;x+=36){
   face([[x,y-13,.046],[x+8,y-13,.046],[x+25,y+1,.046],[x+17,y+1,.046]],'#a68c61',.77,true,.46);
  }
 }
 for(const [x,y,a,b] of [[1400,337,91,45],[1260,684,120,24],[1370,794,105,39]]){
  face([[x,y,.049],[x+a*.66,y+8,.049],[x+a,y+b*.3,.049],[x+a*.78,y+b,.049],[x+18,y+b*.82,.049],[x-6,y+7,.049]],'#2f3739',1,true,.47);
  ground(x+13,y+b*.49,a*.41,1.4,.052,'#a8aaa1',.75,true,.31);
 }
}
function fixtures(expanded){
 for(const [x,y,col] of [[243,436,'#e89953'],[461,450,'#9a9b75'],[745,571,'#c0bf8e'],[1022,448,'#e29662'],[1230,477,'#83b1a5']]){
  box(x-17,y-7,34,14,121,4,'#373238');box(x-12,y-3,24,6,120,2,col);
 }
 if(!expanded){
  for(let i=0;i<1540;i+=94){
   if(cam.y>7)box(i,-11,94,11,0,123,i%4===0?'#665254':'#514753');
   if(cam.y<923)box(i,930,94,11,0,123,'#514753');
  }
  for(let j=0;j<930;j+=83){
   if(cam.x>7)box(-11,j,11,83,0,123,'#554755');
   if(cam.x<1533)box(1540,j,11,83,0,123,'#4f4654');
  }
 }
 for(const [x,y,col] of [[359,206,1],[359,717,0],[1125,206,3],[1125,720,2],[578,255,2],[956,673,0]]){
  box(x-7,y-7,18,18,0,111,'#656574');box(x-10,y-10,24,24,4,6,'#252432');
  box(x-9,y-9,22,22,81,5,neon[col]);box(x-9,y-9,22,22,102,6,'#252330');
 }
 storefront(360,467,170,'NORTH ARCADE','GAMES  •  TOKENS', '#ff9ec7',-1);
 storefront(1178,467,170,'SERVICE BAY','MALL PERSONNEL','#9ce9d3',1);
 storefront(1128,467,170,'SERVICE BAY','LOADING  /  EXIT','#9ce9d3',-1);
 // A few large housings, instead of rows of bright disconnected floaters.
 for(const [x,y,a,c] of [[147,508,100,'#df9c65'],[540,180,112,'#b6a582'],[798,745,124,'#97998a'],[1221,331,142,'#99b3a6'],[1263,603,142,'#66877d']]){
  box(x,y,a,15,130,9,'#382f30');box(x+8,y+4,a-16,7,129,2,c);
 }
 // Overhead cargo canopy at the service aperture, always above the route.
 box(1177,369,57,190,106,8,'#334247');
 box(1226,368,9,192,103,7,'#786b51');
 for(const y of [378,452,536])box(1181,y,49,6,100,6,'#354547');
 // Exposed steel lintels are overhead only. Never add road-level geometry to a shortcut.
 for(const x of [360,1128]){
  box(x,207,50,515,113,12,'#393740');
  box(x,375,50,178,102,9,'#50454a');
  for(const y of [207,361,553,708])box(x,y,50,14,0,113,'#55515c');
 }
}
// One-sided facade details, layered against the collider rather than adding road obstacles.
function wallFront(p){
 const {x,y,w:a,h:b}=p,s=cam.x<x?-1:cam.x>x+a?1:0;
 box(x,y,a,b,0,110,'#49434b');
 if(!s)return;
 const edge=s<0?x:x+a, isWest=x<770, north=y<400;
 const cinema=isWest&&north&&s<0, loading=!isWest&&s>0;
 const V=(u,z,d)=>[edge+s*d,y+u,z];
 const panel=(u,v,z,h,c,d=1,light=1,bias=-7)=>face([V(u,z,d),V(v,z,d),V(v,h,d),V(u,h,d)],c,light,false,1,bias);
 const stone=cinema?'#806365':loading?'#656661':'#746b61';
 const trim=cinema?'#b47856':loading?'#689d89':'#a18a73';
 panel(4,b-4,4,99,stone);
 panel(5,b-5,6,14,'#332d37',2);
 panel(3,b-3,96,103,'#34323c',2);
 panel(3,b-3,91,94,trim,2);
 for(const u of [8,53,111,b-15]){
  panel(u,u+6,15,96,'#34323c',3);
  panel(u+1,u+3,15,96,trim,4,.82);
 }
 if(cinema){
  panel(16,b-19,48,87,'#39292d',4);
  panel(20,b-23,51,81,'#c59764',5,.85,-9);
  // Stepped, original cinema marquee with a lit leading edge and a dark underside.
  const bx=s<0?edge-21:edge;
  box(bx,y+16,21,b-35,86,9,'#643c36');
  const m=edge+s*21.3;
  const edgeVert=(u,z)=>[m,y+u,z];
  face([edgeVert(16,88),edgeVert(b-19,88),edgeVert(b-19,91),edgeVert(16,91)],'#e6a56a',1,false,1,-3);
  for(let i=0;i<12;i++){
   const u=20+i*(b-43)/11;
   face([edgeVert(u,86.8),edgeVert(u+2,86.8),edgeVert(u+2,88.5),edgeVert(u,88.5)],i%4===2?'#856148':'#ffcf85',1.12,false,1,-4);
  }
  sign('MOONLIGHT 6',edge+s*6,y+b/2,75,'#fff0b8',1.22);
  sign('LATE SHOW  /  CLOSED',edge+s*6,y+b/2,56,'#fbda9c',.55);
  for(const u of [20,65,120]){
   panel(u,u+25,19,43,'#352c36',4);panel(u+2,u+23,21,41,'#a67a6e',5,.85,-9);
   face([V(u+4,24,6),V(u+12,38,6),V(u+21,24,6)],'#735665',.96,false,1,-12);
  }
 }else if(loading){
  // Corrugated freight panels, conduit, faded identification, distinct from a
  // breakable shutter. Details occupy the existing wall; clearance is unchanged.
  panel(7,b-8,11,70,'#465353',1.3,.92,-8);
  panel(16,b-17,13,70,'#22292b',2.4,1,-10);
  panel(24,b-25,16,66,'#475758',4,.9,-12);
  for(const z of [23,31,39,47,55,63])panel(25,b-26,z,z+1.7,'#75807a',5,.77,-14);
  for(const u of [14,b-20]){
   panel(u,u+5,15,76,'#b19460',5,1,-13);
   for(let z=18;z<70;z+=11){
    face([V(u,z,6),V(u+5,z+4,6),V(u+5,z+8,6),V(u,z+4,6)],'#352e2d',1,false,1,-16);
   }
  }
  panel(19,b-20,71,73,'#ac976f',5,.76,-12);
  // A conduit enters a plate at the end of each wall. Three big stains read
  // as water/rust marks without stipple noise or animated texture.
  panel(24,b-24,94,96,'#333f42',4);
  panel(b-28,b-25,74,96,'#333f42',5);
  panel(b-32,b-22,73,81,'#32363a',6,.97,-12);
  for(const [u,wide,reach] of [[35,9,35],[74,6,47],[b-46,13,53]]){
   face([V(u,66,6),V(u+wide,66,6),V(u+wide*.4,reach,6),V(u+1,reach-5,6)],'#4e3e32',1,false,.47,-16);
  }
  panel(50,b-51,77,90,'#1c2428',5,1,-13);
  sign(north?'FREIGHT 02':'DISPATCH 03',edge+s*6,y+b*.5,81,'#cfc499',.78);
 }else{
  for(const [u,v] of [[15,49],[62,107],[120,b-20]]){
   panel(u,v,17,77,'#292a33',4);
   panel(u+3,v-3,21,72,'#3b3b49',5,1,-9);
   for(const z of [32,52]){
    face([V(u+3,z,6),V(v-3,z+5,6),V(v-3,z+13,6),V(u+3,z+8,6)],'#7d6653',.94,false,1,-12);
   }
  }
 }
 // Coarse stains and chipped plaster, only close enough to read.
 if(fullMap||Math.hypot(cam.x-edge,cam.y-y-b*.5)<465){
  for(let i=0;i<9;i++){
   const u=9+(i*37)%(b-25),z=17+(i*17)%62;
   face([V(u,z,7),V(u+4,z+3,7),V(u+3,z+13+i%5,7),V(u-2,z+6,7)],i%3?'#3f3439':'#b89882',1,false,.24,-13);
  }
 }
}
const fossilAsphalt=['#444949','#4b4b48','#474343','#414548','#50514b'];
// The Canvas path has no panorama texture. Draw a horizon in angular
// coordinates, so the skyline and the driver's view turn together.
function distantLights(s,edge){
 const park=s.arena==='fossil',pier=s.arena==='pier',mill=s.arena==='ironworks',desert=s.arena==='drivein',town=s.arena==='suburbs'||s.arena==='airport';
 const peak=desert||park,ink=desert?'#702937':park?'#102b39':pier?'#162537':mill?'#361c21':town?'#171932':'#271433';
 if(edge<0||!Number.isFinite(edge))return;
 if(park){
  const glow=ctx.createLinearGradient(0,0,0,edge);
  glow.addColorStop(0,'#11ffb000');glow.addColorStop(.56,'#1ab69885');glow.addColorStop(.81,'#2da18c00');
  ctx.fillStyle=glow;ctx.fillRect(0,0,w,edge);
 }
 for(let j=0;j<2;j++){
  const count=peak?54+j*24:120+j*28;
  const halfView=Math.min(1.4,Math.atan(Math.max(cx,w-cx)/f)+.19);
  for(let i=0;i<count;i++){
   const a=ang(i*TAU/count,cam.a);
   if(Math.abs(a)>halfView)continue;
   const k=chance(i+j*93.6),left=cx+f*Math.tan(a),width=f*TAU/count/(Math.cos(a)**2);
   if(left>w||left+width*2<0)continue;
   const high=f*(peak?.12+.153*k:mill?.044+.09*k:.051+.19*k*k)*(j?.61:1)*(town||pier?.59:1);
   const top=edge-high,x=left+width*.06;
   ctx.fillStyle=j?ink:desert?'#a24541':mill?'#542327':park?'#335265':'#30304b';
   if(peak){
    const head=desert?.33:.08;
    trace([[left-width*.75,edge],[left+width*(.45-head),top],[left+width*(.45+head),top+2],[left+width*1.8,edge]]);
    ctx.fill();continue;
   }
   ctx.fillRect(x,top,width*.87,high+1);
   if(k>.68){
    ctx.fillRect(x+width*.3,top-high*.21,width*(mill?.27:.14),high*.22);
    ctx.fillStyle='#ff644c';ctx.fillRect(x+width*.32,top-high*.21,2,2);
   }
   ctx.fillStyle=mill?'#ec8731aa':k>.54?'#ffc273a8':'#7aaff9aa';
   for(let row=0;row<4;row++)if((i+row*5+j)%3)ctx.fillRect(x+width*.14,top+high*(.16+row*.2),width*(row%2?.54:.22),1.7);
  }
 }
}
function fossilSky(){
 // Roadside ridges drawn first, outside the driveable park, layer into the fog.
 for(const [offset,base,col] of [[235,0,'#242b34'],[105,1,'#313640']]){
  for(let i=0;i<12;i++){
   const x=-90+i*151,z=58+(i*47+base*15)%79,zz=39+(i*17)%24;
   for(const y of [-offset,930+offset])face([[x,y,0],[x+62,y,z],[x+85,y,z*.79],[x+147,y,zz],[x+159,y,0]],col,.94,true);
   const u=-100+i*102;
   for(const side of [-offset,1540+offset])face([[side,u,0],[side,u+61,z],[side,u+87,zz],[side,u+115,0]],col,1,true);
  }
 }
}
function fossilPaint(){
 // Paved loop with worn parking lines, not collision geometry or helpful-looking loot.
 for(const y of [132,779]){
  ground(139,y-12,1257,2.5,.032,'#d4b78a',.71,true,.67);
  for(let x=150;x<1390;x+=84)ground(x,y+46,39,3,.034,'#d5ba79',.8,true,.68);
 }
 for(const [x,y,a,b] of [[402,577,93,52],[912,567,119,54],[588,313,97,81],[1277,274,93,56],[618,702,123,39],[1024,496,122,35]]){
  face([[x,y+4,.04],[x+a*.66,y,.04],[x+a,y+b*.42,.04],[x+a*.71,y+b,.04],[x+18,y+b*.89,.04]],'#1f3139',1,true,.55);
  ground(x+17,y+b*.58,a*.39,3,.042,'#83a9a9',.88,true,.22);
 }
}
// Painted plywood cutout on the shop, in the same Y/Z plane as its ruler.
function heightCheck(x){
 const cut=(pts,color,layer=0)=>face(pts.map(([y,z])=>[x,y,z]),color,1,false,1,-8-layer);
 const hide='#193238',jade='#6db4a3',cream='#ffe7ae';
 cut([[284,89],[305,96],[321,111],[341,108],[347,118],[345,137],[352,146],[369,144],[381,136],[379,126],[360,126],[362,102],[354,91],[351,77],[337,77],[336,91],[320,91],[314,77],[301,77],[305,92]],hide);
 cut([[282,90],[308,98],[322,109],[342,106],[350,116],[347,136],[353,144],[368,142],[379,136],[378,129],[358,129],[359,103],[351,93],[347,80],[340,80],[338,94],[318,94],[312,80],[305,80],[309,95]],jade,1);
 cut([[311,96],[335,97],[353,106],[354,130],[378,131],[375,127],[358,126],[359,103],[348,94],[319,92]],cream,2);
 for(const [y,z] of [[309,99],[320,108],[332,108],[343,116],[342,127]])cut([[y-4,z-4],[y-3,z+6],[y+6,z]],'#df7851',2);
 cut([[352,136],[355,141],[362,140],[362,134],[356,132]],cream,3);
 cut([[357,137],[361,138],[360,133],[357,134]],hide,4);
 cut([[371,134],[375,134],[375,136]],hide,3);
 cut([[359,108],[381,106],[380,113],[400,99],[379,94],[380,100],[358,101]],'#ffb652',3);
 cut([[369,6],[378,6],[387,91],[378,91]],cream,1);
 for(let j=0;j<8;j++)cut([[370+j,13+j*10],[376+j,13+j*10],[376+j,16+j*10],[370+j,16+j*10]],hide,2);
}
function parkFront(p){
 const {x,y,w:a,h:b}=p,left=cam.x<x,edge=left?x-2:x+a+2;
 const panel=(u,v,z,t,c,bias=-5)=>face([[edge,u,z],[edge,v,z],[edge,v,t],[edge,u,t]],c,1,false,1,bias);
 if(p.kind==='wall'){
  box(x,y,a,b,0,79,'#32414a');
  if(!left&&cam.x<x+a)return;
  panel(y+4,y+b-4,8,58,'#101f2b');
  for(let u=y+8;u<y+b-15;u+=19){
   panel(u,u+15,14,54,'#2e4a50',-7);
   panel(u,u+15,47,53,'#b77554',-8);
  }
  panel(y,y+b,60,65,'#ac6145');
  if(y<420){
   heightCheck(edge);
   sign('GIFT SHOP',edge,321,69,'#ffe7ab',1);
  }else{
   panel(543,642,20,52,'#682f26',-9);
   panel(546,639,22,50,'#ff8842',-10);
   panel(548,637,24,48,'#391e23',-11);
   sign('EXIT 96 ›',edge,592,31,'#ffbd64',1.46);
   for(let u=550;u<640;u+=11)panel(u,u+3,56,59,'#ffbb65',-10);
  }
  return;
 }
 if(p.broken){
  for(const end of [384,528]){
   const d=end===384?1:-1;
   for(let j=0;j<3;j++){
    const z=12+j*17,u=end-d*11;
    face([[edge,u,z],[edge,end+d*5,z+7],[edge,u,z+15],[edge,u,z+10],[edge,end-d*4,z+7],[edge,u,z+5]],'#ffefbf',1,false,1,-14);
   }
   face([[edge,end,75],[edge,end+d*34,75],[edge,end+d*8,64],[edge,end,50]],'#b7573e',1,false,1,-8);
  }
  for(let j=0;j<8;j++)ground(x+j*6,y+8+j*17,17,4,.12,'#c8875e');
  return;
 }
 box(x,y,a,b,0,72,'#984739');
 panel(y,y+b,0,72,'#79352c');
 for(let z=4;z<72;z+=7)panel(y,y+b,z,z+1.6,'#b26942',-7);
 panel(394,518,35,56,'#341f24',-9);
 sign('RAM TO OPEN',edge,456,40,'#ffdb9a',1.36);
 for(const u of [392,414,436,458,480,502]){
  face([[edge,u,7],[edge,u+7,7],[edge,u+18,24],[edge,u+11,24]],'#f3d79a',1,false,1,-10);
 }
}
function photoSet(p,props){
 const {x,y,w:a,h:b}=p;
 if(p.broken){for(let i=0;i<6;i++)ground(x-5,y+22*i,28,10,.2,'#ac7255');return;}
 box(x,y,a,b,0,58,'#473d39');
 const X=cam.x<x?x-1:x+a+1;
 const art=(pts,col,layer)=>face(pts.map(([u,z])=>[X,y+u,z]),col,1,false,1,-layer);
 art([[3,4],[141,4],[141,55],[3,55]],'#dc8658',6);
 art([[3,5],[25,40],[47,29],[73,50],[118,10],[132,23],[141,4]],'#37616a',8);
 for(let j=0;j<7;j++){
  const u=5+j*20;
  art([[u,6],[u+9,6],[u+16,16],[u+7,16]],'#ffe2ad',10);
 }
 sign('PHOTO • BREAK',X,y+72,32,'#ffefcf',1.18,props);
}
function wetRoad(){
 // Two amber hooks wind around the rock. Broken reflections point back to the sign.
 ground(404,391,280,132,.04,'#be6934',1,true,.21);
 ground(575,284,110,350,.045,'#fc974f',1,true,.12);
 for(let j=0;j<28;j++){
  const x=494-j*9,y=572+(j*41)%55;
  ground(x,y,5+j%6,11+j%23,.055,'#ff9e47',1,true,.52-j*.014);
  ground(x,305+(j*67)%74,5+j%4,11+j%19,.055,'#73baca',1,true,.28-j*.008);
 }
 for(const side of [-1,1])for(const offset of [34,74,114]){
  const y=456+offset*side;
  face([[602,y],[625,y+14*side],[648,y],[648,y+7*side],[625,y+21*side],[602,y+7*side]].map(([x,v])=>[x,v,.06]),'#ffcc7b',1,true,.84);
 }
}
function fossilFixtures(admission,expanded){
 const gateX=505,gateY=384,gateW=58,gateH=144;
 // Continuous upper shop wall leaves the busted route open below.
 box(gateX,275,gateW,384,79,12,'#63533e');
 box(gateX-4,273,gateW+8,389,89,4,'#b56d54');
 box(gateX-13,gateY,14,gateH,73,6,'#64453e');
 const side=cam.x<gateX?-1:cam.x>gateX+gateW?1:0;
 if(side)sign('FOSSIL FALLS',side<0?gateX-12:gateX+gateW+3,gateY+gateH*.5,83,admission?'#ffdb9a':'#f7c381',1.22);
 if(expanded)return;
 // Distant safety rails carry the edge, without artificial road blockers.
 for(const x of [0,1537]){
  box(x,0,3,930,13,3,'#525c61');
  for(let y=30;y<930;y+=100)box(x,y,3,5,0,22,'#646b68');
 }
 for(const y of [0,927]){
  box(0,y,1540,3,13,3,'#535c5f');
  for(let x=30;x<1540;x+=130)box(x,y,4,3,0,20,'#636965');
 }
 for(const [x,y] of [[395,53],[1105,53],[408,878],[1130,878]]){
  box(x,y,6,6,0,112,'#434b49');
  box(x,y,20,7,106,7,'#796951');box(x+7,y+1,11,5,105,2,'#f4b77b');
 }
}
function fossilCliff(p,admission){
 const {x,y,w:a,h:b}=p;
 box(x,y,a,b,0,8,'#5e5850');
 if(a>b)return; // Draw the landmark once, on the long north-south collider.
 const X=x+a*.5,Y=y+b*.5;
 const ring=(r,z,phase)=>Array.from({length:9},(_,i)=>{const t=(i+phase)*TAU/9,q=1+(i%3-1)*.1;return [X+Math.cos(t)*r*q,Y+Math.sin(t)*r*q*.93,z+(i*19)%11];});
 const base=ring(76,4,0),step=ring(64,33,.14),peak=ring(33,82,.32),rim=ring(18,77,.42);
 const stone=['#726050','#534846','#8b6950','#66584f','#413f42','#5c5046','#7d634d','#4f4842','#574847'];
 for(let i=0;i<9;i++){
  const j=(i+1)%9,c=stone[i],col=stone[(i+2)%9];
  face([base[i],base[j],step[j],step[i]],c,.87);face([step[i],step[j],peak[j]],col,1);
  face([step[i],peak[j],peak[i]],c,.94);
  face([peak[i],peak[j],rim[j],rim[i]],col,.9);
 }
 face(rim,'#332526',1);
 if(admission)return;
 // Original, sun-bleached roadside sauropod. Sculptural silhouettes stay
 // within the rock footprint; nothing here changes driving collisions.
 const P=(v,z,d)=>[X+d,Y+v,z];
 const edge=[[-46,95],[-25,98],[-11,107],[9,108],[21,116],[26,145],[36,151],[49,148],[44,140],[37,139],[34,111],[27,98],[15,97],[14,86],[7,86],[6,97],[-10,97],[-13,85],[-20,85],[-19,96],[-30,93],[-46,89]];
 const far=edge.map(([v,z])=>P(v,z,-6)),near=edge.map(([v,z])=>P(v,z,6));
 for(let i=0;i<edge.length;i++){const j=(i+1)%edge.length;face([far[i],far[j],near[j],near[i]],'#524943',.96);}
 face(far,'#776349',.87,false,1,-.8);face(near,'#866f50',.94,false,1,-.8);
 const s=cam.x<X?-1:1,d=s*6.25;
 face([P(38,145,d),P(42,145,d),P(41,143,d)],'#312b2d',1,false,1,-2);
}
function fossilShopWall(p){
 const {x,y,w:a,h:b}=p;
 box(x,y,a,b,0,80,'#6b5750');
 const side=cam.x<x?-1:cam.x>x+a?1:0;if(!side)return;
 const edge=(side<0?x:x+a)+side*.8,V=(u,z)=>[edge,y+u,z];
 const panel=(u,v,z,h,col,bias=-4)=>face([V(u,z),V(v,z),V(v,h),V(u,h)],col,1,false,1,bias);
 panel(0,b,4,14,'#45383a');panel(5,b-5,17,58,'#3a302e');panel(9,b-9,20,55,'#786547',-6.5);
 for(let u=16;u<b-10;u+=20)panel(u,u+4,20,55,'#403a39',-8);
 panel(1,b-2,58,65,'#a37752');
 sign(y<420?'GIFT SHOP':'EXIT 96',edge,y+b*.5,70,'#e8b387',.88);
}
// The legs stay on their actual collision footprints. In the single
// match the projected picture folds west off them, opening the middle.
function movieScreen(door,time,drop=0){
 const front=cam.x<944,X=front?918:970;
 const a=drop*drop*Math.PI*.5,c=Math.cos(a),d=Math.sin(a);
 let picture=false;
 const flat=(pts,col,layer=0,light=1)=>{
  if(picture&&drop>0){
   if(cam.chase&&Math.abs(cam.driverY-465)<320&&cam.x>710&&cam.x<980&&drop>.64)return;
   const z0=76-75*drop*drop;
   face(pts.map(([y,z])=>[944+(X-944)*c-(z-76)*d,y,z0+(z-76)*c]),col,light*(1-.69*drop),false,1,-layer,drop<.46);
  }else face(pts.map(([y,z])=>[X,y,z]),col,light,false,1,-layer,true);
 };
 const panel=(u,v,z,t,col,layer=0,light=1)=>flat([[u,z],[v,z],[v,t],[u,t]],col,layer,light);
 for(const y of [157,552]){
  box(920,y,48,221,0,84,'#5d3e47');
  for(let j=0;j<5;j++)panel(y+j*44,y+j*44+5,1,84,'#d39469',8);
  panel(y,y+221,5,10,'#fbb472',10);
 }
 picture=true;
 if(drop<1){
 panel(150,780,76,262,'#231c30',4);
 panel(161,769,85,253,'#b94e54',24,1.4);
 panel(161,769,85,185,'#ff9760',30,1.32);
 // A sun sinking into a cut-paper desert on a scratched print.
 const circle=(y,z,r,col,depth)=>flat(Array.from({length:26},(_,i)=>[y+r*Math.cos(i*TAU/26),z+r*Math.sin(i*TAU/26)]),col,depth,1.55);
 circle(489,169,75,'#ffe19c',42);
 circle(462,190,48,'#992f52',46);
 for(let i=0;i<3;i++)panel(402,571,128+12*i,131+12*i,'#ee7957',55);
 flat([[161,85],[161,161],[210,159],[238,129],[301,162],[362,140],[438,111],[577,142],[590,169],[619,171],[636,130],[720,147],[769,160],[769,85]],'#833754',69);
 flat([[161,85],[161,107],[220,136],[271,125],[308,140],[411,97],[545,112],[682,98],[769,143],[769,85]],'#342637',75);
 for(let i=0;i<3;i++){
  const y=197+(i*193+Math.floor(time*5)*7)%527;
  panel(y,y+1.4,100,241,'#ffdfa6',80);
 }
 for(const y of [153,765])for(let j=0;j<9;j++)panel(y,y+9,88+j*19,97+j*19,'#ffc165',85,1.5);
 panel(150,780,76,80,'#ffce91',91,1.6);
 for(let y=168;y<771;y+=46)panel(y,y+15,257,261,'#fcb277',70,1.55);
 }
 picture=false;
 if(door.broken){
  for(const y of [378,552]){
   const d=y===378?1:-1;
   flat([[y,78],[y+d*58,77],[y+d*23,61],[y+d*15,67],[y,33]],'#df925e',16);
   panel(y-3,y+4,0,64,'#6ff8fa',17,1.42);
  }
  return;
 }
 box(920,378,48,174,0,76,'#993444');
 panel(378,552,1,74,'#cc4441',7,1.16);
 panel(384,546,22,58,'#421c31',16);
 for(let j=0;j<8;j++){
  const y=382+j*21;
  flat([[y,3],[y+10,3],[y+19,19],[y+9,19]],'#ffe29d',20,1.35);
  panel(y,y+11,63,70,'#ffdc80',21,1.35);
 }
 sign('RIP SCREEN',X,465,34,'#fff0bd',1.74,null,970);
}
function tower(p){
 const {x,y,w:a,h:b}=p;
 box(x,y,a,b,0,86,'#613c44');
 box(x-3,y-3,a+6,b+6,74,5,'#ffa84e');
 box(x-5,y-5,a+10,b+10,80,46,'#876056');
 box(x-9,y-9,a+18,b+18,125,6,'#362537');
 box(x+10,y+22,3,3,131,61,'#1f2431');
 for(let i=0;i<3;i++)box(x+9,y+8+i*3,5,32-i*6,180-i*14,2,'#e99c6a');
 for(const X of [x-6,x+a+6]){
  box(X,y+8,2,b-16,91,20,'#352234');
  box(X-1,y+36,4,33,96,10,'#fff6bd');
 }
 for(let i=0;i<4;i++)box(x-1,y+12+i*25,2,7,4,61,'#b67b63');
 sign('87.3 FM',x-8,y+54,52,'#ffc77a',1.25,[]);
 // Tapered projector beam high above the road. In full sun nobody would see it.
 if(!sunUp(scene)&&!(scene?.night?.sites?.[0]?.warnedAt!=null&&scene.time>=scene.night.sites[0].warnedAt))face([[x+a+8,y+36,97],[x+a+8,y+65,104],[916,705,225],[916,231,120]],'#ffe1ac',1,false,.13);
}
function lotGround(expanded){
 // Fan out the parking bays toward the screen. The centre lane is clear.
 for(const side of [-1,1])for(const X of [160,388,629,1060,1310]){
  for(let j=0;j<4;j++){
   const y=465+side*(122+j*82);
   face([[X,y,.06],[X+130,y-22*side,.06],[X+130,y+3-22*side,.06],[X,y+3,.06]],'#d7a179',1,true,.69);
  }
 }
 for(const y of [372,558]){
  ground(30,y,1480,3,.06,'#f6b066',1,true,.75);
  for(let x=40;x<1500;x+=53)ground(x,y+7,15,6,.06,'#d2935e',1,true,.68);
 }
 if(expanded)return;
 for(const y of [8,915]){
  box(0,y,1540,4,0,22,'#52323b');
  for(let x=38;x<1520;x+=120)box(x,y,7,7,22,7,'#ff9161');
 }
 for(const x of [5,1531])box(x,0,4,930,0,22,'#52323b');
}
function speakers(p){
 if(p.broken)return;
 const {x,y,w:a,h:b}=p;
 box(x,y,a,b,0,11,'#935548');
 for(const X of [x+10,x+a*.5,x+a-10]){
  box(X,y+13,4,5,11,29,'#c68763');box(X-6,y+6,16,18,33,18,'#574556');
  for(let j=0;j<3;j++)box(X-7,y+8,18,14,36+j*5,2,'#b88a7b');
 }
}
// The two breakable park landmarks use the same collision shape as the
// counters in the mall, with their own silhouettes and material details.
function parkExhibit(p,props){
 const {x,y,w:a,h:b}=p,Y=y+b/2;
 if(p.feature==='ticket-booth'){
  box(x,y,a,b,0,23,'#814239');
  box(x-1,y-1,a+2,b+2,22,3,'#e7b76a');
  box(x+3,y+3,a-6,b-6,25,26,'#254555');
  for(let i=0;i<=3;i++)box(x+2+(a-7)*i/3,y+1,3,b-2,24,29,'#e8bd83');
  box(x-3,y-3,a+6,b+6,50,13,'#8d3931');
  box(x-4,y-4,a+8,b+8,62,2,'#edc891');
  const d=cam.y<Y?-1:1,edge=Y+d*b/2,yy=edge+d*3.2;
  for(let i=0;i<12;i++){
   const u=x-3+(a+6)*i/12,v=u+(a+6)/12;
   face([[u,yy,51],[v,yy,51],[v,yy+d*7,44],[u,yy+d*7,44]],i%2?'#b54233':'#f9d59b',1);
  }
  for(let i=0;i<3;i++){
   const u=x+17+i*(a-7)/3;
   box(u-8,edge-1,16,2,25,6,'#3e2930');
   box(u-6,edge-1.5,12,3,31,1,'#de9a58');
   gpu?.halo([u,edge,42],11,'#ffbb56',.35);
  }
  sign('TICKETS',x+a/2,yy,56,'#ffdc9c',.85,props,360);
  return;
 }
 box(x,y,a,b,0,12,'#393747');
 box(x+2,y+2,a-4,b-4,12,3,'#a98251');
 box(x+9,Y-3,5,6,14,15,'#695341');box(x+60,Y-3,5,6,14,16,'#695341');
 // An arched fossil rib cage, with paired ribs meeting the spine.
 const bone='#e7d2a7';
 for(let i=0;i<8;i++){
  const u=x+11+i*8,h=25+13*Math.sin((i+1)*.35),r=6+7*Math.sin(i*.47);
  box(u,Y-2.4,8,4.8,h,3.6,bone);
  for(const d of [-1,1]){
   const points=[[0,h+1],[r*.83,h-1],[r,h-8],[r*.67,18]];
   for(let j=1;j<4;j++){
    const [v,z]=points[j-1],[w,k]=points[j];
    face([[u,Y+v*d,z],[u+3,Y+v*d,z],[u+3,Y+w*d,k],[u,Y+w*d,k]],bone,d>0?.85:1);
   }
  }
 }
 box(x+71,Y-3,5,6,26,18,'#c4a87b');
 box(x+69,Y-7,16,14,40,11,bone);box(x+82,Y-5,10,10,40,6,'#ceb98c');
 for(const d of [-1,1])box(x+77,Y+d*7-.6,4,1.2,45,4,'#453844');
 for(const v of [-4,2])box(x+86,Y+v,4,2,37,3,'#fff0cd');
}
function supplyCrate(p,props){
 const {x,y,w:a,h:b}=p,X=x+a/2,Y=y+b/2,bz=p.baseZ||0;
 const repair=p.drop==='repair',item=root.Wreck?.supplies[p.drop],tint=repair?'#83f9bf':p.drop==='weapon'?'#ffd679':item?.color||'#ffd679';
 const packed=p.feature!=='reel'&&Math.hypot(X-cam.x,Y-cam.y)<800&&gpu?.item?.('cargo',X,Y,bz,-Math.PI/2,a/36,null,tint);
 if(packed){
  gpu.shade?.(X,Y,bz,0,a*.79,b*.79,.8);
  gpu.halo([X,Y,bz+25],24,tint,.28,true);
 }else cratePanels(p,X,Y,bz,tint,repair);
 // The driving lesson's crate is lit so a new player cannot miss it.
 if(p.feature==='target'){
  gpu?.halo([X,Y,bz+16],46,'#ffd84d',.6,true);
  face([[X-7,Y,bz+66],[X+7,Y,bz+66],[X,Y,bz+52]],'#ffd84d',1,true);
  face([[X,Y-7,bz+66],[X,Y+7,bz+66],[X,Y,bz+52]],'#ffd84d',1,true);
 }
 sign(p.feature==='target'?'SHOOT THIS':repair?'ARMOR CRATE':(item?.label||'AMMO').toUpperCase()+' CRATE',X,Y,bz+34,tint,.63,props,310);
}
function cratePanels(p,X,Y,bz,tint,repair){
 const {x,y,w:a,h:b}=p;
 gpu?.body(true,16);
 box(x,y,a,b,bz,22,repair?'#4a7a72':'#9a6a50');
 gpu?.body(false);
 box(x-.5,y-.5,a+1,b+1,bz+20,3,'#2b2b39');
 box(x+2,y+2,a-4,b-4,bz+23,1,repair?'#60ad81':p.drop==='weapon'?'#d69c50':tint);
 if(fullMap||Math.hypot(X-cam.x,Y-cam.y)<430){
  for(const d of [-1,1]){
   box(X+10*d-1.5,y-.5,3,b+1,bz,24.5,'#9d9893');
   box(x-.5,Y+10*d-1.5,a+1,3,bz,24.5,'#75737a');
  }
  if(p.feature==='reel'){
   const reel=(r,z,col)=>face(Array.from({length:12},(_,i)=>[X+r*Math.cos(i*TAU/12),Y+r*Math.sin(i*TAU/12),bz+z]),col);
   reel(11,25,'#342c44');reel(8,25.25,'#a1a2ab');reel(4,25.5,'#342c44');
  }
  for(const axis of [0,1]){
   const d=(axis?cam.y-Y:cam.x-X)<0?-1:1;
   const at=(v,h)=>axis?[X+v,Y+d*(b*.5+.12),bz+11+h]:[X+d*(a*.5+.12),Y+v,bz+11+h];
   const icon=repair?[[-2,6],[2,6],[2,2],[6,2],[6,-2],[2,-2],[2,-6],[-2,-6],[-2,-2],[-6,-2],[-6,2],[-2,2]]:[[0,7],[6,0],[0,-7],[-6,0]];
   face(icon.map(([v,h])=>at(v,h)),tint,1,false,1,-2,true);
  }
 }
}
function barrel(p,props){
 const {x,y,w:a,h:b}=p,X=x+a/2,Y=y+b/2,bz=p.baseZ||0;
 if(p.broken){
  ground(x-4,y-4,a+8,b+8,bz+.32,'#191216',1,false,.72);
  return;
 }
 if(Math.hypot(X-cam.x,Y-cam.y)<800&&gpu?.item?.('fuel',X,Y,bz,-Math.PI/2)){
  gpu.shade?.(X,Y,bz,0,19,19,.78);
 }else drumPanels(X,Y,bz);
 gpu?.halo([X,Y,bz+22],22,'#ff6633',.22,true);
 sign('FUEL',X,Y,bz+39,'#ffd470',.56,props,310);
}
function drumPanels(X,Y,bz){
 const sides=14,pts=(r,z)=>Array.from({length:sides},(_,i)=>[X+r*Math.cos(i*TAU/sides),Y+r*Math.sin(i*TAU/sides),bz+z]);
 // A steel drum: rolled hoops, a hazard band and a rimmed lid with two bungs.
 const hoops=[[11.5,0],[12,1.4],[12,9.4],[12.8,10.4],[12,11.4],[12,18.8],[12.8,19.8],[12,20.8],[12,28.6],[12.5,29.4],[12.3,30.6]].map(([r,z])=>pts(r,z));
 gpu?.body(true);
 for(let k=0;k<hoops.length-1;k++)for(let i=0;i<sides;i++){
  const j=(i+1)%sides,band=k===4;
  face([hoops[k][i],hoops[k][j],hoops[k+1][j],hoops[k+1][i]],band?i%2?'#e8b53a':'#2a2023':k>7?'#7b2a28':'#a82c2a',.68+.28*Math.sin(i*TAU/sides));
 }
 face(pts(11.4,29.6),'#4c1b1d',.9);
 gpu?.body(false);
 for(const [r,a] of [[2.1,.7],[1.2,3.8]])face(UNIT[10].map(([u,v])=>[X+7.5*Math.cos(a)+r*u,Y+7.5*Math.sin(a)+r*v,bz+30]),'#b9a48c',1,false,1,-1);
}
function additiveFace(pts,col,alpha){
 if(hug)return bend(pts,p=>additiveFace(p,col,alpha));
 if(gpu?.add)gpu.add(pts,col,alpha);
 else face(pts,col,1.25,false,Math.min(.85,alpha*.7),-2,true);
}
const scorchMap=new WeakMap(),fireContours=new WeakMap();
function recordScorch(s,flashes){
 let store=scorchMap.get(s);
 if(!store||s.time<store.lastTime){store={seen:new Set(),list:[],down:[],lastTime:s.time};scorchMap.set(s,store);}
 store.lastTime=s.time;
 if(flashes)for(const e of flashes){
  if(e.type!=='wreck'&&e.type!=='blast'||e.time>s.time)continue;
  const key=e.time.toFixed(3)+'|'+Math.round(e.x)+'|'+Math.round(e.y);
  if(store.seen.has(key))continue;
  store.seen.add(key);
  for(const d of store.list)if(!d.covered&&Math.abs(e.z-d.z)<28&&(d.x-e.x)**2+(d.y-e.y)**2<144){
   d.covered=true;d.contours=null;
  }
  store.list.push({x:e.x,y:e.y,z:Math.max(0,(e.z||0)-(e.type==='wreck'?18:16)),r:e.type==='wreck'?52:38,t:e.time,wreck:e.type==='wreck',power:limit(e.life/(e.type==='wreck'?.98:.72),.5,1)});
 }
 while(store.list.length&&s.time-store.list[0].t>18)store.list.shift();
 if(store.list.length>36)store.list.splice(0,store.list.length-36);
 if(store.seen.size>180)store.seen.clear();
 // When and how each wrecked car went down, so its parts can fly and settle.
 for(const c of s.cars){
  if(c.hp>0||c.sunk){store.down[c.id]=null;continue;}
  if(store.down[c.id])continue;
  const wreck=s.night?.wrecks?.findLast(w=>w.id===c.id&&w.t<=s.time);
  if(wreck){store.down[c.id]=wreckFlight(s,wreck);continue;}
  const hit=store.list.findLast(q=>q.wreck&&s.time-q.t<1.2&&Math.hypot(q.x-c.x,q.y-c.y)<90);
  store.down[c.id]={t:hit?hit.t:s.time-30,x:c.x,y:c.y,z:c.z||0,floor:c.roadZ||0,a:c.a,vx:c.vx||0,vy:c.vy||0,
   parts:Array.from({length:8},(_,i)=>{const a=c.a+(i?i*2.399+c.id:.9),far=i?34+chance(i+c.id*9)*58:74;return {a,far:reach(c.x,c.y,a,far,s.props)};})};
 }
 return store.list;
}
// How far something can slide from a point before it meets a wall.
function reach(x,y,a,far,props){
 for(let d=16;d<far;d+=8){
  const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d;
  for(const p of props)if(!p.broken&&u>p.x-5&&u<p.x+p.w+5&&v>p.y-5&&v<p.y+p.h+5)return Math.max(10,d-10);
 }
 return far;
}
// A repeatable number from 0 to 1.
function chance(n){const v=Math.sin(n*127.1+11.7)*43758.5453;return v-Math.floor(v);}
// Height above the floor of something thrown up, with three dying bounces.
function toss(t,up,from){
 let h=from,v=up;
 for(let i=0;i<4;i++){
  const hit=Math.sqrt(v*v+520*h),land=(v+hit)/260;
  if(t<land)return Math.max(0,h+v*t-130*t*t);
  t-=land;v=hit*.36;h=0;
 }
 return 0;
}
const damageFx=new WeakMap();
function damageFragments(s){
 let store=damageFx.get(s);
 if(!store||s.time<store.time){store={time:s.time,impacts:[],list:[]};damageFx.set(s,store);}
 store.time=s.time;
 for(const c of s.cars){
  const metal=c.metal,now=metal?.impacts||0,prior=store.impacts[c.id]||0;store.impacts[c.id]=now;
  if(now<=prior)continue;
  const side=metal.doorSide||metal.lampSide||1,front=metal.hood>.4,ca=Math.cos(c.a),sa=Math.sin(c.a);
  const lx=front?18:0,ly=side*13,x=c.x+lx*ca-ly*sa,y=c.y+lx*sa+ly*ca,seed=c.id*47+now*13;
  const add=(kind,index,total,life)=>{
   const a=c.a+(front?0:side*Math.PI/2)+(chance(seed+index)-.5)*1.45,v=50+chance(seed+index*3)*125;
   store.list.push({kind,x,y,z:(c.z||0)+14+chance(seed+index+5)*20,floor:c.roadZ||0,deck:c.deck??-1,
    vx:Math.cos(a)*v+(c.vx||0)*.24,vy:Math.sin(a)*v+(c.vy||0)*.24,vz:82+chance(seed+index+9)*124,
    t:s.time,life,size:kind==='glass'?.6+chance(seed+index+8)*.9:kind==='seat'?3+chance(seed+index+2)*3:1.3+chance(seed+index+4)*1.6,
    spin:chance(seed+index+7)*TAU,color:index%3,seed:seed+index});
  };
  for(let i=0;i<3;i++)add('spark',i,3,.62);
  if(metal.glass>.1)for(let i=0;i<9;i++)add('glass',i+9,3,3.2+i%3*.7);
  if(metal.door>.16)for(let i=0;i<2;i++)add('seat',i+6,2,5.2);
 }
 while(store.list.length&&s.time-store.list[0].t>6)store.list.shift();
 if(store.list.length>180)store.list.splice(0,store.list.length-180);
 return store.list;
}
function drawDamageDebris(s,time,quiet){
 const parts=damageFragments(s);
 for(const p of parts){
  const age=time-p.t;if(age<0||age>p.life||!visible(p.x,p.y,42))continue;
  const move=(1-Math.exp(-2.8*Math.min(age,1.55)))/2.8,x=p.x+p.vx*move,y=p.y+p.vy*move;
  const floor=fragmentFloor(s,p,x,y),z=floor+.5+toss(age,p.vz,p.z-p.floor),fade=Math.min(1,(p.life-age)*2);
  if(p.kind==='spark'){
   if(age<.42){const dx=p.vx*.045,dy=p.vy*.045;additiveFace([[x-dx,y-dy,z],[x+dx*.25,y+dy*.25,z+1],[x+dx,y+dy,z]],age<.15?'#fff0c4':'#ff9f43',fade);}
  }else if(p.kind==='glass'){
   const a=p.spin+age*5,u=Math.cos(a)*p.size,v=Math.sin(a)*p.size;
   face([[x-u,y-v,z],[x+v,y-u,z+p.size*1.2],[x+u,y+v,z+.4],[x-v,y+u,z]],p.color===1?'#d8f8f6':'#86c9d4',1.15,false,fade*.88,-2,true);
   const glint=chance(Math.floor(age*22)+p.seed);
   if(!quiet&&age<1.6&&glint>.72)glintAt(x,y,z+.8,(glint-.72)*3.4*fade);
  }else{
   const a=p.spin+age*1.7,u=Math.cos(a)*p.size,v=Math.sin(a)*p.size;
   face([[x-u,y-v,z],[x+v*.55,y-u*.55,z+1.2],[x+u,y+v,z],[x-v*.42,y+u*.42,z-.25]],p.color===1?'#473a3c':'#76665f',.9,false,fade*.74,-1);
  }
 }
}
// Simulated fire and smoke. `soft` is true once their films are on the card.
let soft=false,windNow={x:.86,y:-.50,k:.65};
// Let a missed frame pass. Persistent pressure sheds secondary fragments
// and smoke before dropping resolution. Gameplay and hazard cues never
// depend on this budget. Photo mode always uses the full detail setting.
let fxLevel=0,lampMist=0;
const pacing=new WeakMap();
const blastRadius=d=>74*(d.wreck?1:.76)*d.power;
function effectLevel(s,o){
 if(o.photo||o.mode!=='playing'&&o.mode!=='replay')return 0;
 let p=pacing.get(s);
 if(!p){p={slow:0,clear:0,level:0};pacing.set(s,p);}
 const dt=o.dt;
 if(dt>0&&dt<.12){
  if(dt>.021){p.slow+=Math.min(.042,dt);p.clear=0;}
  else{p.slow=Math.max(0,p.slow-dt*.45);p.clear+=dt;}
  if(p.slow>.27){p.level=Math.min(2,p.level+1);p.slow=0;}
  if(p.clear>1.6&&p.level){p.level--;p.clear=0;}
 }
 // Only count fireballs in the draw volume. A pile-up behind the camera
 // shouldn't lower the particle budget or shorten road reflections.
 let fires=0;
 const list=scorchMap.get(s)?.list;
 if(list)for(let i=list.length-1;i>=0&&s.time-list[i].t<1.3;i--){
  const d=list[i];
  if(!cam){fires++;continue;}
  if(!visible(d.x,d.y,190))continue;
  // Budget by the screen area the blast covers. A fireball spanning
  // a third of the picture height counts as one, smaller ones cost less.
  const depth=view([d.x,d.y,d.z])[2];
  const span=6*blastRadius(d)*f/(h*Math.max(NEAR,depth));
  fires+=Math.min(1,span*span);
 }
 return Math.max(p.level,fires>=7?2:fires>=4?1:0);
}
const BLAST=0,SMOKE=1,FLAME=2;
// Smoke that stays where it was made while the car drives on.
function trail(c,at,n,life,o){
 const now=scene?.time??0,m=chassis.get(c),floor=c.roadZ||0;
 const ws=16*windNow.k,wx=windNow.x*ws,wy=windNow.y*ws;
 for(let i=0;i<n;i++){
  const beat=now/life+i/n,ph=beat%1,age=ph*life,seed=Math.floor(beat)*7+i+c.id*31,past=m?.past;
  let dx=-(c.vx||0)*age*.8,dy=-(c.vy||0)*age*.8;
  if(past?.length){
   let q=past[0];
   for(let k=past.length-1;k>=0;k--)if(past[k].t<=now-age){q=past[k];break;}
   dx=q.x-c.x;dy=q.y-c.y;
  }
  const drift=(chance(seed)-.5)*o.spread*(.4+ph);
  gpu.puff(SMOKE,5+ph*40,at[0]+dx+drift+age*wx,at[1]+dy+(chance(seed+.5)-.5)*o.spread*(.4+ph)+age*wy,at[2]+age*o.rise,
   ease(o.from,o.to,Math.sqrt(ph)),chance(seed+.3)*TAU,o.tint[0],o.tint[1],o.tint[2],o.alpha*Math.min(1,ph*7)*(1-ph*ph)*(1-ph*.4),0,floor);
 }
}
// Tongues of fire that keep starting again, each from a different moment.
function blaze(at,n,size,heat,o={}){
 const now=o.quiet?0:scene?.time??0,wide=o.wide??size*.5,pull=o.pull||0;
 if(pull)at=[at[0]-F[0]*pull,at[1]-F[1]*pull,at[2]];
 for(let i=0;i<n;i++){
  const beat=now/.86+i/n+(o.seed||0)*.37,ph=o.quiet?.4:beat-Math.floor(beat),k=Math.floor(beat)*5+i+(o.seed||0)*17;
  const r=size*(.72+.5*chance(k)),a=k*2.399,d=wide*Math.sqrt(chance(k+.6));
  gpu.puff(FLAME,chance(k+.2)*42+ph*21,at[0]+Math.cos(a)*d,at[1]+Math.sin(a)*d,at[2]+r*.82,r,(chance(k+.8)-.5)*.35,
   .10,.085,.09,.55,heat*Math.sin(Math.min(1,ph*1.15)*Math.PI)**.6,o.floor??at[2]-4);
 }
}
// Torn sheet metal: a jagged piece bent along a crease, burnt on one side.
// Resting parts are immutable. Cache the solved corners, including the
// height of bridges or hills. Earlier replay times still use the launch.
const landed=new WeakMap(),disturbed=new WeakMap();
// Move a settled shard when a passing tire catches it. Keep the initial
// launch immutable so rewinding before the kick restores the old position.
function kickedShard(s,p,time,x,y){
 let k=disturbed.get(p);
 if(k&&time<k.t){disturbed.delete(p);k=null;}
 let age=k?time-k.t:1;
 if(k){
  const t=1-Math.exp(-age*5);
  x=k.x+k.dx*t;y=k.y+k.dy*t;
 }
 if(age>.65)for(const c of s.cars){
  if(!c.hp||Math.abs((c.z||0)-p.floor)>15||Math.abs(c.x-x)>32||Math.abs(c.y-y)>32)continue;
  const v=Math.hypot(c.vx,c.vy);if(v<74)continue;
  const dx=x-c.x,dy=y-c.y,side=(dy*c.vx-dx*c.vy)/v;
  if(Math.abs(side)>24||Math.abs(side)<5)continue;
  const fling=Math.sign(side)*Math.min(32,v*.115)/v;
  k={x,y,t:time,dx:c.vx*.12-c.vy*fling,dy:c.vy*.12+c.vx*fling};
  disturbed.set(p,k);landed.delete(p);age=0;break;
 }
 return {x,y,z:age<.65?toss(age,60,0):0,moving:age<.65};
}
function restPart(key){
 const piece=landed.get(key);
 if(!piece)return false;
 if(piece.wheel)looseTire(piece.type,piece.wheel,piece.spin,piece.id,piece.paint);
 else if(!visible(piece.x,piece.y,14))return true;
 else if(piece.panel)drawPanel(piece);
 else drawShard(piece);
 return true;
}
function looseTire(type,at,spin,id,paint){
 const car=root.LCRCars?.[type];
 if(gpu&&car){gpu.wheel?.(type,at,spin,id,id&&tone(paint||paintwork[type]));return;}
 const r=car?.radius||8,side=(car?.width||6.5)*.5;
 const ring=(outer,scale)=>wheelRings[10].map(([x,z])=>[
  at[0]+at[3]*x*scale+at[6]*outer+at[9]*(r+z*scale),
  at[1]+at[4]*x*scale+at[7]*outer+at[10]*(r+z*scale),
  at[2]+at[5]*x*scale+at[8]*outer+at[11]*(r+z*scale)]);
 const a=ring(-side,r),b=ring(side,r);
 for(let i=0;i<10;i++){
  const j=(i+1)%10;
  face([a[i],a[j],b[j],b[i]],'#25242d',.8+.2*Math.sin(i*.63+spin));
 }
 face(a,'#191921');face(b,'#191921');
 for(const sign of [-1,1]){
  face(ring(sign*(side+.1),r*.63),'#968d83',1,false,1,-1);
  face(ring(sign*(side+.25),r*.33),'#353338',1,false,1,-2);
 }
}
function drawShard(p){
 face(p.a,p.col,.92,false,p.alpha,-2);
 face(p.b,p.col,.64,false,p.alpha,-2);
 face(p.c,p.col,.44,false,p.alpha,-2);
 face(p.d,'#8a8380',.62,false,p.alpha,-2);
}
// Parts a wreck throws off that anyone would know: a hood, a door, a bumper, a
// fender, an exhaust and a hubcap. Each is a few bent plates in its own space,
// x along the car, y across it and z out of the paint. A plate has a colour for
// its painted side and one for its back, and shows whichever faces the camera,
// so no two faces ever share a plane.
const BACK='#4b474b',BARE='#a49d98',RUBBER='#26242a',CHROME='#cfcac4';
const PANELS=(()=>{
 const P=0,out={};
 // Buckled across the middle, with one corner folded up.
 const hood=[[-9,-9.5,.4],[-9,0,1],[-9,9.5,0],[-.6,-10,4.6],[.4,0,5.4],[1,10,3.7],[9,-8.6,0],[9.6,0,1.1],[8.4,8.4,3.4]],h=(...i)=>i.map(k=>hood[k]);
 out.hood=[[h(0,3,4,1),P,BACK],[h(1,4,5,2),P,BACK],[h(3,6,7,4),P,BACK],[h(4,7,8,5),P,BACK],
  [[hood[0],hood[1],[-9.9,0,.4],[-9.8,-9.3,0]],BARE,BARE],[[hood[6],hood[7],[10.4,0,.3],[9.9,-8.3,-.5]],BARE,BARE]];
 // The lower half bends inward. The frame keeps a few teeth of its glass.
 const low=[[-9,-5,.6],[.5,-5.4,-.9],[9,-5,.8],[9.2,4,.2],[.3,4,-1.3],[-8.8,4,0]],d=(...i)=>i.map(k=>low[k]);
 out.door=[[d(0,1,4,5),P,BACK],[d(1,2,3,4),P,BACK],
  [[[-8.8,4.02,0],[-7.7,4.02,-.1],[-6.7,10.6,.2],[-7.7,11.4,.3]],P,RUBBER],[[[-7.7,11.4,.3],[-6.7,10.6,.2],[2.4,10.4,-.5],[2.7,11.4,-.4]],P,RUBBER],
  [[[2.7,11.4,-.4],[2.4,10.4,-.5],[7.7,4.02,.1],[9.2,4.02,.2]],P,RUBBER],
  [[[-7.4,5,-.05],[-6.7,10.3,.2],[-4.8,10.2,.1],[-5.9,7.6,0]],'#a9d6dc','#a9d6dc'],[[[4.1,7.9,-.2],[2.1,10.2,-.4],[.6,10.1,-.4],[2.6,8.8,-.3]],'#a9d6dc','#a9d6dc'],
  [[[-7.6,2.1,.75],[-4.4,2.1,.55],[-4.4,3,.55],[-7.6,3,.75]],RUBBER,'#6a5a50'],[[[-6,-3.6,.5],[5,-3.6,.4],[4.6,1,.2],[-5.6,1,.1]].map(([x,y,z])=>[x,y,z-2.1]),'#5d4c44','#5d4c44']];
 // A long beam, pulled out of line at one end.
 const bend=[[-12.5,-2.6,2.4],[-10.4,.2,.8],[-3.6,1.3,0],[4.2,1.2,0],[10.6,-.6,.6],[12.7,-3.2,.2]];
 out.bumper=[];
 for(let i=0;i<5;i++){
  const [a,b,e]=bend[i],[u,v,w]=bend[i+1];
  out.bumper.push([[[a,b,e],[u,v,w],[u,v,w+3.6],[a,b,e+3.6]],i===2?RUBBER:CHROME,BACK],[[[a,b,e+3.6],[u,v,w+3.6],[u,v-2.1,w+3.9],[a,b-2.1,e+3.9]],CHROME,BACK]);
 }
 // The curve over the wheel gives a fender away.
 out.fender=[];
 for(let i=0;i<5;i++){
  const at=(k,r,z)=>{const a=(.10+k*.16)*Math.PI;return [r*Math.cos(a),r*Math.sin(a)-3.4,z];};
  out.fender.push([[at(i,6.2,.2+i%2*.7),at(i+1,6.2,.2+(i+1)%2*.7),at(i+1,i>2?9.6:11.4,1.1),at(i,i>3?9.6:11.4,1.4)],P,BACK]);
 }
 // A silencer box with its pipe still on.
 const tube=(r,a,b,n,lift,col)=>Array.from({length:n},(_,i)=>{const p=i*TAU/n,q=(i+1)*TAU/n,c=(x,t)=>[x,r*Math.cos(t),lift+r*Math.sin(t)];return [[c(a,p),c(b,p),c(b,q),c(a,q)],col,col];});
 out.exhaust=[...tube(2.7,-7.4,1.4,6,2.7,'#7c7470'),...tube(.9,1.4,9.6,4,2.6,'#9a928c')];
 out.hubcap=[[Array.from({length:10},(_,i)=>[4.1*Math.cos(i*TAU/10),4.1*Math.sin(i*TAU/10),.5]),CHROME,BACK],
  [Array.from({length:6},(_,i)=>[1.7*Math.cos(i*TAU/6),1.7*Math.sin(i*TAU/6),1.3]),'#57525a',BACK]];
 return out;
})();
// Fire blackens paint unevenly. The same colour and the same plate always give
// the same shade, so the text of each colour is made once.
const sooty=new Map();
function soot(hex,k){
 const key=hex+k;
 let c=sooty.get(key);
 if(!c){
  const v=parseInt(hex.length===4?hex.slice(1).replace(/./g,'$&$&'):hex.slice(1),16),mix=(a,b)=>Math.round(a+(b-a)*k).toString(16).padStart(2,'0');
  c='#'+mix(v>>16&255,28)+mix(v>>8&255,21)+mix(v&255,20);
  if(sooty.size>400)sooty.clear();
  sooty.set(key,c);
 }
 return c;
}
// How far the soft shadow under each part reaches, along it and across it.
const UNDER={hood:[13,14],door:[13,12],bumper:[6,16],fender:[13,10],exhaust:[12,5],hubcap:[6,6]};
const THROWN=['','hood','door','bumper','fender','exhaust','hubcap'];
// Put a part in the world. `ground(x,y)` keeps every corner clear of a slope.
function setPanel(kind,x,y,z,turn,tip,paint,floor,ground,rest){
 const c=Math.cos(turn),n=Math.sin(turn),k=Math.cos(tip),h=Math.sin(tip);
 const place=([a,b,e])=>[x+c*a-n*k*b+n*h*e,y+n*a+c*k*b-c*h*e,z+h*b+k*e];
 let under=Infinity;
 const plates=PANELS[kind].map(([pts,front,back],i)=>{
  const q=pts.map(place);
  for(const p of q){if(ground)p[2]+=ground(p[0],p[1])-floor;under=Math.min(under,p[2]-(ground?ground(p[0],p[1]):floor));}
  return {q,front:front||soot(paint,[.18,.62,.34,.80,.46][(i+Math.round(turn*10)&15)%5]),back};
 }),lift=Math.max(0,.4-under);
 for(const o of plates){
  for(const p of o.q)p[2]+=lift;
  const [a,b,e]=o.q,u=b.map((v,i)=>v-a[i]),v=e.map((w,i)=>w-a[i]),m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...m)||1;
  o.n=m.map(w=>w/l*(kind==='bumper'?-1:1));o.lit=.42+.66*Math.abs(o.n[0]*-.37+o.n[1]*.69+o.n[2]*.62);
 }
 const piece={x,y,panel:true,plates,shade:tip%Math.PI===0?[x,y,floor,turn,...UNDER[kind]]:null};
 if(rest)landed.set(rest,piece);
 drawPanel(piece);
}
function drawPanel(piece){
 if(piece.shade)gpu?.shade?.(...piece.shade,.6);
 for(const {q,n,lit,front,back} of piece.plates){
  const a=q[0],seen=(cam.x-a[0])*n[0]+(cam.y-a[1])*n[1]+(cam.z-a[2])*n[2]>0;
  face(q,seen?front:back,seen?lit:lit*.85,false,1,-2);
 }
}
// Broken safety glass: grains too small to have a shape, which catch the light
// one after another as the camera goes by.
function glitter(x,y,floor,ground,seed,n,spread){
 const turn=Math.atan2(cam.y-y,cam.x-x)*26;
 for(let i=0;i<n;i++){
  const a=i*2.399+seed,d=spread*Math.sqrt((i+.5)/n)*(.6+.6*chance(seed+i)),u=x+Math.cos(a)*d,v=y+Math.sin(a)*d,z=(ground?ground(u,v):floor)+.5,r=.6+.8*chance(i*3+seed);
  const c=Math.cos(a*3)*r,b=Math.sin(a*3)*r;
  face([[u-c,v-b,z],[u+b,v-c,z+r*.9],[u+c,v+b,z],[u-b,v+c,z+r*.3]],i%3?'#8fc3cb':'#d9f4f4',1,false,.8,-2);
  const glint=chance(Math.floor(turn+i*1.7)+seed+i);
  if(glint>.80)glintAt(u,v,z+.7,(glint-.80)*5);
 }
}
function glintAt(x,y,z,k){
 const r=1.1+2.2*k,w=.24;
 additiveFace([[x-R[0]*r,y-R[1]*r,z],[x,y,z+w],[x+R[0]*r,y+R[1]*r,z],[x,y,z-w]],'#e9fbff',.85*k);
 additiveFace([[x-R[0]*w,y-R[1]*w,z],[x,y,z+r],[x+R[0]*w,y+R[1]*w,z],[x,y,z-r]],'#e9fbff',.85*k);
}
function scrap(x,y,z,size,turn,tip,col,alpha=1,seed=0,rest=null){
 const u=[Math.cos(turn),Math.sin(turn)],v=[-u[1]*Math.cos(tip),u[0]*Math.cos(tip)],lift=Math.sin(tip),n=k=>chance(seed*7+k)*.5-.25;
 const at=(a,b,h)=>[x+(u[0]*a+v[0]*b)*size,y+(u[1]*a+v[1]*b)*size,z+(b*lift+h)*size+.5];
 const A=at(-1.1,.05+n(1),.5),B=at(-.1,n(2),.62),C=at(1.15,-.1+n(3),.4);
 const low=at(-.3,-1+n(5),.02),high=at(.15+n(7),.95,.05);
 const piece={x,y,col,alpha,a:[at(-1.3+n(4),-.6,.05),low,B,A],
  b:[low,at(.9+n(6),-.72,.10),C,B],c:[A,B,high,at(-.9,.6+n(8),.02)],d:[B,C,at(.75,.5+n(9),.03),high]};
 if(rest)landed.set(rest,piece);
 drawShard(piece);
}
// Everything a wreck threw off. It stays on the road where it came to rest.
// The simulation owns only the original contact. Cache the eight possible
// flight paths on the renderer side. A return to play leaves the old wheel
// and metal at the crash site. Rewinds reveal parts only after the hit.
const wreckPath=new WeakMap();
function wreckFlight(s,w){
 let p=wreckPath.get(w);
 if(!p){
  const launch=w.lost==null?.9:(w.lost%2?-1:1)*(w.lost>=2?.83:Math.PI-.83);
  p={...w,parts:Array.from({length:8},(_,i)=>{
   const a=w.a+(i?i*2.399+w.id:launch),far=i?34+chance(i+w.id*9)*58:74;
   return {a,far:reach(w.x,w.y,a,far,s.props)};
  })};
  wreckPath.set(w,p);
 }
 return p;
}
// The floor under a point: the hills where there are any, else what was given.
function groundAt(s,x,y,z=0){return s.hills?.length&&root.LCRArenas?.terrainAt?root.LCRArenas.terrainAt(s,x,y).z:z;}
function fragmentFloor(s,p,x,y){
 const bridge=s.bridges?.[p.deck],A=root.LCRArenas;
 if(bridge&&A?.elevation)return A.elevation(bridge,bridge.vertical?y-bridge.y:x-bridge.x);
 return s.hills?.length&&A?.terrainAt?A.terrainAt(s,x,y).z:p.floor;
}
function nightScrap(s,time,quiet){
 const reach=1100-220*fxLevel;
 if(s.night.wrecks)for(const w of s.night.wrecks){
  if(w.t>time||!visible(w.x,w.y,163))continue;
  const d2=(w.x-cam.x)**2+(w.y-cam.y)**2;
  if(time-w.t<3||d2<(reach+360)**2)wreckParts(w,wreckFlight(s,w),time,quiet,s,d2>reach*reach);
 }
 if(!s.metalDebris)return;
 gpu?.body?.(true);
 for(const p of s.metalDebris){
  if(p.t>time||!visible(p.x,p.y,90))continue;
  const age=quiet?3:Math.min(3,time-p.t);
  if(age>=3&&(p.x-cam.x)**2+(p.y-cam.y)**2>reach*reach)continue;
  const u=age>=3?.357:(1-Math.exp(-age*2.8))/2.8;
  let x=p.x+u*p.vx,y=p.y+u*p.vy,air=age>2?0:toss(age,p.vz,p.z-p.floor),rest=age>=3;
  if(rest&&!quiet&&!cam.replay){
   const q=kickedShard(s,p,time,x,y);x=q.x;y=q.y;air=q.z;rest=!q.moving;
  }
  if(rest&&!cam.replay&&restPart(p))continue;
  const z=fragmentFloor(s,p,x,y)+.42+air;
  scrap(x,y,z,p.size,p.a+19*u,air>.2?22*u:.08,p.paint||paintwork[s.cars[p.car].type],1,p.car,rest&&!cam.replay?p:null);
 }
 gpu?.body?.(false);
}
function wreckParts(c,q,time,quiet,s,distant=false){
 const elapsed=quiet?30:time-q.t,rest=s&&elapsed>=3;
 const age=rest?3:elapsed,car=root.LCRCars?.[c.type]||(s?{radius:8,width:6.5}:null);
 const slide=limit(age,0,1.6),run=(1-Math.exp(-2.6*slide))/.985;
 gpu?.body?.(true);
 q.parts.forEach((o,i)=>{
  if(rest&&(i&&distant||restPart(o)))return;
  const d=o.far*run,x=q.x+Math.cos(o.a)*(12+d)+q.vx*.12*run,y=q.y+Math.sin(o.a)*(12+d)+q.vy*.12*run;
  const floor=s?fragmentFloor(s,q,x,y):q.floor;
  if(!i){
   // One wheel rolls clear, wobbles and falls flat.
   if(!car||BOSS_KITS[c.bossKind])return;
   const fall=limit((age-.85)/.75,0,1),tip=fall*fall*(3-2*fall)*1.54,h=o.a+.5*fall,z=floor+toss(age,96,12+(s?Math.max(0,q.z-q.floor):0));
   const X=[Math.cos(h),Math.sin(h),0],Y=[-X[1]*Math.cos(tip),X[0]*Math.cos(tip),Math.sin(tip)],Z=[X[1]*Math.sin(tip),-X[0]*Math.sin(tip),Math.cos(tip)];
   const up=car.radius*Math.cos(tip)+car.width*.5*Math.sin(tip),r=car.radius;
   const wheel=[x-Z[0]*r,y-Z[1]*r,z+up-Z[2]*r,...X,...Y,...Z],spin=-d/r;
   const id=fitOf(c)?.wheels;
   if(rest)landed.set(o,{wheel,type:c.type,spin,id,paint:c.paint});
   if(s)looseTire(c.type,wheel,spin,id,c.paint);else gpu?.wheel?.(c.type,wheel,spin);
   return;
  }
  const spin=(1-Math.exp(-1.7*age))*(6+i*1.7),z=floor+toss(age,70+chance(i+c.id)*95,14+(s?Math.max(0,q.z-q.floor):0));
  const kind=THROWN[i];
  if(kind){
   // It tumbles until it runs out of bounces, then lies flat on one side.
   const left=(1-Math.min(1,age/2.1))**2,over=chance(i*5+c.id)<.4?Math.PI:0;
   setPanel(kind,x,y,z,o.a+spin,left?over+left*(9+i*1.3):over,c.paint||paintwork[c.type],floor,s?.hills?.length||q.deck>=0?(u,v)=>fragmentFloor(s,q,u,v):null,rest?o:null);
   return;
  }
  scrap(x,y,z,2.4+chance(i*3+c.id)*3.6,o.a+spin,z>floor+1?spin*1.6:.12,i%3===0?c.paint||paintwork[c.type]:i%3===1?'#3a3337':'#5e5350',1,i,rest?o:null);
 });
 gpu?.body?.(false);
 if(age>.5&&!distant&&!quiet&&visible(q.x,q.y,60)&&(q.x-cam.x)**2+(q.y-cam.y)**2<520*520)
  glitter(q.x+q.vx*.1,q.y+q.vy*.1,q.floor,s?.hills?.length?(u,v)=>fragmentFloor(s,q,u,v):null,c.id*13.7,fxLevel?14:26,44);
}
// Bolt-on parts are only for looks, so the match keeps no record of them. Watch
// the damage it does keep, and let each part go once, at the hit that did it.
const boltLog=new WeakMap();
// Each rival drives a set of their own. Only the drawing knows about it.
const fitOf=c=>c.fit||(c.id&&!c.bossKind?root.LCRFittings?.RIVALS[c.type]:null);
function watchBolts(s){
 const F=root.LCRFittings;if(!F)return;
 let log=boltLog.get(s);
 for(const c of s.cars){
  const fit=fitOf(c);if(!fit)continue;
  if(!log){log={cars:new Map(),pieces:[]};boltLog.set(s,log);}
  let q=log.cars.get(c.id);
  if(!q||s.time<q.time||!q.alive&&c.hp>0){
   if(q&&s.time<q.time)log.pieces=log.pieces.filter(p=>p.t<=s.time);
   q={gone:{},fresh:true};log.cars.set(c.id,q);
  }
  const lost=F.lost(c),ca=Math.cos(c.a),sa=Math.sin(c.a);
  for(const kind of F.kinds){
   if(!lost[kind]||q.gone[kind]||!fit[kind])continue;
   q.gone[kind]=true;
   // Jumping into the middle of a match or a replay, the part is long gone.
   if(q.fresh)continue;
   const size=F.extent(c.type,kind,fit[kind]),[x,y,z]=size.middle,side=(c.id+log.pieces.length)%2?1:-1;
   const push={ram:[90,side*36],wing:[-78,side*30],lamps:[-34,side*62],pipes:[-20,side*84]}[kind];
   log.pieces.push({t:s.time,type:c.type,kind,id:fit[kind],x:c.x+ca*x-sa*y,y:c.y+sa*x+ca*y,z:(c.z||0)+z,floor:c.roadZ||0,deck:c.deck??-1,a:c.a,
    vx:c.vx*.5+ca*push[0]-sa*push[1],vy:c.vy*.5+sa*push[0]+ca*push[1],up:kind==='lamps'||kind==='wing'?118:74,turn:side*(kind==='ram'?Math.PI*2.5:Math.PI*3),
    rest:kind==='ram'?size.half[0]:size.half[2],paint:c.paint||paintwork[c.type]});
   if(log.pieces.length>16)log.pieces.shift();
  }
  q.time=s.time;q.alive=c.hp>0;q.fresh=false;
 }
}
const tone=color=>{const v=parseInt(color.slice(1),16);return [(v>>16)/255,((v>>8)&255)/255,(v&255)/255];};
function tornBolts(s,time,quiet){
 for(const p of boltLog.get(s)?.pieces||[]){
  if(p.t>time||!visible(p.x,p.y,220))continue;
  const age=quiet?4:time-p.t,run=(1-Math.exp(-1.9*age))/1.9,spin=p.turn*(1-Math.exp(-1.6*age))/(1-Math.exp(-1.6*3));
  const x=p.x+p.vx*run,y=p.y+p.vy*run,over=age>3?p.turn:spin,a=p.a+spin*.23;
  const z=fragmentFloor(s,p,x,y)+.3+p.rest+(age>3?0:toss(age,p.up,Math.max(0,p.z-p.floor-p.rest)));
  const c=Math.cos(a),n=Math.sin(a),k=Math.cos(over),h=Math.sin(over);
  gpu?.part?.(p.type,p.kind,p.id,[x,y,z,c*k,n*k,-h,-n,c,0,c*h,n*h,k],tone(p.paint));
 }
}
// What a car still wears. A wreck keeps its wheels.
function bolted(c){
 const F=root.LCRFittings;
 const fit=fitOf(c);
 if(!F||!fit||BOSS_KITS[c.bossKind])return null;
 const gone=c.hp>0?boltLog.get(scene)?.cars.get(c.id)?.gone||{}:F.lost(c),on={};
 for(const kind of F.kinds)if(fit[kind]&&!gone[kind]&&F.has(kind,fit[kind]))on[kind]=fit[kind];
 return on;
}
// Limit glare over the driver's line of sight. Shock rings, incoming
// indicators, fire boundaries and other gameplay warnings stay intact.
function blastGain(x,y){
 const near=limit(1-Math.hypot(x-cam.driverX,y-cam.driverY)/265,0,1);
 return 1-near*((w<540?.42:.25)+Math.min(.31,cam.burstLoad||0));
}
// A fireball goes through stages: a white flash, torn flames, burning pieces
// that trail smoke, sparks, and a dark cloud that hangs over the spot.
const BLAZE=5.4;
function fireball(d,time,calm){
 const age=time-d.t,k=d.power;
 if(age>BLAZE||!visible(d.x,d.y,190))return;
 const gain=blastGain(d.x,d.y),heat=(calm?.62:1)*gain,floor=d.z,seed=Math.round(d.x*3+d.y*7)%997,size=blastRadius(d)*(.78+.22*gain);
 // Layered smoke covers the same pixels repeatedly. Thin it faster than
 // the orange light so a pileup stays visible through the plume.
 const smoke=gain*gain;
 const bursts=(d.wreck?4:3)-(fxLevel?1:0);
 for(let i=0;i<bursts;i++){
  const t=age-i*.045;
  if(t<0)continue;
  const n=t*(40+i*5)/k;
  if(n>=63)continue;
  const a=seed+i*2.2,off=i?size*(.26+.24*chance(seed+i*5)):0,r=size*(i?.50+.34*chance(seed+i):1.04);
  gpu.puff(BLAST,n,d.x+Math.cos(a)*off,d.y+Math.sin(a)*off,floor+r*.82+i*4+t*12,r,i?(chance(seed+i*3)-.5)*2.2:(chance(seed)-.5)*.5,
   .15,.13,.135,smoke*(1-limit((n-38)/25,0,1)),1.18*heat*Math.exp(-t*.8),floor);
 }
 // Tongues of flame thrown out of the middle, each along its own line.
 const tongues=calm?3:(d.wreck?8:6)-fxLevel*2;
 if(age<.62)for(let i=0;i<tongues;i++){
  const life=.34+.28*chance(seed+i*4);
  if(age>life)continue;
  const ph=age/life,a=i*TAU/tongues+chance(seed+i)*.9,rise=.25+1.2*chance(seed+i*6),out=size*(.18+(.5+.5*chance(i*3+seed))*(1-Math.exp(-6*age)));
  const u=Math.cos(a),v=Math.sin(a),r=size*(.26+.20*chance(i*7+seed))*(.55+.75*Math.sqrt(ph));
  gpu.puff(FLAME,(chance(seed+i*8)*40+age*46)%63,d.x+u*out,d.y+v*out,floor+size*.30+out*rise*.6,r,Math.atan2(-(u*R[0]+v*R[1]),rise),
   .12,.09,.09,.25*smoke*(1-ph),1.5*heat*Math.min(1,age*30)*(1-ph*ph),floor);
 }
 // Hot dust races out along the ground, in pieces rather than as a hoop.
 if(!calm&&age<.40&&fxLevel<2){
  const phase=age/.40,out=size*(.36+1.28*(1-Math.exp(-5*age)));
  const edge=UNIT[36].map(([u,v],i)=>{
   const r=out*(.84+.30*chance(i*31+seed)),lift=chance(i+seed)*phase;
   return [[d.x+u*r,d.y+v*r,floor+.8],[d.x+u*(r-7),d.y+v*(r-7),floor+1.4+lift*7]];
  });
  const alpha=heat*(1-phase)*Math.min(1,age*30);
  lay(d.x,d.y,floor,()=>{for(let i=0;i<edge.length;i++){
   const lit=chance(i*53+seed);
   if(lit<.45)continue;
   const a=edge[i],b=edge[(i+1)%edge.length];
   additiveFace([a[0],b[0],b[1],a[1]],'#ffb45d',alpha*.5*lit);
  }});
 }
 // The pressure wave drives dust outward along the ground.
 const ring=calm?4:10-fxLevel*3,bd=blastDustTint(scene),dw=7*windNow.k,dwx=windNow.x*dw,dwy=windNow.y*dw;
 if(age<1.9)for(let i=0;i<ring;i++){
  const a=i*TAU/ring+seed+chance(seed+i)*.5,ph=age/1.9,out=size*(.35+(.9+.5*chance(i*5+seed))*(1-Math.exp(-3.4*age))),r=size*(.15+(.28+.18*chance(i+seed))*Math.sqrt(ph));
  gpu.puff(SMOKE,6+ph*54,d.x+Math.cos(a)*out+age*dwx,d.y+Math.sin(a)*out+age*dwy,floor+r*.62,r,a*3,bd[0],bd[1],bd[2],.42*smoke*(1-ph)*Math.min(1,age*14),0,floor);
 }
 // The dark cloud climbs fast, slows, leans with the wind and thins out.
 const column=calm?4:8-fxLevel*2,colW=22*windNow.k,colX=windNow.x*colW,colY=windNow.y*colW;
 for(let i=0;i<column;i++){
  const t=age-.16-i*.11,life=3.4+1.1*chance(seed+i*2);
  if(t<0||t>life)continue;
  const ph=t/life,a=seed+i*2.4,wide=size*(.18+.22*chance(i+seed)),r=size*(.34+.62*Math.sqrt(ph))*(.8+.4*chance(i*9+seed));
  gpu.puff(SMOKE,6+ph*44,d.x+Math.cos(a)*wide+t*colX,d.y+Math.sin(a)*wide+t*colY,floor+size*.42+(58+i*11)*(1-Math.exp(-.85*t))*k,r,a+t*.18,.23,.205,.215,.80*smoke*Math.min(1,t*4)*(1-ph*ph)*(1-ph*.45)*k,0,floor);
 }
 // One white moment, with ragged spikes of light in place of a round glow.
 if(age<.14){
  const q=1-age/.14,z=floor+size*.42,at=[d.x,d.y,z];
  gpu.halo(at,size*2.1,'#ffc27a',q*.62*heat,true);
  gpu.halo(at,size*(.75+.5*(1-q)),'#fff6e2',q*.95*heat,true);
  if(!calm)for(let i=0;i<19;i++){
   const a=i*TAU/19+(chance(seed+i)-.5)*.4,far=size*(.55+1.05*chance(i*3+seed)**2)*(1.2-q*.45),w=size*.021*(.5+chance(i+seed));
   const u=Math.cos(a),v=Math.sin(a),e=(o,p)=>[d.x+R[0]*(u*o-v*p),d.y+R[1]*(u*o-v*p),Math.max(floor+.6,z+v*o+u*p)];
   additiveFace([e(size*.12,-w),e(far*.45,-w*.7),e(far,0),e(far*.45,w*.7),e(size*.12,w)],i%3?'#ffc26e':'#fff0cc',q*q*.42*heat);
  }
 }
 // Burning pieces fly off and draw lines of smoke behind them.
 const lumps=calm?2:(d.wreck?7:4)-fxLevel*2,tw=16*windNow.k,twX=windNow.x*tw,twY=windNow.y*tw;
 if(age<2.4)for(let i=0;i<lumps;i++){
  const a=i*2.399+seed*1.3+chance(seed+i),v=(80+150*chance(i*5+seed))*k,up=95+120*chance(seed+i*7),life=.8+.6*chance(seed+i*3),step=fxLevel?.16:.10;
  const path=t=>{const m=v*(1-Math.exp(-.8*t))/.8;return [d.x+Math.cos(a)*(8+m),d.y+Math.sin(a)*(8+m),floor+3+toss(t,up,16)];};
  for(let b=step*Math.floor(Math.min(age,life)/step);b>0&&age-b<1;b-=step){
   const q=age-b,fade=1-b/life*.6,at=path(b),r=(3.2+10*Math.sqrt(q))*(.7+.5*chance(i+b*40));
   gpu.puff(SMOKE,8+q*46,at[0]+q*twX,at[1]+q*twY,at[2]+q*9,r,b*40+i,.24,.21,.22,.62*smoke*fade*(1-q),0,-99);
   if(q<.22)gpu.puff(BLAST,8+q*70,at[0],at[1],at[2],(8.5-q*14)*fade,b*50,.2,.16,.15,.3*(1-q/.22),1.35*heat*fade*(1-q/.22),-99);
  }
  if(age<life){const at=path(age),fade=1-age/life*.6;gpu.halo(at,8*fade,'#ff9a3c',.75*heat*fade,true);gpu.puff(BLAST,6,at[0],at[1],at[2],8*fade,age*9+i,.2,.16,.15,.2,1.5*heat*fade,-99);}
 }
 // White-hot sparks: a few long fast streaks among many short ones. They cool
 // to orange, fall and skip off the road.
 const bits=calm?8:d.wreck?52-fxLevel*17:32-fxLevel*10;
 if(age<1.7)for(let i=0;i<bits;i++){
  const c=chance(seed+i),swift=i%5===0,a=i*2.399+seed+c,v=(swift?260+c*240:70+c*200)*k,up=40+chance(seed+i*2)*(swift?210:170),life=.45+chance(i+seed*.7)*(swift?.6:1.2);
  if(age>life)continue;
  const pos=t=>{const m=v*(1-Math.exp(-2.1*t))/2.1;return [d.x+Math.cos(a)*(6+m),d.y+Math.sin(a)*(6+m),floor+1+toss(t,up,8)];};
  const q=age/life,tip=pos(age),end=pos(Math.max(0,age-(swift?.075:.035))),w=((swift?.85:.6)*(1-q)+.2)*limit(((tip[0]-cam.x)*F[0]+(tip[1]-cam.y)*F[1])/170,0,1);
  additiveFace([[end[0],end[1],end[2]],[tip[0]+R[0]*w,tip[1]+R[1]*w,tip[2]],[tip[0]+F[0],tip[1]+F[1],tip[2]+w],[tip[0]-R[0]*w,tip[1]-R[1]*w,tip[2]]],q<.3?'#fff0c4':q<.65?'#ffb04a':'#ff6a22',.98*(1-q*.65)*(q>.6&&chance(i+Math.floor(age*24))<.35?.3:1)*heat);
 }
}
// One terrain-hugging decal carries the soot, rim and heat in WebGL.
// Replays reuse object slots, so a new location or size needs a fresh patch.
const burnPatches=new WeakMap();
function burnPatch(mark,fade,heat){
 const {x,y,z=0,r}=mark;
 if(!(r>0&&fade>0))return;
 let patch=burnPatches.get(mark);
 if(!patch||patch.x!==x||patch.y!==y||patch.z!==z||patch.r!==r){
  const rim=UNIT[12].map(([u,v])=>[x+1.45*r*u,y+1.45*r*v,z+.22]);
  patch={x,y,z,r,parts:pressed(Object.freeze(rim),x,y,z)};
  burnPatches.set(mark,patch);
 }
 gpu.burn(patch,fade,heat);
}
function drawScorch(s,flashes,time){
 const store=scorchMap.get(s),list=store?.list||recordScorch(s,flashes);
 tornBolts(s,time,flashes===null);
 if(s.night)nightScrap(s,time,flashes===null);
 else for(const c of s.cars)if(c.hp<=0&&!c.sunk&&store?.down[c.id]&&visible(c.x,c.y,140))wreckParts(c,store.down[c.id],time,flashes===null);
 for(const d of list){
  if(!visible(d.x,d.y,d.r+12))continue;
  const fade=limit(1-(time-d.t)/18,0,1);
  // The mark stays planted for up to 18 seconds. Cache its contour
  // once, and let a fresh explosion cover the old soot beneath it.
  if(d.covered)continue;
  if(gpu?.burn){burnPatch(d,fade,-Math.max(0,1-(time-d.t)/2.6));continue;}
  if(!d.contours){
   const seed=Math.round(d.x+d.y*3)%991;
   d.contours=Array.from({length:8},(_,k)=>pressed(Object.freeze(Array.from({length:22},(_,i)=>{
    const th=i*TAU/22,q=d.r*(1.22-k*.135)*(1+.13*Math.sin(th*3+seed)+.09*Math.sin(th*5+seed*2+k*.4)+.05*Math.sin(th*8+seed+k));
    return [d.x+q*Math.cos(th),d.y+q*Math.sin(th),d.z+.18+k*.012];
   })),d.x,d.y,d.z));
  }
  const step=fxLevel?2:1;
  for(let k=0;k<8;k+=step){
   const opacity=(k<5?.13:.17)*fade;
   for(const part of d.contours[k])face(part,k<5?'#120c10':'#070507',1,true,step===1?opacity:opacity*(2-opacity));
  }
 }
}
function hexRgb(c){
 const h=c.slice(1),x=parseInt(h.length===3?h.split('').map(v=>v+v).join(''):h,16);
 return [(x>>16)/255,((x>>8)&255)/255,(x&255)/255];
}
function faceLights(s,calm){
 if(!s.night||!s.duel||s.time<s.duel.at)return 0;
 const u=limit((s.time-s.duel.at)/1.55,0,1);
 return (calm?.42:1)*u*u*(3-2*u)*(s.duel.tied?1:.68);
}
function gatherLights(s,flashes,time,quiet,calm){
 const out=[],fx=calm?.62:1;
 const push=(x,y,z,r,hex,intensity,prio)=>{
  const dist=Math.hypot(x-cam.x,y-cam.y);
  if(dist>2200)return;
  out.push({x,y,z,r,rgb:hexRgb(hex),intensity,score:prio-dist*.001});
 };
 const face=faceLights(s,calm);
 if(face)for(const id of [0,s.duel.id]){
  const c=s.cars[id];if(!c?.hp||c.cloak>0)continue;
  const a=c.a+(id?1.27:-1.27);
  push(c.x+42*Math.cos(a),c.y+42*Math.sin(a),(c.z||0)+55,223,id?'#ff6134':'#76d7ff',face*.83,7.9);
 }
 if(s.air?.bus){
  const a=s.air,b=a.bus,cut=s.mutators?.blackout?1:a.dim;
  if(!a.collected)push(b.x,b.y,b.z+26,98,'#ffae27',.36+cut*.26,6);
  if(cut>0){
   const t=a.sign;
   push(t.x,t.y,t.z+83,265,'#ff431b',cut*1.2,5);
   const p=s.cars[viewId]??s.cars.at(0),u=Math.cos(p.a),v=Math.sin(p.a);
   push(p.x-u*29,p.y-v*29,(p.z||0)+13,85,'#ff5129',cut*.68,5);
  }
 }
 if(s.arena==='ironworks')push(770,465,56,320,'#ff681d',(quiet?1.4:1.4+.12*Math.sin(time*6))*fx,3);
 if(s.crown){
  const c=s.cars[s.crown.id];
  if(c.hp&&!(c.cloak>0))push(c.x,c.y,(c.z||0)+38,157,'#ffae2c',.53*fx,8);
 }
 if(s.fuse&&!s.fuse.done){
  const c=s.cars[s.fuse.holder];
  push(c.x,c.y,40,170,'#ff431b',(quiet||calm?1.2:1.25+.45*Math.cos(time*8))*fx,9);
 }
 for(const c of s.cars)if(c.hp&&c.safeUntil>time)push(c.x,c.y,(c.z||0)+18,130,'#56ffc0',.85*fx,6);
 // A simulated fireball lights the street for as long as it burns.
 if(soft)for(const d of scorchMap.get(s)?.list||[]){
  const age=time-d.t;
  if(age<1.7)push(d.x,d.y,d.z+26,(d.wreck?430:330)*d.power,age<.12?'#ffa050':'#ff6f26',(d.wreck?1.75:1.4)*Math.exp(-age*2.1)*fx*blastGain(d.x,d.y),10);
 }
 // Steady fire lands on one spot faster than its sparks die. The newest one
 // lights the scene in full and those under it only add a little.
 const sparks=[];
 if(flashes)for(let i=flashes.length-1;i>=0;i--){
  const e=flashes[i],age=time-e.time;
  if(age<0||age>=e.life)continue;
  const end=(1-age/e.life)*((e.type==='wreck'||e.type==='blast'||e.type==='spark')?blastGain(e.x,e.y):1);
  if(soft&&(e.type==='wreck'||e.type==='blast'))continue;
  if(e.type==='wreck')push(e.x,e.y,e.z+18,360,'#ff7e2e',end*1.75*fx,10);
  else if(e.type==='blast')push(e.x,e.y,e.z+14,280,'#ff9438',end*1.45*fx,9);
  else if(e.type==='spark'){
   const under=sparks.some(q=>Math.hypot(q.x-e.x,q.y-e.y)<90);
   sparks.push(e);push(e.x,e.y,e.z+10,150,e.color||'#ffe29a',end*(under?.26:.95)*fx,under?3.5:6);
  }
  else if(e.type==='shock')push(e.x,e.y,e.z+14,(e.r||170)*1.5,e.color,end*.5*fx,9.5);
  else if(e.type==='collect')push(e.x,e.y,e.z+12,175,e.color||'#79ffe5',end*1.2*fx,4);
 }
 if(s.fires)for(const f of s.fires){
  const flick=quiet?1:.84+.24*Math.sin(time*15+f.x*.1);
  push(f.x,f.y,14+(f.z||0),180,'#ff5a22',.9*flick*fx,7);
 }
 if(s.arcs)for(const a of s.arcs){
  push((a.x1+a.x2)*.5,(a.y1+a.y2)*.5,(a.z1+a.z2)*.5,240,a.color||'#66e3ff',1.8*fx,8.5);
 }
 if(s.hazards)for(const h of s.hazards){
  if(h.kind==='spray')push(h.x,h.y-106,(h.baseZ||0)+54,283,'#50f3f9',1.44,4);
  else if(h.kind==='beam')push(h.x,h.y,(h.baseZ||0)+78,294,'#55ffe3',1.75,5);
  else if(h.kind==='tram')push(h.cx+h.dir*63,h.y,24,156,'#ffce67',1.45,4);
  else if(h.kind==='slagVent'&&h.state==='active')push(h.x,h.y,(h.baseZ||0)+22,260,'#ff5d1f',1.8*fx,7.2);
  else if(h.kind==='lightning'&&h.state==='active')push(h.x,h.y,(h.baseZ||0)+24,300,'#7ceeff',2.2*fx,8);
  else if(h.kind==='spotlight'&&h.cx!==undefined)push(h.cx,h.cy,(h.baseZ||0)+30,200,'#ffe89a',1.0,5);
 }
 root.LCRShowFX?.lights(s,push,time,fx);root.LCRAirfieldFX?.lights(s,push,time,fx);
 for(const k of s.strikes||[])push(k.x,k.y,18+(k.z||0),k.r*2.4,k.kind==='survey'?'#ffb22f':'#ff5a1f',.45,7.4);
 for(const c of s.cars)if(c.hp>0&&c.bossAct)push(c.x,c.y,30+(c.z||0),c.bossAct.r*1.7,c.bossKind==='kiln'?'#ff6a1f':c.bossKind==='tide'?'#36f5e6':c.bossKind==='warden'?'#5c7dff':'#ffb22f',c.bossKind==='surveyor'?.7:1.25,8.2);
 if(s.sprint?.gate||s.race?.gate){
  const race=s.sprint||s.race,g=race.gate,fin=g===race.gates?.at(-1),gz=s.bridges?.[g.deck]?root.LCRArenas.elevation(s.bridges[g.deck],s.bridges[g.deck].vertical?g.y-s.bridges[g.deck].y:g.x-s.bridges[g.deck].x):s.hills?.length?root.LCRArenas.terrainAt(s,g.x,g.y).z:0;
  push(g.x,g.y,gz+32,340,fin?'#6ffff0':'#ffbc37',1.55*fx,9.2);
 }
 if(s.sprint?.echo){
  const e=s.sprint.echo;
  push(e.x,e.y,(e.z||0)+20,210,'#ff459f',1.1*fx,7.5);
 }
 for(const q of s.shots){
  if(!q.kind&&!q.breaker&&!q.power)continue;
  const col=shotInk(q);
  push(q.x,q.y,16+(q.z||0),q.kind==='mortar'||q.kind==='napalm'||q.kind==='rail'?108:84,col,(q.kind==='scatter'?.14:.44)*fx,5);
 }
 for(const c of s.cars){
  if(c.hp<=0)push(c.x,c.y,20+(c.z||0),185,'#ff6622',(quiet?.7:.75+.25*Math.sin(time*9+c.id*2))*fx,4.5);
  else if(c.overdrive>0)push(c.x,c.y,20+(c.z||0),165,'#ffcf5a',.62*fx,4.6);
  else if(c.ramBoost>0)push(c.x,c.y,18+(c.z||0),190,'#ff8c28',1.4*fx,4.5);
  else if(c.burning>0)push(c.x,c.y,18+(c.z||0),160,'#ff5d28',.95*fx,4.2);
  else if(c.shield>0)push(c.x,c.y,18+(c.z||0),160,'#55f2ff',.6*fx,4.2);
  else if(c.frozen>0)push(c.x,c.y,18+(c.z||0),155,'#72ecff',.85*fx,4);
 }
 out.sort((a,b)=>b.score-a.score);
 return out.slice(0,8);
}
// A fixed field of particles in world space. The nearest copy of each
// particle wraps only beyond the visible volume, where it has faded out.
const weatherField=Array.from({length:490},(_,i)=>[chance(i+.05)*500,chance(i+.35)*500,chance(i+.67)*246,chance(i+.96)]);
// The roofs close enough to keep rain off what the lens can see.
const nearRoofs=s=>(root.LCRArenas?.roofs?.(s)||[]).filter(r=>cam.x>r[0]-250&&cam.y>r[1]-250&&cam.x<r[2]+250&&cam.y<r[3]+250);
const under=(r,p)=>p[0]>r[0]&&p[1]>r[1]&&p[0]<r[2]&&p[1]<r[3]&&p[2]<r[4];
// How much of the space before the lens is open sky, from 0 to 1. The streaks
// painted over the picture stand for the rain there, so they fade at a roof.
function openAir(s){
 const near=nearRoofs(s);if(!near.length)return 1;
 let open=0;
 for(let i=0;i<8;i++){const d=6+i*17;if(!near.some(r=>under(r,[cam.x+F[0]*d,cam.y+F[1]*d,cam.z])))open+=1/8;}
 return open*open;
}
// The same field of points, packed closer round the lens so it snows thickly.
function snowfall(s,p,calm,still){
 const cover=nearRoofs(s);
 const time=s.time||0,count=Math.floor(490*(calm?.45:1)*(1-fxLevel*.2));
 const wide=w/(2*f),tall=h/(2*f),dx=still?0:p.vx||0,dy=still?0:p.vy||0;
 for(let i=0;i<count;i++){
  const [u,v,q,k]=weatherField[i],sway=time*(.55+k)+i*1.7;
  // One flake in three drifts in a wide box, the rest in a small one.
  const box=i%3?230:430,high=i%3?120:210,far=box*.48;
  const x=wrapAir(u-cam.x+time*(13+9*k)+Math.sin(sway)*7,box),y=wrapAir(v-cam.y-time*(8+6*k)+Math.cos(sway*.83)*7,box);
  const ahead=x*F[0]+y*F[1];
  if(ahead<9||ahead>far)continue;
  const z=wrapAir(q-cam.z-time*(20+17*k),high);
  const depth=ahead*cp-z*sp,right=x*R[0]+y*R[1],rise=ahead*sp+z*cp;
  if(depth<14||Math.abs(right)>depth*wide+12||Math.abs(rise)>depth*tall+12||cam.z+z<1)continue;
  const fade=Math.min(1,(depth-14)/16,(far-Math.hypot(x,y))/32,(high*.5-Math.abs(z))/16,(cam.z+z)/9);
  if(fade<.03)continue;
  // Six corners read as a round flake. It smears past a moving driver.
  const tip=[cam.x+x,cam.y+y,cam.z+z];
  if(cover.some(r=>under(r,tip)))continue;
  const size=(.20+.30*k)*(i%3?.8:1.5),alpha=fade*(.40+.42*k),reach=.007,a=R[0]*size,b=R[1]*size;
  const sx=dx*reach,sy=dy*reach;
  additiveFace([[tip[0]+sx,tip[1]+sy,tip[2]+size],[tip[0]+a*.87+sx*.5,tip[1]+b*.87+sy*.5,tip[2]+size*.5],[tip[0]+a*.87,tip[1]+b*.87,tip[2]-size*.5],
   [tip[0],tip[1],tip[2]-size],[tip[0]-a*.87,tip[1]-b*.87,tip[2]-size*.5],[tip[0]-a*.87+sx*.5,tip[1]-b*.87+sy*.5,tip[2]+size*.5]],'#e2eaff',alpha);
 }
}
// Low banks of fog that lie across the road and part as you drive into them.
function mistBanks(s,calm){
 if(!soft)return;
 const time=s.time||0,span=1500,count=calm||fxLevel>.5?9:17;
 for(let i=0;i<count;i++){
  const u=chance(i+.21)*span,v=chance(i+.57)*span,k=chance(i+.83);
  const x=wrapAir(u-cam.x+time*(7+6*k),span),y=wrapAir(v-cam.y-time*(4+5*k),span),d=Math.hypot(x,y);
  if(d>720||x*F[0]+y*F[1]<-60)continue;
  const wx=cam.x+x,wy=cam.y+y,ground=root.LCRArenas?.terrainAt&&s.hills?.length?root.LCRArenas.terrainAt(s,wx,wy).z:0;
  const fade=Math.min(1,(720-d)/210,Math.max(0,d-70)/120);
  if(fade<=.02)continue;
  gpu.puff(SMOKE,14+((time*.7+k*20)%24),wx,wy,ground+34+26*k,150+95*k,k*6.283+time*.012,.80,.88,.86,.30*fade,0,ground-20);
 }
}
function wrapAir(d,period){return d-period*Math.floor(.5+d/period);}
// The weather to draw and what drifts past the lens. An arena's second mood
// changes both. The match keeps its own weather for grip.
const skyNumber={fossil:1,drivein:2,ironworks:3,suburbs:4,pier:5,airport:6};
function skyOf(s){
 const n=skyNumber[s.arena]||0,Sky=root.LCRSky,hour=Sky?.hour(s),second=hour?Sky.mood(n,hour):null;
 return {wx:second?Sky.weather(s,n):s.weather,second};
}
// The simple picture knows only the night.
const sunUp=s=>!!gpu&&!!s&&!!skyOf(s).second?.day;
// Wind you can see: streaks and grit that cross the road the way it blows.
function gusts(s,calm){
 const g=s.element&&root.LCRImpact?.gust(s);if(!g)return;
 const time=s.time||0,ca=Math.cos(g.a),sa=Math.sin(g.a),force=g.warn?.30:.45+.55*g.force,speed=g.warn?330:760;
 const count=Math.floor((g.warn?44:120)*(calm?.5:1)*(1-fxLevel*.23)),long=(g.warn?20:58);
 for(let i=0;i<count;i++){
  const [u,v,q,k]=weatherField[i*3%weatherField.length],go=time*speed*(.8+.4*k);
  const x=wrapAir(u*1.4-cam.x+ca*go,700),y=wrapAir(v*1.4-cam.y+sa*go,700),d=Math.hypot(x,y);
  if(d<46||d>340||x*F[0]+y*F[1]<20)continue;
  const wx=cam.x+x,wy=cam.y+y,ground=s.hills?.length&&root.LCRArenas?.terrainAt?root.LCRArenas.terrainAt(s,wx,wy).z:0;
  const z=ground+3+k*k*58,wave=Math.sin(time*5+i)*2.2,fade=Math.min(1,(340-d)/90,(d-46)/40)*force*(.22+.34*k),r=.16+d*.0011;
  additiveFace([[wx-ca*long,wy-sa*long,z-wave*.5],[wx,wy,z+r],[wx+ca*7,wy+sa*7,z+wave*.12],[wx,wy,z-r]],'#dfe9f2',fade);
  if(soft&&i%7===0&&!calm)gpu.puff(SMOKE,20+(i%12),wx,wy,ground+7,17+22*k,k*6,.62,.58,.52,.16*force,0,ground);
 }
}
function weather(s,p,storm,calm,still){
 gusts(s,calm);
 const {wx,second}=skyOf(s),falls=second?.falls;
 if(sunUp(s))return;
 if(falls==='snow'||falls==='mist')return falls==='snow'?snowfall(s,p,calm,still):mistBanks(s,calm);
 const mill=!second&&s.arena==='ironworks',sand=second?falls==='dust':s.arena==='drivein'||s.arena==='airport',bugs=second?falls==='bugs':s.arena==='suburbs',pier=s.arena==='pier',park=s.arena==='fossil';
 const wet=!(bugs||mill||sand),time=s.time||0;
 const ink=second?.ink?second.ink:second&&s.arena==='airport'?'#ffcf95':second?(wet?'#a9c6dc':bugs?'#eeff85':pier?'#ffe2b0':'#a9bddb'):pier?'#b3eaff':park?'#9adff3':mill?'#ff8944':s.arena==='airport'?'#cfe0ff':sand?'#ffd39a':bugs?'#eeff85':'#ebbde2';
 const density=sand&&s.arena==='airport'?second?1.4:.34:second&&sand?.30:wx?(wet?wx.rain:1-.7*wx.storm):1;
 const land=root.LCRHills?.landOf(s),cover=wet?nearRoofs(s):[];
 const count=Math.floor((bugs?168:sand?194:mill?260:park?365:490)*density*(calm?.43:1)*(1-fxLevel*.23));
 const dx=still?0:p.vx||0,dy=still?0:p.vy||0;
 const windX=pier?-59:bugs?0:sand?48:19,windY=bugs?0:pier?-49:sand?-24:-13;
 const wide=w/(2*f),tall=h/(2*f);
 for(let i=0;i<count;i++){
  const [u,v,q,k]=weatherField[i];
  const drift=.78+.46*k,speed=wet?-(144+77*k):mill?24+37*k:0;
  let x=wrapAir(u-cam.x+time*windX*drift,500),y=wrapAir(v-cam.y+time*windY*drift,500);
  const ahead=x*F[0]+y*F[1];
  if(ahead<5||ahead>244)continue;
  if(!wet){x+=Math.cos(k*37+time*1.8)*4;y+=Math.sin(k*49+time*1.3)*5;}
  const z=wrapAir(q-cam.z+speed*time+(wet?0:Math.sin(i+time*1.7)*4),246);
  const depth=ahead*cp-z*sp,right=x*R[0]+y*R[1],rise=ahead*sp+z*cp;
  if(depth<19||Math.abs(right)>depth*wide+12||Math.abs(rise)>depth*tall+12||cam.z+z<1)continue;
  const fade=Math.min(1,(depth-19)/27,(245-Math.hypot(x,y))/49,(122-Math.abs(z))/26,(cam.z+z)/9);
  if(fade<.03)continue;
  const alpha=fade*(wet?.22+.15*storm:bugs?.65:mill?.64:.34)*(.60+.40*k);
  const tip=[cam.x+x,cam.y+y,cam.z+z];
  if(land&&tip[2]<root.LCRHills.height(land,tip[0],tip[1])+1)continue;
  if(cover.some(r=>under(r,tip)))continue;
  if(bugs){
   const pulse=.5+.5*Math.sin(time*(1.3+k)+i*2.3);
   if(gpu?.halo)gpu.halo(tip,1.8+k*1.2,ink,alpha*pulse,true);
   if(pulse<.35)continue;
  }
  // One shutter interval of travel, relative to the moving driver's lens.
  const dt=wet?.019:bugs?0:.010;
  const tail=[tip[0]-(windX*drift-dx)*dt,tip[1]-(windY*drift-dy)*dt,tip[2]-speed*dt+(wet?0:.40)];
  const r=limit((wet?.61:1.04)*depth/f,.048,.41),a=R[0]*r,b=R[1]*r;
  const mid=[tip[0]+a,tip[1]+b,tip[2]],end=[tip[0]-a,tip[1]-b,tip[2]];
  const shade=mill&&k>.75?'#ffe19b':ink;
  additiveFace([tail,mid,[tip[0],tip[1],tip[2]-(wet?.12:.23)],end],shade,alpha);
 }
}
function stackSteam(x,y,top,time,calm){
 const d=Math.hypot(cam.x-x,cam.y-y);
 if(d>1700-fxLevel*310)return;
 const n=calm||d>1180?4:7-fxLevel,seed=chance(x+y*3);
 const scale=windNow.k>0?Math.max(.35,windNow.k/.6):0,ux=windNow.x||.85,uy=windNow.y||-.52;
 for(let i=0;i<n;i++){
  const age=(time*(.126+.035*seed)+i/n+seed)%1;
  const plume=20+Math.sqrt(age)*76,drift=age*age*150*scale,wob=age*Math.sin(time*1.84+seed*11-age*3)*17;
  const fade=Math.min(1,age*11)*(1-age)**1.4;
  gpu.puff(SMOKE,5+age*52,x+ux*drift-uy*wob,y+uy*drift+ux*wob,
   top+age*220,plume,seed*16+age*1.1,.19+.14*(1-age),.15,.145,(calm?.29:.49)*fade,0,top-9);
 }
}
function stormFlash(s,mode,reduce){
 const {wx}=skyOf(s);
 if(wx)return mode==='playing'&&!reduce?limit(wx.lightning||0,0,1):0;
 if(mode!=='playing'||reduce||s.arena==='drivein')return 0;
 const period=s.arena==='pier'?13.4:s.arena==='fossil'?15.1:s.arena==='suburbs'?19.3:s.arena==='ironworks'?21.5:s.arena==='airport'?24.7:16.7;
 const gain=s.arena==='pier'?1.12:s.arena==='ironworks'?.65:1;
 const t=s.time%period;
 if(t>.12&&t<=.22)return (t-.12)/.10*.78*gain;
 if(t>.22&&t<.34)return (1-(t-.22)/.12)*.78*gain;
 if(t>.38&&t<.46)return .62*(1-(t-.38)/.08)*gain;
 return 0;
}
function weatherOverlay(s,calm){
 const {wx:weather,second}=skyOf(s);if(!weather)return;
 const fog=limit(weather.fog||0,0,1),rain=calm?0:limit(weather.rain||0,0,1)*openAir(s);
 if(fog>.01){
  ctx.fillStyle='rgba(137,157,170,'+(fog*.09)+')';ctx.fillRect(0,0,w,h);
  for(let i=0;i<3;i++){
   const width=w*(.32+i*.08),x=(s.time*(9+i*6)+i*w*.43)%(w+width)-width,y=h*(.36+i*.16)+Math.sin(s.time*.17+i*2.1)*h*.055;
   // Outside the last stop the mist is completely transparent.
   const radius=width*.7;
   if(x+radius<0||x-radius>w)continue;
   const mist=ctx.createRadialGradient(x,y,0,x,y,radius);
   mist.addColorStop(0,'rgba(178,195,201,'+(fog*(.09+i*.018))+')');mist.addColorStop(1,'rgba(165,185,200,0)');
   ctx.fillStyle=mist;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
 }
 if(rain>.015){
  const count=Math.round(16+rain*(second?120:74)),speed=300+rain*360;
  ctx.strokeStyle='rgba(194,218,232,'+(.12+rain*.30)+')';ctx.lineWidth=1;
  ctx.beginPath();
  for(let i=0;i<count;i++){
   const x=(i*83.17+Math.sin(s.time*.83+i)*19)%w,y=(i*137.3+s.time*speed*(.8+(i%7)*.09))%h;
   ctx.moveTo(x,y);ctx.lineTo(x-3,y+8+rain*11);
  }
  ctx.stroke();
 }
}
function sunkSplash(c,time,quiet){
 const age=time-(c.sunkAt??time);if(age<0||age>2.8)return;
 const x=c.x,y=c.y,fade=1-age/2.8;
 for(let ring=0;ring<2;ring++){
  const r=12+age*(70+ring*28),z=.45+ring*.04;
  const pts=Array.from({length:12},(_,i)=>{const a=i*TAU/12+age*.22;return [x+Math.cos(a)*r,y+Math.sin(a)*r,z];});
  face(pts,ring?'#b3d4d2':'#597f86',1,false,(quiet?.18:.3)*fade);
 }
 if(!quiet)for(let i=0;i<4;i++){
  const ph=(age*1.5+i*.23)%1,bx=x+Math.cos(i*2.4+age)*18,by=y+Math.sin(i*2.4+age)*18;
  gpu?.halo([bx,by,3+ph*34],2+ph*2,'#b9e5e6',.3*(1-ph)*fade);
 }
}
const skidMap=new WeakMap();
function drawSkids(s,time){
 const store=skidMap.get(s);
 // Crossing Guard lines use the same world/deck heights as their bus and
 // targets, so bridges and ramps never draw a braking stripe through floors.
 if(s.stopLines)for(const line of s.stopLines){
  if(line.life<=0||line.deck>=0&&!s.full)continue;
  const dx=line.x2-line.x1,dy=line.y2-line.y1,length=Math.hypot(dx,dy);
  if(length<1||length>260||!visible((line.x1+line.x2)/2,(line.y1+line.y2)/2,length*.5+38))continue;
  const nx=-dy/length,ny=dx/length,mx=(line.x1+line.x2)/2,my=(line.y1+line.y2)/2,z0=line.deck>=0?Math.max(0,line.z||0):groundAt(s,mx,my,Math.max(0,line.z||0)),z=z0+.24,fade=limit(line.life/3,0,1);
  const band=[ [line.x1+nx*12,line.y1+ny*12],[line.x2+nx*12,line.y2+ny*12],
   [line.x2-nx*12,line.y2-ny*12],[line.x1-nx*12,line.y1-ny*12] ];
  lay(mx,my,z0,()=>{
  face(band.map(([x,y])=>[x,y,z]),'#151719',.92,true,.72*fade);
  const count=Math.max(2,Math.floor(length/24));
  for(let i=0;i<count;i++){
   const a=i/count,b=(i+.56)/count,x=line.x1+dx*a,y=line.y1+dy*a,X=line.x1+dx*b,Y=line.y1+dy*b;
   face([[x+nx*9,y+ny*9,z+.08],[X+nx*9,Y+ny*9,z+.08],[X-nx*9,Y-ny*9,z+.08],[x-nx*9,y-ny*9,z+.08]],i%2?'#ffc83e':'#e42b26',1,true,.94*fade);
  }
  });
  if(soft&&gpu){gpu.halo([(line.x1+line.x2)*.5,(line.y1+line.y2)*.5,z+3],34,'#ff8f28',.32*fade,true);}
 }
 if(!store?.length)return;
 const at=(p,side,edge)=>[p.x-(p.W*side+edge)*p.sa,p.y+(p.W*side+edge)*p.ca,p.z+(p.W*side+edge)*p.bank];
 for(const {a,b,t,hot} of store){
  const age=time-t;
  if(age<0||age>=8||!visible(b.x,b.y,50)||fxLevel&&Math.hypot(b.x-cam.x,b.y-cam.y)>760/fxLevel)continue;
  const opacity=(hot?.66:.48)*(1-age/8);
  for(const side of [-1,1])face([at(a,side,-1.9),at(a,side,1.9),at(b,side,1.9),at(b,side,-1.9)],a.surface==='grass'?'#58472e':a.surface==='sand'?'#a17d54':'#100f19',1,true,opacity,-1);
 }
}
// The outline is fixed for the life of a spill. Only the opacity and
// flames animate. Replay slots can later hold a different spill.
const sootLayers=[[1.1,.2,.2],[1.02,.26,.3],[.93,.32,.36]];
const flameLayers=[[.96,.4,'#ff4d1e',.1],[.84,.46,'#ff4d1e',.13],[.7,.52,'#ff5a20',.13],[.55,.58,'#ff9c2e',.15],[.38,.64,'#ffb040',.17]];
function spillContours(f,z){
 const old=fireContours.get(f);
 if(old&&old.x===f.x&&old.y===f.y&&old.z===z&&old.r===f.r)return old;
 const spill=UNIT[36].map(([u,v],i)=>{
  const a=i*TAU/36+f.x*.7,k=.94+.065*Math.sin(a*3)+.015*Math.sin(a*5+f.y);
  return [u*k,v*k];
 });
 const ring=([scale,h])=>{
  const r=f.r*scale;
  return Object.freeze(spill.map(([u,v])=>[f.x+r*u,f.y+r*v,z+h]));
 };
 const shape={x:f.x,y:f.y,z,r:f.r,soot:sootLayers.map(ring),fire:flameLayers.map(ring)},laid=rows=>rows.map(pts=>pressed(pts,f.x,f.y,z));
 shape.char=laid(shape.soot);shape.glow=laid(shape.fire);
 fireContours.set(f,shape);
 return shape;
}
function firePools(s,time,quiet,calm){
 if(!s.fires?.length)return;
 const mul=calm?.6:1,flames=calm?4:5;
 for(const f of s.fires){
  if(!visible(f.x,f.y,f.r+45))continue;
  const fade=limit(f.life/1.1,0,1),z=f.z||0;
  if(gpu?.burn)burnPatch(f,fade,mul);
  else{
   const {char,glow}=spillContours(f,z);
   for(let i=0;i<char.length;i++)for(const part of char[i])face(part,'#1b0e0d',1,true,sootLayers[i][2]*fade);
   for(let i=0;i<glow.length;i++)for(const part of glow[i])additiveFace(part,flameLayers[i][2],flameLayers[i][3]*fade*mul);
  }
  gpu?.halo([f.x,f.y,z+14],f.r*.95,'#ff6628',.28*fade*mul,true);
  if(soft){
   blaze([f.x,f.y,z],calm?4:7,f.r*.62,1.05*fade*mul,{wide:f.r*.72,quiet,seed:Math.round(f.x)%97,floor:z-3});
   if(!quiet)for(let i=0;i<4;i++){
    const beat=time/1.9+i/4,ph=beat%1,k=Math.floor(beat)*3+i;
    gpu.puff(SMOKE,4+ph*58,f.x+(chance(k)-.5)*f.r+ph*16,f.y+(chance(k+.4)-.5)*f.r,z+f.r*.7+ph*92,f.r*(.5+.8*ph),k,.19,.17,.175,.7*fade*Math.min(1,ph*5)*(1-ph),0,z);
   }
   continue;
  }
  for(let i=0;i<flames;i++){
   const ang0=i*TAU/flames+f.x*.03,dist=f.r*(.22+(i%3)*.22);
   const u=f.x+Math.cos(ang0)*dist,v=f.y+Math.sin(ang0)*dist;
   const phase=quiet?.4:(time*2.6+i*.37+f.x*.01)%1;
   const h=(18+28*Math.sin(phase*Math.PI))*fade,w0=8+5*(1-phase);
   const base=[u,v,z+1],tip=[u+Math.sin(time*8+i)*3,v,z+h];
   additiveFace([[base[0]-R[0]*w0,base[1]-R[1]*w0,base[2]],[base[0]+R[0]*w0,base[1]+R[1]*w0,base[2]],tip],i%2?'#ff7828':'#ffc857',.48*(1-phase*.4)*fade*mul);
   if(!quiet&&i%2===0){
    const sz=18+phase*54,sr=7+phase*14;
    const smoke=Array.from({length:6},(_,j)=>{const a=j*TAU/6;return [u+R[0]*sr*Math.cos(a),v+R[1]*sr*Math.cos(a),z+sz+sr*Math.sin(a)];});
    face(smoke,'#2b2528',1,false,.28*(1-phase)*fade);
   }
  }
 }
}
const shotZ=(q,t)=>root.Wreck?.shotHeight?.(scene,q,t)??q.z??0;
const shotInk=q=>root.Wreck?.shotColor?.(q)??gunInk(shotType(q));
const shotType=q=>root.Wreck?.shotGun?.(q)??(q.kind||(q.breaker?'breaker':q.power?'weapon':'standard'));
// Sample the projectile, not the vehicle. Steering, hills and a real bank
// leave short, fading paths. Never put render history in the replay tape.
const flightPaths=new WeakMap();
function drawTracers(s,calm){
 const replay=cam.replay,now=s.time;
 let paths=flightPaths.get(s.props);
 if(!paths||replay||now<paths.at||now>paths.at+.32){
  paths=new Map();if(!replay)flightPaths.set(s.props,paths);
 }
 paths.at=now;
 for(const q of s.shots){
  const key=shotType(q);
  if(key==='standard')continue;
  let trail=paths.get(q);
  const life=(key==='rail'?.25:key==='scatter'?.105:key==='seeker'?.19:.15)*(calm?.6:1);
  const z=13+(q.z||0);
  if(!trail||trail.bank!==q.bankLife||trail.returned!==q.returned){
   const t=Math.min(root.Wreck?.shotAge?.(q)||0,replay?life:.048);
   trail={key,life,color:shotInk(q),returned:q.returned,bank:q.bankLife,pts:[[q.x-q.vx*t,q.y-q.vy*t,13+shotZ(q,-t),now-t]]};
   paths.set(q,trail);
  }
  const last=trail.pts.at(-1);
  if(last[0]!==q.x||last[1]!==q.y){
   if(trail.pts.length>1&&now-trail.pts.at(-2)[3]<.04)trail.pts.pop();
   trail.pts.push([q.x,q.y,z,now]);
  }
 }
 for(const [q,trail] of paths){
  const {pts,life,key,color}=trail;
  if(now-pts.at(-1)[3]>=life){paths.delete(q);continue;}
  // An impact between two display frames still ends at the struck surface.
  if(q.life<=0&&!trail.done){pts.push([q.x,q.y,13+(q.z||0),now]);trail.done=true;}
  while(pts.length>2&&pts[1][3]<=now-life)pts.shift();
  const rail=key==='rail',fire=key==='napalm',width=rail?3.4:fire?4.2:key==='scatter'?1.9:2.6;
  for(let i=1;i<pts.length;i++){
   const a=pts[i-1],b=pts[i],k=limit(1-(now-b[3])/life,0,1);
   if(!visible(b[0],b[1],125)||!k)continue;
   const edge=(p,d,z=0)=>[p[0]+R[0]*d,p[1]+R[1]*d,p[2]+z];
   const w=width*(.38+.62*k),tail=w*(i===1?.12:.88);
   // The coloured core survives wet pavement and oncoming headlights.
   face([edge(a,-tail*1.35),edge(b,-w*1.35),edge(b,w*1.35),edge(a,tail*1.35)],'#15101f',.92,false,.8*k,0,true);
   face([edge(a,-tail),edge(b,-w),edge(b,w),edge(a,tail)],color,.69,false,.96*k,-.5,true);
   additiveFace([edge(a,-tail*.35),edge(b,-w*.35),edge(b,w*.35),edge(a,tail*.35)],color,k*(calm?.28:.56));
   // A second plane keeps lateral fire readable when viewed edge-on.
   additiveFace([edge(a,0,-tail*.51),edge(b,0,-w*.51),edge(b,0,w*.51),edge(a,0,tail*.51)],rail?'#e7ffff':fire?'#ffb235':color,k*.7);
   if(rail&&!calm)for(const d of [-1,1]){
    additiveFace([edge(a,5*d),edge(b,5*d),edge(b,6*d),edge(a,6*d)],color,.62*k);
   }
  }
 }
}
function projectile(q,calm,quiet){
 if(!visible(q.x,q.y,105))return;
 const angle=Math.atan2(q.vy,q.vx),dx=Math.cos(angle),dy=Math.sin(angle),z=13+(q.z||0);
 const key=shotType(q),color=shotInk(q);
 const small=key==='standard'||key==='scatter',rocket=key==='seeker',shell=key==='mortar',hot=key==='napalm';
 const slope=rocket?(shotZ(q,1/60)-shotZ(q,-1/60))*30/(Math.hypot(q.vx,q.vy)||1):0;
 const ct=slope?1/Math.sqrt(1+slope*slope):1,st=slope*ct;
 const at=(d,side=0,h=0)=>{
  const along=d*ct-h*st;
  return [q.x+dx*along-dy*side,q.y+dy*along+dx*side,z+d*st+h*ct];
 };
 const l=small?13:key==='rail'?28:key==='weapon'?17:20,r=key==='standard'?1.4:key==='scatter'?2:key==='weapon'?2.7:3.9;
 if(rocket||shell){
  // A tapered casing, band and tail fins give the missile and shell
  // a silhouette on bright roads, even without bloom or smoke.
  const tip=rocket?11:7,base=rocket?-11:-5,rad=rocket?3.9:5.2;
  const ring=(d,r)=>UNIT[8].map(([u,v])=>at(d,r*u,r*v));
  const close=rocket&&(cam.x-q.x)**2+(cam.y-q.y)**2<435*435;
  const fin=q.returned?'#167085':'#b33c23',end=at(tip);
  let rim=ring(base,rad);
  if(close){
   // Share the eight corners of each ring. Bright bands stay visible between dark shoulders.
   const wrap=(d,r,ink,add=0)=>{
    const next=ring(d,r);
    for(let i=0;i<8;i++){
     const j=(i+1)&7,lit=.62+UNIT[8][i][1]*.30+UNIT[8][i][0]*.14;
     face([rim[i],next[i],next[j],rim[j]],ink,lit+add,false,1,0,true);
    }
    rim=next;
   };
   wrap(-5,rad,'#3b4050');wrap(-2,rad,color,.1);wrap(-1,rad,'#1d202c');
   wrap(3.5,3.68,'#ede7d7');wrap(7.8,2.63,'#2a2d39');wrap(9.7,1.6,fin);
  }
  const nose=close?rim:ring(1,rad);
  for(let i=0;i<8;i++){
   const j=(i+1)&7;
   if(!close)face([rim[i],nose[i],nose[j],rim[j]],i%4===1?'#ffefd7':color,.8,false,1,0,true);
   face([nose[i],end,nose[j]],close?color:'#fffae1',close?.9:1,false,1,0,true);
   if(rocket&&!(i%2)){
    const [u,v]=UNIT[8][i],point=(d,r)=>at(d,u*r,v*r);
    face([point(-3,rad),point(-9,7.8),point(-13,7.8),point(base,rad)],fin,.7,false,1,0,true);
    if(close)face([point(-9,7.8),point(-10,8.35),point(-13.4,8.35),point(-13,7.8)],color,.88,false,1,0,true);
   }
  }
  face(ring(base,rad),'#201421',.82,false,1,0,true);
  face(ring(base-.22,rad*.63),shell?'#dcff38':q.returned?color:'#ff6019',.87,false,1,0,true);
  gpu?.halo(at(base),shell?14:12,color,.25,true);
 }
 if(hot||rocket){
  const seed=Math.floor((q.x*dx+q.y*dy)*.11);
  // A short connected jet keeps the nose and tail distinct on Canvas,
  // on the first frame after firing and between smoke particles.
  if(rocket&&!quiet){
   const tip=at(calm?-23:-32);
   additiveFace([at(-11,-2.5),at(-16,-3),tip,at(-11,2.5)],q.returned?color:'#ff8b3b',.82);
   additiveFace([at(-11,0,-2.5),at(-16,0,-3),tip,at(-11,0,2.5)],q.returned?color:'#ff8b3b',.72);
  }
  if(soft&&!quiet){
   const pos=at(hot?-3:-16);
   gpu.puff(FLAME,14+Math.abs(seed*7%30),...pos,hot?9:4.8,seed,.42,.21,.12,.26,1.15,-99);
   if(!calm)for(let k=1;k<=3;k++){
    const pos=at(-10-k*11,(chance(seed-k)-.5)*3,k*.8);
    gpu.puff(SMOKE,k*9,...pos,3.5+k*1.15,k*1.7,...(hot?[.52,.22,.11]:[.58,.53,.47]),.28-k*.05,0,-99);
   }
  }
  if(hot)for(let i=0;i<3;i++){
   const p=at(-5-i*5,(chance(seed+i)-.5)*9,i*2);
   gpu?.halo(p,16-i*2,'#ff450f',.78,true);
  }
 }
 if(!small&&!rocket&&!shell)gpu?.halo(at(0),key==='breaker'?22:hot?18:14,color,.53,true);
 if(rocket||shell)return;
 if(key!=='standard'){
  const tip=key==='scatter'?3.2:r;
  face(UNIT[8].map(([u,v])=>at(0,tip*u,tip*v)),'#231329',.72,false,1,0,true);
  face(UNIT[8].map(([u,v])=>at(-.2,tip*.72*u,tip*.72*v)),color,.67,false,1,0,true);
 }
 for(const [u,v] of [[r,0],[0,r]]){
  additiveFace([at(-l),at(0,u,v),at(5),at(0,-u,-v)],color,.95);
  if(!small)additiveFace([at(-l*.7),at(0,u*.46,v*.46),at(4),at(0,-u*.46,-v*.46)],hot?'#ffdb61':'#fffbea',.86);
 }
}
function drawArcs(s,time,quiet){
 if(!s.arcs?.length)return;
 for(const a of s.arcs){
  const mx=(a.x1+a.x2)*.5,my=(a.y1+a.y2)*.5;
  if(!visible(mx,my,Math.hypot(a.x2-a.x1,a.y2-a.y1)+60))continue;
  const alpha=limit(a.life/.35,.25,1),col=a.color||'#72f2ff';
  const segs=6,pts=[];
  for(let i=0;i<=segs;i++){
   const t=i/segs,j=i&&i<segs?(quiet?1:Math.sin(time*71+i*9+a.x1))*11:0;
   pts.push([ease(a.x1,a.x2,t)+R[0]*j,ease(a.y1,a.y2,t)+R[1]*j,ease(a.z1,a.z2,t)+j*.3]);
  }
  for(let i=0;i<segs;i++){
   const p=pts[i],q=pts[i+1],w0=2.6;
   additiveFace([[p[0]-R[0]*w0,p[1]-R[1]*w0,p[2]],[p[0]+R[0]*w0,p[1]+R[1]*w0,p[2]],[q[0]+R[0]*w0,q[1]+R[1]*w0,q[2]],[q[0]-R[0]*w0,q[1]-R[1]*w0,q[2]]],col,alpha);
   additiveFace([[p[0],p[1],p[2]-1.4],[p[0],p[1],p[2]+1.4],[q[0],q[1],q[2]+1.4],[q[0],q[1],q[2]-1.4]],'#f2ffff',alpha*.9);
  }
  gpu?.halo([mx,my,(a.z1+a.z2)*.5],42,col,.48*alpha,true);
 }
}
function waterfall(h,time,low){
 const {x,y}=h,top=low(x,y-226);
 // The static water and stepped rock face are baked. These highlights move
 // from the lip to the spray in front of the basalt, including on Canvas.
 for(let i=0;i<36;i++){
  const t=(i*.618+time*(.62+i%4*.048))%1;
  const u=x+(i<18?-1:1)*(35+i%18*7.75);
  const v=y-226+53*t*t,z=top+225*(1-t*t);
  additiveFace([[u-2,v,z],[u+3,v,z],[u+4,v+6,z-24],[u-2,v+6,z-24]],'#c2fbff',.6*(1-t*.41));
  gpu?.halo([u,y-175+36*t,low(u,y-175+36*t)+17+t*23],32+t*31,'#abffff',.16*(1-t),true);
 }
 for(let j=0;j<12;j++){
  const t=(time*.52+j/12)%1,v=y-166+t*257,w=145-66*t;
  const row=(i,z)=>{const X=x+i*w/4,Y=v+9*Math.sin(i*2+j)+12*Math.cos(i);return [X,Y,low(X,Y)+z];};
  for(let i=-4;i<4;i++){
   const a=row(i,1),b=row(i+1,1);
   face([a,b,[b[0],b[1]+5,b[2]],[a[0],a[1]+5,a[2]]],'#87f4ff',1,true,.76*(1-t),0,true);
  }
 }
}
function liftBeam(h,time,base=0){
 const {x,y,r}=h;
 const point=(a,z,d)=>[x+d*Math.cos(a),y+d*Math.sin(a),base+z];
 for(let i=0;i<16;i++){
  const a=i*TAU/16,b=a+TAU/16;
  additiveFace([point(a,188,38),point(a,1,r),point(b,1,r),point(b,188,38)],'#57f7dc',.065+.04*(i%2));
  const t=(time*.65+i*.381)%1,d=(r-10)*(1-.45*t);
  additiveFace([point(a,t*175,d),point(a+.022,t*175,d),point(a+.032,t*175+16,d-4),point(a,t*175+16,d-4)],'#94fff2',.7);
  const u=a+time*.7;
  gpu?.halo(point(u,207,121),25,i%2?'#ffbe54':'#6affef',.53,true);
 }
 gpu?.halo([x,y,base+184],89,'#58ffff',.7,true);
}
function streetcar(h,time){
 const x=h.cx,y=h.y,d=h.dir;
 const boxAt=(u,v,w,l,z,ht,c)=>box(x+u-w/2,y+v-l/2,w,l,z,ht,c);
 boxAt(0,0,106,40,1,10,'#181c2b');
 boxAt(0,0,115,47,8,32,'#bc3448');
 boxAt(0,0,116,48,24,23,'#f5cf91');
 boxAt(0,0,119,50,46,6,'#443557');
 boxAt(0,0,85,35,52,6,'#6c6370');
 for(let i=-3;i<=3;i++)boxAt(i*15,0,12,49,29,14,i%3?'#542f46':'#ffbd64');
 for(const side of [-1,1]){
  boxAt(side*57,0,4,40,28,15,'#28364d');
  boxAt(0,side*24,113,2,15,3,'#ffbd54');
  for(const v of [-15,15]){
   const color=side===d?'#fff4b8':'#ff3448';
   boxAt(side*58,v,3,7,13,6,color);
   gpu?.halo([x+side*60,y+v,16],20,color,.7,true);
  }
 }
 // Gold wake indicates the draft zone. Red strobes mark the leading edge.
 for(let i=0;i<6;i++){
  const u=x-d*(95+40*i);
  for(const side of [-1,1]){
   face([[u,y+side*37,1],[u+d*15,y+side*19,1],[u+d*23,y+side*19,1],[u+d*8,y+side*37,1]],'#ffcd51',1,true,.9-i*.1,0,true);
  }
 }
 for(let i=0;i<4;i++){
  const u=x+d*(80+39*i);
  ground(u-4,y-26,7,52,.95,'#ff5349',1,true,.53+.24*Math.cos(time*7-i));
 }
}
// What the arena events in show-fx.js are allowed to draw with.
function showKit(s,quiet,calm){
 return {s,me:s.cars[viewId],cam,F,R,face,box,scrap,blaze,chance,toss,visible,additiveFace,time:s.time,quiet,calm,
  lay,puff:soft?gpu.puff:null,smooth:gpu?.smooth,halo:(at,r,col,k)=>gpu?.halo(at,r,col,k,true),
  item:gpu?.item,shade:gpu?.shade,sign,veil:gpu?.veil,sheer:q=>cam.replay?1:sheerness(q,frameTime,screened(q)),
  floor:(x,y)=>s.hills?.length?root.LCRArenas?.terrainAt?.(s,x,y).z||0:0};
}
function drawHazards(s,time,quiet){
 if(!s.hazards?.length)return;
 for(const h of s.hazards){
  if(h.kind==='jet'){root.LCRAirfieldFX?.taxi(showKit(s,quiet,fxLevel>1),h);continue;}
  const rx=h.cx??h.x,ry=h.cy??h.y,rad=h.r||70,hz=s.hills?.length&&root.LCRArenas?.terrainAt?root.LCRArenas.terrainAt(s,rx,ry).z:0;
  if(!visible(rx,ry,h.route?390:rad+140))continue;
  const ring=(r,z)=>UNIT[36].map(([u,v])=>[rx+r*u,ry+r*v,hz+z]);
  // Light that grows toward the middle, with an edge you can still steer by.
  const pool=(r,color,k)=>lay(rx,ry,hz,()=>{for(const [m,z,a] of [[1,.45,.5],[.82,.49,.26],[.58,.53,.24]])additiveFace(ring(r*m,z),color,k*a);}),bed=(r,z,color,k,lit)=>lay(rx,ry,hz,()=>face(ring(r,z),color,1,true,k,0,lit));
  if(h.kind==='spray'||h.kind==='beam'){
   const spray=h.kind==='spray',ready=!((s.cars[viewId]??s.cars.at(0)).routeReady>s.time);
   bed(rad,.39,h.color,ready?.26:.08,true);
   if(spray)waterfall(h,quiet?0:time,(u,v)=>s.hills?.length?root.LCRArenas.terrainAt(s,u,v).z:0);
   else liftBeam(h,quiet?0:time,hz);
   const color=ready?h.color:'#acabb7';
   lay(rx,ry,hz,()=>{for(let i=0;i<16;i++){
    const a=i*TAU/16,b=a+.28;
    const pt=(u,r)=>[rx+r*Math.cos(u),ry+r*Math.sin(u),hz+.67];
    face([pt(a,rad),pt(b,rad),pt(b,rad-5),pt(a,rad-5)],color,1,true,.91,0,true);
   }});
   if(ready)sign(spray?'WASH + BOOST':'LIFT  /  HIT AT SPEED',rx,ry,hz+49,color,.88,s.props,675);
  }else if(h.kind==='slagVent'){
   const warn=h.state==='warn',act=h.state==='active';
   bed(rad,.3,'#291612',.7);
   if(warn||act){
    const pulse=quiet?.75:.55+.45*Math.sin(time*14);
    pool(rad*.92,act?'#ff521c':'#ffaa33',(act?.86:.5)*pulse);
    gpu?.halo([rx,ry,hz+(act?26:12)],rad*(act?1.4:.9),act?'#ff6222':'#ffbb44',act?.65:.32,true);
   }
   if(act){
    for(let i=0;i<6;i++){
     const ph=quiet?.45:(time*3.2+i/6)%1,r0=rad*(.2+(i%3)*.22),ang0=i*TAU/6+time;
     const u=rx+Math.cos(ang0)*r0,v=ry+Math.sin(ang0)*r0,ht=38+ph*62;
     additiveFace([[u-R[0]*9,v-R[1]*9,hz+1],[u+R[0]*9,v+R[1]*9,hz+1],[u,v,hz+ht]],i%2?'#ff7524':'#ffe066',.75*(1-ph*.5));
    }
   }else if(warn)sign('SLAG!',rx,ry,hz+32,'#ffbb4d',.8,s.props,480);
  }else if(h.kind==='lightning'){
   const warn=h.state==='warn',act=h.state==='active';
   bed(rad,.3,'#1a2b3b',.52);
   if(warn||act){
    pool(rad*.92,act?'#a6f7ff':'#5cd8ff',act?.95:.46+.3*Math.sin(quiet?0:time*18));
    gpu?.halo([rx,ry,hz+(act?28:12)],rad*1.1,'#6beeff',act?.7:.3,true);
    if(warn)sign('⚡',rx,ry,hz+34,'#8ceeff',1,s.props,520);
   }
  }else if(h.kind==='spotlight'){
   // A round pool that brightens toward the middle. Its outer edge stays
   // visible, because that is where the light catches a car.
   for(const [r,z,c,k] of [[1,.35,'#fff3a8',.13],[.9,.39,'#fff3a8',.07],[.77,.43,'#fff3a8',.07],[.62,.47,'#fff7c4',.08],[.46,.51,'#fffbe0',.09],[.29,.55,'#fffbe0',.1]])lay(rx,ry,hz,()=>additiveFace(ring(rad*r,z),c,k));
   gpu?.halo([rx,ry,hz+16],rad*.9,'#ffe899',.25,true);
  }else if(h.kind==='tram'){
   streetcar(h,quiet?0:time);
   sign('DRAFT  /  BREAKER',h.cx-h.dir*186,h.y,31,'#ffe172',.78,s.props,465);
  }else if(h.kind==='wheel'){
   const spin=quiet?0:time*4.5,ang=Math.atan2(h.vy,h.vx),fx=Math.cos(ang),fy=Math.sin(ang);
   const z0=(h.z||0)+42;
   const ring=UNIT[12].map(([u,v])=>{const ca=Math.cos(spin)*u-Math.sin(spin)*v,sa=Math.sin(spin)*u+Math.cos(spin)*v;return [h.x+fx*ca*42,h.y+fy*ca*42,z0+sa*42];});
   for(let i=0;i<12;i++){const j=(i+1)%12;additiveFace([ring[i],ring[j],[ring[j][0]-fy*10,ring[j][1]+fx*10,ring[j][2]],[ring[i][0]-fy*10,ring[i][1]+fx*10,ring[i][2]]],i%2?'#ff6e24':'#ffd84d',.85);}
   gpu?.halo([h.x,h.y,z0],78,'#ff6a22',.72,true);
   sign('RUNAWAY WHEEL',h.x,h.y,z0+56,'#ffcf64',.78,s.props,620);
  }
 }
}
function ironFixtures(p,props,time,quiet){
 const {x,y,w:a,h:b,feature}=p,X=x+a/2,Y=y+b/2;
 if(feature==='furnace-core'){
  // Tapered crucible with two exposed bands of metal inside the jacket.
  box(x,y,a,b,0,14,'#433536');
  const rim=(i,r,z)=>[X+r*Math.cos(i*TAU/12),Y+r*Math.sin(i*TAU/12),z];
  const rings=[[14,54],[24,54],[31,47],[43,47],[49,55],[83,46],[88,50],[97,50],[103,42],[138,26],[147,31],[154,31]];
  for(let j=1;j<rings.length;j++){
   const [z,r]=rings[j-1],[Z,R]=rings[j],lit=j===3||j===7;
   for(let i=0;i<12;i++){
    const color=lit?'#ff922b':j===5?'#93432a':j===9?'#553338':'#393337';
    face([rim(i,r,z),rim(i+1,r,z),rim(i+1,R,Z),rim(i,R,Z)],color,lit?1.4:.87+.23*Math.cos(i*TAU/12),false,1,0,lit);
   }
  }
  for(let i=0;i<12;i+=2){
   const [u,v]=rim(i,51,0);
   box(u-4,v-4,8,8,14,86,'#382f32');
   box(u-5,v-5,10,10,68,5,'#d67c39');
  }
  face(Array.from({length:12},(_,i)=>rim(i,31,154)),'#ffb440',1.5,false,1,0,true);
  for(const z of [36,93,157])gpu?.halo([X,Y,z],99,'#ff6a22',quiet?.45:.48+.06*Math.sin(time*6+z),true);
  for(let i=0;i<17;i++){
   const t=(i*.37+(quiet?0:time*(.5+.1*(i%4))))%1;
   const [u,v,z]=rim(i,14+t*23,156+t*63);
   additiveFace([[u-1,v-1,z],[u+1,v+1,z],[u+1,v,z+6]],'#ffb343',1-t);
  }
  return true;
 }
 if(feature==='slag-desk'&&!p.broken){
  box(x,y,a,b,0,23,'#403e43');box(x-1,y-1,a+2,b+2,22,4,'#d07b39');
  for(let j=0;j<3;j++){
   box(x+5+j*30,Y-6,24,12,26,15,'#292632');
   box(x+7+j*30,Y-6.5,20,13,30,8,j===1?'#ff7745':'#6ad4c5');
  }
  return true;
 }
 const side=cam.x<X?-1:1,u=X+side*a/2;
 if(feature?.startsWith('smelter-')){
  box(x,y,a,b,0,103,'#664239');
  box(x-2,y-2,a+4,b+4,99,9,'#302931');
  box(x-3,y,a+6,b,0,15,'#3c3335');
  for(let j=0;j<6;j++){
   const v=y+10+j*25;
   box(u-2,v,4,20,41,36,'#2a2228');
   for(let z=45;z<74;z+=10){
    const q=u+side*2.4;
    face([[q,v+2,z],[q,v+18,z],[q,v+18,z+6],[q,v+2,z+6]],j%3?'#ff8836':'#cf4622',1.25,false,1,0,true);
   }
  }
  for(const v of [y+3,Y-4,y+b-11])box(u-5,v,10,8,0,101,'#44383a');
  box(x-4,y,a+8,b,83,5,'#d47b36');
  const v=Y+(y<400?47:-47);
  box(X-13,v-13,26,26,108,67,'#35282c');
  for(const z of [123,142,169])box(X-14,v-14,28,28,z,5,'#b75635');
  box(X-3,v-3,6,6,175,4,'#ff4933');gpu?.halo([X,v,178],20,'#ff3017',.7,true);
  return true;
 }
 if(feature?.startsWith('blast-door-')){
  box(x,y,a,b,87,20,'#352b30');
  box(x-2,y,a+4,b,104,4,'#e59439');
  sign(x<770?'MELT SHOP  01':'CASTING  02',u+side*3,Y,96,'#ffcd7c',1.25,props,790);
  if(p.broken)return false;
  box(x,y,a,b,0,69,'#332f35');
  for(let z=3;z<67;z+=8)box(x-1,y+4,a+2,b-8,z,3,'#776159');
  for(const z of [6,55]){
   box(x-2,y+10,a+4,b-20,z,9,'#241f27');
   const q=u+side*2.5;
   for(let v=y+12;v<y+b-20;v+=16)
    face([[q,v,z],[q,v+8,z],[q,v+14,z+9],[q,v+6,z+9]],'#ffb438',1,false,1,0,true);
  }
  box(x-3,Y-51,a+6,102,26,18,'#211e23');
  sign('RAM THROUGH',u+side*4,Y,35,'#ffe58c',1.07,props,620);
  return true;
 }
 return false;
}
function drawProp(p,props,admission,time,quiet){
 if(p.feature?.startsWith('screen-')||p.feature==='nightCollapse')return;
 if(p.feature==='projector')return tower(p);
 if(p.feature==='speakers')return speakers(p);
 if(admission&&p.feature?.startsWith('shop-'))return parkFront(p);
 if(p.feature==='barrel')return barrel(p,props);
 if(p.feature==='container')return root.LCRShowFX?.prop(showKit(scene,quiet),p);
 if(p.feature==='setpiece'){
  const {x,y,w:a,h:b}=p,X=x+a/2,Y=y+b/2,bz=p.baseZ||0;
  if(p.broken){ground(x-6,y-6,a+12,b+12,bz+.35,'#1e1614',1,false,.75);return;}
  // A generator on skids: louvred doors, a hazard band, a coil that glows and
  // a stack on top. It hums, so the glow breathes.
  const beat=quiet?.7:.55+.45*Math.sin(time*5.2+x);
  box(x-3,y+4,a+6,7,bz,5,'#23252f');box(x-3,y+b-11,a+6,7,bz,5,'#23252f');
  box(x,y,a,b,bz+5,38,'#4b5268');box(x-1.5,y-1.5,a+3,b+3,bz+43,4,'#2b2f3e');
  for(const [X1,Y1,u,v] of [[X,y,0,-1],[X,y+b,0,1],[x,Y,-1,0],[x+a,Y,1,0]]){
   if((cam.x-X1)*u+(cam.y-Y1)*v<0)continue;
   const at=(t,z,d)=>[X1-v*t+u*d,Y1+u*t+v*d,bz+z],half=a/2;
   const pane=(t0,t1,z0,z1,d,c,k=1,lit=false)=>face([at(t0,z0,d),at(t1,z0,d),at(t1,z1,d),at(t0,z1,d)],c,k,false,1,-d*.3,lit);
   pane(-half,half,7,14,.5,'#ffb438');
   for(let i=0;i<6;i++){const t=-half+i*a/6;face([at(t,7,.9),at(t+4,7,.9),at(t+8,14,.9),at(t+4,14,.9)],'#1b1c24',1,false,1,-.4);}
   if(u){pane(-15,15,17,40,.5,'#252a38');for(let z=19;z<39;z+=4)pane(-13,13,z,z+1.6,1,'#8790a6',.86);}
   else{pane(-17,-2,17,40,.5,'#5c647d');pane(1,17,17,40,.5,'#5c647d');pane(-5,-3.4,26,31,1.1,'#d9dce6');pane(3,15,27,37,1,'#141826');pane(4,4+10*(quiet?.7:.5+.4*Math.sin(time*3)),30,33,1.4,'#7dff9c',1,true);pane(5,8,20,23,1.2,'#ff4a35',.6+.4*beat,true);}
  }
  for(let i=0;i<4;i++){
   const z=bz+48+i*5,r=12.5-i*.6,ring=(n,q,e)=>[X-5+Math.cos(n*TAU/8)*q,Y+Math.sin(n*TAU/8)*q,z+e];
   for(let n=0;n<8;n++)face([ring(n,r,0),ring(n+1,r,0),ring(n+1,r,3),ring(n,r,3)],i%2?'#ff8b3a':'#ffc55c',i%2?.55+.45*beat:.95,false,1,0,!!(i%2));
   face(Array.from({length:8},(_,n)=>ring(n,r,3)),'#a86832',.9);
  }
  box(X+10,Y-4,7,7,bz+47,24,'#23252f');box(X+8.6,Y-5.4,9.8,9.8,bz+71,2.6,'#737b92');
  gpu?.halo([X-5,Y,bz+58],54,'#ffaa38',.30+.26*beat,true);
  sign('DESTROY · '+p.name,X,Y,bz+86,'#ffdf70',.72,props,540);
  return;
 }
 if(p.feature==='backdrop')return photoSet(p,props);
 if(p.feature&&ironFixtures(p,props,time,quiet))return;
 const {x,y,w:a,h:b}=p;if(p.broken){if(p.kind==='gate'){
  for(let i=0;i<7;i++)box(x+((i*19)%a),y+((i*23)%b),8+i%3,14,0,2,'#614551');
  const side=cam.x<x?x-1:x+a+1;
  face([[side,y,72],[side,y+b,72],[side,y+b,68],[side,y+b*.7,67],[side,y+b*.4,69],[side,y,68]],'#86616d');
  for(const end of [0,1]){
   const a=y+b*end,sgn=end?-1:1;
   face([[side,a,70],[side,a+sgn*b*.22,71],[side,a+sgn*b*.15,61],[side,a+sgn*b*.06,56],[side,a,60]],'#86616d');
  }
  for(let i=0;i<4;i++)ground(x-8+i*12,y+7,2,b-14,.04,'#211a23',1,true,.64);
 }return;}
 if(p.kind==='wall'){if(p.feature)fossilShopWall(p);else wallFront(p);return;}
 if(p.kind==='gate'){
  const fossil=p.feature==='shop-door', dark=fossil?'#6d4843':'#7f3e52', rib=fossil?'#c0825e':'#d47c89';
  const n=6;for(let j=0;j<n;j++){const v=b/n,yy=y+j*v;box(x,yy,a,v+.2,0,59,dark);for(const z of [7,14,21,28,35,42,49,56]){
  face([[x-.3,yy,z],[x-.3,yy+v,z],[x-.3,yy+v,z+1.7],[x-.3,yy,z+1.7]],rib,1);
  face([[x+a+.3,yy,z],[x+a+.3,yy+v,z],[x+a+.3,yy+v,z+1.7],[x+a+.3,yy,z+1.7]],rib,1);
  }}
  const edge=cam.x<x?x-1:x+a+1;
  sign('RAM TO OPEN',edge,y+b*.5,51,'#ff98a6',.88);
  for(let q=0;q<10;q++){const yy=y+12+q*(b-22)/10;const side=cam.x<x?-1:1;face([[edge+.22*side,yy,0],[edge+.22*side,yy+4,0],[edge+.22*side,yy+10,7],[edge+.22*side,yy+6,7]],'#e3aa6c',1);}

  for(const yy of [y+8,y+b-14])box(x-3,yy,a+6,7,55,5,'#ff5578');
  return;
 }
 if(p.feature==='volcano'){fossilCliff(p,admission);return;}
 if(p.kind==='fountain'){
  // A single dead concourse clock on the two intersecting basin rectangles.
  // Keep it inside the original footprint; both cross arms remain readable.
  box(x,y,a,b,0,10,'#756f68');
  face([[x+3,y+3,10.3],[x+a-3,y+3,10.3],[x+a-3,y+b-3,10.3],[x+3,y+b-3,10.3]],'#38535c',1,false,1,-1);
  if(a>=b)return;
  const X=x+a/2,Y=y+b/2;
  box(X-13,Y-13,26,26,10,5,'#80735c');
  box(X-6,Y-6,12,12,15,43,'#556667');
  box(X-15,Y-15,30,30,58,29,'#463d3e');
  box(X-16,Y-16,32,32,86,3,'#ac9271');
  // Only draw the nearer face on each axis. Dial details are real geometry,
  // not floating HUD text, and fade into the face at distance.
  for(let axis=0;axis<2;axis++){
   const side=axis?Math.sign(cam.y-Y)||1:Math.sign(cam.x-X)||1;
   const at=(u,z)=>axis?[X+u,Y+side*15.25,z]:[X+side*15.25,Y+u,z];
   const dial=[];for(let k=0;k<8;k++){const th=(k+.5)*TAU/8;dial.push(at(12*Math.cos(th),72+12*Math.sin(th)));}
   face(dial,'#ccb98c',axis?.92:1,false,1,-2);
   if(!fullMap&&Math.hypot(cam.x-X,cam.y-Y)>390)continue;
   // Stuck at 2:17. Thick, disconnected shapes survive small-view rendering.
   face([at(-1,72),at(5.8*side,75.6),at(5.6*side,77.7),at(-1,73.8)],'#363538',1,false,1,-5);
   face([at(0,73.7),at(9*side,70.5),at(9*side,68.8),at(-1,71.7)],'#363538',1,false,1,-6);
  }return;
 }
 if(p.feature==='ticket-booth'||p.feature==='display-stand')return parkExhibit(p,props);
 if(p.kind==='kiosk'){
  const photo=y<465,paint=photo?'#816442':'#496266',trim=photo?'#cd9a54':'#78a39b',dark=photo?'#483d3b':'#363e49';
  box(x,y,a,b,0,25,paint);
  box(x+2,y+2,a-4,b-4,25,5,'#a4998c');
  for(const X of [x+4,x+a-7])for(const Y of [y+4,y+b-7])box(X,Y,3,3,30,29,dark);
  // A closed one-hour photo counter vs. a record booth. Avoid an extra
  // floating label: awning profiles and worn bands carry the distinction.
  if(photo){
   const awning=(u,v,z)=>[x+u,y+v,z];
   face([awning(0,0,56),awning(a,0,56),awning(a,b*.48,68),awning(0,b*.48,68)],'#b28c52',.88);
   face([awning(0,b*.48,68),awning(a,b*.48,68),awning(a,b,56),awning(0,b,56)],'#86704e',.82);
   for(const yy of [y,y+b-1])box(x,yy,a,1,52,4,trim);
   // Faded film-strip edge with only four large sprocket holes, not fine noise.
   const yy=cam.y<y+b*.5?y-.3:y+b+.3;
   for(let i=0;i<4;i++){const xx=x+14+i*(a-23)/4;face([[xx,yy,12],[xx+7,yy,12],[xx+7,yy,16],[xx,yy,16]],trim,.94,false,1,-3);}
  }else{
   box(x,y,a,b,57,5,dark);box(x+5,y+5,a-10,b-10,62,4,'#71636b');
   for(const yy of [y,y+b-1])box(x+2,yy,a-4,1,57,2,trim);
   const yy=cam.y<y+b*.5?y-.3:y+b+.3,xx=x+a*.5;
   const disc=[];for(let i=0;i<10;i++){const th=i*TAU/10;disc.push([xx+9*Math.cos(th),yy,14+9*Math.sin(th)]);}
   face(disc,'#302b35',1,false,1,-3);
   face([[xx-2,yy,14],[xx,yy,16],[xx+2,yy,14],[xx,yy,12]],'#c4a67c',1,false,1,-5);
  }return;
 }
 supplyCrate(p,props);
}
// Model-space sheet metal only. Keep the chassis floor and all wheel anchors intact.
function bendPanel(type,stage,x,y,z){
 if(stage<2||z<=6)return [x,y,z];
 const rough=stage===3?1.35:1;
 if(type>=8&&DENTS[type]){
  const [start,reach,side,width,dx,dy,dz]=DENTS[type];
  const k=rough*limit((x-start)/reach,0,1)*limit(y*side/width,0,1)*limit((z-5)/5,0,1);
  return [x+dx*k,y+dy*k,z+dz*k];
 }
 if(type===0&&x>11&&y<0){
  const k=rough*limit((x-11)/16,0,1)*limit(-y/10,0,1);
  return [x-6*k,y+3*k,z+8*k];
 }
 if(type===1&&x>16&&y>0){
  const k=rough*limit((x-16)/18,0,1)*limit(y/13,0,1);
  return [x-7*k,y-3*k,z-6*k];
 }
 if(type===2&&x<-13&&y>0){
  const k=rough*limit((-x-13)/14,0,1)*limit(y/13,0,1)*limit((z-6)/13,0,1);
  return [x+4*k,y-5*k,z-7*k];
 }
 if(type===3&&x<-10&&y<0){
  const k=rough*limit((-x-10)/15,0,1)*limit(-y/9,0,1);
  return [x+5*k,y+2*k,z-5*k];
 }
 if(type===4&&x<-12&&y<0){
  const k=rough*limit((-x-12)/18,0,1)*limit(-y/12,0,1);
  return [x+4*k,y+3*k,z-6*k];
 }
 if(type===5&&x>14&&y>0){
  const k=rough*limit((x-14)/20,0,1)*limit(y/14,0,1);
  return [x-5*k,y-3*k,z-5*k];
 }
 if(type===6&&x<-16&&y<0){
  const k=rough*limit((-x-16)/19,0,1)*limit(-y/13,0,1);
  return [x+4*k,y+4*k,z-6*k];
 }
 if(type===7&&x>15&&y>0){
  const k=rough*limit((x-15)/19,0,1)*limit(y/12,0,1);
  return [x-5*k,y-3*k,z-6*k];
 }
 return [x,y,z];
}
// The same crushed corners for the detailed car models: start and reach along
// the car, side, depth across it, then how far the metal moves.
const DENTS=[[11,16,-1,10,-6,3,8],[16,18,1,13,-7,-3,-6],[-13,-14,1,13,4,-5,-7],[-10,-15,-1,9,5,2,-5],[-12,-18,-1,12,4,3,-6],[14,20,1,14,-5,-3,-5],[-16,-19,-1,13,4,4,-6],[15,19,1,12,-5,-3,-6],[-16,-20,-1,13,5,3,-6],[20,24,1,13,-6,-3,-5],[-18,-22,-1,14,6,3,-5]];
// Where a torn door leaves a gap: rear x, front x, sill, top.
const DOORS=[[-9,9,8,17.5],[5,19,10,24],[0,15,11,26],[-7,9,8,17],[-4,8,7,16.5],[16,24,13,20],[4.5,18.5,8,19.2],[-6.5,9,9,21],[-8.5,9.2,9.3,17.4],[-13,17,9,18],[-13,13,10,29]];
const paddleAngle=c=>c.type===10&&c.hp>0&&c.stopPaddle>0?1.48*Math.min(1,c.stopPaddle*6):0;
// The pivot tracks the four corners of a rolling chassis. A hard shove
// carries the car onto its roof, settles there, then rocks it back over.
function rollPose(c,now,width,height,quiet){
 const m=c.metal;
 if(quiet||!m||!(m.rollUntil>now)||m.rollStarted>now)return null;
 const t=now-m.rollStarted,off=m.rollRoofAt+m.rollRoofDuration;
 const u=t<m.rollRoofAt?t/m.rollRoofAt:t<off?1:1+Math.min(1,(t-off)/(m.rollDuration-off));
 const angle=u*m.rollAngle*.5,mid=height*.5;
 const ground=Math.abs(Math.cos(angle))*mid+Math.abs(Math.sin(angle))*width;
 const hop=u<1?Math.sin(u*Math.PI)*5:Math.sin((u-1)*Math.PI)*1.5;
 return {angle,mid,up:ground+hop};
}
function hangingSide(c,stage){
 return c.hp>0&&stage<2&&c.metal?.door>.21?c.metal.doorSide||0:0;
}
// A dented door swings wider under braking and sags at the trailing edge.
// Make it double-sided so it reads just as well from inside the hinge.
function hinge(c,tr,W,time,calm,roll){
 const side=c.metal.doorSide,[back,front,sill,belt]=DOORS[c.type],k=c.metal.door,len=front-back;
 const speed=Math.min(1,Math.hypot(c.vx,c.vy)/350);
 const angle=limit(.17+k*.86-speed*.14+(calm?0:Math.sin(time*6+c.id)*(.04+speed*.15)),.15,1.12);
 // The lower side folds against the body while it takes the car's weight.
 const swing=angle*(roll?1-limit(-side*Math.sin(roll.angle)*1.62,0,1):1);
 const sn=Math.sin(swing),cs=Math.cos(swing);
 return (x,y,z)=>tr(front+(x-front)*cs+y*sn*side,side*(W-1.5+(front-x)*sn)+y*cs,z-(front-x)*(1+3*k)/len);
}
function looseDoor(c,hinged,paint,ride){
 const side=c.metal.doorSide,[back,front,sill,belt]=DOORS[c.type],len=front-back;
 const height=Math.min(10,Math.max(4,(root.LCRCars?.[c.type]?.hi[2]||belt+10)-belt-2));
 function at(u,z,d=0){
  const taper=limit((z-belt)/height,0,1);
  return hinged(front-u*len-taper*(1-u)*3,side*(d-2*taper),z);
 }
 const panel=(u,v,a,b,d,col,l=1)=>face([at(u,a,d),at(v,a,d),at(v,b,d),at(u,b,d)],col,l);
 const mid=sill+(belt-sill)*.56;
 panel(0,1,sill,belt,-1,'#27252d');
 panel(.09,.93,sill+.8,belt-.8,-1.09,'#3e363c',.85);
 panel(.12,.9,sill+1.1,mid-.7,-1.16,'#211d26');
 panel(.26,.83,mid-.48,mid+.34,-1.44,'#55464c');
 panel(.26,.83,mid+.29,mid+.53,-1.48,'#9b8681');
 panel(.16,.32,mid+.71,mid+1.56,-1.17,'#17171f');
 panel(.17,.30,mid+.97,mid+1.33,-1.28,'#b6ada3');
 // The GPU draws the original painted skin over this steel backing.
 panel(0,1,sill,belt,0,paint,ride?.49:.76);
 panel(0,1,sill,sill+.56,.33,'#52474c');
 panel(.04,.97,sill+.52,sill+.78,.37,'#b69772');
 panel(.02,.98,belt-.42,belt,.38,'#c5b6a7');
 panel(.69,.9,belt-2.68,belt-1.91,.39,'#231f29');
 panel(.71,.88,belt-2.42,belt-1.96,.45,'#c7bcaa');
 for(const u of [0,1])face([at(u,sill),at(u,belt),at(u,belt,-1),at(u,sill,-1)],'#897766');
 face([at(0,belt),at(1,belt),at(1,belt,-1),at(0,belt,-1)],'#171419');
 panel(0,.065,belt,belt+height,0,paint);
 panel(.92,1,belt,belt+height,0,paint);
 panel(.05,.94,belt+height-.8,belt+height,0,paint);
 for(let j=0;j<5;j++)face([at(.07+j*.165,belt),at(.206+j*.165,belt),at(.12+j*.165,belt+height*(.08+chance(2+j)*.32))],'#91b6bc',.95,false,.76);
}
function pose(c,m,stage,tr,axle,hinged){
 const basis=at=>{
  const o=at(0,0,0);
  return [[1,0,0],[0,1,0],[0,0,1]].reduce((out,v)=>{const p=at(...v);return out.concat(p[0]-o[0],p[1]-o[1],p[2]-o[2]);},o.slice(0,3));
 };
 const alive=c.hp>0,color=c.paint||paintwork[c.type]||'#41343c',dent=DENTS[c.type],k=stage<2?0:stage===3?1.35:1;
 // A wreck keeps what is left of its own paint under the soot.
 const dim=(alive&&stage===3?.62:1)/255,int=parseInt(color.slice(1),16);
 const q=alive?null:Number.isFinite(c.born)?{t:c.born,lost:c.lostWheel}:scorchMap.get(scene)?.down[c.id],body=basis(tr),burn={};
 if(q){
  // The shell drops onto the corner that lost its wheel.
  const age=scene.time-q.t,fall=limit(age/.4,0,1);
  const front=q.lost==null?(dent[0]>0?1:-1):(q.lost>=2?1:-1),side=q.lost==null?dent[2]:(q.lost%2?-1:1);
  body[2]-=1.1*fall;body[5]-=front*.052*fall;body[8]-=side*.085*fall;
  Object.assign(burn,{wreck:limit(age/.3,.15,1),ember:.16+.84*Math.exp(-age/4.5),seed:c.id*3.1+c.type,lost:(front>0?2:0)+(side>0?0:1)});
 }
 const paddle=paddleAngle(c);
 const wheels=new Float32Array(12);
 for(let i=0;i<4;i++)wheels[3*i+2]=m.wheelZ?.[i]||0;
 const dents=new Float32Array(32);for(let i=0;i<Math.min(8,c.metal?.dents?.length||0);i++){const d=c.metal.dents[i],k=i*4;dents[k]=limit(d.x,-1,1);dents[k+1]=limit(d.y,-1,1);dents[k+2]=limit(d.depth,0,1);}
 return {...burn,body,paddle,panel:hinged?basis(hinged):null,road:basis(axle),wheels,dents,roof:limit(c.metal?.roof||0,0,1),lamps:brokenLamps(c),highBeam:!!c.highBeam,spin:m.spin,steer:m.steer||0,stage,brakes:m.brakes,alive,dirt:m.dirt,
  hit:alive&&c.hit>0?limit(c.hit/.15,0,1):0,struck:c.panels?.marks?.at(-1),
  hood:c.metal?.hood||0,glass:scene?.night?Math.min(1,Math.max(c.metal?.glass||0,(1-c.hp/c.maxHp)*1.16)):0,
  wrap:alive?c.wrap:undefined,torn:stage>=2?(c.doorSide||-1):hangingSide(c,stage),door:DOORS[c.type],coat:[(int>>16)*dim,((int>>8)&255)*dim,(int&255)*dim],
  dent:[dent[0],dent[1],k?dent[2]:0,dent[3]],push:[dent[4]*k,dent[5]*k,dent[6]*k]};
}
// Render-only suspension and contact patches. Keep samples in simulation time
// so a pause, menu frame or camera switch never advances the wheels.
const chassis=new WeakMap();
// Arena-matched wake palettes: loose ground dust, dry-road kick-up, wet/salt
// spray, and rubber slide smoke. All visual only; never alters simulation.
const WAKE_LOOK={
 mall:{dirt:[[.66,.60,.52],[.38,.35,.32],'#a89a88','#605850'],road:[0,[.60,.57,.54],[.34,.32,.32]],wet:[.78,.88,.98],slide:[[.80,.82,.87],[.68,.72,.78]]},
 fossil:{dirt:[[.42,.40,.30],[.25,.24,.19],'#6e7d44','#4a3b2c'],road:[.16,[.48,.44,.34],[.29,.27,.21]],wet:[.76,.86,.95],slide:[[.78,.80,.82],[.64,.67,.70]]},
 drivein:{dirt:[[.86,.58,.38],[.54,.36,.25],'#d99362','#8f5434'],road:[.34,[.82,.58,.40],[.50,.35,.26]],wet:[.80,.88,.96],slide:[[.82,.78,.74],[.68,.64,.62]]},
 ironworks:{dirt:[[.58,.50,.44],[.36,.30,.28],'#9e7e67','#524a46'],road:[.22,[.60,.52,.46],[.36,.31,.29]],wet:[.78,.85,.92],slide:[[.78,.78,.80],[.64,.64,.68]]},
 suburbs:{dirt:[[.52,.58,.36],[.30,.34,.22],'#6f8c43','#5a4a38'],road:[0,[.62,.62,.60],[.36,.36,.36]],wet:[.78,.88,.98],slide:[[.80,.82,.87],[.68,.72,.78]]},
 pier:{dirt:[[.74,.73,.68],[.45,.46,.46],'#b8b2a2','#6c6860'],road:[0,[.74,.76,.78],[.46,.48,.50]],wet:[.84,.93,.98],slide:[[.82,.85,.88],[.68,.73,.78]]},
 airport:{dirt:[[.76,.73,.66],[.45,.44,.42],'#b8b0a0','#6e6a62'],road:[.18,[.74,.71,.64],[.44,.42,.39]],wet:[.80,.88,.96],slide:[[.80,.82,.86],[.66,.69,.74]]}
};
const GRASS_WAKE=[[.46,.56,.30],[.26,.34,.18],'#789c45','#4d692c'];
function blastDustTint(s){
 const id=s?.arena||'mall',look=WAKE_LOOK[id]||WAKE_LOOK.mall,sunny=s?sunUp(s):false;
 return look.road[0]>0?look.road[sunny?1:2]:look.dirt[sunny?0:1];
}
function tireSurface(s,c,m,x,y){
 if(['grass','sand','gravel'].includes(c.surface)){m.kind=c.surface==='grass'?'grass':'dirt';return m.surface='dirt';}
 if(c.surface){const surf=s.weather?.wet>.32&&c.surface!=='asphalt'?'wet':'dry';m.kind=surf==='wet'?'wet':'road';return m.surface=surf;}
 const P=root.LCRProps;
 if(!m.surface||m.deck!==c.deck||Math.hypot(x-m.sx,y-m.sy)>12){
  m.sx=x;m.sy=y;m.deck=c.deck;
  const wet=!s.arena||s.arena==='mall'||s.arena==='pier'||s.arena==='fossil';
  const loose=c.deck<0&&s.roads?.length&&P&&P.roadGap(s,x,y)>(P.PAVED[s.arena||'mall']??0)+5
   &&![...root.LCRStreets?.bays?.(s)||[],...s.aprons||[]].some(b=>x>=b.x&&y>=b.y&&x<b.x+b.w&&y<b.y+b.h);
  m.surface=loose?'dirt':wet?'wet':'dry';
 }
 m.kind=m.surface==='dirt'?'dirt':m.surface==='wet'?'wet':'road';
 return m.surface;
}
// The simulation supplies the grade along the nose. When a car crosses
// a ramp sideways, the two rear tires are at different heights as well.
function crossSlope(s,c,ca,sa){
 if(!(c.roadZ>0))return 0;
 const span=s.bridges?.[c.deck];
 if(span&&c.roadZ<span.rise){
  const u=span.vertical?c.y-span.y:c.x-span.x;
  return -Math.sign(u)*span.rise/(span.reach-span.half)*(span.vertical?ca:-sa);
 }
 if(!span&&s.hills?.length&&root.LCRArenas?.terrainAt){
  const q=root.LCRArenas.terrainAt(s,c.x,c.y);return q.gy*ca-q.gx*sa;
 }
 return 0;
}
// One rear axle sample feeds both tires. Sample in world space so the pair
// stays on the grade, and never join a teleport, a landing or two decks.
function tireContact(s,c,m,dt,ca,sa,v,slide,marks){
 if(c.hp<=0||c.flight>0||Math.abs(m.z)>1||c.cloak>0){m.axle=null;m.wake=null;return;}
 const axles=root.LCRCars?.[c.type]?.axles,back=axles?.[0]??-20,W=axles?.[2]??13;
 const x=c.x+back*ca,y=c.y+back*sa,speed=Math.hypot(v,slide);
 const surface=tireSurface(s,c,m,x,y),loose=surface==='dirt',wet=surface==='wet';
 const sliding=Math.abs(slide)>62||m.brakes&&v>114;
 m.dirt=limit(m.dirt+speed*dt*(loose?.00095:wet?-.00028:0),0,1);
 const roadDust=c.deck<0&&!wet&&!loose&&!sliding&&speed>135&&((WAKE_LOOK[s.arena||'mall']?.road?.[0]||0)>0);
 if(!sliding&&(speed<74||!loose&&!wet)&&!roadDust){m.axle=null;m.wake=null;return;}
 const axle={x,y,ca,sa,W,surface:c.surface,bank:m.bank,t:s.time,deck:c.deck,z:(c.roadZ||0)+back*(c.grade||0)+.29};
 m.wake=roadDust?{axle,speed,sliding,roadDust:true}:{axle,speed,sliding};
 if(!sliding&&!loose){m.axle=null;return;}
 const a=m.axle;
 if(a&&a.deck===c.deck&&s.time-a.t<.11){
  const d=Math.hypot(x-a.x,y-a.y);
  if(d<4)return;
  if(d<36&&Math.abs(a.z-axle.z)<12)marks.push({a,b:axle,t:s.time,hot:Math.abs(slide)>110});
 }
 m.axle=axle;
}
// Derive these short-lived droplets and chips from wheel velocity and the
// simulation clock. Pausing freezes the wake without storing particle trails.
function tireWake(c,m,time){
 const {axle:p,speed,sliding,roadDust}=m.wake;
 const dist=Math.hypot(p.x-cam.x,p.y-cam.y);
 if(dist>(roadDust?340:560-fxLevel*130)||roadDust&&fxLevel>0)return;
 const arenaId=scene?.arena||'mall',look=WAKE_LOOK[arenaId]||WAKE_LOOK.mall,sunny=scene?sunUp(scene):false;
 const wet=m.surface==='wet',dust=m.surface==='dirt',grass=m.kind==='grass';
 const wdx=windNow.x*26*windNow.k,wdy=windNow.y*26*windNow.k,cdx=windNow.x*18*windNow.k,cdy=windNow.y*18*windNow.k;
 if(roadDust){
  if(!soft)return;
  const force=limit((speed-135)/210,0,1),tint=look.road[sunny?1:2],count=c.id===viewId?2:1;
  for(const side of [-1,1]){
   const x=p.x-side*p.W*p.sa,y=p.y+side*p.W*p.ca,floor=p.z+side*p.W*p.bank;
   for(let i=0;i<count;i++){
    const phase=(time*2.6+c.id*.21+side*.17+i/count+1)%1;
    const r=7+15*phase,trail=phase*.20,spread=side*(1+phase*(7+force*6));
    const alpha=look.road[0]*Math.min(1,phase*6)*(1-phase*phase)*(.25+force*.75);
    gpu.puff(SMOKE,8+phase*24,x-c.vx*trail-p.sa*spread+phase*wdx,y-c.vy*trail+p.ca*spread+phase*wdy,floor+r*.42,r,side*(i+phase*.6),
     tint[0],tint[1],tint[2],alpha,0,floor);
   }
  }
  return;
 }
 const force=limit((speed-60)/220,0,1),pal=grass?GRASS_WAKE:look.dirt;
 const tint=dust?pal[sunny?0:1]:wet?look.wet:look.slide[sunny?0:1];
 const chipA=wet?'#c7eaff':pal[2],chipB=wet?'#c7eaff':pal[3];
 const n=(wet?7:dust?5:0)-fxLevel*2;
 for(const side of [-1,1]){
  const x=p.x-side*p.W*p.sa,y=p.y+side*p.W*p.ca,floor=p.z+side*p.W*p.bank;
  if(soft&&(sliding||dust||wet&&force>.2)){
   const count=c.id===viewId?4-fxLevel:dist<290?2:1;
   for(let i=0;i<count;i++){
    const phase=(time*(dust?3:4)+c.id*.21+side*.17+i/count+1)%1;
    const r=(dust?10:8)+(dust?22:14)*phase,trail=phase*(dust?.22:.16);
    const spread=side*(1+phase*(9+force*8));
    const alpha=(dust?.74:sliding?.62:.34)*Math.min(1,phase*8)*(1-phase*phase)*(.24+force*.76);
    gpu.puff(SMOKE,8+phase*28,x-c.vx*trail-p.sa*spread+phase*wdx,y-c.vy*trail+p.ca*spread+phase*wdy,floor+r*(wet&&!sliding?.36:.5),r,side*(i+phase*.6),
     tint[0],tint[1],tint[2],alpha,0,floor);
   }
  }
  for(let i=0;i<n&&force>0;i++){
   const t=(time*(wet?6:4)+i/n+c.id*.37+side*.13+1)%1,spread=side*t*(6+(i*9%17));
   const trail=t*(wet?.14:.21),u=x-c.vx*trail-p.sa*spread+t*cdx,v=y-c.vy*trail+p.ca*spread+t*cdy;
   const z=floor+1+(24+(i*17%39))*force*t*(1-t),r=wet?.32:.84,len=wet?.021:.008;
   const pts=[[u-R[0]*r,v-R[1]*r,z],[u+R[0]*r,v+R[1]*r,z+.25],[u+c.vx*len,v+c.vy*len,z+(t-.48)*3]];
   face(pts,i%2?chipA:chipB,1,false,(wet?.74:.91)*(1-t)*force);
  }
 }
}
// How far a wheel can rise before it would come out through the bodywork.
const WHEEL_RISE=3.4;
function roadMotion(s,reduce,calm){
 let marks=skidMap.get(s);
 if(!marks||marks.length&&s.time<marks.at(-1).t){marks=[];skidMap.set(s,marks);}
 while(marks.length&&s.time-marks[0].t>8)marks.shift();
 for(const c of s.cars){
  const ca=Math.cos(c.a),sa=Math.sin(c.a),v=c.vx*ca+c.vy*sa,slide=c.vy*ca-c.vx*sa,z=(c.z||0)-(c.roadZ||0);
  let m=chassis.get(c);
  if(!m||s.time-m.time>.16||s.time<m.time||!m.alive&&c.hp>0||Math.hypot(c.x-m.x,c.y-m.y)>110){
   m={time:s.time,stage:damageStage(c.hp/c.maxHp),travel:v,heading:c.a,steer:0,spin:0,pitch:0,lean:0,z,bob:0,heave:0,heaveV:0,land:-1,axle:null,brakes:false,
    alive:c.hp>0,x:c.x,y:c.y,vx:c.vx,vy:c.vy,bank:crossSlope(s,c,ca,sa),kickX:0,kickY:0,dirt:0,descent:0,compression:0,wheelZ:[0,0,0,0],wheelV:[0,0,0,0]};
   chassis.set(c,m);continue;
  }
  const dt=s.time-m.time;
  if(!dt)continue;
  // Four independent damped springs follow the actual terrain height. A
  // high kerb or the edge of a ramp now moves one wheel before the chassis.
  const carInfo=root.LCRCars?.[c.type],radii=[19,24,22,16,24,26,19,22,21,23,25],widths=[13,16,15,14,15,18,15,15,16,16,20];
  const carLength=Math.max(18,Math.max(Math.abs(carInfo?.lo?.[0]||0),Math.abs(carInfo?.hi?.[0]||0))||radii[c.type]||19),carWidth=Math.max(10,Math.max(Math.abs(carInfo?.lo?.[1]||0),Math.abs(carInfo?.hi?.[1]||0))||widths[c.type]||13);
  const xs=carInfo?.axles?[carInfo.axles[0],carInfo.axles[0],carInfo.axles[1],carInfo.axles[1]]:[-carLength*.62,-carLength*.62,carLength*.59,carLength*.59];
  const track=carInfo?.axles?.[2]||carWidth,ys=[track,-track,track,-track],wheelStep=Math.min(dt,.05),wheelSteps=Math.max(1,Math.ceil(wheelStep/(1/120))),wheelDt=wheelStep/wheelSteps;
  m.wheelZ??=[0,0,0,0];m.wheelV??=[0,0,0,0];
  const bridge=c.deck>=0?s.bridges?.[c.deck]:null,side=crossSlope(s,c,ca,sa);
  // On the ground a wheel is measured from the slope, in the air from the body.
  // Carry it over when that changes, so that it stays where it was.
  const standing=!(c.flight>0)&&z<1,turned=m.stance&&m.standing!==standing,was=m.stance||[0,0,0];
  const slope=[10*Math.hypot(1,c.grade||0)*Math.hypot(1,side)-10,Math.atan(side),Math.atan(c.grade||0)];
  if(turned){
   const from=[was[0]+m.bob+m.heave,was[1]+m.lean,was[2]+m.pitch],to=standing?slope:m.slope;
   for(let wi=0;wi<4;wi++)m.wheelZ[wi]=limit(m.wheelZ[wi]+(standing?1:-1)*(from[0]-to[0]+ys[wi]*(from[1]-to[1])+xs[wi]*(from[2]-to[2])),-7,WHEEL_RISE);
  }
  m.slope=slope;
  for(let wi=0;wi<4;wi++){
   const wx=c.x+xs[wi]*ca-ys[wi]*sa,wy=c.y+xs[wi]*sa+ys[wi]*ca;
   let target=z>1?-2.8:0;
   if(s.full&&Math.abs(z)<1&&root.LCRArenas?.terrainAt){
    const floor=bridge&&root.LCRArenas.elevation?root.LCRArenas.elevation(bridge,bridge.vertical?wy-bridge.y:wx-bridge.x):root.LCRArenas.terrainAt(s,wx,wy).z;
    // A wheel entering the verge climbs the curb before its partner.
    // Use the painted road edge, leaving bridges and elevated decks alone.
    const edge=!bridge&&!floor&&s.roads?.length&&root.LCRDynamics&&
     root.LCRDynamics.surface(s,wx,wy)==='grass'?2.4:0;
    // The axles already lie along the slope. A spring only takes up what
    // the ground does beyond that.
    target=limit(floor-(c.roadZ||0)-xs[wi]*(c.grade||0)-ys[wi]*side+edge,-7,WHEEL_RISE);
    if(m.z>1)m.wheelV[wi]+=Math.min(62,26+m.z*3)*(1+(xs[wi]>0?-1:1)*(c.airPitch||0));
   }
   for(let k=0;k<wheelSteps;k++){
    m.wheelV[wi]+=((target-m.wheelZ[wi])*210-m.wheelV[wi]*24)*wheelDt;
    m.wheelZ[wi]=limit(m.wheelZ[wi]+m.wheelV[wi]*wheelDt,-7,WHEEL_RISE);
   }
  }
  // The body rests on all four: height, roll and pitch of the plane through
  // them. A single wheel then only moves by the twist that is left over.
  const [ra,rb,fa,fb]=m.wheelZ,nose=(fa+fb-ra-rb)/(2*Math.max(12,xs[2]-xs[0]));
  const goal=standing?[slope[0]+(ra+rb+fa+fb)/4-(xs[0]+xs[2])/2*nose,slope[1]+(ra+fa-rb-fb)/(4*track),slope[2]+nose]:[0,0,limit(c.airPitch||0,-.42,.42)];
  // Leaving the ground it levels out, and landing it settles, but never at once.
  const fade=Math.exp(-dt*(standing?15:7));
  m.slip=turned?goal.map((v,i)=>was[i]-v):(m.slip||[0,0,0]).map(v=>v*fade);
  m.stance=goal.map((v,i)=>v+m.slip[i]);m.standing=standing;
  const stage=damageStage(c.hp/c.maxHp);
  if(stage<2||calm)m.panel=null;
  else if(m.stage<2&&!BOSS_KITS[c.bossKind]){
   // Release a door once, carrying the velocity of its hinge at impact.
   const side=c.doorSide||-1,forward=[0,7,9,0,5,7,9,1,1,2,0][c.type];
   m.panel={at:s.time,x:c.x+ca*forward-sa*side*18,y:c.y+sa*forward+ca*side*18,
    z:c.z||0,floor:c.roadZ||0,vx:c.vx*.82-sa*side*96,vy:c.vy*.82+ca*side*96,a:c.a,side};
  }
  m.stage=stage;
  const acceleration=limit((v-m.travel)/dt,-900,900),k=1-Math.exp(-12*dt);
  m.brakes=!z&&v>30&&acceleration<-255;
  // Retain the last downstroke. A hard landing can end just a fraction
  // of an inch above the road on the frame before the wheels touch.
  if(m.z>0&&z<=0){
   m.land=s.time;m.compression=limit(Math.max(m.descent,m.z/dt)/260,.13,1);
   m.heaveV=Math.min(m.heaveV,-(14+67*m.compression));
  }
  m.descent=z>0?Math.max(0,(m.z-z)/dt):0;
  const settle=s.time-m.land;
  m.bob=reduce||calm||settle>.44?0:-2.1*m.compression*Math.cos(settle*20)*Math.exp(-settle*8);
  // Inertia briefly shifts the body against a hit. Wheel contact and the
  // collision hull stay on the original path.
  const fraction=Math.max(1/4,Math.min(1,60*dt));
  const dx=(c.vx-m.vx)/fraction,dy=(c.vy-m.vy)/fraction;
  if(!reduce&&!calm&&!z&&(c.hit>0||c.ram>0)&&Math.hypot(dx,dy)>34&&s.time-(m.impact??-1)>.025){
   m.impact=s.time;m.long=limit(-(dx*ca+dy*sa)*.016,-3,3);m.side=limit((dx*sa-dy*ca)*.016,-2.5,2.5);
  }
  const age=s.time-(m.impact??-1);
  const recoil=reduce||calm||age>.35?0:Math.cos(age*19)*Math.exp(-age*10);
  m.kickX=recoil?(m.long||0)*recoil:0;m.kickY=recoil?(m.side||0)*recoil:0;
  m.x=c.x;m.y=c.y;m.vx=c.vx;m.vy=c.vy;m.alive=c.hp>0;
  const lift=z?limit((z-m.z)/dt*.00077,-.16,.19):limit(acceleration*.000104,-.089,.056);
  const turn=dt>0?Math.atan2(Math.sin(c.a-m.heading),Math.cos(c.a-m.heading))/dt:0;m.heading=c.a;
  m.steer=ease(m.steer,limit(turn*.16,-.44,.44)*(v<0?-1:1),k);
  // Four springs share a damped chassis. Acceleration and cornering load the
  // body continuously; a landing gives the springs a short, bounded kick.
  // Substeps keep the response stable when a frame arrives late.
  const heaveTarget=reduce||calm?0:limit(-Math.abs(acceleration)*.00072,-.8,0);
  if(reduce||calm){m.heave=0;m.heaveV=0;}
  const springDt=Math.min(dt,.05),steps=Math.max(1,Math.ceil(springDt/(1/120))),h=springDt/steps;
  for(let i=0;i<steps;i++){
   m.heaveV+=((heaveTarget-m.heave)*190-m.heaveV*22)*h;
   m.heave=limit(m.heave+m.heaveV*h,-4.4,1.2);
   m.heaveV=limit(m.heaveV,-82,48);
  }
  const pitchTarget=limit(lift+acceleration*.000052,-.19,.19);
  const lateral=slide*.00048+v*turn*.00016;
  const rollTarget=limit(lateral,-.135,.135);
  m.pitch=reduce||calm?0:ease(m.pitch,pitchTarget,k);
  m.lean=reduce||calm?0:ease(m.lean,rollTarget,k);
  if(c.hp)m.spin=(m.spin-v*dt/8)%TAU;
  m.travel=v;m.time=s.time;m.z=z;
  if(soft&&(stage||c.burning>0)){
   m.past??=[];
   if(!m.past.length||s.time-m.past.at(-1).t>.05)m.past.push({t:s.time,x:c.x,y:c.y});
   if(m.past.length>44)m.past.shift();
  }else m.past=null;
  const leaking=c.metal?.hood>.42&&c.hp/c.maxHp<.35&&Math.hypot(c.vx,c.vy)>42;
  m.oilTrail??=[];m.oilAt??=-1;
  if(leaking&&s.time-m.oilAt>.075){
   m.oilAt=s.time;m.oilTrail.push({x:c.x-ca*(carLength*.64),y:c.y-sa*(carLength*.64),z:c.roadZ||0,t:s.time});
   while(m.oilTrail.length&&s.time-m.oilTrail[0].t>7)m.oilTrail.shift();
   if(m.oilTrail.length>96)m.oilTrail.splice(0,m.oilTrail.length-96);
  }
  m.bank=crossSlope(s,c,ca,sa);
  tireContact(s,c,m,dt,ca,sa,v,slide,marks);
 }
 if(marks.length>128)marks.splice(0,marks.length-128);
}
function drawOilTrails(s,time){
 if(!s.cars)return;
 for(const c of s.cars){
  const marks=chassis.get(c)?.oilTrail;if(!marks||marks.length<2)continue;
  for(let i=1;i<marks.length;i++){
   const a=marks[i-1],b=marks[i],age=time-b.t;if(age<0||age>7||!visible((a.x+b.x)*.5,(a.y+b.y)*.5,24))continue;
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<1||len>80||b.t-a.t>.25)continue;
   const nx=-dy/len*3,ny=dx/len*3,z=Math.max(0,(a.z+b.z)*.5)+.31,fade=(1-age/7)*.65;
   face([[a.x-nx,a.y-ny,z],[a.x+nx,a.y+ny,z],[b.x+nx,b.y+ny,z],[b.x-nx,b.y-ny,z]],'#11131a',.82,true,fade,-1);
   if(soft&&age<1.8)face([[a.x-nx*.38,a.y-ny*.38,z+.12],[a.x+nx*.38,a.y+ny*.38,z+.12],[b.x+nx*.38,b.y+ny*.38,z+.12],[b.x-nx*.38,b.y-ny*.38,z+.12]],'#58626d',.7,true,fade*.22,-1);
  }
 }
}
// Supply shapes carry the same meaning on the road and on the radar.
// Their faces turn toward the driver so they never disappear edge-on.
// The amber landing circle remains readable under the descending crate.
// The parachute and its lines disappear on touchdown, revealing the weapon.
function cargoBeacon(q,s,reduce){
 const {x,y}=q,bz=q.z||0,left=Math.max(0,q.ready-s.time),gold='#ffbc42';
 const tick=reduce?0:s.time*2;
 const pt=(i,r,z)=>[x+Math.cos(i*TAU/12)*r,y+Math.sin(i*TAU/12)*r,bz+z];
 lay(x,y,bz,()=>{for(let i=0;i<12;i++){
  const j=i+tick*.33;
  face([pt(j,34,.55),pt(j+.8,34,.55),pt(j+.8,39,.55),pt(j,39,.55)],i%3?'#ffad27':'#fff2b9',1,true,.93,0,true);
 }});
 gpu?.halo([x,y,bz+3],68,gold,.68);
 if(left){
  const z=reduce?47:6+left*40;
  if(!gpu?.item?.('cargo',x,y,bz+z,cam.a-Math.PI/2+.14*Math.sin(tick),1,null,gold)){
   box(x-17,y-17,34,34,bz+z,26,'#573b30');
   for(const d of [-1,1]){
    box(x+d*10-2,y-18,4,36,bz+z-1,28,gold);
    box(x-18,y+d*10-2,36,4,bz+z-1,28,gold);
   }
  }
  for(let i=0;i<12;i++){
   const edge=pt(i,59,z+93),tip=pt(i,17,z+121);
   face([edge,pt(i+1,59,z+93),pt(i+1,17,z+121),tip],i%2?'#ef5832':'#fff0ba',1);
   if(!(i%2))face([edge,pt(i+.065,59,z+93),pt(i+.2,17,z+23),pt(i,17,z+23)],'#ffedd1',1);
  }
  face(Array.from({length:12},(_,i)=>pt(i,17,z+121)),gold);
  sign('DROP  /  '+Math.ceil(left)+'s',x,y,bz+z+40,gold,1,s.props,1050);
 }else{
  for(let i=0;i<4;i++){
   const j=i*3+tick*.33;
   face([pt(j,36,1),pt(j+.35,36,1),pt(j+.26,36,76),pt(j+.09,36,76)],gold,1,false,.36,0,true);
  }
 }
}
// A refill changes the lit segment count, not the pad's geometry. Salvage
// can move, so throw away its cached ring whenever it changes position.
const supplyPads=new WeakMap();
function supplyStand(q,s,reduce){
 const {time,props}=s;
 const {x,y,kind}=q,active=q.ready<=time,rise=q.z||0;
 if(q.cargo&&q.ready!==Infinity)cargoBeacon(q,s,reduce);
 if(!active&&!q.permanent)return;
 const pos=view([x,y,18+rise]);
 // Stays until it has slid off the picture. Only its glow eases off near the lens.
 const near=Math.max(0,Math.min(1,(pos[2]-30)/80));
 if(pos[2]<14||pos[2]>(s.full?horizon:990)||Math.abs(pos[0])>pos[2]*w/(2*f)+80)return;
 const item=root.Wreck?.supplies[kind],color=item?.color||(kind==='repair'?'#63ffc1':'#ffd16a');
 const t=reduce?0:time,phase=t*3.8+x;
 const point=(i,r,z)=>[x+Math.cos(i*TAU/12)*r,y+Math.sin(i*TAU/12)*r,z+rise];
 const land=rolls(x,y,rise);
 let pad=supplyPads.get(q);
 if(!pad||pad.land!==land||pad.x!==x||pad.y!==y||pad.z!==rise){
  // A refill animates the twelve lights, never the shape of the road.
  const plate=Object.freeze(Array.from({length:12},(_,i)=>point(i,21,.33)));
  pad={x,y,z:rise,land,plate:cutToLand(plate,land,rise),rim:[]};
  for(let i=0;i<12;i++){
   const strip=[point(i,18,.47),point(i+.83,18,.47),point(i+.83,22,.47),point(i,22,.47)];
   pad.rim.push(cutToLand(strip,land,rise));
  }
  supplyPads.set(q,pad);
 }
 for(const part of pad.plate)face(part,'#091627',1,!rise,.74);
 const count=active?12:Math.max(0,Math.floor(12*(1-(q.ready-time)/(root.Wreck?.refillTime(s,kind)||19))));
 for(let i=0;i<12;i++){
  const lit=i<count;
  for(const part of pad.rim[i])face(part,lit?color:'#53626b',1,!rise,lit?1:.56,0,true);
 }
 if(!active){
  if(q.ready-time<=5)sign(Math.ceil(q.ready-time)+'s',x,y,8+rise,'#b7d5de',.64,props,255);
  return;
 }
 // The pad stays on the road when the car passes. Clear the floating
 // object and its label from the sightline between the lens and the roof.
 const ahead=(x-cam.driverX)*F[0]+(y-cam.driverY)*F[1];
 if(!cam.replay&&ahead<0&&Math.abs(pos[0])<36&&Math.abs(rise-cam.lift)<38)return;
 const turn=.30*Math.sin(t*1.9+x),u=Math.cos(turn),v=Math.sin(turn);
 const base=17+rise+(reduce?0:Math.sin(phase)*2.3);
 function tr(a,b,z){
  return [x+R[0]*(a*u-z*v)+F[0]*(z*u+a*v),y+R[1]*(a*u-z*v)+F[1]*(z*u+a*v),base+b];
 }
 function emblem(shape,tint,layer=0,thickness=0){
  const pts=shape.map(([a,b])=>tr(a,b,-layer));
  // The colored face stays legible to the fog line. Omit the bevel once
  // its sideways projection is less than a pixel.
  if(thickness&&pos[2]<Math.max(680,thickness*Math.abs(v)*f))for(let i=0;i<shape.length;i++){
   const j=(i+1)%shape.length;
   face([pts[i],pts[j],tr(...shape[j],thickness),tr(...shape[i],thickness)],tint,.48);
  }
  face(pts,tint,1,false,1,-1-layer,true);
 }
 const packed=pos[2]<680&&gpu?.item?.(kind,x,y,base,cam.a-Math.PI/2+turn);
 if(near){
  gpu?.halo([x,y,11+rise],34,color,(packed?.26:.44)*near);
  gpu?.halo([x,y,1+rise],38,color,.45*near);
 }
 if(packed){
  // Four short trails rise from the powered rim. Stop them in reduced motion.
  if(!reduce&&pos[2]<390)for(let i=0;i<4;i++){
   const life=(t*.71+i*.27+(x+20000)*.01)%1,a=i*3+t*.88;
   const p=point(a,17,2+life*24),b=point(a-.14,17,p[2]-rise-3);
   const side=(p,r)=>[p[0]+R[0]*r,p[1]+R[1]*r,p[2]];
   additiveFace([side(b,-.14),side(b,.14),side(p,.56),side(p,-.56)],color,Math.sin(life*Math.PI)*.8);
  }
 }else if(kind==='repair'){
  emblem([[-11,4],[-4,4],[-4,11],[4,11],[4,4],[11,4],[11,-4],[4,-4],[4,-11],[-4,-11],[-4,-4],[-11,-4]],color,0,4);
  emblem([[-9,1],[9,1],[9,-1],[-9,-1]],'#eaffef',.5);
  emblem([[-1,9],[1,9],[1,-9],[-1,-9]],'#eaffef',.5);
 }else if(kind==='seeker'){
  emblem([[-4,-1],[-4,6],[0,14],[4,6],[4,-1],[9,-6],[9,-11],[3,-8],[-3,-8],[-9,-11],[-9,-6]],color,0,4);
  emblem([[-2,5],[0,10],[2,5],[2,-2],[-2,-2]],'#ffefcd',.4);
  emblem([[-2,-9],[0,-14],[2,-9]],'#ffce79',.3);
 }else if(kind==='scatter'){
  for(const d of [-1,0,1]){
   const a=d*.49,b=d*5;
   const at=pts=>pts.map(([r,h])=>[b+r*Math.cos(a)+h*Math.sin(a),h*Math.cos(a)-r*Math.sin(a)]);
   emblem(at([[-2,-8],[-2,6],[0,11],[2,6],[2,-8]]),color,0,3);
   emblem(at([[-2,3],[0,9],[2,3]]),'#e7f8ff',.35);
  }
  emblem([[-7,-6],[7,-6],[6,-10],[-6,-10]],'#e6f7ff',.5);
 }else if(kind==='boost'){
  for(const z of [-6,4])emblem([[-11,z-4],[-11,z+1],[0,z+7],[11,z+1],[11,z-4],[0,z+2]],color,0,3);
 }else if(kind==='napalm'){
  emblem([[-8,-10],[8,-10],[10,2],[4,13],[0,15],[-5,11],[-10,2]],color,0,4);
  emblem([[-4,-6],[4,-6],[5,2],[0,9],[-5,2]],'#ffe168',.55);
  emblem([[-1.5,-4],[1.5,-4],[1.5,3],[-1.5,3]],'#fffbe0',.85);
 }else if(kind==='mortar'){
  emblem([[-5,-12],[5,-12],[8,-4],[6,6],[0,13],[-6,6],[-8,-4]],color,0,4);
  emblem([[-9,-10],[-4,-6],[-4,-11]],'#95a636',.35);
  emblem([[9,-10],[4,-6],[4,-11]],'#95a636',.35);
  emblem([[-4,-2],[4,-2],[3,4],[0,9],[-3,4]],'#ffffff',.65);
 }else if(kind==='rail'){
  emblem([[4,13],[-6,1],[-1,1],[-4,-13],[6,-1],[1,-1]],color,0,4);
  emblem([[2,9],[-3,1],[0,1],[-2,-9],[3,-1],[0,-1]],'#f0ffff',.6);
 }else if(kind==='overdrive'){
  const star=Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*TAU/10,rr=i%2?5.5:13;return [Math.cos(a)*rr,Math.sin(a)*rr];});
  emblem(star,color,0,4);
  emblem(star.map(([u,v])=>[u*.55,v*.55]),'#fffbe0',.7);
 }else if(kind==='cloak'){
  emblem([[0,14],[11,0],[0,-14],[-11,0]],color,0,4);
  emblem([[0,8],[6,0],[0,-8],[-6,0]],'#efe3ff',.65);
 }else if(kind==='juggernaut'){
  emblem([[0,14],[12,7],[12,-5],[0,-14],[-12,-5],[-12,7]],color,0,4);
  emblem([[0,8],[6,4],[6,-2],[0,-8],[-6,-2],[-6,4]],'#ffe7b8',.65);
 }else if(kind==='remote'){
  emblem([[-8,-10],[8,-10],[10,4],[6,10],[-6,10],[-10,4]],color,0,4);
  emblem([[-4,10],[4,10],[4,14],[-4,14]],'#ffdf70',.4);
  emblem([[-3,-2],[3,-2],[3,4],[-3,4]],'#fff5f8',.75);
 }else{
  emblem([[0,-13],[13,0],[0,13],[-13,0]],color,0,4);
  emblem([[0,-10],[10,0],[0,10],[-10,0]],'#562c1e',.25);
  emblem([[-6,-1],[1,-4],[0,1],[3,2],[3,0],[7,5],[0,6],[1,4],[-4,3],[-2,0]],'#fff5ae',.55);
 }
 const name=kind==='repair'?'+ ARMOR':kind==='boost'?'» BOOST':kind==='weapon'?'◇ RICOCHET':item?.label.toUpperCase();
 const label=q.cargo?'DROP  /  '+name:q.salvage?name+'  +'+q.amount:name;
 sign(label,x,y,(packed?40:36)+rise,q.cargo?'#ffcf64':color,.7,props,q.cargo?870:465,undefined,36,true);
}
// The pickup is a hand control. The charge it deploys is a separate object.
function deployedDevice(m,kind,s,still,lot){
 const {x,y,z=0}=m;
 if(!visible(x,y,80))return;
 const decoy=kind==='decoy',mine=kind==='mine',near=Math.hypot(cam.x-x,cam.y-y)<565;
 const color=decoy?'#d888ff':mine?'#ff522a':'#ff347a';
 const pulse=still?.54:.5+.5*Math.sin(s.time*(mine?10:7)+x);
 const packed=near&&gpu?.item?.(kind,x,y,z,-Math.PI/2);
 if(packed)gpu.shade?.(x,y,z,0,14,13,.7);
 else if(decoy)box(x-6,y-6,12,12,z,10,'#c86dea');
 else{
  const r=mine?7:8;
  box(x-r,y-r,r*2,r*2,z,mine?4:6,mine?'#2b2d38':'#2f2738');
  box(x-3,y-3,6,6,z+(mine?4:6),mine?2.5:3,pulse>.5?color:mine?'#ff9d3b':'#ffdf70');
 }
 if(decoy){
  if(lot){
   for(const [u,v] of UNIT[8])ground(x+25*u-4,y+25*v-4,8,8,z+.3,'#ed8aff',1.25,true,.94);
   sign('DECOY',x,y,z+23,'#ef9bff',.75,s.props);
  }
  return;
 }
 const top=z+(mine?7.25:9.25);
 gpu?.halo([x,y,top],mine?18:22,color,.36+.35*pulse,true);
 if(packed){
  const r=1.3+pulse;
  face(UNIT[10].map(([u,v])=>[x+u*r,y+v*r,top]),pulse>.68?'#ffeadc':color,1.16,false,.88,-1,true);
 }
 if(mine){
  lay(x,y,z,()=>{for(const [u,v] of UNIT[8])ground(x+20*u-2,y+20*v-2,4,4,z+.3,'#ff5c44',1,true,.55+.3*pulse);});
 }else{
  lay(x,y,z,()=>additiveFace(UNIT[36].map(([u,v])=>[x+u*32,y+v*32,z+.45]),'#ff4d79',.22+.12*pulse));
  if(m.owner===viewId){
   sign(m.radius?'WIDE LOAD':'C4 ARMED',x,y,z+22,'#ff7aa0',.64,s.props,480,undefined,36,true);
   const vc=s.cars?.[viewId]??s.cars?.at(0);
   if(vc&&triggerGun(vc)==='remote'&&!cam.replay){
    const {blastR,selfR}=root.Wreck.supplies.remote,r=m.radius??blastR;
    const dot=(i,d)=>[x+Math.cos(i*TAU/24)*d,y+Math.sin(i*TAU/24)*d,z+.8];
    const danger=root.Wreck.remoteDanger(s,vc);
    lay(x,y,z,()=>{
     for(let i=0;i<24;i++)additiveFace([dot(i,r-3),dot(i+.52,r-3),dot(i+.52,r),dot(i,r)],color,.5);
     for(let i=0;i<24;i+=2)additiveFace([dot(i,selfR-3),dot(i+2,selfR-3),dot(i+2,selfR),dot(i,selfR)],danger?'#ff9147':color,danger?.92:.42);
    });
   }
  }
 }
}
function jumpLane(pad,time,props){
 const {x,y,dir}=pad,pz=pad.z||0;
 const v=(a,b,z=.18)=>[x+a*dir,y+b,pz+z];
 face([v(-78,-42),v(0,-42),v(0,42),v(-78,42)],'#153444',1,true,.89);
 for(const side of [-1,1]){
  for(let i=0;i<6;i++){
   const a=-78+i*13;
   face([v(a,side*35,.26),v(a+9,side*35,.26),v(a+12,side*41,.26),v(a+3,side*41,.26)],'#62deff',1,true,1,0,true);
  }
  gpu?.halo(v(-3,side*38,3),18,'#25e5ff',.73);
 }
 for(let i=0;i<3;i++){
  const a=-73+i*23,flash=Math.floor(time*6)%3===i;
  for(const d of [-1,1])face([v(a,29*d,.3),v(a+9,29*d,.3),v(a+22,0,.3),v(a+13,0,.3)],flash?'#eaffff':'#43d7ff',1,true,1,0,true);
 }
 if((x-cam.x)*dir>0&&dir*F[0]>.42)sign('JUMP  »',x,y,pz+14,'#76ecff',.86,props,490);
}
// The band of light around a car while a timed power runs: bright at the foot
// and fading upward. Waves of brightness travel round it as it turns.
function powerBand(tr,a,b,z,h,color,alpha,turn=0,waves=0){
 const u=UNIT[36],c=Math.cos(turn),d=Math.sin(turn);
 const ring=t=>u.map(([x,y])=>tr((x*c-y*d)*a,(x*d+y*c)*b,z+t));
 const low=ring(0),mid=ring(h*.7),high=ring(h*2.4);
 for(let i=0;i<36;i++){
  const j=(i+1)%36,k=waves?.5+.5*Math.cos(i*waves*TAU/36):1;
  if(k<.03)continue;
  additiveFace([low[i],low[j],mid[j],mid[i]],color,alpha*k);
  additiveFace([mid[i],mid[j],high[j],high[i]],color,alpha*k*.3);
 }
}
// Join the six-sided cells at their shared edges. A light sweeps the
// outside of the field, leaving the car visible through the middle.
function shieldCells(tr,L,W,t,strength){
 const count=16,sweep=t*1.75;
 function at(i,z){
  const a=i*TAU/count,bow=1-(z>17?.32:.105)*((z-17)/17)**2;
  return tr(Math.cos(a)*(L+10)*bow,Math.sin(a)*(W+10)*bow,z);
 }
 for(let i=0;i<count;i++){
  const x=i*TAU/count,blue=.5+.5*Math.cos(x*2-sweep),lit=strength*(.12+.52*blue**4);
  for(let row=0;row<2;row++){
   const u=i+row*.5,z=10+row*13;
   const p=at(u-.5,z-4),q=at(u-.5,z+4),a=at(u,z+9),b=at(u+.5,z+4);
   additiveFace([p,q,at(u-.470,z+4),at(u-.470,z-4)],'#5cdcf8',lit);
   const inner=at(u,z+8.53);
   additiveFace([q,a,inner,at(u-.5,z+3.53)],'#7aefff',lit*.88);
   additiveFace([a,b,at(u+.5,z+3.53),inner],'#7aefff',lit*.88);
   const foot=at(u,z-9);
   if(!row){
    const inside=at(u,z-8.53);
    additiveFace([p,foot,inside,at(u-.5,z-3.53)],'#59eaff',lit*.61);
    additiveFace([foot,at(u+.5,z-4),at(u+.5,z-3.53),inside],'#59eaff',lit*.61);
   }
   if(blue>.52)additiveFace([p,q,a,b,at(u+.5,z-4),foot],'#53c7ff',lit*.070);
  }
 }
}
// The silhouettes match the pickups. Everything moves in chassis space,
// so a passing car shows its current weapon even without a nameplate.
function weaponPods(c,time,quiet,near,W,tr,b){
 const firing=c.visualFire>time&&!c.visualRear;
 const gun=firing&&(c.visualGun==='breaker'||root.Wreck?.supplies?.[c.visualGun])?c.visualGun:triggerGun(c);
 if(!root.Wreck||gun==='standard')return;
 const tint=gun==='breaker'?'#62f8ff':root.Wreck.supplies[gun].color;
 const shot=quiet||c.visualRear||!c.visualFire||c.visualGun&&c.visualGun!==gun?0:limit((c.visualFire-time+.095)/.16,0,1);
 const recoil=3.8*shot*shot,armed=gun==='remote'&&c.armedRemote;
 const supply=root.Wreck?.supplies[gun];
 const rounds=gun==='breaker'?1:limit((c[supply.field]||0)/supply.cap,0,1);
 const close=c.id===viewId||Math.hypot(c.x-cam.x,c.y-cam.y)<380;
 const z=[19,22,28,21,23,26,20,19,19,20,29][c.type]||19,x=-9-recoil;
 for(const side of [-1,1]){
  const y=side*(W+2.85);
  if(!near){b(x,y-3,23,6,z-2,5,tint);continue;}
  // Dark mounting shoe and a weathered metal rail below the barrel.
  b(-10,side*W-5.25,17,10.5,z-4.8,3.6,'#393542');
  for(const u of [-9,3])b(u,side*(W-1)-5.4,3.5,10.8,z-3.6,2.3,'#968d81');
  b(-10,y-3.35,20,6.7,z-2.9,1.45,'#847c76');
  const at=(u,v,h)=>tr(x+u,y+v,z+h);
  function end(u,v,h,r,col,lit=false,n=10){
   face(UNIT[n].map(([a,q])=>at(u,v+a*r,h+q*r)),col,1,false,1,-2,lit);
  }
  // A turned part: [distance along the barrel, radius] from back to front.
  function turned(cuts,v,h,col,n=10,lit=false){
   const u=UNIT[n];
   for(let i=1;i<cuts.length;i++){
    const [a,r]=cuts[i-1],[d,q]=cuts[i],slope=limit((r-q)/Math.max(.4,d-a),-1,1)*.10;
    for(let k=0;k<n;k++){
     const m=(k+1)%n,up=(u[k][1]+u[m][1])*.5;
     face([at(a,v+u[k][0]*r,h+u[k][1]*r),at(a,v+u[m][0]*r,h+u[m][1]*r),at(d,v+u[m][0]*q,h+u[m][1]*q),at(d,v+u[k][0]*q,h+u[k][1]*q)],col,lit?1:.84+.32*up+slope,false,1,0,lit);
    }
   }
  }
  // A casing with bevelled edges: [distance, half width, half height, middle].
  const LIT=[.88,1.02,1.16,1.02,.88,.70,.58,.70];
  function casing(cuts,col,v=0,bevel=.34){
   const rings=cuts.map(([u,a,h,mid])=>{
    const k=Math.min(a,h)*bevel*2;
    return [[-a,k-h],[-a,h-k],[k-a,h],[a-k,h],[a,h-k],[a,k-h],[a-k,-h],[k-a,-h]].map(([q,t])=>at(u,v+q,mid+t));
   });
   for(let i=1;i<rings.length;i++)for(let k=0;k<8;k++){
    const m=(k+1)%8;
    face([rings[i-1][k],rings[i-1][m],rings[i][m],rings[i][k]],col,LIT[k]);
   }
   face(rings[0],col,.74);face(rings.at(-1),col,.92);
  }
  if(gun==='remote'){
   // A short square launch cradle with a matching fuchsia charge. The
   // empty cradle stays visible while the remote trigger is armed.
   casing([[-4,3.4,2.4,1],[-2,4.3,3.2,1],[6,4.3,3.2,1],[8,3.6,2.8,1]],'#422942');
   for(const r of [-3.4,3.4])casing([[6,1,2.6,1],[17,1,2.6,1],[19,.6,1.5,1]],'#adb2b9',r);
   casing([[7,3,.8,-.8],[18,3,.8,-.8]],'#222638');
   if(!armed)casing([[8,2.2,1.5,2],[15,2.2,1.5,2],[17,1.7,1,2]],tint);
   end(-4.12,0,1,2.1,'#1c1727');end(-4.3,0,1,1.5,armed?'#fff09b':tint,true);
  }else if(gun==='napalm'){
   // Twin fuel bottles feeding one nozzle, with the pilot flame lit.
   for(const v of [-2.25,2.25]){
    turned([[-4,1.1],[-3.2,2.1],[-2,2.5],[8,2.5],[9.4,2],[10.4,1]],v,1,'#a83a22');
    for(const u of [.2,5.2])turned([[u,2.66],[u+1.3,2.66]],v,1,'#8f8478');
    end(-4.05,v,1,1.1,tint,true);
   }
   casing([[8.6,3.2,2.2,.9],[12,2.6,2,.9],[13.4,1.8,1.6,.9]],'#3b3438');
   turned([[13,1.35],[20,1.35],[20.8,2.1],[24,2.45]],0,.9,'#a59c93');
   end(24.05,0,.9,2.3,'#33201c');end(24.2,0,.9,1.25,'#ffe066',true);
  }else if(gun==='mortar'){
   // A short, wide tube with a heavy collar at each end.
   turned([[-4,3.1],[-3,4.1],[-.4,4.1],[0,3.6],[11.4,3.6],[12,4.2],[16.4,4.2],[17,3.7]],0,2.2,'#59604a');
   turned([[3.4,3.76],[6.4,3.76]],0,2.2,tint,10,true);
   end(17.05,0,2.2,3.5,'#14180f');end(17.2,0,2.2,1.5,tint,true);
   end(-4.05,0,2.2,3,'#2d3126');end(-4.2,0,2.2,1.4,tint,true);
   casing([[-1,1.5,1,6.1],[7.5,1.5,1,6.1]],'#2d3126');
  }else if(gun==='rail'){
   // Two long rails either side of a charged core.
   casing([[-4,2.6,2.2,1],[-2.6,3.9,3.1,1.2],[5.4,3.9,3.1,1.2],[7.6,3,2.4,1.2]],'#2c4157');
   for(const v of [-2.35,2.35])casing([[6,.95,1.7,1.2],[25,.95,1.7,1.2],[28.4,.6,.8,1.6]],'#93a9b8',v,.24);
   turned([[7,.95],[26,.95]],0,1.2,tint,8,true);
   for(const u of [-1.6,1.6,4.8])turned([[u,3.95],[u+.9,3.95]],0,1.2,tint,10,true);
   for(const u of [12,19])casing([[u,3.5,2.3,1.2],[u+1.5,3.5,2.3,1.2]],'#45566a');
   end(-4.1,0,1,1.6,tint,true);
  }else if(gun==='seeker'){
   const rim=UNIT[10],nose=[[18,3.2],[21,2.5],[23.4,1.35],[25,.2]];
   turned([[-3,2.7],[-2,3.2],[17.6,3.2],[18,3.2]],0,1,'#aaa598');
   turned(nose,0,1,tint,rim.length);
   for(const u of [1,13.4])turned([[u,3.3],[u+1,3.3]],0,1,'#5d5a66');
   for(const q of [1,-1]){
    face([at(-4,q*6.4*side,1),at(-1.4,q*3.1*side,1),at(6.6,q*3.1*side,1)],tint,1);
    face([at(-4,0,1+q*6.4),at(-1.4,0,1+q*3.1),at(6.6,0,1+q*3.1)],tint,1.12);
   }
   end(-3.05,0,1,2.6,'#382938');end(-3.2,0,1,1.7,tint,true);
  }else if(gun==='scatter'){
   // Three stubby barrels held by a collar.
   casing([[-3,2.6,2.2,1.4],[-1.6,3.9,3.3,1.4],[7.6,3.9,3.3,1.4],[10,3.1,2.7,1.4]],'#353e54');
   casing([[1.4,4.05,3.45,1.4],[4.2,4.05,3.45,1.4]],'#5a80c4');
   // The triple barrel indexes by one chamber after each shot.
   for(let j=0;j<3;j++){
    const a=Math.PI/2+(j+shot)*TAU/3,v=2.1*Math.cos(a),h=1.1+2.1*Math.sin(a);
    turned([[9,1.45],[20.6,1.45],[21.2,1.72],[23,1.72]],v,h,'#7f8696',8);
    end(23.05,v,h,1.2,'#12141f',false,8);
    end(-3.1,v*.7,h*.7+.4,.85,tint,true,8);
   }
   casing([[15,3.6,3.2,1.2],[16.8,3.6,3.2,1.2]],'#3a4152');
  }else if(gun==='breaker'){
   // A splitting wedge: two prongs around glowing coils.
   casing([[-3.4,2.8,2.2,1],[-2,3.9,3,1],[6,3.9,3,1],[8.4,2.9,2.4,1]],'#34323d');
   for(const v of [-2.7,2.7])casing([[4,1.05,2.3,1.6],[19,1.05,2.3,1.6],[26,.5,.8,1.2]],'#8d96a0',v,.26);
   turned([[7,1.3],[22,1.1]],0,1.6,tint,8,true);
   for(const u of [-.4,3.2,11,15])turned([[u,3.35],[u+.6,3.75],[u+1.2,3.35]],0,1.4,tint,10,true);
   end(-3.5,0,1,1.7,tint,true);
  }else{
   // Ricochet: a brass barrel behind a six-sided sight glass.
   casing([[-3,2.6,2.1,1],[-1.6,3.7,2.9,1],[8,3.7,2.9,1],[10.4,2.8,2.3,1]],'#3a3846');
   turned([[9.6,2.1],[18,2.1],[18.8,2.7],[22,2.7]],0,1.1,'#a68450');
   for(const u of [11.6,14,16.4])turned([[u,2.42],[u+.9,2.42]],0,1.1,'#7d6643');
   end(22.05,0,1.1,2,'#191620');end(22.2,0,1.1,1.05,tint,true);
   for(const u of [.2,4.6])face(UNIT[6].map(([a,q])=>at(u+1.7+a*1.7,q*2.2,4.1)),tint,1,false,1,-2,true);
   end(-3.1,0,1,1.7,tint,true);
  }
  if(close){
   // A four-segment magazine gauge on the rear of the fixed mounting rail.
   // The moving weapon slides above it, leaving the gauge visible on recoil.
   const led=(v,h)=>tr(-18.4,y+v,z-3.1+h);
   b(-18.2,y-4.3,9,8.6,z-4.55,2.9,'#262537');
   for(let i=0;i<4;i++){
    const v=-3.65+1.92*i,lit=armed||i<Math.ceil(rounds*4);
    face([led(v,-.6),led(v+1.4,-.6),led(v+1.4,.65),led(v,.65)],lit?armed?'#ffe390':tint:'#545260',1.1,false,1,-1,lit);
   }
   if(shot>.59&&gun!=='remote'){
    const front=gun==='rail'?28:gun==='mortar'?17:gun==='weapon'?22:25;
    const len=(shot-.59)*(gun==='rail'?56:33),r=gun==='mortar'?4:2.7;
    for(const [u,v] of [[r,0],[0,r]]){
     additiveFace([at(front,-u,1-v),at(front+len,0,1),at(front,u,1+v)],tint,.62*shot);
     additiveFace([at(front,-u*.5,1-v*.5),at(front+len*.66,0,1),at(front,u*.5,1+v*.5)],'#fff5d5',.82*shot);
    }
    gpu?.halo(at(front,0,1),19,tint,.84*shot,true);
   }
  }
  gpu?.halo(at(-3.4,0,1),6,armed?'#ffe390':tint,armed&&!quiet?.58+.22*Math.sin(time*7):.34);
  if(!quiet&&c.panels?.jamUntil>time&&close){
   // Short, restrained arcs vent from the actual pod muzzle during a jam.
   for(let i=0;i<2;i++){const t=(time*4.7+i*.5+c.id*.13)%1,u=10+t*4,v=(i?1:-1)*(1.4+t*1.6);
    face([at(u,v,1+t),at(u+1.8,v+.35,2.3+t*2),at(u+.8,v-.3,3.2+t)],i?'#ffd886':'#8beaff',1,false,.8*(1-t),-3.4);
   }
  }
 }
}
// Unit circles shared by the tires, brake discs and hubs on every chassis.
const wheelRings=[];
for(const n of [8,10,12,14,16,20]){
 wheelRings[n]=Array.from({length:n},(_,i)=>{
  const a=(i+.5)*TAU/n;
  return [Math.cos(a),Math.sin(a)];
 });
}
let scene=null;
// Blender-made rigs that ride on a moving car. Lighting is worked out once.
const kits=new Map();
function kit(name){
 if(kits.has(name))return kits.get(name);
 const m=root.LCRMeshes?.[name];let out=null;
 if(m){
  const vs=[],faces=[],colors=m.p.map(code=>({lit:code[0]==='+',color:'#'+code.replace('+','')}));
  for(let i=0;i<m.v.length;i+=3)vs.push([m.v[i]*.05,m.v[i+1]*.05,m.v[i+2]*.05]);
  for(let j=0;j<m.f.length;){
   const n=m.f[j++],{lit,color}=colors[m.f[j++]],ids=m.f.slice(j,j+n);j+=n;
   const [a,b,c]=ids.map(i=>vs[i]),u=b.map((v,i)=>v-a[i]),v=c.map((q,i)=>q-a[i]);
   const N=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.max(.001,Math.hypot(...N));
   faces.push({ids,color,lit,normal:N.map(q=>q/l),at:a,light:lit?1.25:.8+.32*Math.max(-.5,(N[2]*.88-N[0]*.37+N[1]*.31)/l)});
  }
  out={vs,faces};
 }
 kits.set(name,out);return out;
}
// 'eye' is the camera in the rig's own space, so hidden sides can be skipped.
function drawKit(name,tr,eye,dark){
 const m=kit(name);if(!m)return false;
 const pts=m.vs.map(v=>tr(v[0],v[1],v[2]));
 for(const {ids,color,lit,normal:n,at,light} of m.faces){
  if((eye[0]-at[0])*n[0]+(eye[1]-at[1])*n[1]+(eye[2]-at[2])*n[2]<=0)continue;
  face(ids.map(i=>pts[i]),color,lit?light:light*dark,false,1,-2);
 }
 return true;
}
// Boss attacks are painted on the road first: a rim shows the reach and the
// fill grows until the moment it lands.
function bossWarnings(s,time,quiet){
 const disc=(x,y,z,r,from,until,col,hot)=>{
  if(!visible(x,y,r+30))return;
  const t=limit((time-from)/Math.max(.01,until-from),0,1),u=UNIT[36],n=u.length;
  const at=(i,d,h)=>[x+u[i%n][0]*d,y+u[i%n][1]*d,z+h];
  const blink=quiet||t<.6||Math.sin(time*38)>-.2?1:.45;
  lay(x,y,z,()=>{
   additiveFace(u.map((_,i)=>at(i,r*t,.5)),col,.16+.2*t);
   for(let i=0;i<n;i++)additiveFace([at(i,r-5,.62),at(i+1,r-5,.62),at(i+1,r,.62),at(i,r,.62)],hot,.85*blink);
  });
  gpu?.halo([x,y,z+8],r*.7,col,.12+.2*t,true);
 };
 for(const k of s.strikes||[]){
  if(k.at<=time)continue;
  const survey=k.kind==='survey',col=survey?'#ffb22f':'#ff5a1f',hot=survey?'#fff3cf':'#ffc25a';
  disc(k.x,k.y,k.z||0,k.r,k.from,k.at,col,hot);
  if(!visible(k.x,k.y,k.r))continue;
  const z=(k.z||0)+.8,arm=k.r*.62;
  if(survey)for(const a of [TAU/8,-TAU/8]){
   const c=Math.cos(a),q=Math.sin(a),p=(d,e)=>[k.x+c*d-q*e,k.y+q*d+c*e,z];
   lay(k.x,k.y,k.z||0,()=>face([p(-arm,-4),p(arm,-4),p(arm,4),p(-arm,4)],'#fff6dc',1.25,true,.95,-1,true));
  }
  // A beam from above picks out marks that sit behind a kerb or a car.
  const fall=limit(1-(k.at-time)/.42,0,1),w=1.5+7*fall;
  additiveFace([[k.x-R[0]*w,k.y-R[1]*w,z],[k.x+R[0]*w,k.y+R[1]*w,z],[k.x+R[0]*w*.4,k.y+R[1]*w*.4,z+230],[k.x-R[0]*w*.4,k.y-R[1]*w*.4,z+230]],hot,.22+.6*fall);
 }
 for(const c of s.cars)if(c.hp>0&&c.bossAct&&c.bossKind!=='surveyor'){
  const kiln=c.bossKind==='kiln',tide=c.bossKind==='tide';
  disc(c.x,c.y,c.z||0,c.bossAct.r,c.bossAct.from,c.bossAct.until,kiln?'#ff5a1f':tide?'#26f0dd':'#5c7dff',kiln?'#ffd35a':tide?'#b8fff8':'#a9f0ff');
 }
}
const BOSS_KITS={warden:'bossWarden',surveyor:'bossSurveyor',kiln:'bossKiln'};
// Lamps, beacons and fire on the boss vehicles. They quicken when a boss is
// half beaten and burn steadily while an attack is on its way.
const BOSS_LAMPS={warden:{lamps:[[7,-7,43,'#ff3350'],[7,7,43,'#4a8dff']],front:[38,9,17]},
 surveyor:{lamps:[[0,0,45,'#ffb22f']],front:[31,10,15]},
 kiln:{lamps:[[-18,-20,31,'#ff7a1f'],[-18,20,31,'#ff7a1f'],[-16,-8,59,'#ffb24d'],[-16,9,59,'#ffb24d']],front:[29,12,21]}};
function bossGlow(c,time,quiet,tr){
 const kit=BOSS_LAMPS[c.bossKind];
 if(!kit){
  if(c.bossKind==='tide'){
   const beat=quiet?.7:.5+.5*Math.sin(time*(c.enraged?15:7)),hot=c.bossAct?1:beat;
   for(const d of [-1,1])gpu?.halo(tr(-4,d*13,42),c.bossAct?29:16,'#36f5e6',.22+.42*hot,true);
  }
  return;
 }
 const beat=quiet?.7:.5+.5*Math.sin(time*(c.enraged?15:7)),hot=c.bossAct?1:beat,{lamps,front}=kit;
 lamps.forEach(([x,y,z,col],i)=>gpu?.halo(tr(x,y,z),c.bossAct?36:26,col,c.bossKind==='warden'&&i&&!c.bossAct?1.15-beat*.9:.3+.65*hot,true));
 for(const d of [-1,1])gpu?.halo(tr(front[0],d*front[1],front[2]),20,'#fff0c4',.7,true);
 if(c.bossKind==='surveyor'&&c.bossAct&&scene){
  const p=scene.cars[viewId]??scene.cars.at(0),z=14+(p.z||0),[x,y,h]=lamps[0];
  additiveFace([tr(x,-.7,h),tr(x,.7,h),[p.x+R[0]*2,p.y+R[1]*2,z],[p.x-R[0]*2,p.y-R[1]*2,z]],'#ffb22f',.7);
 }
 if(c.bossKind==='kiln'&&!quiet&&(c.enraged||c.bossAct))for(let i=0;i<8;i++){
  const ph=(time*1.9+i/8)%1,[x,y,z]=lamps[2+i%2],r=3.4*(1-ph)+1;
  additiveFace([tr(x-ph*16-r,y,z+ph*26),tr(x-ph*16+r,y,z+ph*26),tr(x-ph*18,y,z+6+ph*32)],i%3?'#ff7a1f':'#ffd35a',.8*(1-ph));
 }
}
// Place the crown in the roof's tilted plane, including on banked roads.
function crownModel(tr,top,t,L,W,player){
 const k=player?.5:.89,x=player?-L*.42:-3,z=top+(player?2:6)+k*Math.sin(2.7*t),turn=t*.74;
 const center=tr(x,0,z),up=tr(x,0,z+1);
 // Rotate vertical onto the local roof normal, then turn about that axis.
 const u=center[1]-up[1],v=up[0]-center[0],w=1+up[2]-center[2],len=Math.hypot(u,v,w);
 const a=(cam.a-Math.PI/2+.54*Math.sin(turn))/2,sa=Math.sin(a)/len,ca=Math.cos(a)/len;
 const q=[u*ca+v*sa,v*ca-u*sa,w*sa,w*ca];
 if(gpu?.item?.('crown',...center,0,k,q)){
  gpu.halo(tr(x,0,z+8*k),29*k,'#ffbd21',.31,true);
 }else brassCrown(tr,x,z,k,turn);
 powerBand(tr,L+12,W+12,2.4,2.2,'#ffb20c',.8,-t*1.8,3);
}
function brassCrown(tr,x,z,k,turn){
 const pt=(i,r,h)=>{const a=turn+i*TAU/12;return tr(x+Math.cos(a)*r*k,Math.sin(a)*r*k,z+h*k);};
 for(let i=0;i<12;i++){
  const j=i+1,glint=.84+.26*Math.cos(turn*2+(i+.5)*TAU/6);
  const a=pt(i,11,0),b=pt(j,11,0),c=pt(j,11.6,5),d=pt(i,11.6,5);
  face([a,b,c,d],'#ee8810',glint);
  face([pt(i,11.5,-1),pt(j,11.5,-1),b,a],'#ffe26c',1.25,false,1,0,true);
  const peak=n=>n%2?pt(n,12,7):pt(n,15,16);
  face([d,c,peak(j),peak(i)],i%2?'#ffad12':'#ffdd46',glint*1.12,false,1,0,true);
  if(i%2)continue;
  face([pt(i,12.3,0),pt(i+.38,12.3,3.4),pt(i,12.7,7),pt(i-.38,12.3,3.4)],'#f32529',1.08,false,1,0,true);
  gpu?.halo?.(peak(i),3.5*k,'#ffcf35',.48,true);
 }
 gpu?.halo?.(tr(x,0,z+6*k),28*k,'#ffa60d',.19,true);
}
// The exhaust plume starts at the bumper, bends away from a slide, and
// changes length with speed. Its clock is simulation time, even in a replay.
function boostPlume(tr,c,ride,L,W,side,color,time,still){
 const rear=ride?.lo?.[0]??-L,port=side*W*.52;
 const speed=limit(Math.hypot(c.vx,c.vy)/360,0,1);
 const drift=still?0:limit((c.vx*Math.sin(c.a)-c.vy*Math.cos(c.a))*.035,-5,5);
 const pulse=still?0:Math.sin(time*37+side)*.06+Math.sin(time*23-side)*.08;
 const reach=(still?18:17+speed*13)*(1+pulse);
 const point=(t,u,v)=>tr(rear+1-t*reach,port+u+drift*t*t,8+v+t*(1+pulse*5));
 const cone=(t0,r0,t1,r1,tint,alpha)=>{
  const ring=(t,r)=>UNIT[6].map(([u,v])=>point(t,u*r,v*r));
  const a=ring(t0,r0),b=ring(t1,r1);
  for(let i=0;i<6;i++){
   const j=(i+1)%6;
   additiveFace([a[i],a[j],b[j],b[i]],tint,alpha);
  }
 };
 cone(0,1.45,.28,2.65,color,.32);
 cone(.28,2.65,1,.08,color,.22);
 cone(0,1.2,.58,.05,'#e5faff',.52);
 gpu?.halo(point(.25,0,0),14,color,.76,true);
 gpu?.halo(point(.64,0,0),9,color,.36,true);
 if(still||speed<.42)return;
 for(let i=0;i<4;i++){
  const t=(time*3.2+i*.25+.09*side)%1,y=Math.cos(i*2.4+side)*(2+t*3),z=Math.sin(i*2.4+side)*(1+t*3);
  const d=.32+.94*t;
  additiveFace([point(d,y-.28,z),point(d,y+.28,z),point(d+.21,y,z)],color,(1-t)*.88);
 }
}
// Follow the loose end, including when the car slides across its heading.
function scrape(c,tip,time,hot){
 const speed=Math.hypot(c.vx,c.vy),floor=(c.roadZ||0)+.7;
 if(speed<42||tip[2]>floor+5)return;
 const n=6-2*fxLevel;
 for(let i=0;i<n;i++){
  const t=(time*4+i/n+c.id*.17)%1,dt=t*(.12+i*.014),spread=(i%2?-1:1)*t*(5+i*1.7);
  const x=tip[0]-c.vx*dt-c.vy/speed*spread,y=tip[1]-c.vy*dt+c.vx/speed*spread;
  const z=Math.max(floor,tip[2]-t*6)+Math.abs(Math.sin(t*4.6))*(1-t)*(3+i);
  additiveFace([[x-R[0]*.65,y-R[1]*.65,z],[x+R[0]*.65,y+R[1]*.65,z+.5],
   [x+c.vx*.029,y+c.vy*.029,z+1]],i%2?'#ff772d':hot,1-t);
 }
}
function plainBolts(c,worn,tr){
 const F=root.LCRFittings,paint=c.paint||paintwork[c.type];
 for(const kind in worn){
  if(kind==='wheels')continue;
  for(const q of F.plain(c.type,kind,worn[kind])){
   const n=q.n[0],l=.62+.38*n[2]+.16*Math.abs(n[0]);
   face(q.p.map(p=>tr(...p)),q.f===F.FINISH.coat?paint:q.hex,l,false,1,-3,q.f===F.FINISH.lamp);
  }
 }
}
function model(c,time,props,admission,chapter,boosting,quiet,calm){
 const hatch=c.type===3,hearse=c.type===4,rig=c.type===5,fare=c.type===8,tilt=c.type===9,bus=c.type===10;
 const info=root.LCRCars?.[c.type],L=info?Math.max(Math.abs(info.lo[0]),Math.abs(info.hi[0])):[29,37,33,25,35,38,37.7,37.6,34,36,39][c.type]||29,W=info?Math.max(Math.abs(info.lo[1]),Math.abs(info.hi[1])):[15,18,17,15.8,16.5,19.5,18.1,18,19,18.5,21][c.type]||15,ca=Math.cos(c.a),sa=Math.sin(c.a),hp=c.hp/c.maxHp,paint=hp<=0?'#41343c':hp<.32?(rig?'#6b3522':hearse?'#3a2558':c.type===1?'#8f623e':c.type===2?'#514357':hatch?'#454937':fare?'#524d39':tilt?'#59384e':bus?'#542d32':'#5f2e35'):c.paint||paintwork[c.type];
 const stage=damageStage(hp),m=chassis.get(c),lift=c.z||0;
 const road=(x,y,z)=>[c.x+x*ca-y*sa,c.y+x*sa+y*ca,z];
 const roll=rollPose(c,scene?.time??time,W,info?.hi[2]||29,quiet||calm),pivot=roll?.mid??10;
 const grounded=!roll&&!(c.flight>0)&&lift-(c.roadZ||0)<1;
 const bank=grounded?m.bank||0:0,climb=Math.atan(c.grade||0),tip=Math.atan(bank),cg=Math.cos(climb),sg=Math.sin(climb),cb=Math.cos(tip),sb=Math.sin(tip);
 // Both the body and the wheels stand square to the slope, which is a little
 // higher over the middle of the car the steeper it is.
 const sit=grounded?10/(cg*cb)-10:0,stance=!roll&&m.stance||[sit,tip,climb+limit(c.airPitch||0,-.42,.42)],lean=roll?.angle??(m.lean+stance[1]);
 const cosine=Math.cos(lean),sine=Math.sin(lean),grade=(roll?0:m.pitch)+stance[2],nose=Math.cos(grade),rise=Math.sin(grade);
 function tr(x,y,z){
  const dz=z-pivot,up=dz*cosine+y*sine;
  return road(x*nose-up*rise+(roll?0:m.kickX||0),y*cosine-dz*sine+(roll?0:m.kickY||0),(roll?.up??(10+m.bob+(m.heave||0)))+stance[0]+up*nose+x*rise+lift);
 }
 // The wheels tilt with the slope like the body does, or their tops would lean
 // out of the arches.
 const axle=(x,y,z)=>{
  if(!grounded)return tr(x,y,z);
  const up=(z-10)*cb+y*sb;
  return road(x*cg-up*sg,y*cb-(z-10)*sb,10+sit+up*cg+x*sg+lift);
 };
 // The detailed model, once its pictures are ready. Everything below that
 // builds a body from flat panels is the fallback for Canvas and older cards.
 const hanging=hangingSide(c,stage);
 const hinged=hanging?hinge(c,tr,W,time,calm||quiet,roll):null;
 const worn=bolted(c),posed=pose(c,m,stage,tr,axle,hinged);posed.fit=worn;
 const ride=BOSS_KITS[c.bossKind]?null:gpu?.car?.(c.type,posed);
 if(worn&&c.hp>0){
  if(worn.lamps)for(const [x,y,z,size,color] of root.LCRFittings.glows(c.type,worn.lamps))gpu?.halo(tr(x,y,z),size,color,.42,true);
  // Canvas and older cards get the same shapes from fewer faces.
  if(!ride)plainBolts(c,worn,tr);
 }
 // Local camera coordinates let us skip the hidden sides of solid fittings.
 const along=(cam.x-c.x)*ca+(cam.y-c.y)*sa;
 const eyeX=along*nose+(cam.z-lift-10-m.bob)*rise;
 const eyeY=((cam.y-c.y)*ca-(cam.x-c.x)*sa)*cosine+((cam.z-lift-10-m.bob)*nose-along*rise)*sine;
 const eyeZ=10+((cam.z-lift-10-m.bob)*nose-along*rise)*cosine-((cam.y-c.y)*ca-(cam.x-c.x)*sa)*sine;
 function b(x,y,a,bb,z,ht,col){
  const u=x+a,v=y+bb,t=z+ht;
  if(eyeX<x+2)face([tr(x,v,z),tr(x,y,z),tr(x,y,t),tr(x,v,t)],col,.66);
  if(eyeX>u-2)face([tr(u,y,z),tr(u,v,z),tr(u,v,t),tr(u,y,t)],col,.94);
  if(eyeY<y+2)face([tr(x,y,z),tr(u,y,z),tr(u,y,t),tr(x,y,t)],col,.69);
  if(eyeY>v-2)face([tr(u,v,z),tr(x,v,z),tr(x,v,t),tr(u,v,t)],col,.8);
  face([tr(x,y,t),tr(u,y,t),tr(u,v,t),tr(x,v,t)],col,.98);
 }
 const skin=(x,y,z)=>{
  const k=c.metal?.hood&&x>L*.4&&z>8?c.metal.hood*limit((x/L-.4)*1.8,0,1):0;
  let [dx,dy,dz]=bendPanel(c.type,stage,x-4*k,y,z+k*(5+2*Math.cos(y*.24)));
  for(const dent of c.metal?.dents||[]){
   const rx=dx/Math.max(1,L)-limit(dent.x,-1,1),ry=dy/Math.max(1,W)-limit(dent.y,-1,1),d=limit(dent.depth,0,1)*Math.exp(-(rx*rx+ry*ry)*48);
   dx-=Math.sign(dx)*d*4;dy-=Math.sign(dy)*d*3;dz-=d*5;
  }
  return tr(dx,dy,dz);
 };
 function strip(x,y,z,x1,y1,z1,x2,y2,z2,x3,y3,z3,col,l=1,alpha=1){
  face([skin(x,y,z),skin(x1,y1,z1),skin(x2,y2,z2),skin(x3,y3,z3)],col,l,false,alpha,-2);
 }
 function profile(rims,col,patina=false){
  const rings=rims.map(([z,x1,x2,width,nose,tail])=>[[-x1,-width+tail],[-x1+tail,-width],[x2-nose,-width],[x2,-width+nose],[x2,width-nose],[x2-nose,width],[-x1+tail,width],[-x1,width-tail]].map(([x,y])=>skin(x,y,z)));
  const wall=[.84,.69,.64,.77,.79,.93,.88,.63],rim=[1.09,.97,.9,.97,1.02,1.13,1.09,.92];
  for(let r=1;r<rings.length;r++)for(let i=0;i<8;i++){
   const j=(i+1)%8,a=rings[r-1],b=rings[r];
   face([a[i],a[j],b[j],b[i]],col,(r===2?rim:wall)[i]);
  }
  face(rings.at(-1),col,1.05);
  if(patina&&near&&stage!==3){
   // Stable scuff polygons attached to the exposed roof/deck, not a screen overlay.
   const [z,x1,x2,width]=rims.at(-1);
   const bits=[[-.69,-.51,.11,.023],[-.48,.52,.09,.029],[.32,-.76,.17,.034],[.57,.58,.14,.023]];
   for(const [a,y,len,d] of bits){
    const x=a*(a<0?x1:x2),Y=y*width,k=len*(x1+x2),t=d*width;
    face([skin(x,Y,z+.025),skin(x+k,Y+t,z+.025),skin(x+k*.73,Y+t*2.4,z+.025),skin(x+.6,Y+t*2,z+.025)],'#2c272a',1,false,.40,-1);
   }
  }
 }
 // Only the exposed hub needs spokes and brake hardware. Both tires
 // keep their full silhouette and arches throughout a turn.
 const lateral=lift?eyeY:(cam.y-c.y)*ca-(cam.x-c.x)*sa;
 const near=!!gpu&&fullMap||Math.hypot(c.x-cam.x,c.y-cam.y)<440;
 function wheel(x,y){
  if(c.hp<=0&&c.lostWheel===((x>0?2:0)+(y<0?1:0)))return;
  const wheelIndex=(x>0?2:0)+(y<0?1:0),wheelLift=m.wheelZ?.[wheelIndex]||0;
  const side=Math.sign(y),outer=y+side*2.25,exposed=side*lateral>W+1;
  const n=c.id===viewId?20:near?16:10;
  const point=(a,r,off)=>axle(x+Math.cos(a)*r,outer+side*off,8+Math.sin(a)*r+wheelLift);
  const rim=(r,off,count=n)=>wheelRings[count].map(p=>axle(x+p[0]*r,outer+side*off,8+p[1]*r+wheelLift));
  const a=rim(8,-6.5),d=rim(8,-.45);
  for(let i=0;i<n;i++){
   const j=(i+1)%n;
   face([a[i],a[j],d[j],d[i]],'#191921',.89+Math.sin(i*TAU/n)*.28);
  }
  if(side*lateral<W-4.25)face(a,'#101018');
  if(exposed){
   face(d,'#191921');face(rim(7.3,-.38),'#25242d');face(rim(6.65,-.29),'#171721');
   gpu?.body(true);
   const work=c.type===1||rig||c.type===2;
   const metal=hatch?'#ecdbad':work?'#a99f96':'#d5d4d4';
   face(rim(5.5,-.15),metal);face(rim(5.04,-.05),'#2a2932');
   if(near){
    face(rim(4.25,.02,14),work?'#585361':'#58545a');
    face(rim(3.78,.05,14),'#292830');
    const count=hearse?10:work?8:hatch?6:5;
    for(let i=0;i<count;i++){
     const t=m.spin+i*TAU/count,k=work?.24:.115;
     face([point(t-.29,1.05,.1),point(t-k,5.08,.1),point(t+k,5.08,.1),point(t+.3,1.05,.1)],metal,i%2?.88:1,false,1,-1);
    }
    face(rim(work?2.8:1.94,.18,12),work?'#746d69':'#adabb0',1,false,1,-2);
    face(rim(work?1.65:1.18,.26,10),'#25232a',1,false,1,-2);
    face(rim(.74,.33,8),stage<2?paint:'#716668',1.05,false,1,-3);
   }
   gpu?.body(true,7);
  }
  if(!near)return;
  const arch=(i,r,off)=>tr(x+Math.cos(i*Math.PI/10)*r,outer+side*off,8+Math.sin(i*Math.PI/10)*r);
  for(let i=0;i<10;i++){
   if(stage>=2&&x>0&&side<0&&i<4)continue;
   if(exposed)face([arch(i,8.25,.42),arch(i+1,8.25,.42),arch(i+1,9.45,.42),arch(i,9.45,.42)],'#252330',1,false,1,-2);
   face([arch(i,9.45,.42),arch(i+1,9.45,.42),arch(i+1,9.64,-2.66),arch(i,9.64,-2.66)],paint,.68+i*.045,false,1,-1);
  }
 }
 // A lamp's glow is a flat disc. Held a little toward a camera it shines at,
 // the hood or tail no longer cuts through it and leaves a hard edge.
 const clear=(p,way)=>{
  const x=cam.x-p[0],y=cam.y-p[1],z=cam.z-p[2],far=Math.max(20,Math.hypot(x,y,z)),k=10*Math.max(0,(x*ca+y*sa)*way/far)/far;
  return [p[0]+x*k,p[1]+y*k,p[2]+z*k];
 };
 const patch=(x,y,a,d,z,col,alpha)=>face(Array.from({length:8},(_,i)=>{const th=(i+.5)*TAU/8;return road(x+a*Math.cos(th),y+d*Math.sin(th),z);}),col,1,true,alpha*(1-lift*.011));
 if(!gpu&&near){
  patch(0,0,L+10,W+7,.12,'#17121e',.42);
  patch(-2,0,L+1,W*.88,.14,'#0b0b12',.53);
  for(const x of [-L*.66,L*.59])for(const y of [-W,W])patch(x,y,8.4,4.6,.16,'#0b0a11',.79);
 }else if(!gpu)patch(0,0,L+4,W+3,.12,'#0e1019',.62);
 if(c.hp>0&&c.glow){
  // Underglow: a soft pool of light on the road beneath the player's car.
  if(gpu)for(const x of [-L*.62,0,L*.62])gpu.halo(road(x,0,3),W+15,c.glow,.5,true);
  else patch(0,0,L+13,W+10,.11,c.glow,.34);
 }
 if(c.hp>0){
  // A thin, camera-facing slice of lit mist, aligned with the car's
  // grade. Shorten it at a wall and leave broken lamps dark.
  let beam=0;
  if(gpu?.shaft&&lampMist>.04&&!roll&&!(c.cloak>0)&&Math.hypot(eyeX,eyeY)<520-fxLevel*110){
   beam=c.highBeam?168:107;
   if(root.Wreck?.coverBetween){
    const wall=d=>root.Wreck.coverBetween(scene,c,{x:c.x+ca*(L+d),y:c.y+sa*(L+d),z:lift+(L+d)*rise});
    if(wall(beam)){
     let lo=0,hi=beam;
     for(let i=0;i<4;i++){const mid=(lo+hi)/2;if(wall(mid))hi=mid;else lo=mid;}
     beam=lo;
    }
   }
  }
  if(!gpu&&!lift)for(const y of [-W*.63,W*.63])for(let j=0;j<3;j++){
   if(brokenLamps(c)&(y<0?1:2))continue;
   const reach=(admission?181:135)*(c.highBeam?1.4:1)-j*23,spread=(admission?19:31)-j*6;
   face([road(L,y-3,.26+j*.003),road(L+reach*.72,y-spread,.26+j*.003),road(L+reach,y+spread*.32,.26+j*.003),road(L+reach*.70,y+spread,.26+j*.003),road(L,y+3,.26+j*.003)],admission?'#daecde':'#e5be7d',1,true,(admission?.093:.055)+j*.016);
  }
  if(near)for(const side of [-1,1]){
   const y=side*(W-5),col=boosting?(c.flame||'#62eaff'):'#ff335a';
   if(!gpu&&!lift)for(let i=0;i<5;i++)patch(-L-4,y,23-3.5*i,8-i,.23,col,.035+i*.012);
   if(!gpu&&!lift)for(let i=0;i<6;i++){
    const x=-L-4-i*3.3,d=1.3+(i*7%5)*.66;
    face([road(x,y-d,.25),road(x-.76,y-d,.25),road(x-.9,y+d,.25),road(x,y+d,.25)],col,1,true,.27-i*.04);
   }
   const tailWeak=!!c.panels&&((side<0?c.panels.lamps?.[2]:c.panels.lamps?.[3])||0)>.58;
   gpu?.halo(clear(ride?tr(ride.tail[0]-1,side*ride.tail[1],ride.tail[2]):tr(-L-3,y,14),-1),m.brakes?15:9,'#ff2045',tailWeak?.12:m.brakes?.94:.55);
   const bulb=clear(ride?tr(ride.head[0]+1,side*ride.head[1],ride.head[2]):tr(L+1.2,y,13),1);
   if(!(brokenLamps(c)&(side<0?1:2))&&(!scene?.night||!(c.cloak>0))){
    gpu?.halo(bulb,c.highBeam?17:13,'#ffe2a6',c.highBeam?.86:.64);
    if(beam>15){
     const [x,w,h]=ride?.head||[L,W-5,13],u=eyeZ-h,v=side*w-eyeY;
     const radius=(4+beam*.185)/Math.max(1,Math.hypot(u,v));
     const edge=(t,k)=>tr(x+1+beam*t,side*(w+3*t)+k*u*radius,h-2*t+k*v*radius);
     const density=lampMist*(c.highBeam?.33:.23)*(calm?.65:1)*Math.min(1,beam/60);
     gpu.shaft([edge(0,-.12),edge(1,-1),edge(1,1),edge(0,.12)],density);
    }
    if(scene?.night&&!roll&&eyeX>L+26&&Math.abs(eyeY)<eyeX*.58)gpu?.halo(bulb,25,'#fff5df',.22);
   }
   if(boosting&&(c.id===viewId||fxLevel<2&&Math.hypot(c.x-cam.x,c.y-cam.y)<480))
    boostPlume(tr,c,ride,L,W,side,col,time,quiet||calm||c.id!==viewId&&fxLevel>0);
  }
 }else if(near)patch(0,0,L+15,W+11,.23,'#140f12',.49);
 gpu?.body(true,7);
 const top=info?.hi?.[2]??[25.6,28,33,30.6,30,33,30.9,28.2,29,27,38.5][c.type],eye=[eyeX,eyeY,eyeZ];
 // Signature hardware remains readable when a detailed pack is unavailable.
 // The small moving lamps also carry each special's gameplay state.
 if(fare){
  const step=c.hp>0?Math.floor((c.fareCharge||0)*3):0;
  const z=ride?top+.3:top+4.5;
  if(c.hp>0){
   b(-1.4,-5.3,3.1,11,z-3.7,3.8,stage>=2?'#5a5140':'#18191b');
   if(gpu?.panel&&fullMap){
    const d=eyeX>0?1:-1,x=.15+d*1.69;
    gpu.panel([tr(x,5*d,z-.1),tr(x,-5*d,z-.1),tr(x,-5*d,z-3.5),tr(x,5*d,z-3.5)],'car:TAXI',NEAR);
   }
  }
  for(let i=0;i<3;i++){
   const y=(i-1)*3.1,lit=c.fareRush>0||i<step;
   const dim=stage>=2&&(quiet||calm||Math.sin(time*9)<-.45);
   const p=tr(.15,y,z+.9);
   if(c.hp>0)b(-.85,y-1.25,2,2.5,z-.15,1.1,lit&&!dim?'#fff489':'#543e21');
   if(lit)gpu?.halo(p,8,'#ffdc42',dim?.24:.78,true);
  }
  if(c.fareRush>0){gpu?.halo(tr(L+4,0,14),24,'#ffd45a',.4,true);gpu?.halo(tr(-L-3,0,10),16,'#ffcc4b',.34,true);}
 }
 if(tilt&&c.hp>0){
  const active=c.tiltWindow>0;
  if(!ride&&stage<3){
   const stripe=stage>=2?'#76505b':'#4fe1de';
   for(const side of [-1,1]){
    const y=side*(W*.53);
    strip(L*.44,y,top-5,L*.08,y-side*1.2,top-5,-L*.2,y-side*1.2,top-5,-L*.48,y,top-5,stripe,.9);
   }
  }
  if(active){
   const blink=quiet||calm?1:.64+.36*Math.sin(time*24);
   for(let i=0;i<8;i++){
    const x=-L*.63+i*L*.18;
    const p=tr(x,0,top+.2);
    face([tr(x-1.2,-.55,top-.8),tr(x+1.2,-.55,top-.8),tr(x+1.2,.55,top-.8),tr(x-1.2,.55,top-.8)],'#ff3d8c',1,false,1,-3);
    gpu?.halo(p,6,'#ff5a9a',.72*blink,true);
   }
   gpu?.halo(tr(1,0,top+1),L+14,'#ff49a2',.28*blink,true);
   powerBand(tr,L+8,W+7,12,1.4,'#ff72b0',.52*blink,quiet||calm?0:time*3.5,4);
  }
 }
 if(bus){
  const warning=c.stopPaddle>0,blink=quiet||calm?1:.5+.5*Math.sin(time*18);
  if(!ride){
   // Four panes and the hinged stop sign, kept on the driver's side.
   if(stage<3)for(const side of [-1,1])for(let i=0;i<4;i++){
    const x=-L+4+i*L*.26,y=side*(W-1.7);
    const col=stage>=1&&((i+side+4)%3===0)?'#37333a':'#162430';
    face([tr(x,y,top-15),tr(x+L*.235,y,top-15),tr(x+L*.235,y,top-4),tr(x,y,top-4)],col,1,false,1,-4);
   }
   const paddle=warning?-1.38:0;
   const hinge=L*.15,edge=8,signPoint=(d,h)=>tr(hinge-d*Math.cos(paddle),-W-1.2+d*Math.sin(paddle),17+h-(stage>=2?d*.25:0));
   const sign=[[1,2],[3,4],[6,4],[8,2],[8,-2],[6,-4],[3,-4],[1,-2]].map(([d,h])=>signPoint(d,h));
   face(sign,warning&&blink>.4?'#ff301f':'#b22319',1,false,1,-4);
   if(warning)gpu?.halo(signPoint(edge,0),11,'#ff322b',.85*blink,true);
  }
  if(ride&&c.hp>0&&gpu?.panel&&fullMap){
   // Keep the lettering on the turning face, including a bent hinge.
   const a=paddleAngle(c),sn=Math.sin(a),cs=Math.cos(a);
   const side=(eyeX-6.15)*sn-(eyeY+17.94)*cs>0?1:-1;
   const stamp=(u,v)=>{
    const reach=3.1+u*side;
    return tr(6.15-reach*cs+.61*sn*side,-17.94-reach*sn-.61*cs*side,16.67+v-(stage>=2?reach*.27:0));
   };
   gpu.panel([stamp(-2.74,1.31),stamp(2.74,1.31),stamp(2.74,-1.31),stamp(-2.74,-1.31)],'car:STOP',NEAR);
  }
  if(warning){
   const roof=tr(0,0,top+1),flash=quiet||calm||Math.sin(time*20)>0;
   gpu?.halo(roof,20,flash?'#ff3829':'#ffd43b',.55,true);
   for(const side of [-1,1])gpu?.halo(tr(0,side*W*.76,top-1),12,flash?'#ff3026':'#ffdf46',.64,true);
  }
 }
 const whole=!!BOSS_KITS[c.bossKind]&&drawKit(BOSS_KITS[c.bossKind],tr,eye,c.hp>0?[1,.94,.84,.72][stage]:.34);
 if(!whole){
 if(!ride)for(const x of info?.axles?[info.axles[0],info.axles[1]]:c.type>=6?([[-22,22],[-23,23],[-23,30],[-25,34]][c.type-6]||[-23,23]):[-L*.66,L*.59])for(const y of [-W,W])wheel(x,y);
 gpu?.body(true);
 const coupe=c.type===0,tow=c.type===1,van=c.type===2;
 const belt=coupe?18:van?19:bus?19:fare?19:tilt?15:17;
 const torn=stage>=2?(c.doorSide||-1):hanging;
 const barEnd=c.metal?.end===1?1:-1;
 const dragging=hp>0&&(hp<.20||barEnd<0&&c.metal?.bumper>.86);
 if(grounded&&m.wake&&!calm&&!quiet)tireWake(c,m,time);
 const rims=coupe?[[5,L-2,L-3,W-3,5,4],[12,L+1,L,W+1.8,8,5],[16.6,L,L-1,W+.45,8,5],[18,L-2,L-1,W-1,9,6]]:
  [[5,L-1,L-1,W-2.5,5,4],[11,L,L,W,4,3],[belt-1.4,L,L,W,4,3],[belt,L-.9,L-1,W-1.3,4,3]];
 if(!ride){
 profile(rims,paint,true);
 if(m.dirt>.05)for(const d of [-1,1]){
  const sill=(x,h)=>tr(x,d*(W-1+(h-6)*.21),h);
  face([sill(-L*.48,6),sill(L*.43,6),sill(L*.49,10),sill(-L*.51,11)],'#987455',1,false,m.dirt*.7,-2);
 }
 for(const y of [-W-.4,W-.4])b(-L+8,y,L*2-16,.8,7,2.2,'#282530');
 if(stage<2)b(-L-2,-W+.7,L*.28,W*2-1.4,5.6,4.7,'#373541');
 else b(-L-1,-W+3,3,W*2-6,6,2.5,'#241e29');
 b(L*.77,-W+1.2,L*.28,W*2-2.4,6.2,4.5,coupe||hatch?paint:'#57515a');
 }
 const center=[-15,-4,-9,-23,-10,-9,-16,-18,-20,-27,-38][c.type],end=[12,22,24,13,21,21,13,9,18,20,22][c.type];
 const bottom=belt-.65;
 const base=W-(coupe?2.35:2),roof=W-(coupe?5.65:4.3);
 const rear=center+(coupe?8.5:hatch?3.3:bus?1:fare?6:tilt?17:1.6),front=end-(coupe?8:hatch?9:van?11:tilt?13:bus?3:6);
 // Painted pillars wrap each pane. Work in the sloping surface's own
 // coordinates so the trim stays attached under pitch, roll and damage.
 const sidePane=(d,u,v,out=0)=>tr(ease(ease(center,rear,v),ease(end,front,v),u),d*(ease(base,roof,v)+out),ease(bottom,top,v));
 const endPane=(d,u,v,out=0)=>tr((d>0?ease(end,front,v):ease(center,rear,v))+d*out,u*ease(base,roof,v),ease(bottom,top,v));
 function pane(at,u,v,U,V,col,bias=-2){
  face([at(u,v),at(U,v),at(U,V),at(u,V)],col,1,false,1,bias);
 }
 function windowPane(at,lo,hi,bottom,top){
  pane(at,lo, bottom,hi,top,'#141824');
  gpu?.body(true,6);
  const pad=(hi-lo)*.036,inset=(top-bottom)*.055;
  pane(at,lo+pad,bottom+inset,hi-pad,top-inset,stage===3?'#161522':'#1a3248',-3);
  if(near&&stage<3){
   const h=top-bottom;
   pane(at,lo+pad,bottom+h*.74,hi-pad,bottom+h*.87,'#385369',-4);
   pane(at,lo+pad,bottom+h*.18,hi-pad,bottom+h*.22,'#425264',-4);
  }
  gpu?.body(true);
 }
 if(!ride&&!van){
  polyBox([tr(center,-base,bottom),tr(end,-base,bottom),tr(end,base,bottom),tr(center,base,bottom),tr(rear,-roof,top),tr(front,-roof,top),tr(front,roof,top),tr(rear,roof,top)],paint,[.72,.94,.80,.74,1]);
  b(rear,-roof,front-rear,roof*2,top,1.08,hearse?'#291d3d':bus?'#e9debe':paint);
  for(const d of [-1,1]){
   if(d>0||!hearse)windowPane((u,v)=>endPane(d,u,v,.09),-.92,.92,.105,.943);
   if(eyeY*d<base-4)continue;
   const side=(u,v)=>sidePane(d,u,v,.12);
   if(bus){if(d!==torn)windowPane(side,.77,.98,.13,.91);continue;}
   if(coupe||hatch||hearse||fare)windowPane(side,.055,hatch?.407:.312,.13,.93);
   if(d!==torn)windowPane(side,tow||rig?.061:hatch?.456:.36,.94,.13,.93);
  }
 }
 if(near&&!ride)for(const d of [-1,1]){
  if(eyeY*d<W-4)continue;
  // Belt moulding, door shuts and recessed pulls.
  const flank=(x,z)=>tr(x,d*(coupe?W+1.83-(z-12)*.293:W+.09),z);
  const left=Math.max(-L*.66+9.4,center),right=L*.59-8.4;
  pane(flank,-L+4,14.95,L-5,15.28,hearse?'#dbd1c0':'#352934');
  if(fare)for(let i=0;i<24;i++){
   const x=-L+5+i*2.4;
   pane(flank,x,15.5+(i%2)*1.2,x+2.42,16.7+(i%2)*1.2,'#16151b');
  }
  if(bus){
   pane(flank,-L+4,11,L-6,12.7,'#251f24');pane(flank,-L+4,17,L-6,18.4,'#251f24');
  }
  if(tilt){
   for(const [offset,color] of [[0,'#f6f1ce'],[.6,'#43e5db']]){
    pane(flank,-L+7,11.2+offset,0,12+offset,color);
    pane(flank,0,12.4+offset,L-8,13.2+offset,color);
   }
  }
  if(d===torn)continue;
  pane(flank,left,11,left+.23,15.1,'#261e2a');
  pane(flank,right,11,right+.23,15.1,'#261e2a');
  pane(flank,left+1.2,13.15,left+5.3,14.22,'#231f2a',-3);
  pane(flank,left+1.55,13.65,left+5,14.12,'#c3b7ad',-4);
 }
 if(!ride&&c.type===0){
  // Tail panel, reverse lamps and paired exhaust outlets.
  const rear=(y,z)=>tr(-L-2.25,y,z);
  const trim=(y,z,width,height,col,bias)=>face([rear(y,z),rear(y+width,z),rear(y+width,z+height),rear(y,z+height)],col,1,false,1,bias);
  // Split the panel into local facets so the far lamp stays above its backing.
  for(let i=0;i<7;i++)trim(-14+4*i,10,4,6,'#39182b',.7);
  trim(-W+2,8,W*2-4,.55,'#ab8c91',-2);
  for(const d of [-1,1]){
   trim(6*d-1,13.3,2,.9,'#ffbc9c',-2);
   trim(9*d-2,6,4,1.65,'#9e969a',-2);
   trim(9*d-1.6,6.1,3.2,1.2,'#181824',-3);
  }
  // Low fastback: pinched nose, two individual rally light recesses and inset hood vents.
  for(const y of [-W+2,W-8])b(L-8,y,8,6,10,4,'#242126');
  for(const y of [-6,4])for(let i=0;i<3;i++){
   const x=12+i*3.4;
   strip(x,y,18.08,x+1.6,y,18.08,x+1.6,y+2,18.08,x,y+2,18.08,'#2c2530');
  }
  // Tapered rocker sills make the shoulder and lighter body read separately.
  for(const side of [-1,1]){
   const y=side*(W+1.6);
   face([tr(-23,y,11),tr(23,y,11),tr(18,y,7),tr(-16,y,6)],'#382b36',.94,false,1,-1);
  }
 }
 if(!ride&&c.type===1){
  b(-L+4,-W+5,23,W*2-10,16,2,'#514244');b(-18,-6,12,12,18,6,'#413844');
  // The boom twists sideways and slumps after a hard hit, where the chase
  // camera can actually show it. The hardware is strictly cosmetic.
  const lift=stage>=2?(stage===3?13:9):0, kink=stage>=2?(stage===3?10:8):0;
  for(const y of [-5,3])face([tr(-13,y,23),tr(-20,y+kink*.38,42-lift*.70),tr(-35,y+kink,39-lift),tr(-34,y+kink,36-lift),tr(-22,y+kink*.45,37-lift*.70),tr(-17,y,23)],'#ca8c48',1.12);
  for(const y of [-5,3]){
   const arm=(x,v,z)=>tr(x,y+v+kink*limit((-x-13)/20,0,1),z-lift*limit((-x-13)/7,0,1));
   for(const [a,b] of [[[-13,23],[-20,42]],[[-20,42],[-35,39]]]){
    face([arm(a[0],0,a[1]),arm(a[0],1.8,a[1]),arm(b[0],1.8,b[1]),arm(b[0],0,b[1])],'#fac36b');
    face([arm(a[0],1.8,a[1]),arm(a[0]+1.8,1.8,a[1]-3),arm(b[0]+1.8,1.8,b[1]-3),arm(b[0],1.8,b[1])],'#88603c');
   }
  }
  b(-33,-5+kink,4,10,37-lift,3,'#8b643f');
  b(-34,-1+kink,2,2,27-lift*.65,11-lift*.35,'#dbc3a3');
  b(-35,-2+kink,3,4,25-lift*.65,3,'#807480');
  // Amber twin beacons, broad push frame, dark tie-down rails and a canted rear bed.
  b(0,-7,6,14,29,2,'#3e3336');
  for(const y of [-6,3])b(1,y,4,3,31,2,c.hp>0?'#fcb566':'#5c4a49');
  if(stage<2)for(const d of [-1,1])b(L,d*9-1,4,2,5,9,'#443c3b');
  for(const y of [-W+2,W-4])b(-L+3,y,19,2,16,3,'#776257');
  for(let i=0;i<4;i++)b(-32+i*4,-4,1,8,18,.6,'#8b6b55');
  for(const y of [-W+4,W-6])b(12,y,2,2,16,11,'#6a6067');
 }
 if(!ride&&c.type===2){
  // A high cargo box with a raked windscreen and separate cab doors.
  const shell=stage===3?'#514652':'#b7a7aa';
  profile([[17,L-1,26,W-2,6,3],[31,L-1,20,W-2,5,3],[37,L-2,10,W-3,5,4],[41,L-5,5,W-5,4,3]],shell);
  windowPane((u,v)=>tr(26.25-v*6,u*(W-7),17+14*v),-1,1,.17,.96);
  for(const d of [-1,1]){
   const y=d*(W-1.83);
   for(const [z,col] of [[21,'#289caa'],[25,'#b94c6b']]){
    strip(-L+5,y,z,2,y,z,0,y,z+2.4,-L+5,y,z+2.4,col);
   }
   const cab=(u,v)=>tr(2+u*(18-v*5),y,17+14*v);
   if(d!==torn)windowPane(cab,.05,.98,.2,.96);
   pane(cab,0,.01,.02,1,'#443747');pane(cab,.09,.05,.38,.115,'#332d40');
   for(const x of [-25,-21,-17])strip(x,y,30,x+2,y,30,x+4,y,27,x+2,y,27,'#dbb986');
  }
  // Double doors and ladder. The skins bend with the crushed corner.
  if(stage<2){
   for(const y of [W-8,W-4])b(-L-1,y,2.2,1,17,14,'#62576e');
   for(let i=0;i<4;i++)b(-L-1,W-8,1.4,5,18+i*3,.75,'#766c7b');
  }
 }
 if(!ride&&hearse){
  // Continuous vinyl roof, tinted privacy glass and S-shaped landau irons.
  const vinyl=stage===3?'#342c39':'#281c3c';
  profile([[16,L-.25,-6,W-1,2,2],[27,L-1,-6,W-2,1,2],[30,L-3,-6,roof,2,2]],paint);
  b(-L+3,-roof,L+front-3,roof*2,30,1.4,vinyl);
  for(const d of [-1,1]){
   const side=(x,z,out=.14)=>tr(x,d*(W-1-(z-16)/11+out),z);
   windowPane((u,v)=>side(-31+20*u,16+11*v),0,1,.12,.98);
   const iron=(x,z)=>side(x,z,.39);
   const points=[[-27,19],[-24,19],[-20,24],[-17,24]];
   for(let j=0;j<3;j++){
    const [x,z]=points[j],[u,v]=points[j+1];
    face([iron(x,z),iron(u,v),iron(u,v+1),iron(x,z+1)],'#dac9ae',1,false,1,-5);
   }
   pane((x,z)=>side(x,z,.2),-32,16.35,-7,16.84,'#c6b8ca');
  }
  windowPane((u,v)=>tr(-L+.09+v*.75,u*(W-3.7),16+11*v),-.94,.94,.10,.99);
  const coilCol=c.hp<=0||c.alt>0?'#594d78':'#64f6ff';
  for(const x of [-19,-3]){
   b(x-4,-3.2,8,6.4,31,1.6,'#71607f');
   b(x-1.7,-1.7,3.4,3.4,32,8,'#262336');
   for(let i=0;i<3;i++){
    const z=34+i*2.6,r=i===2?4.3:3.4;
    b(x-r,-r,2*r,2*r,z,1.3,coilCol);
   }
   if(c.hp>0&&!(c.alt>0))gpu?.halo(tr(x,0,39),14,coilCol,.42,true);
  }
 }
 if(!ride&&rig){
  // Ironclad war rig: armored dozer plow, visor cab, twin exhaust stacks, flatbed drums.
  // Shallow V plow with reinforced edges, inset ribs and warning bands.
  for(const side of [-1,1]){
   const blade=(u,z,off=0)=>tr(L+8-.19*u-.21*(z-4)+off,side*u,z);
   pane(blade,0,4,W+2,17,'#584d4b');
   pane(blade,0,4,W+2,5.3,'#baa798',-3);
   pane(blade,0,6,W+2,9.5,'#29242a',-3);
   for(let i=0;i<4;i++){
    const u=i*5;
    face([blade(u,6,.1),blade(u+2.5,6,.1),blade(u+4.5,9.5,.1),blade(u+2,9.5,.1)],'#efbd42',1,false,1,-4);
   }
   for(const u of [0,10,20])pane(blade,u,10,u+1.3,17,'#948179',-3);
   face([blade(W+2,4),blade(W+2,17),tr(L-2,side*(W+2),15),tr(L-2,side*(W+2),6)],'#39323a');
   face([blade(0,17),blade(W+2,17),tr(L-2,side*(W+2),15),tr(L-2,0,15)],'#908479');
   b(L-2,side*14-2.5,4,5,16,2.2,'#242331');
   b(L+1.6,side*14-2,1,4,16.4,1.6,stage===3?'#544236':'#ffe184');
  }
  b(-L+1,-W+1,27,W*2-2,16,3,'#39333a');
  for(const side of [-1,1]){
   const y=side*(W-3);
   // Heat shields, twin exhausts and a pair of strapped cylindrical tanks.
   b(1,y-2.5,5,5,16,19,'#49404a');
   b(1.5,y-1.8,3.6,3.6,35,9,'#96817a');
   for(const z of [24,32,42])b(.75,y-2.75,5.5,5.5,z,1.25,'#28232b');
   b(1.8,y-1.45,2.9,2.9,44,.12,'#201a20');
   if(c.ramBoost>0&&c.hp>0){
    gpu?.halo(tr(4,y,47),24,'#ff8c28',.88,true);
    additiveFace([tr(2,y-2,44),tr(6,y+2,44),tr(-14,y,56)],'#ffba42',.85);
   }
   const tank=(x,r,i)=>tr(x,side*8+r*Math.cos(i*TAU/12),24+r*Math.sin(i*TAU/12));
   const cap=(x,r,col)=>face(Array.from({length:12},(_,i)=>tank(x,r,i)),col);
   for(let i=0;i<12;i++){
    face([tank(-34,5.4,i),tank(-13,5.4,i),tank(-13,5.4,i+1),tank(-34,5.4,i+1)],'#8b4131',.8+.35*Math.sin(i*TAU/12));
    if(near&&i<6)for(const x of [-31,-18])face([tank(x,5.55,i),tank(x+1.6,5.55,i),tank(x+1.6,5.55,i+1),tank(x,5.55,i+1)],'#a4947f');
   }
   cap(-13,5.4,'#635050');cap(-34,5.4,'#99816f');cap(-34.1,4.6,'#553333');cap(-34.2,3.8,'#93412d');cap(-34.3,1.1,'#ae9776');
  }
  b(-8,-roof,26,roof*2,33.7,1.35,'#452b27');
  for(const y of [-10,-5,0,5,10])b(-8.3,y-1.1,1.5,2.2,34.2,1.2,stage===3?'#534451':'#ffb850');
 }
 // Rival fittings were cut for the drawn roofs; seat them on the new ones.
 const seat=ride?[0,9,5,-7.6,0,-5.2,1,-2,0,0,0][c.type]:0,fit=(x,y,a,bb,z,ht,col)=>b(x,y,a,bb,z+seat,ht,col);
 if(c.rivalName&&c.type===5&&stage<3){
  fit(-6,-10,12,20,33,4,c.chargeUp?'#fff3a8':'#ff7326');
  if(c.chargeUp){
   const mark=(r,v)=>[c.x+r*Math.cos(c.a)-v*Math.sin(c.a),c.y+r*Math.sin(c.a)+v*Math.cos(c.a),.42];
   for(const d of [44,74,104])face([mark(d,-12),mark(d+18,0),mark(d,12),mark(d+6,0)],'#ff7326',1.25,true);
  }
 }
 if(!ride&&hatch){
  // Short upright hatch, exposed mud flaps and a gold junkyard rally stripe.
  const gold=stage===3?'#83734e':c.rivalName?'#fff1be':'#c6a15a';
  const backGlass=(u,v)=>endPane(-1,u,v,.18);
  if(stage<2)pane(backGlass,-.52,.22,.14,.26,'#141623',-5);
  else face([backGlass(-.55,.76),backGlass(.12,.45),backGlass(-.1,.31),backGlass(-.66,.48)],'#15171c',.9,false,1,-5);
  strip(12,-3,17.08,23,-3,17.08,23,3,17.08,12,3,17.08,gold);
  for(const y of [-W+2,W-7])b(L-2,y,3,5,10,4,'#28282a');
  for(const y of [-W+.3,W-2.3])b(-L+1,y,3,2,4,8,'#343135');
  if(stage<2){b(-22,-9,2,18,28,2,'#47463e');b(-25,-12,4,24,30,1.8,gold);}
  else strip(-24,-11,20,-23,-3,19,-22,-5,25,-22,-11,26,'#24262a');
  for(const side of [-1,1]){
   const y=side*(W+.03);
   strip(-12,y,15,4,y,15,6,y,12,-9,y,12,gold);
  }
 }
 if(ride&&c.hp>0){
  // Undertow boosts from the tail, Hotwire from its side pipes.
  if(boosting&&c.type===6)for(const side of [-1,1])gpu.halo(tr(-36,side*8,11),22,c.flame||'#55ffe1',.88,true);
  if(boosting&&c.type===7)for(const side of [-1,1])gpu.halo(tr(-15.5,side*18.5,7.5),17,c.flame||'#ff9553',.88,true);
  // Glow around the lamps that are part of the detailed models.
  if(tow)for(const side of [-1,1])if(quiet||side*Math.sin(time*8)>.05)gpu.halo(tr(12.5,side*12.8,40),13,'#ff9b36',.68);
  if(hearse&&!(c.alt>0))for(const x of [-25,-6])gpu.halo(tr(x,0,29),13,'#64f6ff',.42,true);
  if(rig&&c.ramBoost>0)for(const y of [-11.5,11.5]){
   gpu.halo(tr(13,y,36),24,'#ff8c28',.88,true);
   additiveFace([tr(11,y-2,33),tr(15,y+2,33),tr(-5,y,46)],'#ffba42',.85);
  }
 }
 if(c.rivalName&&c.type===1&&stage<3){
  // Twin recovery beacons and a barred impound cage.
  fit(ride?8:3,-15,9,30,29,3,'#36252b');
  for(const y of [-14,7])fit(ride?9:4,y,7,7,32,6,c.tow?'#fff4ae':'#ed922b');
  for(const y of [-14,-7,0,7,14])b(-29,y,3,2,14,22,'#c6a679');
  b(-29,-14,3,30,34,3,'#ad6440');
  if(!ride)for(const y of [-13,-5,3,11])b(-40,y,3,4,9,7,'#ffe8a1');
 }
 if(c.rivalName&&c.type===2&&stage<3){
  fit(-27,-15,17,30,35+(ride?3:0),3,'#f3925b');
  for(const side of [-1,1]){
   const y=side*8;
   const reel=(x,r,col)=>face(Array.from({length:12},(_,i)=>tr(x,y+r*Math.cos(i*TAU/12),45+(ride?8:0)+r*Math.sin(i*TAU/12))),col,1,false,1,-3);
   reel(-21,8,'#ffb15c');reel(-22,4,'#382537');
   if(!ride)b(-33,y-3,2,6,20,10,'#cd7dec');
  }
  b(-17,13,1,1,37,25,'#ee9c61');
 }
 if(c.rivalName&&c.type===3&&stage<3){
  const ivory='#fff2cd';
  for(const y of [-8,3]){
   if(!ride)strip(-25,y,16,-25,y+4,16,-21,y+4,31,-21,y,31,ivory,1.15);
   const z=33.4+seat;
   strip(ride?-15:-20,y,z,ride?-3:4,y,z,ride?-3:4,y+4,z,ride?-15:-20,y+4,z,ivory);
  }
  if(!ride)b(-24,-17,15,5,13,5,'#fffdf0');
  fit(-14,-10,5,22,34,2,'#3b3f3d');
  // A folded transit across the rack, with a prism at the high end.
  for(const x of [-14,-10]){
   face([tr(x,-13,34+seat),tr(x,12,46+seat),tr(x,12,50+seat),tr(x,-13,38+seat)],ivory,1.12,false,1,-2);
   face([tr(x,3,35+seat),tr(x,10,48+seat),tr(x,13,47+seat),tr(x,6,35+seat)],ivory,1,false,1,-2);
  }
  fit(-15,8,8,7,45,8,'#b66a28');
  fit(-16,9,10,5,47,4,c.windup?'#fffac3':'#ffb22f');
  if(c.windup){
   const A=c.a+c.windup.side*1.92;
   const mark=(r,v)=>[c.x+r*Math.cos(A)-v*Math.sin(A),c.y+r*Math.sin(A)+v*Math.cos(A),.38];
   for(const d of [34,61,88])face([mark(d,-10),mark(d+16,0),mark(d,10),mark(d+5,0)],'#ffb638',1.2,true);
  }
 }
 if(!ride&&stage>=1){
  const X=c.type===2?-L+4:L*.43, Y=c.type===0?-W*.80:W*.22, Z=c.type===2?42.5:c.type===1?17.23:18.23;
  strip(X,Y,Z,X+9,Y-3,Z,X+14,Y+6,Z,X+3,Y+7,Z,stage>=2?'#272229':'#49363b',.89,.9);
  for(const y of [-W-.87,W+.87]){
   face([tr(-L+1,y,10.9),tr(-L+11,y,12.5),tr(-L+17,y,9.1),tr(-L+8,y,8.7)],'#36282e',1,false,.92,-2);
   face([tr(-L+3,y,12.2),tr(-L+11,y,13.2),tr(-L+16,y,10.2),tr(-L+11,y,11.7)],'#b2a2a0',1,false,.83,-2.1);
  }
 }
 // The torn sill exposes a dark seat, bare rails and shear tabs. The
 // opening follows the rake of the cab, including the van's tall door.
 if(!ride&&near&&torn&&eyeY*torn>0){
  const u0=tow||rig?.061:hatch?.456:.36;
  const low=van?2:ease(center,end,u0),high=van?19:ease(center,end,.94);
  const jamb=(u,v)=>van?tr(2+u*(18-v*5),torn*(W-1.55),17+14*v):sidePane(torn,ease(u0,.94,u),v,.45);
  const sill=(u,v)=>tr(ease(low,high,u),torn*(W+(coupe?2.05:.38)),7+v*(bottom-7));
  for(const edge of [jamb,sill]){
   pane(edge,0,0,1,.97,'#0e0d18',-5);
   pane(edge,0,0,.048,.96,'#a99e91',-6);
   pane(edge,.94,0,1,.94,'#746664',-6);
  }
  face([sill(0,1),sill(1,1),jamb(1,0),jamb(0,0)],'#171320',1,false,1,-6);
  pane(jamb,.12,.02,.42,.49,'#453747',-6);
  pane(jamb,.18,.49,.38,.68,'#594753',-6);
  pane(sill,.04,.05,.93,.18,'#a99783',-7);
  for(const v of [.28,.78])pane(sill,.85,v,1,v+.11,'#d2bca0',-7);
 }
 // Cracks follow the sloping glass surface in local vehicle coordinates.
 // The exposed door edge and loose bumper make heavy damage readable
 // from the chase camera as well as from the side.
 if(near&&hinged)looseDoor(c,hinged,paint,ride);
 // Scratches live on each vehicle's local body panels. Their positions are
 // stable in replays and remain attached through turns, camera changes and
 // reduced-motion rendering; only the tiny recent-hit spark animates.
 if(near&&c.panels){
  const panels=c.panels,marks=panels.marks||[];
  for(const sign of [-1,1]){
   const wear=sign<0?panels.left:panels.right;if(!(wear>.015))continue;
   const y=sign*(W-.55),k=Math.min(1,wear*1.25),x0=-L*.68+(sign<0?1:-1)*2;
   face([skin(x0,y,9),skin(x0+L*.56,y,9.1),skin(x0+L*.48,y,Math.min(24,13+k*5)),skin(x0-L*.04,y,Math.min(22,12+k*4))],'#25262d',.72,false,.24+.26*k,-1.4);
   for(let i=0;i<Math.min(4,Math.ceil(wear*5));i++){
    const x=x0+i*L*.105,span=2.2+((i*7+Math.round(wear*13))%5);
    face([skin(x,y+sign*.18,10+i*.8),skin(x+span,y+sign*.18,10.2+i*.8),skin(x+span*.82,y+sign*.18,10.7+i*.8)],i%2?'#bb8870':'#ded0b5',.8,false,.25+.28*k,-1.8);
   }
  }
  if(near)for(const mark of marks){
   const y=(mark.y<0?-1:1)*(W-.18),x=limit(mark.x,-L*.86,L*.86),z=limit(mark.z,7,Math.min(25,top));
   const span=limit(mark.size||3,2,6),tone=(mark.seed||0)%3===0?'#bb8069':'#c4b8a8';
   face([skin(x-span,y,z),skin(x+span*.8,y,z+.4),skin(x+span*.3,y,z+1.1)],'#25232b',.67,false,.68,-2.2);
   face([skin(x-span*.5,y+Math.sign(mark.y)*.12,z+.12),skin(x+span*.68,y+Math.sign(mark.y)*.12,z+.42),skin(x+span*.3,y+Math.sign(mark.y)*.12,z+.72)],tone,.92,false,.68,-2.4);
  }
  if(!quiet&&!calm&&near&&panels.sparkUntil>time&&Math.hypot(c.vx,c.vy)>18){
   const last=marks.at(-1);if(last){const x=limit(last.x,-L*.82,L*.82),y=(last.y<0?-1:1)*(W+.6),z=limit(last.z,8,Math.min(25,top));
    for(let i=0;i<3;i++){const t=((time*5.2+i/3+c.id*.19)%1),side=i%2?1:-1;
     face([tr(x+t*side*3,y,z+t*3),tr(x+t*side*5,y+side*.7,z+1+t*4),tr(x+t*side*7,y,z+2+t*3)],i%2?'#ff9f47':'#fff1b0',1,false,.8*(1-t),-3.2);
    }
    // A few tiny flakes inherit this car's paint, with one cool glass chip.
    for(let i=0;i<3;i++){const t=limit((time-(panels.sparkUntil-.28))/.28,0,1),phase=time*3.2+i*2.1+c.id;
     const xx=x+Math.sin(phase)*(.8+t*4),yy=y+Math.cos(phase)*(.7+t*1.4),zz=z+2+t*(2+i);
     face([tr(xx-1.1,yy,zz),tr(xx+.9,yy+.4,zz+.2),tr(xx+.3,yy,zz+1.25)],i===2?'#9ac8d0':paint,.87,false,(1-t)*.76,-3.3);
    }
   }
  }
 }
 const drop=stage===2?1:limit(((c.metal?.bumper||0)-.34)*2.3,0,1);
 if(near&&stage<3&&(stage>0||drop||c.metal?.glass>.12)){
  const glass=(u,v)=>hearse?tr(-L+v*.75,u*(W-4),16+v*11):van?tr(-L+.5,u*10,23+v*8):endPane(-1,u,v,.24);
  const crack=(u,v,U,V,width)=>{
   face([glass(u,v),glass(U,V),glass(U+width,V-.012)],'#b6c8cf',1.08,false,.83,-3);
  };
  if(!ride)for(const [u,v,U,V] of [[-.44,.54,-.76,.27],[-.44,.54,-.69,.86],[-.44,.54,.03,.76],[-.44,.54,-.06,.31],[-.44,.54,-.38,.89],[-.08,.69,.22,.83]]){
   crack(u,v,U,V,.025);
  }
  if(stage===2){
   if(!ride)face([glass(-.72,.32),glass(-.48,.54),glass(-.17,.47),glass(-.34,.30)],'#222333',1,false,.86,-4);
   // Jagged glass still clings to the frame around the punched-out pane.
   const shards=[[-.89,.2],[-.86,.68],[-.61,.54],[-.66,.92],[-.32,.74],[-.11,.9],[.06,.58],[.44,.74],[.29,.39],[.51,.21],[-.12,.28],[-.37,.13]];
   if(!ride)for(let i=0;i<shards.length;i++){
    const a=shards[i],b=shards[(i+1)%shards.length];
    face([glass(-.24,.46),glass(...a),glass(...b)],'#0b101d',1,false,1,-6);
    if(i%2===0)face([glass(...a),glass(...b),glass(a[0]*.92,a[1]+.045)],'#a0dce5',1,false,1,-7);
   }
  }
  if(drop){
   // One end stays on the body while the other scrapes the pavement.
   const wobble=calm?0:Math.sin(time*17+c.id)*.7;
   const tip=8-drop*(6-Math.max(0,wobble));
   const edge=ride?(barEnd>0?ride.hi[0]-1:ride.lo[0]+1):barEnd*(L+8);
   const loose=(u,d,z)=>tr(edge+barEnd*(d-u*(ride?3:6)),-W+2+u*(2*W-4),tip+(1+6*drop)*u+z);
   const [rim,bar,trim]=ride?looseBar[c.type].map(v=>v||c.paint||paintwork[c.type]):['#51434a','#827378','#d4b797'];
   face([loose(0,0,2),loose(1,0,2),loose(1,3,2),loose(0,3,2)],rim,.92,false,1,-3);
   face([loose(0,3,2),loose(1,3,2),loose(1,3,-1.8),loose(0,3,-1.8)],bar,1,false,1,-4);
   if(ride)for(const u of [0,1])face([loose(u,0,2),loose(u,3,2),loose(u,3,-1.8),loose(u,0,-1.8)],rim,.7,false,1,-3);
   if(ride&&c.type===5)for(let i=0;i<9;i++)face([loose((i+.1)/9,3.1,1.5),loose((i+.6)/9,3.1,1.5),loose((i+.4)/9,3.1,-1.3),loose((i-.1)/9+.012,3.1,-1.3)],trim,1,false,1,-5);
   else face([loose(0,3.1,1),loose(1,3.1,1),loose(1,3.1,.3),loose(0,3.1,.3)],trim,1,false,1,-5);
   if(!calm&&grounded&&drop>.84)scrape(c,loose(0,3,-1.7),time,'#ffc466');
  }
 }
 if(near&&dragging){
  // The muffler pivots on a surviving hanger. Only scrape on the road.
  const speed=Math.hypot(c.vx,c.vy),y=W*.42;
  const bounce=calm||!grounded?0:Math.abs(Math.sin(time*21+c.id))*Math.min(1,speed/155);
  const pipe=(t,i,r)=>{const a=i*TAU/8;return tr(ride?ride.lo[0]+14-15*t:-L+4-21*t,y+4*t+r*Math.cos(a),7.4-(5.9-bounce)*t+r*Math.sin(a));};
  for(let i=0;i<8;i++){
   const tube=(u,v,r,col)=>face([pipe(u,i,r),pipe(u,i+1,r),pipe(v,i+1,r),pipe(v,i,r)],col,.8+.25*Math.sin(i*TAU/8));
   tube(0,.44,1.1,'#7e7372');tube(.43,.83,2.15,'#b9a491');tube(.83,1,1.35,'#928588');
   tube(.46,.50,2.28,'#52494b');tube(.76,.8,2.28,'#52494b');
  }
  face(Array.from({length:8},(_,i)=>pipe(1,i,1.08)),'#16131e');
  if(!calm&&grounded)scrape(c,pipe(1,6,1.35),time,'#ffe89c');
 }
 if(m.panel&&!calm&&time-m.panel.at<1.4){
  const p=m.panel,t=time-p.at,d=(1-Math.exp(-2*t))*.5;
  const x=p.x+p.vx*d,y=p.y+p.vy*d,z=Math.max(p.floor+1,p.z+11+68*t-155*t*t);
  const a=p.a+p.side*d*10,spin=p.side*Math.min(t,.58)*13.5;
  const point=(u,v)=>[x+Math.cos(a)*u-Math.sin(a)*v*Math.sin(spin),y+Math.sin(a)*u+Math.cos(a)*v*Math.sin(spin),Math.max(p.floor+.75,z+v*Math.cos(spin))];
  const opacity=limit((1.4-t)*3,0,1);
  const metal=c.paint||paintwork[c.type];
  const part=(x,z,u,v,col)=>face([point(x,z),point(u,z),point(u,v),point(x,v)],col,1,false,opacity);
  part(-9,-4,9,4,metal);
  part(-9,4,-8,12,metal);part(8,4,9,12,metal);part(-8,11,8,12,metal);
  part(-8,4,8,5,'#c4b6a3');
  for(let i=0;i<5&&t<.55;i++){
   const X=x+Math.sin(i*4)*t*34,Y=y+p.side*(i+1)*t*8,Z=z+6+t*17-t*t*57;
   if(Z>p.floor+1)face([[X,Y,Z],[X+2,Y-1,Z+2],[X-2,Y+1,Z+1]],'#97ced8',1,false,opacity);
  }
  face([point(-10,-4),point(9,-4),point(10,-5),point(-9,-5)],'#dfc68d',1,false,opacity);
 }
 if(near&&stage===2&&!calm&&grounded&&Math.hypot(c.vx,c.vy)>65){
  // Short lived fragments use a local ballistic approximation and never
  // modify the car or simulation. Cap the count independently of frame rate.
  for(let i=0;i<3;i++){
   const t=(time*1.45+i/3+c.id*.17)%1,side=i%2?1:-1;
   const x=-L-3-t*21,y=side*(W+3+t*8),z=10+t*12-16*t*t;
   const spin=time*7+i*2,dx=Math.cos(spin)*3,dy=Math.sin(spin)*3;
   face([tr(x-dx,y-dy,z),tr(x+dx,y+dy,z+1),tr(x+dy,y-dx,z+3)],i===1?'#96b4bd':paint,.94,false,1,-2);
  }
 }
 if(soft&&stage&&stage<3&&!quiet&&Math.hypot(c.x-cam.x,c.y-cam.y)<(stage>1?1300:700)){
  const from=tr(DENTS[c.type][0]>0?L*.5:-L*.45,DENTS[c.type][2]*4,19),weak=hp<.2;
  trail(c,from,stage>1?(calm?5:9):4,stage>1?1.7:1.1,stage>1?{rise:34,spread:9,from:8,to:weak?44:34,tint:weak?[.19,.175,.185]:[.34,.325,.345],alpha:c.id===viewId?.42:.9}:{rise:26,spread:6,from:5,to:19,tint:[.62,.62,.66],alpha:c.id===viewId?.2:.34});
  if(weak&&!(c.burning>0))blaze(from,2,8,1.05*(calm?.6:1),{wide:4,pull:4,seed:c.id,floor:-99});
 }
 if(!soft&&near&&stage===1){
  // A light trail precedes the dark smoke of a critically damaged car.
  for(let i=0;i<2;i++){
   const t=((quiet?0:time)*.67+i/2+c.id*.13)%1,p=tr(-L*.30-t*11,0,22+t*30),r=2+t*5;
   const puff=Array.from({length:6},(_,j)=>{const a=j*TAU/6;return [p[0]+R[0]*r*Math.cos(a),p[1]+R[1]*r*Math.cos(a),p[2]+r*Math.sin(a)];});
   face(puff,'#727071',1,false,.17*(1-t));
  }
 }
 if(stage>=2){
  // Visible torn lip and its raw metal edge, not extra collision or another HP bar.
  const end=c.type===2?-L+2:L-2, y=c.type===0?-W+2:W-3, z=c.type===2?36:c.type===1?17:18, dir=c.type===2?-1:1;
  if(!ride)face([skin(end-6*dir,y-3,z-3),skin(end+3*dir,y,z+2),skin(end+1*dir,y+4,z-4)],'#251f29',.93,false,1,-4);
  if(!ride)face([skin(end-6*dir,y-3,z-3),skin(end+3*dir,y,z+2),skin(end*1.01,y+1,z+1)],'#997e77',.89,false,1,-6);
  if(near&&!soft)for(let i=0;i<6;i++){
   const phase=((quiet?0:time)*(stage===3?.62:.91)+i/6+c.id*.13)%1, z=18+phase*51, x=9-phase*25, y=Math.sin(6*phase+c.id)*7;
   const center=tr(x,y,z),radius=2+phase*10, rr=R;
   const smoke=Array.from({length:7},(_,j)=>{const a=j*TAU/7;return [center[0]+rr[0]*Math.cos(a)*radius,center[1]+rr[1]*Math.cos(a)*radius,center[2]+Math.sin(a)*radius];});
   face(smoke,i%2?'#5f5756':'#3e3a42',1,false,.29*(1-phase));
  }
 }
 if(!ride&&c.type===0){
  // Rear deck breaks into shoulder and ducktail rather than a slab-on-posts wing.
  polyBox([tr(-L+1,-W+3,15),tr(-L+8,-W+3,15),tr(-L+8,W-3,15),tr(-L+1,W-3,15),tr(-L+1,-W+3,20),tr(-L+8,-W+4,18),tr(-L+8,W-4,18),tr(-L+1,W-3,20)],paint);
  b(-L-1,-W+4,1.2,W*2-8,12,3,'#48303b');b(-L-1.6,-4,1.4,8,10,3,'#e1d2af');
  if(stage<2)b(L*.35,-1.4,L*.51,2.8,18.15,.5,'#bb9885');
 }
 if(!ride&&c.type===1)b(-L-2.6,-W+2,1.7,W*2-4,6.8,5,'#201c27');
 // Recessed optics sit inside a continuous tail panel above the bumper.
 const lamp=c.hp>0?'#ffedd3':'#68616b';
 if(!ride&&!rig){
  const nosePanel=(y,z)=>tr(L+1.14,y,z);
  b(L-3,-W+2.1,4,W*2-4.2,10.5,5,'#211d2b');
  if(eyeX>L-5){
   if(hearse)for(let y=-7;y<=7;y+=1.4)pane(nosePanel,y,10.6,y+.55,15.24,'#c9c5c9',-3);
   else for(const z of [11.3,12.7,14.1])pane(nosePanel,-W+9,z,W-9,z+.4,'#736b72',-3);
   const chin=(y,z)=>tr(L*1.05+.1,y,z);
   pane(chin,-W+5,6.9,W-5,9.68,'#211e2a');
   pane(chin,-W+5,8,W-5,8.35,'#5b545b',-3);
   if(tow)b(L+1.5,-4,2.1,8,7,2.8,'#211f26');
   if(coupe)b(L-2,-W+1,4,2*W-2,5.35,.96,'#272431');
  }
  for(const d of [-1,1]){
   const y=d*(W-5.5),cracked=stage>=2&&(coupe&&d<0||tow&&d>0),lampBroken=!!(brokenLamps(c)&(d<0?1:2));
   if(hatch||hearse){
    for(const u of [y-1.57,y+1.57]){
     const disk=(r,o,col)=>face(Array.from({length:10},(_,j)=>tr(L+o,u+r*Math.cos(j*TAU/10),13+r*Math.sin(j*TAU/10))),col);
     disk(1.78,1.2,'#998e88');disk(1.38,1.26,lampBroken?'#241f25':lamp);
     if(lampBroken){face([tr(L+1.4,u-2.4,11),tr(L+1.4,u+.7,10.5),tr(L+1.5,u+2.1,14.7),tr(L+1.5,u-1.1,15)],'#65575a',.86,false,.78,-4);}
    }
   }else{
    b(L-.2,y-2.8,1.5,5.6,coupe?12.35:11.5,coupe?2.1:3.4,cracked||lampBroken?'#473941':lamp);
    if(!cracked&&!lampBroken&&eyeX>L-5)pane((u,v)=>tr(L+1.34,u,v),y-.17,11.5,y+.17,14.9,c.highBeam?'#fff2a2':'#444053',-3);
    if(lampBroken){
     const shards=[[-2.6,11.6],[-1.4,11.2],[.4,11.7],[2.6,12],[2.1,14.1],[.1,14.5],[-2.5,13.8]];
     for(let i=0;i<shards.length;i++){const a=shards[i],b=shards[(i+1)%shards.length];face([tr(L+1.55,y+a[0],a[1]),tr(L+1.55,y+b[0],b[1]),tr(L+1.3,y,b[1]+.5)],i%2?'#758b91':'#1a1921',.92,false,.8,-5);}
    }
   }
   b(L-.2,y+d*2.85-.4,1.48,.8,11.9,2.2,c.hp?'#ffa73f':'#473941');
  }
 }
 if(!ride&&!coupe)b(-L-2.55,-W+2,4.3,W*2-4,10,6.6,hearse?'#241a32':rig||tow?'#312933':paint);
 const plate=ride?(u,v)=>tr(ease(ride.plate[0],ride.plate[1],(v-11.2)/2.96)-.5,u,v+ride.plate[2]-12.68):(u,v)=>tr(-L-2.93,u,v);
 if(stage<3){
  if(ride)pane(plate,-4.75,10.75,4.75,14.6,'#201e2a',0);
  else b(-L-2.82,-4.75,.68,9.5,10.7,3.95,'#201e2a');
  if(gpu?.panel&&fullMap)gpu.panel([plate(-4.22,14.16),plate(4.22,14.16),plate(4.22,11.2),plate(-4.22,11.2)],c.plate?'plate:'+c.plate:c.type,NEAR);
  else{
   pane(plate,-4.22,11.2,4.22,14.16,'#ddcdb5',-4);
   pane(plate,-2.9,12.16,2.9,13.14,'#474451',-5);
  }
 }
 if(!ride&&bus){
  b(-L-1,-W+2,4,W*2-4,top-4,4,'#e9debe');
  for(const d of [-1,1])for(const side of [10,14])b(-L-1.4,d*side-1.3,1.8,2.6,top-3.8,2.6,c.stopPaddle>0?'#ffb50d':'#ad1624');
 }
 const rearAxle=rear;
 if(!ride&&near&&stage<3){
  const rear=(u,v,d=0)=>tr(-L-2.64-d,u,v);
  function band(y,z,w,h,col,d=0,lit=false){
   face([rear(y,z,d),rear(y+w,z,d),rear(y+w,z+h,d),rear(y,z+h,d)],col,1,false,1,-3-d,lit);
  }
  // Each tail uses a different lens and bezel, with a shared brake state.
  const glow=m.brakes?'#ffbd8a':'#ff2446';
  if(!coupe){
   band(-W+1.25,9.38,W*2-2.5,.62,hearse?'#ded0c1':'#867a77');
   band(-W+1.25,6.25,W*2-2.5,.54,'#141621');
   if(!tow)band(-6.5,6.8,13,1.8,'#16141f');
   for(const d of [-1,1]){
    const u=d*(W-5.6);
    if(tilt){
     band(u-4,11,8,4,'#241621',.05);
     for(let j=0;j<4;j++)band(u-3.7+j*1.95,11.8,1.55,2.3,stage>=2&&d>0&&j>1?'#511b24':glow,.16,true);
    }else if(tow||rig){
     band(u-3.8,10.6,7.6,5.4,'#191925',.05);
     for(const off of [-1.75,1.75]){
      const disk=(r,z,col,lit)=>face(Array.from({length:10},(_,i)=>rear(u+off+Math.cos(i*TAU/10)*r,13.35+Math.sin(i*TAU/10)*r,z)),col,1,false,1,-4-z,lit);
      disk(1.57,.14,'#a69283',false);disk(1.24,.22,glow,true);
     }
    }else if(hearse||van){
     const j=d*(W-4);
     band(j-1.61,10.55,3.22,hearse?10.6:7.8,'#242131',.05);
     band(j-1.12,11.08,2.24,hearse?7.65:4.85,glow,.14,true);
     band(j-1.12,hearse?19.16:16.35,2.24,1.23,'#ffb872',.19,true);
     band(u-1.1,7,2.2,1.25,'#ccbab3',.12);band(u-.86,7.2,1.72,.79,'#17151c',.17);
    }else{
     band(u-3.55,10.9,7.1,4.95,'#301a2a',.04);
     band(u-3.1,11.4,6.2,2.18,glow,.14,true);
     band(u-3.1,14,6.2,1.28,'#ff9242',.14,true);
    }
   }
  }
  for(const side of [-1,1]){
   if(side!==torn){
    const y=side*(W+1.25);
    b(end-6,y-1.8,3.5,3.6,19,2.5,'#242333');
    b(end-6.14,y-1.42,.18,2.84,19.45,1.64,'#8ea6b6');
    b(end-4,Math.min(side*(W-3.7),y),1.1,5,19,.8,'#37313a');
   }
   if(side!==torn)b(-L*.30,side*(W+.4)-.34,L*.6,.68,8.1,1.1,'#a58e7b');
   else b(-L*.30,side*(W+.72)-.34,L*.6,.68,7,1.2,'#8e786a');
  }
  if(c.type===0){
   // Offset pit stripes continue over the roof, rear deck and ducktail.
   for(const [y,width,col] of [[1.4,3.3,'#311d31'],[5.3,.8,'#ffe7aa']]){
    b(rearAxle,y,front-rearAxle,width,top+1.12,.14,col);
    b(-21,y,9,width,18.03,.14,col);
    face([tr(-28.1,y,20.1),tr(-21,y,18.16),tr(-21,y+width,18.16),tr(-28.1,y+width,20.1)],col,1,false,1,-3);
    face([tr(-28.11,y,15.4),tr(-28.11,y,20.13),tr(-28.11,y+width,20.13),tr(-28.11,y+width,15.4)],col,1,false,1,-3);
   }
   b(-L-.34,-12.6,1.3,25.2,19.96,.45,'#332839');
   b(-L-.76,-4,1,8,19.11,.64,m.brakes?'#fff9c7':'#f8344b');
   for(let i=0;i<5;i++){
    const k=.13+i*.17,x=ease(center,rearAxle,k)-.45,z=ease(bottom,top,k),a=ease(base,roof,k);
    b(x,-a,.38,a*2,z+.45,.43,'#212336');
   }
   for(const side of [-1,1]){
    const u=side*9.7;
    band(u-3.7,12.1,7.4,4,'#291926');
    for(let i=-1;i<=1;i++){
     if(stage&&side===1&&i<1)continue;
     band(u+i*2.24-.88,12.9,1.76,2.46,m.brakes?'#ffcd8e':'#ff3047',.08,true);
     band(u+i*2.24-.88,14.64,1.76,.43,'#ffbb91',.11,true);
    }
    for(const r of [1.62,1.13]){
     const end=Array.from({length:10},(_,i)=>rear(side*10+Math.cos(i*TAU/10)*r,6.8+Math.sin(i*TAU/10)*r,1-r*.18));
     face(end,r>1.2?'#bcaca4':'#17121b',1,false,1,-6+r);
    }
   }
   band(-7,6.7,14,1.4,'#241c27',.11);
   for(let y=-6;y<=6;y+=2)band(y,6.2,.37,2.4,'#615762',.2);
  }else if(c.type===1){
   for(const y of [-15,-9,-3,3,9])face([rear(y,7,.2),rear(y+3,7,.2),rear(y+5.6,10.3,.2),rear(y+2.6,10.3,.2)],'#f7be52',1,false,1,-4);
   for(const y of [-12,7])b(-2,y,4,5,29,2,'#362932');
   for(const side of [-1,1]){
    const lit=quiet||side*Math.sin(time*8)>.05;
    b(-2,side*9-2,4,4,31,2,lit?'#ffcf6a':'#b66934');
    if(lit)gpu?.halo(tr(-2,side*9,32),12,'#ff9b36',.68);
   }
   if(stage<2){
    b(-36,-1.2,2,2.4,23,5,'#918176');
    b(-36,-1,2,4.6,22,1.3,'#d6b581');b(-36,2.5,2,1.2,22,3,'#d6b581');
   }
  }else if(van){
   // Rear windows and marker lights follow the slant of the cargo roof.
   const door=(u,v)=>skin(-L+.85+Math.max(0,v-31)/6,u,v);
   for(const y of [-11.1,1.1]){
    windowPane(door,y,y+10,23.3,30.8);
    pane(door,y,21.5,y+4,22.2,'#443440');
    pane(door,y+1,21.8,y+4,22.2,'#e5d9bf',-3);
    pane(door,y,18,y+10,20.3,'#69d1be');
   }
   for(let i=0;i<5;i++)b(-23+i*3,-7,1.5,14,41,.42,'#564e5b');
   pane(door,-.32,17,.32,31,'#40313e',-3);
   for(const y of [-9,-5,-1,3,7])pane(door,y,33.6,y+2,34.8,'#ffb36c',-3);
  }else if(hearse){
   band(-W+2,15.38,W*2-4,.64,'#e3ceac',.1);
   band(-5.5,16.55,11,.65,'#c8adb9',.13);
   band(-1.9,16,3.8,1.62,'#553375',.2);
   band(-1.3,16.3,2.6,.94,'#a8faff',.25,true);
  }else if(rig){
   band(-W+1.5,6.3,W*2-3,3.25,'#1b1b25',.04);
   for(let u=-16;u<15;u+=4)face([rear(u,6.4,.1),rear(u+2,6.4,.1),rear(u+4,9.4,.1),rear(u+2,9.4,.1)],'#f2b44c',1,false,1,-4);
   for(const d of [-1,1])b(-L-3,d*10-1.2,2.6,2.4,5,4.7,'#be5732');
  }else if(hatch){
   band(-10,16,20,1.3,'#363438');
   for(let y=-8;y<9;y+=2)band(y,16,.92,1.34,'#f6c063',.08);
   b(-24,-11,1.1,22,32,.57,'#30252a');
   for(const d of [-1,1])b(-22,d*9.4-.5,4,1,30.3,3.1,'#382e30');
   for(const y of [-5,-2])b(rearAxle,y,front-rearAxle,1.5,top+1.14,.2,'#edc369');
  }
 }
 // The chase camera sees the tail first. Split the right lamp and expose
 // bare metal on a second hit stage, independent of the smoke animation.
 if(!ride&&chapter&&stage>0&&stage<3){
  const rear=(u,v)=>tr(-L-2.7,u,v);
  const scar=(points,color,layer=0)=>face(points.map(([u,v])=>rear(u,v)),color,1,false,1,-5-layer);
  scar([[W-10,10],[W-8,16],[W-4,14],[W,17],[W-1,10]],'#211921');
  scar([[W-10,10],[W-8,13],[W-5,13],[W-3,11]],'#fe8463',1);
  if(c.type===2)scar([[4,31],[10,29],[8,26],[13,23],[7,24],[5,20],[4,26],[1,28]],'#191a26');
  if(stage===2){
   scar([[-W+3,7],[-5,10],[1,8],[W,10],[W-3,3],[2,5],[-4,3]],'#24242e',1);
   scar([[-W+3,7],[-5,10],[1,8],[W,10],[0,6],[-6,8]],'#c6b9a8',2);
  }
 }
 }
 // Tidebreaker carries a marine radar and a pair of rescue beacons on
 // the wagon's own chassis. All fittings follow its lean, grade and suspension.
 if(c.bossKind==='tide'&&c.hp>0){
  const steel='#263842',trim='#ddded0',teal=c.bossAct?'#ccfff7':'#25dfd4';
  for(const d of [-1,1]){
   const y=d*13;
   for(const x of [-15,5])b(x,y-1.1,3,2.2,26,10,steel);
   b(-17,y-1.5,27,3,36,1.6,trim);
   b(-7,y-3,6,6,39,5,teal);
   b(-7.4,y-3.4,6.8,6.8,44,1.1,steel);
   // Orange and white fenders along the doors.
   b(-11,d*18-1.7,24,3.4,9,5,steel);
   for(let i=0;i<5;i++)b(-10+i*4.5,d*19-1.5,4.3,3,10,5,i%2?trim:'#ff6829');
  }
  b(-7.5,-17,7,34,37.6,1.4,steel);
  b(-5.7,-1.6,3.4,3.2,39,11,trim);
  b(-6,-2,4,4,50,2.2,steel);
  const a=quiet||calm?0:time*2.7,dx=Math.cos(a),dy=Math.sin(a);
  const sweep=(u,v,z)=>tr(-4+u*dx-v*dy,u*dy+v*dx,z);
  polyBox([sweep(-14,-1.3,52.2),sweep(14,-1.3,52.2),sweep(14,1.3,52.2),sweep(-14,1.3,52.2),
   sweep(-14,-1.3,55),sweep(14,-1.3,55),sweep(14,1.3,55),sweep(-14,1.3,55)],trim,[.7,.85,.9,.8,1]);
  for(const d of [-1,1])gpu?.halo(sweep(d*13,0,54),5,d>0?'#ff632a':teal,.44,true);
 }
 if((whole||c.bossKind==='tide')&&c.hp>0)bossGlow(c,time,quiet||calm,tr);
 const crowned=c.hp>0&&scene?.crown?.id===c.id&&!(c.cloak>0);
 if(crowned)crownModel(tr,top,quiet||calm?0:time,L,W,c.id===viewId);
 // A strapped roof canister. Each square goes dark as its part of the fuse burns.
 const fuse=scene?.fuse,carrying=fuse&&!fuse.done&&fuse.holder===c.id;
 if(c.hp&&carrying){
  const z=top+1,phase=quiet||calm?0:time;
  const left=limit((fuse.end-time)/fuse.span,0,1);
  b(-13,-11,22,22,z-2,4,'#252535');
  for(const side of [-1,1]){
   b(-12,side*8-2.5,20,5,z+2,7,'#e73c16');
   for(const end of [-10,4])b(end,side*8-2.7,2,5.4,z+2,7.3,'#f8b82c');
  }
  b(-10,-5,17,10,z+2,11,'#3a3034');
  b(-13,-11,2.5,22,z+2,9,'#100f12');
  for(let i=0;i<5;i++)b(-13.4,-9.5+4*i,.6,3,top+5,5,i<Math.ceil(left*5)?'#ff8a28':'#671c16');
  b(-6,-3,8,6,z+13,3,'#ffe766');
  gpu?.halo(tr(-2,0,z+16),20,'#ff471b',.6+.18*Math.sin(phase*10),true);
  powerBand(tr,L+10,W+9,3,2.1,'#ff4c1f',.72,phase*2,3);
  if(!calm&&!quiet)for(let i=0;i<7;i++){
   const t=(phase*2.8+i/7)%1,y=Math.sin(i*5.7)*t*19;
   const spark=k=>tr(-2-k*26,y,z+16+k*29-k*k*24);
   additiveFace([spark(t),spark(Math.max(0,t-.14)),tr(-2-t*26,y+1,z+17+t*29-t*t*24)],'#ffd14d',1-t);
  }
 }
 if(c.hp&&c.safeUntil>time){
  for(const z of [3,17,30])powerBand(tr,L+8,W+8,z,2,'#74ffdb',.56,quiet||calm?0:time*2+z,3);
 }
 if(c.wing!==undefined&&c.hp>0){
  // The drone rides over the shoulder and tips toward its next shot.
  const t0=quiet?0:time,dx=-16+3*Math.sin(t0*1.7),dy=26+2.5*Math.cos(t0*2.1),dz=50+2.4*Math.sin(t0*3.3);
  drawKit('wingman',(x,y,z)=>tr(x+dx,y+dy,z+dz),[eyeX-dx,eyeY-dy,eyeZ-dz],1);
  gpu?.halo(tr(dx,dy,dz-2),17,'#58d8ff',.5,true);
 }
 const gone=Math.hypot(c.x-cam.x,c.y-cam.y);
 if(soft&&c.hp<=0&&gone<1700&&!(c.blastAt<time-4)){
  // The fire settles from a blaze to a few stubborn flames. Its smoke stands
  // over the streets, so a wreck can be read from a long way off.
  const age=scene?.time-(Number.isFinite(c.born)?c.born:scorchMap.get(scene)?.down[c.id]?.t??-30),left=.45+.55*Math.exp(-age/9),k=calm?.62:1,high=root.LCRCars?.[c.type]?.hi[2]??28,seat=tr(c.metal?.hood>.42?L*.54:-2,0,high*.52);
  gpu.halo(tr(5,0,24),50,'#f56928',.42*left*k,true);
  if(gone<900){
   blaze(seat,calm?3:5,25*(.62+.38*left),1.15*(.55+.45*left)*k,{wide:14,pull:9,quiet,seed:c.id,floor:(c.roadZ||0)-6});
   blaze(tr(L*.62,-4,15),2,13,1.05*(.5+.5*left)*k,{wide:4,quiet,seed:c.id+7,floor:(c.roadZ||0)-6});
  }
  const n=gone<900?(calm?6:10):5,life=3.6;
  for(let i=0;i<n;i++){
   const beat=(quiet?.4:time)/life+i/n,ph=beat%1,j=Math.floor(beat)*3+i+c.id*13,lit=Math.max(0,1-ph*5);
   gpu.puff(SMOKE,5+ph*42,seat[0]+(chance(j)-.5)*12+ph*ph*58,seat[1]+(chance(j+.5)-.5)*12-ph*ph*28,seat[2]+14+ph*165,20+ph*62,chance(j+.2)*TAU,
    .175+.34*lit*left,.158+.10*lit*left,.172,1.1*Math.min(1,ph*8)*(1-ph*ph)*(1-ph*.35)*(.62+.38*left),0,c.roadZ||0);
  }
 }
 if(!soft&&c.hp<=0&&gone<820&&!(c.blastAt<time-4)){
  gpu?.halo(tr(5,0,26),54,'#f56928',.58,true);
  for(let i=0;i<9;i++){
   const ph=((quiet?.3:time)*1.4+i/9+c.id*.17)%1;
   const x=(i%5-2)*6,y=Math.sin(ph*8+i)*6,z=14+ph*42,r=(7+8*(1-ph));
   const a=[tr(x-r*.55,y,z),tr(x+r*.55,y,z),tr(x,y+Math.sin(ph*12)*3,z+r*1.8)];
   additiveFace(a,i%3?'#ff7524':'#ffe168',.78*(1-ph*.55));
  }
  for(let i=0;i<8;i++){
   const ph=((quiet?.2:time)*.52+i/8+c.id*.11)%1;
   const center=tr(4-ph*18,Math.sin(ph*5+i)*8,26+ph*82),radius=5+ph*20;
   const smoke=Array.from({length:7},(_,j)=>{const a=j*TAU/7;return [center[0]+R[0]*Math.cos(a)*radius,center[1]+R[1]*Math.cos(a)*radius,center[2]+Math.sin(a)*radius];});
   face(smoke,i%2?'#363034':'#201c22',1,false,.42*(1-ph));
  }
 }
 if(c.hp>0&&c.burning>0){
  const spread=limit((c.fireAge||0)/2.2,0,1),engineFire=(c.metal?.hood||0)>.38||spread<.55;
  const burnX=L*(.58-.48*spread),burnZ=16+6*spread,heat=c.id===viewId?.66:1;
  gpu?.halo(tr(burnX,0,burnZ),engineFire?54:46,'#ff5d28',engineFire?.58:.52,true);
  if(soft){
   blaze(tr(burnX,0,engineFire?24:(root.LCRCars?.[c.type]?.hi[2]??26)*.62),calm?3:engineFire?9:7,(engineFire?25:19)*heat,1.1*heat*(calm?.62:1),{wide:engineFire?23:18,pull:engineFire?20:17,quiet,seed:c.id+3,floor:-99});
   if(spread>.28)blaze(tr(L*.58,0,19),calm?2:4,(14+spread*6)*heat,.9*heat,{wide:10,quiet,seed:c.id+13,floor:-99});
   if(!quiet)trail(c,tr(burnX-6,0,engineFire?24:26),calm?4:6+Math.floor(spread*5),1.3+spread*.6,{rise:43+20*spread,spread:10+7*spread,from:10,to:37+22*spread,tint:[.18,.16,.165],alpha:(c.id===viewId?.28:.61)*(1+spread*.6)});
  }else
  for(let i=0;i<7;i++){
   const ph=((quiet?.3:time)*2.4+i/7+c.id*.21)%1;
   const x=(i%4-1.5)*9,y=((i%2)-.5)*14,z=15+ph*34,r=6+5*(1-ph);
   additiveFace([tr(x-r*.6,y,z),tr(x+r*.6,y,z),tr(x,y,z+r*1.9)],i%2?'#ff6d24':'#ffe168',.78*(1-ph*.45));
  }
  if(!quiet&&!soft)for(let i=0;i<4;i++){
   const ph=(time*.9+i/4)%1,center=tr(-6-ph*16,Math.sin(ph*6+i)*7,25+ph*48),rad=4+ph*11;
   const smoke=Array.from({length:6},(_,j)=>{const a=j*TAU/6;return [center[0]+R[0]*Math.cos(a)*rad,center[1]+R[1]*Math.cos(a)*rad,center[2]+Math.sin(a)*rad];});
   face(smoke,'#382c2c',1,false,.3*(1-ph));
  }
 }
 if(c.hp>0&&c.frozen>0){
  gpu?.halo(tr(0,0,18),48,'#6cf2ff',.48,true);
  for(let i=0;i<6;i++){
   const ang0=i*TAU/6,rx=Math.cos(ang0)*L*.82,ry=Math.sin(ang0)*W*.92,h=28+(i%2)*10;
   face([tr(rx-5,ry-5,4),tr(rx+5,ry+5,4),tr(rx*.55,ry*.55,h)],i%2?'#7cf3ff':'#d8fbff',1.15,false,.58,-3,true);
  }
 }
 if(c.hp>0&&c.shield>0){
  const phase=quiet||calm?0:time,pulse=.64+.15*Math.sin(phase*5);
  const strength=(calm?.58:1)*(.38+.62*limit(c.shield/.42,0,1));
  gpu?.halo(tr(0,0,18),58,'#6af6ff',.32*pulse*strength,true);
  if(fxLevel<2&&(c.id===viewId||Math.hypot(c.x-cam.x,c.y-cam.y)<520))shieldCells(tr,L,W,phase,strength);
  for(const zh of [4,27]){
   const b=zh===4?.94:.89;
   powerBand(tr,(L+10)*b,(W+10)*b,zh,1.18,'#76f7ff',.54*pulse*strength,phase*(zh===4?-1.6:1.6),3);
  }
 }
 if(c.hp>0&&c.overdrive>0){
  const pulse=.6+.3*Math.sin((quiet?0:time)*13);
  gpu?.halo(tr(0,0,19),62,'#ffd84d',.42*pulse,true);
  powerBand(tr,L+8,W+8,9,2,'#ffd84d',.62*pulse,-(quiet?0:time)*3,2);
 }
 if(c.hp>0&&c.ramBoost>0){
  gpu?.halo(tr(-L-10,0,12),48,'#ff7d26',.8,true);
  additiveFace([tr(-L,-10,12),tr(-L-38,0,10),tr(-L,10,12),tr(-L,0,18)],'#ff9a38',.88);
 }
 if(c.hp>0&&c.cloak>0){
  const pulse=.45+.25*Math.sin((quiet?0:time)*9);
  gpu?.halo(tr(0,0,18),56,'#b68cff',.36*pulse,true);
  powerBand(tr,L+9,W+9,14,2.2,'#c7a4ff',.5*pulse,(quiet?0:time)*1.2,4);
 }
 if(c.hp>0&&c.juggernaut>0){
  const pulse=.6+.28*Math.sin((quiet?0:time)*10);
  gpu?.halo(tr(0,0,19),62,'#ff9b38',.44*pulse,true);
  powerBand(tr,L+10,W+10,11,2.4,'#ffb24d',.46*pulse);
 }
 if(c.hp>0&&c.boss){
  const pulse=.65+.3*Math.sin((quiet?0:time)*7);
  gpu?.halo(tr(0,0,58),46,'#ff3c4f',.56*pulse,true);
  gpu?.halo(tr(0,0,62),26,'#ffd84d',.65*pulse,true);
 }
 if(c.hp>0&&c.empStall>0){
  gpu?.halo(tr(0,0,22),42,'#a47eff',.52,true);
  for(let i=0;i<4;i++){
   const ang0=(quiet?0:time*9)+i*TAU/4;
   additiveFace([tr(Math.cos(ang0)*12,Math.sin(ang0)*10,14),tr(Math.cos(ang0)*24,Math.sin(ang0)*18,24),tr(Math.cos(ang0+.2)*14,Math.sin(ang0+.2)*12,26)],'#70f3ff',.8);
  }
 }
 if(!ride&&c.hp>0&&(c.metal?.hood||0)>.62){
  const open=limit((c.metal.hood-.62)/.35,0,1),bayZ=11+open*1.8;
  b(L*.34,-W*.59,L*.48,W*1.18,8.1,2.7,'#181820');
  b(L*.37,-W*.31,L*.29,W*.62,bayZ,4.2,'#5b5350');
  b(L*.41,-W*.22,L*.22,W*.44,bayZ+4,2.1,'#28262d');
  for(let i=0;i<4;i++){
   const x=L*.35+i*L*.055;b(x,-W*.30,2.2,W*.60,bayZ+6,1.3,i%2?'#a89072':'#3b3a40');
  }
  if(c.burning>0&&!quiet){
   const ember=tr(L*.49,0,bayZ+8);gpu?.halo(ember,32,'#ff672c',.30*open,true);
   for(let i=0;i<3;i++){
    const phase=(time*1.9+i/3+c.id*.11)%1,x=L*.4+phase*L*.12,y=Math.sin(phase*7+i)*W*.18,z=bayZ+8+phase*48,r=1.5+phase*1.5;
    additiveFace([tr(x-r,y,z),tr(x+r,y,z),tr(x,y+r,z+r*2)],i%2?'#ff742a':'#ffd267',(1-phase)*.56*open);
   }
  }
 }
 if(chapter&&c.hp>0&&!whole)weaponPods(c,time,quiet||calm,near,W,tr,b);
 if(c.hp>0&&c.visualFire>time&&c.visualGun!=='remote'){
  const col=gunInk(c.visualGun),dir=c.visualRear?-1:1,at=tr(dir*(L+8),0,15);
  const cold=c.visualGun==='rail'||c.visualGun==='breaker'||c.visualGun==='freeze';
  gpu?.halo(at,24,col,.88);
  if(soft&&!quiet&&!calm){
   const j=Math.floor(time*34)+c.id*7;
   gpu.puff(BLAST,2+chance(j)*5,at[0],at[1],at[2]+3,13+chance(j+.5)*5,chance(j+.2)*TAU,...(cold?[.25,.85,1]:[.5,.42,.4]),.22,cold?-1.5:1.35,-99);
  }
  additiveFace([tr(dir*(L+2),-2.6,14.5),tr(dir*(L+21),0,15),tr(dir*(L+2),2.6,14.5)],col,calm?.45:.92);
 }
 // Onslaught uses the same visible car names as a regular fight.
 if(c.id!=null&&c.id!==viewId&&scene?.onslaught&&c.cloak>0)return;
 if(c.hp>0&&c.id!=null&&c.id!==viewId&&!cam.replay&&(fuse||scene?.matchRules)&&!c.tow&&!c.windup&&!c.chargeUp){
  const returning=c.safeUntil>time;
  const payback=!cam.guest&&scene.matchRules?.drivers[viewId]?.foe===c.id,rematch=!cam.guest&&scene.rematch===c.id;
  if(c.cloak>0&&scene.matchRules)return;
  const series=!cam.guest&&root.LCRSignal?.focus(scene)===c;
  const flag=payback?'PAYBACK  ':rematch?'REMATCH  ':series?(scene.air.tied?'1–1  ':'VS  '):c.vendetta&&!cam.guest?'× ':'';
  const teammate=root.Wreck?.allies?.(scene,viewId,c.id);
  const friend=!!scene?.humans?.includes(c.id);
  const name=teammate?'ALLY  '+c.spec.name.toUpperCase():carrying?'FUSE':returning?'PROTECTED':(friend?'◆ ':'')+flag+(c.rivalName||c.spec.name).toUpperCase();
  const final=!!scene?.duel&&(scene.humans?scene.cars?.find(q=>q&&q.id!==viewId&&(q.hp>0||q.backAt))?.id===c.id:scene.duel.id===c.id);
  const focus=carrying||final||crowned||payback||rematch||series;
  const color=teammate?'#6af5df':carrying?'#ff8451':returning?'#7affd2':friend?'#6cb4ff':crowned?'#ffdf4a':payback?'#ff9364':rematch?'#6efff4':series?'#f4abff':final||c.vendetta?'#ffcb4f':'#ffd5cb';
  sign(name+(c.returns?'  +'+c.returns:''),c.x,c.y,lift+top+(carrying||crowned?34:15),color,focus?.86:.59,props,focus?1100:670,fuse?undefined:hp,36,false,c.id);
  }else if(c.hp>0&&c.id!=null&&c.id!==viewId&&!cam.replay&&scene?.eventId){
  const ally=root.Wreck?.allies?.(scene,viewId,c.id),rank=scene.race?.standings.indexOf(c.id)+1;
  const tag=ally?'ALLY  ':rank?rank+'. ':'';
  if(!(c.cloak>0))sign(tag+(c.rivalName||c.spec.name).toUpperCase(),c.x,c.y,lift+top+17,ally?'#7dfbd6':'#ffd2b8',.68,props,730,hp,36,false,c.id);
 }else if(c.hp>0&&c.id!=null&&c.id!==viewId&&!cam.replay)sign(c.tow?'TOW LOCK':c.chargeUp?'RAM CHARGE!':c.windup?(c.windup.side<0?'↶ HAIRPIN':'HAIRPIN ↷'):c.vendetta?'× '+(c.rivalName||c.spec.name).toUpperCase():c.rivalName?.toUpperCase()||(scene?.onslaught?c.spec.name.toUpperCase():'RIVAL '+c.id),c.x,c.y,lift+(c.bossKind?78:c.rivalName&&c.type===2?76:c.rivalName?61:top+12),c.windup||c.chargeUp?'#ffbc50':c.vendetta?'#ff9c45':'#ffd5cb',c.windup||c.chargeUp?.94:.56,props,670,hp);
}
// Report the actual launch lane. A red cross means cover, never a lock.
const triggerGun=p=>root.Wreck?.triggerWeapon?.(p)??(p.breaker?'breaker':p.ammo?'weapon':'standard');
const gunInk=key=>root.Wreck?.gunColor?.(key)||'#ffdc9f';
// The centre stays hollow for the road and hit marker. Silhouette, colour
// and a single line of type distinguish a special from the unlimited gun.
function sight(s,p,x,y,gun,target,blocked){
 const item=root.Wreck?.supplies?.[gun],isPower=!!item||gun==='breaker';
 const spent=p.visualFire+.21>s.time&&!p.visualRear&&p.cool>0&&p.visualGun!==gun&&root.Wreck?.supplies?.[p.visualGun];
 const recipe=gun!=='breaker'&&root.Wreck?.fusionFor?.(p);
 const ink=recipe?.color||gunInk(gun),armed=gun==='remote'&&p.armedRemote;
 const jam=p.panels?.jamUntil>s.time,ready=target&&!jam;
 const stroke=(color,width=2)=>{
  ctx.strokeStyle='#15101c';ctx.lineWidth=width+2.65;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
 };
 const line=(a,b,c,d)=>{ctx.moveTo(a,b);ctx.lineTo(c,d);};
 const arc=(r,a,b)=>{ctx.moveTo(r*Math.cos(a),r*Math.sin(a));ctx.arc(0,0,r,a,b);};
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 if(gun==='seeker'&&ready){
  const v=view([target.x,target.y,16+(target.z||0)]);
  if(v[2]>NEAR){
   const [u,b]=screen(v),r=limit(f*21/v[2],13,68);
   ctx.beginPath();
   for(const l of [-1,1])for(const j of [-1,1]){
    line(u+l*r,b+j*r*.55,u+l*r,b+j*r*.83);ctx.lineTo(u+l*r*.68,b+j*r*.83);
   }
   stroke(ink,2.5);
  }
 }
 ctx.translate(x,y);
 ctx.beginPath();
 if(gun==='bumper'){
  for(const d of [-1,1]){line(d*9,5,d*4,0);ctx.lineTo(d*9,-5);}
 }else if(gun==='weapon'){
  for(const d of [-1,1]){line(6*d,-6,d*12,0);ctx.lineTo(d*6,6);}
  line(0,-11,0,-8);line(0,8,0,11);
 }else if(gun==='scatter'){
  for(let i=-2;i<=2;i++){
   const a=i*.57;line(11*Math.sin(a),5-11*Math.cos(a),18*Math.sin(a),5-18*Math.cos(a));
  }
  line(-4,6,4,6);
 }else if(gun==='seeker'||gun==='mortar'){
  const r=gun==='seeker'?11:13;
  for(let i=0;i<4;i++){
   const a=i*TAU/4;arc(r,a+.23,a+TAU/4-.23);
   line(Math.cos(a)*(r-5),Math.sin(a)*(r-5),Math.cos(a)*(r+2),Math.sin(a)*(r+2));
  }
  if(gun==='mortar')arc(3,0,TAU);
 }else if(gun==='rail'){
  for(const d of [-1,1]){line(d*5,0,d*20,0);line(d*11,-3,d*11,3);line(0,d*5,0,d*13);}
 }else if(gun==='remote'){
  for(const d of [-1,1])for(const j of [-1,1]){line(d*5,j*10,d*10,j*10);ctx.lineTo(d*10,j*5);}
  if(armed){line(-3,-3,3,3);line(3,-3,-3,3);}else arc(3,0,TAU);
 }else if(gun==='napalm'||gun==='breaker'){
  for(const d of [-1,1]){
   line(d*11,5,d*4,-7);line(d*6,7,d*2,1);
   if(gun==='breaker')line(d*17,5,d*10,-7);
  }
 }else{
  line(-10,0,-4,0);line(4,0,10,0);line(0,-10,0,-4);
 }
 stroke(jam?'#ae9da0':isPower?ink:ready?'#68ffce':'#ffebbd',isPower||ready?2:1.65);
 if(ready&&gun!=='seeker'){
  ctx.beginPath();
  const r=gun==='scatter'||gun==='rail'||gun==='breaker'?23:16;
  for(const d of [-1,1]){line(d*(r-4),-6,d*r,-6);ctx.lineTo(d*r,6);ctx.lineTo(d*(r-4),6);}
  stroke('#7affa9',2);
 }
 if(blocked&&!jam){
  ctx.beginPath();line(-3,-3,3,3);line(3,-3,-3,3);stroke('#ff8467',2);
 }
 const type=(str,at,color,size)=>{
  ctx.font='900 '+size+'px "Barlow Small","Arial Narrow",Arial,sans-serif';ctx.textAlign=at<0?'right':'left';ctx.textBaseline='middle';
  ctx.lineWidth=3.8;ctx.strokeStyle='#120d18';ctx.strokeText(str,at,0);ctx.fillStyle=color;ctx.fillText(str,at,0);
 };
 const side=x>w-120?-1:1;
 if(jam)type('JAMMED',side*30,'#ffac86',13);
 else if(spent)type(spent.label.toUpperCase()+' FIRED',side*30,spent.color,12);
 else if(isPower){
  const danger=armed&&root.Wreck.remoteDanger(s,p);
  const name=armed?(danger?'GET CLEAR':'DETONATE'):gun==='breaker'?'BREAKER':(recipe||item).label.toUpperCase()+(gun==='seeker'&&target?' LOCK':'');
  type(name,side*30,danger?'#ff997c':ink,w<600?12:14);
  if(p.cool>0&&p.reload>0){
   ctx.beginPath();line(side*31,10,side*66,10);stroke('#625863',2);
   ctx.beginPath();line(side*31,10,side*(66-35*limit(p.cool/p.reload,0,1)),10);ctx.strokeStyle=ink;ctx.stroke();
  }
 }
 if(blocked&&!jam)type('BLOCKED',-side*29,'#ffb090',12);
 if(ready){
  const dist=Math.round(Math.hypot(target.x-p.x,target.y-p.y)/10);
  type(dist+'m   '+Math.ceil(target.hp)+' HP',-side*(isPower?30:22),gun==='seeker'?ink:'#96ffde',12);
 }
 ctx.restore();
}
function linedUp(s,info){
 const id=s.cars?.[viewId]?viewId:0,p=s.cars[id];
 const gun=triggerGun(p);
 if(gun==='remote'||s.mutators?.bumper||root.Wreck?.attackLock?.(s,p))return null;
 if(gun==='seeker')return root.Wreck.lockOn(s,p);
 if(gun==='scatter'){
  for(const i of [0,-1,1,-2,2]){
   const target=onRay(s,gun,p.a+i*root.Wreck.spreadStep,info);
   if(target)return target;
  }
  return null;
 }
 return onRay(s,gun,info?.heading??root.Wreck?.shotHeading?.(s,p,gun)??p.a,info);
}
function onRay(s,gun,angle,info){
 const id=s.cars?.[viewId]?viewId:0,p=s.cars[id],ux=Math.cos(angle),uy=Math.sin(angle);
 const launch=gun==='scatter'?p.a:angle;
 const x=p.x+Math.cos(launch)*31,y=p.y+Math.sin(launch)*31;
 const spec=root.Wreck?.WEAPONS?.[gun],speed=spec?.speed||(gun==='weapon'?620:680);
 const span=s.bridges?.[p.deck];
 // On rolling ground the guns tilt to what they face (`pitch` in world.js), so
 // a rival counts wherever no crest stands between.
 const roll=!span&&root.LCRArenas?.rolling?.(s);
 const grounded=s.hills?.length&&!span&&!p.flight&&Math.abs((p.z||0)-(p.roadZ||0))<10;
 const height=d=>grounded?root.LCRArenas.terrainAt(s,x+ux*d,y+uy*d).z:span?root.LCRArenas.elevation(span,span.vertical?y+uy*d-span.y:x+ux*d-span.x):Math.max(0,(p.z||0)-Math.max(0,d)*180/speed);
 const recipe=gun!=='breaker'&&root.Wreck?.fusionFor?.(p);
 let reach=speed*(recipe?.life||spec?.life||(gun==='weapon'?1.45:.85)),target=null;
 for(const car of s.cars){
  if(car.id===id||!car.hp||root.Wreck?.allies?.(s,id,car.id)||car.safeUntil>s.time)continue;
  if(car.cloak>0&&Math.hypot(car.x-p.x,car.y-p.y)>95)continue;
  const dx=car.x-x,dy=car.y-y,along=dx*ux+dy*uy,across=dx*uy-dy*ux;
  if(along<0||Math.abs(across)>=21)continue;
  const edge=along-Math.sqrt(441-across*across);
  if(edge<reach&&(roll?!root.LCRArenas.crest(s,p.x,p.y,p.z||0,car.x,car.y,car.z||0,16):Math.abs((car.z||0)-height(edge))<=18)){reach=edge;target=car;}
 }
 if(!target)return null;
 for(const q of s.props){
  if(q.broken||span&&q.bridge===p.deck)continue;
  let lo=0,hi=reach;
  for(const [start,d,min,max] of [[x,ux,q.x-3,q.x+q.w+3],[y,uy,q.y-3,q.y+q.h+3]]){
   if(Math.abs(d)<1e-6){if(start<min||start>max){lo=Infinity;break;}}
   else{
    const a=(min-start)/d,b=(max-start)/d;
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
   }
  }
  if((p.breaker||gun==='rail')&&q.kind!=='wall'&&q.kind!=='fountain'&&q.hp<=40)continue;
  if((q.kind==='crate'||q.kind==='kiosk')&&(roll?ease(p.z||0,target.z||0,limit(hi/reach,0,1)):height(hi))-(q.baseZ||0)>20)continue;
  if(lo<=hi){if(info)info.blocked=true;return null;}
 }
 return target;
}
function leadCue(s,gun,target){
 const id=s.cars?.[viewId]?viewId:0,p=s.cars[id],api=root.LCRAirwaves;
 if(!api||!root.Wreck||!['standard','weapon','breaker','rail','napalm'].includes(gun))return;
 const speed=root.Wreck.WEAPONS?.[gun]?.speed||(gun==='weapon'?620:680);
 const life=root.Wreck.WEAPONS?.[gun]?.life||(gun==='weapon'?1.45:.85);
 if(!target){
  let best=.23;
  for(const c of s.cars){
   if(c.id===id||!c.hp||c.cloak>0||c.safeUntil>s.time||root.Wreck.allies?.(s,id,c.id)||(root.LCRArenas?.apart?.(s,c,p)??Math.abs((c.z||0)-(p.z||0)))>18)continue;
   const a=Math.abs(ang(Math.atan2(c.y-p.y,c.x-p.x),p.a));
   if(a<best&&Math.hypot(c.x-p.x,c.y-p.y)<speed*life+31&&!root.Wreck.coverBetween?.(s,p,c)){target=c;best=a;}
  }
 }
 if(!target)return;
 const guide=api.lead(p,target,speed,life);
 if(!guide||Math.hypot(guide.x-target.x,guide.y-target.y)<16||root.Wreck.coverBetween?.(s,p,guide))return;
 const v=view([guide.x,guide.y,guide.z+14]);if(v[2]<=NEAR)return;
 const [x,y]=screen(v);if(x<14||x>w-14||y<14||y>h-14)return;
 ctx.save();ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x+5,y);ctx.lineTo(x,y+5);ctx.lineTo(x-5,y);ctx.closePath();
 ctx.strokeStyle='#1c1726';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle='#7dfaff';ctx.lineWidth=1.45;ctx.stroke();ctx.restore();
}
function arrangeLabels(aim,target){
 quietLabels(aim,target);
 const used=[];
 // Keep hovering health bars and supply names separate in a crowded lane.
 for(const t of labels.filter(t=>t.marker).sort((a,b)=>Number(b.armor!==undefined)-Number(a.armor!==undefined)||a.d-b.d)){
  const half=Math.max(19,t.s*t.text.length*.36)+4;
  // A pickup stays on its pad. Drop its name while that would print
  // across the sight or the car just underneath its armor bar.
  if(aim&&t.pickup&&(
   Math.abs(aim.x-t.x)<half+86&&Math.abs(aim.y-t.y)<17+t.s||
   used.some(q=>q.car&&Math.abs(q.x-t.x)<q.half+half&&t.y>q.bottom&&t.y-t.s<q.car)
  )){t.opacity=0;continue;}
  for(let i=0;i<used.length+1;i++){
   const other=used.find(q=>Math.abs(q.x-t.x)<q.half+half&&t.y+10>q.top&&t.y-t.s-3<q.bottom);
   if(!other)break;
   t.y=other.top-11;
  }
  used.push({x:t.x,half,top:t.y-t.s,bottom:t.y+(t.armor===undefined?2:10*dash),car:t.armor===undefined?0:t.y+f*39/t.d});
 }
}
// In a crowd only the car in the sights and the nearest rival speak at full
// strength. Everything else steps back but can still be read.
function quietLabels(aim,target){
 const near=labels.filter(t=>t.marker&&t.opacity&&t.d<620);
 if(!aim||near.length<4)return;
 const rival=near.filter(t=>t.car).sort((a,b)=>a.d-b.d)[0];
 for(const t of near)if(t!==rival&&t.car!==target?.id)t.opacity*=t.car?.5:.42;
}
// Reuse outlines while the label grows continuously on approach. A pixel
// budget also bounds memory for longer names and high-density displays.
const letterTiles=new Map();
let letterPixels=0;
// Names over cars and roadside words use the lettering of the signs and the dash.
const LETTERS='"Barlow Small","Arial Narrow",Arial,sans-serif';
let lettered=false;
// Until that typeface arrives, draw each name afresh. A kept tile would stay in
// the stand-in for the rest of the visit.
function lettersReady(){
 if(!lettered)lettered=!!(root.document?.fonts?.check?.('800 12px "Barlow Small"')??true);
 return lettered;
}
function drawLetters(g,t,x,y){
 g.font='800 '+t.s+'px '+LETTERS;g.textAlign='center';g.lineJoin='round';
 g.strokeStyle='#11101f';g.lineWidth=Math.max(2.5,t.s*.2);
 g.strokeText(t.text,x,y);g.fillStyle=t.color;g.fillText(t.text,x,y);
}
function labelTile(t){
 if(!gpu||typeof root.OffscreenCanvas!=='function'||!lettersReady())return;
 const size=t.s<=10?Math.ceil(t.s):Math.ceil(t.s/3)*3;
 const key=size+'|'+t.color+'|'+t.text;
 let tile=letterTiles.get(key);
 if(tile)return tile;
 const width=Math.ceil(t.text.length*size+8),height=size*2;
 if(width>490)return;
 tile=new root.OffscreenCanvas(width*2,height*2);
 const g=tile.getContext('2d');if(!g)return;
 g.scale(2,2);drawLetters(g,{...t,s:size},width/2,size*1.25);
 letterPixels+=tile.width*tile.height;
 while(letterTiles.size>=96||letterPixels>2400000){
  const old=letterTiles.keys().next().value,o=letterTiles.get(old);
  letterPixels-=o.width*o.height;letterTiles.delete(old);
 }
 letterTiles.set(key,tile);
 return tile;
}
function drawLabel(t){
 if(!t.opacity)return;
 ctx.globalAlpha=t.opacity;
 const tile=labelTile(t);
 if(tile){
  const width=tile.width/tile.height*t.s*2;
  ctx.drawImage(tile,t.x-width/2,t.y-t.s*1.25,width,t.s*2);
 }
 else drawLetters(ctx,t,t.x,t.y);
 if(t.armor!==undefined){
  const width=limit(t.s*4,36*dash,76*dash),x=t.x-width/2,y=t.y+4*dash,tall=3*dash;
  ctx.fillStyle='#0c0c18';ctx.fillRect(x-1,y-1,width+2,tall+2);
  ctx.fillStyle=t.armor<.35?'#ff5e68':'#ffbc75';ctx.fillRect(x,y,width*t.armor,tall);
 }
 ctx.globalAlpha=1;
}
// The arch stands at the approach to the capture circle. Its luminous signs
// face the incoming road, so the next turn is legible before the junction.
function sprintGate(s,g){
 if(!visible(g.x,g.y,420))return;
 const radius=root.LCRSprint.radius,dx=Math.cos(g.a),dy=Math.sin(g.a);
 const b=s.bridges[g.deck],height=(x,y)=>b?root.LCRArenas.elevation(b,b.vertical?y-b.y:x-b.x):root.LCRArenas.terrainAt(s,x,y).z;
 const ringR=b?Math.min(radius,b.r-6):radius;
 const ringBias=!gpu&&height(g.x,g.y)>1.1?-38:0;
 const point=(u,v,z)=>{const x=g.x+dx*u-dy*v,y=g.y+dy*u+dx*v;return [x,y,height(x,y)+z];};
 const finish=g===(s.sprint||s.race).gates.at(-1),color=finish?'#6ffff0':'#ffbc37',light=finish?'#dbfffa':'#fff1a5';
 const x=g.x-dx*115,y=g.y-dy*115,top=height(x,y)+103;
 // Vertical beacon makes the active gate readable across the skyline.
 const gBase=height(g.x,g.y),bw=14;
 additiveFace([[g.x-R[0]*bw,g.y-R[1]*bw,gBase+12],[g.x+R[0]*bw,g.y+R[1]*bw,gBase+12],[g.x+R[0]*bw*.5,g.y+R[1]*bw*.5,gBase+380],[g.x-R[0]*bw*.5,g.y-R[1]*bw*.5,gBase+380]],color,.28);
 const at=(v,z,d=0)=>[x-dy*v+dx*d,y+dx*v+dy*d,top+z];
 const panel=(l,r,a,b,col,d=0,alpha=1)=>face([at(l,a,d),at(r,a,d),at(r,b,d),at(l,b,d)],col,1,false,alpha,0,true);
 for(let i=0;i<40;i++){
  if(i%5===4)continue;
  const edge=(j,r)=>point(Math.cos(j*TAU/40)*r,Math.sin(j*TAU/40)*r,1.5);
  face([edge(i,ringR),edge(i+1,ringR),edge(i+1,ringR-6),edge(i,ringR-6)],color,1,!ringBias,.87,ringBias,true);
 }
 for(const side of [-1,1]){
  const v=side*111,base=height(x-dy*v,y+dx*v)-top;
  panel(v-6,v+6,base,-6,'#171628');
  panel(v-3,v+3,base,-6,color,-1);
  for(let j=0;j<3;j++)panel(v-5,v+5,-25-j*13,-20-j*13,light,-2);
  halo(at(v,-5),37,color,.58);
  halo(at(v,base+5),34,color,.55);
 }
 panel(-117,117,-6,12,'#161625',-1);
 panel(-117,117,-6,12,'#161625',1);
 panel(-117,117,10,13,light,-2);
 panel(-117,117,-8,-5,color,-2);
 panel(-117,117,10,13,light,2);
 panel(-117,117,-8,-5,color,2);
 // Checker wings frame the turn board on both faces so off-angle approaches stay legible.
 for(const d of [-2,2])for(let j=-14;j<14;j++)if(finish||j<-8||j>=8){
  for(let k=0;k<2;k++)if((j+k)%2)panel(j*8,(j+1)*8,k*7-4,k*7+3,light,d);
 }
 if(!finish)for(const d of [-2,2])for(let i=-2;i<=2;i++){
  const dir=d<0?g.turn:-g.turn;
  const mark=(u,v)=>g.turn?at(i*24+u*dir,3+v,d):at(i*24+v,3+(g.cue==='Turn'?-u:u),d);
  for(const side of [-1,1])face([mark(7,0),mark(1,side*6),mark(-6,side*6),mark(0,0)],light,1,false,1,0,true);
 }
 sign(finish?'FINISH':g.checkpoint+'  /  '+g.cue.toUpperCase(),x,y,top+19,light,1.25,s.props,1260);
}
// An open, translucent shell makes the replay distinct from solid cars.
// The two runs can overlap without the ghost hiding the driver's view.
const GHOST_SCALE=[[1,1,1],[1.14,1.1,1.12],[1.06,1.12,1.25],[.95,1.02,1.1],[1.12,1.05,1.12],[1.18,1.18,1.25],[1.12,1.08,1.15],[1.04,1.02,.96],[1.07,1.07,1.2],[1.16,1.14,1.14],[1.22,1.22,1.52]];
function sprintGhost(s,q,calm){
 if(!visible(q.x,q.y,120))return;
 const p=s.cars[viewId]??s.cars.at(0),fade=limit((Math.hypot(p.x-q.x,p.y-q.y)-36)/65,0,1);
 if(!fade)return;
 const [sl,sw,sh]=GHOST_SCALE[s.sprint?.ghostCar??s.sprint?.best?.car]||GHOST_SCALE[0];
 const dx=Math.cos(q.a),dy=Math.sin(q.a),pink='#ff459f',light='#ffc5ee';
 const at=(u,v,z)=>[q.x+u*dx-v*dy,q.y+u*dy+v*dx,q.z+z];
 const panels=(pts,alpha,col=pink)=>face(pts,col,1,false,alpha*fade,0,true);
 const ribs=[[-32,14,11],[-19,16,14],[-12,13,24],[6,12,24],[17,16,13],[32,14,10]].map(([a,w,h])=>[a*sl,w*sw,h*sh]);
 for(let i=1;i<ribs.length;i++){
  const [a,w,h]=ribs[i-1],[b,v,z]=ribs[i];
  panels([at(a,-w,h),at(b,-v,z),at(b,v,z),at(a,w,h)],.26);
  for(const side of [-1,1]){
   panels([at(a,w*side,h),at(b,v*side,z),at(b,15*sw*side,4),at(a,15*sw*side,4)],.2);
   panels([at(a,w*side,h),at(b,v*side,z),at(b,v*side,z-1.2),at(a,w*side,h-1.2)],.8,light);
  }
 }
 const [rx,rw,rh]=ribs[0];
 panels([at(rx,-rw,rh),at(rx,rw,rh),at(rx,15*sw,4),at(rx,-15*sw,4)],.33);
 for(const side of [-1,1]){
  const v=side*13*sw;
  panels([at(rx-.4,v,8),at(rx-.4,.25*v,8),at(rx-.4,.25*v,11),at(rx-.4,v,11)],.94,light);
  halo(at(rx,v,10),16,pink,fade*.55);
  if(!calm)additiveFace([at(rx+1,v,8),at(rx+1,v,11),at(rx-55,v,7)],pink,.48*fade);
  for(const u of [-20*sl,20*sl]){
   const ring=(i,r)=>at(u+r*Math.cos(i*TAU/12),side*16.3*sw,7.4+r*Math.sin(i*TAU/12));
   for(let i=0;i<12;i++)panels([ring(i,7),ring(i+1,7),ring(i+1,5.6),ring(i,5.6)],.72);
  }
 }
 sign('BEST',q.x,q.y,q.z+36*sh,light,.8,s.props,660);
}
// Place guidance on the actual street or bridge. Never join the two portal ends.
// The stream opens around the following car. Use the two cars' positions
// and the simulation clock, so the ribbons need no particle history.
function slipstream(s,p){
 const lead=s.cars[s.race.drafting?.[p.id]];
 if(!lead||lead.cloak>0||!lead.hp)return;
 const dx=lead.x-p.x,dy=lead.y-p.y,d=Math.hypot(dx,dy);
 if(d<58||d>280)return;
 for(const side of [-1,1]){
  const point=(t,w)=>{
   const r=side*(16+t*11+5*Math.sin(t*Math.PI)+w)/d,u=1-t;
   return [p.x+dx*u-dy*r,p.y+dy*u+dx*r,ease(lead.z||0,p.z||0,t)+10+3*Math.sin(5*t)];
  };
  for(let i=0;i<3;i++){
   const t=(s.time*1.87+i/3+(side>0?.18:0))%1,alpha=Math.sin(t*Math.PI);
   const start=.18+t*.88,end=start-.17;
   additiveFace([point(start,0),point(start-.07,1.18),point(end,0),point(start-.07,-.53)],'#77f7ec',alpha*.64);
  }
 }
}
function routeArrows(s){
 if(!root.LCRAtlas||!s.sprint&&!s.race&&!s.convoy&&!root.LCRAtlas.view(s).target)return;
 const v=root.LCRAtlas.navigate(s,viewId),p=s.cars[viewId]??s.cars.at(0);
 if(!v.target||v.target.spec&&Math.hypot(v.target.x-p.x,v.target.y-p.y)<175)return;
 let a=p,travel=0;
 for(const b of v.path){
  if(b.transfer||travel>=530)break;
  const len=Math.hypot(b.x-a.x,b.y-a.y);
  if(len<1){a=b;continue;}
  const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len;
  const bridge=s.bridges[b.crossing??(a.deck>=0?a.deck:b.deck)];
  const at=(d,r,up=0)=>{
   const x=a.x+dx*d-dy*r,y=a.y+dy*d+dx*r;
   const z=bridge?root.LCRArenas.elevation(bridge,bridge.vertical?y-bridge.y:x-bridge.x):s.hills?.length?root.LCRArenas.terrainAt(s,x,y).z:0;
   return [x,y,z+1.1+up];
  };
  // Start at the far end so the marks stay fixed as the car approaches.
  for(let d=(len-26)%77;d<len&&travel+d<530;d+=77){
   const dist=travel+d;
   if(d<13||dist<53)continue;
   const alpha=limit(Math.min((530-dist)/125,(dist-53)/67),0,.94);
   // Raised roads join the Canvas depth sort. Draw their markings just
   // ahead of the surface, otherwise each new board covers the arrows.
   const bias=!gpu&&at(d,0)[2]>1.1?-38:0;
   for(const side of [-1,1]){
    // Long in the direction of travel: from a low camera a mark that is as
    // wide as it is long folds flat and reads as a scrap of paper.
    face([at(d+25,0,-.5),at(d-6,side*20,-.5),at(d-24,side*20,-.5),at(d+3,0,-.5)],'#4a2a13',1,!bias,alpha*.8,bias);
    face([at(d+21,0),at(d-7,side*17),at(d-20,side*17),at(d+7,0)],'#ffdb55',1,!bias,alpha,bias-1,true);
   }
  }
  travel+=len;a=b;
 }
}
// Low, broken reflections from the shutter jambs and their neon strips.
function gateLights(gate,col){
 const {x,y,w:a,h:b}=gate;
 for(const offset of [5,b-9]){
  for(const side of [-1,1]){
   const u=side<0?x-2:x+a+2,v=y+offset;
   if(!fullMap&&Math.hypot(cam.x-u,cam.y-v)>530)continue;
   face([[u,v,0],[u,v+4,0],[u,v+4,58],[u,v,58]],col,1.3,false,1,-3,true);
   for(let j=0;j<12;j++){
    const dist=6+j*12;
    ground(u+side*dist-4,v-3+(j%3)*2,9,6+(j*11)%13,.09,col,1,true,.46*(1-j/12));
   }
  }
 }
}
const fractureColors={
 fence:['#bac8d0','#646877','#fc6537'],barrier:['#ff8329','#fff1c4','#565968'],
 fuel:['#ed3428','#ffb948','#683534'],mine:['#55566b','#ff8831','#b5b6c6'],
 crate:['#f6b93a','#474855','#a2acbc'],store:['#a2efff','#d7f5fa','#8995ae'],
 doors:['#82cdda','#e1faff','#8696af'],panel:['#c72c47','#2b2d37','#9fc3cf'],confetti:['#ff52a1','#5ffff8','#ffcf39','#b971fa']
};
// Use the existing bouncing fragments as pivots. No extra simulation, and
// the debris spins the same way when the last hit is played back.
function fragment(c,z,colors,still){
 const clear=nearFade(c.x,c.y);
 if(clear<=0)return;
 const paper=c.material==='confetti',panel=c.material==='panel',glass=c.material==='store'||c.material==='doors'||panel&&c.piece%3===2;
 const a=still?c.piece:c.spin??c.life*11+c.piece,close=lensSize(c.x,c.y);
 const u=Math.cos(a),v=Math.sin(a),pitch=a*1.73;
 const long=c.k*close*(paper?.69:panel?glass?.26:.62:c.material==='fence'?1.42:1),wide=long*(paper?.37:panel?.62:.46);
 const tip=Math.sin(pitch),tilt=Math.cos(pitch),floor=(c.baseZ||0)+.45;
 const col=colors[c.piece%colors.length],opacity=Math.min(1,c.life*5)*(glass?.7:1)*clear;
 if(paper){
  const pt=(i,j)=>[c.x+i*u*long-j*v*wide*tilt,c.y+i*v*long+j*u*wide*tilt,Math.max(floor,z+j*wide*tip)];
  face([pt(-1,-1),pt(1,-.72),pt(.88,1),pt(-.94,.84)],col,.86+.3*Math.abs(tilt),false,opacity,0,true);
  return;
 }
 chip([c.x,c.y,z],[u*long,v*long,0],[-v*wide*tilt,u*wide*tilt,wide*tip],col,opacity,floor,glass);
 if(panel&&glass&&!still&&tip>.86)glintAt(c.x,c.y,z,(tip-.86)*7*opacity);
 if(!still&&c.piece%4===0&&z>(c.baseZ||0)+5){
  // A hot piece trails a hair of light, not a spike.
  const len=.03*close,tail=[c.x-c.vx*len,c.y-c.vy*len,Math.max(floor,z-(c.vz||0)*len)],w=.13*long;
  additiveFace([[c.x-v*w,c.y+u*w,Math.max(floor,z)],[c.x+v*w,c.y-u*w,Math.max(floor,z)],tail],glass?'#b9efff':'#ffb255',opacity*.6*close);
 }
}
// One flying piece: a plate creased down the middle, with a cut edge. Its two
// halves catch the light differently, so it reads as bent metal while it turns.
function chip(at,u,v,col,alpha,floor,glass){
 const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=Math.hypot(...u)||1,flat=Math.hypot(...n)||1,k=size/flat;
 const pt=(i,j,d)=>{const q=at.map((o,m)=>o+u[m]*i+v[m]*j+n[m]*k*d);q[2]=Math.max(floor,q[2]);return q;};
 const a=pt(-1,-.72,-.16),b=pt(-.10,-1,.20),c=pt(.92,-.56,-.12),d=pt(.68,.70,-.20),e=pt(.05,1,.20),f=pt(-.82,.80,-.14);
 const lit=(p,q,r)=>{
  const x=q.map((o,m)=>o-p[m]),y=r.map((o,m)=>o-p[m]),w=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  return Math.abs(w[0]*-.37+w[1]*.69+w[2]*.62)/(Math.hypot(...w)||1);
 };
 const one=lit(a,b,e),two=lit(b,c,d);
 face([a,b,e,f],col,.34+.86*one,false,alpha,-2);
 face([b,c,d,e],col,.34+.86*two,false,alpha,-2);
 // The torn edge underneath.
 const t=glass?-.10:-.17;
 face([a,b,pt(-.10,-1,.20+t),pt(-1,-.72,-.16+t)],glass?'#daffff':'#8f8a8e',glass?1:.55,false,alpha,-2);
 face([b,c,pt(.92,-.56,-.12+t),pt(-.10,-1,.20+t)],glass?'#daffff':'#8f8a8e',glass?1:.42,false,alpha,-2);
 const flash=Math.max(one,two);
 if(flash>.90)additiveFace(one>two?[a,b,e,f]:[b,c,d,e],glass?'#d8f4ff':'#fff0d2',alpha*Math.min(.42,(flash-.90)*4.2));
}
// Close to the lens a piece would look as large as a car. Hold its size there.
function lensSize(x,y){return limit((Math.hypot(x-cam.x,y-cam.y)-20)/170,.28,1);}
// A piece that flies at the lens thins out before it can fill the picture.
function nearFade(x,y){return limit((Math.hypot(x-cam.x,y-cam.y)-42)/38,0,1);}
function panelColors(s,c){
 const car=s.cars?.[c.from];
 return car?[car.paint||paintwork[car.type],...fractureColors.panel.slice(1)]:fractureColors.panel;
}
// Glass and splintered road signs carry the colour of the hit. Positions
// are a function of impact time, so rewinding doesn't need a second simulation.
function shards(e,age,floor){
 const gate=e.type==='break',life=gate?.71:.92;
 if(age>=life||Math.abs(e.x-cam.x)>490||Math.abs(e.y-cam.y)>490)return;
 const seed=Math.round(e.x*7+e.y*3),count=(gate?8:11)-fxLevel*3;
 const paint=panelColors(scene,{from:e.car});
 const drag=(1-Math.exp(-1.9*age))/1.9;
 for(let i=0;i<count;i++){
  const a=i*2.399+seed,u=Math.cos(a),v=Math.sin(a);
  const range=10+drag*(100+chance(seed+i)*190);
  const x=e.x+u*range,y=e.y+v*range,size=(gate?3.4+i%3*.7:1.9+i%3*.7)*lensSize(x,y),z=floor+2+toss(age,56+chance(seed+i*9)*112,e.z-floor);
  const spin=a+drag*(9+i*3),c=Math.cos(spin)*size,d=Math.sin(spin)*size;
  const h=size*Math.sin(a+age*16),k=size*.58*Math.cos(a+age*16),alpha=limit((life-age)*5,0,1)*nearFade(x,y);
  if(alpha<=0)continue;
  const col=gate?i%2?'#c2401f':'#c9a56c':paint[i%3];
  chip([x,y,z],[c,d,h],[-v*k,u*k,size*.57],col,alpha*.94,floor+.45,!gate&&i%3===2);
 }
 // The windows go at once: a spray of grains that flash as they turn.
 if(!gate)for(let i=0;i<30-fxLevel*10;i++){
  const a=i*2.399+seed*1.7,range=8+drag*(70+chance(seed+i*2)*210),x=e.x+Math.cos(a)*range,y=e.y+Math.sin(a)*range;
  const z=floor+1+toss(age,70+chance(seed+i*4)*130,e.z-floor+6),r=.5+.6*chance(i+seed),turn=a+age*(14+i%5*4),c=Math.cos(turn)*r,d=Math.sin(turn)*r,alpha=limit((life-age)*5,0,1)*nearFade(x,y);
  if(alpha<=0)continue;
  face([[x-c,y-d,z],[x+d,y-c,z+r],[x+c,y+d,z],[x-d,y+c,z-r*.6]],i%3?'#9fd2da':'#e2f8f8',1,false,alpha*.85,-2);
  const flash=Math.sin(turn*1.3);
  if(flash>.8)glintAt(x,y,z,(flash-.8)*5*alpha);
 }
}
function combatEffects(flashes,time,quiet,calm){
 const land=root.LCRHills?.landOf(scene);
 if(soft&&!quiet)for(const d of scorchMap.get(scene)?.list||[])fireball(d,time,calm);
 for(const e of flashes){
  const {x,y,z,color,type}=e;
  if(!visible(x,y,Math.max(135,e.r||0)))continue;
  const mul=(calm?.6:1)*(type==='wreck'||type==='blast'||type==='spark'?blastGain(x,y):1);
  const t=(time-e.time)/e.life,end=1-t;
  if(t<0||t>=1)continue;
  if(type==='shock'){
   // A wall of light rolls out to the edge of the blast.
   const r=(e.r||170)*Math.min(1,.25+t*1.5),tall=(quiet?14:34)*end;
   const low=Math.max(.6,z-14),land=rolls(x,y,low);
   const v=(i,d,h)=>{const u=x+d*Math.cos(i*TAU/28),w=y+d*Math.sin(i*TAU/28);return [u,w,(land?root.LCRHills.height(land,u,w)+.6:low)+h];};
   for(let i=0;i<28;i++){
    additiveFace([v(i,r,0),v(i+1,r,0),v(i+1,r,tall),v(i,r,tall)],color,.42*end*mul);
    additiveFace([v(i,r*.72,.4),v(i+1,r*.72,.4),v(i+1,r,.4),v(i,r,.4)],color,.16*end*mul);
   }
   glowOn(land,[x,y,z+6],(e.r||170)*.55,color,end*.3*mul,true);
   continue;
  }
  if(!calm&&!quiet&&(type==='wreck'||type==='break'))shards(e,time-e.time,Math.max(0,z-(type==='wreck'?18:12)));
  if(soft&&!quiet&&(type==='wreck'||type==='blast'))continue;
  // Wheels coming down hard throw up dust alone, with no ring or glow.
  const plume=type==='plume',wreck=type==='wreck',blast=type==='blast',loot=type==='collect',dust=type==='dust'||plume;
  let floor=Math.max(0,z-(wreck?18:blast?16:type==='break'?21:dust?2:14));
  // On real hills a ring near the ground lies on it, whatever its height was.
  if(land&&Math.abs(root.LCRHills.height(land,x,y)-floor)<26)floor=root.LCRHills.height(land,x,y);
  const radius=quiet?23:loot?19+t*16:wreck?17+t*72:blast?14+t*62:dust?8+t*44:4+t*26;
  if(type!=='spark'&&!plume){
   const v=(i,r)=>[x+r*Math.cos(i*TAU/16),y+r*Math.sin(i*TAU/16),floor+.61+(loot?t*24:0)];
   lay(x,y,floor,()=>{for(let i=0;i<16;i++){
    additiveFace([v(i,radius),v(i+.85,radius),v(i+.85,radius+3),v(i,radius+3)],color,.85*end*mul);
   }});
  }
  if(!plume)glowOn(dust?null:rolls(x,y,floor),[x,y,z+2],wreck?82:blast?66:type==='spark'?23:40,color,Math.min(type==='spark'?.40:.62,end*.95)*mul,true);
  if(quiet)continue;
  if(wreck||blast){
   if(t<.68){
    // Two expanding fronts separate the hot core from the ground pressure wave.
    const r=radius*(1.05+t*.35),thick=2.5+4*end;
    const ring=(i,d)=>[x+d*Math.cos(i*TAU/12),y+d*Math.sin(i*TAU/12),floor+.8];
    lay(x,y,floor,()=>{for(let i=0;i<12;i++){
     additiveFace([ring(i,r),ring(i+.8,r),ring(i+.8,r+thick),ring(i,r+thick)],'#ffe8b1',end*.42*mul);
    }});
   }
   const count=calm?(wreck?4:3):(wreck?7:5);
   for(let i=0;i<count;i++){
    const a=i*2.406,u=x+Math.cos(a)*(6+t*(wreck?38:30)),v=y+Math.sin(a)*(6+t*(wreck?38:30));
    const r=(12+12*Math.sin(t*Math.PI))*(.58+(i%4)*.19)*(blast?.85:1);
    const pos=[u,v,floor+15+t*(38+i*5)+i*.96];
    const c=t>.56?'#433a45':i%3?'#ff7528':'#ffc878';
    const ball=Array.from({length:8},(_,j)=>[pos[0]+R[0]*r*Math.cos(j*TAU/8),pos[1]+R[1]*r*Math.cos(j*TAU/8),pos[2]+r*Math.sin(j*TAU/8)]);
    if(t<.56)additiveFace(ball,c,Math.min(.58,end*.95)*mul);
    else face(ball,c,1,false,Math.min(.72,end*1.25),0,false);
    if(!calm)gpu?.halo(pos,1.7*r,c,end*.45,t<.56);
   }
   if(wreck)for(let i=0;i<7;i++){
    // Sheet metal and glass tumble away from an eliminated vehicle.
    const a=i*2.399+x*.03,dx=Math.cos(a),dy=Math.sin(a),r=12+t*(46+i*5);
    const u=x+dx*r,v=y+dy*r,h=Math.max(floor+1,z+(32+i*4)*Math.sin(t*Math.PI)-(z-floor)*t*t);
    const spin=a+t*13,ax=Math.cos(spin)*4,ay=Math.sin(spin)*4;
    face([[u-ax,v-ay,h],[u+ax,v+ay,h+2],[u+ay*.6,v-ax*.6,h+4]],i%3?'#a79483':'#9bc4ce',1,false,end,-2);
   }
  }
  if(soft&&!loot){
   const seed=Math.round(x*3+y)%997,cold=/^#[4-9]/.test(color),ground=floor;
   if(dust||type==='break')for(let i=0;i<(calm?5:9);i++){
    const a=i*2.399+seed,d=8+(dust?46:34)*(1-Math.exp(-3*t))*(.5+chance(seed+i)*.6),q=(dust?6:9)+17*Math.sqrt(t);
    gpu.puff(SMOKE,8+t*50,x+Math.cos(a)*d,y+Math.sin(a)*d,ground+q*.6+(dust?0:12*chance(i+seed)),q,a,.46,.42,.40,.46*end*Math.min(1,t*12),0,ground);
   }else{
    // A hit flashes, spits hot metal and leaves a wisp of smoke.
    gpu.puff(BLAST,t*20,x,y,z+3,11+t*9,seed,...(cold?[.35,.9,1]:[.4,.36,.36]),.5*end,(cold?-1.5:1.25)*end*mul,-99);
    for(let i=0;i<3;i++)gpu.puff(SMOKE,8+t*44,x+(i-1)*5,y+(chance(seed+i)-.5)*9,z+4+t*16,4+t*10,seed+i*2,.44,.42,.44,.30*end,0,-99);
   }
  }
  if(loot||dust)continue;
  const n=Math.max(3,(wreck?20:blast?16:type==='break'?12:7)-fxLevel*2);
  for(let i=0;i<n;i++){
   const a=i*2.4+x*.13,dist=(.6+(i*5%11)*.12)*radius;
   const dx=Math.cos(a),dy=Math.sin(a),h=(6+(i*11)%17)*(wreck?2.1:1);
   const at=(r,off)=>[x+r*dx+R[0]*off,y+r*dy+R[1]*off,Math.max(floor+.5,z+h*Math.sin(t*Math.PI)-(z-floor)*t*t+(r-dist)*.23)];
   face([at(dist-9,0),at(dist,-1.12),at(dist+2,0),at(dist,1.12)],i%2?color:'#fff6ca',1.18,false,end,-1,true);
  }
 }
}
// The marked lane, van and bus use their actual collision footprints. Do
// not bake these into the permanent streets. Their positions change each run.
function signalStreet(s,calm,cutaway){
 const a=s.air,t=calm?0:s.time,cut=s.mutators?.blackout?1:a.dim;
 const gear=root.LCRSignal.hardware[a.index];
 const lit=(p,r,col,amount)=>halo(p,r,col,amount);
 function marker(x,y,z,k=1){
  if(!gpu?.item?.('signal-beacon',x,y,z,0,k))box(x-4*k,y-4*k,8*k,8*k,z,10*k,'#fa3c26');
  const glow=.64+.19*Math.sin(t*3.1+x);
  lit([x,y,z+8*k],k*(22+cut*21),'#ff4728',glow);
 }
 function billboard(x,y,z){
  const yaw=a.sign.a+a.sign.side*.35,dx=Math.cos(yaw),dy=Math.sin(yaw);
  const side=(cam.x-x)*dx+(cam.y-y)*dy>0?-1:1;
  const at=(u,h,d=0)=>[x-side*(dy*u+dx*d),y+side*(dx*u-dy*d),z+h];
  const plane=(l,b,r,h,d)=>[at(l,h,d),at(r,h,d),at(r,b,d),at(l,b,d)];
  for(const k of [-1,1]){
   const [px,py]=at(k*34,0);
   box(px-2.5,py-2.5,5,5,z+18,72,'#3a3048');
  }
  face(plane(-97,79,97,151,0),'#141022');
  face(plane(-94,82,94,148,.5),'#efb52c',1.08,false,1,-1,true);
  const power=calm||Math.sin(t*2.1)>.97?1:.82+.12*Math.sin(t*4.1);
  if(gpu?.panel){
   gpu.panel(plane(-92,83,92,147,1.6),'air:rival',NEAR);
   if(!calm&&s.time%6.3<.44){
    const h=84+58*((s.time%6.3)/.44);
    face(plane(-91,h,91,h+3,2),'#fffdec',1.1,false,.33,-2,true);
   }
  }else{
   face(plane(-92,83,92,147,1.6),'#301948');
   sign('87.3 FM',x,y,z+130,'#ffdb65',1.67);
   sign(root.LCRDrivers?.cast[a.lead.type]?.name||'ON AIR',x,y,z+102,'#fff1cc',1.35);
  }
  for(const k of [-1,1])lit(at(k*78,149,2),24,cut?'#ff4629':'#ffc450',power*.62);
  if(cut>.01)marker(x,y,z+151,1.18);
 }
 function fallback(p,x,y,z){
  const bus=p.model==='bus',van=p.model==='van',gate=p.model==='roadblock',h=bus?48:van?43:gate?29:32;
  const col=bus?'#ffb62a':van?'#7848aa':gate?'#df431f':p.model==='shelter'?'#397992':'#d77724';
  box(p.x,p.y,p.w,p.h,z+4,h,col);
  if(bus||van){
   box(p.x-1,p.y-1,p.w+2,p.h+2,z+24,15,'#283346');
   box(p.x-1,p.y-1,p.w+2,p.h+2,z+15,3,'#16121a');
   for(const u of [-1,1]){
    const px=x+u*p.w*.33,py=y+u*p.h*.33;
    if(p.w>p.h)box(px-9,y-p.h*.53,18,p.h*1.06,z,15,'#171722');
    else box(x-p.w*.53,py-9,p.w*1.06,18,z,15,'#171722');
   }
  }else box(p.x-.5,p.y-.5,p.w+1,p.h+1,z+14,6,'#fff3cc');
 }
 for(const i of a.active){
  const p=s.props[i];if(!p||p.broken||cutaway(p))continue;
  const x=p.x+p.w/2,y=p.y+p.h/2,z=p.baseZ||0;
  if(!visible(x,y,150))continue;
  const d=Math.hypot(cam.x-x,cam.y-y);
  if(d>2070)continue;
  const gate=p.model==='roadblock',w=p.w,h=p.h;
  gpu?.shade?.(x,y,z+.1,0,w*.7,h*.74,.64);
  if(!gpu?.item?.('signal-'+p.model,x,y,z,p.a,gate?.86:1))fallback(p,x,y,z);
  if(p.model==='van')billboard(x,y,z);
  if(gpu?.panel&&d<1000&&(p.model==='van'||p.model==='shelter')){
   const c=Math.cos(p.a),v=Math.sin(p.a),van=p.model==='van';
   const pt=(u,r,h)=>[x+c*u-v*r,y+v*u+c*r,z+h];
   if(van){
    const side=(cam.y-y)*c-(cam.x-x)*v>0?1:-1;
    const at=(u,h)=>pt(-13.5+side*u,side*(21.45-(h-19)*.181),h);
    gpu.panel([at(-25,41.5),at(25,41.5),at(25,23),at(-25,23)],'air:fm',NEAR);
   }else{
    const side=(cam.x-x)*c+(cam.y-y)*v>0?1:-1;
    const at=(u,h)=>pt(side*40.8,-side*u,h);
    gpu.panel([at(-13,45),at(13,45),at(13,20),at(-13,20)],'air:route',NEAR);
   }
  }
  if(p.model==='bus'&&d<1100){
   const c=Math.cos(p.a),v=Math.sin(p.a);
   for(const j of [-1,1]){
    const u=x+75*c-v*j*15,r=y+75*v+c*j*15;
    lit([u,r,z+16],23+cut*14,'#fff3a5',.77);
    if(cut>.01)lit([x+45*c-v*j*21,y+45*v+c*j*21,z+49],28,'#ff3819',cut*.84);
   }
  }
  if(gate&&d<800){
   const c=Math.cos(p.a),v=Math.sin(p.a);
   for(const j of [-1,1]){
    const hx=x+c*j*34,hy=y+v*j*34;
    lit([hx,hy,z+49],22,'#ffaa21',.8);
   }
  }
  if(p.kind!=='crate'||d>840)continue;
  const relay=p.model==='relay',color=relay?'#ffc435':gear[3];
  const top=z+(relay?45:p.model==='buoy'?50:p.model==='fossil'?32:44);
  lit([x,y,top],28,color,.48+.12*Math.sin(t*3));
  if(d<640&&root.LCRAtlas?.signalVisible?.(s,relay?p:a.trigger)!==false)
   sign(relay?'POWER':gear[1].toUpperCase(),x,y,top+13,color,.92,s.props,590,undefined,w<560?14:21);
  // Black chevrons on the bright square match the lightning bolt
  // on the map and distinguish the live trigger from a regular pickup.
  if(!relay&&d<655){
   const f=Math.cos(p.a),n=Math.sin(p.a);
   const at=(u,v)=>[x+u*f-v*n,y+u*n+v*f,z+.45];
   lay(x,y,z,()=>{
    face([at(-24,-25),at(24,-25),at(24,-14),at(-24,-14)],'#1c1725',.88);
    for(let j=-23;j<18;j+=12)face([at(j,-25),at(j+6,-25),at(j+10,-14),at(j+4,-14)],color,1.2,false,1,-1,true);
   });
  }
  const rx=25,ry=25;
  lay(x,y,z,()=>{for(const j of [-1,1]){
   ground(x-rx,y+ry*j-2,2*rx,4,z+.29,color,1.15,true,.9);
   ground(x+rx*j-2,y-ry,4,2*ry,z+.29,color,1.15,true,.9);
  }});
 }
 const b=a.bus;
 if(cam.replay||a.collected||!visible(b.x,b.y,90))return;
 const {x,y,z}=b,d=Math.hypot(cam.x-x,cam.y-y);
 if(d>1700)return;
 const lift=z+32+Math.sin(t*2.6)*3,spin=Math.atan2(cam.y-y,cam.x-x)+Math.PI/2+.52*Math.sin(t*2.5);
 if(!gpu?.item?.('signal-cassette',x,y,lift,spin,1.29)){
  box(x-17,y-5,34,10,lift,21,'#f5552d');box(x-12,y-5.5,24,11,lift+6,9,'#fff1ab');
 }
 const color=a.repeat?'#66ffe2':'#ffce39';
 if(root.LCRAtlas?.signalVisible?.(s,b)!==false)
  sign(a.repeat?'13  •  REPAIR':'BUS 13  •  TAPE',x,y,lift+37,color,1.27,s.props,1050,undefined,w<560?16:25);
 lit([x,y,lift+9],48,color,.28);
 const sides=d<740?24:12;
 for(let j=0;j<sides;j++){
  const a0=j/sides*TAU+t*.2,a1=a0+TAU/sides*.84;
  const at=(u,r)=>[x+Math.cos(u)*r,y+Math.sin(u)*r,z+.37];
  lay(x,y,z,()=>face([at(a0,52),at(a1,52),at(a1,60),at(a0,60)],j%3===0?'#fff6c8':color,1.25,false,.94,-1,true));
 }
}
function visible(x,y,r){
 const dx=x-cam.x,dy=y-cam.y,dist=dx*F[0]+dy*F[1],side=dx*R[0]+dy*R[1];
 return dist+r>NEAR&&dist-r<horizon&&side<dist*(w-cx)/f+2*r&&-side<dist*cx/f+2*r;
}
function halo(point,r,color,opacity){if(gpu&&view(point)[2]>NEAR)gpu.halo(point,r,color,opacity);}
// Reuse the same face and box helpers while recording the entire map.
// No camera, clock or car state is needed to place the fixed scenery.
function bake(s,renderer,group){
 const previous=gpu;
 gpu=renderer;
 // On real hills the streets are drawn as if flat and laid on the land after.
 const flat=root.LCRHills?.level(s)||{s,own:p=>p};
 try{
  root.LCRStreets.draw({s:flat.s,terrain:s,sunny:sunUp(s),group:(x,y,r,emit,footprint,...rest)=>group(x,y,r,emit,footprint&&flat.own(footprint),...rest),face,deckFace,box,ground,cam:null,visible:()=>true,
   hardware:true,halo:renderer.halo,skin:kind=>renderer.body(kind>0,kind),panel:(pts,name)=>renderer.panel(pts,name,NEAR),time:0});
 }finally{gpu=previous;}
}
// What the sun sees of a gate, a crate or a pump that still stands: the corners
// of its triangles, without the lamps and the words that hang on it.
const outlines=new WeakMap();
function outline(s,p){
 const kept=outlines.get(p);
 if(kept)return kept;
 const corners=[],was=gpu,said=labels.length,no=()=>{};
 gpu={halo:no,panel:no,body:no,shade:no,item:no,add:no,puff:no,part:no,wheel:no,face(pts,c,light,opacity=1){
  if(opacity>.6)for(let i=2;i<pts.length;i++)corners.push(...pts[0],...pts[i-1],...pts[i]);
 }};
 try{
  if(p.feature==='shutter'||p.feature==='breakable'||p.feature==='pump')root.LCRStreets.draw({s,only:p,cam:{x:1e7,y:1e7,z:0},face,deckFace,box,ground:no,sign:no,visible:()=>true,halo:no,panel:no,time:0,quiet:true,hardware:true});
  else if(p.feature==='screen-door')movieScreen(p,0);
  else drawProp(p,s.props,s.arena==='fossil',0,true);
 }finally{gpu=was;labels.length=said;}
 const out=new Float32Array(corners);
 outlines.set(p,out);return out;
}
function prepare(s){
 if(!s.full)return;
 root.LCRStreets.prepare(s);
 root.LCRRoad?.prepare(s,bake);
}
let vigCache={ctx:null,w:0,h:0,soft:false,sun:false,grad:null};
function draw(g,s,o){
 // viewCar is this player's seat in a room, or the friend they are watching.
 const reqView=o&&Number.isInteger(o.viewCar)?o.viewCar:0;
 viewId=s.cars?.[reqView]?reqView:0;
 try{
 fullMap=!!s.full;dash=o.dash||1;frameTime=o.dt||1/60;ctx=g;w=o.w;h=o.h;cx=w/2;cy=h*.45;f=Math.min(w*.95,h*1.0);faces=[];labels=[];
 const fossil=s.arena==='fossil',admission=s.chapter==='last-admission'||s.full&&fossil,lot=s.arena==='drivein',iron=s.arena==='ironworks',suburbs=s.arena==='suburbs',field=s.arena==='airport',pier=s.arena==='pier';
 // A guest is the rival you ride along with after your own car is out.
 const guest=o.guest||0,p=s.cars[guest||viewId],isGarage=o.mode==='garage', carAngle=p.a,aspect=w/Math.max(h,1);
 const a=isGarage?carAngle-.76+(o.orbit||0):carAngle;
 // At speed ease the chase a little toward the actual travel vector.
 // The car stays centred through a slide. Reversing and tight pivots
 // return to the nose, with no secondary camera kick on boost or impact.
 const follow=(o.mode==='playing'||guest)&&!o.photo&&!o.lens&&!o.reduce&&!o.calm;
 const travel=follow?p.vx*Math.cos(a)+p.vy*Math.sin(a):0;
 const speedLead=limit((travel-185)/220,0,1);
 const slip=speedLead?Math.atan2(p.vy,p.vx)-a:0;
 const lead=speedLead*limit(Math.atan2(Math.sin(slip),Math.cos(slip))*.26,-.114,.114);
 // Look into a committed turn, easing back toward the nose after a hit.
 // Sample the simulated heading so duplicate renders cannot add rotation.
 const elapsed=prev===s&&cam?s.time-cam.at:0;
 const sameRide=prev===s&&cam&&cam.viewId===viewId&&elapsed>=0&&elapsed<.15&&Math.hypot(p.x-cam.driverX,p.y-cam.driverY)<100;
 const continuous=follow&&sameRide;
 const rate=continuous&&elapsed>0?ang(a,cam.heading)/elapsed:0;
 const hit=follow&&p.hit>0;
 const target=hit||Math.abs(rate)>5||p.flight>0?0:limit(rate*.049,-.12,.12)*limit((travel-96)/190,0,1);
 const look=continuous?ease(cam.look||0,target,1-Math.exp(-elapsed*(hit?20:12))):0;
 // Two other seats on the same car. Looking behind turns the chase camera
 // round to the front bumper. The hood rides the car, which is left undrawn.
 const outside=isGarage||o.photo||!!o.lens,behind=!outside&&!!o.rear&&o.mode==='playing',hood=!outside&&!behind&&!!o.hood;
 const seat=behind?1:hood?2:0;
 // The mouse swings the chase camera round the car, or turns the driver's
 // head. It is added to the eased heading, so letting go never lags behind.
 const turn=outside||behind?0:o.lookX||0,tilt=outside||behind?0:o.lookY||0;
 const viewAngle=o.photo?carAngle-.76+(o.orbit||0):behind?a+Math.PI:hood?a:a+lead*(hit?.25:1)+look;
 const wide=s.full&&!isGarage;
 const rush=!isGarage&&!o.reduce?limit((p.vx*Math.cos(carAngle)+p.vy*Math.sin(carAngle)-55)/285,0,1):0;
 const narrow=aspect<.85;
 if(wide)f*=narrow?.79:.89;
 if(o.mode==='playing'&&!o.reduce&&o.boosting)f*=.928;
 const clearance=isGarage?0:[0,14,24,5,9,18,12,9,7,5,19][p.type]||0;
 const pullback=s.night?speedLead:0;
 const z=o.photo?48+(o.photoTilt||0):isGarage?38:hood?HOOD[1]+clearance*.3:(narrow?67:58)+clearance+rush*(narrow?4:6)+(wide?9:0)+pullback*(narrow?4:7);
 const back=hood?-HOOD[0]:isGarage||o.photo?(p.type===1||p.type===2||p.type===4||p.type===5||p.type===10?124:108):(narrow?120:116)+clearance*1.25+rush*(narrow?13:22)+(wide?15:0)+pullback*9;
 if(isGarage&&!o.photo){
  // Frame the car between the driver files and the nameplate. The portrait
  // sign scrolls, but the showroom stays put when a new car is selected.
  cx=w*.738;cy=h*.374+Math.max(h-w,0)*.16;
  f=Math.min(f,w*.79);
  if(o.preview>110){
   const room=o.preview-110;
   // The boom, roof racks and tall cab move the centre of each silhouette.
   const centre=[.19,.094,.068,.19,.15,.117,.14,.17,.165,.19,.12][p.type]??.16;
   f=Math.min(w*1.32,room*(p.type===2?1.94:centre<=.14?2.14:2.36));cx=w*.5;
   cy=110+room*.47-f*centre;
  }else if(h<=515&&w>h){
   f*=p.type===2?.85:.91;cy=h*.363;
   if(p.type===2)cy=Math.max(cy,99+f*.155);
  }
 }
 // Orbit around the actual axle. Clamping the camera to the track used to
 // push the player underneath the lens when reversing into a perimeter wall.
 if(!cam||prev!==s||isGarage||o.photo||cam.seat!==seat||cam.guest!==guest||cam.viewId!==viewId){cam={a:viewAngle+turn,nose:viewAngle,z,back,seat,guest,viewId};}
 else {
  const k=1-Math.exp(-o.dt*(hit?16:10+speedLead*3));
  cam.nose=viewAngle-limit(ang(viewAngle,cam.nose)*(o.reduce?0:1-k),-.26,.26);cam.a=cam.nose+turn;
  cam.back=ease(cam.back,back,k);cam.z=ease(cam.z-(cam.lift||0),z,k);
 }
 cam.at=s.time;cam.heading=a;cam.look=look;cam.viewId=viewId;
 const air=(p.z||0)-(p.roadZ||0);
 cam.lift=(p.roadZ||0)+air*(hood?1:o.reduce?.68:.85);
 cam.z+=cam.lift;
 cam.x=p.x-Math.cos(cam.a)*cam.back;
 cam.y=p.y-Math.sin(cam.a)*cam.back;
 cam.chase=!isGarage;cam.driverX=p.x;cam.driverY=p.y;cam.driverZ=p.z||0;cam.deck=p.deck;cam.bridges=s.bridges;
 prev=s;F=[Math.cos(cam.a),Math.sin(cam.a)];R=[-F[1],F[0]];
 // Look along the road on a climb. Follow its height under the camera,
 // keeping the car in frame on the transition back to level ground.
 let pitch=isGarage?.093:(admission?.135:lot?.125:wide?.168:.22)+air*(o.reduce?.68:.85)*.0017+clearance*.0031;
 if(hood){
  // The tyres report zero grade in the air. Follow the arc instead so the
  // landing comes into view before contact. Ease only the car's pitch,
  // leaving mouse look immediate and cutting on seat changes and warps.
  let slope=Math.atan(p.grade||0);
  if(p.leap){
   const speed=Math.max(210,Math.hypot(p.vx,p.vy));
   slope=limit(Math.atan2(p.airVz,speed),-.42,.42)*(p.vx*Math.cos(a)+p.vy*Math.sin(a))/speed;
  }else if(sameRide&&cam.leaping&&!p.grade&&p.deck<0&&root.LCRArenas?.terrainAt){
   // Contact comes one tick before the tyres report the new grade.
   const q=root.LCRArenas.terrainAt(s,p.x,p.y);
   slope=Math.atan(q.gx*Math.cos(a)+q.gy*Math.sin(a));
  }
  cam.leaping=!!p.leap;
  const tip=slope+limit(p.airPitch||0,-.42,.42)*(o.reduce?0:.6);
  if(!sameRide||cam.hoodTip===undefined||!root.LCRArenas?.rolling?.(s))cam.hoodTip=tip;
  else cam.hoodTip+=limit((tip-cam.hoodTip)*(1-Math.exp(-elapsed*11)),-elapsed*1.6,elapsed*1.6);
  pitch=.05-cam.hoodTip*Math.cos(turn);
 }
 else if(p.deck>=0){
  const b=s.bridges[p.deck],u=b.vertical?p.y-b.y:p.x-b.x,v=b.vertical?F[1]:F[0];
  const behind=root.LCRArenas.elevation(b,u-v*cam.back);
  const ahead=root.LCRArenas.elevation(b,u+v*124);
  const diff=behind-p.roadZ;
  cam.lift+=diff;cam.z+=diff;
  pitch+=Math.atan2(behind-ahead,cam.back+124);
 }
 if(wide&&!hood&&p.deck<0&&s.hills?.length&&root.LCRArenas?.terrainAt){
  const behindZ=root.LCRArenas.terrainAt(s,p.x-F[0]*cam.back,p.y-F[1]*cam.back).z;
  const aheadZ=root.LCRArenas.terrainAt(s,p.x+F[0]*150,p.y+F[1]*150).z,fall=Math.atan2((p.roadZ||0)-aheadZ,190);
  if(root.LCRArenas.rolling?.(s)){
   // Swing the whole rig with the hill: lower and looking up on a climb,
   // higher and looking down on the way back. The car keeps its place.
   const tip=limit(fall*.6,-.26,.28);
   cam.tip=cam.tip===undefined||!(o.dt>0)?tip:ease(cam.tip,tip,1-Math.exp(-o.dt*5));
   const swing=Math.tan(cam.tip)*cam.back;
   cam.z+=swing;cam.lift+=swing;pitch+=cam.tip;
  }else pitch+=limit(fall*.42,-.16,.22);
  if(cam.z<behindZ+38){const lift=behindZ+38-cam.z;cam.z+=lift;cam.lift+=lift;}
 }
 // The taller chase rigs can otherwise pass through the underside of a
 // bridge. Ease down before the lens enters and preserve the car's framing.
 if(wide&&!hood&&p.deck<0)for(const b of s.bridges){
  const [u,v]=root.LCRArenas.bridgeUV(cam,b);
  const distance=Math.max(0,Math.abs(u)-b.half,Math.abs(v)-b.r);
  const drop=Math.max(0,cam.z-(b.rise-25))*limit(1-distance/100,0,1);
  if(drop>0){
   pitch+=Math.atan2(cam.z-drop-p.z,cam.back)-Math.atan2(cam.z-p.z,cam.back);
   cam.z-=drop;cam.lift-=drop;
  }
 }
 pitch+=tilt;
 // Aim the lens at the body, even at the extremes of a photo orbit.
 if(o.photo){
  // A still can jump backwards or be redrawn indefinitely with the same clock.
  // Derive trails from shot age instead of appending each scrub to the live cache.
  cam.replay=true;
  f*=o.photoZoom||1;cy=h*.52;
  pitch=Math.atan2(cam.z-(p.z||0)-12,cam.back);
  prev=null;
 }
 // The replay looks through a roadside lens instead of the chase camera.
 const lens=o.lens;
 if(lens){
  Object.assign(cam,{a:lens.a,x:lens.x,y:lens.y,z:lens.z,back:lens.back,lift:0,replay:true,chase:true,driverX:lens.tx,driverY:lens.ty,deck:lens.deck});
  pitch=lens.pitch;f*=lens.zoom;cy=h*.5;F=[Math.cos(cam.a),Math.sin(cam.a)];R=[-F[1],F[0]];prev=null;
 }
 sp=Math.sin(pitch);cp=Math.cos(pitch);
 const shakeAmt=o.mode==='playing'&&!o.reduce?limit(o.shake||0,0,1):0;
 if(shakeAmt>0){
  const amp=shakeAmt*7.5;
  cx+=Math.sin(s.time*59)*amp;
  cy+=Math.cos(s.time*73)*amp*.8;
 }
 const calm=!!o.calm||!!o.reduce;
 const storm=stormFlash(s,o.mode,calm);
 const bursts=isGarage?null:recordScorch(s,o.flashes);
 fxLevel=effectLevel(s,o);
 let close=0;
 if(bursts)for(let i=bursts.length-1;i>=0;i--){
  const d=bursts[i],age=s.time-d.t;if(age>=1.35)break;
  if(Math.hypot(d.x-p.x,d.y-p.y)<265)close+=Math.min(1,(1.35-age)/.7);
 }
 cam.burstLoad=Math.max(0,close-1)*.13;
 const lights=o.mode==='garage'?[]:gatherLights(s,o.flashes,s.time,o.reduce,calm);
 const dim=s.mutators?.blackout?.75:Math.max((s.air?.dim||0)*(calm?.38:.86),faceLights(s,calm)*.39);
 const {wx,second}=skyOf(s);
 lampMist=isGarage||second?.day||!wx?0:limit(((wx.rain||0)*.65+(wx.fog||0)*.78-.22)*1.16,0,1);
 const breeze=o.reduce||!root.LCRWild?null:root.LCRWild.wind(s,wx,calm);
 windNow=o.reduce?{x:0,y:0,k:0}:(breeze||{x:.86,y:-.50,k:.65});
 gpu=root.LCRRoad?.begin({ctx,w,h,cx,cy,f,F,sp,cp,cam,s,breeze,boosting:o.boosting,lights,storm,calm:calm||o.reduce,dt:o.dt,time:o.reduce?0:s.time||0,dim,mode:o.mode,pressure:fxLevel,photo:o.photo,capture:o.capture,focus:o.focus,me:s.cars[viewId],outline},bake);
 soft=!!gpu?.films?.()&&!isGarage;scene=s;if(!isGarage)watchBolts(s);
 // WebGL blends completely into the horizon at 2,820 units. Keep the
 // bounds check outside that band, even on the broadest streets.
 horizon=s.full?(gpu?2860:1580):1180;
 if(gpu){
  if(!fossil&&!lot&&!iron&&!suburbs&&!pier&&!field)overhead();
 }else{
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,field?'#0a1230':pier?'#10172d':suburbs?'#0a0f22':iron?'#1c0d0e':lot?'#221039':fossil?'#0d1930':s.full?'#120e2b':'#0c0d11');bg.addColorStop(.44,field?'#39456f':pier?'#42516d':suburbs?'#2b3048':iron?'#7a311a':lot?'#ef7055':admission?'#578399':fossil?'#394047':s.full?'#643966':'#262125');bg.addColorStop(1,'#131215');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 if(fossil||lot||pier||suburbs||s.full&&!iron){
  const az=lot?-.69:pier?1.0:suburbs?.54:fossil?.31:field?-.57:-.42;
  const angle=ang(az,cam.a),px=cx+f*Math.tan(limit(angle,-1.5,1.5)),py=h*.16,r=Math.min(w,h)*.24;
  ctx.fillStyle=lot?'#ffe2d378':'#e5efff99';
  for(let i=0;i<78;i++){
   const x=cx+ang(i*2.4,cam.a)*f;
   if(x>0&&x<w)ctx.fillRect(x,h*(.018+(i*17%53)/230),i%4?1:1.6,1.3);
  }
  const halo=ctx.createRadialGradient(px,py,0,px,py,r);
  halo.addColorStop(0,lot?'#ffb46788':'#93cbee60');halo.addColorStop(1,'#94cfff00');
  ctx.fillStyle=halo;ctx.fillRect(px-r,py-r,r*2,r*2);
  if(fossil||pier||s.full){
   ctx.fillStyle=lot?'#ffc978':fossil||pier?'#d9f6ff':'#f3e1fa';
   ctx.beginPath();ctx.arc(px,py,r*(lot?.42:.21),0,TAU);ctx.fill();
  }
  if(!s.full)fossilSky();
 }
 if(s.full){
  // The floor continues under distant buildings beyond the detailed tiles.
  const edge=cy-f*sp/cp,base=ctx.createLinearGradient(0,edge,0,edge+f*.105);
  distantLights(s,edge);
  base.addColorStop(0,field?'#2c3340':pier?'#22414c':suburbs?'#202638':iron?'#3b231e':lot?'#51323b':fossil?'#213241':'#262938');
  base.addColorStop(1,field?'#1c222c':pier?'#172d38':suburbs?'#151b2a':iron?'#241614':lot?'#302332':fossil?'#182732':'#26262e');
  ctx.fillStyle=base;ctx.fillRect(0,edge,w,Math.max(0,h-edge));
 }
 if(!fossil&&!lot&&!iron&&!suburbs&&!pier&&!field)overhead();
 const {left=0,right=1540,top=0,bottom=930}=s.bounds||{};
 // Anchor tiles to the same grid at the outer wall and in the interior.
 const land=s.full?root.LCRHills?.landOf(s):null,risen=(x,y)=>!!land&&root.LCRHills.height(land,x,y)>.05;
 const T=55,xx=left+Math.floor((cam.x-left)/T)*T,yy=top+Math.floor((cam.y-top)/T)*T;
 for(let y=Math.max(top,yy-825);y<Math.min(bottom,yy+880);y+=T)for(let x=Math.max(left,xx-825);x<Math.min(right,xx+880);x+=T){
  const v=(Math.imul(x+11,15611)^Math.imul(y+67,701))>>>0,beam=floorLight(x+T/2,y+T/2,p);
  const d=Math.hypot(x-cam.x,y-cam.y);if(d>(s.full?820:915)||risen(x+T/2,y+T/2))continue;
  const cover=s.full?limit((820-d)/165,0,1):1;
  const isLane=(y>=110&&y<=170)||(y>=750&&y<=812);
  if(pier){
   const water=y+T/2>=1460,board=y+T/2>=618;
   const color=water?['#184455','#1a4859','#1c4758','#194152'][v%4]:board?['#65504b','#614c47','#69534e','#604b48'][v%4]:['#3c3742','#403a44','#3b3943','#433c46'][v%4];
   ground(x,y,Math.min(T,right-x),Math.min(T,bottom-y),0,color,beam,true,cover);
   if(d<500&&water)for(let j=0;j<3;j++)ground(x+v%14+j*4,y+5+j*16,12+v%21,1.3,.04,j%2?'#528f9c':'#5ea4ad',1,true,.35);
   if(d<390&&board&&!water)ground(x,y,Math.min(2,right-x),Math.min(T,bottom-y),.06,'#332e36',1,true,.58);
   continue;
  }
  if(iron){
   const color=y>=370&&y<560?'#59342b':['#362827','#3d2c2a','#342525','#42302d'][v%4];
   ground(x,y,Math.min(T,right-x),Math.min(T,bottom-y),0,color,beam,true,cover);
   if(d<420)ground(x+v%26,y+v%44,5+v%22,2,.04,'#9e6042',1,true,.35);
   continue;
  }
  if(field){
   const color=['#2b352f','#2e3831','#29332f','#303931'][v%4];
   ground(x,y,Math.min(T,right-x),Math.min(T,bottom-y),0,color,beam,true,cover);
   if(d<420)ground(x+v%26,y+v%44,3+v%14,1.4,.04,'#6f7a4e',1,true,.4);
   continue;
  }
  if(lot){
   const color=y>=375&&y<550?'#70413c':['#4f373c','#53383c','#52373a','#4d3437'][v%4];
   ground(x,y,Math.min(T,right-x),Math.min(T,bottom-y),0,color,beam,true,cover);
   if(d<425)ground(x+v%26,y+v%44,4+v%23,2,.04,'#ad7356',1,true,.38);
   continue;
  }
  if(admission){
   ground(x,y,Math.min(T,right-x),Math.min(T,bottom-y),0,['#263b4b','#24394b','#263847','#2c404d'][v%4],beam,true,cover);
   if(d<390){
    ground(x+3,y+v%48,14+v%31,1.4,.01,'#8ec2d1',1,true,.22);
    if(v%3===0)ground(x+17,y+10,23,6,.02,'#101e31',1,true,.42);
   }
   continue;
  }
  ground(x,y,Math.min(T,right-x),Math.min(T,bottom-y),0,fossil?'#343838':'#272530',1,true,cover);
  if(x+1<right&&y+1<bottom)ground(x+1,y+1,Math.min(T-1,right-1-x),Math.min(T-1,bottom-1-y),.007,fossil?fossilAsphalt[v%fossilAsphalt.length]:isLane?'#514752':x>=1210?concrete[v%concrete.length]:grime[v%grime.length],beam,true,cover);
  if(!fossil&&isLane&&x%2===0)ground(x+9,y+25,29,2,.01,'#be8e63',.72,true,cover);
  if(d<330&&v%3===0)ground(x+8,y+14,17,2,.012,'#332d36');
  if(d<440&&v%5===0){
   const q=(v>>>4)%18;face([[x+6,y+14,.016],[x+16+q,y+7,.016],[x+40,y+22,.016],[x+31,y+29+q%12,.016],[x+7,y+33,.016]],'#2b2025',.8,true,.44);
   ground(x+13,y+24,18+q,2,.019,'#84695e',1,true,.30);
  }
  if(d<270){for(let j=0;j<5;j++){const q=v>>>j*3;ground(x+3+q%42,y+3+(q>>>5)%42,2+q%5,1+q%2,.02,j%2?'#231f2a':'#7b6666',1,true,.32);}
  if(v%5===0){ground(x+8,y+7,3,33,.022,'#1d1c27',1,true,.38);ground(x+21,y+6,3,33,.023,'#1d1c27',1,true,.38);}
  }
 }
 if(!fossil&&!lot&&!iron&&!pier&&!field)for(const [x,y,c] of [[235,430,'#c07562'],[490,465,'#906359'],[1325,455,'#6b8e75'],[790,445,'#528095'],[745,808,'#ca8958']]){
  for(let j=4;j>=1;j--){
   const a=j*26,b=j*33,ring=Array.from({length:8},(_,i)=>{const t=i*TAU/8;return [x+a*Math.cos(t),y+b*Math.sin(t),.035];});
   face(ring,c,1,true,.049);
  }
 }
 }
 const core=!s.full||visible(770,465,1090);
 if(s.full&&!gpu){
  const land=root.LCRHills?.landOf(s);
  // On real hills the land brings its own roads. The painted lines stay on level ground.
  if(land)root.LCRHills.sketch(land,{s,face,visible,x:cam.x,y:cam.y});
  root.LCRStreets.pavement({s,face:land?(pts,...look)=>{if(root.LCRHills.height(land,pts[0][0],pts[0][1])<.05)face(pts,...look);}:face,visible});
 }
 if(core){
  if(lot)onLand(()=>lotGround(s.full));else if(fossil)onLand(fossilPaint);else if(!iron&&!suburbs&&!pier&&!field)dockPaint();
  if(admission)wetRoad();
 }
 for(const pad of s.pads||[])if(!s.full||visible(pad.x,pad.y,180))jumpLane(pad,o.reduce?0:s.time,s.props);
 roadMotion(s,o.reduce,calm);drawOilTrails(s,s.time);drawDamageDebris(s,s.time,o.reduce||calm);
 drawScorch(s,o.reduce?null:o.flashes,s.time);
 drawSkids(s,s.time);
 firePools(s,s.time,o.reduce,calm);
 drawHazards(s,s.time,o.reduce);
 if(s.show)root.LCRShowFX?.draw(showKit(s,o.reduce,calm));
 scene=s;bossWarnings(s,s.time,o.reduce);
 const truck=s.cars[1];
 if(truck?.hp&&truck.tow){
  const target=s.cars[truck.tow.id];
  const dx=target.x-truck.x,dy=target.y-truck.y,len=Math.max(1,Math.hypot(dx,dy));
  const link=(k,offset)=>[truck.x+k*dx+offset*dy/len,truck.y+k*dy-offset*dx/len,11];
  for(let i=0;i<12;i++)face([link(i/12,-2),link(i/12,2),link((i+.7)/12,2),link((i+.7)/12,-2)],'#ffc45e',1.2);
 }
 // Amber arcade and mint service chevrons make the routes readable in first gear.
 for(const gate of s.props)if(gate.kind==='gate'&&gate.feature!=='signal'&&gate.feature!=='shutter'&&gate.feature!=='breakable'&&core){
  const mid=gate.y+gate.h*.5, left=gate.x+gate.w*.5<770, col=lot?'#ffda75':left?'#e29b58':'#75c5b4';
  if(!fossil&&!lot)gateLights(gate,iron?(gate.broken?'#76ffc1':'#ff9237'):left?'#ff5082':'#49f1df');
  for(const d of [-1,1])for(const offset of [22,44,66]){
   const x=(d<0?gate.x:gate.x+gate.w)+d*offset;
   const arrow=[[0,-19],[-11,0],[0,19],[5,19],[-6,0],[5,-19]];
   face(arrow.map(([a,b])=>[x+d*a,mid+b,.075]),col,.86,true,gate.broken?.39:.75);
  }
 }
 if(!isGarage&&!o.photo&&s.full&&!lens&&!guest){
  routeArrows(s);
  if(s.sprint?.gate||s.race?.gate)sprintGate(s,(s.sprint||s.race).gate);
  if(s.sprint?.echo)sprintGhost(s,s.sprint.echo,calm);
  if(s.race&&!behind&&!calm&&!o.reduce)slipstream(s,p);
 }
 if(!isGarage&&(s.broadcast||s.convoy))root.LCRTrafficFX?.draw(s,{face,halo,sign,visible,item:gpu?.item,veil:gpu?.veil,quiet:o.reduce||calm});
 if(!isGarage&&!o.photo&&!cam.replay)for(const q of s.pickups)if(!s.full||visible(q.x,q.y,45))supplyStand(q,s,o.reduce||calm);
 gpu?.body(true);
 const hulks=s.hulks||[];
 for(const c of s.cars){
  if(c.sunk){if(!isGarage&&visible(c.x,c.y,160))sunkSplash(c,s.time,o.reduce||calm);continue;}
  if(c.hp<=0&&hulks.some(q=>q&&q.id===c.id&&q.born<=s.time))continue;
  gpu?.veil?.(c.id!==viewId&&!o.photo&&!cam.replay?sheerness(c,o.dt):1);
  if(c.id===viewId?!hood:!isGarage&&(!s.full||visible(c.x,c.y,105))){
   const thrust=c.id===viewId&&!o.photo&&!cam.replay?o.boosting:c.boosting&&!(c.cloak>0);
   model(c,s.time,s.props,admission,s.chapter||s.full,thrust,o.reduce,calm);
  }
 }
 gpu?.veil?.(1);
 for(const hulk of hulks){
  if(!hulk||hulk.born>s.time||!visible(hulk.x,hulk.y,180))continue;
  if(!chassis.has(hulk))chassis.set(hulk,{time:s.time,stage:3,travel:0,heading:hulk.a,steer:0,spin:0,pitch:0,lean:0,z:0,bob:0,heave:0,bank:0,kickX:0,kickY:0,dirt:0,wheelZ:[0,0,0,0]});
  model(hulk,s.time,s.props,admission,s.chapter||s.full,false,o.reduce,calm);
 }
 gpu?.body(false);
 // Keep the normal lens near plane for side walls, signs and guardrails.
 const site=s.night?.sites?.[0],fall=site&&root.LCRCollapseFX?root.LCRCollapse.phase(site,s.time,o.reduce):0;
 const fallenMesh=fall?site.mesh:null;
 const hideScreen=core&&lot&&s.props.some(q=>q.feature?.startsWith('screen-')&&obstructs(q));
 if(core&&!hideScreen){
  if(lot)movieScreen(s.props.find(q=>q.feature==='screen-door'),o.reduce?0:s.time,fall);
  else if(fossil)fossilFixtures(admission,s.full);else if(!iron&&!pier&&!field)fixtures(s.full);
 }
 if(s.air?.active&&!isGarage)signalStreet(s,calm,obstructs);
 for(const p of s.props)if(!p.style&&p.feature!=='signal'&&p.feature!=='shutter'&&p.feature!=='breakable'&&p.feature!=='pump'&&!obstructs(p)&&(!s.full||visible(p.x+p.w/2,p.y+p.h/2,Math.max(p.w,p.h)+58)))drawProp(p,s.props,admission,s.time,o.reduce);
 const env={s,me:s.cars[viewId],cam,face,deckFace,box,ground,sign,visible,halo,obstructs,fallenMesh,hideScreen:hideScreen||!!(lot&&fall),time:o.reduce?0:s.time,quiet:o.reduce};
 if(s.full){
  const steam=soft&&iron&&!o.reduce?(x,y,z)=>stackSteam(x,y,z,s.time,calm):null;
  const streets={...env,lay,sunny:sunUp(s),item:gpu?.item,shade:gpu?.shade,calm,steam,skin:kind=>gpu?.body(kind>0,kind),panel:(pts,name)=>gpu.panel(pts,name,NEAR),hardware:!!gpu};
  if(gpu){
   const rolling=breeze&&!isGarage?root.LCRWild.weeds(s,breeze):[],kept=root.LCRProps?.update(s,o.flashes),loose=kept&&rolling.length?[...kept,...rolling]:kept;
   if(loose){
    gpu.loose?.(loose);
    for(const q of loose){
     const dx=q.x-cam.x,dy=q.y-cam.y,away=Math.hypot(dx,dy);
     if(away<1500&&dx*F[0]+dy*F[1]>-30)gpu.shade?.(q.cx??q.x,q.cy??q.y,q.home?q.z:s.hills?.length?root.LCRArenas.terrainAt(s,q.cx??q.x,q.cy??q.y).z:0,q.a||0,q.r*1.25,q.r*1.1,.42*Math.min(1,(1500-away)/500));
    }
   }
  }
  root.LCRStreets.draw(streets);
  if(site&&visible(site.x,site.y,660))root.LCRCollapseFX?.draw(site,fall,{...showKit(s,o.reduce,calm),obstructs,sign,shade:gpu?.shade,hardware:!!gpu,hideScreen});
 }
 root.LCRPlaces?.draw(env);
 for(const z of s.zones){box(z.x-19,z.y-12,38,25,0,9,'#755b56');box(z.x-8,z.y-10,21,15,8,6,'#635363');}
 for(const m of s.mines)deployedDevice(m,m.kind==='mine'?'mine':'decoy',s,calm,lot);
 for(const rm of s.remotes||[])deployedDevice(rm,'charge',s,calm,lot);
 for(const c of s.crumbs){
  if(!visible(c.x,c.y,28))continue;
  const q=limit(c.k,2,7),z=(c.baseZ||0)+(c.lies&&c.z!==undefined?c.z:Math.max(1,c.z??c.life*17));
  const colors=c.material==='panel'?panelColors(s,c):fractureColors[c.material];
  if(colors&&(q>3||c.material==='confetti')){
   fragment(c,z,colors,calm);
  }else if(q>4.8){
   const r=q*.55*lensSize(c.x,c.y),a=c.spin||0,u=Math.cos(a)*r,v=Math.sin(a)*r,m=a*1.3+(c.x+c.y)*.01;
   chip([c.x,c.y,z],[u,v,0],[-v*.7*Math.cos(m),u*.7*Math.cos(m),r*.7*Math.sin(m)],c.color,nearFade(c.x,c.y),(c.baseZ||0)+.3);
  }
  else {const dx=c.vx*.04,dy=c.vy*.04,r=q*.6;
   face([[c.x-dx,c.y-dy,z+2],[c.x-r,c.y,z],[c.x+r,c.y+r,z+r]],c.color,1.45,false,limit(c.life*3,0,1)*nearFade(c.x,c.y));}
 }
 drawTracers(s,calm);
 for(const q of s.shots)projectile(q,calm,o.reduce);
 drawArcs(s,s.time,o.reduce);
 combatEffects(o.flashes||[],s.time,o.reduce,calm);
 if(breeze&&!isGarage){
  const sky=root.LCRSky?.mood(skyNumber[s.arena]||0,root.LCRSky.hour(s));
  root.LCRWild.draw({...showKit(s,o.reduce,calm),plain:!gpu},{air:breeze,wx,sunny:!!second?.day,light:sky?.tint[0]>1.1,flashes:o.flashes});
 }
 if((o.mode==='playing'||o.photo)&&!o.reduce&&(s.full||s.arena))weather(s,p,storm,calm,o.photo||cam.replay);
 if(!fossil&&!lot&&!iron&&!suburbs&&!pier&&!field)sign(s.full?'CLOCK COURT':'FOOD COURT',765,375,67,'#a8cde7',1.05,s.props);
 // Gather the instanced models only after the street obstacles and traps
 // have submitted this frame's poses. Compact maps collect them in finish().
 if(gpu&&s.full)gpu.scenery(visible,obstructs,o.dt,fallenMesh);
 if(gpu)gpu.finish();
 else faces.sort((a,b)=>b.d-a.d).forEach(paint);
 if(isGarage&&!o.photo){
  // Keep the location's neon lit behind the featured vehicle.
  for(const t of labels)if(t.s>12&&t.x+t.s*t.text.length*.35<w&&/^(NORTH ARCADE|MOONLIGHT 6|FOSSIL FALLS|87.3 FM)$/.test(t.text))drawLabel(t);
 }
 let aim;
 if(o.mode==='playing'&&!o.photo&&!o.intro&&p.hp>0&&!s.sprint&&!s.fuse){
  const gun=s.mutators?.bumper?'bumper':triggerGun(p);
  const heading=root.Wreck?.shotHeading?.(s,p,gun)??p.a;
  const a=view([p.x+Math.cos(heading)*180,p.y+Math.sin(heading)*180,13+(p.z||0)+(p.grade||0)*180]);
  if(a[2]>NEAR){
   const [x,y]=screen(a);
   if(x>20&&x<w-20&&y>20&&y<h-20)aim={x,y,gun,heading};
  }
 }
 const lane=aim&&{heading:aim.heading},locked=aim?linedUp(s,lane):null;
 if(!isGarage&&!o.photo&&!cam.replay){arrangeLabels(aim,locked);labels.sort((a,b)=>b.d-a.d).forEach(drawLabel);}
 if(!isGarage&&!o.photo&&s.weather)weatherOverlay(s,calm||o.reduce);
 const softVig=o.preview>88,sun=sunUp(s);
 if(vigCache.ctx!==ctx||vigCache.w!==w||vigCache.h!==h||vigCache.soft!==softVig||vigCache.sun!==sun){
  const shade=ctx.createRadialGradient(w*.5,h*.51,Math.min(w,h)*.24,w*.5,h*.51,Math.hypot(w,h)*.56);
  shade.addColorStop(0,'#08091a00');shade.addColorStop(.52,sun?'#0909140a':'#09091422');shade.addColorStop(1,sun?'#07070e46':softVig?'#07070e74':'#07070edb');
  vigCache={ctx,w,h,soft:softVig,sun,grad:shade};
 }
 ctx.fillStyle=vigCache.grad;ctx.fillRect(0,0,w,h);
 if((o.mode==='playing'||o.photo)&&!o.reduce){
  ctx.save();
  if(!gpu&&dim>0){
   ctx.fillStyle='rgba(5,6,11,'+dim*.68+')';ctx.fillRect(0,0,w,h);
  }
  if(!o.photo&&!gpu&&!calm&&o.boosting&&Math.hypot(p.vx,p.vy)>300){
   ctx.strokeStyle='#85f3ff55';ctx.lineWidth=1.5;ctx.beginPath();
   for(let i=0;i<14;i++){
    const a=i*TAU/14+s.time*.4,r0=Math.min(w,h)*.36,r1=Math.hypot(w,h)*.55;
    ctx.moveTo(w*.5+Math.cos(a)*r0,h*.5+Math.sin(a)*r0);
    ctx.lineTo(w*.5+Math.cos(a)*r1,h*.5+Math.sin(a)*r1);
   }
   ctx.stroke();
  }
  if(!o.photo&&(p.frozen>0||p.burning>0||p.shield>0)){
   const edge=p.frozen>0?'#65efff':p.burning>0?'#ff5b24':'#78f7ff';
   const alpha=(p.frozen>0?.28:p.burning>0?.2+.1*Math.sin(s.time*18):.16)*(calm?.6:1);
   const glow=ctx.createRadialGradient(w*.5,h*.5,Math.min(w,h)*.32,w*.5,h*.5,Math.hypot(w,h)*.56);
   glow.addColorStop(0,'#00000000');glow.addColorStop(1,edge);
   ctx.globalAlpha=alpha;ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  }
  ctx.restore();
 }
 if(aim){
   const {x,y,gun}=aim;
   const closed=root.Wreck?.attackLock?.(s,p);
   if(!closed){
    if(!s.mutators?.bumper&&!(p.panels?.jamUntil>s.time))leadCue(s,gun,locked);
    sight(s,p,x,y,gun,locked,!locked&&lane.blocked);
   }
   for(const r of s.cars){
    if(r.id===viewId||!r.hp||r.cloak>0||root.Wreck?.allies?.(s,viewId,r.id))continue;
    const d=Math.hypot(r.x-p.x,r.y-p.y);
    if(d>850)continue;
    const vp=view([r.x,r.y,18+(r.z||0)]);
    const onScreen=vp[2]>NEAR&&(() => {const pt=screen(vp);return pt[0]>16&&pt[0]<w-16&&pt[1]>16&&pt[1]<h-16;})();
    if(onScreen)continue;
    const bear=Math.atan2(r.y-p.y,r.x-p.x)-cam.a;
    const ex=Math.sin(bear),ey=-Math.cos(bear),m=Math.min((w*.46)/Math.max(.001,Math.abs(ex)),(h*.41)/Math.max(.001,Math.abs(ey)));
    const ix=limit(w*.5+ex*m,22,w-22),iy=limit(h*.5+ey*m,72*dash,h-(w<600?92:125)*dash);
    ctx.save();ctx.translate(ix,iy);ctx.rotate(bear);ctx.scale(dash,dash);
    ctx.beginPath();ctx.moveTo(0,-7);ctx.lineTo(5,5);ctx.lineTo(-5,5);ctx.closePath();
    // Distinguish the last rival or wave boss by shape as well as color.
    const priority=s.duel?.id===r.id||s.onslaught&&r.boss;
    ctx.fillStyle=priority?'#ffdb59':r.rivalName?'#ffb84d':'#ff667d';ctx.fill();ctx.strokeStyle='#120d18';ctx.lineWidth=1.5;ctx.stroke();
    if(priority){
     ctx.beginPath();ctx.moveTo(-6,1);ctx.lineTo(0,-13);ctx.lineTo(6,1);
     ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle='#ffdb59';ctx.lineWidth=2;ctx.stroke();
    }
    ctx.restore();
   }
   return {x,y,heading:cam.a,nose:cam.nose};
 }
 return {heading:cam.a,nose:cam.nose};
 }finally{viewId=0;}
}
root.LCR3D={draw};
root.LCR3D.prepare=prepare;
root.LCR3D.release=()=>{prev=scene=null;gpu?.release?.();};
})(window);
