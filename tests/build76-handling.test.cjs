const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const W=require('../dist/world.js');

function collision(heavyType,lightType,speed=220){
 const s=W.create();
 s.cars.length=2;
 const [a,b]=s.cars;
 a.type=heavyType;a.spec=W.GARAGE[heavyType];
 b.type=lightType;b.spec=W.GARAGE[lightType];
 Object.assign(a,{x:500,y:450,a:0,vx:speed,vy:0,ram:0,juggernaut:0,cloak:0,ramBoost:0,overdrive:0});
 Object.assign(b,{x:530,y:450,a:Math.PI,vx:0,vy:0,ram:0,juggernaut:0,cloak:0,ramBoost:0,overdrive:0});
 W.step(s,[],0);
 return {a,b};
}

test('collision impulse carries momentum through light cars and is capped at high speed',()=>{
 const {a,b}=collision(5,0),ma=a.spec.mass,mb=b.spec.mass;
 assert.ok(Math.abs(a.vx)<Math.abs(b.vx),'the heavier rig gives up less speed');
 assert.ok(Math.abs((ma*a.vx+mb*b.vx)-ma*220)<1e-8,'the contact impulse conserves forward momentum');
 const fast=collision(5,0,900),moderate=collision(5,0,500);
 assert.ok(Math.abs(fast.b.vx-moderate.b.vx)<1e-8,'extreme impacts stay within the impulse cap');
});

test('balanced mass transfer preserves the equal-car collision response',()=>{
 const {a,b}=collision(0,0);
 const s=W.create();s.cars.length=2;s.cars[0]=a;s.cars[1]=b;
 a.x=500;b.x=530;a.vx=110;b.vx=-110;
 W.step(s,[],0);
 assert.ok(a.vx<0&&b.vx>0);
 assert.ok(Math.abs(Math.abs(a.vx)-Math.abs(b.vx))<1e-8);
 assert.ok(Math.abs(a.vx)<60,'the equal-mass head-on pair sheds most of its relative speed');
});

test('suspension springs respond to braking, cornering and landing, and stay calm on request',()=>{
 const src=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8').replace('root.LCR3D={draw};','root.LCR3D={draw,roadMotion,chassis};');
 const scripts=vm.createContext({window:{}});vm.runInContext(src,scripts);
 const api=scripts.window.LCR3D,c={x:0,y:0,a:0,vx:200,vy:0,z:0,roadZ:0,hp:100,maxHp:100,deck:-1,type:0,burning:0};
 const s={cars:[c],time:0};
 api.roadMotion(s,false,false);s.time=1/60;c.vx=155;c.vy=0;c.a=.025;
 api.roadMotion(s,false,false);
 const motion=api.chassis.get(c);
 assert.ok(motion.pitch<0,'braking pitches the nose down');
 assert.ok(Math.abs(motion.lean)>0,'cornering loads the springs sideways');
 assert.ok(motion.heave<0,'braking compresses the suspension');
 s.time+=1/60;c.z=36;api.roadMotion(s,false,false);
 s.time+=1/60;c.z=0;api.roadMotion(s,false,false);
 assert.ok(motion.heaveV<0,'landing compresses the suspension');
 c.vy=0;c.a=.5;s.time+=1/60;api.roadMotion(s,true,true);
 assert.equal(motion.pitch,0);assert.equal(motion.lean,0);assert.equal(motion.bob,0);
 assert.ok(Number.isFinite(motion.heave)&&Math.abs(motion.heave)<5);
});

test('the particle budget sheds secondary effects under load and recovers without affecting photo detail',()=>{
 const src=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8').replace('root.LCR3D={draw};','root.LCR3D={draw,effectLevel,scorchMap};');
 const scripts=vm.createContext({window:{}});vm.runInContext(src,scripts);
 const {effectLevel,scorchMap}=scripts.window.LCR3D,s={time:1};
 const frame=(dt,n=1)=>{let v;while(n--)v=effectLevel(s,{mode:'playing',dt});return v;};
 assert.equal(frame(.5),0);assert.equal(frame(.04),0);
 assert.equal(frame(1/30,8),1);assert.equal(frame(1/30,9),2);
 assert.equal(effectLevel(s,{mode:'playing',photo:true,dt:.04}),0);
 assert.equal(frame(1/60,60),2);assert.equal(frame(1/60,40),1);assert.equal(frame(1/60,100),0);
 assert.equal(effectLevel({time:1},{mode:'playing',dt:1/60}),0);
 const list=Array.from({length:7},()=>({t:.4}));scorchMap.set(s,{list});
 assert.equal(frame(1/60),2);list.length=4;assert.equal(frame(1/60),1);
 s.time=2;assert.equal(frame(1/60),0);
});
