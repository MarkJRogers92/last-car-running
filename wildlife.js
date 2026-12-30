// Wind and wildlife: leaves and litter that tumble along the street, dust that
// streams over it, tumbleweeds, and birds that feed by the kerb and scatter from
// a car. All of it is only for show. It runs on the match clock, keeps what it
// remembers in WeakMaps, and never touches the match.
(function(root){
'use strict';
const TAU=2*Math.PI,SMOKE=1,limit=(x,a,b)=>Math.max(a,Math.min(b,x));
const chance=n=>{const v=Math.sin(n*127.1+11.7)*43758.5453;return v-Math.floor(v);};
const wrap=(d,span)=>d-span*Math.floor(.5+d/span);
const venue=s=>s.arena||'mall';
// Which way it blows and how hard. The snow, the dust and the rain already
// drift this way, so everything agrees.
const WIND={mall:[.82,-.57,.55],fossil:[.91,-.42,.70],drivein:[.89,-.45,.85],ironworks:[.85,-.52,.60],suburbs:[.90,-.43,.65],pier:[-.77,-.64,.95],airport:[.89,-.45,.95]};
function wind(s,wx,calm){
 const [x,y,k]=WIND[venue(s)]||WIND.mall,more=k*(1+.7*(wx?.storm||0)),g=s.element&&root.LCRImpact?.gust(s);
 let u=x*more,v=y*more;
 // A gust that shoves the cars bends the trees the same way.
 if(g){u+=Math.cos(g.a)*g.force*1.8;v+=Math.sin(g.a)*g.force*1.8;}
 const n=Math.max(1e-4,Math.hypot(u,v));
 return {x:u/n,y:v/n,k:Math.min(2.4,n)*(calm?.5:1)};
}
// The way it blows between gusts. What travels by the clock keeps to this: over a
// whole match, the smallest turn of the wind would throw it somewhere else.
const steady=arena=>{const [x,y]=WIND[arena],n=Math.hypot(x,y);return [x/n,y/n];};
const memory=new WeakMap();
function recall(s){
 let m=memory.get(s.props);
 if(!m){m={time:s.time,rolled:s.time,leaves:null,flocks:null,seen:new WeakSet(),weeds:null,scatters:[]};memory.set(s.props,m);}
 return m;
}
// Is this spot inside a wall? The street furniture's own list leaves out the
// slopes up to a bridge, so those are kept here.
const slopes=new WeakMap();
function walled(s,x,y,room=0){
 let up=slopes.get(s.props);
 if(!up)slopes.set(s.props,up=s.props.filter(p=>p.style==='ramp'||p.style==='foot'));
 const inside=p=>!p.broken&&x>p.x-room&&x<p.x+p.w+room&&y>p.y-room&&y<p.y+p.h+room;
 return root.LCRProps.nearby(s,x,y).some(inside)||up.some(inside);
}
const afloat=(s,y)=>s.arena==='pier'&&y>1450;

// ---- Leaves and litter -------------------------------------------------
// Colour, and whether it is a leaf (0) or a scrap of paper (1).
const LITTER={
 mall:[['#c9662b',0],['#e8e2d2',1],['#d9a13a',0],['#d7c9ae',1],['#9c4a2c',0]],
 fossil:[['#7f9a3f',0],['#b9a43e',0],['#c98a35',0],['#5f8236',0]],
 drivein:[['#c09a66',0],['#a47a4c',0],['#eadfc6',1],['#8d6a45',0],['#c4483a',1]],
 ironworks:[['#8f8780',1],['#6a615c',0],['#b98a5a',0],['#cfc6b8',1]],
 suburbs:[['#cf6a2c',0],['#e0a035',0],['#ad4a2b',0],['#8a9440',0],['#d98630',0]],
 pier:[['#eef0ee',1],['#c7ab84',0],['#d9e2e6',1],['#cf6353',1]],
 airport:[['#e9edf0',1],['#a9ad74',0],['#8b9a62',0],['#d6c490',0]]
};
const FIELD=780,LEAVES=120;
function leaves(k,m,dt,air){
 const {s,cam,F,face,floor,time}=k,set=LITTER[venue(s)]||LITTER.mall;
 m.leaves??=Array.from({length:LEAVES},(_,i)=>({x:cam.x+(chance(i+.05)-.5)*FIELD,y:cam.y+(chance(i+.35)-.5)*FIELD,up:0,rise:0,vx:0,vy:0,turn:chance(i+.6)*TAU,spin:0,n:chance(i+.8)}));
 const near=s.cars.filter(c=>c.hp>0&&Math.abs(c.x-cam.x)<520&&Math.abs(c.y-cam.y)<520&&Math.hypot(c.vx||0,c.vy||0)>70);
 const count=k.calm?46:k.plain?40:LEAVES;
 for(let i=0;i<count;i++){
  const q=m.leaves[i],dx=wrap(q.x-cam.x,FIELD),dy=wrap(q.y-cam.y,FIELD);
  // One that leaves the field on one side comes back in on the other, at rest.
  if(Math.abs(cam.x+dx-q.x)>1||Math.abs(cam.y+dy-q.y)>1){q.x=cam.x+dx;q.y=cam.y+dy;q.up=q.rise=q.vx=q.vy=0;}
  if(dt>0){
   // The wind comes in waves. Between them everything lies still.
   const flow=air.k*limit(.45+.75*Math.sin(time*.62-(q.x*.9-q.y*.42)*.0034)+.35*Math.sin(time*1.7+q.n*TAU),0,1.5);
   if(!q.up&&flow>.42&&chance(i*3.1+Math.floor(time*5))<.10+.12*flow)q.rise=9+24*flow*chance(i+time);
   const go=(q.up?1:Math.max(0,flow-.40)*.8)*flow*(46+58*q.n);
   for(const c of near){
    // A car drags the air along. What it runs over is thrown up behind it.
    const speed=Math.hypot(c.vx,c.vy),ux=c.vx/speed,uy=c.vy/speed,ax=q.x-c.x+ux*22,ay=q.y-c.y+uy*22,d=ax*ax+ay*ay;
    if(d>3364||Math.abs((c.z||0)-floor(q.x,q.y))>14)continue;
    const push=(1-d/3364)**2*Math.min(1.3,speed/380)*dt,side=(ay*ux-ax*uy)<0?-1:1;
    q.vx+=(ux*430-uy*side*330)*push;q.vy+=(uy*430+ux*side*330)*push;
    q.rise+=(330+220*q.n)*push;q.spin+=26*push*(q.n-.5);
   }
   q.x+=(air.x*go+q.vx)*dt;q.y+=(air.y*go+q.vy)*dt;
   const drag=Math.exp(-dt*(q.up?1.5:5));q.vx*=drag;q.vy*=drag;
   if(q.up||q.rise>0){
    q.rise=Math.max(-17-9*q.n,q.rise-62*dt);q.up=Math.max(0,q.up+q.rise*dt);
    if(!q.up)q.rise=0;
   }
   q.spin+=((q.up?2.5+3*q.n:0)*(q.n>.5?1:-1)-q.spin)*Math.min(1,dt*2);
   q.turn+=(q.spin+(go*.02)*(q.n-.5))*dt;
  }
  const ahead=dx*F[0]+dy*F[1],away=Math.hypot(dx,dy);
  if(ahead<18||away>FIELD*.49||!k.visible(q.x,q.y,8)||afloat(s,q.y)||walled(s,q.x,q.y))continue;
  // It shrinks to nothing at the edge of the field instead of blinking out.
  const [col,paper]=set[Math.floor(q.n*97)%set.length],size=((paper?1.4:1.05)+.8*q.n)*limit((FIELD*.49-away)/90,0,1)*limit((ahead-18)/22,0,1);
  if(size<.2)continue;
  const z=floor(q.x,q.y)+.45+q.up;
  const tip=q.up?Math.sin(q.turn*2.3+q.n*9)*1.1:.10+.12*q.n,roll=q.up?Math.cos(q.turn*1.7+q.n*5)*.9:.08;
  const ca=Math.cos(q.turn),sa=Math.sin(q.turn),ct=Math.cos(tip),st=Math.sin(tip),cr=Math.cos(roll),sr=Math.sin(roll);
  const at=(u,v,h)=>[q.x+(ca*u*cr-sa*v*ct)*size,q.y+(sa*u*cr+ca*v*ct)*size,z+Math.abs(u*sr+v*st+h)*size];
  const light=.84+.22*Math.abs(ct);
  if(paper){face([at(-1,-.72,.1),at(1,-.66,.35),at(1.05,.7,.1),at(-.95,.72,.4)],col,light);}
  else{
   const a=at(1.35,0,0),b=at(-1.35,.08,.05);
   face([a,at(.1,.72,.45),b],col,light);face([b,at(-.05,-.72,.45),a],col,light*.86);
  }
 }
}

// ---- Dust --------------------------------------------------------------
// Low streamers that cross the road one after another. Only where the ground is
// bare, and only while it is dry.
const DUST={drivein:[7,.30,[.80,.55,.38],[.36,.23,.20]],airport:[5,.20,[.76,.70,.58],[.24,.22,.23]],ironworks:[4,.18,[.62,.52,.44],[.27,.19,.17]]};
function dust(k,air,wx,sunny){
 const kind=DUST[k.s.arena];
 if(!kind||!k.puff||(wx?.wet||0)>.42)return;
 const [count,thick,day,night]=kind,{cam,F,floor,time}=k,span=1500,[r,g,b]=sunny?day:night,[dx,dy]=steady(k.s.arena);
 for(let i=0;i<(k.calm?Math.ceil(count/2):count);i++){
  const go=time*(74+40*chance(i+.4)),x=wrap(chance(i+.11)*span-cam.x+dx*go,span),y=wrap(chance(i+.47)*span-cam.y+dy*go,span),d=Math.hypot(x,y);
  if(d>690||x*F[0]+y*F[1]<-40)continue;
  const swell=limit(.5+.8*Math.sin(time*.45+i*2.4),0,1),edge=Math.min(1,(690-d)/200,Math.max(0,d-60)/120)*swell*thick*Math.min(1.3,air.k+.2);
  if(edge<.02)continue;
  for(let j=0;j<5;j++){
   const X=cam.x+x-dx*j*34-dy*Math.sin(time*.9+i+j*.8)*11,Y=cam.y+y-dy*j*34+dx*Math.sin(time*.9+i+j*.8)*11,z=floor(X,Y),size=(30+15*Math.sin(j*.8+.5))*(1+.4*chance(i+j*.3));
   k.puff(SMOKE,12+((time*3+j*7+i*5)%26),X,Y,z+size*.30,size,i+j*1.7+time*.25,r,g,b,edge*(1-Math.abs(j-2)*.22),0,z-6);
  }
 }
}

// ---- Tumbleweeds -------------------------------------------------------
// Lanes down the wind that cross a road and meet nothing solid.
let ways=null;
const ROLL=steady('drivein');
function lanes(s){
 if(ways?.key===s.mapName)return ways.list;
 const [wx,wy]=ROLL,b=s.bounds,P=root.LCRProps,list=[];
 const clear=(x,y)=>x>b.left+50&&x<b.right-50&&y>b.top+50&&y<b.bottom-50&&!walled(s,x,y,20)&&!s.structures?.some(q=>Math.hypot(q.x-x,q.y-y)<q.size*.3);
 for(let i=0;i<400&&list.length<16;i++){
  const x=b.left+60+chance(i+.3)*(b.width-120),y=b.top+60+chance(i+.7)*(b.height-120);
  if(!clear(x,y)||list.some(q=>Math.hypot(q.mx-x,q.my-y)<460))continue;
  let far=0,back=0,road=false;
  while(far<760&&clear(x+wx*(far+24),y+wy*(far+24)))far+=24;
  while(back<760&&clear(x-wx*(back+24),y-wy*(back+24)))back+=24;
  if(far+back<560)continue;
  for(let d=-back;d<far&&!road;d+=50)road=P.roadGap(s,x+wx*d,y+wy*d)<-20;
  if(road)list.push({x:x-wx*back,y:y-wy*back,mx:x,my:y,len:far+back});
 }
 ways={key:s.mapName,list};return list;
}
// Real tumbleweeds, for the renderer to draw beside the loose furniture. They
// set `reach`, so the picture of sun shadows need not be drawn again for them.
function weeds(s,air){
 if(!s.full||s.arena!=='drivein'||!root.LCRProps?.nearby)return [];
 const m=recall(s),[wx,wy]=ROLL,dt=limit(s.time-m.rolled,0,.05);
 m.rolled=Math.max(m.rolled,s.time);
 m.weeds??=lanes(s).map((q,i)=>({m:'tumbleweed',lane:q,d:chance(i+.2)*q.len,k:.85+.55*chance(i+.5),n:chance(i+.9),ox:0,oy:0,vx:0,vy:0,hop:0,rise:0,q:[0,0,0,1],reach:1400,show:0,home:false,x:q.x,y:q.y,z:0}));
 for(const o of m.weeds){
  const {x,y,len}=o.lane,t=s.time;
  if(dt>0){
   o.d+=dt*(o.k<1.1?104:86)*limit(.75+.55*Math.sin(t*.7+o.n*TAU)+.25*Math.sin(t*1.9+o.n*31),.12,1.6)*Math.min(1.5,.35+air.k*.8);
   // A lane that has run out starts again after a rest, unseen.
   if(o.d>len+500*(.4+o.n)){o.d=0;o.ox=o.oy=o.vx=o.vy=0;}
   for(const c of s.cars){
    const dx=o.cx-c.x,dy=o.cy-c.y,speed=Math.hypot(c.vx||0,c.vy||0);
    if(!(dx*dx+dy*dy<1100)||speed<40||Math.abs((c.z||0)-o.z)>24)continue;
    o.vx=c.vx*.9+dx*4;o.vy=c.vy*.9+dy*4;o.rise=60+speed*.18;
   }
   const nx=o.ox+o.vx*dt,ny=o.oy+o.vy*dt;
   if(walled(s,x+wx*o.d+nx,y+wy*o.d+ny,6)){o.vx*=-.4;o.vy*=-.4;}else{o.ox=nx;o.oy=ny;}
   const drag=Math.exp(-dt*1.3);o.vx*=drag;o.vy*=drag;
   // It bounces along rather than rolling like a ball.
   o.rise-=150*dt;o.hop+=o.rise*dt;
   if(o.hop<0){o.hop=0;o.rise=o.rise<-30?-o.rise*.45:14+20*chance(o.n+Math.floor(t*3));}
  }
  const d=Math.min(o.d,len),half=7.3*o.k,turn=d/half*.8+(o.ox*wx+o.oy*wy)/half*.8,up=[wx*Math.sin(turn),wy*Math.sin(turn),Math.cos(turn)],h=Math.sin(turn/2);
  o.cx=x+wx*d+o.ox;o.cy=y+wy*d+o.oy;
  const ground=s.hills?.length&&root.LCRArenas?.terrainAt?root.LCRArenas.terrainAt(s,o.cx,o.cy).z:0;
  o.cz=ground+half+o.hop;o.r=7*o.k;
  o.q=[-wy*h,wx*h,0,Math.cos(turn/2)];
  o.x=o.cx-up[0]*half;o.y=o.cy-up[1]*half;o.z=o.cz-up[2]*half;
  o.show=limit(Math.min(o.d,len-o.d)/70,0,1);
 }
 return m.weeds.filter(o=>o.show>.03);
}

// ---- Birds -------------------------------------------------------------
// n: how many feed together. k: size. beat: wing beats. high: where they circle.
const BIRDS={
 pigeon:{n:11,k:1.28,belly:'#8b94a3',back:'#7a8494',head:'#4f5d6b',wing:'#a3acb9',tip:'#4a515f',bill:'#d9c3b8',beat:27,high:130,spread:40},
 gull:{n:8,k:1.62,belly:'#f0f3f4',back:'#e3e8ea',head:'#f6f8f8',wing:'#b9c3cc',tip:'#30343c',bill:'#eeb13a',beat:16,high:150,spread:58},
 crow:{n:6,k:1.62,belly:'#20222b',back:'#292c37',head:'#1b1d25',wing:'#333745',tip:'#16171d',bill:'#3a3c44',beat:18,high:150,spread:54},
 jay:{n:8,k:1.28,belly:'#dfe6e8',back:'#3f74b6',head:'#335f9c',wing:'#5a94d2',tip:'#1f3050',bill:'#2b2d33',beat:26,high:120,spread:40},
 dove:{n:9,k:1.26,belly:'#cdb79f',back:'#b29b83',head:'#c4ad95',wing:'#d6c5af',tip:'#6d5c4c',bill:'#4a4038',beat:26,high:120,spread:38},
 starling:{n:16,k:1.0,belly:'#2f343b',back:'#3b4149',head:'#2b3440',wing:'#50565f',tip:'#23272d',bill:'#d8b04a',beat:33,high:150,spread:46},
 hawk:{k:2.7,belly:'#8a6a4c',back:'#6d5139',head:'#5d4631',wing:'#7c5e43',tip:'#2f251d',bill:'#d8a23c',beat:9},
 bat:{k:1.35,belly:'#4b4658',back:'#57516a',head:'#443f52',wing:'#6b6480',tip:'#544d66',bill:'#443f52',beat:46}
};
const LOCALS={mall:['pigeon','pigeon','crow'],fossil:['jay','crow','jay'],drivein:['dove','crow','dove'],ironworks:['pigeon','crow'],suburbs:['starling','jay','crow','dove'],pier:['gull','gull','pigeon'],airport:['starling','gull','crow']};
// Where they feed: at the kerb and sometimes in the road, on level ground clear of
// everything a car stops at.
let map=null;
function homes(s){
 if(map?.key===s.mapName)return map.list;
 const P=root.LCRProps,list=[],tries=[],kinds=LOCALS[venue(s)]||LOCALS.mall;
 P.runs(s).forEach((t,i)=>{
  for(let j=0;j<Math.ceil(t.len/170);j++){
   const n=chance(i*1.7+j*.31),q=chance(i*.9+j*.77+.5),d=Math.min(t.len,(j+.2+.6*q)*170),side=q>.5?1:-1,out=side*(n<.5?t.r*(.2+.5*q):t.r+6+26*chance(i+j*.41));
   tries.push([t.x+t.u*d-t.v*out,t.y+t.v*d+t.u*out,chance(i*2.3+j*.57+.2)]);
  }
 });
 tries.sort((a,b)=>a[2]-b[2]);
 for(const [x,y] of tries){
  if(list.length>=24)break;
  if(list.some(q=>Math.hypot(q.x-x,q.y-y)<560)||s.starts.flat().some(([u,v])=>Math.hypot(u-x,v-y)<230)||afloat(s,y+60)||!P.open(s,x,y,13,-1e4))continue;
  list.push({x,y,kind:kinds[list.length%kinds.length]});
 }
 map={key:s.mapName,list};return list;
}
function settle(f,i){
 const n=chance(f.seed+i*.37),a=i*2.4+n,r=f.b.spread*Math.sqrt((i+.5)/f.b.n)*(.75+.4*n);
 return {hx:f.x+Math.cos(a)*r,hy:f.y+Math.sin(a)*r,n,m:chance(f.seed+i*.71+.3),x:0,y:0,z:0,vx:0,vy:0,vz:0,a:n*TAU,bank:0,air:0,t:0,wait:-1,wing:n*9,fold:1};
}
// A bird on the ground wanders a few steps round its place, pecking.
function graze(b,time){
 const t=time*(.10+.07*b.n)+b.n*40,u=t*TAU*.35,pace=.5+.5*Math.sin(t*2.1);
 return {x:b.hx+7*Math.sin(u)+3*Math.sin(u*2.3+b.m*6),y:b.hy+7*Math.cos(u*.8+b.m*3),a:Math.atan2(-Math.sin(u*.8+b.m*3)*.8,Math.cos(u))+.5*Math.sin(t*5),peck:limit(Math.sin(time*(2.1+b.m)+b.n*30)*3-1.6*pace,0,1)};
}
function flee(f,b,x,y,time,vx=0,vy=0,m=null){
 let dx=b.x-x,dy=b.y-y;const n=Math.max(1,Math.hypot(dx,dy)),speed=Math.hypot(vx,vy);
 dx/=n;dy/=n;
 // Off to the side of a car, not along in front of it.
 if(speed>30){const side=(dy*vx-dx*vy)<0?1:-1;dx+=vy/speed*side*1.1;dy-=vx/speed*side*1.1;}
 const a=Math.atan2(dy,dx)+(b.m-.5)*1.1,go=f.b.k>1.4?130:150;
 if(!f.up){
  f.up=true;f.tx=f.x+Math.cos(a)*150;f.ty=f.y+Math.sin(a)*150;f.way=b.n>.5?1:-1;
  if(m?.scatters&&time-(f.heardAt??-9)>2.5){
   f.heardAt=time;
   if(m.scatters.length<6)m.scatters.push({x:f.x,y:f.y,kind:f.kind});
  }
 }
 b.dx=Math.cos(a);b.dy=Math.sin(a);b.vx=b.dx*go*.55;b.vy=b.dy*go*.55;b.vz=62+42*b.n;b.air=1;b.t=0;b.wait=-1;
}
function fly(s,f,b,dt,floor,time){
 const go=(f.b.k>1.4?140:165)*(.9+.2*b.m);
 let ux,uy,uz,quick=2.1;
 b.t+=dt;
 if(b.air===1&&b.t<.95){ux=b.dx*go;uy=b.dy*go;uz=84+40*b.n;quick=3.6;}
 else if(b.air===1){
  // Round and round, each on its own circle, until the road is quiet again.
  const rx=b.x-f.tx,ry=b.y-f.ty,r=Math.max(1,Math.hypot(rx,ry)),wide=84+76*b.m,out=limit((wide-r)/wide,-1,1)*1.2;
  ux=(-ry*f.way+rx*out)/r*go;uy=(rx*f.way+ry*out)/r*go;uz=limit((f.z+f.b.high*(.75+.6*b.n)-b.z)*.9,-50,74);
  if(b.t>6+5*b.m&&f.quiet>1.2){b.air=2;b.t=0;}
 }else{
  const g=graze(b,time),gx=g.x-b.x,gy=g.y-b.y,d=Math.hypot(gx,gy),low=f.z+(d>9?1:0),pace=Math.min(go,26+d*.85);
  ux=gx/Math.max(1,d)*pace;uy=gy/Math.max(1,d)*pace;uz=limit((low+Math.max(0,d-6)*.40-b.z)*2,-96,40);quick=d<60?5:2.4;
  if(d<5&&b.z-f.z<2.5||b.t>16){b.air=0;b.x=g.x;b.y=g.y;b.z=f.z;b.vx=b.vy=b.vz=0;b.bank=0;return;}
 }
 // Up and over a wall that stands in the way.
 if(b.z<f.z+230&&walled(s,b.x+b.vx*.4,b.y+b.vy*.4,14)){uz=130;ux=(f.x-b.x)*.8;uy=(f.y-b.y)*.8;quick=4.5;}
 const e=Math.min(1,dt*quick),was=b.a;
 b.vx+=(ux-b.vx)*e;b.vy+=(uy-b.vy)*e;b.vz+=(uz-b.vz)*e;
 b.x+=b.vx*dt;b.y+=b.vy*dt;b.z=Math.max(floor(b.x,b.y)+.2,b.z+b.vz*dt);
 if(Math.hypot(b.vx,b.vy)>6)b.a=Math.atan2(b.vy,b.vx);
 b.bank+=(limit(wrap(b.a-was,TAU)/Math.max(dt,.001)*.45,-.95,.95)-b.bank)*Math.min(1,dt*5);
 // Hard strokes to climb, a glide on the way down.
 const work=limit(.35+b.vz/70,b.air===2&&b.t>.6&&b.z-f.z>22?.06:.4,1);
 b.wing+=dt*f.b.beat*(.55+.45*work);b.work=(b.work??1)+(work-(b.work??1))*Math.min(1,dt*4);
}
// One bird, built from flat faces. `beat` is the angle of the wings, or null
// when they are folded. `fine` adds the head and bill for the near ones.
function bird(k,q,x,y,z,a,climb,bank,beat,fine,peck=0,size=q.k,stand=0){
 const {face}=k,ca=Math.cos(a),sa=Math.sin(a),cp=Math.cos(climb),sp=Math.sin(climb),cb=Math.cos(bank),sb=Math.sin(bank);
 const L=[-sa*cb-ca*sp*sb,ca*cb-sa*sp*sb,cp*sb],U=[sa*sb-ca*sp*cb,-ca*sb-sa*sp*cb,cp*cb];
 const at=(f,l,u)=>[x+(ca*cp*f+L[0]*l+U[0]*u)*size,y+(sa*cp*f+L[1]*l+U[1]*u)*size,z+(sp*f+L[2]*l+U[2]*u+stand)*size];
 const nose=at(3.1,0,.55),tail=at(-3.2,0,.35),l=at(.6,1.15,.1),r=at(.6,-1.15,.1),top=at(.5,0,1.25),low=at(.7,0,-1.05);
 for(const [p,q1,q2,c] of [[nose,l,top,q.back],[nose,top,r,q.back],[tail,top,l,q.back],[tail,r,top,q.back]])face([p,q1,q2],c);
 if(fine)for(const [p,q1,q2] of [[nose,r,low],[nose,low,l],[tail,low,r],[tail,l,low]])face([p,q1,q2],q.belly);
 else face([nose,l,tail,r],q.belly);
 face([at(-2.5,.5,.45),at(-5.5,1.25,.4),at(-5.5,-1.25,.4),at(-2.5,-.5,.45)],q.tip);
 if(fine){
  const f=3.3+.5*peck,u=1.55-2.5*peck,bill=at(f+1.9,0,u-.35-.5*peck),back=at(f-1.3,0,u-.1),hl=at(f,.74,u),hr=at(f,-.74,u),ht=at(f-.1,0,u+.72),hb=at(f+.1,0,u-.72);
  for(const [p,q1] of [[hl,ht],[ht,hr],[hr,hb],[hb,hl]]){face([back,p,q1],q.head);face([at(f+.95,0,u-.05),q1,p],q.head);}
  face([at(f+.8,.24,u+.05),bill,at(f+.8,-.24,u+.05)],q.bill);
 }
 for(const d of [1,-1]){
  if(beat===null){
   face([at(1.7,1.2*d,.85),at(-3.9,.5*d,.75),at(-2.6,1.05*d,-.15),at(1,1.34*d,-.25)],q.wing);
   continue;
  }
  const one=beat*.75,two=beat*1.35-.18,y1=.7+3.5*Math.cos(one),z1=.65+3.5*Math.sin(one),y2=y1+4.3*Math.cos(two),z2=z1+4.3*Math.sin(two);
  const e=at(2.0,y1*d,z1),g=at(-1.4,y1*d,z1-.1);
  face([at(1.7,.7*d,.65),e,g,at(-1.5,.7*d,.55)],q.wing);
  face([e,at(.3,y2*d,z2),at(-1.3,(y2-.5)*d,z2-.1),g],q.tip);
 }
}
function flocks(k,m,dt,flashes){
 const {s,cam,floor,time}=k;
 m.flocks??=homes(s).map((q,i)=>{
  const f={...q,b:BIRDS[q.kind],seed:i*3.7+1,z:floor(q.x,q.y),up:false,quiet:9};
  f.birds=Array.from({length:f.b.n},(_,j)=>settle(f,j));return f;
 });
 for(const f of m.flocks){
  const away=Math.hypot(f.x-cam.x,f.y-cam.y);
  if(away>1900){
   // Out of sight they are simply back where they feed.
   if(f.up){f.up=false;f.quiet=9;for(const b of f.birds)b.air=0;}
   continue;
  }
  for(const b of f.birds)if(!b.air){const g=graze(b,time);b.x=g.x;b.y=g.y;b.z=f.z===0?0:floor(g.x,g.y);b.a=g.a;b.peck=g.peck;}
  if(dt>0){
   f.quiet+=dt;
   for(const c of s.cars){
    if(c.hp<=0||Math.abs((c.z||0)-f.z)>70)continue;
    const speed=Math.hypot(c.vx||0,c.vy||0),reach=64+Math.min(200,speed*.44),d=Math.hypot(c.x-f.x,c.y-f.y);
    if(d<reach+240)f.quiet=Math.min(f.quiet,speed>25?0:f.quiet);
    if(d>reach+f.b.spread*1.4)continue;
    for(const b of f.birds)if(b.air!==1&&b.wait<0&&Math.hypot(b.x-c.x,b.y-c.y)<reach*(.72+.5*b.m)){b.wait=.10*b.n;b.from=[c.x,c.y,c.vx||0,c.vy||0];}
   }
   for(const e of flashes||[]){
    if(e.type!=='blast'&&e.type!=='wreck'||m.seen.has(e))continue;
    if(Math.hypot(e.x-f.x,e.y-f.y)<470)for(const b of f.birds)if(b.air!==1&&b.wait<0){b.wait=.05+.25*b.n;b.from=[e.x,e.y,0,0];f.quiet=0;}
   }
   // When one goes up, the rest are not far behind.
   const first=f.birds.find(b=>b.air===1&&b.t<.3);
   if(first)for(const b of f.birds)if(!b.air&&b.wait<0){b.wait=.06+.34*b.m;b.from=first.from;}
   for(const b of f.birds)if(b.wait>=0){b.wait-=dt;if(b.wait<0)flee(f,b,b.from[0],b.from[1],time,b.from[2],b.from[3],m);}
   for(const b of f.birds)if(b.air)fly(s,f,b,dt,floor,time);
   if(f.up&&!f.birds.some(b=>b.air))f.up=false;
  }
  if(!k.visible(f.x,f.y,f.up?420:90))continue;
  const dim=limit((1650-away)/250,0,1),few=k.plain?Math.ceil(f.b.n/2):f.b.n;
  if(!dim||k.plain&&away>620)continue;
  for(let i=0;i<few;i++){
   const b=f.birds[i],d=Math.hypot(b.x-cam.x,b.y-cam.y);
   if(d<16||!k.visible(b.x,b.y,14))continue;
   const size=f.b.k*dim,fine=d<330&&!k.plain;
   if(!b.air){
    bird(k,f.b,b.x,b.y,b.z,b.a,.16-.42*b.peck,0,null,fine,b.peck,size,1.9);
    if(d<520)k.shade?.(b.x,b.y,b.z,b.a,4.6*size,2.6*size,.42*limit((520-d)/160,0,1));
   }else{
    const beat=Math.sin(b.wing)*(.22+.72*b.work)+.16;
    bird(k,f.b,b.x,b.y,b.z,b.a,limit(Math.atan2(b.vz,Math.max(40,Math.hypot(b.vx,b.vy)))*.7,-.6,.8),b.bank,beat,fine,0,size,1.2);
   }
  }
 }
}
// High over the arena: hawks and gulls while there is light, bats after dark.
// Where each one is follows from the clock alone.
const HIGH={mall:['pigeon',5,235,150],fossil:['hawk',2,400,250],drivein:['hawk',3,370,230],ironworks:['crow',4,300,170],suburbs:['hawk',2,380,240],pier:['gull',6,205,190],airport:['gull',4,260,210]};
const NIGHT={fossil:1,drivein:1,suburbs:1,pier:0,airport:0};
function aloft(k,m,light){
 const {s,cam,time}=k,where=venue(s);
 if(!light&&NIGHT[where]!==1&&where!=='pier')return;
 const bats=!light&&where!=='pier',[kind,count,high,wide]=bats?['bat',4,58,64]:HIGH[where],q=BIRDS[kind],span=bats?0:1700;
 const spots=bats?(m.flocks||[]).filter(f=>Math.hypot(f.x-cam.x,f.y-cam.y)<900):[];
 if(!bats)for(const i of [-1,0,1])for(const j of [-1,0,1]){
  const u=Math.floor(cam.x/span)+i,v=Math.floor(cam.y/span)+j,seed=u*7.3+v*3.1;
  spots.push({x:(u+.25+.5*chance(seed))*span,y:(v+.25+.5*chance(seed+.5))*span,z:0,seed});
 }
 for(const f of spots)for(let i=0;i<count;i++){
  const n=chance(f.seed+i*.61),w=chance(f.seed+i*.23+.4),r=wide*(.6+.7*n),rate=(bats?1.5:kind==='hawk'?.20:.34)*(.8+.4*w)*(w>.5?1:-1);
  const path=t=>{const a=t*rate+n*TAU;return [f.x+r*Math.cos(a)+(bats?26*Math.sin(t*2.9+n*20):wide*.25*Math.sin(t*.09+i)),f.y+r*Math.sin(a*(bats?1.37:1))+(bats?22*Math.cos(t*3.3+w*20):0),f.z+high*(.8+.4*w)+(bats?15*Math.sin(t*2.3+n*9):14*Math.sin(t*.2+n*9))];};
  const p=path(time),d=Math.hypot(p[0]-cam.x,p[1]-cam.y);
  if(d>(bats?700:2300)||d<30||!k.visible(p[0],p[1],20))continue;
  const o=path(time+.05),climb=Math.atan2(o[2]-p[2],Math.max(1,Math.hypot(o[0]-p[0],o[1]-p[1])));
  // Mostly a glide, with a few strokes now and then.
  const strokes=bats?1:limit(Math.sin(time*.5+n*TAU)*3-1.7,0,1);
  bird(k,q,p[0],p[1],p[2],Math.atan2(o[1]-p[1],o[0]-p[0]),limit(climb,-.5,.5),limit(rate*(bats?.3:1.4),-.5,.5),.16+Math.sin(time*q.beat+n*9)*.75*strokes,d<240&&!k.plain,0,q.k*limit(((bats?700:2300)-d)/200,0,1),0);
 }
}
function draw(k,{air,wx,sunny=false,light=false,flashes}={}){
 const {s}=k;
 if(!s.full||k.quiet||!root.LCRProps?.nearby)return;
 const m=recall(s),dt=limit(s.time-m.time,0,.05);
 m.time=Math.max(m.time,s.time);
 leaves(k,m,dt,air);dust(k,air,wx,sunny);flocks(k,m,dt,flashes);aloft(k,m,light);
 for(const e of flashes||[])m.seen.add(e);
}
function scatters(s){
 const m=memory.get(s.props);
 if(!m?.scatters?.length)return [];
 return m.scatters.splice(0);
}
root.LCRWild={wind,draw,weeds,homes,lanes,scatters,BIRDS,LOCALS,LITTER};
if(typeof module!=='undefined'&&module.exports)module.exports=root.LCRWild;
})(typeof window!=='undefined'?window:globalThis);
