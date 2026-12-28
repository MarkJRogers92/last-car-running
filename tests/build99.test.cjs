'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,source}=require('./game-harness.cjs'),H=require('../dist/hills.js');
const arena=id=>W.create(0,id,'explore','full');

test('the main lanes carry a climb without tipping cars across the road',()=>{
 for(const id of ['drivein','ironworks','fossil','suburbs']){
  const s=arena(id);
  let total=0,steep=0,peak=0;
  for(const {width,pts} of s.roads){
   let d=0;
   for(let i=0;i+3<pts.length;i+=2){
    const [x,y,a,b]=pts.slice(i,i+4),len=Math.hypot(a-x,b-y),u=(a-x)/len,v=(b-y)/len;
    for(;d<len;d+=10)for(const offset of [-width/4,0,width/4]){
     const q=A.terrainAt(s,x+d*u-offset*v,y+d*v+offset*u);
     const bank=Math.abs(Math.atan(q.gy*u-q.gx*v))*180/Math.PI;
     if(!offset)peak=Math.max(peak,bank);
     if(bank>15)steep++;
     total++;
    }
    d-=len;
   }
  }
  assert.ok(total>15000&&steep/total<.003,id+' steep across '+steep+' of '+total);
  assert.ok(peak<15,id+' centre bank '+peak);
 }
});

test('the repair straight, quarry road and west beltway meet both shoulders',()=>{
 for(const [id,x,y,width] of [['ironworks',-1000,1950,240],['fossil',500,-1880,265],['suburbs',-1400,1480,250]]){
  const s=arena(id);
  for(let at=x-100;at<=x+100;at+=10){
   const z=offset=>A.terrainAt(s,at,y+offset).z;
   assert.ok(Math.abs(z(width/2)-z(-width/2))<width*.19,id+' edge to edge at '+at);
   assert.ok(Math.abs(A.terrainAt(s,at,y).gy)<.18,id+' at '+at);
  }
 }
});

test('Hillcrest keeps its crossings off the steep face of East Valley',()=>{
 const root={LCRArenas:A,LCRProps:require('../dist/props.js')};
 vm.runInNewContext(source('streets.js'),root);
 const s=arena('suburbs'),flat=H.level(s).s;
 const crossings=root.LCRStreets.markings(flat,s).filter(m=>m.quads.some(q=>q.c==='#c9c8cf'&&q.k===.5));
 assert.ok(crossings.length>10);
 for(const {a,b} of crossings){
  const {gx,gy}=A.terrainAt(s,a,b);
  assert.ok(Math.hypot(gx,gy)<.19,'crossing at '+a+','+b);
 }
});

test('Hood follows a jump through landing, keeps mouse look direct and cuts on a seat change',()=>{
 let pitch;
 const root={LCRArenas:A,Wreck:W,LCRRoad:{begin:q=>{pitch=Math.atan2(q.sp,q.cp);}}};
 root.window=root;
 for(const file of ['streets.js','scene3d.js'])vm.runInNewContext(source(file),root);
 const g=new Proxy({},{get:(_,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const s=arena('drivein'),p=s.cars[0],dt=1/60;
 const draw=more=>{root.LCR3D.draw(g,s,{w:1280,h:720,mode:'playing',dt,hood:true,...more});return pitch;};
 for(const reduce of [false,true]){
  const x=4200,y=-1450,z=A.terrainAt(s,x,y).z;
  Object.assign(p,{x,y,z:z+4,roadZ:z,grade:0,vx:-340,vy:0,a:Math.PI,leap:true,airVz:-250,airPitch:.4});
  draw({rear:true,reduce});
  const air=draw({reduce});
  assert.ok(air>0,'the landing is in view on the way down');
  s.time+=dt;p.z=z;delete p.leap;p.airVz=0;
  const contact=draw({reduce});
  s.time+=dt;p.grade=-.39;
  const before=JSON.stringify(s),landed=draw({reduce});
  assert.ok(Math.max(Math.abs(air-contact),Math.abs(contact-landed))<.035,'no single-frame pitch snap');
  assert.equal(draw({reduce}),landed,'a duplicate frame cannot add pitch');
  assert.ok(Math.abs(draw({reduce,lookX:Math.PI/2,lookY:.1})-.15)<1e-6);
  assert.equal(JSON.stringify(s),before);
  draw({rear:true,reduce});
  assert.ok(Math.abs(draw({reduce})-(.05-Math.atan(p.grade)-(reduce?0:.24)))<1e-6,'instant return to Hood');
 }
});

test('every car can still jump both middle dunes on the Overdrive line',()=>{
 for(let car=0;car<W.GARAGE.length;car++){
  const s=W.create(car,'drivein','explore','full'),p=s.cars[0];
  W.stockArena(s);
  const x=5590,y=-1410,q=A.terrainAt(s,x,y);
  Object.assign(p,{x,y,a:Math.PI,z:q.z,roadZ:q.z,grade:-q.gx});
  const jumps=[];let jump;
  while(p.x>1450&&s.time<24){
   s.events=[];
   W.step(s,{gas:1,boost:p.x<=3700&&p.x>1700},1/60);
   if(p.leap){
    jump??={x:p.x,height:0};
    jump.height=Math.max(jump.height,p.z-p.roadZ);
   }else if(jump){
    jumps.push(jump);jump=null;
   }
  }
  for(const peak of [3200,2300]){
   assert.ok(jumps.some(j=>Math.abs(j.x-peak)<180&&j.height>5),p.spec.name+' missed '+peak);
  }
 }
});
