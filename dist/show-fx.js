// The look of the arena events in shows.js. Everything here is drawn fresh
// each frame from the match state and never changes it. The rain of pins is
// kept in a WeakMap because it is only for show.
(function(root){
'use strict';
const TAU=2*Math.PI,SMOKE=1,FLAME=2,limit=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const circle=n=>Array.from({length:n+1},(_,i)=>[Math.cos(i*TAU/n),Math.sin(i*TAU/n)]);
const ROUND=circle(28),HULL=circle(22);
const PAINT=['#b8482e','#2f7090','#c98f2d','#4d7f52'];
// Marks on the ground around one spot, which bend with a hill where there is one.
const spread=(e,x,y,z,draw)=>e.lay?e.lay(x,y,z,draw):draw();
// A rim shows the reach and the fill grows until the moment it lands.
function warn(e,x,y,z,r,t,col,hot){
 const {additiveFace,halo,time,quiet}=e,at=(i,d,h)=>[x+ROUND[i][0]*d,y+ROUND[i][1]*d,z+h];
 const blink=quiet||t<.55||Math.sin(time*36)>-.2?1:.45;
 spread(e,x,y,z,()=>{
  additiveFace(ROUND.slice(1).map((_,i)=>at(i,Math.max(4,r*t),.5)),col,.09+.2*t);
  for(let i=0;i<28;i++)additiveFace([at(i,r-6,.66),at(i+1,r-6,.66),at(i+1,r,.66),at(i,r,.66)],hot,.85*blink);
 });
 halo([x,y,z+8],r*.7,col,.12+.2*t);
}
function container(e,x,y,z,w,h,seed){
 const {face,box,cam}=e,col=PAINT[seed%PAINT.length],H=46,long=w>h;
 box(x,y,w,h,z+.4,H,col);
 for(const [dx,dy] of [[0,0],[w-5,0],[0,h-5],[w-5,h-5]])box(x+dx-.8,y+dy-.8,6.6,6.6,z+.2,H+1.4,'#2b2a30');
 // Pressed ribs on the two long sides, doors and locking bars on the ends.
 const n=long?w:h,side=long?(cam.y<y?-1:cam.y>y+h?1:0):(cam.x<x?-1:cam.x>x+w?1:0);
 const wall=(u,v,o)=>long?[x+u,(side<0?y:y+h)+side*o,z+v]:[(side<0?x:x+w)+side*o,y+u,z+v];
 if(side)for(let u=9;u<n-9;u+=10){
  face([wall(u,5,.8),wall(u+4,5,.8),wall(u+4,H-4,.8),wall(u,H-4,.8)],'#1d1a20',.8,false,.42,-1);
  face([wall(u+4,5,.9),wall(u+5.4,5,.9),wall(u+5.4,H-4,.9),wall(u+4,H-4,.9)],'#ffe2bd',.9,false,.28,-1);
 }
 const end=long?(cam.x<x?-1:cam.x>x+w?1:0):(cam.y<y?-1:cam.y>y+h?1:0),m=long?h:w;
 const door=(u,v,o)=>long?[(end<0?x:x+w)+end*o,y+u,z+v]:[x+u,(end<0?y:y+h)+end*o,z+v];
 if(end)for(const u of [m*.24,m*.42,m*.56,m*.74])face([door(u-.9,3,1),door(u+.9,3,1),door(u+.9,H-3,1),door(u-.9,H-3,1)],'#d6d0c8',1,false,1,-1);
 const top=z+H+.9;
 for(let u=10;u<n-8;u+=14)face(long?[[x+u,y+4,top],[x+u+5,y+4,top],[x+u+5,y+h-4,top],[x+u,y+h-4,top]]:[[x+4,y+u,top],[x+w-4,y+u,top],[x+w-4,y+u+5,top],[x+4,y+u+5,top]],'#1d1a20',.8,false,.25,-1);
}
function prop(e,p){
 const {face,scrap,puff,time,chance,quiet}=e,z=p.baseZ||0,seed=Math.abs(Math.round(p.x+p.y*3)),X=p.x+p.w/2,Y=p.y+p.h/2;
 // A replay can reach back to before it landed.
 if(time<p.landed)return;
 if(!p.broken)container(e,p.x,p.y,z,p.w,p.h,seed);
 else{
  face([[p.x+3,p.y+3,z+.5],[p.x+p.w-6,p.y,z+.5],[p.x+p.w,p.y+p.h-5,z+.5],[p.x,p.y+p.h,z+.5]],'#231d20',1,false,.75);
  for(let i=0;i<7;i++)scrap(X+(chance(seed+i)-.5)*p.w*1.2,Y+(chance(seed+i*3)-.5)*p.h*1.4,z+.6,9+chance(seed+i*5)*9,chance(seed+i*7)*TAU,.12,i%3?PAINT[seed%PAINT.length]:'#3a363c',1,seed+i);
 }
 const age=time-p.landed;
 if(puff&&!quiet&&age<1.7)for(let i=0;i<16;i++){
  const a=i*TAU/16+seed,ph=age/1.7,out=40+120*(1-Math.exp(-3*age)),r=16+42*Math.sqrt(ph);
  puff(SMOKE,6+ph*50,X+Math.cos(a)*out,Y+Math.sin(a)*out,z+r*.6,r,a*3,.46,.41,.38,.55*(1-ph)*Math.min(1,age*16),0,z);
 }
}
function crane(e,q){
 const {face,box,halo,time,quiet,s}=e;
 for(const k of q.marks){
  const t=limit((time-k.from)/(k.at-k.from),0,1),loose=.72;
  if(k.down||time>k.at||!e.visible(k.x,k.y,260))continue;
  warn(e,k.x,k.y,k.z,k.r,t,'#ff8a1f','#ffd27a');
  // Its shadow tightens as it comes.
  const g=1.5-.5*t,sx=k.w*g/2,sy=k.h*g/2;
  spread(e,k.x,k.y,k.z,()=>face([[k.x-sx,k.y-sy,k.z+.4],[k.x+sx,k.y-sy,k.z+.4],[k.x+sx,k.y+sy,k.z+.4],[k.x-sx,k.y+sy,k.z+.4]],'#08060a',1,true,.25+.5*t));
  const u=Math.max(0,(t-loose)/(1-loose)),hang=98+240*Math.pow(1-Math.min(1,t/loose),2),z=k.z+hang*(1-u*u);
  const sway=quiet||u?0:Math.sin(time*2.6+k.x)*5,x=k.x-k.w/2+sway,y=k.y-k.h/2;
  container(e,x,y,z,k.w,k.h,Math.abs(Math.round(k.x-k.w/2+(k.y-k.h/2)*3)));
  const X=k.x+sway,Y=k.y,hook=k.z+hang+112+u*70,R=e.R;
  const rope=(a,b,w)=>face([[a[0]-R[0]*w,a[1]-R[1]*w,a[2]],[a[0]+R[0]*w,a[1]+R[1]*w,a[2]],[b[0]+R[0]*w,b[1]+R[1]*w,b[2]],[b[0]-R[0]*w,b[1]-R[1]*w,b[2]]],'#17151a',1);
  if(!u)for(const [dx,dy] of [[4,4],[k.w-4,4],[4,k.h-4],[k.w-4,k.h-4]])rope([x+dx,y+dy,z+46],[X,Y,hook],.7);
  box(X-9,Y-7,18,14,hook,20,'#e0a526');box(X-6,Y-8,12,16,hook+4,5,'#2b2a30');
  rope([X-4,Y,hook+20],[X-4,Y,hook+1300],.9);rope([X+4,Y,hook+20],[X+4,Y,hook+1300],.9);
  halo([X,Y,hook-3],44,u?'#ff4a2a':'#ffc860',.9);
 }
}
// A faceted rock, glowing along some faces.
function rock(e,x,y,z,r,spin,heat,seed){
 const {face,chance}=e,at=(i,j)=>{
  const a=i*TAU/7+spin,b=(j/4-.5)*Math.PI,k=r*(.8+.4*chance(seed+(i%7)*3+j*11));
  return [x+Math.cos(a)*Math.cos(b)*k,y+Math.sin(a)*Math.cos(b)*k,z+Math.sin(b)*k];
 };
 for(let i=0;i<7;i++)for(let j=0;j<4;j++){
  const hot=chance(seed+i*5+j*17)<.42*heat;
  face([at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)],hot?'#ff7a26':'#3b2b28',hot?1.3:.6+.15*j,false,1,0,hot);
 }
}
function eruption(e,q){
 const {s,puff,blaze,halo,additiveFace,chance,toss,time,quiet,calm,cam,F,R}=e;
 const peak=s.props.find(p=>p.feature==='volcano'&&p.h>p.w),X=peak?peak.x+peak.w/2:770,Y=peak?peak.y+peak.h/2:465,Z=96;
 const age=time-q.from,rise=limit(age/2.6,0,1),fade=limit((q.until-time)/1.2,0,1),power=rise*fade;
 if(e.visible(X,Y,420)){
  halo([X,Y,Z+30],230,'#ff5a1c',.75*power);
  if(puff){
   blaze([X,Y,Z-14],calm?6:12,78,1.3*power,{wide:26,quiet,seed:3,floor:Z-30});
   const n=calm?10:20;
   for(let i=0;i<n;i++){
    const ph=quiet?i/n:(time/4.2+i/n)%1,k=Math.floor(time/4.2+i/n)*7+i,r=46+150*ph;
    puff(SMOKE,6+ph*48,X+(chance(k)-.5)*70*(.4+ph)+ph*ph*150,Y+(chance(k+.4)-.5)*70*(.4+ph),Z+40+ph*620*rise,r,k,.20,.165,.17,.9*Math.min(1,ph*8)*(1-ph*ph)*power,0,Z);
   }
  }
  // Fountains of lava, thrown high and wide.
  const n=calm?16:46;
  for(let i=0;i<n;i++){
   const life=1.5+chance(i)*.9,beat=time/life+chance(i*3),t=(beat%1)*life,k=Math.floor(beat)*13+i,a=chance(k)*TAU,v=40+chance(k+.3)*95,up=210+chance(k+.6)*190;
   const pos=u=>[X+Math.cos(a)*(8+v*u),Y+Math.sin(a)*(8+v*u),Math.max(4,Z+up*u-190*u*u)];
   const tip=pos(t),end=pos(Math.max(0,t-.07)),w=2.6;
   additiveFace([[end[0],end[1],end[2]],[tip[0]+R[0]*w,tip[1]+R[1]*w,tip[2]],[tip[0],tip[1],tip[2]+w*1.6],[tip[0]-R[0]*w,tip[1]-R[1]*w,tip[2]]],t<life*.4?'#fff0b0':t<life*.7?'#ffa53a':'#ff5a1c',.95*power);
  }
 }
 // Embers drift past the car wherever it is.
 if(!quiet)for(let i=0;i<(calm?14:44);i++){
  const life=2.4+chance(i)*1.6,beat=time/life+chance(i*7),ph=beat%1,k=Math.floor(beat)*17+i,d=60+chance(k)*460,o=(chance(k+.2)-.5)*d*1.5,w=.5+chance(k+.8)*.9;
  const x=cam.x+F[0]*d+R[0]*(o+ph*40),y=cam.y+F[1]*d+R[1]*(o+ph*40),z=cam.z-20+150*chance(k+.5)-ph*90;
  if(z>1+(e.floor?.(x,y)||0))additiveFace([[x-R[0]*w,y-R[1]*w,z],[x,y,z+w],[x+R[0]*w,y+R[1]*w,z],[x,y,z-w]],i%3?'#ff7a26':'#ffc060',.9*Math.sin(ph*Math.PI)*power);
 }
 for(const [i,k] of q.marks.entries()){
  const seed=Math.round(k.x*3+k.y)%997,t=(time-k.from)/(k.at-k.from);
  if(t>=1){
   const cool=time-k.at;
   if(e.visible(k.x,k.y,50))rock(e,k.x,k.y,k.z+7,17,seed,limit(1.6-cool*.3,0,1.6),seed);
   continue;
  }
  if(e.visible(k.x,k.y,k.r+30))warn(e,k.x,k.y,k.z,k.r,t,'#ff4a1c','#ffb04a');
  const dx=X-k.x,dy=Y-k.y,d=Math.max(1,Math.hypot(dx,dy)),far=Math.min(d,1150),high=d<1150?Z+30:560;
  const pos=u=>[k.x+dx/d*far*(1-u),k.y+dy/d*far*(1-u),k.z+12+high*(1-u)+1500*u*(1-u)*.42];
  const p=pos(t);
  if(!e.visible(p[0],p[1],200))continue;
  rock(e,p[0],p[1],p[2],21,time*5+i,1.7,seed);
  halo(p,74,'#ff6a22',.9);
  if(puff)for(let j=1;j<=(calm?5:10);j++){
   const back=Math.max(0,t-j*.017),b=pos(back),r=17+j*4.2;
   puff(SMOKE,8+j*4,b[0],b[1],b[2],r,seed+j,.22,.18,.18,.62*(1-j/12),0,k.z);
   if(j<6)puff(FLAME,(j*7+time*30)%60,b[0],b[1],b[2],25-j*2.4,j,.1,.09,.09,.4,1.2*(1-j/7),k.z);
  }else for(let j=0;j<4;j++){const a=pos(Math.max(0,t-j*.02)),b=pos(Math.max(0,t-(j+1)*.02)),w=12-j*2.6;additiveFace([[a[0]-R[0]*w,a[1]-R[1]*w,a[2]],[a[0]+R[0]*w,a[1]+R[1]*w,a[2]],[b[0]+R[0]*w*.7,b[1]+R[1]*w*.7,b[2]],[b[0]-R[0]*w*.7,b[1]-R[1]*w*.7,b[2]]],j?'#ff6a22':'#ffc25a',.7-j*.14);}
 }
}
function saucer(e,q){
 const {face,additiveFace,halo,puff,chance,time,quiet,calm}=e,{x,y,r}=q;
 if(!e.visible(x,y,320))return;
 const leave=limit((time-q.until+1)/1,0,1),on=limit((time-q.at+.7)/.7,0,1)*(1-leave),z=e.floor(x,y),Z=z+250+(quiet?0:Math.sin(time*2.1)*7)+leave*leave*900,spin=quiet?0:time*.9;
 const ring=(rad,h)=>HULL.map(([u,v])=>[x+u*rad,y+v*rad,Z+h]);
 const rows=[[24,-17],[64,-9],[118,3],[122,9],[70,23],[42,29]].map(([a,b])=>ring(a,b)),cols=['#3d4a55','#64757f','#c4d3d6','#93a6ad','#6d8089'],shade=[.55,.7,1.05,1.1,1];
 for(let k=0;k<5;k++)for(let i=0;i<22;i++)face([rows[k][i],rows[k][i+1],rows[k+1][i+1],rows[k+1][i]],cols[k],shade[k]*(i%2?1:.86));
 const dome=[[42,29],[36,46],[22,58],[6,63]].map(([a,b])=>ring(a,b));
 for(let k=0;k<3;k++)for(let i=0;i<22;i+=2)face([dome[k][i],dome[k][i+2],dome[k+1][i+2],dome[k+1][i]],'#5fffc0',.75+.2*k,false,1,0,true);
 face(rows[0].slice(1),'#baffdf',1.3,false,1,0,true);
 halo([x,y,Z+44],80,'#5fffc0',.5);halo([x,y,Z-22],70,'#a4ffd9',.55+.4*on);
 for(let i=0;i<11;i++){
  const a=i*TAU/11+spin,lit=quiet||Math.floor(time*9+i)%3===0;
  halo([x+Math.cos(a)*119,y+Math.sin(a)*119,Z+4],lit?30:17,i%2?'#ff5fd0':'#ffe36a',lit?1:.45);
 }
 // Where it will strike is marked before the beam opens.
 const at=(i,d,h)=>[x+ROUND[i][0]*d,y+ROUND[i][1]*d,z+h],rim=leave?1-leave:1;
 spread(e,x,y,z,()=>{
  for(let i=0;i<28;i++)if(on>.9||i%2)additiveFace([at(i,r-6,.66),at(i+1,r-6,.66),at(i+1,r,.66),at(i,r,.66)],'#b6ffd9',.85*rim);
  if(on<=0)return;
  additiveFace(ROUND.slice(1).map((_,i)=>at(i,r,.5)),'#4dffb0',.30*on);
  additiveFace(ROUND.slice(1).map((_,i)=>at(i,r*.55,.58)),'#c9ffe6',.26*on);
 });
 if(on<=0)return;
 // The beam itself ends where the ground does.
 const foot=i=>{const p=at(i,r,0);return [p[0],p[1],e.floor(p[0],p[1])+1];};
 const top=i=>[x+ROUND[i][0]*22,y+ROUND[i][1]*22,Z-17],mid=i=>[x+ROUND[i][0]*(22+(r-22)*.55),y+ROUND[i][1]*(22+(r-22)*.55),mix(Z-17,z,.55)];
 for(let i=0;i<28;i++){const k=.085+.05*(i%2);additiveFace([top(i),top(i+1),mid(i+1),mid(i)],'#8affc9',(k+.06)*on);additiveFace([mid(i),mid(i+1),foot(i+1),foot(i)],'#5fffb8',k*on);}
 if(!quiet)for(let i=0;i<(calm?10:30);i++){
  const ph=(time*.62+chance(i))%1,a=chance(i*3)*TAU+time*1.7,d=(1-ph*.78)*r*(.25+.7*chance(i*5)),h=z+4+ph*(Z-z-24),w=1.1+1.3*chance(i*7),u=x+Math.cos(a)*d,v=y+Math.sin(a)*d;
  additiveFace([[u-e.R[0]*w,v-e.R[1]*w,h],[u,v,h+w*3],[u+e.R[0]*w,v+e.R[1]*w,h],[u,v,h-w]],'#d8fff0',.8*on*(1-ph));
 }
 if(puff&&!quiet)for(let i=0;i<9;i++){
  const ph=(time*.9+i/9)%1,a=i*2.4+Math.floor(time*.9+i/9)*1.7,d=r*(.75+.75*ph),k=18+30*ph;
  puff(SMOKE,6+ph*46,x+Math.cos(a)*d,y+Math.sin(a)*d,z+k*.55,k,a,.36,.50,.43,.42*on*Math.min(1,ph*6)*(1-ph),0,z);
 }
}
const racks=new WeakMap();
function pinRack(e,q,pts){
 // One rack per roll, found again by the lane itself.
 const {s,time}=e;let m=racks.get(s);if(!m)racks.set(s,m={});
 if(m.from!==q.from||time<m.time){
  const n=pts.length,[bx,by]=pts[n-1],[ax,ay]=pts[n-4]||pts[0],l=Math.max(1,Math.hypot(bx-ax,by-ay)),ux=(bx-ax)/l,uy=(by-ay)/l;
  m.from=q.from;m.pins=[];
  for(let row=0;row<4;row++)for(let j=0;j<=row;j++){const f=-150+row*32,o=(j-row/2)*37;m.pins.push({x:bx+ux*f-uy*o,y:by+uy*f+ux*o});}
 }
 m.time=time;return m.pins;
}
const PIN=[[7,0],[11,13],[8.5,27],[4.4,36],[6.4,43],[3,49]],PINS=circle(8);
function pin(e,p,z,fade){
 const {face,toss,time}=e,age=p.t===undefined?0:time-p.t,run=(1-Math.exp(-2.2*age))/2.2,x=p.x+(p.vx||0)*run,y=p.y+(p.vy||0)*run;
 const tip=p.t===undefined?0:Math.min(1.5,age*4.5)+(age<1.1?age*5:5.5)*0,spin=p.t===undefined?0:(p.spin||0)*run*3,h=toss(age,p.up||0,0);
 const a=Math.atan2(p.vy||0,p.vx||1)+spin,ca=Math.cos(a),sa=Math.sin(a),ct=Math.cos(tip),st=Math.sin(tip);
 const at=(u,v,w)=>{const f=u*ct+w*st,k=w*ct-u*st;return [x+ca*f-sa*v,y+sa*f+ca*v,z+h+k+8*st];};
 for(let j=0;j<5;j++)for(let i=0;i<8;i++){
  const [r0,h0]=PIN[j],[r1,h1]=PIN[j+1],A=PINS[i],B=PINS[i+1];
  face([at(A[0]*r0,A[1]*r0,h0),at(B[0]*r0,B[1]*r0,h0),at(B[0]*r1,B[1]*r1,h1),at(A[0]*r1,A[1]*r1,h1)],j===2?'#d0243a':'#d8d0c4',.58+.2*Math.cos(i*TAU/8+.6),false,fade);
 }
}
function bowl(e,q){
 const {face,smooth,additiveFace,halo,time,quiet,s}=e,{x,y,r}=q,z=e.floor(x,y),live=time>=q.at,pts=q.path;
 // Lane arrows run ahead of the ball, the way it is about to go.
 const step=2,here=Math.max(0,q.d)/q.total*(pts.length-1);
 for(let i=Math.ceil((here+2)/step)*step;i<pts.length-1&&i<here+34;i+=step){
  const [u,v]=pts[i],[a,b]=pts[i+1];
  if(!e.visible(u,v,60))continue;
  const l=Math.max(1,Math.hypot(a-u,b-v)),fx=(a-u)/l,fy=(b-v)/l,h=e.floor(u,v)+.7,P=(f,o)=>[u+fx*f-fy*o,v+fy*f+fx*o,h];
  const beat=quiet?.75:.35+.65*Math.pow(.5+.5*Math.sin(time*11-i*.8),2);
  for(const d of [-1,1])spread(e,u,v,h-.7,()=>additiveFace([P(16,0),P(-14,d*r*.8),P(-28,d*r*.8),P(2,0)],'#ff4fa0',.75*beat*(live?.8:1)));
 }
 const rack=pinRack(e,q,q.back?pts.slice().reverse():pts);
 for(const [i,p] of rack.entries()){
  if(p.t===undefined){
   const hit=live&&Math.hypot(p.x-x,p.y-y)<r+12?{x,y,k:430,up:120}:s.cars.map(c=>Math.hypot(p.x-c.x,p.y-c.y)<27&&(c.z||0)<40?{x:c.x,y:c.y,k:90+Math.hypot(c.vx,c.vy)*.7,up:50}:null).find(Boolean);
   if(hit){const a=Math.atan2(p.y-hit.y,p.x-hit.x)+(e.chance(i)-.5)*.7;Object.assign(p,{t:time,vx:Math.cos(a)*hit.k,vy:Math.sin(a)*hit.k,up:hit.up*(.7+.8*e.chance(i+5)),spin:e.chance(i+9)*4-2});}
  }
  const fade=p.t===undefined?1:limit((p.t+4-time)/.8,0,1);
  if(fade>0&&e.visible(p.x,p.y,260))pin(e,p,e.floor(p.x,p.y),fade);
 }
 if(!e.visible(x,y,r+40))return;
 face(ROUND.slice(1).map(([u,v])=>[x+u*r*.86,y+v*r*.86,z+.4]),'#050308',1,true,.62);
 const roll=q.d>0?q.d/r:0,cr=Math.cos(roll),sr=Math.sin(roll),fx=Math.cos(q.a||0),fy=Math.sin(q.a||0),drop=limit((time-q.from)/.45,0,1),up=(1-drop*drop)*260;
 // Work out where a point of the turning ball is, as a direction from its middle.
 const turn=(a,b)=>{const u=Math.cos(b)*Math.cos(a),o=Math.sin(b),w=Math.cos(b)*Math.sin(a),f=u*cr+w*sr;return [fx*f-fy*o,fy*f+fx*o,w*cr-u*sr];};
 const at=(n,k=1)=>[x+n[0]*r*k,y+n[1]*r*k,z+r+up+n[2]*r*k],eye=[e.cam.x-x,e.cam.y-y,e.cam.z-z-r-up],far=Math.hypot(...eye)||1,E=eye.map(v=>v/far);
 // Lit here rather than by the flat faces, so it reads as one polished ball.
 const L=[.36*E[0]-.42*e.R[0],.36*E[1]-.42*e.R[1],.83],H=[L[0]+E[0],L[1]+E[1],L[2]+E[2]],hl=Math.hypot(...H),ll=Math.hypot(...L),dot=(a,b,l)=>(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])/l,limb=r/far;
 const cols=36,rows=20,grid=[],tone=(a,b,n)=>{
  const m=.5+.5*Math.sin(a*2+b*3+1.5*Math.sin(a+b*2)+.8*Math.sin(b*4-a)),vein=m*m*m*m;
  const lit=.24+.76*Math.max(0,dot(n,L,ll))+.55*Math.pow(1-Math.max(0,dot(n,E,1)),3),shine=1.3*Math.pow(Math.max(0,dot(n,H,hl)),40);
  return [[.16,.90,1],[.03,.05,.42],[.40,.46,.80]].map(([lo,mid,hi])=>(lo+(mid-lo)*m+(hi-mid)*vein)*lit+shine);
 };
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){const a=i*TAU/cols,b=(j/rows-.5)*Math.PI,n=turn(a,b);grid.push([at(n),tone(a,b,n),dot(n,E,1)]);}
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const k=j*(cols+1)+i,q=[grid[k],grid[k+1],grid[k+cols+2],grid[k+cols+1]];
  if(q.every(v=>v[2]<limb-.05))continue;
  if(smooth)smooth(q.map(v=>v[0]),q.map(v=>v[1]));
  else face(q.map(v=>v[0]),'#'+q[0][1].map(v=>(Math.round(Math.min(1,v)*15)*17).toString(16).padStart(2,'0')).join(''),1,false,1,0,true);
 }
 for(const [i,j] of [[1.32,-.11],[1.32,.21],[1.72,.03]]){
  if(dot(turn(i,j),E,1)<limb)continue;
  face(PINS.slice(1).map(([p,o])=>at(turn(i+p*.1,j+o*.1),1.012)),'#08040c',.6,false,1,-3);
 }
 halo([x,y,z+r+up],r*1.7,'#ff4fa0',live?.22:.34);
}
function twister(e,q){
 const {face,additiveFace,halo,puff,scrap,chance,quiet,calm}=e,{x,y}=q,z=q.z||0;
 if(!e.visible(x,y,520))return;
 const grow=limit((e.time-q.from)/3.4,0,1)*limit((q.until-e.time)/1.1,0,1),time=quiet?q.from:e.time,tall=700;
 const lean=h=>[Math.sin(time*1.25+h*2.7)*62*h,Math.cos(time*.95+h*2.2)*52*h],wide=h=>34+60*h+230*Math.pow(h,2);
 // The pull reaches this far; the inner ring is what throws a car.
 const at=(i,d,h)=>[x+ROUND[i][0]*d,y+ROUND[i][1]*d,z+h];
 spread(e,x,y,z,()=>{
  for(let i=0;i<28;i+=2)additiveFace([at(i,q.r-5,.6),at(i+1,q.r-5,.6),at(i+1,q.r,.6),at(i,q.r,.6)],'#a9c8ff',.42*grow);
  for(let i=0;i<28;i++)additiveFace([at(i,60,.66),at(i+1,60,.66),at(i+1,66,.66),at(i,66,.66)],'#e6f0ff',.75*grow);
 });
 if(puff){
  const n=calm?44:92;
  for(let i=0;i<n;i++){
   const h=Math.pow((i*.618)%1,1.15),a=time*(7.5-4.2*h)+i*2.4,[lx,ly]=lean(h),d=wide(h)*.72,r=30+44*h+120*h*h,k=.62+.30*Math.sin(a-Math.atan2(e.F[1],e.F[0])+1.2);
   puff(SMOKE,14+(i*7)%30,x+lx+Math.cos(a)*d,y+ly+Math.sin(a)*d,z+12+h*tall*Math.max(.25,grow),r,a*.5,k*1.04,k*.98,k*1.02,.95*grow,0,z-40);
  }
  for(let i=0;i<(calm?8:18);i++){
   const ph=(time*.95+i/18)%1,a=i*2.4+time*3.4,d=50+190*ph,r=30+56*ph,X=x+Math.cos(a)*d,Y=y+Math.sin(a)*d,low=e.floor?.(X,Y)??z;
   puff(SMOKE,8+ph*44,X,Y,low+r*.55,r,a,.74,.64,.55,.7*grow*Math.min(1,ph*6)*(1-ph),0,low);
  }
  for(let i=0;i<7;i++){const a=i*TAU/7+time*.5;puff(SMOKE,20+i*3,x+Math.cos(a)*190,y+Math.sin(a)*190,z+tall+50,250,i,.34,.34,.42,.8*grow,0,z);}
 }else for(let k=0;k<9;k++){
  const h=k/9,H=(k+1)/9,[ax,ay]=lean(h),[bx,by]=lean(H);
  for(let i=0;i<22;i+=2)face([[x+ax+HULL[i][0]*wide(h),y+ay+HULL[i][1]*wide(h),z+h*tall],[x+ax+HULL[i+2][0]*wide(h),y+ay+HULL[i+2][1]*wide(h),z+h*tall],[x+bx+HULL[i+2][0]*wide(H),y+by+HULL[i+2][1]*wide(H),z+H*tall],[x+bx+HULL[i][0]*wide(H),y+by+HULL[i][1]*wide(H),z+H*tall]],(i+k)%4?'#5d5a63':'#7b7680',1,false,.42*grow);
 }
 // Fence boards, roof tiles and a letterbox or two going round.
 for(let i=0;i<(calm?10:26);i++){
  const h=.04+.62*((chance(i)+time*.05*(1+chance(i+3)))%1),a=time*(4.6-2*h)*(.8+.4*chance(i+7))+i*2.1,[lx,ly]=lean(h),d=wide(h)*(1.05+.5*chance(i+11));
  scrap(x+lx+Math.cos(a)*d,y+ly+Math.sin(a)*d,z+8+h*tall,5+chance(i+13)*9,a*2.3,time*5+i,['#a8835a','#d9d2c2','#7d3b35','#5f7a55'][i%4],grow,i);
 }
 // Lightning inside the funnel.
 const flick=!quiet&&!calm&&Math.sin(time*7.3)*Math.sin(time*11.9)>.72?1:0;
 if(flick)halo([x+lean(.6)[0],y+lean(.6)[1],z+tall*.6],260,'#bcd4ff',.7*grow);
}
// A loose observation wheel rolls along the coast road.
function wheel(e,q){
 const {face,additiveFace,halo,time,quiet}=e,[a,b]=q.path;
 const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.max(1,Math.hypot(dx,dy)),u=dx/len,v=dy/len,r=q.r||78;
 const blink=quiet?.75:.42+.58*Math.pow(.5+.5*Math.sin(time*10),2);
 const point=(d,f,o,z)=>[a[0]+u*(d+f)-v*o,a[1]+v*(d+f)+u*o,z];
 // Chevron lights warn drivers along the whole route, including the run-up.
 for(let d=30;d<len;d+=90){
  const c=point(d,0,0,0);
  if(!e.visible(c[0],c[1],75)||d<q.d-45)continue;
  const z=e.floor(c[0],c[1])+.72,P=(f,o)=>point(d,f,o,z);
  for(const side of [-1,1]){
   additiveFace([P(20,0),P(-11,side*42),P(-24,side*42),P(5,0)],'#ffba62',.78*blink);
  }
 }
 if(!e.visible(q.x,q.y,r+90))return;
 const z=e.floor(q.x,q.y),drop=limit((q.at-time)/.75,0,1),lift=drop*drop*210;
 const spin=Math.max(0,q.d)/r;
 const p=(f,o,h)=>[q.x+u*f-v*o,q.y+v*f+u*o,z+lift+h];
 const radial=(a,rad,o)=>p(Math.cos(a)*rad,o,r+Math.sin(a)*rad);
 // Rubber tyre, bolted rims and glowing concentric rings.
 for(let i=0;i<32;i++){
  const a=i*TAU/32+spin,b=(i+1)*TAU/32+spin;
  face([radial(a,r,-11),radial(b,r,-11),radial(b,r,11),radial(a,r,11)],i%2?'#35323a':'#49434a',.9);
  for(const d of [-11,11]){
   face([radial(a,r,d),radial(b,r,d),radial(b,r-13,d),radial(a,r-13,d)],'#36313d');
   face([radial(a,r-14,d),radial(b,r-14,d),radial(b,r-17,d),radial(a,r-17,d)],i%4<2?'#ffb85f':'#ed657d',1,false,1,-2,true);
   if(i%4)continue;
   face([radial(a,15,d),radial(a+.08,15,d),radial(b,r-19,d),radial(a,r-19,d)],'#af8583');
   face([radial(a,18,d-1),radial(a+.026,18,d-1),radial(a+.035,r-20,d-1),radial(a,r-20,d-1)],'#ff9e56',1,false,1,-2,true);
  }
 }
 for(const d of [-12,12]){
  for(const [rad,col] of [[17,'#785468'],[12,'#ffc573'],[5,'#ff754a']]){
   face(Array.from({length:16},(_,i)=>radial(i*TAU/16,rad,d)),col,1,false,1,-2,rad<13);
  }
 }
 halo(p(0,-13,r),28,'#ffa05c',.7);
 // Dust from the tyre on the dry road stays close to its contact patch.
 if(e.puff&&!quiet&&!e.calm&&q.d>0){
  for(let i=0;i<8;i++){
   const t=(time*1.8+i/8)%1,f=-12-t*(34+i*3),o=(i%2?-1:1)*(5+t*14),h=3+t*8;
   const pos=p(f,o,h);
   e.puff(SMOKE,4+t*19,pos[0],pos[1],pos[2],8+t*18,i*.8,.38,.33,.31,.40*(1-t),0,z);
  }
 }

 // A few sparks off the contact patch make the direction of travel legible.
 if(!quiet&&q.d>0)for(let i=0;i<9;i++){
  const t=(time*2.3+i/9)%1,f=-t*(20+i*5),o=(i%2?-1:1)*(7+t*15),h=2+45*t*(1-t);
  additiveFace([p(f,o,h),p(f-3,o+1,h+1),p(f-10,o,h+2)],i%2?'#ffb85a':'#ff7040',1-t);
 }
}
const looks={eruption,crane,saucer,bowl,twister,wheel,landing:(e,q)=>root.LCRAirfieldFX?.landing(e,q)};
function draw(e){const q=e.s.show;if(q)looks[q.kind]?.(e,q);}
function lights(s,push,time,fx){
 const q=s.show;if(!q)return;
 const low=s.hills?.length&&root.LCRArenas?.terrainAt&&Number.isFinite(q.x)?root.LCRArenas.terrainAt(s,q.x,q.y).z:0;
 if(q.kind==='eruption'){
  const p=s.props.find(p=>p.feature==='volcano'&&p.h>p.w);
  if(p)push(p.x+p.w/2,p.y+p.h/2,(p.baseZ||0)+150,900,'#ff5a1c',1.5*fx,7);
  for(const k of q.marks)if(time<k.at)push(k.x,k.y,k.z+40,k.r*2.6,'#ff6a22',(.25+.9*(time-k.from)/(k.at-k.from))*fx,8.4);
 }else if(q.kind==='crane'){for(const k of q.marks)if(time<k.at)push(k.x,k.y,k.z+90,300,'#ffb04a',.9*fx,8);}
 else if(q.kind==='saucer')push(q.x,q.y,low+70,430,'#5fffb8',(time>q.at-.5&&time<q.until-.8?1.9:.6)*fx,8.8);
 else if(q.kind==='bowl')push(q.x,q.y,low+90,330,'#ff4fa0',1.1*fx,8);
 else if(q.kind==='wheel')push(q.x,q.y,low+q.r,260,'#ff9a43',1.0*fx,8);
 else if(q.kind==='twister')push(q.x,q.y,(q.z||0)+120,420,'#a9c0ff',.5*fx,7);
}
root.LCRShowFX={draw,prop,lights};
})(typeof globalThis==='object'?globalThis:this);
