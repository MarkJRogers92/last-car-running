'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W}=require('./game-harness.cjs');
const step=(s,input,n=1)=>{for(let i=0;i<n;i++)W.step(s,input,.04)};
function field(type,size='full',perk=false){
 const s=W.create(type,'mall','classic',size),p=s.cars[0];
 W.setupMatch(s,6,2,true);
 for(const c of s.cars.slice(1))c.hp=0;
 p.x=0;p.y=0;p.a=0;p.vx=180;p.vy=0;p.deck=-1;
 if(perk)s.perks={overclock:1};
 return {s,p};
}
test('new cars append after the stable original IDs and retain the three proposed identities',()=>{
 assert.deepEqual(W.GARAGE.slice(0,8).map(c=>c.name),['Tape Deck','Repo Truck','Free Sample','Switchback','Flatliner','Ironclad','Undertow','Hotwire']);
 assert.deepEqual(W.GARAGE.slice(8).map(c=>[c.name,c.hp,c.max,c.special]),[
  ['Last Fare',114,332,'Rush Hour'],['Tilt',114,352,'Kickback'],['Detention',153,296,'Crossing Guard']
 ]);
 assert.ok(W.GARAGE[0].max>W.GARAGE[8].max&&W.GARAGE[5].hp>W.GARAGE[10].hp);
});
test('Last Fare charges only in a readable pursuit and resets when sight breaks',()=>{
 const {s,p}=field(8),r=s.cars[1];r.hp=r.maxHp;
 Object.assign(p,{x:-2600,y:-2400});Object.assign(r,{x:-2380,y:-2400,vx:100,vy:0,deck:-1});
 for(let i=0;i<30;i++){
  // Hold a steady pursuit speed and gap. Coasting to a stop loses the charge.
  Object.assign(p,{vx:135,vy:0});Object.assign(r,{x:p.x+220,y:p.y,vx:100,vy:0});step(s,{});
 }
 assert.ok(p.fareCharge>.45&&p.fareCharge<.55);
 assert.ok(s.events.some(e=>e.type==='fareCharge'&&e.car===0));
 r.x=1500;step(s,{},30);assert.equal(p.fareCharge,0);
 assert.ok(!s.events.some(e=>e.type==='fareRush'));
});
test('Last Fare Rush Hour fires once, spends the meter, launches the cab and improves with Overclock',()=>{
 for(const oc of [false,true]){
  const {s,p}=field(8,'full',oc),r=s.cars[1];r.hp=r.maxHp;Object.assign(p,{x:-2600,y:-2400});p.fareCharge=1;
  Object.assign(r,{hp:100,maxHp:114,x:-2490,y:-2400,vx:90,vy:0,deck:-1});
  step(s,{special:true,gas:0},1);assert.equal(p.fareCharge,0);assert.ok(p.fareRush>1.2);
  assert.ok(Math.hypot(p.vx,p.vy)>120);assert.ok(r.hp<=(oc?84:83));
  const n=s.events.filter(e=>e.type==='fareRush'&&e.car===0).length;step(s,{special:true},10);
  assert.equal(s.events.filter(e=>e.type==='fareRush'&&e.car===0).length,n);
  assert.ok(p.alt>(oc?3:5));
 }
});
test('Tilt arms a short rebound that redirects a single wall impact without taking damage',()=>{
 const {s,p}=field(9);s.props=[{x:200,y:-70,w:80,h:140,kind:'wall',hp:999,broken:false}];
 Object.assign(p,{x:163,y:0,vx:255,vy:0,hp:94});
 step(s,{special:true,gas:0});assert.ok(p.tiltWindow>1);
 step(s,{gas:0},4);
 assert.equal(p.tiltWindow,0);
 assert.ok(p.vy<0||p.vy>0);assert.ok(Math.hypot(p.vx,p.vy)>120);
 assert.equal(p.hp,94);assert.ok(p.ramBoost>1,'the rebound rams harder for a moment');
 const bounce=s.events.find(e=>e.type==='tiltRebound'&&e.car===0);
 assert.ok(bounce);assert.ok(Math.abs(bounce.nx)+Math.abs(bounce.ny)===1);
 assert.ok(Math.abs(bounce.tangent)===1&&Number.isFinite(bounce.angle));
});
test('a missed Tilt window expires and returns to ordinary wall damage',()=>{
 const {s,p}=field(9);s.props=[{x:200,y:-70,w:80,h:140,kind:'wall',hp:999,broken:false}];
 Object.assign(p,{x:0,y:0,vx:255,vy:0,hp:94});
 step(s,{special:true,gas:0});step(s,{},33);p.x=163;
 const hp=p.hp;step(s,{},4);
 assert.ok(p.tiltWindow===0);assert.ok(p.hp<=hp);assert.ok(!s.events.some(e=>e.type==='tiltRebound'));
});
test('Detention lays one single-use line that slows an opposing car on the same deck',()=>{
 const {s,p}=field(10),r=s.cars[1];
 Object.assign(p,{x:0,y:0,a:0,deck:-1,z:0});
 step(s,{special:true,gas:0});
 assert.equal(s.stopLines.length,1);const line=s.stopLines[0];
 assert.equal(p.stopPaddle>2,true);assert.equal(line.owner,0);assert.equal(line.deck,-1);
 Object.assign(r,{x:-154,y:-110,vx:0,vy:260,deck:-1,z:0,hp:125,maxHp:135});
 step(s,{},1);
 const brake=s.events.find(e=>e.type==='crossingBrake');
 assert.ok(brake);assert.equal(brake.car,0);assert.equal(brake.target,1);
 assert.ok(Math.hypot(r.vx,r.vy)<130);assert.ok(r.hp<125);assert.deepEqual(line.hit,[0,1]);
 step(s,{},5);assert.equal(s.events.filter(e=>e.type==='crossingBrake').length,1);
});
test('Detention lines ignore the owner, drivers on another deck and jumping cars',()=>{
 const {s,p}=field(10);Object.assign(p,{x:0,y:0,a:0,deck:-1});
 step(s,{special:true,gas:0});
 const line=s.stopLines[0],r=s.cars[1];Object.assign(r,{x:-154,y:-110,vx:0,vy:260,z:0});
 r.deck=2;step(s,{},1);assert.deepEqual(line.hit,[0]);
 r.deck=-1;r.flight=1;Object.assign(r,{x:-154,y:-110,vx:0,vy:260});
 step(s,{},1);assert.deepEqual(line.hit,[0]);
});
test('All three specials obey their cooldown and never fire in Night Sprint or Short Fuse',()=>{
 for(const type of [8,9,10]){
  for(const size of ['compact','full']){
   const {s,p}=field(type,size);p.fareCharge=1;p.tiltWindow=0;s.cars[1].hp=s.cars[1].maxHp;s.cars[1].x=-2490;s.cars[1].y=-2400;s.cars[1].vx=90;p.x=-2600;p.y=-2400;
   if(type===8)p.fareCharge=1;
   step(s,{special:true,gas:0});
   const once=s.events.filter(e=>['fareRush','tiltArm','crossingGuard'].includes(e.type)).length;
   assert.equal(once,1,type+' '+size);
   step(s,{special:true},2);assert.equal(s.events.filter(e=>['fareRush','tiltArm','crossingGuard'].includes(e.type)).length,once);
  }
 }
 for(const match of ['explore','sprint','fuse']){
  for(const type of [8,9,10]){
   const s=W.create(type,'mall',match,'full'),p=s.cars[0];W.setupMatch(s,6,0);p.fareCharge=1;
   if(match==='sprint')s.sprint={};
   if(match==='fuse')W.startFuse(s);
   step(s,{special:true,gas:0},2);
   assert.equal(s.events.filter(e=>['fareRush','tiltArm','crossingGuard'].includes(e.type)).length,0);
  }
 }
});
test('respawn clears all charge, rebound and stop-sign state and owner lines',()=>{
 const {s,p}=field(10);p.fareCharge=.7;p.fareRush=1;p.tiltWindow=.5;p.stopPaddle=1;s.stopLines=[{owner:0,life:2}];
 W.damage(s,p,999);step(s,{},70);
 const returned=s.cars[0];assert.ok(returned.hp>0);assert.equal(returned.fareCharge||0,0);assert.equal(returned.fareRush||0,0);
 assert.equal(returned.tiltWindow||0,0);assert.equal(returned.stopPaddle||0,0);assert.equal(s.stopLines.length,0);
});

