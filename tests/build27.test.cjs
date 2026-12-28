'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../dist/arenas.js'),W=require('../dist/world.js'),slabs=require('./slabs.cjs');
const step=(s,n,cmd)=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};
const hill=(car=0,mode='explore')=>W.create(car,'suburbs',mode,'full');
// Moving a car from its spawn to a shutter must put its wheels on that
// street. A car left at the spawn height can sail over the whole door.
function approach(s,x,y,a,speed){
 const q=A.terrainAt(s,x,y),u=Math.cos(a),v=Math.sin(a);
 Object.assign(s.cars[0],{x,y,a,vx:u*speed,vy:v*speed,z:q.z,roadZ:q.z,grade:q.gx*u+q.gy*v});
}

test('all 19 shutters have a continuous lane and a reachable reward in both directions',()=>{
 let count=0;
 for(const arena of Object.keys(A.layouts)){
  const gates=W.create(0,arena,'explore','full').props.filter(p=>p.feature==='shutter');
  count+=gates.length;
  for(const gate of gates)for(const dir of [-1,1]){
   const s=W.create(0,arena,'explore','full'),car=s.cars[0];
   const g=s.props.find(p=>p.feature==='shutter'&&p.name===gate.name);
   const x=g.x+g.w/2,y=g.y+g.h/2,dx=g.across?0:dir,dy=g.across?dir:0;
   const at=d=>({x:x+dx*d,y:y+dy*d}),run=arena==='suburbs'?440:345;
   const label=g.name+' '+dir;
   assert.ok(A.passable(s,at(-run),at(run),24),label);
   const start=at(-run);
   approach(s,start.x,start.y,Math.atan2(dy,dx),300);
   const progress=()=>dx*(car.x-x)+dy*(car.y-y);
   for(let i=0;i<240&&progress()<run-5;i++)W.step(s,{gas:1},1/60);
   assert.ok(g.broken&&progress()>=run-5,label);
   // Ironworks uses existing pickup stands beside the doors.
   const reward=g.drop||{'SHRED BAY':'rail','MILL BAY':'overdrive','SLAG BAY':'mortar'}[g.name];
   assert.ok(s.events.some(e=>e.type===reward),label);
   W.hitProp(s,g,100,0,0);
   assert.equal(s.events.filter(e=>e.type==='route').length,1,label);
   if(g.drop)assert.equal(s.pickups.filter(p=>p.x===x&&p.y===y&&p.kind===reward&&p.ready===Infinity).length,1,label);
  }
 }
 assert.equal(count,19);
});

test('every car can break the Bus Barn shutter at 50 mph and drive out past the motel',()=>{
 for(let i=0;i<W.GARAGE.length;i++){
  const s=hill(i),c=s.cars[0];
  approach(s,1520,1850,Math.PI,179);
  step(s,1,{gas:1});
  assert.ok(s.props.find(p=>p.name==='CULVERT BAY').broken,c.spec.name);
  step(s,220,{gas:1});
  assert.ok(c.x<900&&c.mortar>0,c.spec.name);
 }
});

test('a slow bump gives one actionable hint and the basic gun opens the lane',()=>{
 const s=hill(),c=s.cars[0],gate=s.props.find(p=>p.name==='CULVERT BAY');
 approach(s,1520,1850,Math.PI,80);
 step(s,30,{gas:1});
 assert.equal(gate.broken,false);
 assert.equal(s.events.filter(e=>e.type==='shutterHint').length,1);
 step(s,180,{fire:true});
 assert.ok(gate.broken);
 step(s,200,{gas:1});
 assert.ok(c.x<900&&c.mortar>0);
});

function ridge(){
 const s=slabs(hill(2,'classic'));s.cars.length=1;
 Object.assign(s.cars[0],{x:1330,y:-1150,z:185,roadZ:185,a:0,vx:0,vy:0});
 return s;
}
test('ridge crates break by gunfire or impact and their loot is collectible on the road',()=>{
 for(const ram of [false,true]){
  const s=ridge(),c=s.cars[0],crate=s.props.find(q=>q.kind==='crate'&&q.baseZ===185);
  if(ram)c.vx=300;
  step(s,90,ram?{gas:1}:{fire:true});
  assert.ok(crate.broken);
  const loot=s.pickups.find(q=>q.x===crate.x+crate.w/2&&q.y===crate.y+crate.h/2);
  assert.equal(loot.z,185);
  if(!ram)step(s,100,{gas:1});
  assert.equal(loot.ready,Infinity);
 }
});
test('mines, decoys and cargo stay on the upper road',()=>{
 for(const cmd of [{mine:true},{special:true}]){
  const s=ridge();step(s,1,cmd);assert.equal(s.mines[0].z,185);
 }
 const s=slabs(W.create(2,'suburbs','classic','full',1));
 Object.assign(s.cars[0],ridge().cars[0]);
 s.time=12;step(s,1,{});
 assert.equal(s.drop.z,185);
 assert.equal(s.drop.z,A.terrainAt(s,s.drop.x,s.drop.y).z);
});
test('lightning hits cars at the three actual plateau heights',()=>{
 for(const h of slabs(hill()).hazards.filter(h=>h.kind==='lightning')){
  const s=ridge(),c=s.cars[0],hp=c.hp;
  Object.assign(c,{x:h.x,y:h.y,z:h.baseZ,roadZ:h.baseZ});
  s.time=h.period-.46-h.phase;
  step(s,1,{});
  assert.ok(h.baseZ>0&&c.hp<hp&&c.empStall>0);
  assert.ok(s.arcs.some(a=>a.z2===h.baseZ+2));
 }
});

test('routing checks the height where the path meets Chapel Ridge',()=>{
 const s=hill(),from={x:-710,y:-1470},to={x:2020,y:-1470};
 assert.ok(A.passable(s,from,{x:1400,y:to.y},24));
 assert.equal(A.passable(s,from,to,24),false);
 assert.equal(A.passable(s,to,from,24),false);
});
