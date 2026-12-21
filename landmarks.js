// Scenic geometry is either behind a boundary, inside a solid footprint or
// painted onto the ground. Pass the same surfaces to Canvas and WebGL.
(function(root){
'use strict';
const TAU=Math.PI*2;
function draw({s,cam,face,box,ground,sign,visible,halo,time,quiet,hideScreen}){
 const park=s.arena==='fossil',lot=s.arena==='drivein';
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
  for(const p of s.props){
   if(!p.broken||!visible(p.x,p.y,167))continue;
   const {x,y,w,h}=p;
   if(p.kind==='kiosk'){
    ground(x,y,w,h,.48,'#151520',1,false,.76);
    for(let i=0;i<6;i++){
     const u=x+4+i*(w-12)/6,v=y+h*(.27+(i*7%4)*.15);
     box(u,v,7,6,0,3+(i*13)%8,'#504045');
     if(i%2===0)strip([u,v,4],[u+7,v-4,17-i],1.4,'#9d8572');
    }
   }
   for(let i=0;i<12;i++){
    const u=x+(i*31%Math.round(w)),v=y+(i*13%Math.round(h)),z=.49+i*.018;
    face([[u,v,z],[u+3+i%6,v-1,z+.28],[u+7,v+3,z],[u+2,v+5,z]],i%3?'#524047':p.kind==='gate'?'#cc7662':'#77a5a4');
   }
  }
 }
 if(park){if(!s.full)conifers();wheel();falls();parkTrim();}
 else if(lot){if(!s.full){powerLines();marquee();}if(!hideScreen)projection();}
 else if(!s.full&&s.arena!=='ironworks'){mallWindows();impound();}
 aftermath();
}
root.LCRPlaces={draw};
})(window);
