(function(root){
'use strict';
let nearPlane=7;
const NEAR=7,TAU=2*Math.PI,limit=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=(a,b,k)=>a+(b-a)*k,ang=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
let cam,prev,ctx,w,h,f,cx,cy,F,R,sp,cp,faces=[],labels=[],colors=new Map();
const grime=['#48484a','#49413b','#595049','#3d4246','#504843','#4b453f','#574e4a','#3b4040'];
const concrete=['#4a504e','#4c514f','#50544f','#535450'];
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
const paintwork=['#d63c54','#e1a13c','#548bd0','#759d56'];
function tint(c,k,d){const n=Math.round(limit((d-235)/770,0,.84)*16), shade=Math.round(k*20),key=c+'|'+shade+'|'+n;if(colors.has(key))return colors.get(key);let hex=c.slice(1);if(hex.length===3)hex=hex.split('').map(x=>x+x).join('');const x=parseInt(hex,16),s=shade/20,t=n/16;const out='rgb('+Math.round(ease((x>>16)*s,21,t))+','+Math.round(ease(((x>>8)&255)*s,24,t))+','+Math.round(ease((x&255)*s,39,t))+')';colors.set(key,out);return out;}
function view(v){const x=v[0]-cam.x,y=v[1]-cam.y,z=v[2]-cam.z,a=x*F[0]+y*F[1];return [x*R[0]+y*R[1],a*sp+z*cp,a*cp-z*sp];}
function clip(vs){const out=[];for(let i=0;i<vs.length;i++){const a=vs[i],b=vs[(i+1)%vs.length],ok=a[2]>=nearPlane,next=b[2]>=nearPlane;if(ok)out.push(a);if(ok!==next){const t=(nearPlane-a[2])/(b[2]-a[2]);out.push([ease(a[0],b[0],t),ease(a[1],b[1],t),nearPlane]);}}return out;}
function screen(p){return [cx+p[0]*f/p[2],cy-p[1]*f/p[2]];}
function trace(points){ctx.beginPath();for(let i=0;i<points.length;i++){const p=points[i];if(i)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1]);}ctx.closePath();}
function face(pts,c,light=1,instant=false,opacity=1,bias=0,emissive=false){let vs=pts.map(view);if(vs.every(x=>x[2]<nearPlane)||vs.every(x=>x[2]>1200))return;if(vs.some(x=>x[2]<nearPlane))vs=clip(vs);if(vs.length<3)return;const d=vs.reduce((sum,v)=>sum+v[2],0)/vs.length;const a=vs.map(screen);if(a.every(p=>p[0]<-6)||a.every(p=>p[0]>w+6)||a.every(p=>p[1]<-6)||a.every(p=>p[1]>h+6))return;
 const row={points:a,d:d+bias,c:tint(c,light,emissive?d*.4:d),opacity};if(instant)paint(row);else faces.push(row);}
