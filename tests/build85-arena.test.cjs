'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,A,setup}=require('./game-harness.cjs');
global.LCRArenas=A;global.LCRHills=require('../dist/hills.js');global.LCRStreets=require('../dist/streets.js');
const P=require('../dist/props.js');
const guns=list=>list.filter(p=>W.supplies[p.kind].field);
const key=p=>[p.kind,p.x,p.y,p.z||0].join('/');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
test('live grids spread the remaining weapons and keep repair, bridge and gate rewards',()=>{
 const q=setup();q.go();
 for(const [i,{id}] of W.ARENAS.entries()){
  const original=W.create(0,id,'classic','full'),sites=original.pickups;
  q.run('setArena('+i+');start()');
  const s=q.run('state'),pads=s.pickups.filter(p=>p.permanent),placed=new Set(pads.map(key));
  assert.equal(s.mapName,original.mapName);
  assert.ok(guns(pads).length<=guns(sites).length*.69,id);
  assert.ok(guns(pads).length>=guns(sites).length*.5,id);
  assert.deepEqual(new Set(pads.map(p=>p.kind)),new Set(sites.map(p=>p.kind)),id);
  assert.equal(pads.length,placed.size);
  for(const p of sites)if(p.kind==='repair'||p.deck>=0||p.routeReward)assert.ok(placed.has(key(p)),key(p));
  for(const p of guns(pads))for(const [x,y] of original.starts.flat())
   assert.ok(distance({x,y},p)>35,'free shot on the grid at '+key(p));
  const close=pads.filter(p=>pads.some(r=>r!==p&&distance(p,r)<300));
  assert.ok(close.length<=2,id+' too many pads right next to another');
  // Retry rotates the grid, including the five other drivers. A route to a
  // permanent pad should still be useful next time around.
  q.run('result("loss");continueRun()');
  assert.deepEqual(q.run('state').pickups.filter(p=>p.permanent).map(key),pads.map(key),id);
  q.run('returnToGarage()');
 }
});
test('compact chapters keep their entire weapon selection and leave lesson and race rules in charge',()=>{
 for(const chapter of ['last-admission','dead-air','lost-property','meltdown','boss']){
  const id={'last-admission':'fossil','dead-air':'drivein','lost-property':'mall',meltdown:'ironworks',boss:'suburbs'}[chapter];
  const s=W.create(0,id,chapter,'compact'),repairs=s.pickups.filter(p=>p.kind==='repair'),before=guns(s.pickups).length;
  W.stockArena(s);
  assert.deepEqual(guns(s.pickups).map(p=>p.kind).sort(),['scatter','seeker','weapon','weapon'],id);
  assert.ok(guns(s.pickups).length<before,id);
  assert.deepEqual(s.pickups.filter(p=>p.kind==='repair'),repairs);
 }
 const s=W.create(),classic=s.pickups.slice();W.stockArena(s);assert.deepEqual(s.pickups,classic);
 const q=setup();q.go();q.run('prefs.mutators.bumper=true;start()');
 assert.equal(guns(q.run('state.pickups')).length,0);
 q.run('returnToGarage();startSprint()');
 const speed=p=>p.kind==='boost'||p.kind==='overdrive';
 assert.deepEqual(q.run('state').pickups.map(key),W.create(0,'mall','explore','full').pickups.filter(speed).map(key));
 q.run('returnToGarage();startLesson()');assert.ok(q.run('lesson&&state.explore'));
});
test('construction leaves room to slide beyond a curb and gaps between small ground details',()=>{
 for(const {id} of W.ARENAS){
  const s=W.create(0,id,'classic','full'),furniture=P.layout(s),cover=P.cover(s);
  assert.ok(furniture.length<1000&&furniture.length>500,id);
  // Only the pier has street furniture on a narrow raised boardwalk.
  const close=furniture.filter(p=>P.roadGap(s,p.x,p.y)<p.r+24-.001);
  assert.ok(close.length<=(id==='pier'?4:0),id);
  for(let i=0;i<cover.length;i++)for(let j=i+1;j<cover.length;j++){
   if(cover[j].x-cover[i].x>=80)break;
   assert.ok(distance(cover[i],cover[j])>=80,id+' ground clump');
  }
 }
});
