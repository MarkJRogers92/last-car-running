'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,A,setup}=require('./game-harness.cjs');

test('the gentler roads leave room between steep climbs',()=>{
 // Along the road, excluding any sideways bank. Each of these stretches
 // used to spend over a fifth of its length at a grade of 30% or more.
 for(const [id,x,y,dx,dy] of [
  ['drivein',-1600,-1450,5500,0], // middle of the north bypass
  ['ironworks',-3000,-2100,8000,0], // north road
  ['fossil',-3000,-2380,1400,0], // northwest rim
  ['suburbs',200,-1350,0,1815] // down to Gas Row
 ]){
  const s=W.create(0,id,'explore','full'),length=Math.hypot(dx,dy),u=dx/length,v=dy/length;
  let steep=0,n=0;
  for(let d=5;d<length;d+=10){
   const q=A.terrainAt(s,x+u*d,y+v*d);
   if(Math.abs(q.gx*u+q.gy*v)>=.30)steep++;
   n++;
  }
  assert.ok(steep/n<.15,id+' steep for '+steep+' of '+n+' metres');
 }
});

// Tape Deck from rest. Keep the stock pads, bridge ramps and boost supply.
// Record where each Big Air jump began so a different crest cannot replace it.
function drive(id,x,y,end,boostAt){
 const s=W.create(0,id,'explore','full'),c=s.cars[0],dir=Math.sign(end-x);
 W.stockArena(s);
 const q=A.terrainAt(s,x,y);
 Object.assign(c,{x,y,a:dir>0?0:Math.PI,z:q.z,roadZ:q.z,grade:q.gx*dir});
 const jumps=[];let takeoff;
 while((end-c.x)*dir>0&&s.time<40){
  const distance=boostAt===undefined?-1:(c.x-boostAt)*dir;
  s.events=[];
  W.step(s,{gas:1,boost:distance>=0&&distance<2000},1/60);
  if(c.leap&&takeoff===undefined)takeoff=c.x;
  if(s.events.some(e=>e.type==='bigair'))jumps.push(takeoff);
  if(!c.leap)takeoff=undefined;
 }
 assert.ok((c.x-end)*dir>=0&&Math.abs(c.y-y)<5,id+' reached the end of the road');
 return jumps;
}

test('the north bypass keeps its two end jumps and boost brings back the middle jumps',()=>{
 const s=W.create(0,'drivein','explore','full');
 // The middle pair still rises above the valley and blocks a shot across it.
 const z=x=>A.terrainAt(s,x,-1450).z;
 assert.ok(z(2300)>180&&z(3150)>150);
 assert.ok(A.crest(s,2050,-1450,z(2050),2550,-1450,z(2550)));
 const run=x=>drive('drivein',5590,-1450,-4050,x);
 const plain=run();
 assert.equal(plain.length,2);
 assert.ok(plain[0]>4400&&plain[1]<-3500);
 const pair=run(3700);
 assert.ok(pair.some(x=>x>3050&&x<3350)&&pair.some(x=>x>2200&&x<2500));
 assert.ok(run(1100).some(x=>x>450&&x<700));
});

test('the rim, slag heaps and East Valley still launch a fast car',()=>{
 const rim=drive('fossil',2280,-2380,4490);
 assert.equal(rim.length,1);
 assert.ok(rim[0]>2700&&rim[0]<3000);
 const heaps=drive('ironworks',-3000,3000,5000);
 assert.ok(heaps.some(x=>x>-1200&&x<-900)&&heaps.some(x=>x>2550&&x<2900));
 assert.ok(drive('suburbs',4200,465,1290).some(x=>x>2700&&x<3100));
});

test('regrading keeps previous unlocks and restarts only the affected times',()=>{
 const best={car:0,splits:[60,120,180,240,300,360]},ids=['drivein','ironworks','fossil','suburbs','pier'];
 const sprints=Object.fromEntries(ids.map(id=>[id,best]));
 const times=Object.fromEntries(ids.map(id=>[id+'-combatRace-forward',360]));
 const old={ground:95,past:{sprint:['fossil'],gold:['fossil']},sprints,meets:{times,wins:{combatRace:4}}};
 const g=setup({saved:{'lcr-career-v29':JSON.stringify(old)}}),c=g.run('career');
 assert.equal(c.ground,97);
 assert.deepEqual(Object.keys(c.sprints),['pier']);
 assert.deepEqual(Object.keys(c.meets.times),['pier-combatRace-forward']);
 assert.equal(c.meets.wins.combatRace,4);
 for(const list of [c.past.sprint,c.past.gold])assert.deepEqual([...list].sort(),['drivein','fossil','ironworks','suburbs']);
});
