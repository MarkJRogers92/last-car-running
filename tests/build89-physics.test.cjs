'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../dist/world.js'),D=require('../dist/dynamics.js');

test('vehicle contact uses each vehicle body and reports the contact edge',()=>{
 const a={x:0,y:0,a:0,type:9},bus={x:0,y:48,a:0,type:10};
 assert.equal(D.contact(a,bus),null,'the arcade wedge clears the school bus at this separation');
 const close=D.contact(a,{...bus,y:38});
 assert.ok(close&&close.depth>0&&close.depth<10);
 assert.ok(Number.isFinite(close.pointX)&&Number.isFinite(close.pointY));
 assert.ok(D.dimensions(10)[0]>D.dimensions(9)[0]);
});

test('corner-to-quarter contact records local dents and yaw response',()=>{
 const s=W.create();s.cars.length=2;const [a,b]=s.cars;
 a.type=0;a.spec=W.GARAGE[0];b.type=10;b.spec=W.GARAGE[10];s.night={};
 Object.assign(a,{x:500,y:450,a:0,vx:255,vy:0,ram:0,hp:100,maxHp:100});
 Object.assign(b,{x:550,y:465,a:Math.PI/2,vx:0,vy:-15,ram:0,hp:100,maxHp:100});
 W.step(s,{},1/60);
 assert.ok(a.metal?.dents?.length&&b.metal?.dents?.length);
 assert.ok(a.metal.dents.every(d=>d.x>=-1&&d.x<=1&&d.y>=-1&&d.y<=1&&d.depth>0));
 assert.ok(Math.abs(a.spinOut||0)+Math.abs(b.spinOut||0)>0,'off-centre contact turns at least one car');
 const alignedA={x:0,y:0,a:0,type:0,vx:220,vy:0},alignedB={x:60,y:0,a:Math.PI,type:10,vx:0,vy:0};
 const straight=D.contact(alignedA,alignedB);
 assert.ok(Math.abs(straight.pointY)<1e-7,'tiny sine/cosine residue does not move a square contact off centre');
});

test('glancing scrape reduces relative slip and conserves pair momentum',()=>{
 const s=W.create();s.cars.length=2;const [a,b]=s.cars;a.type=0;a.spec=W.GARAGE[0];b.type=10;b.spec=W.GARAGE[10];
 Object.assign(a,{x:500,y:450,a:0,vx:200,vy:0,ram:0});Object.assign(b,{x:500,y:480,a:0,vx:0,vy:0,ram:0});
 const before=a.spec.mass*a.vx+b.spec.mass*b.vx;
 W.step(s,{},0);
 assert.ok(Math.abs(a.vx-b.vx)<200,'tangential slip falls');
 assert.ok(Math.abs(a.spec.mass*a.vx+b.spec.mass*b.vx-before)<1e-8,'the scrape impulse is equal and opposite');
});

test('a repair shrinks dents and restores broken headlights',()=>{
 const s=W.create(),c=s.cars[0];c.hp=c.maxHp-12;
 c.metal={hood:.8,glass:.6,door:.4,bumper:.5,wheel:.3,impacts:2,dents:[{x:1,y:-.2,depth:.8}],lamps:3,roof:.5};
 s.pickups=[{x:c.x,y:c.y,kind:'repair',amount:2,ready:0,permanent:true}];
 W.step(s,{},0);
 assert.ok(c.metal.dents[0].depth<.8);assert.equal(c.metal.lamps,0);assert.ok(c.metal.roof<.5);
});

test('surface detection distinguishes paved, wet and off-road ground',()=>{
 const s={roads:[{width:100,pts:[0,0,400,0]}],arena:'suburbs'};
 assert.equal(D.surface(s,120,0,{}),'asphalt');
 assert.equal(D.surface(s,120,0,{rain:.6}),'wet');
 assert.equal(D.surface(s,120,180,{}),'grass');
 assert.ok(D.traction.wet<D.traction.asphalt&&D.traction.gravel<D.traction.asphalt);
 assert.ok(D.grip('wet',{wet:.99})<D.grip('wet',{wet:.04}));
 assert.ok(D.grip('wet',{wet:.04})>.5,'light rain leaves useful grip');
});

test('wood covers the pier planks and only the finite part of a bridge',()=>{
 const pier={arena:'pier',hills:[{x:0,y:0,w:300,h:100,style:'pier'}]};
 assert.equal(D.surface(pier,50,50,{}),'wood');
 const bridge={roads:[{width:10,pts:[-1000,0,1000,0]}],bridges:[{x:100,y:100,vertical:false,reach:120,r:26}]};
 assert.equal(D.surface(bridge,120,110,{}),'wood');
 assert.equal(D.surface(bridge,250,110,{}),'grass');
});

test('drift reports slip and mid-air control accumulates a bounded pitch',()=>{
 const s=W.create();s.cars.length=1;const c=s.cars[0];
 c.x=500;c.y=450;c.a=0;c.vx=200;c.vy=100;c.airVz=80;c.roadZ=0;c.z=30;
 W.step(s,{gas:1,steer:-1,drift:true},1/60);
 assert.ok(c.skid>0);
 assert.ok(Math.abs(c.airPitch)>0&&Math.abs(c.airPitch)<=.72);
});
test('lamp damage combines panel shots and collision damage, and repairs clear both',()=>{
 const s=W.create(),c=s.cars[0];s.panels=true;c.hp=c.maxHp-20;
 c.metal={lamps:1,hood:.4,bumper:0,glass:0,door:0,wheel:0,impacts:1};
 c.panels={lamps:[0,.7,0,0]};
 assert.equal(D.brokenLamps(c),3);
 s.pickups=[{x:c.x,y:c.y,kind:'repair',amount:2,ready:0,permanent:true}];
 W.step(s,{},0);
 assert.equal(D.brokenLamps(c),0);
});
