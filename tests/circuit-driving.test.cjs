'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),W=require('../dist/world');
const board=(i=0)=>W.create(i,'mall','lost-property');
const tick=(s,q={},n=1)=>{for(let i=0;i<n;i++)W.step(s,q,1/60)};
test('a rival can route around a mall pier when its target hugs the other corner',()=>{
 const s=board(),[p,r]=s.cars;
 s.cars.length=2;s.props[2].broken=true;
 Object.assign(p,{x:341.5,y:380});
 Object.assign(r,{x:430,y:300,a:2.4});
 tick(s,{},60*9);
 assert.ok(p.hp<p.maxHp,'pursuit never reached the other side');
});
test('a grazing collision slides along the wall without reversing both axes',()=>{
 const s=board(),p=s.cars[0];
 s.cars.length=1;Object.assign(p,{x:340,y:240,vx:65,vy:265,a:1.33});
 tick(s,{gas:1},6);
 assert.ok(p.x<=341&&p.y>260&&p.vy>160);assert.equal(p.hp,p.maxHp);
});
test('drivers commit to a pass instead of switching targets at every tie',()=>{
 const s=board(),[p,r,other]=s.cars;
 s.props=[];s.pickups=[];s.cars.length=3;
 Object.assign(p,{x:930,y:465});Object.assign(r,{x:600,y:465,a:0});Object.assign(other,{x:940,y:465});
 tick(s);assert.equal(r.pursuit.id,0);
 other.x=880;tick(s);assert.equal(r.pursuit.id,0);
 p.hp=0;tick(s);assert.equal(r.pursuit.id,other.id);
});
test('after a close head-on pass the rival separates and can line up the next pass',()=>{
 const s=board(),[p,r]=s.cars;
 s.cars.length=2;s.props=[];s.pickups=[];
 Object.assign(p,{x:660,y:500,a:0});Object.assign(r,{x:699,y:500,a:Math.PI,alt:6});
 let far=0;
 for(let i=0;i<150;i++){
  tick(s);
  far=Math.max(far,Math.hypot(p.x-r.x,p.y-r.y));
 }
 assert.ok(far>140,'cars remained locked nose to nose');
});
const circuit=[['fossil','last-admission'],['drivein','dead-air'],['mall','lost-property']];
function solo(index=1,car=0){
 const s=W.create(car,...circuit[index]);s.cars.length=1;
 return s;
}
test('classic matches retain their original road and weapons',()=>{
 for(const arena of ['mall','fossil']){
  const s=W.create(0,arena);s.cars.length=1;
  assert.equal(s.pads,undefined);
  tick(s,{gas:1,steer:1,drift:true},90);
  assert.equal(s.cars[0].breaker,undefined);
 }
});
test('all six launch lanes have clear landings for every car at speed',()=>{
 for(const i of [0,1,2])for(const car of [0,1,2,3])for(const index of [0,1])for(const boost of [true,false]){
  const s=solo(i,car),p=s.cars[0],pad=s.pads[index],dir=pad.dir;
  Object.assign(p,{x:pad.x-dir*45,y:pad.y,vx:dir*(boost?p.spec.max*1.45:240),a:dir<0?Math.PI:0});
  tick(s,{gas:1,boost},20);
  assert.ok(p.z>24);assert.ok(!p.breaker);
  tick(s,{gas:1,boost},47);assert.equal(p.z,0);assert.ok(p.breaker);
  assert.equal(s.events.filter(e=>e.type==='land').length,1);
  assert.equal(s.props.filter(prop=>prop.broken).length,0);
  assert.equal(p.hp,p.maxHp);
 }
});
test('rolling across a pad slowly, backwards or in the wrong direction does not launch',()=>{
 for(const v of [60,-220,220]){
  const s=solo(),p=s.cars[0],pad=s.pads[0];
  Object.assign(p,{x:pad.x-2*Math.sign(v),y:pad.y,vx:v,a:v===60?0:Math.PI});
  tick(s,{},6);assert.equal(p.z,0);assert.ok(!p.breaker);
 }
});
test('an airborne car clears a decoy and ground fire but still hits a wall',()=>{
 const s=solo(),p=s.cars[0],pad=s.pads[0];
 Object.assign(p,{x:pad.x-5,y:pad.y,vx:320});
 tick(s,{gas:1},18);assert.ok(p.z>40);
 s.mines=[{owner:1,x:p.x+8,y:p.y,life:3}];
 s.shots=[{owner:1,x:p.x+9,y:p.y,vx:-350,vy:0,life:1}];
 const wall={x:p.x+50,y:p.y-90,w:50,h:180,kind:'wall'};
 s.props=[wall];tick(s,{gas:1},4);
 assert.equal(p.hp,p.maxHp);assert.equal(s.mines.length,1);
 tick(s,{gas:1},8);assert.ok(p.x<=wall.x-19);assert.ok(p.hp<p.maxHp);
});
test('fast sustained drifts earn a single Breaker, wheelspin and straight travel do not',()=>{
 for(const [vx,steer,ready] of [[0,1,false],[300,0,false],[300,1,true]]){
  const s=solo(),p=s.cars[0];s.props=[];s.pickups=[];Object.assign(p,{x:500,y:300,vx});
  tick(s,{gas:vx?1:0,drift:true,steer},40);
  assert.equal(p.breaker,ready);
  if(ready){tick(s,{fire:true});assert.ok(s.shots[0].breaker);assert.ok(!p.breaker);}
 }
});
test('a Breaker punches through destructible cover, never a solid wall or two cars',()=>{
 for(const kind of ['gate','wall']){
  const s=board(),p=s.cars[0];s.cars.length=3;s.pickups=[];
  Object.assign(p,{x:360,y:450,breaker:true,ammo:3});
  s.props=[{x:450,y:415,w:28,h:80,kind,hp:32}];
  for(const c of s.cars.slice(1))Object.assign(c,{x:470+c.id*86,y:450,a:Math.PI,cool:4,alt:5});
  tick(s,{fire:true});tick(s,{},17);
  assert.equal(p.ammo,3);assert.ok(!p.breaker);
  assert.equal(!!s.props[0].broken,kind==='gate');
  assert.equal(s.cars[1].maxHp-s.cars[1].hp,kind==='gate'?20:0);
  assert.equal(s.cars[2].hp,s.cars[2].maxHp);
 }
});

test('launch rails accept diagonal entries near both edges and keep a clear landing while the driver turns',()=>{
 for(const i of [0,1,2])for(const car of [0,1,2,3])for(const index of [0,1])for(const turn of [-1,1])for(const offset of [-36,36]){
  const s=solo(i,car),p=s.cars[0],pad=s.pads[index],dir=pad.dir;
  const a=(dir<0?Math.PI:0)+turn*.75,v=p.spec.max*1.42;
  Object.assign(p,{x:pad.x-dir,y:pad.y+offset,vx:v*Math.cos(a),vy:v*Math.sin(a),a});
  tick(s,{gas:1,boost:true});
  assert.ok(p.flight>0);
  tick(s,{gas:1,steer:-turn},52);
  assert.ok(Math.abs(p.y-pad.y)<=42&&dir*(p.x-pad.x)>300);
  assert.ok(Math.abs(p.a-a)>.4);
  assert.equal(p.hp,p.maxHp);
  assert.equal(p.z,0);
  assert.equal(p.breaker,true);
  assert.ok(!s.props.some(prop=>prop.broken));
 }
});