function paint(q){trace(q.points);ctx.globalAlpha=q.opacity;ctx.fillStyle=q.c;ctx.fill();ctx.globalAlpha=1;}
function ground(x,y,a,b,z,c,l=1,now=true,opacity=1){face([[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]],c,l,now,opacity);}
function polyBox(v,c,lights=[.67,.94,.77,.53,.98]){
 face([v[0],v[1],v[5],v[4]],c,lights[0]);face([v[1],v[2],v[6],v[5]],c,lights[1]);face([v[2],v[3],v[7],v[6]],c,lights[2]);face([v[3],v[0],v[4],v[7]],c,lights[3]);face([v[4],v[5],v[6],v[7]],c,lights[4]);
}
function box(x,y,a,b,z,d,c){polyBox([[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z],[x,y,z+d],[x+a,y,z+d],[x+a,y+b,z+d],[x,y+b,z+d]],c);}
function blocked(x,y,z,props){
 const dx=x-cam.x,dy=y-cam.y;
 // A label cannot be hidden by a wall already clipped out of the chase view.
 const start=nearPlane===NEAR?.015:Math.max(.015,nearPlane/view([x,y,z])[2]);
 for(const p of props){
  if(p.broken||p.kind!=='wall'&&p.kind!=='gate'&&p.feature!=='volcano')continue;
  let lo=start,hi=.985;
  if(Math.abs(dx)<.0001){if(cam.x<p.x||cam.x>p.x+p.w)continue;}
  else{const t=(p.x-cam.x)/dx,u=(p.x+p.w-cam.x)/dx;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));}
  if(Math.abs(dy)<.0001){if(cam.y<p.y||cam.y>p.y+p.h)continue;}
  else{const t=(p.y-cam.y)/dy,u=(p.y+p.h-cam.y)/dy;lo=Math.max(lo,Math.min(t,u));hi=Math.min(hi,Math.max(t,u));}
  if(lo<=hi&&Math.min(ease(cam.z,z,lo),ease(cam.z,z,hi))<=(p.kind==='gate'?59:p.feature==='volcano'?76:110))return true;
 }
 return false;
}
function sign(text,x,y,z,color,scale=1,props,range=670,armor){
 const p=view([x,y,z]);if(p[2]<Math.max(NEAR*2,nearPlane)||p[2]>range)return;const a=screen(p);if(a[0]<-220||a[0]>w+220||a[1]<-30||a[1]>h+30)return;
 if(props&&(a[0]<0||a[0]>w||blocked(x,y,z,props)))return;
 const size=limit(f/p[2]*10*scale,armor===undefined?8:11,w<500?22:36);
 const inset=Math.ceil(size*text.length*.31+4);
 labels.push({text,armor,x:props?limit(a[0],inset,w-inset):a[0],y:a[1],s:size,d:p[2],color});
}
function storefront(x,y,width,name,copy,col,side){
 const a=x+side*7;
 box(x-3,y-width/2,6,width,69,29,'#251f2b');
 box(a-1,y-width/2,2,width,95,3,col);
 box(a-1,y-width/2,2,width,69,2,col);
 if((cam.x-x)*side<=0)return;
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
function fixtures(){
 for(const [x,y,col] of [[243,436,'#e89953'],[461,450,'#9a9b75'],[745,571,'#c0bf8e'],[1022,448,'#e29662'],[1230,477,'#83b1a5']]){
  box(x-17,y-7,34,14,121,4,'#373238');box(x-12,y-3,24,6,120,2,col);
 }
 for(let i=0;i<1540;i+=94){box(i,-11,94,11,0,123,i%4===0?'#665254':'#514753');box(i,930,94,11,0,123,'#514753');}
 for(let j=0;j<930;j+=83){box(-11,j,11,83,0,123,'#554755');box(1540,j,11,83,0,123,'#4f4654');}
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
 if(Math.hypot(cam.x-edge,cam.y-y-b*.5)<465){
  for(let i=0;i<9;i++){
   const u=9+(i*37)%(b-25),z=17+(i*17)%62;
   face([V(u,z,7),V(u+4,z+3,7),V(u+3,z+13+i%5,7),V(u-2,z+6,7)],i%3?'#3f3439':'#b89882',1,false,.24,-13);
  }
 }
}
const fossilAsphalt=['#444949','#4b4b48','#474343','#414548','#50514b'];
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
function fossilFixtures(admission){
 const gateX=505,gateY=384,gateW=58,gateH=144;
 // Continuous upper shop wall leaves the busted route open below.
 box(gateX,275,gateW,384,79,12,'#63533e');
 box(gateX-4,273,gateW+8,389,89,4,'#b56d54');
 box(gateX-13,gateY,14,gateH,73,6,'#64453e');
 const side=cam.x<gateX?-1:cam.x>gateX+gateW?1:0;
 if(side)sign('FOSSIL FALLS',side<0?gateX-12:gateX+gateW+3,gateY+gateH*.5,83,admission?'#ffdb9a':'#f7c381',1.22);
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
// Dead Air. The bottom of the screen is a separate collider. Even torn,
// the movie and the metal legs stay put above the new firing lane.
function movieScreen(door,time){
 const front=cam.x<944,X=front?918:970;
 const flat=(pts,col,layer=0,light=1)=>face(pts.map(([y,z])=>[X,y,z]),col,light,false,1,-layer,true);
 const panel=(u,v,z,t,col,layer=0,light=1)=>flat([[u,z],[v,z],[v,t],[u,t]],col,layer,light);
 for(const y of [157,552]){
  box(920,y,48,221,0,84,'#5d3e47');
  for(let j=0;j<5;j++)panel(y+j*44,y+j*44+5,1,84,'#d39469',8);
  panel(y,y+221,5,10,'#fbb472',10);
 }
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
 // Tapered projector beam high above the road.
 face([[x+a+8,y+36,97],[x+a+8,y+65,104],[916,705,225],[916,231,120]],'#ffe1ac',1,false,.13);
}
function lotGround(){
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
function drawProp(p,props,admission){
 if(p.feature?.startsWith('screen-'))return;
 if(p.feature==='projector')return tower(p);
 if(p.feature==='speakers')return speakers(p);
 if(admission&&p.feature?.startsWith('shop-'))return parkFront(p);
 if(p.feature==='backdrop')return photoSet(p,props);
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
   if(Math.hypot(cam.x-X,cam.y-Y)>390)continue;
   // Stuck at 2:17. Thick, disconnected shapes survive small-view rendering.
   face([at(-1,72),at(5.8*side,75.6),at(5.6*side,77.7),at(-1,73.8)],'#363538',1,false,1,-5);
   face([at(0,73.7),at(9*side,70.5),at(9*side,68.8),at(-1,71.7)],'#363538',1,false,1,-6);
  }return;
 }
 if(p.kind==='kiosk'){
  const photo=y<465,paint=p.feature?'#685f48':photo?'#816442':'#496266',trim=photo?'#cd9a54':'#78a39b',dark=photo?'#483d3b':'#363e49';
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
 const rep=p.drop==='repair',c=rep?'#51ab86':'#c89862';box(x,y,a,b,0,22,rep?'#3a6557':'#655847');box(x+4,y+4,a-8,b-8,22,1,c);sign(rep?'+ REPAIR':'◇ AMMO',x+a/2,y+b/2,34,rep?'#a0f3c7':'#ffd788',.7,props);
}
// Model-space sheet metal only. Keep the chassis floor and all wheel anchors intact.
function bendPanel(type,stage,x,y,z){
 if(stage<2||z<=6)return [x,y,z];
 const rough=stage===3?1.35:1;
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
 return [x,y,z];
}
function model(c,time,props,admission,chapter,boosting){
 const hatch=c.type===3;
 const L=hatch?25:c.type===0?29:c.type===1?37:33,W=hatch?15.8:c.type===0?15:c.type===1?18:17,ca=Math.cos(c.a),sa=Math.sin(c.a),hp=c.hp/c.maxHp,paint=hp<=0?'#41343c':hp<.32?(c.type===1?'#8f623e':c.type===2?'#514357':hatch?'#454937':'#5f2e35'):paintwork[c.type];
 const stage=damageStage(hp),tr=(x,y,z)=>[c.x+x*ca-y*sa,c.y+x*sa+y*ca,z];
 function b(x,y,a,bb,z,ht,col){polyBox([tr(x,y,z),tr(x+a,y,z),tr(x+a,y+bb,z),tr(x,y+bb,z),tr(x,y,z+ht),tr(x+a,y,z+ht),tr(x+a,y+bb,z+ht),tr(x,y+bb,z+ht)],col);}
 const skin=(x,y,z)=>tr(...bendPanel(c.type,stage,x,y,z));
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
 function wheel(x,y){
  const side=Math.sign(y),rim=(r,Y)=>Array.from({length:8},(_,i)=>{const a=(i+.5)*TAU/8;return tr(x+Math.cos(a)*r,Y,8+Math.sin(a)*r);});
  const a=rim(8,y-side*4),d=rim(8,y+side*1);
  for(let i=0;i<8;i++){const j=(i+1)%8;face([a[i],a[j],d[j],d[i]],'#1f1d25',i<4?.92:.7);}
  face(d,'#24232a');face(rim(4.6,y+side*1.1),'#756d73');face(rim(2.4,y+side*1.25),'#3a3845');
  if(near){
   const Y=y+side*1.38, a=stage===3?.3:c.x*.039+c.y*.021;
   for(let i=0;i<4;i++){
    const t=a+i*TAU/4,c0=Math.cos(t),s0=Math.sin(t);
    face([tr(x+c0,Y,8+s0),tr(x+3.8*c0-.55*s0,Y,8+3.8*s0+.55*c0),tr(x+3.8*c0+.55*s0,Y,8+3.8*s0-.55*c0)],'#a2958b',.9,false,1,-1);
   }
  }
 }
 const near=Math.hypot(c.x-cam.x,c.y-cam.y)<440;
 const patch=(x,y,a,d,z,col,alpha)=>face(Array.from({length:8},(_,i)=>{const th=(i+.5)*TAU/8;return tr(x+a*Math.cos(th),y+d*Math.sin(th),z);}),col,1,true,alpha);
 if(near){
  patch(0,0,L+10,W+7,.12,'#17121e',.42);
  patch(-2,0,L+1,W*.88,.14,'#0b0b12',.53);
  for(const x of [-L*.66,L*.59])for(const y of [-W,W])patch(x,y,8.4,4.6,.16,'#0b0a11',.79);
 }else patch(0,0,L+4,W+3,.12,'#0e1019',.62);
 if(c.hp>0){
  for(const y of [-W*.63,W*.63])for(let j=0;j<3;j++){
   if(stage>=2&&(c.type===0&&y<0||c.type===1&&y>0))continue;
   const reach=(admission?181:135)-j*23,spread=(admission?19:31)-j*6;
   face([tr(L,y-3,.26+j*.003),tr(L+reach*.72,y-spread,.26+j*.003),tr(L+reach,y+spread*.32,.26+j*.003),tr(L+reach*.70,y+spread,.26+j*.003),tr(L,y+3,.26+j*.003)],admission?'#daecde':'#e5be7d',1,true,(admission?.093:.055)+j*.016);
  }
  if(near)for(const side of [-1,1]){
   const y=side*(W-5),col=boosting?'#62eaff':'#ff335a';
   for(let i=0;i<5;i++)patch(-L-4,y,23-3.5*i,8-i,.23,col,.035+i*.012);
   for(let i=0;i<6;i++){
    const x=-L-4-i*3.3,d=1.3+(i*7%5)*.66;
    face([tr(x,y-d,.25),tr(x-.76,y-d,.25),tr(x-.9,y+d,.25),tr(x,y+d,.25)],col,1,true,.27-i*.04);
   }
   if(boosting){
    const jet=(x,v,z)=>tr(-L-x,side*W*.48+v,z);
    face([jet(2,-3,9),jet(24,0,7),jet(2,3,9),jet(2,0,12)],col,1.25,false,.85,-4);
    face([jet(2,-1.8,10),jet(15,0,8),jet(2,1.8,10)],'#edffff',1,false,1,-5);
   }
  }
 }else if(near)patch(0,0,L+15,W+11,.23,'#140f12',.49);
 for(const x of [-L*.66,L*.59])for(const y of [-W,W])wheel(x,y);
 const rims=c.type===0?[[6,L-2,L-2,W-3,5,4],[12,L+1,L,W+1.8,8,5],[18,L-2,L-1,W-1,9,6]]:[[6,L-1,L-1,W-3,5,4],[c.type===2?19:17,L,L,W,4,4]];
 profile(rims,paint,true);
 for(const y of [-W-.4,W-.4])b(-L+8,y,L*2-16,.8,8,2,'#35313b');
 b(-L-2,-W,L*.28,W*2,6,5,'#45424a');b(L*.77,-W,L*.3,W*2,7,5,'#77717a');
 const center=c.type===0?-12:c.type===1?-2:hatch?-23:-9,end=c.type===0?9:c.type===1?18:hatch?12:20;
 const bottom=c.type===0?17:16, top=c.type===0?26:c.type===1?28:hatch?32:33;
 const base=W-4,roof=c.type===0?W-7:W-5,rear=center+(c.type===0?7:3),front=end-(hatch?8:5);
 const cabin=hatch?paint:'#405065';
 polyBox([tr(center,-base,bottom),tr(end,-base,bottom),tr(end,base,bottom),tr(center,base,bottom),tr(rear,-roof,top),tr(front,-roof,top),tr(front,roof,top),tr(rear,roof,top)],cabin,[.87,1.25,.92,1.12,.67]);
 b(rear,-roof,Math.max(7,front-rear),roof*2,top,1.1,paint);
 if(c.type===0){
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
 if(c.type===0){
  // A strip reflected in raked glass, not a bright painted-on windshield.
  const reflect=(ratio,t)=>tr(ease(center,rear,t),ratio*ease(base,roof,t),ease(bottom,top,t));
  for(const [v,u,light] of [[.32,.52,.65],[.52,.7,.29]])face([reflect(-.83,v),reflect(.83,v),reflect(.83,u),reflect(-.83,u)],'#89a2b5',1,false,light,-1);
 }
 if(c.type===1){
  b(-L+4,-W+5,23,W*2-10,16,2,'#514244');b(-18,-6,12,12,18,6,'#413844');
  // The boom twists sideways and slumps after a hard hit, where the chase
  // camera can actually show it. The hardware is strictly cosmetic.
  const lift=stage>=2?(stage===3?13:9):0, kink=stage>=2?(stage===3?10:8):0;
  for(const y of [-5,3])face([tr(-13,y,23),tr(-20,y+kink*.38,42-lift*.70),tr(-35,y+kink,39-lift),tr(-34,y+kink,36-lift),tr(-22,y+kink*.45,37-lift*.70),tr(-17,y,23)],'#ca8c48',1.12);
  b(-33,-5+kink,4,10,37-lift,3,'#8b643f');
  b(-34,-1+kink,2,2,27-lift*.65,11-lift*.35,'#dbc3a3');
  b(-35,-2+kink,3,4,25-lift*.65,3,'#807480');
  // Amber twin beacons, broad push frame, dark tie-down rails and a canted rear bed.
  b(0,-7,6,14,29,2,'#3e3336');
  for(const y of [-6,3])b(1,y,4,3,31,2,c.hp>0?'#fcb566':'#5c4a49');
  if(stage<2)b(L-2,-W+1,5,W*2-2,7,4,'#776462');
  for(const y of [-W+2,W-4])b(-L+3,y,19,2,16,3,'#776257');
  for(let i=0;i<4;i++)b(-32+i*4,-4,1,8,18,.6,'#8b6b55');
  for(const y of [-W+4,W-6])b(12,y,2,2,16,11,'#6a6067');
 }
 if(c.type===2){
  // Retired promo van: stepped high roof and rounded front cap. The two-tone
  // bands are actually on the hull, so the torn corner takes its paint with it.
  profile([[17,L-1,26,W-2,6,3],[29,L-1,23,W-2,5,3],[36,L-2,11,W-3,6,4],[43,L-4,4,W-4,5,3]],stage===3?'#514652':'#9a8994');
  for(const side of [-1,1]){
   const y=side*(W-1.75);
   for(const [z,col] of [[22,'#387d81'],[27,'#a35668']]){
    strip(-L+7,y,z,11,y,z,8,y,z+2.6,-L+7,y,z+2.6,col);
   }
   strip(-8,y,17,-7,y,17,-2,y,32,-3,y,32,'#574d60');
  }
  // Cargo doors, recessed rear glass, and offset ladder. Drop the ladder once crushed.
  for(const y of [-W+4,2]){
   strip(-L+.25,y,26,-L+.25,y+W-6,26,-L+.25,y+W-6,35,-L+.25,y,35,'#3d4956');
   strip(-L+.20,y+1,31,-L+.20,y+W-7,31,-L+.20,y+W-7,32,-L+.20,y+1,32,'#72848c',.9,.53);
  }
  if(stage<2){
   for(const y of [W-7,W-3])b(-L-2,y,1.4,1.15,17,14,'#62576e');
   for(let i=0;i<4;i++)b(-L-2,W-7,1.4,5,18+i*3,1,'#766c7b');
  }
 }
 if(hatch){
  // Short upright hatch, exposed mud flaps and a gold junkyard rally stripe.
  const gold=stage===3?'#83734e':c.rivalName?'#fff1be':'#c6a15a',glass=stage===3?'#2a252a':'#26363e';
  const sideGlass=(sign,u,v)=>tr(ease(ease(center,rear,v),ease(end,front,v),u),sign*(ease(base,roof,v)+.14),ease(bottom,top,v));
  const endGlass=(nose,u,v)=>tr((nose?ease(end,front,v)+.14:ease(center,rear,v)-.14),u*ease(base,roof,v),ease(bottom,top,v));
  for(const sign of [-1,1])for(const [a,b] of [[.13,.45],[.51,.86]])
   face([sideGlass(sign,a,.25),sideGlass(sign,b,.25),sideGlass(sign,b,.85),sideGlass(sign,a,.85)],glass,.98,false,1,-1);
  for(const nose of [true,false])face([endGlass(nose,-.8,.24),endGlass(nose,.8,.24),endGlass(nose,.8,.87),endGlass(nose,-.8,.87)],glass,.95,false,1,-1);
  if(stage<2){
   face([endGlass(false,-.74,.76),endGlass(false,.73,.76),endGlass(false,.71,.81),endGlass(false,-.72,.81)],'#697678',1,false,.65,-2);
   face([endGlass(false,-.44,.35),endGlass(false,.16,.38),endGlass(false,.15,.41),endGlass(false,-.42,.38)],'#827b69',.88,false,1,-2);
  }else{
   face([endGlass(false,-.55,.76),endGlass(false,.12,.45),endGlass(false,-.1,.31),endGlass(false,-.66,.48)],'#15171c',.9,false,1,-2);
  }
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
 if(c.rivalName&&c.type===1&&stage<3){
  // Twin recovery beacons and a barred impound cage.
  b(3,-15,9,30,29,3,'#36252b');
  for(const y of [-14,7])b(4,y,7,7,32,6,c.tow?'#fff4ae':'#ed922b');
  for(const y of [-14,-7,0,7,14])b(-29,y,3,2,14,22,'#c6a679');
  b(-29,-14,3,30,34,3,'#ad6440');
  for(const y of [-13,-5,3,11])b(-40,y,3,4,9,7,'#ffe8a1');
 }
 if(c.rivalName&&c.type===2&&stage<3){
  b(-27,-15,17,30,35,3,'#f3925b');
  for(const side of [-1,1]){
   const y=side*8;
   const reel=(x,r,col)=>face(Array.from({length:12},(_,i)=>tr(x,y+r*Math.cos(i*TAU/12),45+r*Math.sin(i*TAU/12))),col,1,false,1,-3);
   reel(-21,8,'#ffb15c');reel(-22,4,'#382537');
   b(-33,y-3,2,6,20,10,'#cd7dec');
  }
  b(-17,13,1,1,37,25,'#ee9c61');
 }
 if(c.rivalName&&c.type===3&&stage<3){
  const ivory='#fff2cd';
  for(const y of [-8,3]){
   strip(-25,y,16,-25,y+4,16,-21,y+4,31,-21,y,31,ivory,1.15);
   strip(-20,y,33.4,4,y,33.4,4,y+4,33.4,-20,y+4,33.4,ivory);
  }
  b(-24,-17,15,5,13,5,'#fffdf0');
  b(-14,-10,5,22,34,2,'#3b3f3d');
  // A folded transit across the rack, with a prism at the high end.
  for(const x of [-14,-10]){
   face([tr(x,-13,34),tr(x,12,46),tr(x,12,50),tr(x,-13,38)],ivory,1.12,false,1,-2);
   face([tr(x,3,35),tr(x,10,48),tr(x,13,47),tr(x,6,35)],ivory,1,false,1,-2);
  }
  b(-15,8,8,7,45,8,'#b66a28');
  b(-16,9,10,5,47,4,c.windup?'#fffac3':'#ffb22f');
  if(c.windup){
   const A=c.a+c.windup.side*1.92;
   const mark=(r,v)=>[c.x+r*Math.cos(A)-v*Math.sin(A),c.y+r*Math.sin(A)+v*Math.cos(A),.38];
   for(const d of [34,61,88])face([mark(d,-10),mark(d+16,0),mark(d,10),mark(d+5,0)],'#ffb638',1.2,true);
  }
 }
 if(stage>=1){
  const X=c.type===2?-L+4:L*.43, Y=c.type===0?-W*.80:W*.22, Z=c.type===2?42.5:c.type===1?17.23:18.23;
  strip(X,Y,Z,X+9,Y-3,Z,X+14,Y+6,Z,X+3,Y+7,Z,stage>=2?'#272229':'#49363b',.89,.9);
  for(const y of [-W-.87,W+.87]){
   face([tr(-L+1,y,10.9),tr(-L+11,y,12.5),tr(-L+17,y,9.1),tr(-L+8,y,8.7)],'#36282e',1,false,.92,-2);
   face([tr(-L+3,y,12.2),tr(-L+11,y,13.2),tr(-L+16,y,10.2),tr(-L+11,y,11.7)],'#b2a2a0',1,false,.83,-2.1);
  }
 }
 if(stage>=2){
  // Visible torn lip and its raw metal edge, not extra collision or another HP bar.
  const end=c.type===2?-L+2:L-2, y=c.type===0?-W+2:W-3, z=c.type===2?36:c.type===1?17:18, dir=c.type===2?-1:1;
  face([skin(end-6*dir,y-3,z-3),skin(end+3*dir,y,z+2),skin(end+1*dir,y+4,z-4)],'#251f29',.93,false,1,-4);
  face([skin(end-6*dir,y-3,z-3),skin(end+3*dir,y,z+2),skin(end*1.01,y+1,z+1)],'#997e77',.89,false,1,-6);
  if(near)for(let i=0;i<6;i++){
   const phase=(time*(stage===3?.62:.91)+i/6+c.id*.13)%1, z=18+phase*51, x=9-phase*25, y=Math.sin(6*phase+c.id)*7;
   const center=tr(x,y,z),radius=2+phase*10, rr=R;
   const smoke=Array.from({length:7},(_,j)=>{const a=j*TAU/7;return [center[0]+rr[0]*Math.cos(a)*radius,center[1]+rr[1]*Math.cos(a)*radius,center[2]+Math.sin(a)*radius];});
   face(smoke,i%2?'#5f5756':'#3e3a42',1,false,.29*(1-phase));
  }
 }
 if(c.type===0){
  // Rear deck breaks into shoulder and ducktail rather than a slab-on-posts wing.
  polyBox([tr(-L+1,-W+3,15),tr(-L+8,-W+3,15),tr(-L+8,W-3,15),tr(-L+1,W-3,15),tr(-L+1,-W+3,20),tr(-L+8,-W+4,18),tr(-L+8,W-4,18),tr(-L+1,W-3,20)],paint);
  b(-L-1,-W+4,1.2,W*2-8,12,3,'#48303b');b(-L-1.6,-4,1.4,8,10,3,'#e1d2af');
  for(const y of [-W+.3,W-.9])b(-L+9,y,L*.92,.65,12.5,1.35,'#ab5b66');
  if(stage<2)b(L*.35,-1.4,L*.51,2.8,18.15,.5,'#bb9885');
 }
 if(c.type===1){b(-L-2,-W+2,1.3,W*2-4,8,5,'#201c27');for(let j=0;j<8;j++){const y=-W+3+j*4;b(-L-2.3,y,1.8,2.3,10,2.7,'#dc9c51');}}
 if(c.type===2){b(-L-.3,-.8,1.4,1.6,18,14,'#5e5478');b(-L-.8,-W+5,.9,W*2-10,20,2,'#da887c');}
 const lamp=c.hp>0?'#fbdfb1':'#68616b';for(const y of [-W+3,W-8]){const cracked=stage>=2&&(c.type===0?y<0:c.type===1&&y>0);b(cracked?L-5:L-.2,y,1.2,5,cracked?10:12,3,cracked?'#473941':lamp);if(c.type!==0)b(-L-.8,y,1.2,5,12,3,c.hp>0?'#ff526e':'#433340');
 else {
  face([tr(-L-2.4,y,13),tr(-L-2.4,y+5,13),tr(-L-2.4,y+5,15.6),tr(-L-2.4,y,15.6)],c.hp>0?'#ff6473':'#433340',1.18,false,1,-1);
  if(c.hp>0)face([tr(-L-2.5,y+.6,14.7),tr(-L-2.5,y+4.4,14.7),tr(-L-2.5,y+4.4,15.2),tr(-L-2.5,y+.6,15.2)],'#ffd19a',1,false,1,-1);
 }}
 if(near&&stage<3){
  const x=-L-3.4,col=c.type===0?'#b4a27f':c.type===1?'#9e9781':'#716f78',y1=-W*.23,y2=W*.23,z=c.type===0?11.6:14.5;
  face([tr(x,y1,z),tr(x,y2,z),tr(x,y2,z+2.15),tr(x,y1,z+2.15)],col,1,false,.80,-2.1);
  for(let i=0;i<4;i++){
   const y=y1+(y2-y1)*(.14+i*.19),d=i%2?.72:1.1;
   face([tr(x-.06,y,z+.40),tr(x-.06,y+d,z+.40),tr(x-.06,y+d,z+1.6),tr(x-.06,y,z+1.6)],'#2d292a',1,false,.87,-2.25);
  }
 }
 // The chase camera sees the tail first. Split the right lamp and expose
 // bare metal on a second hit stage, independent of the smoke animation.
 if(chapter&&stage>0&&stage<3){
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
 if(c.hp>0&&c.visualFire>time){
  face([tr(L+2,-3,14),tr(L+15,0,17),tr(L+2,3,14),tr(L+3,0,10)],'#ffd799',1.35,false,.84,-5);
 }
 if(c.hp>0&&c.id)sign(c.tow?'TOW LOCK':c.windup?(c.windup.side<0?'↶ HAIRPIN':'HAIRPIN ↷'):c.rivalName?.toUpperCase()||'RIVAL '+c.id,c.x,c.y,c.rivalName&&c.type===2?82:c.rivalName?64:top+12,c.windup?'#ffbc50':'#ffd5cb',c.windup?.94:.56,props,670,hp);
}
// Check the current firing lane, including cover. No steering or shot correction.
function linedUp(s){
 const p=s.cars[0],ux=Math.cos(p.a),uy=Math.sin(p.a);
 let reach=31+(p.ammo?620*1.45:680*.85),target=null;
 for(const car of s.cars){
  if(!car.id||!car.hp)continue;
  const dx=car.x-p.x,dy=car.y-p.y,along=dx*ux+dy*uy,across=dx*uy-dy*ux;
  if(along<0||Math.abs(across)>=21)continue;
  const edge=along-Math.sqrt(441-across*across);
  if(edge<reach){reach=edge;target=car;}
 }
 if(!target)return null;
 for(const q of s.props){
  if(q.broken)continue;
  let lo=0,hi=reach;
  for(const [start,d,min,max] of [[p.x,ux,q.x-3,q.x+q.w+3],[p.y,uy,q.y-3,q.y+q.h+3]]){
   if(Math.abs(d)<1e-6){if(start<min||start>max){lo=Infinity;break;}}
   else{
    const a=(min-start)/d,b=(max-start)/d;
    lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
   }
  }
  if(lo<=hi)return null;
 }
 return target;
}
function drawLabel(t){
 ctx.font='900 '+t.s+'px monospace';ctx.textAlign='center';ctx.lineJoin='round';
 ctx.strokeStyle='#11101f';ctx.lineWidth=Math.max(2,t.s*.15);
 ctx.strokeText(t.text,t.x,t.y);ctx.fillStyle=t.color;ctx.fillText(t.text,t.x,t.y);
 if(t.armor!==undefined){
  const width=limit(t.s*4,36,76),x=t.x-width/2,y=t.y+4;
  ctx.fillStyle='#0c0c18';ctx.fillRect(x-1,y-1,width+2,5);
  ctx.fillStyle=t.armor<.35?'#ff5e68':'#ffbc75';ctx.fillRect(x,y,width*t.armor,3);
 }
}
// Low, broken reflections from the shutter jambs and their neon strips.
function gateLights(gate,col){
 const {x,y,w:a,h:b}=gate;
 for(const offset of [5,b-9]){
  for(const side of [-1,1]){
   const u=side<0?x-2:x+a+2,v=y+offset;
   if(Math.hypot(cam.x-u,cam.y-v)>530)continue;
   face([[u,v,0],[u,v+4,0],[u,v+4,58],[u,v,58]],col,1.3,false,1,-3,true);
   for(let j=0;j<12;j++){
    const dist=6+j*12;
    ground(u+side*dist-4,v-3+(j%3)*2,9,6+(j*11)%13,.09,col,1,true,.46*(1-j/12));
   }
  }
 }
}
function draw(g,s,o){
 ctx=g;w=o.w;h=o.h;cx=w/2;cy=h*.45;f=Math.min(w*.95,h*1.0);faces=[];labels=[];
 const fossil=s.arena==='fossil',admission=s.chapter==='last-admission',lot=s.arena==='drivein';
 const p=s.cars[0],isGarage=o.mode==='garage', carAngle=p.a,aspect=w/Math.max(h,1);
 const a=isGarage?carAngle-.58:carAngle;
 const rush=!isGarage&&!o.reduce?limit((p.vx*Math.cos(carAngle)+p.vy*Math.sin(carAngle)-55)/285,0,1):0;
 const narrow=aspect<.85;
 const z=isGarage?38:(narrow?67:58)+rush*(narrow?4:6),back=isGarage?125:(narrow?120:116)+rush*(narrow?13:22);
 if(isGarage)cx=w*.738;
 // Orbit around the actual axle. Clamping the camera to the track used to
 // push the player underneath the lens when reversing into a perimeter wall.
 if(!cam||prev!==s||isGarage){cam={a,z,back};}
 else {
  const k=1-Math.exp(-o.dt*10);
  cam.a=a-limit(ang(a,cam.a)*(o.reduce?0:1-k),-.26,.26);
  cam.back=ease(cam.back,back,k);cam.z=ease(cam.z,z,k);
 }
 cam.x=p.x-Math.cos(cam.a)*cam.back;
 cam.y=p.y-Math.sin(cam.a)*cam.back;
 prev=s;F=[Math.cos(cam.a),Math.sin(cam.a)];R=[-F[1],F[0]];const pitch=isGarage?.093:admission?.135:lot?.125:.22;sp=Math.sin(pitch);cp=Math.cos(pitch);
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,lot?'#221039':fossil?'#0d1930':'#0c0d11');bg.addColorStop(.44,lot?'#ef7055':admission?'#578399':fossil?'#394047':'#262125');bg.addColorStop(1,'#131215');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 if(fossil||lot){
  // Keep the moon on the eastern horizon as the driver turns.
  const px=cx+f*Math.tan(limit(ang(.27,cam.a),-1.5,1.5)),py=h*.16,r=Math.min(w,h)*.24;
  ctx.fillStyle=lot?'#ffe2d378':'#e5efff99';
  for(let i=0;i<78;i++){
   const x=cx+ang(i*2.4,cam.a)*f;
   if(x>0&&x<w)ctx.fillRect(x,h*(.018+(i*17%53)/230),i%4?1:1.6,1.3);
  }
  const halo=ctx.createRadialGradient(px,py,0,px,py,r);
  halo.addColorStop(0,lot?'#ffb46788':'#93cbee60');halo.addColorStop(1,'#94cfff00');
  ctx.fillStyle=halo;ctx.fillRect(px-r,py-r,r*2,r*2);
  if(fossil){
   ctx.fillStyle='#d9f6ff';ctx.beginPath();ctx.arc(px,py,r*.18,0,TAU);ctx.fill();
  }
  fossilSky();
 }else overhead();
 const T=55,xx=Math.floor(cam.x/T)*T,yy=Math.floor(cam.y/T)*T;
 for(let y=Math.max(0,yy-825);y<Math.min(930,yy+880);y+=T)for(let x=Math.max(0,xx-825);x<Math.min(1540,xx+880);x+=T){
  const v=(Math.imul(x+11,15611)^Math.imul(y+67,701))>>>0,beam=floorLight(x+T/2,y+T/2,p);
  const d=Math.hypot(x-cam.x,y-cam.y);if(d>915)continue;const isLane=(y>=110&&y<=170)||(y>=750&&y<=812);
  if(lot){
   const color=y>=375&&y<550?'#70413c':['#4f373c','#53383c','#52373a','#4d3437'][v%4];
   ground(x,y,Math.min(T,1540-x),Math.min(T,930-y),0,color,beam);
   if(d<425)ground(x+v%26,y+v%44,4+v%23,2,.04,'#ad7356',1,true,.38);
   continue;
  }
  if(admission){
   ground(x,y,Math.min(T,1540-x),Math.min(T,930-y),0,['#263b4b','#24394b','#263847','#2c404d'][v%4],beam);
   if(d<390){
    ground(x+3,y+v%48,14+v%31,1.4,.01,'#8ec2d1',1,true,.22);
    if(v%3===0)ground(x+17,y+10,23,6,.02,'#101e31',1,true,.42);
   }
   continue;
  }
  ground(x,y,Math.min(T,1540-x),Math.min(T,930-y),0,fossil?'#343838':'#272530');
  ground(x+1,y+1,Math.min(T-1,1539-x),Math.min(T-1,929-y),.007,fossil?fossilAsphalt[v%fossilAsphalt.length]:isLane?'#514752':x>=1210?concrete[v%concrete.length]:grime[v%grime.length],beam);
  if(!fossil&&isLane&&x%2===0)ground(x+9,y+25,29,2,.01,'#be8e63',.72);
  if(d<330&&v%3===0)ground(x+8,y+14,17,2,.012,'#332d36');
  if(d<440&&v%5===0){
   const q=(v>>>4)%18;face([[x+6,y+14,.016],[x+16+q,y+7,.016],[x+40,y+22,.016],[x+31,y+29+q%12,.016],[x+7,y+33,.016]],'#2b2025',.8,true,.44);
   ground(x+13,y+24,18+q,2,.019,'#84695e',1,true,.30);
  }
  if(d<270){for(let j=0;j<5;j++){const q=v>>>j*3;ground(x+3+q%42,y+3+(q>>>5)%42,2+q%5,1+q%2,.02,j%2?'#231f2a':'#7b6666',1,true,.32);}
  if(v%5===0){ground(x+8,y+7,3,33,.022,'#1d1c27',1,true,.38);ground(x+21,y+6,3,33,.023,'#1d1c27',1,true,.38);}
  }
 }
 if(!fossil&&!lot)for(const [x,y,c] of [[235,430,'#c07562'],[490,465,'#906359'],[1325,455,'#6b8e75'],[790,445,'#528095'],[745,808,'#ca8958']]){
  for(let j=4;j>=1;j--){
   const a=j*26,b=j*33,ring=Array.from({length:8},(_,i)=>{const t=i*TAU/8;return [x+a*Math.cos(t),y+b*Math.sin(t),.035];});
   face(ring,c,1,true,.049);
  }
 }
 if(lot)lotGround();else if(fossil)fossilPaint();else dockPaint();
 if(admission)wetRoad();
 const truck=s.cars[1];
 if(truck?.hp&&truck.tow){
  const target=s.cars[truck.tow.id];
  const dx=target.x-truck.x,dy=target.y-truck.y,len=Math.max(1,Math.hypot(dx,dy));
  const link=(k,offset)=>[truck.x+k*dx+offset*dy/len,truck.y+k*dy-offset*dx/len,11];
  for(let i=0;i<12;i++)face([link(i/12,-2),link(i/12,2),link((i+.7)/12,2),link((i+.7)/12,-2)],'#ffc45e',1.2);
 }
 // Amber arcade and mint service chevrons make the routes readable in first gear.
 for(const gate of s.props)if(gate.kind==='gate'){
  const mid=gate.y+gate.h*.5, left=gate.x+gate.w*.5<770, col=lot?'#ffda75':left?'#e29b58':'#75c5b4';
  if(!fossil&&!lot)gateLights(gate,left?'#ff5082':'#49f1df');
  for(const d of [-1,1])for(const offset of [22,44,66]){
   const x=(d<0?gate.x:gate.x+gate.w)+d*offset;
   const arrow=[[0,-19],[-11,0],[0,19],[5,19],[-6,0],[5,-19]];
   face(arrow.map(([a,b])=>[x+d*a,mid+b,.075]),col,.86,true,gate.broken?.39:.75);
  }
 }
 if(!isGarage)for(const q of s.pickups)if(q.ready<=s.time){const col=q.kind==='boost'?'#72efff':q.kind==='repair'?'#6ff2af':'#facc78';const zz=4+Math.sin(s.time*4+q.x)*2;
  ground(q.x-13,q.y-13,26,26,.1,col,.8,true,.33);box(q.x-6,q.y-6,12,12,zz,9,col);sign(q.kind==='boost'?'» BOOST':q.kind==='repair'?'+ ARMOR':'◇ RICOCHET',q.x,q.y,27,col,.64,s.props);}
 for(const c of s.cars)if(!isGarage||!c.id)model(c,s.time,s.props,admission,s.chapter,!c.id&&o.boosting);
 // Cut away scenery between the chase camera and the rear axle when
 // leaving a blind corner. Keep cars, ground markings and shots intact.
 if(!isGarage)nearPlane=Math.max(NEAR,view([p.x,p.y,0])[2]-25);
 if(lot)movieScreen(s.props.find(q=>q.feature==='screen-door'),o.reduce?0:s.time);
 else if(fossil)fossilFixtures(admission);else fixtures();
 for(const p of s.props)drawProp(p,s.props,admission);
 nearPlane=NEAR;
 for(const z of s.zones){box(z.x-19,z.y-12,38,25,0,9,'#755b56');box(z.x-8,z.y-10,21,15,8,6,'#635363');}
 for(const m of s.mines){
  box(m.x-6,m.y-6,12,12,0,10,'#c86dea');
  if(lot){
   for(let j=0;j<8;j++){
    const a=j*TAU/8;
    ground(m.x+25*Math.cos(a)-4,m.y+25*Math.sin(a)-4,8,8,.3,'#ed8aff',1.25,true,.94);
   }
   sign('DECOY',m.x,m.y,17,'#ef9bff',.75,s.props);
  }
 }
 for(const c of s.crumbs){
  const q=limit(c.k,2,7),z=Math.max(1,c.life*17);
  if(q>4.8){box(c.x,c.y,q,q,z,q,c.color);}
  else {const dx=c.vx*.04,dy=c.vy*.04;
   face([[c.x-dx,c.y-dy,z+2],[c.x-q,c.y,z],[c.x+q,c.y+q,z+q]],c.color,1.45,false,limit(c.life*3,0,1));}
 }
 for(const q of s.shots){
  const angle=Math.atan2(q.vy,q.vx),dx=Math.cos(angle),dy=Math.sin(angle),length=q.power?28:18,ss=q.power?2.2:1.3;
  face([[q.x-dx*length,q.y-dy*length,13],[q.x+dy*ss,q.y-dx*ss,13],[q.x+dx*5,q.y+dy*5,13],[q.x-dy*ss,q.y+dx*ss,13]],q.power?'#ff97d5':'#ffdc9f',1.18);
 }
 if(!fossil&&!lot)sign('FOOD COURT',765,375,67,'#a8cde7',1.05,s.props);
 faces.sort((a,b)=>b.d-a.d).forEach(paint);
 if(isGarage){
  // Keep the location's neon lit behind the featured vehicle.
  for(const t of labels)if(t.s>12&&t.x+t.s*t.text.length*.35<w&&/^(NORTH ARCADE|MOONLIGHT 6|FOSSIL FALLS|87.3 FM)$/.test(t.text))drawLabel(t);
 }
 if(!isGarage)labels.sort((a,b)=>b.d-a.d).forEach(drawLabel);
 const shade=ctx.createRadialGradient(w*.5,h*.51,Math.min(w,h)*.24,w*.5,h*.51,Math.hypot(w,h)*.56);shade.addColorStop(0,'#08091a00');shade.addColorStop(.52,'#09091422');shade.addColorStop(1,'#07070edb');ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 if(o.mode==='playing'&&p.hp>0){
  const a=view([p.x+Math.cos(p.a)*180,p.y+Math.sin(p.a)*180,13]);
  if(a[2]>NEAR){const [x,y]=screen(a);if(x>20&&x<w-20&&y>20&&y<h-20){
   const target=linedUp(s);
   ctx.beginPath();
   if(target){
    for(const d of [-1,1]){
     ctx.moveTo(x+d*7,y-7);ctx.lineTo(x+d*12,y-7);ctx.lineTo(x+d*12,y+7);ctx.lineTo(x+d*7,y+7);
    }
   }
   ctx.moveTo(x-9,y);ctx.lineTo(x-4,y);ctx.moveTo(x+4,y);ctx.lineTo(x+9,y);ctx.moveTo(x,y-9);ctx.lineTo(x,y-4);
   ctx.strokeStyle='#14121c';ctx.lineWidth=3.8;ctx.stroke();ctx.strokeStyle=target?'#68ffce':'#ffebbd';ctx.lineWidth=target?2.2:1.6;ctx.stroke();
   return {x,y,heading:cam.a};
  }}
 }
 return {heading:cam.a};
}
root.LCR3D={draw};
})(window);
