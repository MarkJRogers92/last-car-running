'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../dist/world.js');
const venues=[['mall','lost-property'],['fossil','last-admission'],['drivein','dead-air']];
function empty(){
 const s=W.create(0,...venues[0]);s.cars.length=1;s.props=[];s.pickups=[];s.pads=[];
 Object.assign(s.cars[0],{x:220,y:400,a:0});
 return s;
}
function tick(s,n=1,q={}){while(n--)W.step(s,q,1/60);}
test('every permanent supply in every circuit arena is accessible by car and clear of a launch lip',()=>{
 for(const venue of venues){
  const s=W.create(0,...venue);
  assert.deepEqual([...new Set(s.pickups.map(p=>p.kind))].sort(),['repair','scatter','seeker','weapon']);
  for(const item of s.pickups){
   const dist=p=>Math.hypot(Math.max(0,p.x-item.x,item.x-p.x-p.w),Math.max(0,p.y-item.y,item.y-p.y-p.h));
   assert.ok(s.props.every(p=>dist(p)>22),venue[0]+' '+item.kind);
   assert.ok(s.pads.every(p=>Math.hypot(p.x-item.x,p.y-item.y)>65));
   assert.ok(s.pickups.every(p=>p===item||Math.hypot(p.x-item.x,p.y-item.y)>70));
   const t=W.create(0,...venue),c=t.cars[0];t.cars.length=1;
   Object.assign(c,{x:item.x,y:item.y,hp:20});tick(t);
   assert.ok(t.events.some(e=>e.type===item.kind&&e.car===0));
  }
 }
});
test('cycling and automatic fallback preserve every round, including a banked Breaker',()=>{
 const s=empty(),p=s.cars[0];
 for(const k of ['weapon','seeker','scatter'])W.pickup(p,k);
 assert.equal(W.equipped(p),'scatter');
 assert.equal(W.cycle(p),'standard');
 assert.equal(W.cycle(p),'weapon');
 assert.equal(W.cycle(p),'seeker');
 p.breaker=true;tick(s,1,{fire:true});assert.equal(s.shots[0].breaker,true);
 assert.deepEqual([p.ammo,p.seeker,p.scatter],[5,3,4]);
 for(let i=0;i<3;i++){tick(s,40);tick(s,1,{fire:true});}
 assert.deepEqual([p.ammo,p.seeker,p.scatter],[5,0,4]);
 assert.equal(W.equipped(p),'weapon');
 assert.equal(W.cycle(p),'scatter');
 assert.equal(W.cycle(p),'standard');
});
test('a Seeker needs forward sight, turns toward its original rival and never switches after launch',()=>{
 const s=W.create(0,...venues[0]),[p,b,c]=s.cars;
 s.props=[{x:447,y:348,w:54,h:172,kind:'wall'}];s.pickups=[];s.cars.length=3;
 Object.assign(p,{x:280,y:400,a:0});Object.assign(b,{x:625,y:487});Object.assign(c,{x:100,y:400});
 W.pickup(p,'seeker');assert.equal(W.lockOn(s,p),null);
 s.props=[];assert.equal(W.lockOn(s,p),b);tick(s,1,{fire:true});
 const rocket=s.shots.find(q=>q.owner===0);
 assert.equal(rocket.lock,b.id);assert.ok(rocket.vy>0);
 b.hp=0;Object.assign(c,{x:540,y:396});tick(s);
 assert.equal(rocket.lock,undefined);assert.equal(W.lockOn(s,p),c);
});
test('a Scatter pack spends one unit per five-way burst and expires before long range',()=>{
 const s=empty(),p=s.cars[0];W.pickup(p,'scatter');tick(s,1,{fire:true});
 assert.equal(s.shots.length,5);assert.equal(p.scatter,3);
 assert.equal(new Set(s.shots.map(q=>q.vy)).size,5);
 assert.ok(s.shots.every(q=>q.kind==='scatter'&&q.bounces===0));
 tick(s,25);assert.equal(s.shots.length,0);
});
test('a full magazine or a high jump leaves the pad available and health refills more slowly than ammunition',()=>{
 const s=empty(),c=s.cars[0],item={kind:'seeker',x:c.x,y:c.y,permanent:true,ready:0};
 s.pickups.push(item);
 W.pickup(c,'seeker');W.pickup(c,'seeker');tick(s);assert.equal(item.ready,0);
 c.seeker=0;c.flight=.4;c.z=63;tick(s);assert.equal(item.ready,0);
 tick(s,25);assert.equal(c.seeker,3);assert.ok(item.ready>s.time);
 assert.ok(W.supplies.repair.refill>W.supplies.seeker.refill);
 c.seeker=0;tick(s,810);assert.equal(c.seeker,0);
 tick(s,35);assert.equal(c.seeker,3);
});
test('a rack is local to one bout and classic controls keep their original ammo rules',()=>{
 const s=empty();W.pickup(s.cars[0],'scatter');
 assert.equal(W.equipped(W.create(0,...venues[1]).cars[0]),'standard');
 const c=W.create(2).cars[0];W.pickup(c,'weapon');assert.equal(W.cycle(c),'weapon');
 assert.equal(c.ammo,5);assert.equal(c.seeker,undefined);
});
test('Seeker cannot acquire through a crate, including near the start of a shot',()=>{
 const s=empty(),p=s.cars[0],target=W.create().cars[1];
 Object.assign(target,{x:500,y:400,cool:5});s.cars.push(target);
 const crate={x:350,y:382,w:36,h:36,kind:'crate',hp:14};s.props.push(crate);
 W.pickup(p,'seeker');assert.equal(W.lockOn(s,p),null);
 crate.x=242;assert.equal(W.lockOn(s,p),null);
 crate.broken=true;assert.equal(W.lockOn(s,p),target);
});
test('Scatter targeting follows all five pellets and respects a blocking wall',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const scripts=vm.createContext({window:{Wreck:W}});
 const src=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');
 vm.runInContext(src.replace('root.LCR3D={draw};','root.LCR3D={draw,linedUp};'),scripts);
 const s=empty(),p=s.cars[0],target=W.create().cars[1];
 Object.assign(target,{x:400,y:440,cool:5});s.cars.push(target);
 const line=()=>scripts.window.LCR3D.linedUp(s);
 assert.equal(line(),null);W.pickup(p,'scatter');assert.equal(line(),target);
 s.props.push({x:312,y:390,w:18,h:110,kind:'wall'});assert.equal(line(),null);
 s.props=[];tick(s,1,{fire:true});tick(s,16);
 assert.ok(target.hp<target.maxHp);
});

test('classic and circuit recharge displays use the exact duration of the supply on the ground',()=>{
 for(const s of [W.create(),W.create(0,'mall','lost-property')]){
  s.cars.length=1;
  for(const item of s.pickups){
   const p=s.cars[0];
   Object.assign(p,{x:item.x,y:item.y,hp:30,ammo:0,scatter:0,seeker:0});
   tick(s);
   const reload=W.refillTime(s,item.kind);
   assert.equal(reload,s.chapter?W.supplies[item.kind].refill:19);
   assert.ok(Math.abs(item.ready-s.time-reload)<1e-6);
  }
 }
});
