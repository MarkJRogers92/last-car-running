'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../dist/world.js'),A=require('../dist/arenas.js');
const game=(arena='mall',r=0)=>W.create(0,arena,'classic','full',r);
const step=s=>W.step(s,{},1/60);
function arrive(c,p){
 Object.assign(c,{x:p.x,y:p.y,vx:0,vy:0,deck:p.deck??-1,z:p.z||0,roadZ:p.z||0,flight:0});
}
test('all starting grids offer reachable, telegraphed cargo away from fixed items and walls',()=>{
 for(const id of Object.keys(A.layouts))for(let i=0;i<3;i++){
  const s=game(id,i);s.time=11.99;step(s);
  const q=s.drop;
  assert.ok(q&&s.events.some(e=>e.type==='airdrop'));
  assert.equal(q.kind,['rail','overdrive','mortar'][i]);
  assert.ok(A.path(s,s.cars[0],q).length);
  assert.ok(s.props.every(p=>A.boxDistance(q.x,q.y,p)>70));
  assert.ok(s.pickups.every(p=>p===q||Math.hypot(p.x-q.x,p.y-q.y)>100));
  assert.ok(s.cars.every(c=>!c.detour?.cargo));
  s.time=q.ready-2;step(s);
  assert.ok(s.cars.some(c=>c.detour===q),id+' '+i);
 }
});
test('one drop, one winner, with boost restored only on landing',()=>{
 const s=game(),p=s.cars[0];s.time=12;step(s);const q=s.drop;
 arrive(p,q);p.boost=20;s.time=q.ready-.1;step(s);
 assert.equal(p.rail,0);assert.ok(p.boost<30);
 s.time=q.ready;step(s);
 assert.equal(p.rail,2);assert.equal(p.boost,100);assert.equal(s.drop,null);
 assert.equal(q.ready,Infinity);assert.equal(s.events.filter(e=>e.type==='claimed').length,1);
 s.time+=1;step(s);assert.ok(!s.pickups.includes(q));assert.equal(p.rail,2);
});
test('contested drops can be won by a rival, expire unclaimed and rotate to a new site',()=>{
 const s=game();s.time=12;step(s);
 const a=s.drop;arrive(s.cars[1],a);s.time=a.ready;step(s);
 assert.ok(s.events.some(e=>e.type==='claimed'&&e.car===1));
 s.time=s.nextDrop;step(s);const b=s.drop;
 assert.ok(b&&b.kind!==a.kind&&Math.hypot(a.x-b.x,a.y-b.y)>300);
 s.time=b.expires;step(s);assert.equal(s.drop,null);assert.ok(!s.pickups.includes(b));
});
test('wrecks give limited armor and remaining ammo once, with a delay and no duplicate rewards',()=>{
 const s=game(),[p,c]=s.cars;c.rail=3;c.equipped='rail';
 W.damage(s,c,200);W.damage(s,c,200);
 const loot=s.pickups.filter(p=>p.salvage);
 assert.deepEqual(loot.map(p=>[p.kind,p.amount]),[['repair',18],['rail',2]]);
 p.hp=25;arrive(p,loot[0]);step(s);assert.equal(p.hp,25);
 s.time=1;step(s);assert.equal(p.hp,43);
 arrive(p,loot[1]);step(s);assert.equal(p.rail,2);assert.equal(W.equipped(p),'rail');
 s.time=26;step(s);assert.ok(!s.pickups.some(p=>p.salvage));
});
test('wreckage on the bridge cannot be collected by traffic underneath',()=>{
 const s=game(),b=s.bridges[0],c=s.cars[1],p=s.cars[0];
 arrive(c,{x:b.x,y:b.y,deck:0,z:b.rise});W.damage(s,c,500);
 const loot=s.pickups.find(q=>q.salvage);p.hp=30;
 assert.equal(loot.deck,0);assert.equal(loot.z,b.rise);
 arrive(p,{x:loot.x,y:loot.y});s.time=1;step(s);assert.equal(p.hp,30);
 arrive(p,loot);step(s);assert.equal(p.hp,48);
});
test('a damaged rival routes to a repair beyond the old local search and abandons it when taken',()=>{
 const s=game(),c=s.cars[1];s.cars.length=2;
 const q={kind:'repair',x:c.x-800,y:c.y,ready:0,permanent:true};
 s.pickups=[q];c.hp=22;step(s);assert.equal(c.detour,q);
 q.ready=30;s.time=1;step(s);assert.ok(!c.detour);
});
test('compact fights and Explore do not get battle deliveries or wreck salvage',()=>{
 for(const s of [W.create(),W.create(0,'fossil','explore','full')]){
  s.time=13;step(s);if(s.cars[1])W.damage(s,s.cars[1],300);
  assert.ok(!s.drop&&!s.pickups.some(p=>p.cargo||p.salvage));
 }
});
test('quick selection respects empty slots, standard fallback and ammunition',()=>{
 const c=game().cars[0];W.pickup(c,'rail');
 assert.ok(!W.selectWeapon(c,'bogus'));assert.ok(!W.selectWeapon(c,'scatter'));
 assert.ok(W.selectWeapon(c,'standard'));assert.equal(W.equipped(c),'standard');
 assert.ok(W.selectWeapon(c,'rail'));assert.equal(c.rail,2);
});
test('a crossing rival leads an approaching driver and resumes pursuit after the driver turns away',()=>{
 const s=game(),[p,c]=s.cars;
 s.cars.length=2;s.props=[];s.pickups=[];s.hazards=[];
 Object.assign(p,{x:200,y:365,vx:210,vy:-100,a:Math.atan2(-100,210)});
 Object.assign(c,{x:500,y:465,vx:0,vy:0,a:Math.PI,alt:8,cool:0,boost:0});
 // Move across the line to the driver so the lead point differs from the nose.
 c.a=Math.atan2(-145,-205);
 step(s);assert.ok(Math.hypot(c.vx,c.vy)<1);assert.ok(s.shots.some(q=>q.owner===c.id));
 Object.assign(p,{vx:-220,vy:0,a:Math.PI});step(s);
 assert.ok(Math.hypot(c.vx,c.vy)>1);
});
test('a ram opens a barricade, with one smash event and no phantom shutter reward',()=>{
 const s=game(),p=s.cars[0],barrier=s.props.find(q=>q.visual==='barrier');
 s.cars.length=1;
 Object.assign(p,{x:barrier.x+barrier.w/2,y:barrier.y-22,a:Math.PI/2,vx:0,vy:355});
 step(s);assert.ok(barrier.broken);
 for(let i=0;i<10;i++)step(s);
 assert.equal(s.events.filter(q=>q.type==='smash').length,1);
 assert.ok(!s.events.some(q=>q.type==='route'||q.type==='supply'));
});
