'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../dist/arenas.js'),W=require('../dist/world.js');
const tick=(s,n,cmd={})=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};
const solo=id=>W.create(0,id,'explore','full');
const rewards={
 fossil:{'NORTH BARN':'rail',MIDWAY:'overdrive'},
 drivein:{'TIRE SHOP':'rail','BACK LOT':'overdrive'},
 mall:{'B EXIT':'rail',RECORDS:'overdrive','NIGHT SHIFT':'mortar'}
};
for(const [id,doors] of Object.entries(rewards)){
 test(id+' • every side gate has two clear run-ups and releases its reward just once',()=>{
  for(const [name,drop] of Object.entries(doors))for(const dir of [-1,1]){
   const s=solo(id),p=s.cars[0],g=s.props.find(q=>q.name===name&&q.feature==='shutter');
   const x=g.x+g.w/2,y=g.y+g.h/2,dx=g.across?0:dir,dy=g.across?dir:0;
   const at=d=>({x:x+dx*d,y:y+dy*d});
   assert.ok(A.passable(s,at(-345),at(345),24),name);
   Object.assign(p,at(-345),{vx:dx*319,vy:dy*319,a:Math.atan2(dy,dx)});
   tick(s,151,{gas:1});
   assert.ok(g.broken&&dx*(p.x-x)+dy*(p.y-y)>340,name+' '+dir);
   assert.ok(s.events.some(e=>e.type===drop),name+' reward');
   W.hitProp(s,g,100,0,0);
   assert.equal(s.events.filter(e=>e.type==='route').length,1);
   const items=s.pickups.filter(q=>q.x===x&&q.y===y);
   assert.equal(items.length,1);
   assert.equal(items[0].ready,Infinity);
   assert.equal(items[0].permanent,false);
  }
 });
 test(id+' • route can be pinned from all three starts, and leaves Compact unchanged',()=>{
  for(let i=0;i<3;i++){
   const s=W.create(1,id,'classic','full',i),dest=s.attraction;
   assert.ok(dest.title&&dest.tip&&dest.color);
   assert.equal(A.path(s,s.cars[0],dest).at(-1),dest);
  }
  assert.equal(W.create(0,id).attraction,undefined);
 });
}
test('Bone Run clears fire and restores boost with a per-car cooldown',()=>{
 const s=W.create(0,'fossil','classic','full'),p=s.cars[0],q=s.attraction;
 Object.assign(p,{x:q.x,y:q.y,boost:6,burning:2});
 tick(s,1);
 assert.equal(p.burning,0);assert.equal(p.boost,100);
 p.boost=18;p.burning=1;
 tick(s,2);
 assert.equal(p.burning,0);assert.ok(p.boost<20);
 assert.equal(s.events.filter(e=>e.type==='spray').length,1);
});
test('Invasion launches fast cars in either direction, grants one Breaker and leaves slow traffic on the ground',()=>{
 for(const dir of [-1,1]){
  const s=solo('drivein'),p=s.cars[0],q=s.attraction;
  const land=()=>A.terrainAt(s,p.x,p.y).z,z=A.terrainAt(s,q.x,q.y).z;
  Object.assign(p,{x:q.x,y:q.y,z,roadZ:z,a:dir<0?Math.PI:0,vx:dir*80});
  tick(s,1);assert.equal(p.flight,0);
  p.vx=dir*258;tick(s,1);
  assert.ok(p.flight>0);
  tick(s,25);assert.ok(p.z-land()>53);
  tick(s,30);assert.ok(p.breaker&&!p.flight&&Math.abs(p.z-land())<.01);
  assert.ok((p.x-q.x)*dir>305);
  assert.equal(s.events.filter(e=>e.type==='beam').length,1);
 }
});
test('only trailing the tram in its direction earns a Breaker and boost',()=>{
 for(const dir of [-1,1])for(const follow of [true,false]){
  const s=solo('mall'),p=s.cars[0],h=s.hazards.find(q=>q.kind==='tram');
  h.dir=dir;
  Object.assign(p,{x:h.cx-210*dir,y:h.y+(follow?0:66),vx:dir*215,a:dir>0?0:Math.PI,boost:0});
  tick(s,16,{gas:1});assert.ok(!p.breaker);
  tick(s,16,{gas:1});assert.equal(p.breaker,follow);
  assert.equal(p.boost>=30,follow);
  tick(s,4,{fire:true,gas:1});assert.ok(!p.breaker);
  assert.equal(s.events.filter(e=>e.type==='draft').length,Number(follow));
 }
});
test('Tram Line pin follows the draft through turnarounds and stays on during a close pass',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),context={Wreck:W,LCRArenas:A};
 vm.runInNewContext(fs.readFileSync(require.resolve('../dist/atlas.js'),'utf8'),context);
 const s=solo('mall'),p=s.cars[0],h=s.hazards.find(q=>q.kind==='tram'),atlas=context.LCRAtlas;
 const q=atlas.attraction(s);
 for(const dir of [1,-1]){
  h.cx=dir===1?h.x2-20:h.x1+20;
  tick(s,12);
  assert.equal(h.dir,-dir);
  assert.equal(q.y,h.y);
  const gap=(h.cx-q.x)*h.dir;
  assert.ok(gap>=79&&gap<=315);
  Object.assign(p,{x:q.x,y:q.y});
  assert.equal(atlas.navigate(s).target,q);
 }
});
