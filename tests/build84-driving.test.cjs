'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,A,setup}=require('./game-harness.cjs');

function straight(type=0,mph=75){
 const s=W.create(type,'mall','explore','full');
 s.cars.length=1;s.props=[];s.pads=[];s.pickups=[];
 Object.assign(s.cars[0],{x:-1000,y:465,a:0,vx:mph/.28,vy:0});
 return s;
}
function drive(s,q,n=1){
 for(let i=0;i<n;i++)W.step(s,q,1/60);
 return s.cars[0];
}

test('a brief steering correction is smaller at speed for all eleven cars, a held press reaches full lock',()=>{
 for(const i of W.GARAGE.keys()){
  const full={steer:1,gas:1},s=straight(i),p=drive(s,full,6);
  const slow=drive(straight(i,30),full,6),stick=drive(straight(i),{...full,analog:true},6);
  assert.ok(p.a>slow.a*.58&&p.a<slow.a*.74,p.spec.name);
  assert.ok(stick.a>p.a*1.4);
  const before=p.a;
  drive(s,full,6);
  assert.ok(p.a-before>before*1.38,'a held turn must keep tightening');
  const heading=p.a;
  drive(s,{gas:1,steer:0},3);assert.equal(p.a,heading,'no steering after release');
 }
});
test('countersteering catches lateral motion immediately, with centered steering on reset',()=>{
 const s=straight(),p=s.cars[0];p.vy=100;
 drive(s,{steer:1,gas:1});assert.ok(p.a>p.spec.turn*.95/60);
 p.hp=0;drive(s,{});assert.equal(p.turnHeld,0);assert.equal(p.load,0);
});
test('accelerator and brake together stop without selecting reverse on keyboard, touch and controller',()=>{
 const pad={index:0,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0})),mapping:'standard',connected:true};
 const h=setup({pad});h.id('start').click();h.go(2);
 h.key('w');h.key('s');
 const keyboard=h.run('input()');h.key('w','keyup');h.key('s','keyup');
 const touch=h.run('held.set(12,"gas");held.set(19,"reverse");input()');h.run('held.clear()');
 for(const i of [6,7])Object.assign(pad.buttons[i],{value:1,pressed:true});
 const triggers=h.run('input()');
 for(const input of [keyboard,touch,triggers]){
  assert.equal(input.gas,-1);assert.equal(input.holdBrake,true);
  const s=straight(),p=drive(s,input,65);
  assert.equal(Math.abs(p.vx),0);assert.equal(p.vy,0);
  drive(s,{gas:-1},8);assert.ok(p.vx<0);
 }
});
test('coasting, braking and acceleration move tire load and change real grip',()=>{
 const sample=gas=>{
  const s=straight(),p=s.cars[0];p.vy=100;
  drive(s,{gas},8);return p;
 };
 const braking=sample(-1),power=sample(1);
 assert.ok(braking.load>0&&power.load<0);
 assert.ok(braking.vy>power.vy);
 const truck=straight(5),coupe=straight(0);
 for(const s of [truck,coupe]){s.cars[0].vy=94;drive(s,{gas:1},9);}
 assert.ok(Math.abs(truck.cars[0].vy)<Math.abs(coupe.cars[0].vy));
});
test('tap Drift for a brief turn, hold for a sustained slide, straighten to cancel',()=>{
 function sample(frames){
  const s=straight(),p=s.cars[0];for(let k=0;k<18;k++)drive(s,{gas:1,steer:1,drift:k<frames});
  return p;
 }
 const normal=sample(0),tap=sample(1),held=sample(18);
 assert.ok(normal.a<tap.a&&tap.a<held.a);assert.equal(tap.charge,0);assert.ok(held.charge>0);
 const s=straight(),p=drive(s,{gas:1,steer:1,drift:true});
 assert.ok(p.flick>0);drive(s,{gas:1});assert.equal(p.flick,0);
});
test('the game buffers a quick keyboard drift through the next simulation tick only',()=>{
 const h=setup();h.id('explore').click();h.key('w');h.go(32);h.key('d');h.key('x');h.key('x','keyup');
 assert.equal(h.run('tapDrift'),true);
 h.go(2);assert.equal(h.run('tapDrift'),false);assert.ok(h.run('state.cars[0].flick>0'));
 h.key('d','keyup');h.go(2);assert.equal(h.run('state.cars[0].flick'),0);
});
test('a released tap stays one tick long during a catch-up frame',()=>{
 const h=setup();h.id('explore').click();h.key('w');h.go(32);
 h.key('d');h.key('x');h.key('x','keyup');
 h.run('acc=0;frame(last+53)');
 assert.ok(h.run('state.cars[0].flick>0'),'the short turn is still being applied');
 assert.equal(h.run('state.cars[0].drifting'),false,'the handbrake is released on tick two');
 h.key('x');h.run('frame(last+53)');assert.ok(h.run('state.cars[0].drifting'));
});

test('descending off Carnival Bluff never traps a driver inside the forest barrier',()=>{
 for(const mode of ['classic','onslaught']){
  const s=W.create(4,'suburbs',mode,'full'),p=s.cars[0];
  s.cars.length=1;
  const wall=s.props.find(q=>q.style==='forest'&&q.x<-3000&&q.y>0);
  Object.assign(p,{x:-2840,y:2206,a:Math.PI,vx:-240,vy:0,z:A.terrainAt(s,-2840,2206).z,roadZ:A.terrainAt(s,-2840,2206).z,deck:-1});
  for(let i=0;i<80;i++){
   W.step(s,{gas:1},1/60);
   assert.ok(p.x>=wall.x+wall.w+19,'entered the woods at tick '+i);
  }
  assert.ok(Math.abs(p.z-A.terrainAt(s,p.x,p.y).z)<.5,'back on the ground');
  const at=p.y;
  for(let i=0;i<70&&p.a<1.5*Math.PI-.03;i++)drive(s,{gas:1,steer:1});
  assert.ok(Math.abs(Math.cos(p.a))<.06,'driver turned parallel to the barrier');
  drive(s,{gas:1},60);
  assert.ok(Math.abs(p.y-at)>120,'the driver must still be able to drive along the boundary');
 }
});
test('a normal jump still clears low cover, and a cliff landing crushes it instead of pinning the driver',()=>{
 for(const crossed of [true,false]){
  const s=W.create(0,'suburbs','explore','full'),p=s.cars[0];
  const box={x:crossed?36:-18,y:448,w:38,h:34,kind:'crate',hp:14,baseZ:0,broken:false};
  s.props=[box];s.pads=[];s.pickups=[];
  Object.assign(p,{x:0,y:465,a:0,vx:crossed?200:0,vy:0,z:110,roadZ:0,airVz:-25,deck:-1});
  drive(s,{gas:crossed?1:0},42);
  assert.equal(box.broken,!crossed);
  drive(s,{gas:1},80);
  assert.ok(p.x>230);assert.equal(p.z,0);
 }
});