test('Rush Hour ignores a stationary cab, a driver behind, a cloaked driver and an intervening wall',()=>{
 const {s,p}=field(8),r=s.cars[1];
 Object.assign(p,{x:-2600,y:-2400,vx:0});Object.assign(r,{hp:100,x:-2400,y:-2400,vx:130,vy:0,deck:-1});
 step(s,{});assert.equal(p.fareCharge,0);
 p.vx=185;r.x=-2800;step(s,{});assert.equal(p.fareCharge,0);
 r.x=-2400;r.vx=145;r.cloak=1;step(s,{});assert.equal(p.fareCharge,0);
 r.cloak=0;s.props=[{kind:'wall',x:-2500,y:-2460,w:18,h:120}];step(s,{});assert.equal(p.fareCharge,0);
});
test('a stop line works on a compact map and cannot brake a protected player',()=>{
 for(const shield of [0,1]){
  const s=W.create(0,'mall','classic','compact'),p=s.cars[0];
  s.props=[];Object.assign(p,{x:115,y:450,a:0,vx:260,vy:0,shield});
  s.stopLines=[{owner:1,x1:145,y1:380,x2:145,y2:520,z:0,deck:-1,life:1,hit:[1]}];
  step(s,{});assert.equal(p.stopBrake>0,!shield);
  assert.equal(s.events.some(e=>e.type==='crossingBrake'),!shield);
 }
});
