'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const Race=require('../dist/race.js'),Sprint=require('../dist/sprint.js'),W=require('../dist/world.js'),A=require('../dist/arenas.js');
test('all four grid slots fit on the road and inside the fence in either direction',()=>{
 for(const id of Object.keys(Sprint.courses))for(const reverse of [false,true]){
  const s=W.create(0,id,'classic','full'),r=Race.start(s,id,{reverse}),b=s.bounds;
  for(const c of s.cars){
   const label=id+' '+reverse+' '+c.id,p=s.cars[0];
   assert.ok(c.x>=b.left+24&&c.x<=b.right-24&&c.y>=b.top+24&&c.y<=b.bottom-24,label);
   assert.ok(Math.hypot(c.x-p.x,c.y-p.y)<245,label);
   assert.ok(A.passable(s,p,c,22),label);
   assert.ok(s.cars.every(q=>c===q||Math.hypot(c.x-q.x,c.y-q.y)>44),label);
   assert.ok(s.props.every(q=>q.broken||A.boxDistance(c.x,c.y,q)>=24),label);
   assert.ok(!Race.hitGate(c,r.gates[0]),label);
  }
 }
});
test('race courses preserve the six sprint checkpoints in either direction',()=>{
 for(const id of Object.keys(Sprint.courses))for(const reverse of [false,true]){
  const s=W.create(0,id,'classic','full');s.cars=s.cars.slice(0,2);
  const playerStart={x:s.cars[0].x,y:s.cars[0].y},run=Race.start(s,id,{reverse});
  assert.equal(run.gates.length,6);assert.equal(run.progress.length,2);assert.equal(run.gate,run.gates[0]);
  assert.deepEqual(run.gates.map(g=>g.checkpoint),[1,2,3,4,5,6]);
  assert.equal(run.reverse,reverse);assert.equal(run.winner,null);assert.equal(run.rank,1);
  if(!reverse)assert.deepEqual({x:s.cars[0].x,y:s.cars[0].y},playerStart);
 }
});
test('gates demand the correct deck and ordered passage, then refill boost',()=>{
 const s=W.create(0,'ironworks','classic','full'),r=Race.start(s,'ironworks'),p=s.cars[0],g=r.gate;
 Object.assign(p,{x:g.x,y:g.y,deck:0,boost:8});Race.tick(s,1/60);assert.equal(r.progress[0],0);
 p.deck=g.deck;Race.tick(s,1/60);assert.equal(r.progress[0],1);assert.equal(p.boost,66);
});
test('the first gate ends the truce, and wreck recovery rewards attackers once per knockout',()=>{
 const s=W.create(0,'mall','classic','full');s.cars=s.cars.slice(0,2);
 const r=Race.start(s,'mall'),victim=s.cars[1],attacker=s.cars[0];
 assert.equal(Race.weaponsOpen(s),false);
 Object.assign(s.cars[1],{x:r.gates[0].x,y:r.gates[0].y,deck:r.gates[0].deck});
 Race.tick(s,1/60);assert.equal(Race.weaponsOpen(s),true);
 attacker.boost=40;victim.hp=0;victim.burning=4;victim.frozen=3;victim.stuck=1;
 assert.equal(Race.wreck(s,victim,0),true);assert.equal(attacker.boost,64);
 assert.equal(Race.wreck(s,victim,0),false);assert.equal(attacker.boost,64);
 for(let i=0;i<100;i++)Race.tick(s,1/60);
 assert.ok(victim.hp>0);assert.ok(victim.safeUntil>s.time);assert.equal(victim.burning,0);
 assert.equal(victim.frozen,0);assert.equal(victim.stuck,0);
 assert.equal(victim.safeUntil,s.time+0.9);
 assert.equal(victim.empStall,0);
 victim.hp=0;assert.equal(Race.wreck(s,victim,0),true,'a later knockout can respawn again');
 const count=r.respawns[1];Race.tick(s,1/60);assert.equal(r.respawns[1],count,'tick registers each knockout once');
});
test('race bot drives and finishes every six-gate route alone in either direction for all cars',()=>{
 let finished=0;
 for(let carChoice=0;carChoice<W.GARAGE.length;carChoice++)
 for(const id of Object.keys(Sprint.courses))for(const reverse of [false,true]){
  const s=W.create(carChoice,id,'classic','full');s.cars=s.cars.slice(0,2);
  const r=Race.start(s,id,{reverse});s.cars=s.cars.slice(0,1);
  for(let frame=0;frame<r.limit*60;frame++){
   W.step(s,Race.ai(s,s.cars[0]),1/60);
   if(r.progress[0]===6)break;
  }
  assert.equal(r.progress[0],6,`car ${carChoice}, ${id} ${reverse?'reverse':'forward'} stalled at gate ${r.progress[0]+1}`);
  assert.equal(r.splits[0].length,6);
  assert.ok(r.splits[0].at(-1)<r.limit*60,`car ${carChoice}, ${id} ${reverse?'reverse':'forward'} exceeded its limit`);
  finished++;
 }
 assert.equal(finished,W.GARAGE.length*14);
});
test('integrated W.step drives all four racers and ends on the first finish',()=>{
 const RaceWorld=W;
 for(const id of Object.keys(Sprint.courses))for(const reverse of [false,true]){
  const s=RaceWorld.create(0,id,'classic','full'),r=Race.start(s,id,{reverse});
  for(let frame=0;frame<r.limit*60&&!r.done;frame++)RaceWorld.step(s,Race.ai(s,s.cars[0]),1/60);
  assert.equal(r.done,true,`${id} ${reverse?'reverse':'forward'} did not end`);
  assert.notEqual(r.winner,null,`${id} ${reverse?'reverse':'forward'} had no finisher`);
  assert.equal(r.splits[r.winner].length,6,`${id} ${reverse?'reverse':'forward'} winner missed a gate`);
  assert.equal(r.ticks,r.splits[r.winner][5],`${id} ${reverse?'reverse':'forward'} continued after the finish`);
  // Someone wrecked just before the finish is still waiting to rejoin.
  assert.ok(s.cars.every(car=>car.hp>0||car.raceBackAt>r.matchTime),`${id} ${reverse?'reverse':'forward'} lost an active racer`);
 }
});
