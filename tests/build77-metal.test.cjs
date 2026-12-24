'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const W=require('../dist/world.js');
function hit(kind='head-on',night=true,speed=260){
 const s=W.create();s.cars.length=2;const [a,b]=s.cars;
 a.type=0;a.spec=W.GARAGE[0];b.type=10;b.spec=W.GARAGE[10];
 Object.assign(a,{x:500,y:450,a:0,vx:speed,vy:0,ram:0,hp:100,maxHp:100});
 if(kind==='head-on')Object.assign(b,{x:530,y:450,a:Math.PI,vx:0,vy:0,ram:0});
 else if(kind==='t-bone')Object.assign(b,{x:500,y:480,a:-Math.PI/2,vx:0,vy:-speed,ram:0});
 else if(kind==='airborne')Object.assign(b,{x:530,y:450,a:Math.PI,vx:0,vy:0,z:32,ram:0});
 if(night)s.night={};
 W.step(s,{},0);
 return {s,a,b};
}
test('Build 77 collision damage is opt-in and leaves legacy match physics untouched',()=>{
 const legacy=hit('head-on',false),newMatch=hit('head-on',true);
 assert.equal(legacy.a.metal,undefined);assert.equal(legacy.s.events.some(e=>e.type==='metalImpact'),false);
 assert.ok(newMatch.a.metal);assert.equal(newMatch.s.events.filter(e=>e.type==='metalImpact').length,1);assert.ok(newMatch.s.events.some(e=>e.type==='metalImpact'&&e.kind==='head-on'));assert.ok(newMatch.b.metal,'one pair event still damages both cars');
 assert.notDeepEqual(newMatch.a.metal,legacy.a.metal);
});
test('impact damage stores independent, bounded and immutable panel state',()=>{
 const {s,a}=hit('head-on');const saved={...a.metal},debris=s.metalDebris.length;
 assert.ok(a.metal.hood>0&&a.metal.glass>0&&a.metal.bumper>0);
 assert.ok(a.metal.hood<=1&&a.metal.glass<=1&&a.metal.door<=1&&a.metal.wheel<=1);
 W.step(s,{},1/60);assert.notEqual(a.metal,saved);assert.equal(saved.impacts,1);
 W.damage(s,a,1000);assert.ok(s.metalDebris.length>0&&debris>0,'parts stay after the car is wrecked');
});
test('T-bones and airborne hits are classified and Detention can shed a wheel',()=>{
 const side=hit('t-bone'),air=hit('airborne');
 assert.ok(side.s.events.some(e=>e.type==='metalImpact'&&e.kind==='t-bone'));
 assert.ok(air.s.events.some(e=>e.type==='metalImpact'&&e.kind==='airborne'&&e.air));
 assert.ok(side.s.events.filter(e=>e.type==='metalImpact').length===1,'one impact event covers both sides of a pair');
 const c=side.s.cars[1];assert.ok(c.type===10);
});
test('severe T-bone rolls only the victim and exports a timed full-recovery transform',()=>{
 const q=hit('t-bone',true,420),victim=q.a,attacker=q.b;
 assert.equal(victim.metal.rollAngle,2*Math.PI);assert.equal(victim.metal.rollDuration,1.25);
 assert.ok(victim.metal.rollRoofAt<victim.metal.rollDuration);
 assert.equal(attacker.metal.rollAngle,undefined,'the car that delivered the hit stays upright');
 const previous=victim.metal;victim.vx=220;q.s.cars[0].x=100;q.s.cars[1].x=700;
 W.step(q.s,{gas:1,steer:1,fire:true},1/60);
 assert.ok(Math.abs(victim.vx)<220,'roll recovery brakes motion and ignores player throttle');
 assert.equal(victim.metal,previous,'the stored roll transform is immutable until a new impact');assert.equal(previous.rollAngle,2*Math.PI);
 victim.hp=0;attacker.hp=0;
 for(let i=0;i<100;i++)W.step(q.s,{},1/60);
 assert.ok(q.s.time>victim.metal.rollUntil,'the roll has a defined short recovery window');
 assert.equal(victim.metal.rollAngle,2*Math.PI,'damage and recorded transform stay stable for replay');
});
test('small contacts shed only light wear and safe spawns avoid metal damage',()=>{
 const mild=hit('head-on',true,140);assert.ok(mild.a.metal.hood<.1);assert.equal(mild.s.events.filter(e=>e.type==='metalImpact').length,0);
 const q=hit('head-on',true,260);for(const c of q.s.cars){c.metal=undefined;c.metalDebris=undefined;c.safeUntil=5;c.cool=100;c.ammo=0;c.weapon=undefined;c.ram=0;}
 q.s.events.length=0;W.step(q.s,{},1/60);
 assert.ok(q.s.events.every(e=>e.type!=='metalImpact'));assert.ok(q.s.cars.every(c=>!c.metal));
});
test('normal driving collision inside an initialized main match records one collision',()=>{
 const s=W.create(0,'mall','classic','full');W.setupMatch(s,6,0,true);s.night={};
 const[a,b]=s.cars;Object.assign(a,{x:500,y:450,a:0,vx:245,vy:0,ram:0});Object.assign(b,{x:530,y:450,a:Math.PI,vx:0,vy:0,ram:0});
 W.step(s,{gas:0,steer:0},1/60);
 const impact=s.events.find(e=>e.type==='metalImpact');assert.ok(impact);assert.equal(impact.kind,'head-on');assert.ok(Number.isFinite(impact.speed));assert.ok(s.cars[0].metal&&s.cars[1].metal);
});
test('wall damage records only a high normal hit and includes its normal speed',()=>{
 const s=W.create(0,'mall','classic','full');W.setupMatch(s,6,0,true);s.night={};
 const c=s.cars[0];Object.assign(c,{x:340,y:200,a:0,vx:500,vy:0,hp:100,maxHp:100,ram:0});
 W.step(s,{gas:0,steer:0},.04);
 const impact=s.events.find(e=>e.type==='metalWall');assert.ok(impact);assert.equal(impact.wall,'wall');
 assert.ok(impact.speed>190&&impact.speed<500,'event reports normal speed rather than the car’s overall speed');assert.ok(c.metal);
 const small=W.create(0,'mall','classic','full');W.setupMatch(small,6,0,true);small.night={};
 const d=small.cars[0];Object.assign(d,{x:340,y:250,a:0,vx:130,vy:0,hp:100,maxHp:100,ram:0});
 W.step(small,{gas:0,steer:0},.04);assert.equal(small.events.some(e=>e.type==='metalWall'&&e.car===d.id),false,'corner scrapes do not flood the event feed');
});
test('a rotated car sheds the wheel at the impact and keeps the already hanging door on its hinge until torn',()=>{
 const vm=require('node:vm'),path=require('node:path');
 const source=fs.readFileSync(path.join(process.env.LCR_DIST||path.resolve(__dirname,'../dist'),'scene3d.js'),'utf8');
 const context={window:{}};
 vm.runInNewContext(source.replace('root.LCR3D={draw};','root.LCR3D={draw,wreckFlight};'),context);
 for(let corner=0;corner<4;corner++){
  const s=W.create(0,'mall','classic','full');W.setupMatch(s,6,2);s.night={};
  const c=s.cars[0],a=.84,front=corner>=2?1:-1,side=corner%2?-1:1;
  Object.assign(c,{x:500,y:450,a,hp:100,maxHp:100,safeUntil:0,metal:{door:.7,doorSide:-side}});
  W.damage(s,c,120,c.x+28*front*Math.cos(a)-13*side*Math.sin(a),c.y+28*front*Math.sin(a)+13*side*Math.cos(a));
  assert.equal(c.doorSide,-side);assert.equal(c.lostWheel,corner);
  const w=s.night.wrecks[0],before=JSON.stringify(w);
  assert.equal(w.lost,corner);
  const flight=context.window.LCR3D.wreckFlight(s,w);
  assert.equal(Math.sign(Math.cos(flight.parts[0].a-a)),front);
  assert.equal(Math.sign(Math.sin(flight.parts[0].a-a)),side);
  s.time=c.backAt;W.step(s,{},1/60);
  assert.ok(s.cars[0].hp>0);assert.equal(s.cars[0].lostWheel,undefined);
  assert.equal(s.cars[0].metal,undefined);assert.equal(JSON.stringify(w),before);
 }
});
