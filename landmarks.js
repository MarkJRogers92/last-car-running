// Scenic geometry is either behind a boundary, inside a solid footprint or
// painted onto the ground. Pass the same surfaces to Canvas and WebGL.
(function(root){
'use strict';
const TAU=Math.PI*2;
let circuit; // When the coaster train passes each point of its track.
function draw({s,cam,face,box,ground,sign,visible,halo,time,quiet,hideScreen}){
 const park=s.arena==='fossil',lot=s.arena==='drivein',pier=s.arena==='pier';
 function strip(a,b,r,col,lit=false){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const x=cam.x-a[0],y=cam.y-a[1],z=cam.z-a[2];
  const u=dy*z-dz*y,v=dz*x-dx*z,w=dx*y-dy*x,k=r/Math.max(1,Math.hypot(u,v,w));
  const shift=(p,d)=>[p[0]+d*u*k,p[1]+d*v*k,p[2]+d*w*k];
  face([shift(a,1),shift(a,-1),shift(b,-1),shift(b,1)],col,1,false,1,0,lit);
 }
 function light(p,r,color,alpha=.74){
  box(p[0]-r*.23,p[1]-r*.23,r*.46,r*.46,p[2]-r*.21,r*.42,color);
  halo(p,r*3,color,alpha);
 }
 function conifers(){
  // Staggered pines break up the hard horizon and mark the outside fence.
  for(let i=0;i<102;i++){
   const axis=i%2,d=i%4<2?-1:1;
   const u=(i*269+80)%(axis?1090:1700)-74,off=(i*47)%173+63;
   const x=axis?(d<0?-off:1540+off):u;
   const y=axis?u:(d<0?-off:930+off);
   if(!visible(x,y,95))continue;
   const h=35+(i*31)%102,r=h*.29;
   const shade=i%3?'#192837':'#0a202d';
   const a=Math.atan2(y-cam.y,x-cam.x),v=(k,z)=>[x+k*Math.sin(a),y-k*Math.cos(a),z];
   face([v(-3,0),v(3,0),v(2,h*.33),v(-2,h*.33)],'#342b32');
   for(let j=0;j<3;j++){
    const b=h*(.12+j*.19),k=r*(1-j*.19);
    face([v(-k,b),v(k,b),v(0,b+h*.51)],shade,.86+j*.16);
    face([v(-k,b),v(k*.04,b+5),v(0,b+h*.51)],'#2c424a',.82+j*.11);
   }
  }
 }
 function wheel(){
  const X=1140,Y=1058,Z=177;
  if(!visible(X,Y,205))return;
  const p=(u,z,d=0)=>[X-.65*u+.76*d,Y+.76*u+.65*d,z];
  const radial=(a,r,d)=>p(Math.cos(a)*r,Z+Math.sin(a)*r,d);
  for(const d of [-11,11])for(const u of [-78,78]){
   strip(p(u,0,d),p(0,Z,d),5,'#52374a');
   strip(p(u,0,d),p(0,Z,d),1.3,d<0?'#ff9870':'#824e52',true);
  }
  for(let i=0;i<36;i++){
   const a=i*TAU/36+time*.036,b=a+TAU/36;
   const col=i%12<6?'#ff9866':'#6de1df';
   strip(radial(a,144,5),radial(b,144,5),3.5,'#594557');
   strip(radial(a,135,-5),radial(b,135,-5),1.5,col,true);
   strip(radial(a,145,-5),radial(b,145,-5),1.4,col,true);
   if(i%3)continue;
   strip(p(0,Z),radial(a,144),1.8,'#755261');
   strip(radial(a,135),radial(b+TAU/18,144),1.5,'#7d564a');
   const u=Math.cos(a)*145,z=Z+Math.sin(a)*145;
   face([p(u-11,z-6,-9),p(u+11,z-6,-9),p(u+9,z-21,-9),p(u-9,z-21,-9)],i%2?'#b45645':'#488483');
   strip(p(u,z,-9),p(u,z-8,-9),1.1,'#ccaaa0');
   strip(p(u-8,z-8,-10),p(u+8,z-8,-10),2,col,true);
   halo(p(u,z,-11),20,col,.65);
  }
  for(const r of [19,13,5]){
   face(Array.from({length:12},(_,i)=>radial(i*TAU/12,r,-18+r*.24)),r===13?'#6b3143':'#ffb262',1,false,1,-2,true);
  }
  halo(p(0,Z,-20),48,'#ff9a53',.64);
 }
 // The wheel stands at the water's edge. Each cabin hangs under its pivot
 // as the rim turns, so the windows and passengers stay upright.
 function pierWheel(){
  const X=2300,Y=1050,Z=242,R=190;
  if(!visible(X,Y,340))return;
  const p=(u,z,d=0)=>[X+.80*u+.60*d,Y-.60*u+.80*d,z+16];
  const radial=(a,r,d=0)=>p(Math.cos(a)*r,Z+Math.sin(a)*r,d);
  // Four feet, cross-braces and twin A frames.
  for(const d of [-48,48]){
   for(const u of [-126,126]){
    const a=p(u,3,d);
    box(a[0]-15,a[1]-15,30,30,0,8,'#51606a');
    strip(p(u,9,d),p(0,Z,d*.34),7,'#654958');
    strip(p(u,9,d-2),p(0,Z,d*.34-2),1.7,'#ffc17c',true);
   }
   strip(p(-83,80,d),p(83,80,d),3,'#885e67');
   strip(p(-83,80,d),p(0,174,d*.57),2,'#6f5462');
   strip(p(83,80,d),p(0,174,d*.57),2,'#6f5462');
  }
  const turn=time*.031;
  for(let i=0;i<48;i++){
   const a=i*TAU/48+turn,b=a+TAU/48;
   const col=i%12<6?'#57f5e4':'#ff668e';
   for(const d of [-9,9]){
    strip(radial(a,R,d),radial(b,R,d),3.2,'#856272');
    strip(radial(a,R-4,d-1),radial(b,R-4,d-1),1.65,col,true);
   }
   if(i%3===0){
    strip(radial(a,R,-9),radial(a,R,9),1.7,'#ba8c89');
    strip(p(0,Z,-8),radial(a,R,-8),1.6,'#b27a81');
    strip(radial(a,R,-8),radial(b+TAU/48*2,R,8),1,'#735567');
    const u=Math.cos(a)*R,z=Z+Math.sin(a)*R;
    strip(p(u,z,-13),p(u,z-9,-13),1.7,'#d2a69b');
    // Sixteen enclosed gondolas, with roofs, lit glass and colored skirts.
    face([p(u-12,z-10,-14),p(u+12,z-10,-14),p(u+10,z-32,-14),p(u-10,z-32,-14)],i%2?'#e35d73':'#39adae');
    face([p(u-9,z-13,-15),p(u+9,z-13,-15),p(u+8,z-24,-15),p(u-8,z-24,-15)],'#ffdb9b',.8,false,1,-2,true);
    strip(p(u,z-13,-16),p(u,z-24,-16),.85,'#67505b');
    strip(p(u-13,z-10,-16),p(u+13,z-10,-16),1.9,col,true);
    halo(p(u,z-11,-17),22,col,.44);
   }
  }
  for(const r of [27,21,11,4]){
   face(Array.from({length:16},(_,i)=>radial(i*TAU/16,r,-24-r*.1)),r===21?'#66334b':'#ffc474',1,false,1,-2,true);
  }
  halo(p(0,Z,-29),62,'#ff9c63',.75);
  sign('BLACKWATER WHEEL',...p(0,65,-52),'#ffce8c',1.35,s.props,960);
 }
 // A train runs the whole coaster circuit: slowly up the lift hill, then as
 // fast as the drop makes it. Its place depends only on the clock.
 function pierCoaster(){
  const item=s.structures?.find(q=>q.mesh==='coaster'),path=root.LCRMeshes?.coaster?.path;
  if(!item||!path||!visible(item.x,item.y,1150))return;
  const k=item.size*.001,n=path.length;
  if(!circuit){
   let top=0;path.forEach((p,i)=>{if(p[2]>path[top][2])top=i;});
   const start=path.findIndex((p,i)=>i>2&&path[i+1][2]>p[2]+1.5);
   circuit=[0];
   for(let i=0;i<n;i++){
    const a=path[i],b=path[(i+1)%n],len=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])*k;
    circuit.push(circuit[i]+len/(i>=start&&i<top?130:95+Math.sqrt(300*(path[top][2]-a[2])*k)));
   }
  }
  const lap=circuit[n],spot=t=>{
   t=(t%lap+lap)%lap;let i=0;while(circuit[i+1]<t)i++;
   const a=path[i],b=path[(i+1)%n],f=(t-circuit[i])/(circuit[i+1]-circuit[i]);
   return [0,1,2].map(j=>item[j?j>1?'z':'y':'x']+(a[j]+(b[j]-a[j])*f)*k);
  };
  for(let i=0;i<6;i++){
   // Cars stay a fixed distance apart, so their gap in time follows the speed.
   const p=spot(time-i*.001),q=spot(time-.05);
   const v=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])/Math.max(.001,.05-i*.001),lag=i*34/Math.max(60,v);
   const a=spot(time-lag),b=spot(time-lag-26/Math.max(60,v));
   const dx=a[0]-b[0],dy=a[1]-b[1],l=Math.hypot(dx,dy)||1,u=-dy/l*9,w=dx/l*9;
   const at=(end,d,z)=>[end[0]+u*d,end[1]+w*d,end[2]+z],col=i?i%2?'#d9596a':'#2f9a97':'#ffce6a';
   for(const d of [-1,1])face([at(a,d,2),at(b,d,2),at(b,d,15),at(a,d,15)],col,d<0?.9:1);
   face([at(a,-1,15),at(a,1,15),at(b,1,15),at(b,-1,15)],'#3a2c3c');
   face([at(a,-1,2),at(a,1,2),at(a,1,15),at(a,-1,15)],col,1.05);
   face([at(b,-1,2),at(b,1,2),at(b,1,19),at(b,-1,19)],col,.8);
   if(i===0||i===5)halo([(i?b:a)[0],(i?b:a)[1],(i?b:a)[2]+10],i?30:52,i?'#ff4b60':'#ffe2a6',.75);
  }
 }
 // The ring climbs, waits at the top and drops.
 function pierDrop(){
  const item=s.structures?.find(q=>q.mesh==='droptower');
  if(!item||!visible(item.x,item.y,140))return;
  const t=time%15,rise=t<8?t/8:t<9.6?1:t<10.7?1-((t-9.6)/1.1)**2:0;
  const z=item.z+item.size*(.06+.8*rise*rise*(3-2*rise)),n=12;
  const at=(i,r,h)=>[item.x+r*Math.cos(i*TAU/n),item.y+r*Math.sin(i*TAU/n),z+h];
  for(let i=0;i<n;i++){
   face([at(i,44,0),at(i+1,44,0),at(i+1,44,22),at(i,44,22)],i%2?'#d9596a':'#f0dfbf',.95);
   face([at(i,44,22),at(i+1,44,22),at(i+1,25,22),at(i,25,22)],'#2c4763');
   face([at(i,45,8),at(i+1,45,8),at(i+1,45,12),at(i,45,12)],'#ffd98f',1,false,1,-2,true);
  }
  halo([item.x,item.y,z+11],92,t<9.6?'#ffb45e':'#ff6f91',.45);
  halo([item.x,item.y,item.z+item.size*.955],70,'#ffd98f',.4+.2*Math.sin(time*3));
 }
 function pierArcade(){
  const X=-700,Y=-850;
  if(!visible(X,Y,470))return;
  box(X-194,Y-194,388,388,16,111,'#694257');
  box(X-199,Y-199,398,398,124,10,'#382b43');
  // Repeated brass ribs and lit windows wrap the side and rear elevations.
  for(const d of [-1,1]){
   const side=(u,z)=>[X+d*194,Y+u,z];
   for(let u=-176;u<175;u+=32){
    face([side(u,29),side(u+23,29),side(u+23,77),side(u,77)],'#325a68',1,false,1,-2);
    face([side(u+3,35),side(u+20,35),side(u+20,72),side(u+3,72)],'#5fbbb0',.8,false,1,-3,true);
    strip(side(u+26,20),side(u+26,119),1.3,'#bc8d6f');
   }
   strip(side(-192,91),side(192,91),2,'#ff7191',true);
  }
  for(let u=-178;u<178;u+=32){
   const at=(x,z)=>[X+x,Y-194,z];
   face([at(u,27),at(u+23,27),at(u+23,76),at(u,76)],'#5e9e9a',1,false,1,-3,true);
   strip(at(u+27,19),at(u+27,121),1.5,'#bd8b70');
  }
  // Art deco arcade front, portholes, brass ribs and a striped canopy.
  const at=(u,z,d=0)=>[X+u,Y+202+d,z];
  const panel=(a,b,l,h,c,d=0,lit=false)=>face([at(a,l,d),at(b,l,d),at(b,h,d),at(a,h,d)],c,1,false,1,-2,lit);
  panel(-196,196,1,126,'#593145');
  panel(-190,190,9,91,'#262a46',1);
  for(let u=-180;u<180;u+=30){
   panel(u,u+4,3,121,'#ac715e',2);
   panel(u+4,u+26,14,70,'#673e57',2);
   panel(u+6,u+24,24,65,'#399b9d',3,true);
   panel(u+14,u+16,24,65,'#dfa883',4);
   panel(u+5,u+25,20,23,'#ffae78',4,true);
  }
  panel(-194,194,82,87,'#fc7190',3,true);
  panel(-198,198,91,126,'#693a52',2);
  panel(-194,194,119,122,'#ffb36c',3,true);
  for(let u=-192;u<194;u+=12)panel(u,u+4,124,128,'#ffd88a',3,true);
  sign('BLACKWATER ARCADE',...at(0,105,5),'#91fff0',1.32,s.props,790);
  for(const u of [-180,180]){
   for(let k=0;k<4;k++)panel(u-6+k*3,u-4+k*3,88,139-k*5,'#c58b70',4);
   halo(at(u,123,7),38,'#ff748b',.56);
  }
  for(let u=-190;u<190;u+=20){
   const c=(Math.round(u/20)%2)?'#e67177':'#f4c48b';
   face([at(u,81,2),at(u+20,81,2),at(u+20,70,38),at(u,70,38)],c);
   face([at(u,70,38),at(u+20,70,38),at(u+20,62,38),at(u,62,38)],c,.85);
  }
 }
 function falls(){
  const peak=s.props.find(p=>p.feature==='volcano'&&p.h>p.w);
  if(!peak)return;
  const x=peak.x+peak.w/2,y=peak.y+peak.h/2;
  if(!visible(x,y,158))return;
  for(const d of [-1,1]){
   const v=(a,b,z)=>[x+a,y+b*d,z];
   const pool=Array.from({length:18},(_,i)=>v(62*Math.cos(i*TAU/18),82+30*Math.sin(i*TAU/18),9));
   face(pool,'#197589');
   for(let i=0;i<11;i++){
    const u=(i-5)*3.7,shade=i%3?'#4fa8bf':'#93d3d7';
    const path=(f,q)=>v(u+q+Math.sin(f*8+i)*2,28+57*Math.pow(f,.72),87-77*f);
    face([path(0,0),path(0,5),path(1,6),path(1,0)],shade,.94,false,.75);
    const t=(time*1.6+i*.36)%1;
    strip(path(t*.81,2),path(t*.81+.16,2),.85,'#aefffa',true);
    const phase=(i*.618+time*.51)%1;
    halo(v(u*1.64,86+phase*11,12+phase*21),14+phase*18,'#adf4ff',.39*(1-phase));
   }
   halo(v(0,94,17),44,'#32d4e9',.48);
  }
 }
 function parkTrim(){
  // Chaser bulbs on the make-shift roadside attraction.
  const west=cam.x<533;
  const x=west?491:568;
  if(visible(x,456,204)){
   for(let i=0;i<31;i++){
    const y=288+i*11;
    const hot=(i+Math.floor(time*4))%4!==0;
    face([[x,y,89],[x,y+4,89],[x,y+4,92],[x,y,92]],hot?'#ffe595':'#855835',1.17,false,1,-6,true);
    if(hot&&i%2)halo([x,y,91],10,'#ffa64c',.64);
   }
  }
  for(const [x,y] of [[395,53],[1105,53],[408,878],[1130,878]]){
   if(visible(x,y,115)){
    halo([x+13,y+4,104],49,'#ffd39b',.82);
    strip([x+8,y+3,106],[x+19,y+3,106],2,'#fff5c8',true);
   }
  }
 }
 function powerLines(){
  for(const d of [-1,1]){
   const y=d<0?-27:960;
   for(let i=0;i<8;i++){
    const x=i*223-21;
    if(!visible(x,y,235))continue;
    box(x-2,y-2,5,5,0,128,'#37232f');
    box(x-2,y-19,5,38,111,4,'#553644');
    for(const offset of [-15,15]){
     const at=t=>[x+223*t,y+offset,116-17*Math.sin(t*Math.PI)];
     for(let k=0;k<6;k++)strip(at(k/6),at((k+1)/6),.65,'#251d2c');
    }
    for(let j=0;j<4;j++){
     const a=j/4+.12;
     const top=[x+a*223,y-15*d,116-17*Math.sin(a*Math.PI)];
     const bulb=[top[0],top[1],top[2]-7];strip(top,bulb,.6,'#181326');light(bulb,7,j%3?'#ffd185':'#ffa36a');
    }
   }
  }
 }
 function marquee(){
  const x=1519,y=390;
  if(!visible(x,y,211))return;
  for(const u of [y+12,y+141])box(1532,u,5,8,0,165,'#583744');
  box(x+5,y,11,164,64,103,'#592d41');
  const panel=(a,b,l,h,col,layer)=>face([[x+layer,y+a,l],[x+layer,y+b,l],[x+layer,y+b,h],[x+layer,y+a,h]],col,1,false,1,-3,true);
  panel(4,160,72,159,'#ff7d60',3);panel(6,158,75,156,'#2b1d36',2);
  panel(15,149,84,105,'#efc090',1);
  for(let i=0;i<14;i++)for(const z of [68,163]){
   const u=9+i*11;panel(u,u+4,z,z+3,'#ffc678',1);
   if(i%2===0)halo([x,y+u,z],17,'#ff8552',.62);
  }
  sign('DEAD AIR',x,y+82,128,'#ff927a',1.97,null,788);
  sign('LAST SHOW  •  11:45',x,y+82,91,'#fff5cf',.92,null,569);
 }
 function projection(){
  // A broken film loop: a tiny coupe races across the projected horizon.
  const x=cam.x<944?916:972;
  if(!visible(x,465,370))return;
  const k=quiet?.39:(time*.086)%1,u=204+k*513,z=117+Math.sin(time*13)*.7;
  const at=(a,b)=>[x,u+a,z+b];
  face([at(-32,0),at(-30,10),at(-15,12),at(-9,20),at(5,20),at(17,12),at(34,9),at(35,0)],'#24182c',1,false,1,-32,true);
  for(const j of [-19,20])face(Array.from({length:8},(_,i)=>at(j+6*Math.cos(i*TAU/8),6*Math.sin(i*TAU/8))), '#120f24',1,false,1,-41,true);
  strip(at(-31,7),at(-14,7),1.5,'#fc655b',true);
  strip(at(-9,15),at(7,15),1.8,'#ffac73',true);
  halo(at(33,7),20,'#ffdb89',.8);
  halo([654,303,101],42,'#ffe9cb',.9);
  light([557,274,194],9,'#ff6055',quiet?.5:.47+.42*Math.sin(time*3.5));
 }

 function mallWindows(){
  for(const d of [-1,1])for(let i=0;i<9;i++){
   const x=i*171+5,y=d<0?2:928;
   if(d*(cam.y-y)>=-7||!visible(x+80,y,129))continue;
   const at=(u,z,n=0)=>[x+u,y-d*n,z];
   const panel=(a,b,l,h,c,n=0,lit=false)=>face([at(a,l,n),at(b,l,n),at(b,h,n),at(a,h,n)],c,1,false,1,-2,lit);
   const color=['#42ccb9','#f06289','#ef985d','#819ce0'][(i+Number(d>0))%4];
   panel(2,159,3,97,'#222132');panel(5,156,9,71,i%3?'#1b2937':'#483e48',.3);
   panel(3,158,73,76,color,.55,true);panel(4,157,94,96,color,.5,true);
   if(i%3){
    for(let j=0;j<4;j++){
     const v=12+36*j;
     panel(v,v+20,17,48-j%2*6,j%2?'#473b49':'#504347',1);
     panel(v-2,v+22,22,24,color,1.2);
     face([at(v,9,1.4),at(v+8,9,1.4),at(v+25,69,1.4),at(v+17,69,1.4)],'#b0cbdc',1,false,.13);
     panel(v+23,v+27,5,71,'#736275',2);
    }
   }else{
    for(let j=0;j<7;j++)panel(6,155,11+j*9,13+j*9,'#302f3f',.8);
    for(const v of [40,72,104])for(const h of [31,48]){
     face([at(v,h,2),at(v+13,h+4,2),at(v+12,h+14,2),at(v-1,h+10,2)],'#a39984');
    }
   }
   for(let j=0;j<3;j++){
    const p=at(52+j*27,84,2),u=j*27+46;
    face([at(u,80,2),at(u+10,80,2),at(u+18,90,2),at(u+8,90,2)],color,1,false,1,0,true);
    halo(p,26,color,.39);
   }
   if(i===1||i===6){
    const words=d<0?['NIGHT SHIFT','TAPE EXCHANGE']:['EXIT  E','ARCADE  24'];
    sign(words[Number(i>2)],...at(80,51,4),color,1.16,s.props,437);
   }
  }
  for(const d of [-1,1])for(let i=0;i<5;i++){
   if(i===2&&d>0)continue;
   const x=d>0?1537:3,y=i*186+6;
   if(d*(cam.x-x)>=-7||!visible(x,y+86,162))continue;
   const at=(u,z,k=0)=>[x-d*k,y+u,z];
   const col=d>0?'#7ddfc8':'#fd749c';
   face([at(6,4),at(168,4),at(168,91),at(6,91)],'#24212f');
   for(let j=0;j<9;j++)strip(at(9,7+j*7,1),at(166,7+j*7,1),1.45,'#594c55');
   for(const j of [4,171])strip(at(j,1,2),at(j,92,2),2,col,true);
   strip(at(7,72,4),at(167,72,4),1.6,col,true);
   halo(at(87,72,5),64,col,.35);
  }
  for(const x of [168,493,782,1040,1364]){
   const col=x<700?'#ffa471':'#78d9e1';
   for(const y of [109,815]){
    if(!visible(x,y,104))continue;
    box(x-47,y-6,94,12,131,5,'#4c4049');
    for(const offset of [-3,2]){
     strip([x-43,y+offset,130],[x+43,y+offset,130],1.4,col,true);
     halo([x,y+offset,128],58,col,.26);
    }
   }
  }
 }
 function impound(){
  // A cutaway of the missing coach behind the service wing's security grille.
  if(cam.x>=1526||!visible(1533,466,132))return;
  const at=(u,z,n=0)=>[1539-n,465+u,z];
  const panel=(a,b,l,h,c,k=0,lit=false)=>face([at(a,l,k),at(b,l,k),at(b,h,k),at(a,h,k)],c,1,false,1,-k,lit);
  panel(-89,89,0,114,'#141c28');panel(-80,80,8,66,'#a46d32',1);
  panel(-78,78,31,56,'#1e2430',2);
  for(let j=-5;j<6;j++)panel(j*14-1,j*14+1,32,56,'#c49147',3);
  panel(-79,79,22,25,'#212432',2);
  for(const y of [-52,52])for(const r of [11,5]){
   face(Array.from({length:12},(_,i)=>at(y+r*Math.cos(i*TAU/12),10+r*Math.sin(i*TAU/12),r===11?5:6)),r===11?'#121324':'#807671');
  }
  panel(-81,81,74,78,'#ff9474',2,true);
  for(let y=-85;y<86;y+=13)panel(y,y+2,0,79,'#3b3941',7);
  for(const y of [-83,83]){panel(y-2,y+2,0,93,'#e5ac62',8);halo(at(y,75,10),37,'#ff8446',.61);}
  sign('IMPOUND  •  17',...at(0,88,10),'#ffcf86',1.36,s.props,569);
 }
 function aftermath(){
  const land=root.LCRArenas?.rolling?.(s),low=(p,x,y)=>land?root.LCRArenas.terrainAt(s,x,y).z:p.baseZ||0;
  for(const p of s.props){
   if(!p.broken||!visible(p.x,p.y,167))continue;
   const {x,y,w,h}=p;
   if(p.kind==='kiosk'){
    const bz=p.baseZ||0;
    ground(x,y,w,h,bz+.48,'#151520',1,false,.76);
    for(let i=0;i<6;i++){
     const u=x+4+i*(w-12)/6,v=y+h*(.27+(i*7%4)*.15);
     box(u,v,7,6,bz,3+(i*13)%8,'#504045');
     if(i%2===0)strip([u,v,bz+4],[u+7,v-4,bz+17-i],1.4,'#9d8572');
    }
   }
   for(let i=0;i<12;i++){
    const u=x+(i*31%Math.round(w)),v=y+(i*13%Math.round(h)),z=low(p,u,v)+.49+i*.018;
    face([[u,v,z],[u+3+i%6,v-1,z+.28],[u+7,v+3,z],[u+2,v+5,z]],i%3?'#524047':p.kind==='gate'?'#cc7662':'#77a5a4');
   }
  }
 }
 if(park){if(!s.full)conifers();wheel();falls();parkTrim();}
 else if(lot){if(!s.full){powerLines();marquee();}if(!hideScreen)projection();}
 else if(pier){pierWheel();pierArcade();pierCoaster();pierDrop();}
 else if(!s.full&&s.arena!=='ironworks'){mallWindows();impound();}
 aftermath();
}
root.LCRPlaces={draw};
})(window);
